// 새 기능 통합 테스트 — 소셜 로그인(카카오·구글·애플), 이메일 인증, 비밀번호 재설정, 신고·정지, 탈퇴 시 결제 익명 보존, AI(Responses API)·AI 리포트.
// 외부 공급자(구글·카카오·애플·AI)는 이 파일 안의 테스트 더블 서버로 대체한다. 실제 공급자와의 연동 검증이 아님.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

process.env.NODE_ENV = 'test';
process.env.ADMIN_USERNAMES = 'admin_boss';
process.env.RATE_LIMIT_SIGNUP_PER_HOUR = '1000';
process.env.RATE_LIMIT_LOGIN_PER_15MIN = '1000';
process.env.AI_DAILY_FREE_MESSAGES = '10';

const { createServer } = await import('../server/app');
const { openDb } = await import('../server/db');
const { config } = await import('../server/config');
const { decodeJwt } = await import('../server/oauth');

let base = '', wsBase = '';
let srv: Awaited<ReturnType<typeof createServer>>;
let fake: http.Server;
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unsignedJwt = (claims: object) => `${b64u({ alg: 'none' })}.${b64u(claims)}.x`;
const appleKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const seen: Record<string, any> = {};

class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown, opts: { form?: boolean; raw?: boolean } = {}) {
    const headers: Record<string, string> = { 'x-fatelia-request': '1' };
    if (body !== undefined) headers['content-type'] = opts.form ? 'application/x-www-form-urlencoded' : 'application/json';
    if (this.cookie) headers.cookie = this.cookie;
    const r = await fetch(base + path, { method, headers, redirect: 'manual', body: body === undefined ? undefined : opts.form ? new URLSearchParams(body as any).toString() : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) { const m = sc.match(/fatelia_sid=([^;]*)/); if (m) this.cookie = m[1] ? `fatelia_sid=${m[1]}` : ''; }
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, json, location: r.headers.get('location') || '' };
  }
}
async function signup(username: string, nickname = username.slice(0, 8)) {
  const c = new Client();
  const r = await c.req('POST', '/api/auth/signup', { username, password: 'starlight123', nickname, agreeTerms: true });
  expect(r.status).toBe(201);
  return c;
}
const listen = (s: http.Server) => new Promise<number>((res) => s.listen(0, '127.0.0.1', () => res((s.address() as AddressInfo).port)));
const mailbox = async () => (await new Client().req('GET', '/api/dev/mailbox')).json.mails as any[];
const tokenFrom = (body: string) => /token=([\w-]+)/.exec(body)![1];

