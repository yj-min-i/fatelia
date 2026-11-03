// 실시간 아바타 공간 — 이 노드에 연결된 소켓을 관리하고, 방(인스턴스) 상태는 브로커로 다른 노드와 공유한다.
//  · presence:{방#번호}  (hash)  userId → 플레이어 상태 JSON(node, seen 포함)
//  · lights:{방#번호}    (hash)  오브젝트 → 켜진 시각
//  · room:{방#번호}      (채널)  join/leave/s(상태)/emote/chat/light/kick
//  · bus                 (채널)  공개 소원 추가·삭제, 계정 정지에 따른 퇴장
import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage, Server } from 'node:http';
import type { Db } from './db';
import { newId } from './db';
import { config } from './config';
import { userFromToken, parseCookieHeader, COOKIE, AuthUser, isSuspended, validNickname } from './auth';
import crypto from 'node:crypto';
import { verifyName } from './guestNames';
import { ROOMS, publicWishes } from './library';
import { cleanText } from './security';
import type { Broker } from './broker';
import type { Events, BusEvent } from './events';

type RoomKind = (typeof ROOMS)[number];
const BOUNDS: Record<RoomKind, number> = { garden: 26, temple: 44, church: 50, cathedral: 70 };
const SPAWN: Record<RoomKind, [number, number]> = { garden: [0, 14], temple: [0, 33], church: [0, 38], cathedral: [0, 54] };
const EMOTES = ['wave', 'bow', 'pray', 'sit', 'heart', 'gassho', 'kneel', 'meditate'] as const;
const ANIMS = ['idle', 'walk', 'sit', 'pray', 'gassho', 'bow', 'kneel', 'meditate', 'beads', 'candle', 'lantern'] as const;
const LIGHTABLE: Record<RoomKind, string[]> = {
  garden: ['tree-1', 'tree-2', 'tree-3', 'tree-4', 'tree-5', 'tree-6'],
  temple: Array.from({ length: 12 }, (_, i) => `lotus-${i + 1}`),
  church: ['candle-1', 'candle-2', 'candle-3', 'candle-4', 'candle-5'],
  cathedral: Array.from({ length: 14 }, (_, i) => `candle-${i + 1}`),
};
const LIGHT_TTL = 10 * 60 * 1000;
const STALE_MS = 35_000;

