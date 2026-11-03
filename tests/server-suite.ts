// 서버 통합 테스트 — 실제 HTTP 서버·WebSocket·SQLite(메모리)로 실행.
// 외부 AI·토스페이먼츠는 이 파일 안의 "테스트 더블" 서버로 대체한다(실제 공급자 검증이 아님).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

// 이 파일은 SQLite·PostgreSQL(PGlite) 양쪽에서 같은 시나리오를 실행한다(server-sqlite / server-postgres 테스트가 import).
process.env.NODE_ENV = 'test';
process.env.ADMIN_USERNAMES = 'admin_user';
process.env.AI_DAILY_FREE_MESSAGES = '3';
process.env.RATE_LIMIT_SIGNUP_PER_HOUR = '1000';

const { createServer } = await import('../server/app');
const { openDb } = await import('../server/db');
const DB_URL = process.env.TEST_DATABASE_URL || '';
const { config } = await import('../server/config');

let base = '';
let wsBase = '';
let srv: Awaited<ReturnType<typeof createServer>>;
let fakeAi: http.Server;
let fakeToss: http.Server;
const tossPayments = new Map<string, any>();
let aiMode: 'ok' | 'slow' | '401' = 'ok';

class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-fatelia-request': '1', ...extraHeaders };
    if (this.cookie) headers.cookie = this.cookie;
    const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) { const m = sc.match(/fatelia_sid=([^;]*)/); if (m) this.cookie = m[1] ? `fatelia_sid=${m[1]}` : ''; }
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, json, text };
  }
}

async function signup(username: string, nickname = username.slice(0, 12)) {
  const c = new Client();
  const r = await c.req('POST', '/api/auth/signup', { username, password: 'starlight123', nickname, agreeTerms: true });
  expect(r.status).toBe(201);
  return c;
}

function listen(s: http.Server) {
  return new Promise<number>((res) => s.listen(0, '127.0.0.1', () => res((s.address() as AddressInfo).port)));
}

beforeAll(async () => {
  srv = await createServer({ db: await openDb(DB_URL, ':memory:'), serveStatic: false });
  const port = await listen(srv.server);
  base = `http://127.0.0.1:${port}`;
  wsBase = `ws://127.0.0.1:${port}/ws`;

  // 테스트 더블: OpenAI 호환 스트리밍 API
  fakeAi = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', async () => {
      if (req.url === '/v1/messages') {
        // Anthropic Messages API 스트리밍 형식 흉내
        if (req.headers['x-api-key'] !== 'anth-key' || req.headers['anthropic-version'] !== '2023-06-01') { res.writeHead(401); return res.end('{}'); }
        const parsed = JSON.parse(body);
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start' })}\n\n`);
        for (const t of ['앤트로픽 ', `형식 응답(system ${parsed.system ? '있음' : '없음'})`]) res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })}\n\n`);
        res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
        return res.end();
      }
      if (req.headers.authorization !== 'Bearer test-key') { res.writeHead(401); return res.end('{"error":"bad key"}'); }
      if (aiMode === '401') { res.writeHead(401); return res.end('{}'); }
      const parsed = JSON.parse(body);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const sys = parsed.messages[0].content as string;
      const chunks = ['별빛 ', '안내자가 ', `답합니다(${parsed.messages.length - 1}개 메시지, 컨텍스트 ${sys.includes('리포트 요약') ? '있음' : '없음'}).`];
      for (const c of chunks) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
        await new Promise((r) => setTimeout(r, aiMode === 'slow' ? 400 : 5));
      }
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  const aiPort = await listen(fakeAi);

  // 테스트 더블: 토스페이먼츠 승인/조회/취소 API
  fakeToss = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const auth = req.headers.authorization;
      if (auth !== 'Basic ' + Buffer.from('test_sk_fake:').toString('base64')) { res.writeHead(401); return res.end('{"code":"UNAUTHORIZED_KEY","message":"bad"}'); }
      res.setHeader('content-type', 'application/json');
      if (req.url === '/v1/payments/confirm') {
        const b = JSON.parse(body);
        if (tossPayments.has(b.paymentKey)) { res.writeHead(400); return res.end(JSON.stringify({ code: 'ALREADY_PROCESSED_PAYMENT', message: '이미 처리된 결제' })); }
        if (b.paymentKey === 'pk_reject') { res.writeHead(400); return res.end(JSON.stringify({ code: 'REJECT_CARD_COMPANY', message: '카드사 거절' })); }
        const p = { paymentKey: b.paymentKey, orderId: b.orderId, totalAmount: b.amount, status: 'DONE', method: '카드' };
        tossPayments.set(b.paymentKey, p);
        return res.end(JSON.stringify(p));
      }
      const m = req.url!.match(/^\/v1\/payments\/([^/]+)(\/cancel)?$/);
      if (m) {
        const p = tossPayments.get(decodeURIComponent(m[1]));
        if (!p) { res.writeHead(404); return res.end('{"code":"NOT_FOUND_PAYMENT"}'); }
        if (m[2]) p.status = 'CANCELED';
        return res.end(JSON.stringify(p));
      }
      res.writeHead(404); res.end('{}');
    });
  });
  const tossPort = await listen(fakeToss);

  config.ai.provider = 'openai_compatible';
  config.ai.baseUrl = `http://127.0.0.1:${aiPort}`;
  config.ai.apiKey = 'test-key';
  config.ai.model = 'test-model';
  config.payment.tossApiBase = `http://127.0.0.1:${tossPort}`;
});

