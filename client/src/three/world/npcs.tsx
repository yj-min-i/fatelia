// 공간의 상주 인물(NPC): 스님·목사님·찬양팀·신부님. 정해진 일정표(시간 순 단계)를 반복하며 걷고, 절하고, 말하고, 염불·찬양한다.
// 같은 공간의 NPC는 같은 시계로 움직여 서로 맞춰진다(예: 큰스님과 스님이 함께 절하기, 찬양 중 밴드·싱어 함께 움직이기).
// 대사는 모두 페이텔리아가 직접 쓴 문장이며, 염불 표지는 전통적으로 쓰이는 짧은 명호(예: 나무 석가모니불)만 사용한다.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HumanAvatar, DEFAULT_LOOK, type AvatarLook, type HumanState } from './HumanAvatar';
import type { Anim } from './useWorldSocket';
import type { RoomId } from './rooms';
import { T, C, K } from './sanctuaryLayout';
import { Guitar, DrumKit, Keyboard, MicStand } from './figures';
import { startScene, ambient } from '../../lib/sound';
import { playerZone } from './worldState';

type XZ = [number, number];
type NAnim = Anim | 'wave' | 'dance';
interface Step { dur: number; at?: XZ | XZ[]; ry?: number; anim?: NAnim; say?: string; chant?: boolean; band?: boolean }
export interface NpcDef { id: string; name: string; look: AvatarLook; y?: number; steps: Step[]; prop?: 'guitar' | 'bass' | 'mic' | 'drums' | 'keys'; joinBow?: boolean; speed?: number }

const N = Math.PI; // 북쪽(불단·강단)을 바라봄
const S = 0; // 남쪽(사람들 쪽)을 바라봄

/** 스님: 회색 승복 + 노란 가사 띠(큰스님은 붉은 가사) */
const monkLook = (skin: string, sash = '#e6c25a'): AvatarLook => ({ ...DEFAULT_LOOK, body: 'm', skin, hair: 'buzzed', hairColor: '#3b2a20', beard: false, topColor: '#b8c2c9', bottomColor: sash, shoes: '#e8e2d4' });

/** 큰스님과 함께하는 120초 일정: 염불(30) → 삼배(12) → 법문(36) → 좌선(24) → 정리(18) */
const HEAD_MONK: Step[] = [
  { dur: 10, at: [0, -23.4], ry: N, anim: 'gassho', chant: true, say: '(똑, 똑…) 나무 석가모니불' },
  { dur: 10, ry: N, anim: 'gassho', chant: true, say: '마하반야바라밀…' },
  { dur: 10, ry: N, anim: 'gassho', chant: true, say: '(목탁에 맞춰 염불하는 중)' },
  { dur: 4, ry: N, anim: 'bow' }, { dur: 4, ry: N, anim: 'gassho' }, { dur: 4, ry: N, anim: 'bow' },
  { dur: 9, ry: S, anim: 'wave', say: '이 고요한 산사에 오신 것을 환영합니다.' },
  { dur: 9, ry: S, anim: 'idle', say: '숨을 천천히 들이쉬고 내쉬며, 지금 마음이 어디에 머무는지 바라보세요.' },
  { dur: 9, ry: S, anim: 'idle', say: '지나간 일도, 아직 오지 않은 일도 잠시 내려놓아 봅니다.' },
  { dur: 9, ry: S, anim: 'gassho', say: '작은 친절 하나가 오늘을 밝히는 등불이 됩니다.' },
  { dur: 24, ry: S, anim: 'meditate' },
  { dur: 18, ry: N, anim: 'gassho', say: '방석에 앉아 함께 좌선해도 좋습니다.' },
];
const SIDE_MONK = (x: number): Step[] => [
  { dur: 30, at: [x, -22.6], ry: N, anim: 'gassho', chant: true },
  { dur: 4, ry: N, anim: 'bow' }, { dur: 4, ry: N, anim: 'gassho' }, { dur: 4, ry: N, anim: 'bow' },
  { dur: 36, ry: S, anim: 'gassho' },
  { dur: 24, ry: N, anim: 'meditate' },
  { dur: 18, ry: N, anim: 'idle' },
];
/** 탑돌이 하는 스님: 왼쪽 석탑 둘레를 돌다 합장하고, 마당을 지나 연등 줄을 살핀다 */
const ring = (cx: number, cz: number, r: number, n = 10, a0 = Math.PI / 2): XZ[] => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + (i / n) * Math.PI * 2) * r, cz + Math.sin(a0 + (i / n) * Math.PI * 2) * r]);
const WALK_MONK: Step[] = [
  { dur: 30, at: ring(T.pagodas[0][0], T.pagodas[0][1], 4.6), anim: 'idle' },
  { dur: 6, ry: N, anim: 'gassho', say: '탑을 돌며 마음을 모읍니다.' },
  { dur: 24, at: [[-4, 10], [4, 14], [12, 17.5]], anim: 'idle' },
  { dur: 8, ry: S, anim: 'wave', say: '연등은 저기 연등 줄에 다시면 됩니다. 소원을 적어 보세요.' },
  { dur: 22, at: [[16, 12], [18, 2], [6, -5.5]], anim: 'idle' },
  { dur: 6, ry: S, anim: 'gassho', say: '어서 오세요. 편히 둘러보세요.' },
  { dur: 24, at: [[-4, -4], [-8, 2]], anim: 'idle' },
];

