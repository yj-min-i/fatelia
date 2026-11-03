// 다중 서버 실시간 공간 — 서버(노드) 2대가 같은 DB와 같은 브로커를 공유할 때,
// 서로 다른 노드에 접속한 사용자끼리 실시간으로 보이는지 검증한다.
//  · MemoryBroker를 공유(프로세스 내 시뮬레이션)
//  · RedisBroker + ioredis-mock(Redis 프로토콜 흉내 — 실제 Redis 서버 검증은 아님)
import { describe, it, expect, afterAll } from 'vitest';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_SIGNUP_PER_HOUR = '1000';
process.env.WORLD_ROOM_CAPACITY = '30';
const { createServer } = await import('../server/app');
const { openDb } = await import('../server/db');
const { MemoryBroker, createBroker } = await import('../server/broker');

type Srv = Awaited<ReturnType<typeof createServer>>;
const cleanup: (() => Promise<void>)[] = [];
afterAll(async () => { for (const f of cleanup.reverse()) await f(); });

async function cluster(kind: 'memory' | 'redis-mock') {
  const db = await openDb('', ':memory:');
  const shared = new MemoryBroker();
  const nodes: { srv: Srv; base: string; ws: string }[] = [];
  for (let i = 0; i < 2; i++) {
    const broker = kind === 'memory' ? shared : await createBroker('mock');
    const srv = await createServer({ db, broker, serveStatic: false });
    await new Promise<void>((r) => srv.server.listen(0, '127.0.0.1', () => r()));
    const port = (srv.server.address() as AddressInfo).port;
    nodes.push({ srv, base: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}/ws` });
    cleanup.push(async () => { await srv.world.close(); srv.server.close(); if (kind !== 'memory') await broker.close(); });
  }
  cleanup.push(async () => { await db.close(); });
  return nodes;
}

async function signup(base: string, username: string, nickname: string) {
  const r = await fetch(base + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1' }, body: JSON.stringify({ username, password: 'starlight123', nickname, agreeTerms: true }) });
  expect(r.status).toBe(201);
  return /fatelia_sid=([^;]*)/.exec(r.headers.get('set-cookie')!)![0];
}

function connect(url: string, cookie: string) {
  return new Promise<{ ws: WebSocket; msgs: any[]; closed: Promise<number>; waitFor: (p: (m: any) => boolean, ms?: number) => Promise<any> }>((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { cookie, origin: 'http://localhost:5173' } });
    const msgs: any[] = [];
    const closed = new Promise<number>((r) => ws.on('close', (c) => r(c)));
    ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
    ws.on('open', () => resolve({ ws, msgs, closed, waitFor: async (pred, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 30)); } throw new Error('timeout'); } }));
    ws.on('error', reject);
  });
}

for (const kind of ['memory', 'redis-mock'] as const) {
  describe(`두 서버 노드 간 실시간 공존 (${kind === 'memory' ? '공유 메모리 브로커' : 'Redis 브로커 + ioredis-mock'})`, () => {
    it('노드1의 A와 노드2의 B가 서로의 입장·이동·채팅·공개 소원·퇴장을 확인', async () => {
      const [n1, n2] = await cluster(kind);
      const ca = await signup(n1.base, `mn_a_${kind[0]}`, '노드하나');
      const cb = await signup(n2.base, `mn_b_${kind[0]}`, '노드둘');
      const A = await connect(n1.ws, ca);
      A.ws.send(JSON.stringify({ t: 'join', room: 'temple' }));
      const wa = await A.waitFor((m) => m.t === 'welcome');
      const B = await connect(n2.ws, cb);
      B.ws.send(JSON.stringify({ t: 'join', room: 'temple' }));
      const wb = await B.waitFor((m) => m.t === 'welcome');
      expect(wa.node).not.toBe(wb.node);
      expect(wb.instance).toBe(wa.instance);
      expect(wb.players.map((p: any) => p.nickname)).toContain('노드하나');
      expect((await A.waitFor((m) => m.t === 'join')).player.nickname).toBe('노드둘');
      expect((await A.waitFor((m) => m.t === 'count' && m.n === 2)).n).toBe(2);

      await new Promise((r) => setTimeout(r, 250));
      A.ws.send(JSON.stringify({ t: 'move', x: wa.you.x + 1.2, z: wa.you.z - 1, ry: 0.5, anim: 'walk' }));
      const st = await B.waitFor((m) => m.t === 's' && m.p.some((x: any) => x[0] === wa.you.id && x[4] === 'walk'));
      expect(st.p.find((x: any) => x[0] === wa.you.id)[1]).toBeCloseTo(wa.you.x + 1.2, 1);

      B.ws.send(JSON.stringify({ t: 'chat', text: '다른 서버에서 인사해요' }));
      expect((await A.waitFor((m) => m.t === 'chat')).text).toBe('다른 서버에서 인사해요');
      A.ws.send(JSON.stringify({ t: 'light', obj: 'lotus-5' }));
      expect((await B.waitFor((m) => m.t === 'light')).obj).toBe('lotus-5');

      // 노드1에 쓴 공개 소원이 노드2 접속자에게 전달
      await fetch(n1.base + '/api/library/entries', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', cookie: ca }, body: JSON.stringify({ kind: 'wish', body: '노드를 넘는 소원', room: 'temple', visibility: 'public' }) });
      expect((await B.waitFor((m) => m.t === 'wish')).wish.body).toBe('노드를 넘는 소원');

      // 같은 계정이 다른 노드로 재접속하면 이전 연결 종료
      const A2 = await connect(n2.ws, ca);
      A2.ws.send(JSON.stringify({ t: 'join', room: 'temple' }));
      await A2.waitFor((m) => m.t === 'welcome');
      expect(await A.closed).toBe(4000);

      A2.ws.close();
      expect((await B.waitFor((m) => m.t === 'leave' && m.id === wa.you.id)).id).toBe(wa.you.id);
      B.ws.close();
    });
  });
}

describe('정원 인원 초과 시 다음 방(인스턴스)으로 — 노드를 넘어 집계', () => {
  it('정원 1명일 때 두 번째 사용자는 다른 노드에서도 2번 방', async () => {
    const { config } = await import('../server/config');
    const saved = config.world.roomCapacity;
    config.world.roomCapacity = 1;
    const [n1, n2] = await cluster('memory');
    const ca = await signup(n1.base, 'cap_a', '첫째');
    const cb = await signup(n2.base, 'cap_b', '둘째');
    const A = await connect(n1.ws, ca); A.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    expect((await A.waitFor((m) => m.t === 'welcome')).instance).toBe(1);
    const B = await connect(n2.ws, cb); B.ws.send(JSON.stringify({ t: 'join', room: 'garden' }));
    expect((await B.waitFor((m) => m.t === 'welcome')).instance).toBe(2);
    config.world.roomCapacity = saved;
    A.ws.close(); B.ws.close();
  });
});
