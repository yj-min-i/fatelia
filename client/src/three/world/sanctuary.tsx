// 신앙의 공간 — 사찰·교회·성당. 바깥 마당에서 걸어 들어가 내부까지 둘러볼 수 있다.
// 모든 형태·무늬는 기본 도형과 캔버스로 직접 만들었다(외부 3D 모델·이미지 없음).
// 종교 인물(불상·예수상·성모상)은 직접 재현하지 않고 빛·꽃·연화대 같은 상징으로 표현했다.
import { ReactNode, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { SkyDome, TwinkleStars, BlossomTree, GlowOrb, CrescentMoon, PALETTE } from '../common';
import { Lantern, Candle, WishTags, KoreanRoof } from './props';
import { playerZone, camMode } from './worldState';
import { BuddhaStatue } from './figures';
import { woodFloor, stoneTiles, pavingStones, dancheongBand, dancheongCeiling, latticeDoor, gothicGlass, roseWindow, plaster, ashlar, grass } from './textures';
import type { PublicWish } from './useWorldSocket';

type V3 = [number, number, number];
interface SceneProps { lights: Set<string>; wishes: PublicWish[]; high: boolean }

/** 내가 실내(zone)에 들어가면 숨는 부분(지붕·앞벽) — 카메라가 벽에 가리지 않게 */
export function Cutaway({ zone, children }: { zone: string; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.visible = playerZone.current !== zone || camMode.current === 'first'; });
  return <group ref={g}>{children}</group>;
}

export function Box({ p, s, c, mat, rot }: { p: V3; s: V3; c?: string; mat?: THREE.Material; rot?: V3 }) {
  return <mesh position={p} rotation={rot} material={mat}><boxGeometry args={s} />{!mat && <meshStandardMaterial color={c} roughness={0.75} />}</mesh>;
}

/** 산 능선 실루엣 */
export function Mountains({ color = '#2a2552', count = 14, r0 = 90 }) {
  const items = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.13;
    const r = r0 + (i % 4) * 14;
    return { p: [Math.cos(a) * r, 0, Math.sin(a) * r] as V3, h: 28 + ((i * 37) % 30), w: 30 + ((i * 53) % 26) };
  }), [count, r0]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }), [color]);
  return <>{items.map((m, i) => <mesh key={i} position={[m.p[0], m.h / 2 - 2, m.p[2]]} material={mat}><coneGeometry args={[m.w, m.h, 7]} /></mesh>)}</>;
}

/** 빛줄기(창에서 들어오는 빛) */
export function LightShaft({ position, rotation, length = 12, r0 = 0.7, r1 = 2.4, color = '#fff1d6', opacity = 0.07 }: { position: V3; rotation: V3; length?: number; r0?: number; r1?: number; color?: string; opacity?: number }) {
  return <mesh position={position} rotation={rotation}><cylinderGeometry args={[r0, r1, length, 20, 1, true]} /><meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} blending={THREE.AdditiveBlending} /></mesh>;
}

/** 샹들리에(촛불 고리 + 은은한 빛) */
export function Chandelier({ position, radius = 1.2, color = '#ffd9a8', intensity = 14 }: { position: V3; radius?: number; color?: string; intensity?: number }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.02, 0.02, 3.2, 4]} /><meshStandardMaterial color="#3a2c22" /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[radius, 0.06, 8, 32]} /><meshStandardMaterial color="#c9a46a" metalness={0.8} roughness={0.3} /></mesh>
      {Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * radius, 0.16, Math.sin(a) * radius]}><sphereGeometry args={[0.07, 8, 6]} /><meshBasicMaterial color="#fff0c8" toneMapped={false} /></mesh>; })}
      <GlowOrb size={radius * 4.5} color={color} opacity={0.5} />
      <pointLight intensity={intensity} distance={16} color={color} />
    </group>
  );
}

/** 바깥 가로등 */
export function LampPost({ position, color = '#ffd9a8' }: { position: V3; color?: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.07, 0.1, 3.2, 8]} /><meshStandardMaterial color="#2e2742" metalness={0.6} roughness={0.4} /></mesh>
      <mesh position={[0, 3.35, 0]}><sphereGeometry args={[0.28, 16, 12]} /><meshBasicMaterial color="#fff2d8" toneMapped={false} /></mesh>
      <GlowOrb position={[0, 3.35, 0]} size={3.2} color={color} opacity={0.75} />
      <pointLight position={[0, 3.2, 0]} intensity={6} distance={9} color={color} />
    </group>
  );
}

/** 첨두 아치 테두리(고딕) */
export function PointedArch({ position, w, h, depth = 0.5, color = '#d8cfe8', thick = 0.35 }: { position: V3; w: number; h: number; depth?: number; color?: string; thick?: number }) {
  const geo = useMemo(() => {
    const o = new THREE.Shape(), r = w / 2;
    const spring = h - r * 1.25;
    o.moveTo(-r - thick, 0); o.lineTo(-r - thick, spring);
    o.quadraticCurveTo(-r - thick, h + thick * 0.6, 0, h + thick);
    o.quadraticCurveTo(r + thick, h + thick * 0.6, r + thick, spring); o.lineTo(r + thick, 0); o.lineTo(r, 0); o.lineTo(r, spring);
    o.quadraticCurveTo(r, h, 0, h); o.quadraticCurveTo(-r, h, -r, spring); o.lineTo(-r, 0); o.closePath();
    const g = new THREE.ExtrudeGeometry(o, { depth, bevelEnabled: false, curveSegments: 20 });
    g.translate(0, 0, -depth / 2);
    return g;
  }, [w, h, depth, thick]);
  return <mesh geometry={geo} position={position}><meshStandardMaterial color={color} roughness={0.6} /></mesh>;
}

/** 박공(삼각) 벽 */
export function Gable({ position, w, h, depth = 0.4, mat }: { position: V3; w: number; h: number; depth?: number; mat: THREE.Material }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g;
  }, [w, h, depth]);
  return <mesh geometry={geo} position={position} material={mat} />;
}

// ══════════════════════════════════════════════════════
// 사찰 — 일주문 → 마당(탑·석등·연등·종각·연못) → 대웅전 내부(수미단·광배·단청 천장)
// ══════════════════════════════════════════════════════
const RED = '#a8423f', TEAL = '#2f7f74', GOLD = '#e8c27a';

export function Lotus({ position, scale = 1, color = '#f7c6d9', glow = true }: { position: V3; scale?: number; color?: string; glow?: boolean }) {
  return (
    <group position={position} scale={scale}>
      {[0, 1].map((ring) => Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 + ring * 0.31;
        return <mesh key={`${ring}-${i}`} position={[Math.cos(a) * (0.55 - ring * 0.18), 0.18 + ring * 0.12, Math.sin(a) * (0.55 - ring * 0.18)]} rotation={[Math.sin(a) * (0.9 - ring * 0.3), 0, -Math.cos(a) * (0.9 - ring * 0.3)]}>
          <sphereGeometry args={[0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={ring ? '#fff1f6' : color} emissive={color} emissiveIntensity={glow ? 0.35 : 0.1} side={THREE.DoubleSide} />
        </mesh>;
      }))}
      <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[0.62, 0.5, 0.14, 20]} /><meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} /></mesh>
    </group>
  );
}

