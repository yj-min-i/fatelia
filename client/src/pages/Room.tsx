import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { HumanAvatar, HumanState as AvatarState, AvatarLook, decodeLook, DEFAULT_LOOK, SKIN_TONES, HAIR_COLORS, ROBE_COLORS, ACCENT_COLORS, preloadAvatars, encodeLook } from '../three/world/HumanAvatar';
import { loadLook } from '../components/AvatarStudio';
import { useWorldSocket, RemotePlayer, Anim } from '../three/world/useWorldSocket';
import { ROOMS, RoomId, RoomDef, Interactable, GardenScene, TempleScene, ChurchScene, CathedralScene, CULTURE_INFO } from '../three/world/rooms';
import { playerZone, camMode } from '../three/world/worldState';
import { useAuth } from '../lib/auth';
import { loadGuestNick, guestToken } from '../lib/store';
import { addEntry } from '../lib/store';
import { useToast } from '../lib/toast';
import { ambient, playChime, SoundPreset } from '../lib/sound';
import { loadQuality, saveQuality, Quality, webglAvailable, usePrefersReducedMotion } from '../lib/motion';
import { SoundToggle } from '../components/Layout';
import { LabelContext, LabelLayer, LabelProjector, LabelRegistry } from '../three/world/labels';
import { NpcLayer, npcLabels } from '../three/world/npcs';
import { BeadsMala } from '../components/BeadsMala';

const SPEED = 4.4;

function clampToRoom(def: RoomDef, x: number, z: number, ignoreRects = false) {
  const b = def.bounds;
  if (b.kind === 'circle') {
    const r = Math.hypot(x, z);
    if (r > b.r) { x = (x / r) * b.r; z = (z / r) * b.r; }
  } else {
    x = Math.min(b.maxX, Math.max(b.minX, x));
    z = Math.min(b.maxZ, Math.max(b.minZ, z));
  }
  for (const o of def.obstacles) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), min = o.r + 0.45;
    if (d < min && d > 0.0001) { x = o.x + (dx / d) * min; z = o.z + (dz / d) * min; }
  }
  for (const r of ignoreRects ? [] : def.rects || []) {
    const pad = 0.4;
    if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) {
      const pushes = [[x - (r.minX - pad), 'x', r.minX - pad], [(r.maxX + pad) - x, 'x', r.maxX + pad], [z - (r.minZ - pad), 'z', r.minZ - pad], [(r.maxZ + pad) - z, 'z', r.maxZ + pad]] as const;
      const best = [...pushes].sort((a, b) => a[0] - b[0])[0];
      if (best[1] === 'x') x = best[2]; else z = best[2];
    }
  }
  return [x, z];
}

/** 직선 경로가 벽·건물(rects)을 지나는지 */
function pathBlocked(def: RoomDef, x0: number, z0: number, x1: number, z1: number) {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3);
  for (let i = 1; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
    if ((def.rects || []).some((r) => x > r.minX - 0.3 && x < r.maxX + 0.3 && z > r.minZ - 0.3 && z < r.maxZ + 0.3)) return true;
  }
  return false;
}

/** 카메라: yaw = 둘레 각도, pitch = 위아래(3인칭은 기본 각도에 더하는 값), zoom = 거리 배율 */
export interface CamRig { yaw: number; pitch: number; zoom: number; fpPitch: number }

interface Controls { keys: Set<string>; target: THREE.Vector3 | null; dpad: { x: number; z: number }; /** 자리까지 걸어가 도착하면 실행(앉기·좌선) */ arrive?: (() => void) | null; seatWalk?: boolean }