afterAll(async () => {
  await srv.world.close();
  srv.server.close();
  await srv.db.close();
  fakeAi.close();
  fakeToss.close();
});

describe('인증·세션', () => {
  it('닉네임 중복 금지: 가입·변경 모두 409와 안내 문구', async () => {
    const a = await signup('nick_dup_a', '은하수');
    const c = new Client();
    const r = await c.req('POST', '/api/auth/signup', { username: 'nick_dup_b', password: 'starlight123', nickname: ' 은하 수 ', agreeTerms: true });
    expect(r.status).toBe(409);
    expect(r.json.message).toMatch(/이미 다른 여행자가 쓰고 있는 닉네임/);
    const b = await signup('nick_dup_c', '별무리');
    expect((await b.req('PATCH', '/api/auth/me', { nickname: '은하수' })).status).toBe(409);
    expect((await a.req('PATCH', '/api/auth/me', { nickname: '은하수' })).status).toBe(200); // 내 이름 그대로는 허용
  });
  it('회원가입 → 내 정보 → 로그아웃 → 로그인', async () => {
    const c = await signup('alice_01', '앨리스');
    expect((await c.req('GET', '/api/auth/me')).json.user.nickname).toBe('앨리스');
    await c.req('POST', '/api/auth/logout');
    expect((await c.req('GET', '/api/auth/me')).json.user).toBeNull();
    const bad = await c.req('POST', '/api/auth/login', { username: 'alice_01', password: 'wrongpass1' });
    expect(bad.status).toBe(401);
    const ok = await c.req('POST', '/api/auth/login', { username: 'ALICE_01', password: 'starlight123' });
    expect(ok.status).toBe(200);
    expect((await c.req('GET', '/api/auth/me')).json.user.username).toBe('alice_01');
  });
  it('비밀번호 원문을 저장하지 않음(scrypt 해시)', async () => {
    const row: any = await srv.db.get("SELECT password_hash FROM users WHERE username = 'alice_01'");
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain('starlight123');
  });
  it('중복 아이디·약한 비밀번호·약관 미동의 거부', async () => {
    const c = new Client();
    expect((await c.req('POST', '/api/auth/signup', { username: 'alice_01', password: 'starlight123', agreeTerms: true })).status).toBe(409);
    expect((await c.req('POST', '/api/auth/signup', { username: 'bob_99', password: 'short', agreeTerms: true })).status).toBe(400);
    expect((await c.req('POST', '/api/auth/signup', { username: 'bob_99', password: 'starlight123' })).status).toBe(400);
  });
  it('CSRF 헤더 없는 상태 변경 요청 거부', async () => {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(403);
    const o = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', origin: 'https://evil.example' }, body: '{}' });
    expect(o.status).toBe(403);
  });
});

