// 공간 속 조형물: 단순화한 금빛 좌불상, 찬양 무대 악기·조명, 안내 표지판.
// 모두 기본 도형으로 직접 만든 형태이며 특정 사찰의 불상이나 실제 제품을 본뜨지 않았다.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

type V3 = [number, number, number];

/** 결가부좌로 앉아 선정인(손을 무릎 위에 포갬)을 한 단순화된 금빛 좌상. 높이 약 1.9(로컬 단위) */
export function BuddhaStatue({ position = [0, 0, 0] as V3, scale = 1 }: { position?: V3; scale?: number }) {
  const gold = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#d7a54a', metalness: 1, roughness: 0.3, clearcoat: 0.4, emissive: '#5a3a10', emissiveIntensity: 0.25 }), []);
  const robe = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#c99238', metalness: 1, roughness: 0.38, emissive: '#4a300c', emissiveIntensity: 0.2 }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2a14', metalness: 0.6, roughness: 0.5 }), []);
  const sph = useMemo(() => new THREE.SphereGeometry(1, 40, 28), []);
  const curls = useMemo(() => {
    const out: V3[] = [];
    for (let i = 0; i < 70; i++) {
      const y = 1 - (i / 69) * 1.1, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
      if (y > -0.1) out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return out;
  }, []);
  const S = (p: V3, s: V3, m: THREE.Material, r: V3 = [0, 0, 0]) => <mesh position={p} scale={s} rotation={r} geometry={sph} material={m} castShadow />;
  return (
    <group position={position} scale={scale}>
      {/* 다리(결가부좌)와 옷자락 */}
      {S([0, 0.2, 0.08], [0.9, 0.24, 0.62], robe)}
      {S([-0.42, 0.24, 0.32], [0.36, 0.17, 0.3], robe, [0, 0.5, 0])}
      {S([0.42, 0.24, 0.32], [0.36, 0.17, 0.3], robe, [0, -0.5, 0])}
      {/* 몸통·어깨 */}
      {S([0, 0.78, 0], [0.5, 0.6, 0.36], robe)}
      {S([0, 1.12, -0.02], [0.6, 0.26, 0.38], robe)}
      {S([0.12, 0.85, 0.2], [0.34, 0.5, 0.12], gold, [0, 0, -0.35])}
      {/* 팔: 어깨에서 무릎 위로 */}
      {S([-0.55, 0.85, 0.06], [0.16, 0.38, 0.17], robe, [0.25, 0, 0.25])}
      {S([0.55, 0.85, 0.06], [0.16, 0.38, 0.17], robe, [0.25, 0, -0.25])}
      {S([-0.36, 0.5, 0.28], [0.15, 0.13, 0.26], robe, [0, 0.6, 0])}
      {S([0.36, 0.5, 0.28], [0.15, 0.13, 0.26], robe, [0, -0.6, 0])}
      {/* 선정인: 포갠 두 손 */}
      {S([0, 0.47, 0.36], [0.26, 0.07, 0.15], gold)}
      {S([0, 0.52, 0.36], [0.24, 0.06, 0.13], gold)}
      {/* 목·머리 */}
      <mesh position={[0, 1.33, 0]} material={gold}><cylinderGeometry args={[0.11, 0.13, 0.18, 24]} /></mesh>
      {[0, 1].map((i) => <mesh key={i} position={[0, 1.3 + i * 0.04, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={gold}><torusGeometry args={[0.125, 0.012, 8, 32]} /></mesh>)}
      {S([0, 1.6, 0], [0.25, 0.3, 0.26], gold)}
      {/* 육계(정수리 솟음)와 나발(곱슬) */}
      {S([0, 1.86, -0.02], [0.13, 0.12, 0.13], dark)}
      <group position={[0, 1.66, -0.01]} scale={[0.25, 0.25, 0.26]}>
        {curls.map((p, i) => <mesh key={i} position={p} scale={0.09} geometry={sph} material={dark} />)}
      </group>
      {/* 긴 귀 */}
      {[-1, 1].map((sx) => S([sx * 0.25, 1.56, 0], [0.04, 0.16, 0.07], gold, [0, 0, sx * 0.08]))}
      {/* 지그시 감은 눈, 코, 백호 */}
      {[-1, 1].map((sx) => <mesh key={sx} position={[sx * 0.085, 1.62, 0.235]} rotation={[0, sx * 0.15, Math.PI]} material={dark}><torusGeometry args={[0.04, 0.006, 6, 16, Math.PI]} /></mesh>)}
      {S([0, 1.56, 0.25], [0.025, 0.05, 0.03], gold)}
      {S([0, 1.7, 0.245], [0.012, 0.012, 0.01], dark)}
      <mesh position={[0, 1.48, 0.235]} rotation={[0, 0, Math.PI]} material={dark}><torusGeometry args={[0.035, 0.005, 6, 16, Math.PI]} /></mesh>
    </group>
  );
}

/** 무대 조명: 천장에서 천천히 움직이는 빛줄기 + 실제 스포트라이트 */
export function StageLights({ position, colors, active }: { position: V3; colors: string[]; active: React.MutableRefObject<number> }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, k = active.current;
    g.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 0.7 + i * 1.3) * 0.45 * k;
      c.rotation.x = 0.35 + Math.sin(t * 0.5 + i) * 0.15 * k;
      const beam = c.children[0] as THREE.Mesh; (beam.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.1 * k;
      const sl = c.children[1] as THREE.PointLight; sl.intensity = 2 + 14 * k;
    });
  });
  return (
    <group ref={g} position={position}>
      {colors.map((c, i) => (
        <group key={i} position={[(i - (colors.length - 1) / 2) * 2.6, 0, 0]}>
          <mesh position={[0, -4, 0]}><cylinderGeometry args={[0.12, 1.4, 8, 20, 1, true]} /><meshBasicMaterial color={c} transparent opacity={0.1} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} /></mesh>
          <pointLight color={c} intensity={10} distance={9} position={[0, -6.5, 0]} />
        </group>
      ))}
    </group>
  );
}