function Player({ def, me, controls, onMoveSend, look, rig }: {
  def: RoomDef; me: React.MutableRefObject<AvatarState>; controls: React.MutableRefObject<Controls>; onMoveSend: (s: AvatarState) => void; look: AvatarLook; rig: React.MutableRefObject<CamRig>;
}) {
  const body = useRef<THREE.Group>(null);
  const stuck = useRef(0);
  const { camera } = useThree();
  const lastSend = useRef(0);
  const lastSent = useRef('');
  const camTarget = useRef(new THREE.Vector3());
  const interior = def.bounds.kind === 'rect' && !def.interiors;
  const camOff = useRef(new THREE.Vector3(0, 6.2, 11));
  const lookUp = useRef(0);
  const tmpOff = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => () => { playerZone.current = null; }, []);
  // 개발 서버에서만: 화면 점검용 순간이동(배포 빌드에는 포함되지 않음)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __fateliaTeleport?: (x: number, z: number) => void; __fateliaCam?: () => number[] };
    w.__fateliaTeleport = (x, z) => { me.current.x = x; me.current.z = z; };
    w.__fateliaCam = () => [...camera.position.toArray(), me.current.x, me.current.z, playerZone.current ? 1 : 0];
    return () => { delete w.__fateliaTeleport; delete w.__fateliaCam; };
  }, [me, camera]);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = me.current;
    const c = controls.current;
    let vx = 0, vz = 0;
    if (c.keys.has('w') || c.keys.has('arrowup')) vz -= 1;
    if (c.keys.has('s') || c.keys.has('arrowdown')) vz += 1;
    if (c.keys.has('a') || c.keys.has('arrowleft')) vx -= 1;
    if (c.keys.has('d') || c.keys.has('arrowright')) vx += 1;
    vx += c.dpad.x; vz += c.dpad.z;
    if (vx || vz) {
      c.target = null; c.arrive = null; c.seatWalk = false;
      // 키 입력은 카메라가 보는 방향 기준(앞 = 화면 안쪽)
      const yaw = rig.current.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const wx = rx * vx - fx * vz, wz = rz * vx - fz * vz; vx = wx; vz = wz;
    }
    if (c.target) {
      const dx = c.target.x - s.x, dz = c.target.z - s.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { c.target = null; c.seatWalk = false; const fn = c.arrive; c.arrive = null; fn?.(); } else { vx = dx / d; vz = dz / d; }
    }
    const len = Math.hypot(vx, vz);
    const moving = len > 0.01;
    if (moving) {
      vx /= len; vz /= len;
      const [nx, nz] = clampToRoom(def, s.x + vx * Math.min(SPEED * dt, c.target ? Math.hypot(c.target.x - s.x, c.target.z - s.z) : 99), s.z + vz * Math.min(SPEED * dt, c.target ? Math.hypot(c.target.x - s.x, c.target.z - s.z) : 99), !!c.seatWalk);
      if (c.target && Math.hypot(nx - s.x, nz - s.z) < SPEED * dt * 0.15) { stuck.current += dt; if (stuck.current > 0.5) { c.target = null; c.arrive = null; c.seatWalk = false; } } else stuck.current = 0;
      s.x = nx; s.z = nz;
      const want = Math.atan2(vx, vz);
      let diff = want - s.ry;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.ry += diff * Math.min(1, dt * 12);
      s.anim = 'walk';
    } else if (s.anim === 'walk') s.anim = 'idle';
    // 카메라
    // 실내 구역에 들어가면 기본 거리가 가까워지고(3인칭), 지붕·앞벽은 Cutaway로 숨는다
    const zone = def.interiors?.find((r) => s.x >= r.minX && s.x <= r.maxX && s.z >= r.minZ && s.z <= r.maxZ) || null;
    playerZone.current = zone ? zone.id : null;
    const [wy, wz, wl = 0] = zone ? zone.cam : interior ? [5.2, 8.2] : [6.2, 11];
    camOff.current.lerp(tmpOff.set(0, wy, wz), 1 - Math.pow(0.02, dt));
    lookUp.current += (wl - lookUp.current) * (1 - Math.pow(0.02, dt));
    const R = rig.current;
    if (body.current) body.current.visible = camMode.current !== 'first';
    if (camMode.current === 'first') {
      // 1인칭: 눈높이에서 바라보는 방향으로. 가만히 서 있으면 몸도 그쪽을 향한다
      const seated = ['sit', 'meditate', 'kneel'].includes(s.anim);
      const eye = s.anim === 'meditate' ? 0.7 : seated ? 0.85 : 1.05; // 2~3등신 아바타 눈높이
      if (!moving && !seated) s.ry = R.yaw + Math.PI;
      if (moving && c.target) { let dy = s.ry + Math.PI - R.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; R.yaw += dy * Math.min(1, dt * 3); }
      const fx = -Math.sin(R.yaw), fz = -Math.cos(R.yaw), cp = Math.cos(R.fpPitch);
      camera.position.set(s.x + fx * 0.12, eye, s.z + fz * 0.12);
      camera.lookAt(s.x + fx * 10 * cp, eye + Math.sin(R.fpPitch) * 10, s.z + fz * 10 * cp);
    } else {
      // 3인칭: 나를 중심으로 360° 둘러보기(끌기 = 회전, 휠 = 거리)
      const off = camOff.current;
      const base = Math.hypot(off.y - 1.4, off.z), pitch = THREE.MathUtils.clamp(Math.atan2(off.y - 1.4, off.z) + R.pitch, -0.05, 1.35);
      let d = base * R.zoom;
      camTarget.current.lerp(tmpOff.set(s.x, 1.4, s.z), 1 - Math.pow(0.001, dt));
      const t = camTarget.current;
      const dirX = Math.sin(R.yaw) * Math.cos(pitch), dirZ = Math.cos(R.yaw) * Math.cos(pitch);
      // 실내에서는 카메라가 옆·뒷벽 밖으로 나가지 않게 거리를 줄인다(앞벽은 잘려 보이므로 허용)
      if (zone && zone.cam.length) {
        const lim = (p: number, dp: number, lo: number, hi: number) => (dp > 0 ? (hi - 0.6 - p) / dp : dp < 0 ? (lo + 0.6 - p) / dp : 99);
        d = Math.max(1.6, Math.min(d, lim(t.x, dirX, zone.minX, zone.maxX), dirZ < 0 ? lim(t.z, dirZ, zone.minZ, 1e9) : 99));
      }
      const want = new THREE.Vector3(t.x + dirX * d, 1.4 + Math.sin(pitch) * d, t.z + dirZ * d);
      camera.position.lerp(want, 1 - Math.pow(0.0005, dt));
      camera.lookAt(t.x - Math.sin(R.yaw) * 2.5, t.y + 0.4 + lookUp.current * 0.5, t.z - Math.cos(R.yaw) * 2.5);
    }
    // 10Hz 전송
    const now = performance.now();
    const sig = `${s.x.toFixed(2)},${s.z.toFixed(2)},${s.ry.toFixed(2)},${s.anim}`;
    if (now - lastSend.current > 100 && sig !== lastSent.current) {
      lastSend.current = now; lastSent.current = sig;
      onMoveSend(s);
    }
  });
  return <group ref={body}><HumanAvatar look={look} state={me} labelId="me" /></group>;
}

/** 외형 정보가 없는 상대(예전 버전 등)는 아이디로 정해지는 기본 외형 */
function fallbackLook(id: string): AvatarLook {
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pick = <T,>(a: readonly T[], k: number) => a[(h >>> k) % a.length];
  return { ...DEFAULT_LOOK, body: h % 2 ? 'm' : 'f', skin: pick(SKIN_TONES, 3), hairColor: pick(HAIR_COLORS, 7), topColor: pick(ROBE_COLORS, 11), bottomColor: pick(ACCENT_COLORS, 15) };
}

