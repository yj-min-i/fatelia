// 공간 공통 소품 — 등·초·공개 소원 표시·바닥·한옥 지붕
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useLabelEntry } from './labels';
import { GlowOrb, PALETTE } from '../common';
import type { PublicWish } from './useWorldSocket';

// ── 공통 소품 ──────────────────────────────────────────
/** 등 — 위아래 금속 마개와 술이 달린 둥근 종이 등(LatheGeometry 단면) */
const LANTERN_GEO = (() => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.18 + Math.sin(t * Math.PI) * 0.82, -0.85 + t * 1.7)); }
  return new THREE.LatheGeometry(pts, 20);
})();
export function Lantern({ position, lit, color = '#FFD6A5', size = 0.35, glow = 1.5 }: { position: [number, number, number]; lit: boolean; color?: string; size?: number; glow?: number }) {
  return (
    <group position={position}>
      <group scale={size}>
        <mesh geometry={LANTERN_GEO}><meshStandardMaterial color={color} emissive={color} emissiveIntensity={lit ? glow : 0.18} transparent opacity={0.94} side={THREE.DoubleSide} roughness={0.7} /></mesh>
        {[0.86, -0.86].map((y) => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[0.24, 0.24, 0.1, 14]} /><meshStandardMaterial color="#8a5a2b" metalness={0.5} roughness={0.4} /></mesh>)}
        {[-0.5, 0, 0.5].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.18 + Math.sin(((y + 0.85) / 1.7) * Math.PI) * 0.82, 0.018, 4, 28]} /><meshStandardMaterial color="#b0533f" /></mesh>)}
        <mesh position={[0, -1.25, 0]}><cylinderGeometry args={[0.03, 0.12, 0.7, 8]} /><meshStandardMaterial color="#c0392b" /></mesh>
      </group>
      {lit && <GlowOrb size={size * 5.5} color={color} opacity={0.5 * Math.min(1, glow / 1.5)} />}
    </group>
  );
}

export function Candle({ position, lit }: { position: [number, number, number]; lit: boolean }) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 13 + position[0] * 3) * 0.15; });
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.07, 0.07, 0.4, 10]} /><meshStandardMaterial color="#FFF6EE" roughness={0.6} /></mesh>
      {lit && <>
        <mesh ref={flame} position={[0, 0.48, 0]}><coneGeometry args={[0.05, 0.16, 8]} /><meshBasicMaterial color="#FFD08A" toneMapped={false} /></mesh>
        <GlowOrb position={[0, 0.48, 0]} size={1.1} color="#FFC37A" />
      </>}
    </group>
  );
}

function WishTag({ w, position, i }: { w: PublicWish; position: [number, number, number]; i: number }) {
  const ref = useRef<THREE.Group>(null);
  const label = useLabelEntry('wish:' + w.id, 32);
  useFrame(() => { if (ref.current && label) { ref.current.getWorldPosition(label.pos); label.pos.y += 0.5; } });
  return <group ref={ref} position={position}><GlowOrb size={1.4} color={i % 2 ? PALETTE.pink : PALETTE.mint} /></group>;
}

export function WishTags({ wishes, anchor, radius = 3.2, height = 4.5 }: { wishes: PublicWish[]; anchor: [number, number]; radius?: number; height?: number }) {
  const shown = wishes.slice(0, 10);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.08; });
  return (
    <group ref={g} position={[anchor[0], 0, anchor[1]]}>
      {shown.map((w, i) => {
        const a = (i / Math.max(shown.length, 1)) * Math.PI * 2;
        return <WishTag key={w.id} w={w} i={i} position={[Math.cos(a) * radius, height + (i % 3) * 0.9, Math.sin(a) * radius]} />;
      })}
    </group>
  );
}

export function Ground({ radius = 30, color = '#9ed6cf', emissive = '#3c6f6a' }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow name="ground">
      <circleGeometry args={[radius, 64]} />
      <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={0.15} roughness={0.85} />
    </mesh>
  );
}

// ── 사찰 ───────────────────────────────────────────────
export function KoreanRoof({ width, depth, height, color = '#3d4a63' }: { width: number; depth: number; height: number; color?: string }) {
  const geo = useMemo(() => {
    const w = width / 2;
    const s = new THREE.Shape();
    s.moveTo(-w - 0.6, 0.35);
    s.quadraticCurveTo(-w + 0.4, -0.1, -w * 0.45, height * 0.55);
    s.quadraticCurveTo(-w * 0.15, height * 0.95, 0, height);
    s.quadraticCurveTo(w * 0.15, height * 0.95, w * 0.45, height * 0.55);
    s.quadraticCurveTo(w - 0.4, -0.1, w + 0.6, 0.35);
    s.lineTo(w + 0.5, 0.15);
    s.quadraticCurveTo(w - 0.6, -0.35, -w + 0.6 - 1.2 + 1.2, -0.35 + 0.0001);
    s.lineTo(-w + 0.6, -0.35);
    s.quadraticCurveTo(-w - 0.2, -0.3, -w - 0.5, 0.15);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, -depth / 2);
    return g;
  }, [width, depth, height]);
  return <mesh geometry={geo} rotation={[0, Math.PI / 2, 0]}><meshStandardMaterial color={color} roughness={0.7} /></mesh>;
}