beforeAll(async () => {
  srv = await createServer({ db: await openDb(process.env.TEST_DATABASE_URL || '', ':memory:'), serveStatic: false });
  const port = await listen(srv.server);
  base = `http://127.0.0.1:${port}`;
  wsBase = `ws://127.0.0.1:${port}/ws`;
  // 테스트 더블: 구글·카카오·애플 토큰/사용자정보 엔드포인트 + OpenAI Responses API
  fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', async () => {
      const form = Object.fromEntries(new URLSearchParams(body));
      res.setHeader('content-type', 'application/json');
      if (req.url === '/google/token') {
        const code = JSON.parse(Buffer.from(form.code, 'base64url').toString());
        const challenge = crypto.createHash('sha256').update(form.code_verifier).digest('base64url');
        seen.googlePkce = challenge === code.challenge;
        if (form.client_secret !== 'g-secret' || !seen.googlePkce) { res.writeHead(400); return res.end('{"error":"invalid_grant"}'); }
        return res.end(JSON.stringify({ access_token: 'g-at-' + code.sub, id_token: unsignedJwt({ iss: 'https://accounts.google.com', aud: 'g-client', sub: code.sub, nonce: code.nonce, exp: Math.floor(Date.now() / 1000) + 600, email: code.email }) }));
      }
      if (req.url === '/google/userinfo') {
        const sub = String(req.headers.authorization).replace('Bearer g-at-', '');
        return res.end(JSON.stringify({ sub, email: `${sub}@gmail.example`, email_verified: true, name: '구글별빛' }));
      }
      if (req.url === '/kakao/token') {
        if (form.client_id !== 'k-rest-key') { res.writeHead(401); return res.end('{"error":"invalid_client"}'); }
        return res.end(JSON.stringify({ access_token: 'k-at-' + form.code }));
      }
      if (req.url === '/kakao/me') {
        const id = String(req.headers.authorization).replace('Bearer k-at-', '');
        return res.end(JSON.stringify({ id: Number(id), kakao_account: { profile: { nickname: '카카오달빛' } } }));
      }
      if (req.url === '/apple/token') {
        // client_secret(ES256 JWT) 서명을 공개키로 검증
        const [h, p, sig] = form.client_secret.split('.');
        seen.appleSecretValid = crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: appleKeys.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
        seen.appleSecretClaims = decodeJwt(form.client_secret).payload;
        if (!seen.appleSecretValid) { res.writeHead(400); return res.end('{"error":"invalid_client"}'); }
        const code = JSON.parse(Buffer.from(form.code, 'base64url').toString());
        return res.end(JSON.stringify({ id_token: unsignedJwt({ iss: 'https://appleid.apple.com', aud: 'com.fatelia.web', sub: code.sub, nonce: code.nonce, email: 'hidden@privaterelay.appleid.com', email_verified: 'true', exp: Math.floor(Date.now() / 1000) + 600 }) }));
      }
      if (req.url === '/v1/responses') {
        const j = JSON.parse(body);
        seen.responsesBody = j;
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        for (const t of ['## 계산된 요소\n', '리스폰스 API ', '응답']) res.write(`event: response.output_text.delta\ndata: ${JSON.stringify({ type: 'response.output_text.delta', delta: t })}\n\n`);
        res.write(`event: response.completed\ndata: ${JSON.stringify({ type: 'response.completed' })}\n\n`);
        return res.end();
      }
      res.writeHead(404); res.end('{}');
    });
  });
  const fp = await listen(fake);
  const F = `http://127.0.0.1:${fp}`;
  Object.assign(config.oauth.google, { clientId: 'g-client', clientSecret: 'g-secret', tokenUrl: `${F}/google/token`, userinfoUrl: `${F}/google/userinfo` });
  Object.assign(config.oauth.kakao, { clientId: 'k-rest-key', tokenUrl: `${F}/kakao/token`, userinfoUrl: `${F}/kakao/me` });
  Object.assign(config.oauth.apple, { clientId: 'com.fatelia.web', teamId: 'TEAM123456', keyId: 'KEY1234567', privateKey: appleKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), tokenUrl: `${F}/apple/token` });
  Object.assign(config.ai, { provider: 'openai_responses', baseUrl: `${F}/v1`, apiKey: 'resp-key', model: 'test-model' });
});
afterAll(async () => { await srv.world.close(); srv.server.close(); fake.close(); await srv.db.close(); });

async function oauthStart(c: Client, provider: string, extra = '') {
  const r = await c.req('GET', `/api/auth/oauth/${provider}/start?next=/archive${extra}`);
  expect(r.status).toBe(302);
  const u = new URL(r.location);
  const st: any = await srv.db.get('SELECT * FROM oauth_states WHERE state = ?', [u.searchParams.get('state')]);
  return { url: u, state: st };
}

describe('소셜 로그인 — 구글(OIDC + PKCE)', () => {
  it('최초 로그인 시 계정 생성, 재로그인 시 같은 계정', async () => {
    const c = new Client();
    const { url, state } = await oauthStart(c, 'google');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe(`${config.publicOrigin}/api/auth/oauth/google/callback`);
    const code = b64u({ sub: 'g-111', nonce: state.nonce, challenge: url.searchParams.get('code_challenge') });
    const cb = await c.req('GET', `/api/auth/oauth/google/callback?code=${code}&state=${state.state}`);
    expect(cb.status).toBe(303);
    expect(cb.location).toMatch(/^\/welcome\?next=%2Farchive&via=google/);
    expect(seen.googlePkce).toBe(true);
    const me = (await c.req('GET', '/api/auth/me')).json.user;
    expect(me.username).toMatch(/^g_/);
    expect(me.nickname).toBe('구글별빛');
    expect(me.email).toBe('g-111@gmail.example');
    expect(me.emailVerified).toBe(true);
    expect(me.hasPassword).toBe(false);
    expect(me.providers.map((p: any) => p.provider)).toEqual(['google']);
    // 같은 state 재사용 불가
    const again = await c.req('GET', `/api/auth/oauth/google/callback?code=${code}&state=${state.state}`);
    expect(again.location).toMatch(/^\/login\?error=/);
    // 재로그인 → 같은 계정
    const c2 = new Client();
    const s2 = await oauthStart(c2, 'google');
    const cb2 = await c2.req('GET', `/api/auth/oauth/google/callback?code=${b64u({ sub: 'g-111', nonce: s2.state.nonce, challenge: s2.url.searchParams.get('code_challenge') })}&state=${s2.state.state}`);
    expect(cb2.location).toBe('/archive');
    expect((await c2.req('GET', '/api/auth/me')).json.user.id).toBe(me.id);
  });
  it('nonce가 다르면 거부', async () => {
    const c = new Client();
    const { url, state } = await oauthStart(c, 'google');
    const cb = await c.req('GET', `/api/auth/oauth/google/callback?code=${b64u({ sub: 'g-evil', nonce: 'wrong', challenge: url.searchParams.get('code_challenge') })}&state=${state.state}`);
    expect(cb.location).toMatch(/^\/login\?error=/);
    expect((await c.req('GET', '/api/auth/me')).json.user).toBeNull();
  });
  it('사용자가 취소하면 안내와 함께 로그인 화면으로', async () => {
    const c = new Client();
    const { state } = await oauthStart(c, 'google');
    const cb = await c.req('GET', `/api/auth/oauth/google/callback?error=access_denied&state=${state.state}`);
    expect(decodeURIComponent(cb.location)).toContain('취소');
  });
});

