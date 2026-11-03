import { useCallback, useEffect, useRef, useState } from 'react';

export type Anim = 'idle' | 'walk' | 'sit' | 'pray' | 'gassho' | 'bow' | 'kneel' | 'meditate' | 'beads' | 'candle' | 'lantern';
export interface RemotePlayer {
  id: string; nickname: string; color: string; look?: string;
  x: number; z: number; ry: number; anim: Anim;
  tx: number; tz: number; tr: number; // 보간 목표
  bubble?: string; bubbleAt?: number;
  emote?: string; emoteAt?: number;
}
export interface PublicWish { id: string; body: string; kind: string; nickname: string; createdAt: number; room: string }
export interface ChatLine { id: string; nickname: string; text: string; at: number; system?: boolean; userId?: string }
export type ConnStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'unauthorized' | 'solo';

export function useWorldSocket(opts: { room: string; enabled: boolean; color: string; look?: string; /** 게스트 닉네임 소유 증명 토큰 */ token?: string; /** 포트폴리오 데모 게스트 닉네임 */ nick?: string; onCorrect?: (x: number, z: number) => void; onWelcome?: (me: { x: number; z: number; ry: number }) => void }) {
  const { room, enabled, color, look } = opts;
  const [status, setStatus] = useState<ConnStatus>(enabled ? 'connecting' : 'solo');
  const [players, setPlayers] = useState<RemotePlayer[]>([]);
  const playersRef = useRef(new Map<string, RemotePlayer>());
  const [count, setCount] = useState(0);
  const [instance, setInstance] = useState(0);
  const [capacity, setCapacity] = useState(0);
  const [wishes, setWishes] = useState<PublicWish[]>([]);
  const [lights, setLights] = useState<Set<string>>(new Set());
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const meIdRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const retry = useRef(0);
  const stopped = useRef(false);
  const cbs = useRef(opts);
  cbs.current = opts;

  const sync = () => setPlayers([...playersRef.current.values()]);
  const sys = (text: string) => setChat((c) => [...c.slice(-60), { id: 'sys' + Date.now() + Math.random(), nickname: '', text, at: Date.now(), system: true }]);

  const connect = useCallback(() => {
    if (stopped.current) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws${cbs.current.nick ? `?nick=${encodeURIComponent(cbs.current.nick)}${cbs.current.token ? `&gt=${encodeURIComponent(cbs.current.token)}` : ''}` : ''}`);
    wsRef.current = ws;
    setStatus(retry.current ? 'reconnecting' : 'connecting');
    let opened = false;
    ws.onopen = () => { opened = true; retry.current = 0; ws.send(JSON.stringify({ t: 'join', room, color, look })); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      const map = playersRef.current;
      switch (m.t) {
        case 'welcome':
          setStatus('online');
          setMeId(m.you.id); meIdRef.current = m.you.id;
          setInstance(m.instance); setCapacity(m.capacity);
          map.clear();
          for (const p of m.players) map.set(p.id, { ...p, tx: p.x, tz: p.z, tr: p.ry });
          sync();
          setCount(m.players.length + 1);
          setWishes(m.wishes);
          setLights(new Set(m.lights));
          cbs.current.onWelcome?.(m.you);
          sys(`${m.room === 'garden' ? '소원의 정원' : '공간'} ${m.instance}번 방에 입장했어요.`);
          break;
        case 'join':
          map.set(m.player.id, { ...m.player, tx: m.player.x, tz: m.player.z, tr: m.player.ry });
          sync(); sys(`${m.player.nickname} 님이 들어왔어요.`);
          break;
        case 'leave': {
          const p = map.get(m.id);
          map.delete(m.id); sync();
          if (p) sys(`${p.nickname} 님이 떠났어요.`);
          break;
        }
        case 's':
          for (const [id, x, z, ry, anim] of m.p) {
            const p = map.get(id);
            if (p) { p.tx = x; p.tz = z; p.tr = ry; p.anim = anim; }
          }
          break;
        case 'count': setCount(m.n); setCapacity(m.capacity); break;
        case 'emote': { const p = map.get(m.id); if (p) { p.emote = m.e; p.emoteAt = performance.now(); } break; }
        case 'chat': {
          if (m.id === meIdRef.current) break; // 내가 보낸 말은 화면에 이미 표시함(중복 방지)
          const p = map.get(m.id);
          if (p) { p.bubble = m.text; p.bubbleAt = performance.now(); sync(); }
          setChat((c) => [...c.slice(-60), { id: m.id + m.at, nickname: m.nickname, text: m.text, at: m.at, userId: m.id }]);
          break;
        }
        case 'wish': setWishes((w) => [m.wish, ...w.filter((x) => x.id !== m.wish.id)].slice(0, 60)); break;
        case 'wish-removed': setWishes((w) => w.filter((x) => x.id !== m.id)); break;
        case 'light': setLights((l) => new Set(l).add(m.obj)); break;
        case 'correct': cbs.current.onCorrect?.(m.x, m.z); break;
        case 'notice': sys(m.message); break;
        case 'blocked': map.delete(m.id); sync(); sys('차단했어요. 이 이용자의 아바타와 채팅이 더 이상 보이지 않아요.'); break;
      }
    };
    ws.onclose = (ev) => {
      wsRef.current = null;
      if (stopped.current) return;
      if (ev.code === 4000) { setStatus('offline'); sys('다른 창에서 같은 공간에 접속해 이 창의 연결이 종료되었어요.'); return; }
      if (!opened && retry.current === 0) {
        // 첫 연결 실패: 인증 문제일 가능성 확인
        fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.json()).then((j) => {
          if (!j.user) { setStatus('unauthorized'); return; }
          schedule();
        }).catch(() => schedule());
        return;
      }
      schedule();
    };
    const schedule = () => {
      setStatus('reconnecting');
      const delay = Math.min(15000, 1000 * 2 ** retry.current) + Math.random() * 400;
      retry.current++;
      setTimeout(connect, delay);
    };
  }, [room, color, look]);

  useEffect(() => {
    if (!enabled) { setStatus('solo'); return; }
    stopped.current = false;
    connect();
    const onVis = () => { if (document.visibilityState === 'visible' && !wsRef.current && !stopped.current) { retry.current = 0; connect(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { stopped.current = true; document.removeEventListener('visibilitychange', onVis); wsRef.current?.close(); wsRef.current = null; playersRef.current.clear(); };
  }, [enabled, connect]);

  const send = useCallback((msg: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(msg)); return true; }
    return false;
  }, []);

  const lightLocal = (obj: string) => setLights((l) => new Set(l).add(obj));
  const addLocalWish = (w: PublicWish) => setWishes((x) => [w, ...x]);

  return { status, players, playersRef, count, instance, capacity, wishes, lights, chat, meId, send, setChat, sys, lightLocal, addLocalWish };
}
