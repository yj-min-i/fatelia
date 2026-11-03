import crypto from 'node:crypto';
// 포트폴리오 모드 통합 테스트 — 로그인·결제 없이 누구나 이용하는 공개 데모.
// AI 공급자는 이 파일 안의 테스트 더블(OpenAI 호환 스트리밍)로 대체한다. 실제 AI 연동 검증이 아님.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

process.env.NODE_ENV = 'test';
process.env.PORTFOLIO_MODE = 'true';
process.env.PAYMENT_MODE = 'mock'; // 켜 두어도 포트폴리오 모드에서는 꺼져야 함
process.env.AI_GUEST_DAILY = '3';
process.env.AI_GLOBAL_DAILY_LIMIT = '5';
process.env.AI_REPORT_COST = '2';
process.env.AI_GUEST_PER_MINUTE = '50';

const { createServer } = await import('../server/app');
const { openDb } = await import('../server/db');
const { config } = await import('../server/config');

let base = '', wsBase = '';
let srv: Awaited<ReturnType<typeof createServer>>;
let fake: http.Server;
let lastAiBody: any = null;
const listen = (s: http.Server) => new Promise<number>((res) => s.listen(0, '127.0.0.1', () => res((s.address() as AddressInfo).port)));
const req = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const r = await fetch(base + path, { method, headers: { 'x-fatelia-request': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  let json: any; try { json = JSON.parse(t); } catch { json = t; }
  return { status: r.status, json, setCookie: r.headers.get('set-cookie') };
};
async function sse(path: string, body: unknown) {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1' }, body: JSON.stringify(body) });
  const text = await r.text();
  if (!r.headers.get('content-type')?.includes('event-stream')) return { status: r.status, json: JSON.parse(text), events: [] as any[] };
  return { status: r.status, json: null, events: text.split('\n\n').filter(Boolean).map((b) => ({ ev: /event: (.*)/.exec(b)?.[1], data: JSON.parse(/data: (.*)/.exec(b)?.[1] || 'null') })) };
}

const tokens = new Map<string, string>();
const tok = (nick: string) => { if (!tokens.has(nick)) tokens.set(nick, crypto.randomBytes(32).toString('base64url')); return tokens.get(nick)!; };
async function claim(nick: string, token = tok(nick)) {
  const r = await fetch(base + '/api/guest/nickname', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', 'x-guest-token': token }, body: JSON.stringify({ nickname: nick }) });
  return { status: r.status, json: await r.json() };
}
const LOOK = '2;f;#efc3a3;long;#3b2a20;0;long;#f4efe7;skirt;#4a5a8a;#2b2a33;tofu';
function guest(nick: string, room = 'garden', token = tok(nick)) {
  const ws = new WebSocket(`${wsBase}?nick=${encodeURIComponent(nick)}&gt=${encodeURIComponent(token)}`);
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  const until = (pred: (m: any) => boolean, ms = 4000) => new Promise<any>((res, rej) => {
    const t0 = Date.now();
    const iv = setInterval(() => { const m = msgs.find(pred); if (m) { clearInterval(iv); res(m); } else if (Date.now() - t0 > ms) { clearInterval(iv); rej(new Error('timeout')); } }, 20);
  });
  const opened = new Promise<void>((res, rej) => { ws.once('open', () => { ws.send(JSON.stringify({ t: 'join', room, color: '#EEB7DA', look: LOOK })); res(); }); ws.once('error', rej); });
  return { ws, msgs, until, opened, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}

beforeAll(async () => {
  srv = await createServer({ db: await openDb('', ':memory:'), serveStatic: false });
  const port = await listen(srv.server);
  base = `http://127.0.0.1:${port}`;
  wsBase = `ws://127.0.0.1:${port}/ws`;
  fake = http.createServer((rq, rs) => {
    let body = '';
    rq.on('data', (d) => (body += d));
    rq.on('end', () => {
      lastAiBody = JSON.parse(body || '{}');
      rs.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const t of ['체험판 ', '응답']) rs.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`);
      rs.end('data: [DONE]\n\n');
    });
  });
  const fp = await listen(fake);
  Object.assign(config.ai, { provider: 'openai_compatible', baseUrl: `http://127.0.0.1:${fp}`, apiKey: 'k', model: 'm' });
});
afterAll(async () => { await srv.world.close(); srv.server.close(); fake.close(); await srv.db.close(); });

describe('포트폴리오 모드 — 계정·결제 없음', () => {
  it('상태: 포트폴리오 표시, 결제 꺼짐(모의 결제 설정을 무시)', async () => {
    const s = (await req('GET', '/api/status')).json;
    expect(s.portfolio).toBe(true);
    expect(s.features.payment).toBeUndefined();
    expect(config.payment.mode).toBe('disabled');
  });
  it('계정 API는 열리지 않고 /me는 portfolio 플래그만 돌려줌', async () => {
    expect((await req('GET', '/api/auth/me')).json).toEqual({ user: null, portfolio: true });
    const su = await req('POST', '/api/auth/signup', { username: 'someone', password: 'starlight123', nickname: '누군가', agreeTerms: true });
    expect(su.status).toBe(404);
    expect(su.setCookie).toBeNull();
    expect((await req('GET', '/api/auth/oauth/kakao/start')).status).toBe(404);
  });
  it('결제·서재·관리자 API도 닫힘, 서버에 회원 테이블 기록 없음', async () => {
    for (const p of ['/api/billing/products', '/api/library/entries', '/api/admin/reports', '/api/dev/mailbox']) expect((await req('GET', p)).status).toBe(404);
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM users'))!.n).toBe(0);
  });
});

describe('포트폴리오 모드 — 게스트 실시간 공간', () => {
  it('닉네임 보관: 중복이면 안내 문구, 내 이름은 다시 정할 수 있음, 대소문자·공백 차이도 같은 이름', async () => {
    expect((await claim('별하')).status).toBe(200);
    const dup = await claim('별하', tok('남'));
    expect(dup.status).toBe(409);
    expect(dup.json.message).toMatch(/이미 다른 여행자가 쓰고 있는 이름/);
    expect((await claim(' 별 하 ', tok('남2'))).status).toBe(409);
    expect((await claim('Moon')).status).toBe(200);
    expect((await claim('moon', tok('남3'))).status).toBe(409);
    const chk = await (await fetch(base + '/api/guest/nickname/check?name=' + encodeURIComponent('별하'), { headers: { 'x-guest-token': tok('남') } })).json();
    expect(chk).toMatchObject({ available: false, reason: 'taken' });
    const mine = await (await fetch(base + '/api/guest/nickname/check?name=' + encodeURIComponent('별하'), { headers: { 'x-guest-token': tok('별하') } })).json();
    expect(mine.available).toBe(true);
    expect((await claim('운영자', tok('x1'))).status).toBe(400);
    expect((await claim('010-1234-5678', tok('x2'))).status).toBe(400);
    // 한 브라우저는 이름 하나: 새 이름을 정하면 예전 이름은 풀림
    expect((await claim('새이름', tok('Moon'))).status).toBe(200);
    expect((await claim('Moon', tok('남3'))).status).toBe(200);
    // 90일 넘게 쓰지 않은 이름은 다른 사람이 쓸 수 있음
    await srv.db.run('UPDATE guest_names SET last_seen = ? WHERE nickname = ?', [Date.now() - 91 * 24 * 3600 * 1000, '새이름']);
    expect((await claim('새이름', tok('남4'))).status).toBe(200);
    // 서버에는 토큰 원문이 아니라 해시만
    const row = await srv.db.get<any>('SELECT token_hash FROM guest_names WHERE nickname = ?', ['별하']);
    expect(row.token_hash).not.toBe(tok('별하'));
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('남의 닉네임으로 실시간 접속하면 임시 이름이 붙음', async () => {
    const x = guest('별하', 'garden', tok('사칭'));
    await x.opened;
    const wx = await x.until((m) => m.t === 'welcome');
    expect(wx.you.nickname).toMatch(/^여행자\d{4}$/);
    await new Promise((r) => { x.ws.once('close', r); x.ws.close(); });
  });
  it('로그인 없이 두 게스트가 서로를 보고 채팅·공개 소원을 주고받음', async () => {
    await claim('달비');
    const a = guest('별하');
    await a.opened;
    const wa = await a.until((m) => m.t === 'welcome');
    expect(wa.you.nickname).toBe('별하');
    expect(wa.guest).toBe(true);
    const b = guest('달비');
    await b.opened;
    const wb = await b.until((m) => m.t === 'welcome');
    expect(wb.players.map((p: any) => p.nickname)).toContain('별하');
    expect(wb.players.find((p: any) => p.nickname === '별하').look).toBe(LOOK); // 아바타 외형도 전달
    await a.until((m) => m.t === 'join' && m.player.nickname === '달비');

    a.send({ t: 'chat', text: '안녕하세요' });
    expect((await b.until((m) => m.t === 'chat')).text).toBe('안녕하세요');

    a.send({ t: 'wish', kind: 'wish', body: '모두 행복하길' });
    const w = await b.until((m) => m.t === 'wish');
    expect(w.wish).toMatchObject({ body: '모두 행복하길', nickname: '별하' });
    // 개인정보가 담긴 공개 소원은 거부
    b.send({ t: 'wish', kind: 'wish', body: '연락 주세요 010-1234-5678' });
    expect((await b.until((m) => m.t === 'notice' && /전화번호/.test(m.message))).message).toBeTruthy();

    // 새로 들어온 게스트도 공개 소원을 받음(DB가 아닌 브로커 보관)
    const c = guest('<script>');
    await c.opened;
    const wc = await c.until((m) => m.t === 'welcome');
    expect(wc.you.nickname).toMatch(/^여행자\d{4}$/); // 잘못된 닉네임은 임시 이름으로
    expect(wc.wishes.map((x: any) => x.body)).toContain('모두 행복하길');
    expect((await srv.db.get<any>("SELECT COUNT(*) AS n FROM entries"))!.n).toBe(0);

    // 차단은 이번 접속에서만(메모리), 신고는 안내만
    b.send({ t: 'block', id: wa.you.id });
    await b.until((m) => m.t === 'blocked');
    b.send({ t: 'report', id: wa.you.id, reason: 'x' });
    await b.until((m) => m.t === 'notice' && /차단/.test(m.message));
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM blocks'))!.n).toBe(0);
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM reports'))!.n).toBe(0);

    await Promise.all([a, b, c].map((g) => new Promise((r) => { g.ws.once('close', r); g.ws.close(); })));
    await new Promise((r) => setTimeout(r, 200));
  });
  it('같은 IP의 동시 접속은 4개까지', async () => {
    const gs = [1, 2, 3, 4].map((i) => guest('여행' + i));
    await Promise.all(gs.map((g) => g.opened));
    const fifth = new WebSocket(`${wsBase}?nick=x`);
    const code = await new Promise<number>((res) => { fifth.on('unexpected-response', (_q, r) => res(r.statusCode!)); fifth.on('open', () => res(101)); });
    expect(code).toBe(429);
    for (const g of gs) g.ws.close();
  });
});

describe('포트폴리오 모드 — 게스트 AI(대화는 서버에 저장하지 않음)', () => {
  it('상담: 브라우저가 보낸 대화로 응답, DB에 상담 기록 없음, 방문자 하루 한도', async () => {
    const st = (await req('GET', '/api/ai/guest/status')).json;
    expect(st).toMatchObject({ configured: true, dailyLimit: 3, usedToday: 0 });
    const r = await sse('/api/ai/guest/chat', { messages: [{ role: 'user', content: '요즘 고민이 있어요' }], context: '[연애] 겹치는 주제: 소통' });
    expect(r.events.filter((e) => e.ev === 'delta').map((e) => e.data.text).join('')).toBe('체험판 응답');
    expect(lastAiBody.messages[0].content).toContain('겹치는 주제: 소통'); // 공유를 고른 요약만 시스템 안내에 포함
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM messages'))!.n).toBe(0);
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM conversations'))!.n).toBe(0);
    // 마지막 메시지가 사용자 질문이 아니면 거부(사용량 차감 없음)
    expect((await sse('/api/ai/guest/chat', { messages: [{ role: 'assistant', content: 'x' }] })).status).toBe(400);
    expect((await req('GET', '/api/ai/guest/status')).json.usedToday).toBe(1);
  });
  it('서술형 리포트: 동의 필요, 결과는 응답으로만 돌려줌, 비용 2회 차감 후 하루 한도 초과', async () => {
    expect((await sse('/api/ai/guest/report', { chapter: 'love', context: '요약' })).status).toBe(400);
    const r = await sse('/api/ai/guest/report', { consent: true, chapter: 'love', chapterTitle: '연애·결혼', context: '[연애] 사주 근거' });
    expect(r.events.find((e) => e.ev === 'done')!.data.text).toBe('체험판 응답');
    expect((await srv.db.get<any>('SELECT COUNT(*) AS n FROM entries'))!.n).toBe(0);
    expect((await req('GET', '/api/ai/guest/status')).json.usedToday).toBe(3);
    const over = await sse('/api/ai/guest/chat', { messages: [{ role: 'user', content: '한 번 더' }] });
    expect(over.status).toBe(429);
    expect(over.json.error).toBe('daily_limit');
  });
  it('서비스 전체 하루 상한(AI_GLOBAL_DAILY_LIMIT)에 도달하면 다른 방문자도 거부', async () => {
    // 지금까지 3회 사용, 상한 5. 다른 방문자 흉내: 방문자 한도를 넉넉히 늘리고 2회 더 사용 → 6번째 거부
    config.ai.guestDaily = 100;
    for (let i = 0; i < 2; i++) expect((await sse('/api/ai/guest/chat', { messages: [{ role: 'user', content: '질문' + i }] })).status).toBe(200);
    const r = await sse('/api/ai/guest/chat', { messages: [{ role: 'user', content: '초과' }] });
    expect(r.status).toBe(429);
    expect(r.json.error).toBe('global_limit');
    expect((await req('GET', '/api/ai/guest/status')).json.globalLeft).toBe(0);
  });
  it('AI 공급자 오류 시 사용량을 되돌림', async () => {
    config.ai.globalDaily = 100;
    const before = (await req('GET', '/api/ai/guest/status')).json.usedToday;
    const saved = config.ai.baseUrl;
    config.ai.baseUrl = 'http://127.0.0.1:1';
    const r = await sse('/api/ai/guest/chat', { messages: [{ role: 'user', content: '오류 시험' }] });
    expect(r.events.some((e) => e.ev === 'error')).toBe(true);
    expect((await req('GET', '/api/ai/guest/status')).json.usedToday).toBe(before);
    config.ai.baseUrl = saved;
  });
});