describe('소셜 로그인 — 카카오·애플', () => {
  it('카카오: 회원번호로 계정 생성, 닉네임 사용', async () => {
    const c = new Client();
    const { url, state } = await oauthStart(c, 'kakao');
    expect(url.searchParams.get('client_id')).toBe('k-rest-key');
    const cb = await c.req('GET', `/api/auth/oauth/kakao/callback?code=424242&state=${state.state}`);
    expect(cb.status).toBe(303);
    const me = (await c.req('GET', '/api/auth/me')).json.user;
    expect(me.username).toMatch(/^k_/);
    expect(me.nickname).toBe('카카오달빛');
    expect(me.email).toBeNull(); // 이메일 동의항목 없음 → 저장하지 않음
  });
  it('애플: ES256 client_secret 서명·form_post 콜백·최초 이름 전달', async () => {
    const c = new Client();
    const { url, state } = await oauthStart(c, 'apple');
    expect(url.searchParams.get('response_mode')).toBe('form_post');
    const cb = await c.req('POST', '/api/auth/oauth/apple/callback', { code: b64u({ sub: 'apple-001', nonce: state.nonce }), state: state.state, user: JSON.stringify({ name: { firstName: '하늘', lastName: '윤' } }) }, { form: true });
    expect(cb.status).toBe(303);
    expect(seen.appleSecretValid).toBe(true);
    expect(seen.appleSecretClaims).toMatchObject({ iss: 'TEAM123456', sub: 'com.fatelia.web', aud: 'https://appleid.apple.com' });
    const me = (await c.req('GET', '/api/auth/me')).json.user;
    expect(me.username).toMatch(/^a_/);
    expect(me.nickname).toBe('윤하늘');
  });
  it('기존 계정에 소셜 연결 → 해제, 마지막 로그인 수단은 해제 불가', async () => {
    const pw = await signup('link_user');
    const { state } = await oauthStart(pw, 'kakao', '&link=1');
    expect(state.link_user_id).toBeTruthy();
    const cb = await pw.req('GET', `/api/auth/oauth/kakao/callback?code=777001&state=${state.state}`);
    expect(cb.location).toBe('/settings?linked=kakao');
    expect((await pw.req('GET', '/api/auth/me')).json.user.providers.map((p: any) => p.provider)).toEqual(['kakao']);
    // 다른 계정이 같은 카카오 계정 연결 시도 → 거부
    const other = await signup('link_other');
    const s2 = await oauthStart(other, 'kakao', '&link=1');
    const cb2 = await other.req('GET', `/api/auth/oauth/kakao/callback?code=777001&state=${s2.state.state}`);
    expect(decodeURIComponent(cb2.location)).toContain('이미 다른');
    expect((await pw.req('DELETE', '/api/auth/oauth/kakao')).status).toBe(200);
    // 소셜 전용 계정의 마지막 수단
    const soc = new Client();
    const s3 = await oauthStart(soc, 'kakao');
    await soc.req('GET', `/api/auth/oauth/kakao/callback?code=888002&state=${s3.state.state}`);
    expect((await soc.req('DELETE', '/api/auth/oauth/kakao')).status).toBe(400);
    // 비밀번호를 설정하면 해제 가능, 그 비밀번호로 로그인 가능
    expect((await soc.req('POST', '/api/auth/change-password', { newPassword: 'newstar2026' })).status).toBe(200);
    const username = (await soc.req('GET', '/api/auth/me')).json.user.username;
    expect((await new Client().req('POST', '/api/auth/login', { username, password: 'newstar2026' })).status).toBe(200);
    expect((await soc.req('DELETE', '/api/auth/oauth/kakao')).status).toBe(200);
  });
  it('설정되지 않은 공급자는 안내와 함께 로그인 화면으로', async () => {
    const saved = config.oauth.kakao.clientId;
    config.oauth.kakao.clientId = '';
    const r = await new Client().req('GET', '/api/auth/oauth/kakao/start');
    config.oauth.kakao.clientId = saved;
    expect(decodeURIComponent(r.location)).toContain('설정되지 않았습니다');
  });
});