/** 교회: 90초 주기 — 찬양 60초(밴드 연주·싱어 율동) → 목사님 말씀 30초 */
const BAND = (anim: NAnim, at: XZ, ry = S): Step[] => [
  { dur: 60, at, ry, anim, band: true },
  { dur: 30, at, ry, anim: 'idle' },
];
const PASTOR: Step[] = [
  { dur: 60, at: [-8.4, -19.8], ry: S, anim: 'idle' },
  { dur: 8, at: [-6, -16.4], ry: S, anim: 'wave', say: '오늘도 이 자리에 함께해 주셔서 감사합니다.' },
  { dur: 8, ry: S, anim: 'idle', say: '지친 마음이 있다면 여기서 잠시 내려놓으셔도 괜찮습니다.' },
  { dur: 8, ry: S, anim: 'idle', say: '서로의 짐을 나누어 지는 하루가 되기를 바랍니다.' },
  { dur: 6, ry: S, anim: 'pray', say: '함께 조용히 기도하겠습니다.' },
];
/** 성당: 신부님이 제대 앞에서 기도하고 짧게 인사한다 */
const PRIEST: Step[] = [
  { dur: 20, at: [0, -39.6], ry: N, anim: 'pray' },
  { dur: 8, ry: S, anim: 'wave', say: '평화를 빕니다.' },
  { dur: 8, ry: S, anim: 'idle', say: '봉헌초 하나에도 누군가를 위한 마음이 담깁니다.' },
  { dur: 14, ry: N, anim: 'kneel' },
  { dur: 10, ry: S, anim: 'gassho', say: '천천히 머물다 가세요.' },
];

const choir = (skin: string, top: string, accent: string, hairColor: string, body: AvatarLook['body'] = 'f'): AvatarLook => ({ ...DEFAULT_LOOK, body, skin, hair: 'long', hairColor, topColor: top, bottomColor: accent });