function Remote({ p, onSelect }: { p: RemotePlayer; onSelect: (p: RemotePlayer) => void }) {
  const st = useRef<AvatarState>({ x: p.x, z: p.z, ry: p.ry, anim: p.anim });
  useFrame((_, dt) => {
    const k = 1 - Math.pow(0.0005, dt);
    p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k;
    let d = p.tr - p.ry; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    p.ry += d * k;
    const s = st.current;
    s.x = p.x; s.z = p.z; s.ry = p.ry; s.anim = p.anim; s.emote = p.emote; s.emoteAt = p.emoteAt; s.bubble = p.bubble; s.bubbleAt = p.bubbleAt;
  });
  const look = useMemo(() => decodeLook(p.look) || fallbackLook(p.id), [p.look, p.id]);
  return <HumanAvatar look={look} state={st} labelId={'p:' + p.id} onClick={() => onSelect(p)} />;
}

function GroundClick({ controls, def }: { controls: React.MutableRefObject<Controls>; def: RoomDef }) {
  const size = def.bounds.kind === 'circle' ? def.bounds.r * 2.4 : 60;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); const c = controls.current; c.target = e.point.clone(); c.arrive = null; c.seatWalk = false; } }}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** 방석·장의자 자리: 누르면 그 자리로 가서 앉는다(보이지 않는 클릭 영역 + 마우스를 올리면 은은한 표시) */
function SeatTargets({ def, onSeat }: { def: RoomDef; onSeat: (i: number) => void }) {
  const seats = def.seats || [];
  const ref = useRef<THREE.InstancedMesh>(null);
  const hi = useRef<THREE.Mesh>(null);
  useEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new THREE.Object3D();
    seats.forEach((st, i) => { o.position.set(st.x, 0.45, st.z); o.rotation.set(0, st.ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [seats]);
  if (!seats.length) return null;
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, seats.length]}
        onClick={(e) => { if (e.delta < 6 && e.instanceId !== undefined) { e.stopPropagation(); onSeat(e.instanceId); } }}
        onPointerMove={(e) => { if (e.instanceId === undefined || !hi.current) return; const st = seats[e.instanceId]; hi.current.position.set(st.x, 0.08, st.z); hi.current.visible = true; document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { if (hi.current) hi.current.visible = false; document.body.style.cursor = ''; }}>
        <boxGeometry args={[0.8, 0.9, 0.8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </instancedMesh>
      <mesh ref={hi} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.3, 0.42, 32]} /><meshBasicMaterial color="#ffe6a8" transparent opacity={0.85} toneMapped={false} depthWrite={false} /></mesh>
    </>
  );
}

function Petals({ trigger, at }: { trigger: number; at: [number, number] }) {
  const group = useRef<THREE.Group>(null);
  const items = useMemo(() => Array.from({ length: 14 }, () => ({ a: Math.random() * 6.28, r: Math.random() * 2.4, s: 0.2 + Math.random() * 0.4 })), [trigger]);
  const born = useRef(performance.now());
  useEffect(() => { born.current = performance.now(); }, [trigger]);
  useFrame(() => {
    const age = (performance.now() - born.current) / 1000;
    group.current?.children.forEach((c, i) => {
      const it = items[i];
      c.position.set(at[0] + Math.cos(it.a + age * it.s) * (it.r + age * 0.2), 0.12, at[1] + Math.sin(it.a + age * it.s) * (it.r + age * 0.2));
      c.rotation.z = age * it.s * 2;
      c.visible = age < 14;
    });
  });
  if (!trigger) return null;
  return <group ref={group}>{items.map((_, i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.16, 5]} /><meshBasicMaterial color={i % 2 ? '#F7D3EA' : '#EEB7DA'} toneMapped={false} side={THREE.DoubleSide} /></mesh>)}</group>;
}

type Panel = null | { kind: 'wish' | 'breath' | 'beads' | 'info' | 'player' | 'help' | 'people' | 'acts'; data?: any };