describe('나의 서재 — 소유권·공개 범위', () => {
  it('다른 사용자의 기록을 조회·삭제할 수 없고, 비공개 소원은 공개 목록에 없음', async () => {
    const a = await signup('owner_aa', '주인');
    const b = await signup('other_bb', '타인');
    const priv = await a.req('POST', '/api/library/entries', { kind: 'wish', body: '비밀 소원', room: 'garden', visibility: 'private' });
    const pub = await a.req('POST', '/api/library/entries', { kind: 'wish', body: '모두의 평안', room: 'garden', visibility: 'public' });
    expect(priv.status).toBe(201);
    expect((await b.req('GET', '/api/library/entries')).json.entries).toHaveLength(0);
    expect((await b.req('DELETE', `/api/library/entries/${priv.json.entry.id}`)).status).toBe(404);
    expect((await b.req('PATCH', `/api/library/entries/${priv.json.entry.id}`, { visibility: 'public' })).status).toBe(404);
    const list = (await b.req('GET', '/api/library/public-wishes?room=garden')).json.wishes;
    expect(list.map((w: any) => w.body)).toContain('모두의 평안');
    expect(list.map((w: any) => w.body)).not.toContain('비밀 소원');
    expect(JSON.stringify(list)).not.toContain('owner_aa'); // 아이디 노출 없음
    expect(pub.json.entry.visibility).toBe('public');
  });
  it('일기는 공개할 수 없음 / 가져오기는 동의 + 중복 방지', async () => {
    const a = await signup('import_user');
    expect((await a.req('POST', '/api/library/entries', { kind: 'journal', body: '일기', visibility: 'public' })).status).toBe(400);
    const items = [{ kind: 'journal', body: '로컬 일기', mood: '설레요', clientId: 'local-1', createdAt: 1700000000000 }, { kind: 'wish', body: '로컬 소원', clientId: 'local-2' }];
    expect((await a.req('POST', '/api/library/import', { entries: items })).status).toBe(400);
    expect((await a.req('POST', '/api/library/import', { entries: items, consent: true })).json).toEqual({ imported: 2, skipped: 0 });
    expect((await a.req('POST', '/api/library/import', { entries: items, consent: true })).json).toEqual({ imported: 0, skipped: 2 });
  });
  it('출생 정보는 동의해야 저장, 내보내기·삭제', async () => {
    const a = await signup('birth_user');
    const profile = { date: '1997-09-14', time: '13:49', timeUnknown: false, regionId: 'seoul', ziweiMethod: 'none' };
    expect((await a.req('PUT', '/api/library/birth-profile', { profile })).status).toBe(400);
    expect((await a.req('PUT', '/api/library/birth-profile', { profile, consent: true })).status).toBe(200);
    expect((await a.req('GET', '/api/library/export')).json.birthProfile.date).toBe('1997-09-14');
    await a.req('DELETE', '/api/library/birth-profile');
    expect((await a.req('GET', '/api/library/birth-profile')).json.profile).toBeNull();
  });
});

async function readSse(r: Response) {
  const text = await r.text();
  return text.split('\n\n').filter(Boolean).map((blk) => {
    const ev = /event: (.*)/.exec(blk)?.[1];
    const data = JSON.parse(/data: (.*)/.exec(blk)?.[1] || 'null');
    return { ev, data };
  });
}