/** 연화대 + 광배(빛의 테) — 불상을 재현하지 않고 상징으로 */
export function LotusThrone({ position, scale = 1, statue = false }: { position: V3; scale?: number; statue?: boolean }) {
  const halo = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (halo.current) halo.current.rotation.z = clock.elapsedTime * 0.08; });
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.95, 1.15, 0.7, 8]} /><meshStandardMaterial color="#7a2f35" roughness={0.5} /></mesh>
      <Lotus position={[0, 0.7, 0]} scale={1.6} color="#f2b3c8" glow={!statue} />
      {statue ? <BuddhaStatue position={[0, 0.86, 0]} /> : <>
        <mesh position={[0, 1.55, 0]}><sphereGeometry args={[0.42, 24, 18]} /><meshStandardMaterial color="#fff3d1" emissive="#ffd88a" emissiveIntensity={0.7} /></mesh>
        <GlowOrb position={[0, 1.55, 0]} size={2.6} color="#ffd88a" opacity={0.4} />
      </>}
      <group position={[0, statue ? 2.5 : 2.2, statue ? -0.5 : -0.45]}>
        <mesh><circleGeometry args={[1.45, 48]} /><meshStandardMaterial color={statue ? '#8a5a2a' : '#e8b860'} metalness={0.6} roughness={0.35} emissive="#c48a2c" emissiveIntensity={statue ? 0.12 : 0.35} side={THREE.DoubleSide} /></mesh>
        <mesh ref={halo} position={[0, 0, 0.02]}><ringGeometry args={[1.05, 1.32, 48, 1]} /><meshStandardMaterial color="#ffe9b8" emissive="#f5c26b" emissiveIntensity={0.6} side={THREE.DoubleSide} /></mesh>
        {Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.01]} rotation={[0, 0, a - Math.PI / 2]}><coneGeometry args={[0.13, 0.42, 3]} /><meshStandardMaterial color="#f3cf86" emissive="#e9a94a" emissiveIntensity={0.6} /></mesh>; })}
        <GlowOrb size={4.6} color="#ffcf7a" opacity={statue ? 0.1 : 0.28} />
      </group>
    </group>
  );
}

export function StonePagoda({ position }: { position: V3 }) {
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: pavingStones('#cfc8db', [1, 1], 21), color: '#d9d2e6', roughness: 0.9 }), []);
  return (
    <group position={position}>
      <Box p={[0, 0.25, 0]} s={[3.6, 0.5, 3.6]} mat={stone} />
      <Box p={[0, 0.9, 0]} s={[2.8, 0.8, 2.8]} mat={stone} />
      {[0, 1, 2].map((i) => {
        const w = 1.9 - i * 0.32;
        return (
          <group key={i} position={[0, 1.9 + i * 1.45, 0]}>
            <Box p={[0, 0, 0]} s={[w, 1, w]} mat={stone} />
            <mesh position={[0, 0.62, 0]}><cylinderGeometry args={[(w + 0.9) * 0.62, (w + 0.9) * 0.72, 0.24, 4, 1]} /><meshStandardMaterial color="#b3aac4" roughness={0.9} /></mesh>
            {[0, 1, 2, 3].map((k) => <mesh key={k} position={[Math.cos(k * Math.PI / 2 + Math.PI / 4) * (w + 0.9) * 0.68, 0.72, Math.sin(k * Math.PI / 2 + Math.PI / 4) * (w + 0.9) * 0.68]}><sphereGeometry args={[0.07, 6, 6]} /><meshStandardMaterial color={GOLD} metalness={0.8} /></mesh>)}
          </group>
        );
      })}
      <mesh position={[0, 6.6, 0]}><cylinderGeometry args={[0.06, 0.12, 1.6, 8]} /><meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} /></mesh>
      {[0, 1, 2].map((i) => <mesh key={i} position={[0, 6.2 + i * 0.4, 0]}><torusGeometry args={[0.2 - i * 0.04, 0.04, 6, 16]} /><meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} /></mesh>)}
    </group>
  );
}

export function StoneLantern({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[0.5, 0.6, 0.3, 8]} /><meshStandardMaterial color="#b9b1c8" /></mesh>
      <mesh position={[0, 1, 0]}><cylinderGeometry args={[0.16, 0.22, 1.5, 8]} /><meshStandardMaterial color="#c4bcd0" /></mesh>
      <mesh position={[0, 1.85, 0]}><cylinderGeometry args={[0.55, 0.45, 0.22, 8]} /><meshStandardMaterial color="#c4bcd0" /></mesh>
      <mesh position={[0, 2.35, 0]}><cylinderGeometry args={[0.4, 0.4, 0.8, 8]} /><meshStandardMaterial color="#fff1cf" emissive="#ffc97a" emissiveIntensity={1.2} toneMapped={false} /></mesh>
      <mesh position={[0, 2.95, 0]}><coneGeometry args={[0.75, 0.5, 8]} /><meshStandardMaterial color="#9f96b4" /></mesh>
      <GlowOrb position={[0, 2.35, 0]} size={2.6} color="#ffc97a" opacity={0.7} />
      <pointLight position={[0, 2.4, 0]} intensity={4} distance={7} color="#ffcf91" />
    </group>
  );
}

export function BellPavilion({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <Box p={[0, 0.15, 0]} s={[5, 0.3, 5]} c="#b9b1c8" />
      {[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([x, z], i) => <mesh key={i} position={[x, 2.3, z]}><cylinderGeometry args={[0.18, 0.2, 4.2, 10]} /><meshStandardMaterial color={RED} /></mesh>)}
      <group position={[0, 4.4, 0]}><KoreanRoof width={5.4} depth={6.6} height={2.4} /></group>
      <mesh position={[0, 3.55, 0]}><boxGeometry args={[4.6, 0.35, 4.6]} /><meshStandardMaterial map={dancheongBand()} /></mesh>
      <group position={[0, 2.4, 0]}>
        <mesh><cylinderGeometry args={[0.65, 0.9, 1.7, 24]} /><meshStandardMaterial color="#6b5a3a" metalness={0.7} roughness={0.35} /></mesh>
        <mesh position={[0, 0.95, 0]}><sphereGeometry args={[0.65, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#6b5a3a" metalness={0.7} roughness={0.35} /></mesh>
        <mesh position={[0, -0.3, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.78, 0.05, 6, 24]} /><meshStandardMaterial color="#9a8452" metalness={0.8} /></mesh>
      </group>
    </group>
  );
}

export function Maple({ position, color = '#e8846b', scale = 1 }: { position: V3; color?: string; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.18, 0.3, 3.2, 8]} /><meshStandardMaterial color="#4a3346" /></mesh>
      {[[0, 3.6, 0, 1.7], [1, 3.1, 0.4, 1.2], [-1, 3.2, -0.3, 1.3], [0.2, 4.4, -0.5, 1.1]].map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]}><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={color} flatShading roughness={0.8} emissive={color} emissiveIntensity={0.12} /></mesh>)}
    </group>
  );
}