describe('이메일 인증·비밀번호 찾기(개발용 메일함)', () => {
  it('이메일 등록 → 인증 링크 → 인증 완료', async () => {
    const c = await signup('mail_user');
    expect((await c.req('POST', '/api/auth/email', { email: 'Star@Example.com' })).status).toBe(200);
    const mail = (await mailbox())[0];
    expect(mail.to).toBe('star@example.com');
    const v = await new Client().req('POST', '/api/auth/email/verify', { token: tokenFrom(mail.body) });
    expect(v.json.email).toBe('star@example.com');
    expect((await c.req('GET', '/api/auth/me')).json.user.emailVerified).toBe(true);
    // 다른 계정은 같은 이메일 사용 불가
    const d = await signup('mail_dupe');
    expect((await d.req('POST', '/api/auth/email', { email: 'star@example.com' })).status).toBe(409);
  });
  it('비밀번호 재설정: 링크 1회용·30분, 다른 기기 세션 종료, 계정 존재 여부 비노출', async () => {
    const c = await signup('reset_user');
    await c.req('POST', '/api/auth/email', { email: 'reset@example.com' });
    await new Client().req('POST', '/api/auth/email/verify', { token: tokenFrom((await mailbox())[0].body) });
    const unknown = await new Client().req('POST', '/api/auth/password/forgot', { identifier: 'nobody_here' });
    const known = await new Client().req('POST', '/api/auth/password/forgot', { identifier: 'reset_user' });
    expect(unknown.json.message).toBe(known.json.message);
    const mail = (await mailbox())[0];
    expect(mail.subject).toContain('비밀번호 재설정');
    const token = tokenFrom(mail.body);
    expect((await new Client().req('POST', '/api/auth/password/reset', { token, newPassword: 'short' })).status).toBe(400);
    const ok = await new Client().req('POST', '/api/auth/password/reset', { token, newPassword: 'moonlight2026' });
    expect(ok.json.username).toBe('reset_user');
    expect((await new Client().req('POST', '/api/auth/password/reset', { token, newPassword: 'moonlight2027' })).status).toBe(400);
    expect((await c.req('GET', '/api/auth/me')).json.user).toBeNull(); // 기존 세션 종료
    expect((await new Client().req('POST', '/api/auth/login', { username: 'reset_user', password: 'moonlight2026' })).status).toBe(200);
  });
});

function wsConnect(cookie: string) {
  return new Promise<{ ws: WebSocket; msgs: any[]; closed: Promise<number>; waitFor: (p: (m: any) => boolean) => Promise<any> }>((resolve, reject) => {
    const ws = new WebSocket(wsBase, { headers: { cookie, origin: 'http://localhost:5173' } });
    const msgs: any[] = [];
    const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
    ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
    ws.on('open', () => resolve({ ws, msgs, closed, waitFor: async (pred) => { for (let i = 0; i < 100; i++) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 50)); } throw new Error('timeout'); } }));
    ws.on('unexpected-response', (_q, r) => reject(new Error('HTTP ' + r.statusCode)));
    ws.on('error', reject);
  });
}