export default function Room() {
  const { room: roomParam } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, loading, portfolio } = useAuth();
  const toast = useToast();
  const reduce = usePrefersReducedMotion();
  const def = ROOMS[(roomParam as RoomId)] || null;
  const [quality, setQuality] = useState<Quality>(() => loadQuality());
  const [gl] = useState(() => webglAvailable());
  const color = user?.avatarColor || '#9274CF';
  const [look] = useState(() => loadLook());
  const lookStr = useMemo(() => encodeLook(look), [look]);
  useEffect(() => { preloadAvatars(); }, []);
  const solo = (!user && !portfolio) || sp.get('solo') === '1';
  const [guestNick] = useState(() => loadGuestNick());
  const myName = user?.nickname || (portfolio && guestNick) || '여행자';
  const me = useRef<AvatarState>({ x: def?.spawn[0] ?? 0, z: def?.spawn[1] ?? 10, ry: Math.PI, anim: 'idle' });
  const controls = useRef<Controls>({ keys: new Set(), target: null, dpad: { x: 0, z: 0 } });
  const camRig = useRef<CamRig>({ yaw: 0, pitch: 0, zoom: 1, fpPitch: -0.05 });
  const [view, setView] = useState<'third' | 'first'>('third');
  useEffect(() => { camMode.current = view; return () => { camMode.current = 'third'; }; }, [view]);
  const [seated, setSeated] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bowSignal = useRef(0);
  const [panel, setPanel] = useState<Panel>(null);
  const [near, setNear] = useState<Interactable | null>(null);
  const [chatText, setChatText] = useState('');
  const [petal, setPetal] = useState(0);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const registry = useRef<LabelRegistry>(new Map()).current;

  const net = useWorldSocket({
    room: def?.id || 'garden', enabled: !!def && !solo && !loading, color, look: lookStr, nick: portfolio ? guestNick : undefined, token: portfolio ? guestToken() : undefined,
    onCorrect: (x, z) => { me.current.x = x; me.current.z = z; },
    onWelcome: (p) => { me.current.x = p.x; me.current.z = p.z; me.current.ry = p.ry; },
  });

  useEffect(() => { if (def) ambient.start(def.sound as SoundPreset); return () => ambient.start('home'); }, [def]);

  // 처음 들어온 공간이면 '할 수 있는 일' 목록을 먼저 보여 준다
  useEffect(() => {
    if (!def) return;
    const k = 'fatelia.acts.seen.' + def.id;
    try { if (!localStorage.getItem(k)) { setPanel({ kind: 'acts' }); localStorage.setItem(k, '1'); } } catch { /* 저장 불가 환경 */ }
  }, [def]);

  // 화면 끌기 = 시점 회전(360°), 휠 = 가까이/멀리. 바닥·자리를 '짧게' 누르면 이동·앉기
  useEffect(() => {
    const el = wrapRef.current?.querySelector('canvas');
    if (!el) return;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => { if (e.button === 0 || e.button === 2) last = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
    const move = (e: PointerEvent) => {
      if (!last || e.pointerId !== last.id) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y; last = { ...last, x: e.clientX, y: e.clientY };
      const R = camRig.current; R.yaw -= dx * 0.006;
      if (camMode.current === 'first') R.fpPitch = Math.max(-1.1, Math.min(1.1, R.fpPitch - dy * 0.004));
      else R.pitch = Math.max(-0.9, Math.min(0.9, R.pitch + dy * 0.004));
    };
    const up = () => { last = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); const R = camRig.current; R.zoom = Math.max(0.3, Math.min(2.2, R.zoom * Math.exp(e.deltaY * 0.001))); };
    const ctx = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', ctx);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', ctx); };
  }, [gl, def]);

  // 키보드
  useEffect(() => {
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest('input, textarea, select');
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { controls.current.keys.add(k); e.preventDefault(); }
      if (k === 'e' && nearRef.current) doAction(nearRef.current);
      if (k === 'v') setView((v) => (v === 'first' ? 'third' : 'first'));
      if (k === 'q') camRig.current.yaw += 0.12;
      if (k === 'r') camRig.current.yaw -= 0.12;
      if (k === 'escape') setPanel(null);
      if (k === 'enter') (document.getElementById('chat-input') as HTMLInputElement | null)?.focus();
    };
    const up = (e: KeyboardEvent) => controls.current.keys.delete(e.key.toLowerCase());
    const blur = () => controls.current.keys.clear();
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }); // eslint-disable-line

  // 가까운 상호작용 대상 찾기
  const nearRef = useRef<Interactable | null>(null);
  useEffect(() => {
    if (!def) return;
    const id = setInterval(() => {
      const s = me.current;
      const found = def.interactables.find((it) => Math.hypot(it.pos[0] - s.x, it.pos[1] - s.z) < it.radius) || null;
      if (found?.id !== nearRef.current?.id) { nearRef.current = found; setNear(found); }
      const sat = ['sit', 'meditate', 'kneel', 'beads', 'candle', 'lantern'].includes(s.anim);
      setSeated((p) => (p === sat ? p : sat));
    }, 150);
    return () => clearInterval(id);
  }, [def]);

  const setAnim = useCallback((a: Anim) => { me.current.anim = a; net.send({ t: 'move', x: me.current.x, z: me.current.z, ry: me.current.ry, anim: a }); }, [net]);
  const emote = useCallback((e: string) => {
    me.current.emote = e; me.current.emoteAt = performance.now();
    net.send({ t: 'emote', e });
    if (['sit', 'meditate', 'kneel', 'gassho', 'pray'].includes(e)) setAnim(e as Anim);
  }, [net, setAnim]);

  const lightNext = useCallback(() => {
    if (!def) return null;
    const free = def.lightables.find((l) => !net.lights.has(l)) || def.lightables[Math.floor(Math.random() * def.lightables.length)];
    if (!net.send({ t: 'light', obj: free })) net.lightLocal(free);
    playChime('bell');
    return free;
  }, [def, net]);

  /** (x, z)로 이동 후 arrive 실행. 가까우면 걸어가고(작은 장애물은 통과), 멀고 벽이 막으면 그 앞으로 바로 옮겨 간다 */
  const goTo = (x: number, z: number, arrive?: () => void) => {
    const s = me.current, c = controls.current, d = Math.hypot(x - s.x, z - s.z);
    if (d < 0.2) { arrive?.(); return; }
    if (d > 9 && pathBlocked(def!, s.x, s.z, x, z)) {
      s.x = x; s.z = z; c.target = null; c.arrive = null;
      net.send({ t: 'move', x, z, ry: s.ry, anim: 'idle' });
      arrive?.(); return;
    }
    c.target = new THREE.Vector3(x, 0, z); c.seatWalk = true; c.arrive = arrive ?? null;
  };
  /** 특정 자리에 앉기(자리를 직접 눌렀을 때) */
  const sitAt = (i: number, anim: Anim = def?.id === 'temple' ? 'meditate' : 'sit', then?: () => void) => {
    const seat = def?.seats?.[i]; if (!seat) return;
    goTo(seat.x, seat.z, () => { me.current.ry = seat.ry; setAnim(anim); then?.(); });
  };
  /** 가장 가까운 빈자리(방석·장의자)로 가서 앉는다. 자리가 없는 공간이면 그 자리에서 앉는다 */
  const takeSeat = (anim: Anim, then?: () => void, near?: [number, number]) => {
    const seats = def?.seats;
    if (!seats?.length) { setAnim(anim); then?.(); return; }
    const [px, pz] = near ?? [me.current.x, me.current.z];
    const taken = net.players.map((p) => [p.x, p.z]);
    const free = seats.map((st, i) => ({ st, i })).filter(({ st }) => !taken.some(([x, z]) => Math.hypot(x - st.x, z - st.z) < 0.5));
    const best = (free.length ? free : seats.map((st, i) => ({ st, i }))).reduce((b, o) => (Math.hypot(o.st.x - px, o.st.z - pz) < Math.hypot(b.st.x - px, b.st.z - pz) ? o : b));
    sitAt(best.i, anim, then);
  };
  /** '할 수 있는 일' 목록·표지에서 고른 활동: 그곳으로 가서 바로 시작 */
  const goDo = (it: Interactable) => {
    setPanel(null);
    if (it.action === 'sit' || it.action === 'meditate') { doAction(it, it.pos); return; }
    const s = me.current, dx = s.x - it.pos[0], dz = s.z - it.pos[1], d = Math.hypot(dx, dz) || 1;
    const stop = Math.min(it.radius * 0.5, 1.2);
    goTo(it.pos[0] + (dx / d) * stop, it.pos[1] + (dz / d) * stop, () => { me.current.ry = Math.atan2(-dx, -dz); doAction(it); });
  };

  const doAction = (it: Interactable, near?: [number, number]) => {
    switch (it.action) {
      case 'wish': case 'prayer': setPanel({ kind: 'wish', data: it }); break;
      case 'lantern': setAnim('lantern'); setPanel({ kind: 'wish', data: it }); break;
      case 'breath': setAnim('meditate'); setPanel({ kind: 'breath' }); break;
      case 'meditate': takeSeat('meditate', () => setPanel({ kind: 'breath', data: { title: '좌선·묵상' } }), near); break;
      case 'beads': setAnim('beads'); setPanel({ kind: 'beads' }); break;
      case 'candle': { setAnim('candle'); setTimeout(() => { lightNext(); toast('촛불을 밝혔어요. 같은 공간의 다른 방문자에게도 빛이 보여요.'); }, 1800); break; }
      case 'sit': takeSeat('sit', () => toast('자리에 앉았어요. 움직이거나 “일어서기”를 누르면 일어나요.'), near); break;
      case 'gassho': emote('gassho'); setTimeout(() => { emote('bow'); bowSignal.current = performance.now(); }, 1600); break;
      case 'pray': emote('pray'); break;
      case 'kneel': setAnim('kneel'); emote('pray'); break;
      case 'petal': setPetal((p) => p + 1); emote('heart'); playChime(); break;
      case 'info': setPanel({ kind: 'info', data: it.info }); break;
    }
  };

  const sendChat = () => {
    const t = chatText.trim();
    if (!t) return;
    if (solo) { toast('혼자 둘러보기 모드에서는 채팅이 다른 사람에게 전달되지 않아요.', true); return; }
    me.current.bubble = t; me.current.bubbleAt = performance.now();
    net.send({ t: 'chat', text: t });
    net.setChat((c) => [...c.slice(-60), { id: 'me' + Date.now(), nickname: myName, text: t, at: Date.now() }]);
    setChatText('');
  };

  if (!def) return <div className="page narrow"><p>존재하지 않는 공간입니다.</p><Link to="/world" className="btn">소원의 정원로</Link></div>;
  if (!gl) return (
    <div className="page narrow">
      <h1>{def.name}</h1>
      <div className="notice warn"><span className="ico">⚠</span><div>이 기기·브라우저에서 WebGL(3D 그래픽)을 사용할 수 없어 3D 공간을 표시하지 못했어요. 브라우저의 하드웨어 가속 설정을 확인하거나 다른 브라우저를 사용해 주세요.</div></div>
      <p className="muted" style={{ marginTop: 16 }}>{def.intro}</p>
      <Link className="btn" to="/library">나의 서재에서 소원 남기기</Link>
    </div>
  );

  const high = quality === 'high';
  const statusLabel = { online: '실시간 연결됨', connecting: '연결 중…', reconnecting: '재연결 중…', offline: '연결 끊김', unauthorized: '로그인 필요', solo: '혼자 둘러보기' }[net.status];
  const visiblePlayers = net.players.filter((p) => !blocked.has(p.id));

  return (
    <div className="world-root" ref={wrapRef}>
      <Canvas className="world-canvas" shadows={false} dpr={high ? [1, 1.6] : 1} camera={{ position: [def.spawn[0], 8, def.spawn[1] + 12], fov: 50 }}
        gl={{ antialias: high }} onCreated={({ gl: r }) => { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; }}
        frameloop="always">
        <LabelContext.Provider value={registry}>
        <Suspense fallback={null}>
          {def.id === 'garden' && <GardenScene lights={net.lights} wishes={net.wishes} high={high} />}
          {def.id === 'temple' && <TempleScene lights={net.lights} wishes={net.wishes} high={high} />}
          {def.id === 'church' && <ChurchScene lights={net.lights} wishes={net.wishes} high={high} />}
          {def.id === 'cathedral' && <CathedralScene lights={net.lights} wishes={net.wishes} high={high} />}
          <GroundClick controls={controls} def={def} />
          <SeatTargets def={def} onSeat={(i) => sitAt(i)} />
          <Player def={def} me={me} controls={controls} look={look} rig={camRig}
            onMoveSend={(s) => net.send({ t: 'move', x: s.x, z: s.z, ry: s.ry, anim: s.anim })} />
          {visiblePlayers.map((p) => <Remote key={p.id} p={p} onSelect={(pl) => setPanel({ kind: 'player', data: pl })} />)}
          <NpcLayer room={def.id} me={me} bowSignal={bowSignal} />
          {def.id === 'garden' && <Petals trigger={petal} at={[-11, 5]} />}
          {high && !reduce && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur luminanceThreshold={0.7} intensity={0.9} radius={0.7} />
            </EffectComposer>
          )}
          <LabelProjector registry={registry} />
        </Suspense>
        </LabelContext.Provider>
      </Canvas>
      <LabelLayer registry={registry} items={[
        { id: 'me', kind: 'player', text: `${myName} (나)`, me: true },
        ...npcLabels(def.id),
        ...visiblePlayers.map((p) => ({ id: 'p:' + p.id, kind: 'player' as const, text: p.nickname })),
        ...net.wishes.slice(0, 10).map((w) => ({ id: 'wish:' + w.id, kind: 'wish' as const, text: w.body, sub: w.nickname })),
        ...def.interactables.map((it) => ({ id: 'spot:' + it.id, kind: 'spot' as const, text: it.short || it.label, pos: [it.pos[0], 2.7, it.pos[1]] as [number, number, number], maxDist: 95, onClick: () => goDo(it) })),
      ]} />

      {/* 상단 HUD */}
      <div className="hud hud-top">
        <button className="hud-chip btn" onClick={() => nav(def.id === 'garden' ? '/world' : '/sanctuary')} aria-label="공간에서 나가기">← 나가기</button>
        <div className="hud-chip"><strong>{def.name}</strong><span className="faint">{def.en}</span></div>
        <div className="hud-chip" role="status" aria-live="polite">
          <span className={`dot ${net.status === 'online' ? '' : net.status === 'solo' ? 'wait' : net.status === 'connecting' || net.status === 'reconnecting' ? 'wait' : 'off'}`} />
          {statusLabel}{net.status === 'online' && <> · {net.instance}번 방 · {net.count}/{net.capacity}명</>}
        </div>
        <span className="spacer" />
        <button className="hud-chip btn primary-chip" onClick={() => setPanel({ kind: 'acts' })}>✧ 할 수 있는 일</button>
        <button className="hud-chip btn" onClick={() => setView((v) => (v === 'first' ? 'third' : 'first'))} aria-pressed={view === 'first'} title="V 키로도 바꿀 수 있어요">{view === 'first' ? '👁 내 눈으로 보기' : '🎥 멀리서 보기'}</button>
        <button className="hud-chip btn" onClick={() => setPanel({ kind: 'people' })}>함께 있는 사람 {visiblePlayers.length}</button>
        <button className="hud-chip btn" onClick={() => { const q = high ? 'low' : 'high'; setQuality(q); saveQuality(q); }}>{high ? '고품질' : '가벼운 모드'}</button>
        <button className="hud-chip btn" onClick={() => { const [x, z] = def.spawn; me.current.x = x; me.current.z = z; me.current.anim = 'idle'; controls.current.target = null; net.send({ t: 'move', x, z, ry: Math.PI, anim: 'idle' }); }}>처음 자리로</button>
        <button className="hud-chip btn" onClick={() => setPanel({ kind: 'help' })} aria-label="조작 도움말">?</button>
        <SoundToggle />
      </div>

      {(net.status === 'solo' || net.status === 'unauthorized') && (
        <div className="hud" style={{ top: 64, left: 12 }}>
          <div className="hud-chip" style={{ maxWidth: 520, whiteSpace: 'normal', display: 'block', borderRadius: 16 }}>
            {user || portfolio ? '혼자 둘러보는 중이에요. 다른 이용자와 연결되지 않습니다.' : <>혼자 둘러보는 중 — <Link to={`/login?next=/world/${def.id}`}>로그인</Link>하면 다른 이용자와 실시간으로 함께 머물고, 공개 소원을 나눌 수 있어요.</>}
          </div>
        </div>
      )}

      {near && !panel && (
        <div className="prompt-pop">
          <button className="btn primary" onClick={() => doAction(near)}>✧ {near.label} <span className="faint" style={{ marginLeft: 6, color: '#2a1f4d', fontSize: '.78rem' }}>누르기 · E</span></button>
        </div>
      )}

      {/* 하단 HUD */}
      <div className="hud hud-bottom">
        <div className="chat-box" aria-label="채팅">
          <div className="chat-log" aria-live="polite">
            {net.chat.slice(-30).map((c) => c.system ? <div key={c.id} className="sys">✧ {c.text}</div> : (
              <div key={c.id}><strong style={{ color: 'var(--pink-2)' }}>{c.nickname}</strong> {c.text}</div>
            ))}
            {!net.chat.length && <div className="sys">{def.intro}</div>}
          </div>
          <form className="row" style={{ flexWrap: 'nowrap', gap: 6, marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); sendChat(); }}>
            <input id="chat-input" className="input" style={{ minHeight: 38, padding: '6px 12px', fontSize: '.88rem' }} maxLength={120} placeholder={solo ? (portfolio ? '함께 입장하면 채팅할 수 있어요' : '로그인하면 채팅할 수 있어요') : '메시지 (Enter로 포커스)'} value={chatText} onChange={(e) => setChatText(e.target.value)} disabled={solo} aria-label="채팅 메시지" />
            <button className="btn small" disabled={solo}>보내기</button>
          </form>
          <div className="faint" style={{ fontSize: '.72rem', marginTop: 4 }}>공개 채팅입니다. 전화번호·이메일 등 개인정보를 적지 마세요. AI 상담과는 별개의 기능이에요.</div>
        </div>
        <div className="emote-bar" role="toolbar" aria-label="동작">
          <button className="btn small" onClick={() => emote('wave')}>👋 인사</button>
          {seated && <button className="btn small primary" onClick={() => { setAnim('idle'); setPanel((p) => (p?.kind === 'breath' || p?.kind === 'beads' ? null : p)); }}>일어서기</button>}
        </div>
      </div>

      <div className="dpad" aria-label="이동 버튼">
        {[[null, [0, -1], null], [[-1, 0], null, [1, 0]], [null, [0, 1], null]].map((row, r) => row.map((d, c) => d ? (
          <button key={`${r}${c}`} aria-label={['위', '왼쪽', '오른쪽', '아래'][r === 0 ? 0 : r === 2 ? 3 : c === 0 ? 1 : 2]}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); controls.current.dpad = { x: d[0], z: d[1] }; }}
            onPointerUp={() => (controls.current.dpad = { x: 0, z: 0 })} onPointerCancel={() => (controls.current.dpad = { x: 0, z: 0 })}>
            {['↑', '←', '→', '↓'][r === 0 ? 0 : r === 2 ? 3 : c === 0 ? 1 : 2]}
          </button>
        ) : <span key={`${r}${c}`} />))}
      </div>

      {panel && (
        <div className="side-panel panel solid fade-in" role="dialog" aria-label="활동 패널">
          <div className="row" style={{ marginBottom: 8 }}><span className="spacer" /><button className="btn small icon" onClick={() => setPanel(null)} aria-label="닫기">✕</button></div>
          {panel.kind === 'wish' && <WishPanel def={def} it={panel.data} solo={solo} portfolio={portfolio} sendPublic={(kind, body) => net.send({ t: 'wish', kind, body })} onDone={(pub) => { const l = lightNext(); emote(def.id === 'temple' ? 'gassho' : 'pray'); setPanel(null); toast(pub ? '소원이 공개되어 이 공간에 빛으로 떠올랐어요.' : '소원을 비공개로 서재에 보관했어요.'); return l; }} />}
          {panel.kind === 'breath' && <BreathPanel title={panel.data?.title} onClose={() => { setPanel(null); setAnim('idle'); }} />}
          {panel.kind === 'beads' && <BeadsMala />}
          {panel.kind === 'info' && <InfoPanel k={panel.data} def={def} />}
          {panel.kind === 'acts' && (
            <div className="stack acts-list">
              <h3>{def.name}에서 할 수 있는 일</h3>
              <p className="hint">항목을 누르면 그곳으로 이동해 바로 시작해요. 화면 속 <span className="spot-tag static">✧ 표지</span>를 눌러도 돼요.</p>
              {def.interactables.map((it) => (
                <button key={it.id} className="act-item" onClick={() => goDo(it)}>
                  <strong>{it.label}</strong>
                  {it.desc && <span>{it.desc}</span>}
                </button>
              ))}
              {!!def.seats?.length && <p className="hint">{def.id === 'temple' ? '법당 안의 방석' : '장의자'}는 직접 눌러도 그 자리에 앉아요.</p>}
            </div>
          )}
          {panel.kind === 'help' && (
            <div className="stack">
              <h3>조작 방법</h3>
              <p className="muted">이동: <span className="kbd">W</span><span className="kbd">A</span><span className="kbd">S</span><span className="kbd">D</span> 또는 방향키(보고 있는 방향 기준), 바닥을 짧게 누르면 그곳으로 걸어가요. 모바일은 오른쪽 아래 방향 버튼.</p>
              <p className="muted">둘러보기: 화면을 끌면 360° 회전, 마우스 휠로 가까이·멀리. <span className="kbd">V</span> 또는 위 버튼으로 “멀리서 보기 ↔ 내 눈으로 보기”를 바꿔요.</p>
              <p className="muted">활동: 위의 “✧ 할 수 있는 일”이나 공간 곳곳의 ✧ 표지를 누르면 그곳으로 가서 시작해요. 방석·장의자는 직접 누르면 앉아요.</p>
              <p className="muted">채팅: <span className="kbd">Enter</span>로 입력창 이동. 다른 아바타를 클릭하면 차단·신고할 수 있어요.</p>
              <p className="hint">{def.cultural}</p>
            </div>
          )}
          {panel.kind === 'people' && (
            <div className="stack">
              <h3>함께 있는 사람</h3>
              {!visiblePlayers.length && <p className="muted">{solo ? '혼자 둘러보기 중이에요.' : '지금은 이 방에 나 혼자예요. 다른 브라우저나 기기에서 다른 계정으로 접속하면 서로 보여요.'}</p>}
              {visiblePlayers.map((p) => <button key={p.id} className="btn small" style={{ justifyContent: 'flex-start' }} onClick={() => setPanel({ kind: 'player', data: p })}><span style={{ width: 12, height: 12, borderRadius: 6, background: p.color, display: 'inline-block' }} /> {p.nickname}</button>)}
            </div>
          )}
          {panel.kind === 'player' && (
            <div className="stack">
              <h3>{panel.data.nickname}</h3>
              <p className="hint">닉네임만 표시되며 아이디 등 개인정보는 공개되지 않아요.</p>
              <button className="btn small" onClick={() => { net.send({ t: 'block', id: panel.data.id }); setBlocked((b) => new Set(b).add(panel.data.id)); setPanel(null); }}>차단하기 — 서로의 채팅·아바타가 내게 보이지 않아요</button>
              {portfolio ? <p className="hint">체험판에는 운영자 신고 창구가 없어요. 불편하면 차단해 주세요(차단은 이번 접속 동안 유지돼요).</p> : <ReportForm onSubmit={(reason) => { net.send({ t: 'report', id: panel.data.id, reason, excerpt: net.chat.filter((c) => c.userId === panel.data.id).slice(-3).map((c) => c.text).join(' / ') }); setPanel(null); }} />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ReportForm({ onSubmit }: { onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('괴롭힘·욕설');
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onSubmit(reason); }}>
      <label className="label" htmlFor="rr">신고 사유</label>
      <select id="rr" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
        {['괴롭힘·욕설', '도배·스팸', '개인정보 노출', '종교·문화 비하', '기타 부적절한 행동'].map((r) => <option key={r}>{r}</option>)}
      </select>
      <button className="btn small danger">신고하기</button>
    </form>
  );
}

function WishPanel({ def, it, solo, portfolio, sendPublic, onDone }: { def: RoomDef; it: Interactable; solo: boolean; portfolio: boolean; sendPublic: (kind: 'wish' | 'prayer', body: string) => void; onDone: (pub: boolean) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [vis, setVis] = useState<'private' | 'public'>('private');
  const [busy, setBusy] = useState(false);
  const isPrayer = it.action === 'prayer';
  const title = it.action === 'lantern' ? '연등에 소원 담기' : isPrayer ? (def.id === 'cathedral' ? '기도 지향 적기' : '감사·소망 카드') : '소원 나무에 소원 걸기';
  const submit = async () => {
    if (!text.trim()) return;
    if (vis === 'public' && text.length > 140) { toast('공개 소원은 140자 이내로 적어 주세요.', true); return; }
    setBusy(true);
    try {
      const canShare = (!!user || portfolio) && !solo;
      if (portfolio) {
        // 데모: 내 기록은 이 브라우저에 비공개로, 공개를 고르면 이 공간에 24시간 동안만 떠오름(서버 DB에 저장하지 않음)
        await addEntry(null, { kind: isPrayer ? 'prayer' : 'wish', title, body: text.trim(), room: def.id });
        if (canShare && vis === 'public') sendPublic(isPrayer ? 'prayer' : 'wish', text.trim());
      } else await addEntry(user, { kind: isPrayer ? 'prayer' : 'wish', title, body: text.trim(), room: def.id, visibility: user && !solo ? vis : 'private' });
      onDone(vis === 'public' && canShare);
    } catch (e: any) { toast(e.message, true); }
    setBusy(false);
  };
  return (
    <div className="stack">
      <h3>{title}</h3>
      <textarea className="input" maxLength={vis === 'public' ? 140 : 1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={isPrayer ? '감사한 일, 바라는 일, 누군가를 위한 마음을 적어 보세요.' : '마음속 소원을 한 줄로 적어 보세요.'} aria-label="소원 내용" autoFocus />
      <div className="radio-group" role="radiogroup" aria-label="공개 범위">
        <label className="radio-chip"><input type="radio" checked={vis === 'private'} onChange={() => setVis('private')} /><span>🔒 비공개 (기본)</span></label>
        <label className="radio-chip"><input type="radio" checked={vis === 'public'} onChange={() => setVis('public')} disabled={(!user && !portfolio) || solo} /><span>✧ 이 공간에 공개</span></label>
      </div>
      <p className="hint">{portfolio ? (vis === 'public' ? '공개하면 닉네임과 함께 이 공간 방문자에게 24시간 동안 보여요. 내 기록은 이 브라우저의 서재에만 남아요.' : '이 브라우저의 서재에만 비공개로 보관돼요.') : !user ? '로그인하지 않으면 이 브라우저에만 비공개로 저장돼요.' : vis === 'public' ? '공개하면 닉네임과 함께 이 공간의 방문자에게 보여요(아이디는 공개되지 않음). 서재에서 언제든 비공개로 바꾸거나 삭제할 수 있어요.' : '나의 서재에만 보관되고 다른 사람에게 보이지 않아요.'}</p>
      <button className="btn primary" disabled={busy || !text.trim()} onClick={submit}>{busy ? '저장 중…' : '빛으로 남기기'}</button>
      <p className="faint" style={{ fontSize: '.78rem' }}>소원과 기도는 개인의 묵상·다짐을 위한 체험이며, 이루어짐을 약속하지 않습니다.</p>
    </div>
  );
}

function BreathPanel({ title = '호흡 가다듬기', onClose }: { title?: string; onClose: () => void }) {
  const steps = [{ t: '천천히 들이쉬어요', s: 4, scale: 1.25 }, { t: '잠시 머물러요', s: 4, scale: 1.25 }, { t: '길게 내쉬어요', s: 6, scale: 0.85 }];
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0].s);
  const [cycles, setCycles] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setLeft((l) => {
        if (l > 1) return l - 1;
        setI((x) => { const n = (x + 1) % steps.length; if (n === 0) setCycles((c) => c + 1); setLeft(steps[n].s); return n; });
        return l;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []); // eslint-disable-line
  return (
    <div style={{ textAlign: 'center' }}>
      <h3>{title}</h3>
      <div className="breath-ring" style={{ transform: `scale(${steps[i].scale})`, transitionDuration: `${steps[i].s}s` }}>
        <div><div style={{ fontSize: '1.05rem' }}>{steps[i].t}</div><div className="deco" style={{ fontSize: '2rem' }}>{left}</div></div>
      </div>
      <p className="hint">완료한 호흡 {cycles}회 · 4초 들숨 · 4초 머묾 · 6초 날숨</p>
      <p className="faint" style={{ fontSize: '.78rem' }}>어지럽거나 불편하면 언제든 멈추고 평소대로 호흡하세요. 의료적 치료를 대신하지 않습니다.</p>
      <button className="btn small" onClick={onClose}>마치기</button>
    </div>
  );
}

function InfoPanel({ k, def }: { k: string; def: RoomDef }) {
  const info = CULTURE_INFO[k];
  if (!info) return null;
  return (
    <div className="stack">
      <h3>{info.title}</h3>
      <ul className="read-list">{info.items.map((x, i) => <li key={i} className="muted" style={{ fontSize: '.92rem' }}>{x}</li>)}</ul>
      <p className="hint">{def.cultural} 실제 공동체의 의례와 예절은 해당 사찰·교회·성당의 안내를 따라 주세요.</p>
    </div>
  );
}