export const ROOM_NPCS: Partial<Record<RoomId, NpcDef[]>> = {
  temple: [
    { id: 'monk-head', name: '큰스님', look: monkLook('#dca47e', '#9a4a32'), steps: HEAD_MONK, joinBow: true, y: 0.05 },
    { id: 'monk-l', name: '스님', look: monkLook('#efc3a3'), steps: SIDE_MONK(-2.4), joinBow: true, y: 0.05 },
    { id: 'monk-r', name: '스님', look: monkLook('#bf8058'), steps: SIDE_MONK(2.4), joinBow: true, y: 0.05 },
    { id: 'monk-walk', name: '스님', look: monkLook('#f7dcc8'), steps: WALK_MONK, speed: 1.6 },
  ],
  church: [
    { id: 'pastor', name: '목사님', look: { ...DEFAULT_LOOK, body: 'm', skin: '#efc3a3', hairColor: '#2a1d16', topColor: '#2b2a3f', bottomColor: '#e6c25a', shoes: '#2b2a33' }, steps: PASTOR, y: C.chancel.h, speed: 1.4 },
    { id: 'singer-1', name: '찬양팀', look: choir('#f7dcc8', '#f4efe7', '#c87a8a', '#3b2a20'), steps: BAND('dance', [-1.3, -16.6]), y: C.chancel.h, prop: 'mic' },
    { id: 'singer-2', name: '찬양팀', look: choir('#bf8058', '#dfe8f2', '#4a6aa8', '#1d1612', 'm'), steps: BAND('dance', [1.3, -16.6]), y: C.chancel.h, prop: 'mic' },
    { id: 'guitar', name: '기타', look: choir('#efc3a3', '#4a4a66', '#e6c25a', '#6b4a2f', 'm'), steps: BAND('idle', [-4.2, -18.4]), y: C.chancel.h, prop: 'guitar' },
    { id: 'bass', name: '베이스', look: choir('#dca47e', '#f6e6ea', '#c84b5a', '#a8794a'), steps: BAND('idle', [4.2, -18.4]), y: C.chancel.h, prop: 'bass' },
    { id: 'drums', name: '드럼', look: choir('#8f5a3c', '#e4f0ea', '#5d9a8a', '#1d1612', 'm'), steps: BAND('sit', [-2.2, -21.6]), y: C.chancel.h - 0.05, prop: 'drums' },
    { id: 'keys', name: '건반', look: choir('#efc3a3', '#ece6f7', '#9a86d6', '#c95b3f'), steps: BAND('idle', [2.4, -21.2]), y: C.chancel.h, prop: 'keys' },
  ],
  cathedral: [
    { id: 'priest', name: '신부님', look: { ...DEFAULT_LOOK, body: 'm', skin: '#dca47e', hairColor: '#6b4a2f', topColor: '#f4efe7', bottomColor: '#e6c25a', shoes: '#7a5238' }, steps: PRIEST, y: K.sanctuary.h, speed: 1.2 },
  ],
};

/** 같은 공간 NPC가 함께 쓰는 시계(장면을 연 시점 기준) */
const clock = { start: performance.now() };
const cycleLen = (steps: Step[]) => steps.reduce((a, s) => a + s.dur, 0);
function stepAt(steps: Step[], t: number) {
  const L = cycleLen(steps); let x = ((t % L) + L) % L, i = 0;
  while (x >= steps[i].dur) { x -= steps[i].dur; i++; }
  return { i, local: x };
}
/** 단계의 목적지(가장 최근에 정해진 at) */
function targetOf(steps: Step[], i: number): XZ[] | null {
  for (let k = i; k >= 0; k--) { const a = steps[k].at; if (a) return Array.isArray(a[0]) ? (a as XZ[]) : [a as XZ]; }
  for (let k = steps.length - 1; k > i; k--) { const a = steps[k].at; if (a) { const arr = Array.isArray(a[0]) ? (a as XZ[]) : [a as XZ]; return [arr[arr.length - 1]]; } }
  return null;
}

/** 지금 공간에서 염불·찬양이 진행 중인지(소리·조명에 사용) */
export const sceneActivity = { chant: 0, band: 0 };