describe('신고 처리·이용 제한', () => {
  it('신고 → 관리자 확인 → 정지(즉시 퇴장·재접속·공개 소원 차단) → 해제', async () => {
    const admin = await signup('admin_boss');
    const victim = await signup('victim_01');
    const troll = await signup('troll_01', '말썽쟁이');
    const V = await wsConnect(victim.cookie);
    V.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    await V.waitFor((m) => m.t === 'welcome');
    const T = await wsConnect(troll.cookie);
    T.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    const tw = await T.waitFor((m) => m.t === 'welcome');
    V.ws.send(JSON.stringify({ t: 'report', id: tw.you.id, reason: '괴롭힘·욕설', excerpt: '나쁜 말' }));
    await V.waitFor((m) => m.t === 'notice' && /신고/.test(m.message));
    expect((await victim.req('GET', '/api/admin/reports')).status).toBe(403);
    const reports = (await admin.req('GET', '/api/admin/reports')).json.reports;
    const rep = reports.find((r: any) => r.target.id === tw.you.id);
    expect(rep.target.nickname).toBe('말썽쟁이');
    expect(rep.excerpt).toBe('나쁜 말');
    expect((await admin.req('POST', `/api/admin/users/${tw.you.id}/suspend`, { days: 3, reason: '반복된 욕설' })).status).toBe(200);
    expect(await T.closed).toBe(4003);
    await expect(wsConnect(troll.cookie)).rejects.toThrow(/403/);
    const pubTry = await troll.req('POST', '/api/library/entries', { kind: 'wish', body: '공개', room: 'garden', visibility: 'public' });
    expect(pubTry.status).toBe(403);
    expect((await troll.req('POST', '/api/library/entries', { kind: 'wish', body: '비공개', room: 'garden' })).status).toBe(201);
    expect((await admin.req('POST', `/api/admin/reports/${rep.id}`, { action: 'resolve', note: '3일 정지' })).status).toBe(200);
    expect((await admin.req('GET', '/api/admin/reports?status=resolved')).json.reports.some((r: any) => r.id === rep.id)).toBe(true);
    await admin.req('POST', `/api/admin/users/${tw.you.id}/unsuspend`);
    const T2 = await wsConnect(troll.cookie);
    T2.ws.close(); V.ws.close();
  });
});

describe('계정 삭제 — 결제 기록 익명 보존', () => {
  it('탈퇴해도 주문은 개인 연결 없이 남고 관리자 화면에 “탈퇴 회원”으로 표시', async () => {
    config.payment.mode = 'mock';
    const u = await signup('leaving_01');
    const o = (await u.req('POST', '/api/billing/orders', { productId: 'ai_credit_10' })).json.order;
    await u.req('POST', '/api/billing/mock/approve', { orderId: o.id });
    expect((await u.req('DELETE', '/api/auth/me', { password: 'wrong' })).status).toBe(400);
    expect((await u.req('DELETE', '/api/auth/me', { password: 'starlight123' })).status).toBe(200);
    const row: any = await srv.db.get('SELECT * FROM orders WHERE id = ?', [o.id]);
    expect(row.user_id).toBeNull();
    expect(Number(row.anonymized_at)).toBeGreaterThan(0);
    expect(row.status).toBe('paid');
    expect(await srv.db.get("SELECT 1 FROM users WHERE username = 'leaving_01'")).toBeUndefined();
    const admin = new Client();
    await admin.req('POST', '/api/auth/login', { username: 'admin_boss', password: 'starlight123' });
    expect((await admin.req('GET', '/api/billing/admin/orders')).json.orders.find((x: any) => x.id === o.id).username).toBe('(탈퇴 회원)');
  });
});

async function sse(c: Client, path: string, body: unknown) {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: c.cookie }, body: JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, events: text.split('\n\n').filter(Boolean).map((b) => ({ ev: /event: (.*)/.exec(b)?.[1], data: JSON.parse(/data: (.*)/.exec(b)?.[1] || 'null') })) };
}

describe('AI — OpenAI Responses API 어댑터와 서술형 리포트', () => {
  it('상담 메시지가 Responses API 형식으로 스트리밍', async () => {
    const c = await signup('resp_user');
    const conv = (await c.req('POST', '/api/ai/conversations', {})).json.conversation;
    const r = await sse(c, `/api/ai/conversations/${conv.id}/messages`, { content: '안녕' });
    expect(r.events.filter((e) => e.ev === 'delta').map((e) => e.data.text).join('')).toContain('리스폰스 API 응답');
    expect(seen.responsesBody.store).toBe(false);
    expect(typeof seen.responsesBody.instructions).toBe('string');
  });
  it('서술형 리포트: 동의 필요, 생성 후 서재 저장, 사용량 3회 차감', async () => {
    const c = await signup('report_user');
    expect((await c.req('POST', '/api/ai/report', { chapter: 'career', context: '요약' })).status).toBe(400);
    const r = await sse(c, '/api/ai/report', { consent: true, chapter: 'career', chapterTitle: '진로·직업', context: '[진로] 사주 근거: 월주 戊戌', interest: 'AI·IT·디지털' });
    const done = r.events.find((e) => e.ev === 'done')!;
    expect(done.data.entry.title).toBe('AI 서술형 리포트 — 진로·직업');
    expect(done.data.entry.data.ai).toBe(true);
    expect(seen.responsesBody.input[0].content).toContain('AI·IT·디지털');
    expect((await c.req('GET', '/api/ai/status')).json.usedToday).toBe(3);
    expect((await c.req('GET', '/api/library/entries?kind=report')).json.entries).toHaveLength(1);
  });
});