/** 대웅전: 바깥 형태 + 내부. 내부 영역 x -8..8, z -21..-9 */
function DaeungJeon({ high }: { high: boolean }) {
  const outerWall = useMemo(() => new THREE.MeshStandardMaterial({ map: plaster('#efe2d2', [4, 1.5], 11), roughness: 0.9 }), []);
  const innerWall = useMemo(() => new THREE.MeshStandardMaterial({ map: plaster('#e9d8c4', [4, 1.5], 12), roughness: 0.9, side: THREE.DoubleSide }), []);
  const band = useMemo(() => new THREE.MeshStandardMaterial({ map: dancheongBand(), roughness: 0.7 }), []);
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ map: woodFloor('#9a6a44', [4, 3], 13), roughness: 0.55 }), []);
  const ceil = useMemo(() => new THREE.MeshStandardMaterial({ map: dancheongCeiling([6, 4]), roughness: 0.8, side: THREE.DoubleSide }), []);
  const door = useMemo(() => new THREE.MeshStandardMaterial({ map: latticeDoor(true), emissive: '#ffcf91', emissiveIntensity: 0.35, emissiveMap: latticeDoor(true), roughness: 0.8 }), []);
  const wood = '#6e3b2a';
  const lanternColors = ['#FF9CB4', '#FFD6A5', '#9EDDD3', '#8CA8EE', '#F7D3EA', '#C9B8FF', '#FFE08A'];
  return (
    <group>
      {/* 기단·계단 */}
      <Box p={[0, 0.06, -15]} s={[19, 0.12, 14.6]} c="#c7bfd4" />
      {[-4, 4].map((x) => <Box key={x} p={[x, 0.09, -8.1]} s={[3, 0.06, 1]} c="#d8d1e4" />)}
      {/* 바닥·내벽·천장 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, -15]} material={floor}><planeGeometry args={[16, 12]} /></mesh>
      <Box p={[0, 3, -21.1]} s={[16.8, 6, 0.4]} mat={outerWall} />
      {[-8.2, 8.2].map((x) => <Box key={x} p={[x, 3, -15]} s={[0.4, 6, 12.6]} mat={outerWall} />)}
      <mesh position={[0, 3, -20.88]} material={innerWall}><planeGeometry args={[16, 6]} /></mesh>
      {/* 벽의 목재 기둥선 */}
      {[-7.8, -4.8, -1.6, 1.6, 4.8, 7.8].map((x) => <Box key={x} p={[x, 3, -20.8]} s={[0.22, 6, 0.12]} c={wood} />)}
      {[-7.95, 7.95].map((x) => [-19, -16, -13, -10].map((z) => <Box key={`${x}${z}`} p={[x, 3, z]} s={[0.12, 6, 0.22]} c={wood} />))}
      <Box p={[0, 4.4, -20.8]} s={[16, 0.25, 0.14]} c={RED} />
      <mesh position={[0, 6.02, -15]} rotation={[Math.PI / 2, 0, 0]} material={ceil}><planeGeometry args={[16.4, 12.4]} /></mesh>
      {[-12.2, -15, -17.8].map((z) => <Box key={z} p={[0, 5.8, z]} s={[16.2, 0.36, 0.36]} mat={band} />)}
      {/* 안쪽 기둥 */}
      {[[-4.8, -12.2], [4.8, -12.2], [-4.8, -17], [4.8, -17]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.55, 0.62, 0.4, 12]} /><meshStandardMaterial color="#c4bcd0" /></mesh>
          <mesh position={[0, 3.1, 0]}><cylinderGeometry args={[0.34, 0.38, 5.6, 14]} /><meshStandardMaterial color={RED} roughness={0.55} /></mesh>
          <mesh position={[0, 5.6, 0]}><boxGeometry args={[0.95, 0.4, 0.95]} /><meshStandardMaterial map={dancheongBand()} /></mesh>
        </group>
      ))}
      {/* 수미단과 연화대 */}
      <group position={[0, 0, -19.6]}>
        <Box p={[0, 0.55, 0]} s={[11.4, 1.1, 2.4]} c="#7a2f35" />
        <Box p={[0, 1.13, 0]} s={[11.8, 0.08, 2.6]} c={GOLD} />
        {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[-5 + i * 1.25, 0.55, 1.21]}><planeGeometry args={[1.0, 0.7]} /><meshStandardMaterial color="#c9973f" emissive="#8a5a1c" emissiveIntensity={0.3} metalness={0.5} roughness={0.4} /></mesh>)}
        <Box p={[0, 1.45, -0.4]} s={[9.6, 0.6, 1.4]} c="#8b3a3a" />
        <LotusThrone position={[0, 1.75, -0.4]} scale={1.1} />
        <LotusThrone position={[-3.4, 1.75, -0.4]} scale={0.82} />
        <LotusThrone position={[3.4, 1.75, -0.4]} scale={0.82} />
        {[-4.6, -2, 2, 4.6].map((x) => <Candle key={x} position={[x, 1.17, 0.85]} lit />)}
        <group position={[0, 1.17, 0.85]}>
          <mesh position={[0, 0.16, 0]}><cylinderGeometry args={[0.3, 0.22, 0.32, 16]} /><meshStandardMaterial color="#6b5a3a" metalness={0.7} roughness={0.35} /></mesh>
          <Sparkles count={high ? 26 : 10} scale={[0.6, 2.6, 0.6]} position={[0, 1.5, 0]} size={2} speed={0.25} color="#efe6ff" opacity={0.6} />
        </group>
      </group>
      {/* 닫집(천개) */}
      <group position={[0, 5.0, -19.4]}>
        <Box p={[0, 0, 0]} s={[5.6, 0.7, 2.8]} mat={band} />
        <Box p={[0, 0.45, 0]} s={[6.2, 0.2, 3.2]} c={GOLD} />
        {[-2.6, 2.6].map((x) => <mesh key={x} position={[x, -0.6, 1.2]}><coneGeometry args={[0.16, 0.6, 6]} /><meshStandardMaterial color={GOLD} metalness={0.7} /></mesh>)}
      </group>
      {/* 천장 연등 */}
      {Array.from({ length: 15 }, (_, i) => {
        const x = -6 + (i % 5) * 3, z = -11 - Math.floor(i / 5) * 2.6;
        const c = lanternColors[i % lanternColors.length];
        return (
          <group key={i} position={[x, 5.25 - (i % 2) * 0.2, z]}>
            <mesh position={[0, 0.4, 0]}><cylinderGeometry args={[0.008, 0.008, 0.8, 3]} /><meshStandardMaterial color="#5a4636" /></mesh>
            <Lantern position={[0, 0, 0]} lit color={c} size={0.24} />
          </group>
        );
      })}
      {/* 방석 */}
      {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[-5.8 + (i % 4) * 1.1, 0.24, -12.6 - Math.floor(i / 4) * 1.3]}><cylinderGeometry args={[0.45, 0.5, 0.2, 20]} /><meshStandardMaterial color={i % 2 ? '#8a3a5c' : '#5d3a7c'} roughness={0.9} /></mesh>)}
      {/* 염주 받침 */}
      <group position={[4.6, 0.13, -13.4]}>
        <Box p={[0, 0.45, 0]} s={[1.5, 0.9, 0.8]} c="#5b3426" />
        <mesh position={[0, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.38, 0.06, 10, 40]} /><meshStandardMaterial color="#c9a978" metalness={0.4} roughness={0.4} /></mesh>
      </group>
      <pointLight position={[0, 4.6, -14]} intensity={26} distance={16} color="#ffd29a" />
      <pointLight position={[0, 3.4, -18.4]} intensity={22} distance={10} color="#ffcf7a" />
      {/* 앞면·지붕은 안에 들어가면 숨김 */}
      <Cutaway zone="hall">
        {/* 앞벽: 가운데는 닫힌 어간문, 양옆이 드나드는 문 */}
        {[-6.95, 6.95].map((x) => <Box key={x} p={[x, 3, -9]} s={[2.7, 6, 0.3]} mat={outerWall} />)}
        {[-1.73, 0, 1.73].map((x) => <mesh key={x} position={[x, 2.05, -8.84]} material={door}><planeGeometry args={[1.66, 3.9]} /></mesh>)}
        <Box p={[0, 4.6, -9]} s={[5.4, 2.8, 0.3]} c="#f1e3cf" />
        <Box p={[0, 0.1, -9]} s={[5.4, 0.2, 0.32]} c={wood} />
        {[-4.1, 4.1].map((x) => <Box key={x} p={[x, 5.05, -9]} s={[3.0, 1.9, 0.3]} c="#f1e3cf" />)}
        {[-8.3, -5.6, -2.7, 2.7, 5.6, 8.3].map((x) => <mesh key={x} position={[x, 3, -8.5]}><cylinderGeometry args={[0.3, 0.34, 6, 14]} /><meshStandardMaterial color={RED} roughness={0.55} /></mesh>)}
        {/* 현판 */}
        <group position={[0, 5.55, -8.6]}>
          <Box p={[0, 0, 0]} s={[3.2, 0.8, 0.12]} c="#1f2a44" />
          <mesh position={[0, 0, 0.07]}><planeGeometry args={[2.9, 0.55]} /><meshStandardMaterial color="#e9c46a" emissive="#c9973f" emissiveIntensity={0.4} metalness={0.5} /></mesh>
        </group>
        {/* 공포·단청 띠와 지붕 */}
        {[-8.5, -21.4].map((z) => <Box key={z} p={[0, 6.3, z]} s={[17.4, 0.6, 0.5]} mat={band} />)}
        {[-8.5, 8.5].map((x) => <Box key={x} p={[x, 6.3, -15]} s={[0.5, 0.6, 13.4]} mat={band} />)}
        <group position={[0, 6.6, -15]}><KoreanRoof width={15.5} depth={22} height={5.2} color="#323a55" /></group>
        <Box p={[0, 11.75, -15]} s={[13, 0.45, 0.6]} c="#262c45" />
        {[-6.6, 6.6].map((x) => <mesh key={x} position={[x, 12.1, -15]}><sphereGeometry args={[0.28, 10, 8]} /><meshStandardMaterial color="#262c45" /></mesh>)}
        {[-10.9, 10.9].map((x) => [-7.8, -22.2].map((z) => <mesh key={`${x}${z}`} position={[x, 6.9, z]}><sphereGeometry args={[0.13, 8, 8]} /><meshStandardMaterial color={GOLD} metalness={0.8} /></mesh>))}
      </Cutaway>
    </group>
  );
}