function Npc({ def, onBow }: { def: NpcDef; onBow: React.MutableRefObject<number> }) {
  const st = useRef<HumanState>({ x: 0, z: 0, ry: 0, anim: 'idle', y: def.y });
  const lastStep = useRef(-1), path = useRef<{ pts: XZ[]; k: number } | null>(null);
  const bowAt = useRef(0);
  // 처음 위치: 첫 목적지
  useMemo(() => { const t = targetOf(def.steps, 0); if (t) { st.current.x = t[0][0]; st.current.z = t[0][1]; } }, [def]);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), s = st.current;
    const { i } = stepAt(def.steps, (performance.now() - clock.start) / 1000);
    const step = def.steps[i];
    if (i !== lastStep.current) {
      lastStep.current = i;
      if (step.say) { s.bubble = step.say; s.bubbleAt = performance.now(); }
      const a = step.at; path.current = a ? { pts: Array.isArray(a[0]) ? (a as XZ[]) : [a as XZ], k: 0 } : null;
    }
    // 걷기
    let walking = false;
    const p = path.current;
    if (p && p.k < p.pts.length) {
      const [tx, tz] = p.pts[p.k], dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz), v = (def.speed ?? 2.2) * dt;
      if (d < 0.08) p.k++;
      else { walking = true; s.x += (dx / d) * Math.min(v, d); s.z += (dz / d) * Math.min(v, d); turn(s, Math.atan2(dx, dz), dt * 8); }
    }
    if (!walking && step.ry !== undefined) turn(s, step.ry, dt * 4);
    s.anim = (walking ? 'walk' : step.anim ?? 'idle') as Anim;
    // 사용자가 불단 앞에서 합장 반배하면 함께 절한다
    if (def.joinBow && onBow.current > bowAt.current) { bowAt.current = onBow.current; s.emote = 'bow'; s.emoteAt = performance.now(); }
  });
  const prop = def.prop;
  return (
    <>
      <HumanAvatar look={def.look} state={st} labelId={'npc:' + def.id} />
      {prop && <PropFollow st={st} kind={prop} />}
    </>
  );
}
function turn(s: HumanState, want: number, k: number) {
  let d = want - s.ry; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  s.ry += d * Math.min(1, k);
}
/** 악기는 연주자 앞에 놓인다(드럼·건반은 바닥에, 기타·마이크는 몸 앞에) */
function PropFollow({ st, kind }: { st: React.MutableRefObject<HumanState>; kind: NonNullable<NpcDef['prop']> }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock: c }) => {
    const s = st.current, o = g.current; if (!o) return;
    o.position.set(s.x, s.y ?? 0, s.z); o.rotation.y = s.ry;
    const inner = o.children[0];
    if ((kind === 'guitar' || kind === 'bass') && inner) inner.rotation.z = 0.9 + Math.sin(c.elapsedTime * 3.3) * 0.03 * sceneActivity.band;
  });
  return (
    <group ref={g}>
      {kind === 'guitar' && <group position={[0.02, 1.02, 0.2]} rotation={[0, 0, 0.9]}><Guitar /></group>}
      {kind === 'bass' && <group position={[0.02, 1.0, 0.2]} rotation={[0, 0, 0.9]}><Guitar bass color="#2f3f7a" /></group>}
      {kind === 'mic' && <group position={[0, 0, 0.45]}><MicStand /></group>}
      {kind === 'drums' && <group position={[0, 0, 0.35]}><DrumKit /></group>}
      {kind === 'keys' && <group position={[0, 0, 0.45]}><Keyboard /></group>}
    </group>
  );
}

/** 공간의 NPC 전체 + 염불·찬양 소리(가까이 갈수록 크게) */
export function NpcLayer({ room, me, bowSignal }: { room: RoomId; me: React.MutableRefObject<{ x: number; z: number }>; bowSignal: React.MutableRefObject<number> }) {
  const list = ROOM_NPCS[room] || [];
  useEffect(() => { clock.start = performance.now(); sceneActivity.chant = 0; sceneActivity.band = 0; }, [room]);
  const snd = useRef<ReturnType<typeof startScene>>(null);
  useEffect(() => () => { snd.current?.stop(); snd.current = null; }, [room]);
  useFrame(() => {
    const t = (performance.now() - clock.start) / 1000;
    let chant = 0, band = 0;
    for (const d of list) { const st = d.steps[stepAt(d.steps, t).i]; if (st.chant) chant = 1; if (st.band) band = 1; }
    sceneActivity.chant += (chant - sceneActivity.chant) * 0.05;
    sceneActivity.band += (band - sceneActivity.band) * 0.05;
    // 소리: 소리를 켠 경우에만. 거리 + 실내에 있는지로 크기 결정
    const kind = room === 'temple' ? 'chant' : room === 'church' ? 'band' : null;
    if (!kind) return;
    const on = ambient.enabled && (kind === 'chant' ? chant : band) > 0;
    if (on && !snd.current) snd.current = startScene(kind);
    if (!on && snd.current) { snd.current.stop(); snd.current = null; }
    if (snd.current) {
      const src = kind === 'chant' ? [0, -23] : [0, -18];
      const dist = Math.hypot(me.current.x - src[0], me.current.z - src[1]);
      const inside = playerZone.current === (kind === 'chant' ? 'hall' : 'nave');
      snd.current.level((inside ? 1 : 0.35) * Math.max(0, 1 - dist / (inside ? 40 : 30)));
    }
  });
  return <>{list.map((d) => <Npc key={d.id} def={d} onBow={bowSignal} />)}</>;
}

/** 라벨(이름표·말풍선) 목록용 */
export const npcLabels = (room: RoomId) => (ROOM_NPCS[room] || []).map((d) => ({ id: 'npc:' + d.id, kind: 'player' as const, text: d.name }));