/** 악기: 기타·베이스(몸 앞에 메는 형태), 드럼 세트, 키보드, 마이크 스탠드 */
export function Guitar({ color = '#b8452f', bass = false }: { color?: string; bass?: boolean }) {
  const L = bass ? 0.62 : 0.5;
  return (
    <group>
      <mesh scale={[1, 1.25, 0.35]}><sphereGeometry args={[0.17, 24, 16]} /><meshPhysicalMaterial color={color} roughness={0.25} clearcoat={1} /></mesh>
      <mesh position={[0, 0.12, 0.05]}><cylinderGeometry args={[0.04, 0.04, 0.01, 16]} /><meshStandardMaterial color="#1a1410" /></mesh>
      <mesh position={[0, 0.2 + L / 2, 0]}><boxGeometry args={[0.05, L, 0.03]} /><meshStandardMaterial color="#5a3a22" /></mesh>
      <mesh position={[0, 0.24 + L, 0]}><boxGeometry args={[0.08, 0.14, 0.03]} /><meshStandardMaterial color="#2a1c12" /></mesh>
      <mesh position={[0, 0.3, 0.06]} rotation={[0, 0, 0]}><boxGeometry args={[0.012, 0.6, 0.004]} /><meshStandardMaterial color="#ddd" metalness={1} roughness={0.2} /></mesh>
    </group>
  );
}
export function DrumKit() {
  const shell = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#2a3a7a', roughness: 0.3, clearcoat: 1, metalness: 0.3 }), []);
  const head = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.6 }), []);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9b46a', metalness: 1, roughness: 0.25 }), []);
  return (
    <group>
      <mesh position={[0, 0.32, 0.55]} rotation={[Math.PI / 2, 0, 0]} material={shell}><cylinderGeometry args={[0.32, 0.32, 0.45, 28]} /></mesh>
      <mesh position={[0, 0.32, 0.78]} rotation={[Math.PI / 2, 0, 0]} material={head}><circleGeometry args={[0.3, 28]} /></mesh>
      {[[-0.38, 0.6, 0.35, 0.16], [0.32, 0.72, 0.4, 0.13], [0.05, 0.75, 0.45, 0.12], [0.6, 0.48, 0.15, 0.2]].map(([x, y, z, r], i) => (
        <group key={i} position={[x, y, z]} rotation={[0.25, 0, 0]}>
          <mesh material={shell}><cylinderGeometry args={[r, r, 0.2, 24]} /></mesh>
          <mesh position={[0, 0.101, 0]} rotation={[-Math.PI / 2, 0, 0]} material={head}><circleGeometry args={[r * 0.95, 24]} /></mesh>
        </group>
      ))}
      {[[-0.75, 1.1, 0.35], [0.8, 1.2, 0.3], [-0.55, 0.9, 0.7]].map(([x, y, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, y / 2, 0]} material={metal}><cylinderGeometry args={[0.012, 0.012, y, 6]} /></mesh>
          <mesh position={[0, y, 0]} rotation={[0.15, 0, 0.1]} material={metal}><cylinderGeometry args={[0.24, 0.24, 0.008, 28]} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.28, -0.25]}><cylinderGeometry args={[0.18, 0.18, 0.06, 20]} /><meshStandardMaterial color="#222" /></mesh>
    </group>
  );
}
export function Keyboard() {
  const keys = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d')!;
    g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i <= 36; i++) { g.fillStyle = '#999'; g.fillRect(i * (512 / 36), 0, 1, 64); }
    for (let i = 0; i < 36; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) { g.fillStyle = '#111'; g.fillRect((i + 0.65) * (512 / 36), 0, 512 / 36 * 0.6, 38); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return (
    <group>
      <mesh position={[0, 0.88, 0]}><boxGeometry args={[1.25, 0.08, 0.36]} /><meshStandardMaterial color="#1b1b20" roughness={0.4} /></mesh>
      <mesh position={[0, 0.925, 0.03]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.15, 0.2]} /><meshStandardMaterial map={keys} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.45, 0.42, 0]} rotation={[0, 0, s * 0.35]}><boxGeometry args={[0.04, 0.95, 0.04]} /><meshStandardMaterial color="#333" metalness={0.7} /></mesh>)}
    </group>
  );
}
export function MicStand() {
  return (
    <group>
      <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.16, 0.18, 0.03, 20]} /><meshStandardMaterial color="#222" metalness={0.6} /></mesh>
      <mesh position={[0, 0.75, 0]}><cylinderGeometry args={[0.012, 0.012, 1.5, 8]} /><meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} /></mesh>
      <mesh position={[0, 1.5, -0.06]} rotation={[0.9, 0, 0]}><capsuleGeometry args={[0.022, 0.12, 6, 12]} /><meshStandardMaterial color="#1a1a1a" metalness={0.5} /></mesh>
    </group>
  );
}