export function TempleScene({ lights, wishes, high }: SceneProps) {
  const lotusPos = useMemo(() => Array.from({ length: 12 }, (_, i) => [-11 + (i % 6) * 4.4, 4.4 + (i % 2) * 0.35, i < 6 ? 6 : 10] as V3), []);
  const lotusColors = ['#FF9CB4', '#FFD6A5', '#9EDDD3', '#8CA8EE', '#F7D3EA', '#C9B8FF'];
  const yard = useMemo(() => new THREE.MeshStandardMaterial({ map: pavingStones('#bdb4cc', [9, 9], 9), roughness: 0.95 }), []);
  const path = useMemo(() => new THREE.MeshStandardMaterial({ map: pavingStones('#d8d0e4', [2, 10], 14), roughness: 0.9 }), []);
  const turf = useMemo(() => new THREE.MeshStandardMaterial({ map: grass('#34495a', [16, 16], 3), roughness: 1 }), []);
  const wallSegs = useMemo(() => Array.from({ length: 44 }, (_, i) => (i / 44) * Math.PI * 2).filter((a) => !(Math.sin(a) > 0.9)), []);
  return (
    <>
      <SkyDome top="#0f1036" mid="#4c3f8f" bottom="#f0b59f" />
      <TwinkleStars count={high ? 1600 : 700} />
      <CrescentMoon position={[-46, 40, -110]} size={20} />
      <Mountains color="#2b2550" r0={95} />
      <ambientLight intensity={0.45} color="#d8ccff" />
      <hemisphereLight args={['#ffd9c9', '#3d4f7a', 0.7]} />
      <directionalLight position={[-14, 22, 16]} intensity={1.0} color="#ffe2cc" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} name="ground" material={turf}><circleGeometry args={[90, 48]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} material={yard}><circleGeometry args={[24.4, 64]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 7]} material={path}><planeGeometry args={[3.6, 30]} /></mesh>
      {/* 담장 */}
      {wallSegs.map((a, i) => (
        <group key={i} position={[Math.cos(a) * 25, 0, Math.sin(a) * 25]} rotation={[0, -a + Math.PI / 2, 0]}>
          <Box p={[0, 0.8, 0]} s={[3.6, 1.6, 0.5]} c="#d9cdbf" />
          <Box p={[0, 1.72, 0]} s={[3.8, 0.22, 0.9]} c="#3a4060" />
        </group>
      ))}
      {/* 일주문(가까이 서면 카메라를 가리지 않게 숨김) */}
      <Cutaway zone="gate"><group position={[0, 0, 25]}>
        {[-2.6, 2.6].map((x) => <mesh key={x} position={[x, 2.6, 0]}><cylinderGeometry args={[0.32, 0.36, 5.2, 14]} /><meshStandardMaterial color={RED} /></mesh>)}
        <Box p={[0, 5.2, 0]} s={[6.8, 0.6, 0.8]} mat={new THREE.MeshStandardMaterial({ map: dancheongBand() })} />
        <group position={[0, 5.5, 0]}><KoreanRoof width={2.6} depth={8.6} height={1.9} color="#323a55" /></group>
      </group></Cutaway>
      <DaeungJeon high={high} />
      <StonePagoda position={[0, 0, -1.5]} />
      {[[-3.6, -6.4], [3.6, -6.4]].map(([x, z], i) => <StoneLantern key={i} position={[x, 0, z]} />)}
      <BellPavilion position={[14, 0, -8]} />
      {/* 연등 줄(밝힐 수 있음) */}
      {[6, 10].map((z) => <mesh key={z} position={[0, 4.95, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.015, 0.015, 26, 4]} /><meshStandardMaterial color="#4a3c48" /></mesh>)}
      {lotusPos.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.008, 0.008, 0.6, 3]} /><meshStandardMaterial color="#4a3c48" /></mesh>
          <Lantern position={[0, 0, 0]} lit={lights.has(`lotus-${i + 1}`)} color={lotusColors[i % lotusColors.length]} size={0.36} />
        </group>
      ))}
      {[[-16, -4, '#e8846b'], [-14, 12, '#f2b26b'], [16.5, 4, '#d9616f'], [12, 15, '#f0c674'], [-19, 3, '#e07a5f'], [19, -14, '#f2a65a']].map(([x, z, c], i) => <Maple key={i} position={[x as number, 0, z as number]} color={c as string} scale={1.1} />)}
      {/* 연못 */}
      <group position={[-11, 0, 9]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}><circleGeometry args={[3.2, 48]} /><meshPhysicalMaterial color="#4b6fbf" roughness={0.05} clearcoat={1} emissive="#24387a" emissiveIntensity={0.35} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}><ringGeometry args={[3.2, 3.6, 48]} /><meshStandardMaterial color="#9f96b4" /></mesh>
        {[[0.9, 0.6], [-1.1, -0.6], [0.3, -1.5], [-0.4, 1.3]].map(([x, z], i) => <Lotus key={i} position={[x, 0.06, z]} scale={0.5} color={['#F7D3EA', '#FFD6A5', '#FF9CB4', '#C9B8FF'][i]} />)}
      </group>
      <WishTags wishes={wishes} anchor={[0, 4]} radius={5.4} height={6.4} />
      <Sparkles count={high ? 80 : 28} scale={[40, 9, 40]} position={[0, 4, 0]} size={3} speed={0.2} color="#FFE3B8" />
      <fog attach="fog" args={['#2e2a5c', 45, 150]} />
    </>
  );
}

// ══════════════════════════════════════════════════════
// 교회 — 앞마당·첨탑 → 문을 지나 예배당 내부(목재 트러스·스테인드글라스·십자가)
// 실내 x -9.6..9.6, z -13.5..12.2 / 앞벽 z=12.5, 문 |x|<1.8
// ══════════════════════════════════════════════════════
function ChapelWindow({ position, rotationY, seed, w = 1.9, h = 4.6 }: { position: V3; rotationY: number; seed: number; w?: number; h?: number }) {
  const tex = gothicGlass(seed);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} transparent alphaTest={0.05} toneMapped={false} side={THREE.DoubleSide} /></mesh>
    </group>
  );
}