describe('AI 상담 — 서버 어댑터(테스트 더블 공급자)', () => {
  it('스트리밍 응답을 받아 저장하고, 공유한 리포트 요약만 컨텍스트로 전달', async () => {
    const a = await signup('ai_user_1');
    const conv = (await a.req('POST', '/api/ai/conversations', { topic: 'career', context: '[진로] 겹치는 주제: 성장·탐구' })).json.conversation;
    const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ content: '진로가 고민돼요' }) });
    const events = await readSse(r as any);
    expect(events[0].ev).toBe('start');
    const text = events.filter((e) => e.ev === 'delta').map((e) => e.data.text).join('');
    expect(text).toContain('컨텍스트 있음');
    expect(events.at(-1)!.ev).toBe('done');
    const saved = (await a.req('GET', `/api/ai/conversations/${conv.id}`)).json.messages;
    expect(saved.map((m: any) => m.role)).toEqual(['user', 'assistant']);
    expect(saved[1].content).toBe(text);
  });
  it('공급자 인증 실패를 명확한 오류로 전달하고 사용량을 되돌림', async () => {
    const a = await signup('ai_user_2');
    const conv = (await a.req('POST', '/api/ai/conversations', {})).json.conversation;
    aiMode = '401';
    const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ content: '안녕' }) });
    const events = await readSse(r as any);
    aiMode = 'ok';
    expect(events.at(-1)!.ev).toBe('error');
    expect(events.at(-1)!.data.message).toMatch(/API 키/);
    expect((await a.req('GET', '/api/ai/status')).json.usedToday).toBe(0);
    // 재시도
    const r2 = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ retry: true }) });
    expect((await readSse(r2 as any)).at(-1)!.ev).toBe('done');
  });
  it('일일 무료 한도, 다른 사용자 대화 접근 차단, 미설정 시 503', async () => {
    const a = await signup('ai_user_3');
    const b = await signup('ai_user_4');
    const conv = (await a.req('POST', '/api/ai/conversations', {})).json.conversation;
    expect((await b.req('GET', `/api/ai/conversations/${conv.id}`)).status).toBe(404);
    for (let i = 0; i < 3; i++) {
      const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ content: `질문 ${i}` }) });
      await r.text();
    }
    expect((await a.req('POST', `/api/ai/conversations/${conv.id}/messages`, { content: '네 번째' })).status).toBe(429);
    const saved = config.ai.apiKey;
    config.ai.apiKey = '';
    const nc = await a.req('POST', `/api/ai/conversations/${conv.id}/messages`, { content: 'x' });
    config.ai.apiKey = saved;
    expect(nc.status).toBe(503);
    expect(nc.json.message).toMatch(/설정/);
  });
  it('Anthropic 형식 어댑터도 스트리밍을 처리', async () => {
    const a = await signup('ai_user_anth');
    const conv = (await a.req('POST', '/api/ai/conversations', {})).json.conversation;
    const saved = { ...config.ai };
    Object.assign(config.ai, { provider: 'anthropic', apiKey: 'anth-key', model: 'test-model' });
    const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ content: '안녕' }) });
    const events = await readSse(r as any);
    Object.assign(config.ai, saved);
    expect(events.filter((e) => e.ev === 'delta').map((e) => e.data.text).join('')).toBe('앤트로픽 형식 응답(system 있음)');
  });
  it('중지(연결 끊기) 시 부분 응답을 stopped로 저장', async () => {
    const a = await signup('ai_user_5');
    const conv = (await a.req('POST', '/api/ai/conversations', {})).json.conversation;
    aiMode = 'slow';
    const ac = new AbortController();
    const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: a.cookie }, body: JSON.stringify({ content: '천천히' }) });
    const reader = r.body!.getReader();
    let got = '';
    while (!got.includes('delta')) got += new TextDecoder().decode((await reader.read()).value);
    ac.abort();
    await new Promise((res) => setTimeout(res, 900));
    aiMode = 'ok';
    const msgs = (await a.req('GET', `/api/ai/conversations/${conv.id}`)).json.messages;
    expect(msgs.at(-1).status).toBe('stopped');
  });
});