interface PublicState { id: string; nickname: string; color: string; look: string; x: number; z: number; ry: number; anim: string }
/** 아바타 외형 문자열(client/src/three/world/HumanAvatar.tsx encodeLook과 같은 형식) */
const LOOK_RE = /^(?:1;[fm];#[0-9a-f]{6};(?:long|buns|parted|pixie|buzzed);#[0-9a-f]{6};[01];(?:tee|long|robe);#[0-9a-f]{6};(?:pants|shorts|skirt);#[0-9a-f]{6};#[0-9a-f]{6}|2;[fm];#[0-9a-f]{6};(long|buns|parted|pixie|buzzed);#[0-9a-f]{6};[01];(tee|long|robe);#[0-9a-f]{6};(pants|shorts|skirt);#[0-9a-f]{6};#[0-9a-f]{6};(?:doll|cute|tofu|real))$/i;
interface Player extends PublicState {
  ws: WebSocket; connId: string; user: AuthUser; key: string; room: RoomKind;
  lastMoveAt: number; dirty: boolean; msgTimes: number[]; lastChatAt: number; lastChat: string; blocked: Set<string>;
}

export function attachWorld(server: Server, db: Db, broker: Broker, events: Events) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const node = config.nodeId + '-' + newId().slice(0, 6);
  const local = new Map<string, Player>(); // connId → player
  const roomSubs = new Map<string, () => Promise<void>>(); // 인스턴스 채널 구독(로컬 인원이 있을 때만)
  const alive = new WeakMap<WebSocket, boolean>();

  const pub = (p: Player): PublicState => ({ id: p.user.id, nickname: p.user.nickname, color: p.color, look: p.look, x: p.x, z: p.z, ry: p.ry, anim: p.anim });
  const send = (ws: WebSocket, msg: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
  const localIn = (key: string) => [...local.values()].filter((p) => p.key === key);
  const writePresence = (p: Player) => broker.hset(`presence:${p.key}`, p.user.id, JSON.stringify({ ...pub(p), node, conn: p.connId, seen: Date.now() }));

  async function presence(key: string) {
    const all = await broker.hgetall(`presence:${key}`);
    const out: (PublicState & { node: string; conn: string; seen: number })[] = [];
    for (const [uid, raw] of Object.entries(all)) {
      try {
        const v = JSON.parse(raw);
        if (Date.now() - v.seen > STALE_MS) { await broker.hdel(`presence:${key}`, uid); continue; } // 종료된 노드의 잔여 정보 정리
        out.push(v);
      } catch { await broker.hdel(`presence:${key}`, uid); }
    }
    return out;
  }

  async function pickInstance(room: RoomKind) {
    for (let no = 1; no < 100; no++) {
      const key = `${room}#${no}`;
      if ((await presence(key)).length < config.world.roomCapacity) return { key, no };
    }
    throw new Error('rooms full');
  }

  async function ensureSub(key: string) {
    if (roomSubs.has(key)) return;
    roomSubs.set(key, async () => {});
    const off = await broker.subscribe(`room:${key}`, (m) => onRoomMessage(key, m));
    roomSubs.set(key, off);
  }
  async function dropSubIfEmpty(key: string) {
    if (localIn(key).length) return;
    const off = roomSubs.get(key);
    roomSubs.delete(key);
    await off?.();
  }

  async function broadcastCount(key: string) {
    const n = (await presence(key)).length;
    for (const p of localIn(key)) send(p.ws, { t: 'count', n, capacity: config.world.roomCapacity });
  }

  /** 다른 노드(또는 이 노드)에서 온 방 메시지를 로컬 소켓에 전달 */
  function onRoomMessage(key: string, m: any) {
    const members = localIn(key);
    switch (m.t) {
      case 'join':
        for (const p of members) if (p.user.id !== m.player.id && !p.blocked.has(m.player.id)) send(p.ws, { t: 'join', player: m.player });
        broadcastCount(key);
        break;
      case 'leave':
        for (const p of members) if (p.user.id !== m.id) send(p.ws, { t: 'leave', id: m.id });
        broadcastCount(key);
        break;
      case 's':
        for (const p of members) {
          const list = m.p.filter((x: any[]) => x[0] !== p.user.id && !p.blocked.has(x[0]));
          if (list.length) send(p.ws, { t: 's', p: list });
        }
        break;
      case 'emote': case 'chat':
        for (const p of members) if (!p.blocked.has(m.id)) send(p.ws, m);
        break;
      case 'light':
        for (const p of members) send(p.ws, m);
        break;
      case 'kick':
        for (const p of members) if (p.user.id === m.userId && p.connId !== m.except) { p.ws.close(4000, 'replaced'); leave(p); }
        break;
    }
  }

  const offBus = events.on((e: BusEvent) => {
    if (e.t === 'public-wish') for (const p of local.values()) { if (p.room === e.wish.room) send(p.ws, { t: 'wish', wish: e.wish }); }
    if (e.t === 'public-wish-removed') for (const p of local.values()) { if (p.room === e.room) send(p.ws, { t: 'wish-removed', id: e.id }); }
    if (e.t === 'kick-user') for (const p of [...local.values()]) if (p.user.id === e.userId) { send(p.ws, { t: 'notice', message: e.reason ? `이용이 제한되어 공간에서 나가게 되었어요. 사유: ${e.reason}` : '계정 상태가 바뀌어 연결을 종료했어요.' }); p.ws.close(e.code, 'kicked'); leave(p); }
  });

  // ── 포트폴리오 모드: 로그인 없는 게스트 ─────────────
  const PERSONAL = /(\d{2,3}[-\s]?\d{3,4}[-\s]?\d{4})|([\w.+-]+@[\w-]+\.[\w.]+)/;
  const guestConns = new Map<string, number>(); // IP별 동시 접속 수(메모리)
  const GUEST_PER_IP = 4;
  const WISH_TTL = 24 * 3600 * 1000;
  async function guestUser(nickRaw: string | null, token: string | null): Promise<AuthUser> {
    const nick = cleanText(nickRaw || '', 12);
    // 닉네임은 서버에 보관된(이 브라우저 토큰이 주인인) 이름만 쓴다. 아니면 임시 이름.
    const owned = validNickname(nick) && !PERSONAL.test(nick) ? await verifyName(db, nick, token).catch(() => null) : null;
    const nickname = owned || `여행자${crypto.randomInt(1000, 9999)}`;
    return { id: 'g_' + crypto.randomBytes(6).toString('hex'), username: '', nickname, avatarColor: '#9274CF', isAdmin: false, createdAt: Date.now(),
      email: null, emailVerified: false, hasPassword: false, suspendedUntil: null, suspendReason: null };
  }
  /** 게스트 공개 소원: DB에 남기지 않고 브로커 해시(메모리 또는 Redis)에 24시간만 보관 */
  async function guestWishes(room: string, limit: number) {
    const all = await broker.hgetall(`gwish:${room}`);
    const list = Object.entries(all).map(([id, v]) => { try { return { id, ...JSON.parse(v) }; } catch { return null; } }).filter(Boolean) as any[];
    const now = Date.now();
    for (const w of list) if (now - w.createdAt > WISH_TTL) await broker.hdel(`gwish:${room}`, w.id);
    const fresh = list.filter((w) => now - w.createdAt <= WISH_TTL).sort((a, b) => b.createdAt - a.createdAt);
    for (const w of fresh.slice(60)) await broker.hdel(`gwish:${room}`, w.id);
    return fresh.slice(0, limit);
  }

  server.on('upgrade', async (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname !== '/ws') return; // 다른 업그레이드(vite HMR 등)는 무시
    const origin = req.headers.origin;
    if (origin && !config.allowedOrigins.includes(origin) && origin !== config.publicOrigin) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    if (config.portfolio) {
      // 운영(리버스 프록시 1단 뒤)에서는 프록시가 붙인 X-Forwarded-For의 마지막 값이 실제 접속 IP(express의 trust proxy 1과 같은 기준)
      const xff = config.isProd ? String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean).pop() : '';
      const ip = xff || req.socket.remoteAddress || 'anon';
      if ((guestConns.get(ip) || 0) >= GUEST_PER_IP) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
      const guest = await guestUser(url.searchParams.get('nick'), url.searchParams.get('gt'));
      wss.handleUpgrade(req, socket, head, (ws) => {
        guestConns.set(ip, (guestConns.get(ip) || 0) + 1);
        ws.on('close', () => { const n = (guestConns.get(ip) || 1) - 1; if (n > 0) guestConns.set(ip, n); else guestConns.delete(ip); });
        onConnection(ws, guest);
      });
      return;
    }
    let user: AuthUser | null = null;
    try { user = await userFromToken(db, parseCookieHeader(req.headers.cookie)[COOKIE]); } catch { /* DB 오류 */ }
    if (!user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    if (isSuspended(user)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, user!));
  });

  async function leave(p: Player) {
    if (!local.has(p.connId)) return;
    local.delete(p.connId);
    const all = await broker.hgetall(`presence:${p.key}`);
    try { if (all[p.user.id] && JSON.parse(all[p.user.id]).conn === p.connId) await broker.hdel(`presence:${p.key}`, p.user.id); } catch { /* ignore */ }
    await broker.publish(`room:${p.key}`, { t: 'leave', id: p.user.id });
    await dropSubIfEmpty(p.key);
  }

  function onConnection(ws: WebSocket, user: AuthUser) {
    let me: Player | null = null;
    let joining = false;
    const msgTimes: number[] = [];
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));

    ws.on('message', async (raw) => {
      let msg: any;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      const now = Date.now();
      while (msgTimes.length && now - msgTimes[0] > 1000) msgTimes.shift();
      if (msgTimes.length > 40) return; // 초당 메시지 제한
      msgTimes.push(now);
      try {
        switch (msg?.t) {
          case 'join': {
            if (me || joining) return;
            const room = ROOMS.includes(msg.room) ? (msg.room as RoomKind) : null;
            if (!room) return send(ws, { t: 'error', message: '알 수 없는 공간입니다.' });
            joining = true;
            const connId = newId('c');
            // 같은 계정이 같은 공간에 이미 있으면(새로고침·다른 창·다른 서버) 이전 연결을 종료
            for (let no = 1; no < 100; no++) {
              const key = `${room}#${no}`;
              const pres = await presence(key);
              if (!pres.length && no > 1) break;
              if (pres.some((x) => x.id === user.id)) {
                await broker.publish(`room:${key}`, { t: 'kick', userId: user.id, except: connId });
                await broker.hdel(`presence:${key}`, user.id);
              }
            }
            const { key, no } = await pickInstance(room);
            const blocked = new Set<string>(config.portfolio ? [] : (await db.all('SELECT blocked_user_id FROM blocks WHERE user_id = ?', [user.id])).map((r: any) => r.blocked_user_id));
            const color = /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : user.avatarColor;
            const [sx, sz] = SPAWN[room];
            const look = typeof msg.look === 'string' && LOOK_RE.test(msg.look) ? msg.look : '';
            me = { id: user.id, nickname: user.nickname, color, look, x: sx + (Math.random() - 0.5) * 4, z: sz + (Math.random() - 0.5) * 2, ry: Math.PI, anim: 'idle',
              ws, connId, user, key, room, lastMoveAt: now, dirty: false, msgTimes, lastChatAt: 0, lastChat: '', blocked };
            local.set(connId, me);
            await ensureSub(key);
            await writePresence(me);
            const others = (await presence(key)).filter((x) => x.id !== user.id && !blocked.has(x.id)).map(({ node: _n, conn: _c, seen: _s, ...rest }) => rest);
            const lightsRaw = await broker.hgetall(`lights:${key}`);
            const lights = Object.entries(lightsRaw).filter(([, t]) => Date.now() - Number(t) < LIGHT_TTL).map(([k]) => k);
            send(ws, { t: 'welcome', you: pub(me), room, instance: no, capacity: config.world.roomCapacity, players: others, wishes: config.portfolio ? await guestWishes(room, 40) : await publicWishes(db, room, user.id, 40), lights, node, guest: config.portfolio });
            await broker.publish(`room:${key}`, { t: 'join', player: pub(me) });
            joining = false;
            break;
          }
          case 'move': {
            if (!me) return;
            let x = Number(msg.x), z = Number(msg.z);
            const ry = Number(msg.ry);
            if (![x, z, ry].every(Number.isFinite)) return;
            const dt = Math.max(0.05, (now - me.lastMoveAt) / 1000);
            const dist = Math.hypot(x - me.x, z - me.z);
            const allowed = config.world.maxSpeed * dt * 1.6 + 0.6;
            let corrected = false;
            if (dist > allowed) { const k = allowed / dist; x = me.x + (x - me.x) * k; z = me.z + (z - me.z) * k; corrected = true; } // 순간이동·속도 조작 제한
            const R = BOUNDS[me.room];
            const r = Math.hypot(x, z);
            if (r > R) { x = (x / r) * R; z = (z / r) * R; corrected = true; }
            me.x = x; me.z = z; me.ry = ry; me.lastMoveAt = now;
            if (ANIMS.includes(msg.anim)) me.anim = msg.anim;
            me.dirty = true;
            if (corrected) send(ws, { t: 'correct', x, z });
            break;
          }
          case 'emote':
            if (!me || !EMOTES.includes(msg.e)) return;
            await broker.publish(`room:${me.key}`, { t: 'emote', id: me.user.id, e: msg.e });
            break;
          case 'light': {
            if (!me) return;
            const obj = String(msg.obj || '');
            if (!LIGHTABLE[me.room].includes(obj)) return;
            await broker.hset(`lights:${me.key}`, obj, String(now));
            await broker.publish(`room:${me.key}`, { t: 'light', obj, by: me.user.nickname });
            break;
          }
          case 'chat': {
            if (!me) return;
            const text = cleanText(msg.text, 120);
            if (!text) return;
            if (now - me.lastChatAt < 1200) return send(ws, { t: 'notice', message: '채팅은 잠시 간격을 두고 보내 주세요.' });
            if (text === me.lastChat && now - me.lastChatAt < 15000) return send(ws, { t: 'notice', message: '같은 메시지를 반복해서 보낼 수 없어요.' });
            if (PERSONAL.test(text)) return send(ws, { t: 'notice', message: '개인정보 보호를 위해 전화번호·이메일은 공개 채팅에 보낼 수 없어요.' });
            me.lastChatAt = now; me.lastChat = text;
            await broker.publish(`room:${me.key}`, { t: 'chat', id: me.user.id, nickname: me.user.nickname, text, at: now });
            break;
          }
          case 'block': {
            if (!me) return;
            const target = String(msg.id || '');
            if (!target || target === user.id) return;
            if (!config.portfolio) await db.run('INSERT INTO blocks (user_id, blocked_user_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [user.id, target, now]);
            me.blocked.add(target);
            send(ws, { t: 'blocked', id: target });
            break;
          }
          case 'unblock':
            if (!me) return;
            if (!config.portfolio) await db.run('DELETE FROM blocks WHERE user_id = ? AND blocked_user_id = ?', [user.id, String(msg.id || '')]);
            me.blocked.delete(String(msg.id || ''));
            break;
          case 'report': {
            if (!me) return;
            if (config.portfolio) return send(ws, { t: 'notice', message: '체험판에는 운영자 신고 창구가 없어요. 아바타를 눌러 차단해 주세요.' });
            const target = String(msg.id || '');
            if (!target || target === user.id) return;
            await db.run('INSERT INTO reports (id, reporter_id, target_user_id, room, reason, excerpt, created_at) VALUES (?,?,?,?,?,?,?)', [newId('r_'), user.id, target, me.key, cleanText(msg.reason, 200) || '사유 미기재', cleanText(msg.excerpt, 300), now]);
            send(ws, { t: 'notice', message: '신고가 접수되었습니다. 운영자가 확인합니다.' });
            break;
          }
          case 'wish': {
            // 포트폴리오 모드 전용: 게스트 공개 소원(DB 저장 없음, 24시간 뒤 사라짐)
            if (!me || !config.portfolio) return;
            const body = cleanText(msg.body, 140);
            const kind = msg.kind === 'prayer' ? 'prayer' : 'wish';
            if (!body) return;
            if (PERSONAL.test(body)) return send(ws, { t: 'notice', message: '개인정보 보호를 위해 전화번호·이메일은 공개 소원에 적을 수 없어요.' });
            if (now - (me as any).lastWishAt < 20000) return send(ws, { t: 'notice', message: '공개 소원은 잠시 간격을 두고 올려 주세요.' });
            (me as any).lastWishAt = now;
            const wish = { id: newId('gw_'), body, kind, nickname: me.user.nickname, createdAt: now, room: me.room };
            await broker.hset(`gwish:${me.room}`, wish.id, JSON.stringify({ body, kind, nickname: wish.nickname, createdAt: now, room: me.room }));
            events.emit({ t: 'public-wish', wish });
            break;
          }
          case 'ping': send(ws, { t: 'pong', at: msg.at }); break;
        }
      } catch (e: any) {
        joining = false;
        console.error('[world] 메시지 처리 오류', e?.message);
      }
    });
    ws.on('close', () => { if (me) leave(me); });
    ws.on('error', () => { /* close가 뒤따름 */ });
  }

  // 10Hz: 이 노드의 변경된 아바타 상태를 인스턴스별로 묶어 발행
  const tick = setInterval(() => {
    const byKey = new Map<string, any[]>();
    for (const p of local.values()) {
      if (!p.dirty) continue;
      p.dirty = false;
      if (!byKey.has(p.key)) byKey.set(p.key, []);
      byKey.get(p.key)!.push([p.user.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(2), p.anim]);
    }
    for (const [key, list] of byKey) broker.publish(`room:${key}`, { t: 's', p: list }).catch(() => {});
  }, 100);

  // 접속 정보 갱신(다른 노드가 늦게 들어온 사람에게 정확한 위치를 보여 줄 수 있도록) + 끊긴 소켓 정리
  const heartbeat = setInterval(() => {
    for (const p of local.values()) writePresence(p).catch(() => {});
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) { ws.terminate(); continue; }
      alive.set(ws, false);
      ws.ping();
    }
  }, 10_000);

  return {
    wss, node,
    stats: () => [...local.values()].map((p) => ({ key: p.key, user: p.user.username })),
    async close() {
      clearInterval(tick); clearInterval(heartbeat);
      for (const p of [...local.values()]) await leave(p).catch(() => {});
      for (const off of roomSubs.values()) await off().catch(() => {});
      await (await offBus)().catch(() => {});
      for (const c of wss.clients) c.terminate();
      wss.close();
    },
  };
}