export function ChurchScene({ lights, wishes, high }: SceneProps) {
  const outer = useMemo(() => new THREE.MeshStandardMaterial({ map: plaster('#f3ece2', [5, 2], 31), roughness: 0.9 }), []);
  const inner = useMemo(() => new THREE.MeshStandardMaterial({ map: plaster('#f4ecf7', [5, 2], 32), roughness: 0.9 }), []);
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ map: woodFloor('#8d5e40', [5, 7], 33), roughness: 0.5 }), []);
  const plaza = useMemo(() => new THREE.MeshStandardMaterial({ map: stoneTiles('#b8b0c8', '#a39ab8', [4, 5], false, 34), roughness: 0.85 }), []);
  const turf = useMemo(() => new THREE.MeshStandardMaterial({ map: grass('#2f4a52', [14, 14], 35), roughness: 1 }), []);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a3a5c', roughness: 0.7, side: THREE.DoubleSide }), []);
  const truss = '#5a3c2c';
  return (
    <>
      <SkyDome top="#0e0d2e" mid="#3f3a8c" bottom="#e9a9c7" />
      <TwinkleStars count={high ? 1400 : 600} />
      <CrescentMoon position={[40, 44, -100]} size={16} />
      <ambientLight intensity={0.5} color="#e6dcff" />
      <hemisphereLight args={['#fff1e0', '#3b3a6a', 0.55]} />
      <directionalLight position={[16, 20, 30]} intensity={0.7} color="#c9d4ff" />
      {/* 바깥 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 10]} name="ground" material={turf}><planeGeometry args={[120, 120]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 19.5]} material={plaza}><planeGeometry args={[14, 14]} /></mesh>
      {[0, 1, 2].map((i) => <Box key={i} p={[0, 0.04 + i * 0.04, 13.1 + i * 0.45]} s={[7 - i * 0.6, 0.08, 0.5]} c="#cfc7dc" />)}
      {[[-4, 16], [4, 16], [-4, 22], [4, 22]].map(([x, z], i) => <LampPost key={i} position={[x, 0, z]} />)}
      {[[-9, 19, PALETTE.pink], [9.5, 21, '#F7D3EA'], [-11, 25, PALETTE.lilac], [12, 15, PALETTE.mint]].map(([x, z, c], i) => <BlossomTree key={i} position={[x as number, 0, z as number]} scale={0.95} color={c as string} glow={0.3} />)}
      {/* 건물 외벽·지붕 */}
      {[-10.2, 10.2].map((x) => <Box key={x} p={[x, 4.5, -1]} s={[0.4, 9, 27.4]} mat={outer} />)}
      <Box p={[0, 4.5, -14.6]} s={[20.8, 9, 0.4]} mat={outer} />
      <Gable position={[0, 9, -14.6]} w={20.8} h={5.6} mat={outer} />
      {[-1, 1].map((s) => <mesh key={s} position={[s * 5.35, 11.85, -1]} rotation={[0, 0, s * -0.49]} material={roofMat}><boxGeometry args={[12.4, 0.35, 28.4]} /></mesh>)}
      {[-10.42, 10.42].map((x) => [-9, -3, 3, 9].map((z, i) => <ChapelWindow key={`o${x}${z}`} position={[x, 5, z]} rotationY={Math.PI / 2} seed={i * 7 + (x > 0 ? 3 : 1)} />))}
      {/* 실내 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -1]} material={floor}><planeGeometry args={[20, 27]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}><planeGeometry args={[2.4, 24]} /><meshStandardMaterial color="#8e3448" roughness={0.95} /></mesh>
      {[-9.98, 9.98].map((x) => <mesh key={x} position={[x, 4.5, -1]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={inner}><planeGeometry args={[27, 9]} /></mesh>)}
      {[-9.9, 9.9].map((x) => <Box key={x} p={[x, 0.6, -1]} s={[0.12, 1.2, 27]} c="#6d4632" />)}
      {[-9.75, 9.75].map((x) => [-9, -3, 3, 9].map((z, i) => <ChapelWindow key={`${x}${z}`} position={[x, 5, z]} rotationY={Math.PI / 2} seed={i * 7 + (x > 0 ? 3 : 1)} />))}
      {[-9, -3, 3, 9].map((z) => <LightShaft key={z} position={[-5.4, 3.6, z]} rotation={[0, 0, -0.95]} length={11} opacity={0.022} />)}
      {/* 목재 트러스 */}
      {Array.from({ length: 7 }, (_, i) => {
        const z = -13 + i * 4.2;
        return (
          <group key={i} position={[0, 0, z]}>
            <Box p={[0, 9.1, 0]} s={[19.8, 0.4, 0.4]} c={truss} />
            {[-1, 1].map((s) => <Box key={s} p={[s * 5, 11.55, 0]} s={[11, 0.35, 0.35]} c={truss} rot={[0, 0, s * -0.49]} />)}
            <Box p={[0, 11, 0]} s={[0.3, 3.8, 0.3]} c={truss} />
          </group>
        );
      })}
      {/* 강단 */}
      <Box p={[0, 0.22, -12.4]} s={[13, 0.44, 4]} c="#7a5240" />
      <Box p={[0, 0.47, -10.45]} s={[13, 0.06, 0.1]} c={GOLD} />
      <group position={[0, 0.44, -12.2]}>
        <Box p={[0, 0.5, 0]} s={[3, 1, 1.2]} c="#6d4632" />
        <Box p={[0, 1.03, 0]} s={[3.1, 0.06, 1.3]} c="#f6f0e8" />
        <Box p={[0, 0.62, 0.62]} s={[1.2, 0.8, 0.02]} c="#b9a3ee" />
        {[-1.1, 1.1].map((x) => <Candle key={x} position={[x, 1.06, 0]} lit />)}
        <Box p={[0, 1.12, 0.1]} s={[0.7, 0.08, 0.5]} c="#efe6d4" rot={[0.25, 0, 0]} />
      </group>
      <group position={[-4, 0.44, -11.3]}>
        <Box p={[0, 0.7, 0]} s={[1.2, 1.4, 1]} c="#5b3426" />
        <Box p={[0, 1.45, 0.05]} s={[1.3, 0.08, 0.9]} c="#6d4632" rot={[0.3, 0, 0]} />
      </group>
      {/* 큰 십자가와 빛 */}
      <group position={[0, 6.4, -14.3]}>
        <mesh position={[0, 0, -0.05]}><circleGeometry args={[3.2, 48]} /><meshBasicMaterial color="#ffe2b0" transparent opacity={0.08} /></mesh>
        <Box p={[0, 0, 0]} s={[0.45, 5.2, 0.3]} c="#b68654" />
        <Box p={[0, 1, 0]} s={[3, 0.45, 0.3]} c="#b68654" />
        <GlowOrb size={7} color="#ffd9a0" opacity={0.22} />
        <pointLight position={[0, 0, 1.5]} intensity={9} distance={10} color="#ffd9a0" />
      </group>
      {/* 오르간 파이프 */}
      <group position={[7.4, 0.44, -13.8]}>
        <Box p={[0, 0.9, 0]} s={[3.6, 1.8, 0.9]} c="#5b3426" />
        {Array.from({ length: 11 }, (_, i) => { const h = 2.2 + Math.sin(i / 10 * Math.PI) * 2.2; return <mesh key={i} position={[-1.5 + i * 0.3, 1.8 + h / 2, 0]}><cylinderGeometry args={[0.11, 0.11, h, 10]} /><meshStandardMaterial color="#e2c58c" metalness={0.85} roughness={0.25} /></mesh>; })}
      </group>
      {/* 장의자 */}
      {[-5, 5].map((x) => Array.from({ length: 6 }, (_, i) => (
        <group key={`${x}-${i}`} position={[x, 0, -6 + i * 2.2]}>
          <Box p={[0, 0.45, 0]} s={[6, 0.12, 0.62]} c="#7a4e36" />
          <Box p={[0, 0.88, 0.3]} s={[6, 0.8, 0.1]} c="#6d4430" />
          {[-3, 3].map((e) => <Box key={e} p={[e, 0.6, 0.05]} s={[0.12, 1.2, 0.8]} c="#5b3426" />)}
        </group>
      )))}
      <Chandelier position={[0, 7.4, -5]} />
      <Chandelier position={[0, 7.4, 5]} />
      {/* 촛불 탁자(밝힐 수 있음) */}
      <group position={[-7.4, 0, -10]}>
        <Box p={[0, 0.5, 0]} s={[2.4, 1, 0.9]} c="#6d4632" />
        {Array.from({ length: 5 }, (_, i) => <Candle key={i} position={[-0.9 + i * 0.45, 1, 0]} lit={lights.has(`candle-${i + 1}`)} />)}
      </group>
      {/* 감사 카드 보드 */}
      <group position={[9.6, 0, -10]} rotation={[0, -Math.PI / 2, 0]}>
        <Box p={[0, 2, 0]} s={[3, 2.4, 0.12]} c="#c9ad90" />
        {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[-1.1 + (i % 4) * 0.72, 1.5 + Math.floor(i / 4) * 0.9, 0.08]} rotation={[0, 0, (i % 3 - 1) * 0.08]}><planeGeometry args={[0.55, 0.65]} /><meshStandardMaterial color={['#F7D3EA', '#C9F3EA', '#FFF1C9', '#CFDCFF'][i % 4]} /></mesh>)}
      </group>
      {/* 앞면(안에서는 숨김) */}
      <Cutaway zone="nave">
        {[-6.05, 6.05].map((x) => <Box key={x} p={[x, 4.5, 12.5]} s={[8.3, 9, 0.4]} mat={outer} />)}
        <Box p={[0, 6.9, 12.5]} s={[3.8, 4.2, 0.4]} mat={outer} />
        <Gable position={[0, 9, 12.5]} w={20.8} h={5.6} mat={outer} />
        <PointedArch position={[0, 0, 12.75]} w={3.6} h={4.8} depth={0.3} color="#d9cfe0" />
        {[-1, 1].map((s) => <mesh key={s} position={[s * 2.3, 2.1, 12.2]} rotation={[0, s * 1.2, 0]}><boxGeometry args={[1.7, 4.2, 0.12]} /><meshStandardMaterial color="#6d4632" roughness={0.6} /></mesh>)}
        <mesh position={[0, 8.6, 12.74]}><circleGeometry args={[1.35, 48]} /><meshBasicMaterial map={roseWindow(4)} toneMapped={false} /></mesh>
        <mesh position={[0, 8.6, 12.76]}><torusGeometry args={[1.4, 0.12, 8, 48]} /><meshStandardMaterial color="#d9cfe0" /></mesh>
        {/* 종탑과 첨탑 */}
        <group position={[0, 0, 11]}>
          <Box p={[0, 13.4, 0]} s={[3.4, 5.2, 3.4]} mat={outer} />
          {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => <mesh key={a} position={[Math.sin(a) * 1.72, 14, Math.cos(a) * 1.72]} rotation={[0, a, 0]}><planeGeometry args={[1.2, 2.2]} /><meshStandardMaterial color="#2b2340" emissive="#ffcf91" emissiveIntensity={0.25} /></mesh>)}
          <mesh position={[0, 20.6, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.5, 9.2, 4]} /><meshStandardMaterial color="#4a3a5c" roughness={0.6} /></mesh>
          <group position={[0, 26.3, 0]}>
            <Box p={[0, 0, 0]} s={[0.22, 2.2, 0.22]} c={GOLD} />
            <Box p={[0, 0.4, 0]} s={[1.1, 0.22, 0.22]} c={GOLD} />
            <GlowOrb size={4} color="#ffe2b0" opacity={0.6} />
          </group>
        </group>
        <mesh position={[0, 2.4, 12.9]}><planeGeometry args={[3.2, 4.4]} /><meshBasicMaterial color="#ffd9a0" transparent opacity={0.12} toneMapped={false} depthWrite={false} /></mesh>
      </Cutaway>
      <pointLight position={[0, 3, 14]} intensity={6} distance={8} color="#ffd9a0" />
      <WishTags wishes={wishes} anchor={[6.5, -10]} radius={1.6} height={3.4} />
      <Sparkles count={high ? 70 : 24} scale={[18, 8, 26]} position={[0, 4, -1]} size={2.4} speed={0.15} color="#fff1d6" />
      <fog attach="fog" args={['#241f4a', 40, 140]} />
    </>
  );
}