/** 안내 표지판(나무 기둥 + 글 판). 멀리서도 읽히게 크게, 밤에도 보이게 은은히 빛난다 */
export function Signboard({ position, ry = 0, title, sub, scale = 1 }: { position: V3; ry?: number; title: string; sub?: string; scale?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 320; const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, '#5a3b26'); gr.addColorStop(1, '#3f2818');
    g.fillStyle = gr; g.fillRect(0, 0, 768, 320);
    g.strokeStyle = '#d8b46a'; g.lineWidth = 10; g.strokeRect(14, 14, 740, 292);
    g.fillStyle = '#fff1cf'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 92px "Pretendard", "Noto Sans KR", sans-serif'; g.fillText(title, 384, sub ? 128 : 160);
    if (sub) { g.font = '500 44px "Pretendard", "Noto Sans KR", sans-serif'; g.fillStyle = '#f2d9a8'; g.fillText(sub, 384, 228); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }, [title, sub]);
  return (
    <group position={position} rotation={[0, ry, 0]} scale={scale}>
      {[-0.95, 0.95].map((x) => <mesh key={x} position={[x, 1.2, -0.02]}><boxGeometry args={[0.1, 2.4, 0.1]} /><meshStandardMaterial color="#4a3020" roughness={0.8} /></mesh>)}
      <mesh position={[0, 1.95, 0.04]}><planeGeometry args={[2.3, 0.96]} /><meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.35} roughness={0.7} /></mesh>
    </group>
  );
}