describe('결제 — 서버 검증과 멱등성', () => {
  it('모의 결제: 금액은 서버가 확정, 승인 반복해도 이용권 1회만 부여', async () => {
    config.payment.mode = 'mock';
    const a = await signup('pay_mock_1');
    const o = await a.req('POST', '/api/billing/orders', { productId: 'ai_credit_10', amount: 1 });
    expect(o.json.order.amount).toBe(1000); // 브라우저가 보낸 금액(1)은 무시
    const r1 = await a.req('POST', '/api/billing/mock/approve', { orderId: o.json.order.id });
    const r2 = await a.req('POST', '/api/billing/mock/approve', { orderId: o.json.order.id });
    expect(r1.json.granted).toBe(true);
    expect(r2.json.granted).toBe(false);
    expect(r2.json.credits).toBe(10);
    const b = await signup('pay_mock_2');
    expect((await b.req('POST', '/api/billing/mock/approve', { orderId: o.json.order.id })).status).toBe(404);
  });
  it('토스(테스트 더블): 승인 검증·금액 불일치 거부·중복 승인·거절·웹훅 환불', async () => {
    config.payment.mode = 'toss';
    config.payment.tossClientKey = 'test_ck_fake';
    config.payment.tossSecretKey = 'test_sk_fake';
    config.payment.keyKind = 'test';
    const a = await signup('pay_toss_1');
    const o1 = (await a.req('POST', '/api/billing/orders', { productId: 'ai_credit_30' })).json.order;
    expect(o1.mode).toBe('toss_test');
    const mismatch = await a.req('POST', '/api/billing/confirm', { orderId: o1.id, paymentKey: 'pk_1', amount: 100 });
    expect(mismatch.status).toBe(400);
    expect((await a.req('GET', '/api/billing/orders')).json.credits).toBe(0);

    const o2 = (await a.req('POST', '/api/billing/orders', { productId: 'ai_credit_30' })).json.order;
    const ok = await a.req('POST', '/api/billing/confirm', { orderId: o2.id, paymentKey: 'pk_2', amount: o2.amount });
    expect(ok.json.granted).toBe(true);
    expect(ok.json.credits).toBe(30);
    const again = await a.req('POST', '/api/billing/confirm', { orderId: o2.id, paymentKey: 'pk_2', amount: o2.amount });
    expect(again.json.alreadyProcessed).toBe(true);
    expect(again.json.credits).toBe(30);

    const o3 = (await a.req('POST', '/api/billing/orders', { productId: 'ai_credit_10' })).json.order;
    const rej = await a.req('POST', '/api/billing/confirm', { orderId: o3.id, paymentKey: 'pk_reject', amount: o3.amount });
    expect(rej.status).toBe(400);
    expect(rej.json.message).toMatch(/카드사 거절/);

    // 웹훅: 취소 상태 → 서버가 토스 조회로 재검증 후 환불 처리(이용권 회수)
    tossPayments.get('pk_2').status = 'CANCELED';
    const wh = await fetch(base + '/api/billing/webhook/toss', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ eventType: 'PAYMENT_STATUS_CHANGED', data: { paymentKey: 'pk_2', orderId: o2.id, status: 'CANCELED' } }) });
    expect(wh.status).toBe(200);
    const after = (await a.req('GET', '/api/billing/orders')).json;
    expect(after.credits).toBe(0);
    expect(after.orders.find((x: any) => x.id === o2.id).status).toBe('refunded');
    // 같은 웹훅 재전송 → 중복 처리 없음
    await fetch(base + '/api/billing/webhook/toss', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ eventType: 'PAYMENT_STATUS_CHANGED', data: { paymentKey: 'pk_2', orderId: o2.id, status: 'CANCELED' } }) });
    expect((await a.req('GET', '/api/billing/orders')).json.credits).toBe(0);
  });
  it('관리자 환불은 관리자만, 이용권 모드에서 AI 상담 시 1회 차감', async () => {
    const admin = await signup('admin_user');
    const u = await signup('pay_toss_2');
    const o = (await u.req('POST', '/api/billing/orders', { productId: 'ai_credit_10' })).json.order;
    await u.req('POST', '/api/billing/confirm', { orderId: o.id, paymentKey: 'pk_3', amount: o.amount });
    config.ai.requireCredits = true;
    const conv = (await u.req('POST', '/api/ai/conversations', {})).json.conversation;
    const r = await fetch(`${base}/api/ai/conversations/${conv.id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: u.cookie }, body: JSON.stringify({ content: '이용권으로 질문' }) });
    await r.text();
    expect((await u.req('GET', '/api/billing/orders')).json.credits).toBe(9);
    config.ai.requireCredits = false;
    expect((await u.req('POST', `/api/billing/admin/orders/${o.id}/refund`, {})).status).toBe(403);
    expect((await admin.req('POST', `/api/billing/admin/orders/${o.id}/refund`, { reason: '테스트' })).status).toBe(200);
    expect((await u.req('GET', '/api/billing/orders')).json.credits).toBe(-1); // 이미 1회 사용 → 회수 후 -1 (운영 정책 결정 필요)
    config.payment.mode = 'disabled';
    expect((await u.req('POST', '/api/billing/orders', { productId: 'ai_credit_10' })).status).toBe(503);
  });
});

function wsConnect(cookie?: string) {
  return new Promise<{ ws: WebSocket; msgs: any[]; waitFor: (pred: (m: any) => boolean, ms?: number) => Promise<any> }>((resolve, reject) => {
    const ws = new WebSocket(wsBase, { headers: cookie ? { cookie, origin: 'http://localhost:5173' } : { origin: 'http://localhost:5173' } });
    const msgs: any[] = [];
    const waiters: { pred: (m: any) => boolean; res: (m: any) => void }[] = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      msgs.push(m);
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
    });
    ws.on('open', () => resolve({
      ws, msgs,
      waitFor: (pred, ms = 3000) => new Promise((res, rej) => {
        const found = msgs.find(pred);
        if (found) return res(found);
        const t = setTimeout(() => rej(new Error('timeout')), ms);
        waiters.push({ pred, res: (m) => { clearTimeout(t); res(m); } });
      }),
    }));
    ws.on('unexpected-response', (_req, res) => reject(new Error('HTTP ' + res.statusCode)));
    ws.on('error', reject);
  });
}

describe('실시간 아바타 공간 — 서로 다른 두 세션', () => {
  it('로그인 없이 접속 불가', async () => {
    await expect(wsConnect()).rejects.toThrow(/401/);
  });
  it('두 사용자가 같은 공간에서 서로의 입장·이동·채팅·퇴장을 실시간 확인', async () => {
    const a = await signup('world_a', '별하');
    const b = await signup('world_b', '달비');
    const A = await wsConnect(a.cookie);
    A.ws.send(JSON.stringify({ t: 'join', room: 'temple', color: '#EEB7DA' }));
    const wa = await A.waitFor((m) => m.t === 'welcome');
    expect(wa.players).toHaveLength(0);
    const B = await wsConnect(b.cookie);
    B.ws.send(JSON.stringify({ t: 'join', room: 'temple' }));
    const wb = await B.waitFor((m) => m.t === 'welcome');
    expect(wb.players.map((p: any) => p.nickname)).toContain('별하');
    const joined = await A.waitFor((m) => m.t === 'join');
    expect(joined.player.nickname).toBe('달비');

    // 이동 동기화
    await new Promise((r) => setTimeout(r, 300));
    A.ws.send(JSON.stringify({ t: 'move', x: wa.you.x + 1, z: wa.you.z - 1, ry: 1.2, anim: 'walk' }));
    const st = await B.waitFor((m) => m.t === 's' && m.p.some((x: any) => x[0] === wa.you.id && x[4] === 'walk'));
    const pos = st.p.find((x: any) => x[0] === wa.you.id && x[4] === 'walk');
    expect(pos[1]).toBeCloseTo(wa.you.x + 1, 1);
    expect(pos[4]).toBe('walk');

    // 순간이동 시도 → 서버가 보정
    await new Promise((r) => setTimeout(r, 200));
    A.ws.send(JSON.stringify({ t: 'move', x: 200, z: 200, ry: 0, anim: 'walk' }));
    const corr = await A.waitFor((m) => m.t === 'correct');
    expect(Math.hypot(corr.x - wa.you.x, corr.z - wa.you.z)).toBeLessThan(10);

    // 동작·채팅·공유 오브젝트(연등)
    A.ws.send(JSON.stringify({ t: 'emote', e: 'gassho' }));
    expect((await B.waitFor((m) => m.t === 'emote')).e).toBe('gassho');
    A.ws.send(JSON.stringify({ t: 'chat', text: '안녕하세요' }));
    expect((await B.waitFor((m) => m.t === 'chat')).text).toBe('안녕하세요');
    A.ws.send(JSON.stringify({ t: 'light', obj: 'lotus-3' }));
    expect((await B.waitFor((m) => m.t === 'light')).obj).toBe('lotus-3');

    // 개인정보 포함 채팅 차단
    await new Promise((r) => setTimeout(r, 1300));
    A.ws.send(JSON.stringify({ t: 'chat', text: '연락 010-1234-5678' }));
    expect((await A.waitFor((m) => m.t === 'notice' && /개인정보/.test(m.message))).message).toMatch(/개인정보/);

    // 공개 소원은 실시간 반영, 비공개는 반영 안 됨
    await b.req('POST', '/api/library/entries', { kind: 'wish', body: '비공개 연등', room: 'temple', visibility: 'private' });
    await b.req('POST', '/api/library/entries', { kind: 'wish', body: '공개 연등', room: 'temple', visibility: 'public' });
    const w = await A.waitFor((m) => m.t === 'wish');
    expect(w.wish.body).toBe('공개 연등');
    expect(A.msgs.some((m) => m.t === 'wish' && m.wish.body === '비공개 연등')).toBe(false);

    // 차단: B가 A를 차단하면 A의 채팅이 B에게 오지 않음
    B.ws.send(JSON.stringify({ t: 'block', id: wa.you.id }));
    await B.waitFor((m) => m.t === 'blocked');
    const before = B.msgs.filter((m) => m.t === 'chat').length;
    await new Promise((r) => setTimeout(r, 1300));
    A.ws.send(JSON.stringify({ t: 'chat', text: '들리나요' }));
    await new Promise((r) => setTimeout(r, 400));
    expect(B.msgs.filter((m) => m.t === 'chat').length).toBe(before);

    // 퇴장
    A.ws.close();
    const left = await B.waitFor((m) => m.t === 'leave');
    expect(left.id).toBe(wa.you.id);
    B.ws.close();
  });
  it('재접속(새로고침) 시 이전 연결을 대체', async () => {
    const a = await signup('world_c');
    const A1 = await wsConnect(a.cookie);
    A1.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    await A1.waitFor((m) => m.t === 'welcome');
    const closed = new Promise((r) => A1.ws.on('close', (code) => r(code)));
    const A2 = await wsConnect(a.cookie);
    A2.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    await A2.waitFor((m) => m.t === 'welcome');
    expect(await closed).toBe(4000);
    A2.ws.close();
  });
});