// ══════════════════════════════════════════════════════
// 성당 — 쌍탑·장미창 정면 → 정문을 지나 별빛 궁륭의 신랑(nave)
// 실내 x -12.6..12.6, z -19.2..16.2 / 앞벽 z=16.5, 정문 |x|<2.6
// ══════════════════════════════════════════════════════
function ClusterColumn({ position, h = 12 }: { position: V3; h?: number }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]}><boxGeometry args={[1.8, 0.6, 1.8]} /><meshStandardMaterial color="#cfc6e0" /></mesh>
      <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[0.5, 0.6, h, 16]} /><meshStandardMaterial color="#ebe5f5" roughness={0.6} /></mesh>
      {[0, 1, 2, 3].map((k) => <mesh key={k} position={[Math.cos(k * Math.PI / 2) * 0.55, h / 2, Math.sin(k * Math.PI / 2) * 0.55]}><cylinderGeometry args={[0.16, 0.16, h, 8]} /><meshStandardMaterial color="#e2dbef" /></mesh>)}
      <mesh position={[0, h + 0.2, 0]}><cylinderGeometry args={[0.95, 0.6, 0.6, 16]} /><meshStandardMaterial color="#d8cfe8" /></mesh>
    </group>
  );
}

export function CathedralScene({ lights, wishes, high }: SceneProps) {
  const stoneOut = useMemo(() => new THREE.MeshStandardMaterial({ map: ashlar('#cfc7e2', [6, 5], 41), roughness: 0.85 }), []);
  const stoneTall = useMemo(() => new THREE.MeshStandardMaterial({ map: ashlar('#cfc7e2', [2, 8], 42), roughness: 0.85 }), []);
  const stoneIn = useMemo(() => new THREE.MeshStandardMaterial({ map: ashlar('#e2dcef', [8, 4], 43), roughness: 0.8 }), []);
  const marble = useMemo(() => new THREE.MeshStandardMaterial({ map: stoneTiles('#e6e0f0', '#9a8cc4', [6, 9], true, 44), roughness: 0.25, metalness: 0.05 }), []);
  const plaza = useMemo(() => new THREE.MeshStandardMaterial({ map: stoneTiles('#bdb5cd', '#a79ebd', [6, 4], false, 45), roughness: 0.85 }), []);
  const turf = useMemo(() => new THREE.MeshStandardMaterial({ map: grass('#2c4450', [16, 16], 46), roughness: 1 }), []);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3e3560', roughness: 0.6 }), []);
  return (
    <>
      <SkyDome top="#0b0a28" mid="#2f2c78" bottom="#d79ac0" />
      <TwinkleStars count={high ? 1800 : 700} />
      <CrescentMoon position={[-50, 52, -120]} size={18} />
      <ambientLight intensity={0.45} color="#d8ccff" />
      <hemisphereLight args={['#e8e0ff', '#2e2a5a', 0.6]} />
      <directionalLight position={[-20, 30, 40]} intensity={0.75} color="#c9d4ff" />
      {/* 바깥 광장 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 10]} name="ground" material={turf}><planeGeometry args={[160, 160]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 25]} material={plaza}><planeGeometry args={[34, 17]} /></mesh>
      {[0, 1, 2, 3].map((i) => <Box key={i} p={[0, 0.04 + i * 0.03, 17.1 + i * 0.55]} s={[12 - i * 0.8, 0.07, 0.6]} c="#d4cce2" />)}
      {[[-6, 21], [6, 21], [-6, 28], [6, 28], [-13, 24], [13, 24]].map(([x, z], i) => <LampPost key={i} position={[x, 0, z]} color="#e6d9ff" />)}
      {[[-16, 28, PALETTE.lilac], [16, 29, PALETTE.pink], [-19, 20, '#F7D3EA'], [19, 19, PALETTE.blue]].map(([x, z, c], i) => <BlossomTree key={i} position={[x as number, 0, z as number]} scale={1.1} color={c as string} glow={0.3} />)}
      {/* 몸체 외벽·지붕·버팀벽 */}
      {[-13.3, 13.3].map((x) => <Box key={x} p={[x, 9, -1.7]} s={[0.6, 18, 36.4]} mat={stoneOut} />)}
      <Box p={[0, 9, -19.9]} s={[27.2, 18, 0.6]} mat={stoneOut} />
      {[-1, 1].map((s) => <mesh key={s} position={[s * 7.1, 21.6, -1.7]} rotation={[0, 0, s * -0.68]} material={roofMat}><boxGeometry args={[17.8, 0.5, 37]} /></mesh>)}
      {[-14.4, 14.4].map((x) => [-15, -9, -3, 3, 9].map((z) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <Box p={[0, 6, 0]} s={[1.6, 12, 1.6]} mat={stoneTall} />
          <mesh position={[0, 13, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1, 2.4, 4]} /><meshStandardMaterial color="#bdb4d4" /></mesh>
        </group>
      )))}
      {[-13.65, 13.65].map((x) => [-10, -2, 6].map((z, i) => <ChapelWindow key={`o${x}${z}`} position={[x, 8, z]} rotationY={Math.PI / 2} seed={i * 11 + (x > 0 ? 5 : 2)} w={2.2} h={7} />))}
      {/* 실내 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -1.5]} material={marble}><planeGeometry args={[26, 35.5]} /></mesh>
      {[-12.95, 12.95].map((x) => <mesh key={x} position={[x, 9, -1.5]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={stoneIn}><planeGeometry args={[35.5, 18]} /></mesh>)}
      <mesh position={[0, 9, -19.55]} material={stoneIn}><planeGeometry args={[26, 18]} /></mesh>
      {[-7, 7].map((x) => [-12, -7, -2, 3, 8, 13].map((z) => <ClusterColumn key={`${x}${z}`} position={[x, 0, z]} />))}
      {[-7, 7].map((x) => [-9.5, -4.5, 0.5, 5.5, 10.5].map((z) => <mesh key={`a${x}${z}`} position={[x, 12.4, z]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[2.5, 0.22, 8, 28, Math.PI]} /><meshStandardMaterial color="#ebe5f5" /></mesh>))}
      {/* 별빛 궁륭과 금빛 늑재 */}
      <mesh position={[0, 12.6, -1.5]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[7, 7, 35.5, 32, 1, true, 0, Math.PI]} /><meshStandardMaterial color="#1f1b4a" side={THREE.BackSide} emissive="#2c2470" emissiveIntensity={0.55} /></mesh>
      <group position={[0, 12.6, -1.5]}><TwinkleStars count={high ? 420 : 160} radius={6.6} minY={0.15} /></group>
      {[-17, -12, -7, -2, 3, 8, 13].map((z) => <mesh key={`r${z}`} position={[0, 12.6, z]}><torusGeometry args={[7, 0.16, 8, 40, Math.PI]} /><meshStandardMaterial color="#e8c27a" metalness={0.7} roughness={0.3} emissive="#a77a2c" emissiveIntensity={0.25} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`d${s}`} position={[0, 12.6, -1.5]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.001, 0.001, 2, 2]} /><meshBasicMaterial /></mesh>)}
      {/* 측창·빛줄기 */}
      {[-12.6, 12.6].map((x) => [-10, -2, 6].map((z, i) => <ChapelWindow key={`${x}${z}`} position={[x, 8, z]} rotationY={Math.PI / 2} seed={i * 11 + (x > 0 ? 5 : 2)} w={2.2} h={7} />))}
      {[-10, -2, 6].map((z) => <LightShaft key={z} position={[-7.6, 5.4, z]} rotation={[0, 0, -0.85]} length={14} r1={3} opacity={0.022} color="#e6dcff" />)}
      {/* 제대 쪽 장미창 */}
      <group position={[0, 12, -19.2]}>
        <mesh><circleGeometry args={[4.2, 64]} /><meshBasicMaterial map={roseWindow(2)} toneMapped={false} /></mesh>
        <mesh position={[0, 0, 0.05]}><torusGeometry args={[4.3, 0.22, 8, 64]} /><meshStandardMaterial color="#d8cfe8" /></mesh>
        <GlowOrb size={13} color="#B9A3EE" opacity={0.35} />
      </group>
      <LightShaft position={[0, 7, -14]} rotation={[0.9, 0, 0]} length={14} r0={1.6} r1={4} opacity={0.02} color="#d9c9ff" />
      {/* 제대와 천개(발다키노) */}
      <Box p={[0, 0.25, -16.2]} s={[12, 0.5, 5.6]} c="#d8cfe8" />
      <Box p={[0, 0.52, -13.42]} s={[12, 0.06, 0.12]} c={GOLD} />
      <group position={[0, 0.5, -16.4]}>
        <Box p={[0, 0.7, 0]} s={[4.2, 1.4, 1.5]} c="#f4ecff" />
        <Box p={[0, 1.43, 0]} s={[4.4, 0.08, 1.7]} c={GOLD} />
        <Box p={[0, 0.7, 0.76]} s={[3.6, 1.1, 0.02]} c="#e8c27a" />
        {[-1.6, -0.8, 0.8, 1.6].map((x) => <Candle key={x} position={[x, 1.47, 0]} lit />)}
        {[[-2.6, -1.4], [2.6, -1.4], [-2.6, 1.4], [2.6, 1.4]].map(([x, z], i) => <mesh key={i} position={[x, 3.2, z]}><cylinderGeometry args={[0.12, 0.14, 6.4, 10]} /><meshStandardMaterial color="#e8c27a" metalness={0.8} roughness={0.25} /></mesh>)}
        <Box p={[0, 6.5, 0]} s={[6, 0.4, 3.6]} c="#e8c27a" />
        <mesh position={[0, 7.4, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.6, 1.8, 4]} /><meshStandardMaterial color="#d6b06a" metalness={0.7} roughness={0.3} /></mesh>
        <group position={[0, 8.7, 0]}>
          <Box p={[0, 0, 0]} s={[0.16, 1.2, 0.16]} c={GOLD} />
          <Box p={[0, 0.25, 0]} s={[0.6, 0.14, 0.16]} c={GOLD} />
        </group>
        <pointLight position={[0, 4, 1]} intensity={22} distance={14} color="#ffe2b0" />
      </group>
      {/* 장의자 */}
      {[-3.6, 3.6].map((x) => Array.from({ length: 6 }, (_, i) => (
        <group key={`${x}-${i}`} position={[x, 0, -3.6 + i * 2.3]}>
          <Box p={[0, 0.45, 0]} s={[4, 0.12, 0.62]} c="#6d4a3c" />
          <Box p={[0, 0.88, 0.3]} s={[4, 0.8, 0.1]} c="#5e3f33" />
          <Box p={[0, 0.18, -0.42]} s={[4, 0.12, 0.25]} c="#7a4a8c" />
          {[-2, 2].map((e) => <Box key={e} p={[e, 0.65, 0.05]} s={[0.12, 1.3, 0.8]} c="#4f3328" />)}
        </group>
      )))}
      {[-8, 0, 8].map((z) => <Chandelier key={z} position={[0, 9.6, z]} radius={1.6} color="#ffe6c0" intensity={16} />)}
      {/* 봉헌초 받침(밝힐 수 있음) */}
      <group position={[-11, 0, -9]} rotation={[0, Math.PI / 2, 0]}>
        {[0, 1].map((row) => <Box key={row} p={[0, 0.7 + row * 0.5, -row * 0.35]} s={[3.6, 0.12, 0.5]} c="#4f3328" />)}
        <Box p={[0, 0.35, -0.15]} s={[3.6, 0.7, 0.8]} c="#3f2a22" />
        {Array.from({ length: 14 }, (_, i) => <Candle key={i} position={[-1.55 + (i % 7) * 0.52, i < 7 ? 0.76 : 1.26, i < 7 ? 0 : -0.35]} lit={lights.has(`candle-${i + 1}`)} />)}
      </group>
      {/* 성모 공경 공간 — 상(像)을 재현하지 않고 꽃과 푸른빛으로 */}
      <group position={[12.2, 0, -10]}>
        <PointedArch position={[0, 0, 0]} w={3.2} h={5.6} depth={0.4} color="#d8cfe8" />
        <mesh position={[-0.25, 3, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[3, 5.4]} /><meshStandardMaterial color="#c9d6ff" emissive="#5f78d6" emissiveIntensity={0.6} /></mesh>
        <GlowOrb position={[-0.8, 3.6, 0]} size={5.5} color="#8CA8EE" opacity={0.6} />
        {Array.from({ length: 14 }, (_, i) => <mesh key={i} position={[-0.8 - (i % 2) * 0.3, 0.3 + (i % 3) * 0.14, -1.6 + i * 0.25]}><sphereGeometry args={[0.17, 10, 8]} /><meshStandardMaterial color={['#ffffff', '#CFDCFF', '#F7D3EA'][i % 3]} emissive="#ffffff" emissiveIntensity={0.18} /></mesh>)}
        <pointLight position={[-1.2, 3, 0]} intensity={6} distance={7} color="#9fb4ff" />
      </group>
      {/* 기도 지향 책 */}
      <group position={[11.4, 0, -4]}>
        <Box p={[0, 0.55, 0]} s={[0.9, 1.1, 1.4]} c="#4f3328" />
        <Box p={[0, 1.15, 0]} s={[0.6, 0.06, 1]} c="#fff6e8" rot={[0, 0, 0.2]} />
      </group>
      {/* 정면(안에서는 숨김): 쌍탑·장미창·첨두 정문 */}
      <Cutaway zone="nave">
        {[-8.2, 8.2].map((x) => <Box key={x} p={[x, 10, 16.5]} s={[11, 20, 0.6]} mat={stoneOut} />)}
        <Box p={[0, 15, 16.5]} s={[5.4, 10, 0.6]} mat={stoneOut} />
        <Gable position={[0, 20, 16.5]} w={16} h={6.5} mat={stoneOut} />
        {[3.4, 2.9, 2.4].map((ww, i) => <PointedArch key={i} position={[0, 0, 16.85 + (2 - i) * 0.18]} w={ww + 2} h={7.2 + i * 0.5} depth={0.25} thick={0.28} color={i % 2 ? '#e2dbef' : '#cfc6e0'} />)}
        {[-1, 1].map((s) => <mesh key={s} position={[s * 2.9, 2.6, 16.1]} rotation={[0, s * 1.25, 0]}><boxGeometry args={[2.1, 5.2, 0.14]} /><meshStandardMaterial color="#4f3328" roughness={0.6} /></mesh>)}
        <mesh position={[0, 3.2, 17.0]}><planeGeometry args={[4.8, 6.2]} /><meshBasicMaterial color="#ffe2b0" transparent opacity={0.1} toneMapped={false} depthWrite={false} /></mesh>
        {[-5.6, 5.6].map((x) => (
          <group key={x} position={[x, 0, 16.85]}>
            <PointedArch position={[0, 0, 0]} w={2.2} h={5} depth={0.3} color="#d8cfe8" />
            <mesh position={[0, 2.1, -0.05]}><planeGeometry args={[2.2, 4.2]} /><meshStandardMaterial color="#4f3328" /></mesh>
          </group>
        ))}
        <group position={[0, 13.4, 16.86]}>
          <mesh><circleGeometry args={[3.3, 64]} /><meshBasicMaterial map={roseWindow(5)} toneMapped={false} /></mesh>
          <mesh position={[0, 0, 0.06]}><torusGeometry args={[3.4, 0.28, 10, 64]} /><meshStandardMaterial color="#e2dbef" /></mesh>
          <GlowOrb size={10} color="#c9b8ff" opacity={0.3} />
        </group>
        {/* 쌍탑 */}
        {[-10.6, 10.6].map((x) => (
          <group key={x} position={[x, 0, 18.2]}>
            <Box p={[0, 15, 0]} s={[5.2, 30, 3.6]} mat={stoneTall} />
            {[8, 15, 22].map((y) => <mesh key={y} position={[0, y, 1.82]}><planeGeometry args={[1.4, 3.6]} /><meshBasicMaterial map={gothicGlass(Math.round(y + x))} transparent alphaTest={0.05} toneMapped={false} /></mesh>)}
            <Box p={[0, 30.4, 0]} s={[5.8, 0.8, 4.2]} c="#cfc6e0" />
            {[[-2.4, -1.6], [2.4, -1.6], [-2.4, 1.6], [2.4, 1.6]].map(([dx, dz], i) => <mesh key={i} position={[dx, 32, dz]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.45, 2.8, 4]} /><meshStandardMaterial color="#bdb4d4" /></mesh>)}
            <mesh position={[0, 37, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.9, 12, 4]} /><meshStandardMaterial color="#3e3560" roughness={0.5} /></mesh>
            <group position={[0, 43.6, 0]}>
              <Box p={[0, 0, 0]} s={[0.2, 1.6, 0.2]} c={GOLD} />
              <Box p={[0, 0.3, 0]} s={[0.8, 0.2, 0.2]} c={GOLD} />
              <GlowOrb size={3.4} color="#ffe2b0" opacity={0.6} />
            </group>
          </group>
        ))}
        <group position={[0, 27.2, 16.6]}>
          <Box p={[0, 0, 0]} s={[0.24, 2, 0.24]} c={GOLD} />
          <Box p={[0, 0.35, 0]} s={[1, 0.24, 0.24]} c={GOLD} />
        </group>
      </Cutaway>
      <pointLight position={[0, 4, 19]} intensity={8} distance={10} color="#ffe2b0" />
      <WishTags wishes={wishes} anchor={[9, -4]} radius={1.6} height={3.6} />
      <Sparkles count={high ? 100 : 34} scale={[24, 14, 34]} position={[0, 6, -1]} size={2.6} speed={0.12} color="#E6DBFF" />
      <fog attach="fog" args={['#1d1a46', 50, 170]} />
    </>
  );
}
