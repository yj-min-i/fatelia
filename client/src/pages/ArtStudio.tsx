// 개발 전용 "아트 스튜디오" — 홈의 네 관문 카드 그림을 3D 장면으로 렌더링해 이미지로 저장하기 위한 페이지.
// 배포 빌드에는 포함되지 않는다(App.tsx에서 import.meta.env.DEV일 때만 경로 등록).
// 모든 형태·무늬는 코드로 직접 만든 것이며 외부 이미지·모델·AI 생성 이미지를 쓰지 않았다.
import type React from 'react';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { TwinkleStars, GlowOrb, CloudSea, CrescentMoon } from '../three/common';
import { SakuraTree } from '../three/sakura';
import { Environment } from '@react-three/drei';
import { HumanAvatar, DEFAULT_LOOK, type AvatarLook, type HumanState } from '../three/world/HumanAvatar';
import { NebulaSky, Aurora, Astrolabe, dialTexture, MagicSpiral } from '../three/heroFx';
import { Lantern, Candle, KoreanRoof } from '../three/world/props';
import { PointedArch, Lotus, StoneLantern } from '../three/world/sanctuary';
import { woodFloor, roseWindow, gothicGlass, ashlar, dancheongBand } from '../three/world/textures';

type V3 = [number, number, number];
const rnd = (seed: number) => { let s = seed; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

function Cam({ pos, look, fov = 38 }: { pos: V3; look: V3; fov?: number }) {
  const { camera } = useThree();
  useEffect(() => { camera.position.set(...pos); (camera as THREE.PerspectiveCamera).fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...look); }, [camera, pos, look, fov]);
  return null;
}

/** 일정 프레임 뒤 렌더 완료 신호 */
function Ready() {
  const n = useRef(0);
  useFrame(() => { n.current++; if (n.current === 40) (window as unknown as { __artReady?: boolean }).__artReady = true; });
  return null;
}

// ══ 1. 운명의 기록관 — 별빛 서고, 펼쳐진 책 위의 천체의 ══
function BookShelfArc({ radius = 11, from = -1.1, to = 1.1, rows = 6, seed = 2 }) {
  const im = useMemo(() => {
    const r = rnd(seed);
    const items: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const pal = ['#5b3a7c', '#7a3b5e', '#2f4f7a', '#8a6a3a', '#3f6a64', '#6b4c9a', '#9a4a6a', '#c9a46a'].map((c) => new THREE.Color(c));
    for (let row = 0; row < rows; row++) {
      let a = from;
      while (a < to) {
        const w = 0.16 + r() * 0.16, h = 0.8 + r() * 0.45;
        const ang = -Math.PI / 2 + a;
        const p = new THREE.Vector3(Math.cos(ang) * radius, 0.15 + row * 1.5 + h / 2, Math.sin(ang) * radius);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -ang + Math.PI / 2, r() < 0.08 ? 0.25 : 0));
        items.push({ m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, h, 0.7)), c: pal[Math.floor(r() * pal.length)] });
        a += (w + 0.02) / radius;
      }
    }
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), items.length);
    items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, it.c); });
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  }, [radius, from, to, rows, seed]);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ map: woodFloor('#4a2c22', [6, 1], 8), roughness: 0.7, side: THREE.DoubleSide }), []);
  return (
    <group>
      <primitive object={im} />
      {Array.from({ length: 7 }, (_, row) => <mesh key={row} position={[0, 0.08 + row * 1.5, 0]} material={wood}><cylinderGeometry args={[radius + 0.45, radius + 0.45, 0.14, 64, 1, true, Math.PI - to, to - from]} /></mesh>)}
      <mesh position={[0, 4.6, 0]} material={wood}><cylinderGeometry args={[radius + 0.85, radius + 0.85, 9.2, 64, 1, true, Math.PI - to, to - from]} /></mesh>
    </group>
  );
}

function OpenBook({ position }: { position: V3 }) {
  const page = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 360;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 512, 0); grd.addColorStop(0, '#f6ead6'); grd.addColorStop(0.5, '#fff8ec'); grd.addColorStop(1, '#f1e2c9');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 360);
    g.strokeStyle = 'rgba(120,90,160,.35)'; g.lineWidth = 2;
    for (let s = 0; s < 2; s++) { const cx = 128 + s * 256; g.beginPath(); g.arc(cx, 150, 80, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, 150, 52, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 52, 150 + Math.sin(a) * 52); g.lineTo(cx + Math.cos(a) * 80, 150 + Math.sin(a) * 80); g.stroke(); } }
    g.fillStyle = 'rgba(90,70,120,.28)'; for (let i = 0; i < 9; i++) { g.fillRect(40, 255 + i * 10, 180 - (i % 3) * 30, 3); g.fillRect(296, 255 + i * 10, 180 - (i % 4) * 25, 3); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return (
    <group position={position}>
      <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.35, 0.6, 1.8, 12]} /><meshStandardMaterial color="#3f2a22" roughness={0.6} /></mesh>
      <mesh position={[0, 1.85, 0]} rotation={[-0.35, 0, 0]}><boxGeometry args={[2.6, 0.12, 1.8]} /><meshStandardMaterial color="#5a2f3e" roughness={0.6} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.62, 1.98, 0.04]} rotation={[-0.35, 0, s * -0.1]}><boxGeometry args={[1.22, 0.1, 1.6]} /><meshStandardMaterial color="#fff6e6" /></mesh>)}
      <mesh position={[0, 2.06, 0.06]} rotation={[-0.35 - Math.PI / 2, 0, 0]}><planeGeometry args={[2.44, 1.6]} /><meshStandardMaterial map={page} emissive="#ffe8c8" emissiveIntensity={0.55} emissiveMap={page} /></mesh>
      <GlowOrb position={[0, 2.6, 0]} size={5} color="#ffe2b0" opacity={0.6} />
      <pointLight position={[0, 3, 0.8]} intensity={18} distance={10} color="#ffd9a8" />
    </group>
  );
}

function FloatingPages({ count = 10 }) {
  const g = useRef<THREE.Group>(null);
  const items = useMemo(() => { const r = rnd(9); return Array.from({ length: count }, () => ({ p: [(r() - 0.5) * 9, 3 + r() * 6, (r() - 0.5) * 5 - 1] as V3, rot: [r() * 1.4 - 0.7, r() * 3, r() * 1.2 - 0.6] as V3 })); }, [count]);
  return <group ref={g}>{items.map((it, i) => <mesh key={i} position={it.p} rotation={it.rot}><planeGeometry args={[0.42, 0.58]} /><meshStandardMaterial color="#f3e6d0" emissive="#ffe6c8" emissiveIntensity={0.18} side={THREE.DoubleSide} /></mesh>)}</group>;
}

function ArchiveScene() {
  const floorDial = useMemo(() => dialTexture(23, true), []);
  return (
    <>
      <Cam pos={[0, 4.4, 17]} look={[0, 5.2, 0]} fov={42} />
      <color attach="background" args={['#120d2c']} />
      <NebulaSky radius={200} />
      <TwinkleStars count={1500} radius={150} />
      <ambientLight intensity={0.35} color="#b9a3ee" />
      <hemisphereLight args={['#c9b8ff', '#2a1e44', 0.5]} />
      <BookShelfArc radius={10.5} from={-1.25} to={1.25} rows={6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[12, 64]} /><meshStandardMaterial map={woodFloor('#3a2430', [6, 6], 5)} roughness={0.35} metalness={0.1} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 1]}><planeGeometry args={[9, 9]} /><meshBasicMaterial map={floorDial} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} opacity={0.7} /></mesh>
      <OpenBook position={[0, 0, 1]} />
      {[-6, 0, 6].map((x) => <pointLight key={x} position={[x, 6, -5]} intensity={14} distance={12} color="#ffcf9a" />)}
      <Astrolabe radius={3.3} position={[0, 6.4, 0.6]} />
      <group position={[0, 6.4, 0.6]}>
        <mesh><sphereGeometry args={[0.7, 32, 24]} /><meshStandardMaterial color="#cdbdff" emissive="#8f74e0" emissiveIntensity={0.7} metalness={0.3} roughness={0.25} /></mesh>
        <GlowOrb size={5} color="#c9b8ff" opacity={0.4} />
        <pointLight intensity={30} distance={14} color="#c9b8ff" />
      </group>
      <FloatingPages />
      {[[-4, 0, 3], [4, 0, 3], [-6, 0, -1], [6, 0, -1]].map((p, i) => (
        <group key={i} position={p as V3}>
          <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.18, 0.3, 1.2, 10]} /><meshStandardMaterial color="#c9a46a" metalness={0.8} roughness={0.3} /></mesh>
          {[-0.25, 0, 0.25].map((x) => <Candle key={x} position={[x, 1.2, 0]} lit />)}
          <pointLight position={[0, 1.8, 0]} intensity={4} distance={5} color="#ffcf91" />
        </group>
      ))}
      <Sparkles count={120} scale={[14, 10, 8]} position={[0, 5, 0]} size={1.6} speed={0.2} color="#fff1c9" />
      <MagicSpiral count={420} radius={5.5} height={10} y={0.5} />
    </>
  );
}

// ══ 2. 별빛의 안내 — 오로라 하늘, 초승달, 별자리, 빛나는 운세 카드 ══
function fortuneCardTexture() {
  const W = 512, H = 820, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2b2170'); bg.addColorStop(0.55, '#5a3fa6'); bg.addColorStop(1, '#e7a6d0');
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, W, H, 36); g.fill();
  g.strokeStyle = '#f3d29a'; g.lineWidth = 8; g.beginPath(); g.roundRect(18, 18, W - 36, H - 36, 26); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.roundRect(36, 36, W - 72, H - 72, 18); g.stroke();
  const r = rnd(4); for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; g.beginPath(); g.arc(50 + r() * (W - 100), 50 + r() * (H - 100), r() * 2.2, 0, 7); g.fill(); }
  // 초승달
  g.save(); g.translate(W / 2, 330);
  const halo = g.createRadialGradient(0, 0, 40, 0, 0, 220); halo.addColorStop(0, 'rgba(255,230,250,.55)'); halo.addColorStop(1, 'rgba(255,230,250,0)'); g.fillStyle = halo; g.fillRect(-220, -220, 440, 440);
  g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(0, 0, 110, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(46, -30, 96, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  g.restore();
  // 별
  const star = (x: number, y: number, s: number) => { g.fillStyle = '#fff1c9'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? s * 0.32 : s; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  star(W / 2 + 70, 250, 34); star(W / 2 - 120, 180, 18); star(W / 2 + 140, 430, 14);
  g.strokeStyle = 'rgba(243,210,154,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, 330, 175, 0, 7); g.stroke();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * 175, 330 + Math.sin(a) * 175); g.lineTo(W / 2 + Math.cos(a) * (i % 2 ? 188 : 198), 330 + Math.sin(a) * (i % 2 ? 188 : 198)); g.stroke(); }
  g.fillStyle = '#f3d29a'; g.font = 'italic 600 46px "Cormorant Garamond", "Times New Roman", serif'; g.textAlign = 'center'; g.fillText('GUIDING STAR', W / 2, H - 120);
  g.font = '28px "Times New Roman", serif'; g.fillText('✦  XVII  ✦', W / 2, H - 76);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function Constellations() {
  const data = useMemo(() => {
    const r = rnd(31);
    return Array.from({ length: 6 }, (_, k) => {
      const cx = -24 + (k % 3) * 24 + (r() - 0.5) * 6, cy = 18 + Math.floor(k / 3) * 16 + r() * 6;
      return Array.from({ length: 4 + Math.floor(r() * 3) }, () => new THREE.Vector3(cx + (r() - 0.5) * 14, cy + (r() - 0.5) * 9, -60));
    });
  }, []);
  return (
    <>
      {data.map((pts, k) => (
        <group key={k}>
          <line><bufferGeometry attach="geometry" onUpdate={(g) => g.setFromPoints(pts)} /><lineBasicMaterial color="#ffd9f3" transparent opacity={0.55} toneMapped={false} /></line>
          {pts.map((p, i) => <group key={i} position={p}><mesh><sphereGeometry args={[0.22, 10, 8]} /><meshBasicMaterial color="#ffffff" toneMapped={false} /></mesh><GlowOrb size={2.4} color="#ffe6f6" opacity={0.75} /></group>)}
        </group>
      ))}
    </>
  );
}

function StarlightScene() {
  const card = useMemo(() => fortuneCardTexture(), []);
  return (
    <>
      <Cam pos={[0, 2, 18]} look={[0, 8, 0]} fov={46} />
      <NebulaSky radius={260} />
      <TwinkleStars count={2600} radius={200} />
      <Aurora radius={110} height={70} y={-4} from={-0.9} to={0.9} colorA="#7ef2d6" colorB="#b48cff" intensity={0.9} seed={2} />
      <Aurora radius={130} height={60} y={8} from={-0.6} to={1.1} colorA="#ff9fd6" colorB="#8fb0ff" intensity={0.6} seed={5} />
      <CrescentMoon position={[9, 22, -40]} size={18} />
      <Constellations />
      <ambientLight intensity={0.6} color="#d6c8ff" />
      <group position={[0, 8.6, 0]} rotation={[0.06, -0.22, 0.08]}>
        <mesh><planeGeometry args={[3.6, 5.76]} /><meshStandardMaterial map={card} emissive="#ffffff" emissiveMap={card} emissiveIntensity={0.28} side={THREE.DoubleSide} transparent /></mesh>
        <GlowOrb position={[0, 0, -0.3]} size={14} color="#c9b8ff" opacity={0.55} />
      </group>
      <Sparkles count={220} scale={[26, 18, 12]} position={[0, 8, 0]} size={2.2} speed={0.3} color="#fff1fb" />
      <CloudSea count={40} y={-7} spread={50} colors={['#b9a3ee', '#d9c6f5', '#8f7fd0', '#e6c6e6']} />
      <MagicSpiral count={600} radius={5} height={14} y={0} colors={['#fff1c9', '#ffd9f3', '#bfe3ff']} />
    </>
  );
}

// ══ 3. 소원의 정원 — 벚꽃 거목과 등불, 꽃잎 연못 ══
function GardenArtScene() {
  const lanterns = useMemo(() => { const r = rnd(12); return Array.from({ length: 18 }, (_, i) => ({ p: [(r() - 0.5) * 11, 5.2 + r() * 4.6, (r() - 0.5) * 6] as V3, c: ['#FFD6A5', '#FF9CB4', '#F7D3EA', '#C9B8FF', '#9EDDD3', '#FFE08A'][i % 6] })); }, []);
  return (
    <>
      <Cam pos={[0, 2.8, 21]} look={[0, 5.8, 0]} fov={44} />
      <NebulaSky radius={220} />
      <TwinkleStars count={1800} radius={160} />
      <CrescentMoon position={[-14, 30, -80]} size={14} />
      <ambientLight intensity={0.55} color="#e6d8ff" />
      <hemisphereLight args={['#ffd9ec', '#40507a', 0.8]} />
      <directionalLight position={[-8, 14, 10]} intensity={1.2} color="#fff0f8" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}><circleGeometry args={[90, 64]} /><meshStandardMaterial color="#4f5f9a" roughness={0.95} emissive="#2c3a6e" emissiveIntensity={0.3} /></mesh>
      <mesh position={[0, -27.6, -2]}><sphereGeometry args={[28, 64, 32]} /><meshStandardMaterial color="#6f86b8" roughness={0.95} emissive="#34507a" emissiveIntensity={0.35} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 5.5]}><circleGeometry args={[5.5, 64]} /><meshPhysicalMaterial color="#6a7fd0" roughness={0.04} clearcoat={1} emissive="#3a4ea8" emissiveIntensity={0.5} /></mesh>
      {Array.from({ length: 26 }, (_, i) => { const r = rnd(i + 3); return <mesh key={i} position={[(r() - 0.5) * 9, 0.07, 5.5 + (r() - 0.5) * 7]} rotation={[-Math.PI / 2, 0, r() * 6]}><circleGeometry args={[0.12, 5]} /><meshStandardMaterial color="#ffc6e0" emissive="#ff9fd0" emissiveIntensity={0.5} /></mesh>; })}
      <SakuraTree position={[0, 0.3, -1.5]} scale={1.25} seed={7} />
      <SakuraTree position={[-8, 0, -8]} scale={0.75} seed={19} colors={['#e6dbff', '#c9b8ff', '#f7d3ea', '#ffffff']} />
      <SakuraTree position={[8, 0, -8]} scale={0.7} seed={27} colors={['#c9f3ea', '#ffd1e8', '#ffffff', '#bfe3ff']} />
      {lanterns.map((l, i) => <group key={i}><mesh position={[l.p[0], l.p[1] + 0.6, l.p[2]]}><cylinderGeometry args={[0.008, 0.008, 1.0, 3]} /><meshStandardMaterial color="#5a4636" /></mesh><Lantern position={l.p} lit color={l.c} size={0.28} /></group>)}
      <pointLight position={[0, 7, 2]} intensity={40} distance={18} color="#ffd1e8" />
      {[[-5, 3.5], [5, 3.5]].map(([x, z], i) => <StoneLantern key={i} position={[x, 0, z]} />)}
      <Sparkles count={320} scale={[22, 12, 12]} position={[0, 6, 0]} size={2.4} speed={0.35} color="#ffd1e8" />
      <Sparkles count={90} scale={[18, 6, 10]} position={[0, 2, 3]} size={1.8} speed={0.4} color="#fff1c9" />
    </>
  );
}

// ══ 4. 희망의 안식처 — 장미창 아래 세 전통의 빛(연등·촛불·봉헌초) ══
function SanctuaryArtScene() {
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: ashlar('#cfc7e2', [5, 6], 51), roughness: 0.8 }), []);
  return (
    <>
      <Cam pos={[0, 3.6, 27]} look={[0, 6.2, 0]} fov={42} />
      <NebulaSky radius={220} />
      <TwinkleStars count={1600} radius={160} />
      <Aurora radius={120} height={50} y={6} from={-0.8} to={0.8} colorA="#9ef2e0" colorB="#c9a8ff" intensity={0.5} seed={7} />
      <ambientLight intensity={0.45} color="#d8ccff" />
      <hemisphereLight args={['#e8e0ff', '#2e2a5a', 0.6]} />
      {/* 가운데: 성당 정면과 장미창 */}
      <group position={[0, 0, -6]} scale={0.85}>
        <mesh position={[0, 7.5, 0]} material={stone}><boxGeometry args={[11, 15, 1]} /></mesh>
        <mesh position={[0, 15, 0]} material={stone} rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[7.8, 7.8, 0.98]} /></mesh>
        <group position={[0, 9.6, 0.55]}>
          <mesh><circleGeometry args={[3, 64]} /><meshBasicMaterial map={roseWindow(9)} toneMapped={false} /></mesh>
          <mesh position={[0, 0, 0.05]}><torusGeometry args={[3.1, 0.25, 10, 64]} /><meshStandardMaterial color="#e2dbef" /></mesh>
          <GlowOrb size={11} color="#c9b8ff" opacity={0.45} />
        </group>
        {[0, 1, 2].map((i) => <PointedArch key={i} position={[0, 0, 0.55 + (2 - i) * 0.16]} w={3.6 + i * 0.5} h={5.6 + i * 0.4} depth={0.2} thick={0.22} color={i % 2 ? '#e2dbef' : '#cfc6e0'} />)}
        <mesh position={[0, 2.6, 0.52]}><planeGeometry args={[3.6, 5.2]} /><meshStandardMaterial color="#3a2a30" emissive="#f0b46a" emissiveIntensity={0.9} /></mesh>
        <GlowOrb position={[0, 2.8, 1]} size={7} color="#ffd29a" opacity={0.35} />
        {[-3.9, 3.9].map((x) => <mesh key={x} position={[x, 6.2, 0.52]}><planeGeometry args={[1.3, 4.2]} /><meshBasicMaterial map={gothicGlass(Math.round(x + 13))} transparent alphaTest={0.05} toneMapped={false} /></mesh>)}
        <pointLight position={[0, 4, 3]} intensity={30} distance={16} color="#ffd9a8" />
      </group>
      {/* 왼쪽: 한옥 처마와 연등 */}
      <group position={[-4.4, 0, 4]} rotation={[0, 0.35, 0]} scale={0.6}>
        {[-2, 2].map((x) => <mesh key={x} position={[x, 2.2, 0]}><cylinderGeometry args={[0.22, 0.25, 4.4, 12]} /><meshStandardMaterial color="#a8423f" /></mesh>)}
        <mesh position={[0, 4.5, 0]}><boxGeometry args={[5.2, 0.45, 0.6]} /><meshStandardMaterial map={dancheongBand()} /></mesh>
        <group position={[0, 4.75, 0]}><KoreanRoof width={3.2} depth={7.2} height={2.4} color="#323a55" /></group>
        {['#FF9CB4', '#FFD6A5', '#9EDDD3', '#C9B8FF'].map((c, i) => <Lantern key={i} position={[-1.5 + i, 3.6 - (i % 2) * 0.25, 0.4]} lit color={c} size={0.3} />)}
      </group>
      {/* 오른쪽: 작은 예배당 첨탑 */}
      <group position={[4.5, 0, 3]} rotation={[0, -0.35, 0]} scale={0.6}>
        <mesh position={[0, 3, 0]}><boxGeometry args={[3.4, 6, 3]} /><meshStandardMaterial color="#efe6f4" roughness={0.9} /></mesh>
        <mesh position={[0, 8.6, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.3, 5.4, 4]} /><meshStandardMaterial color="#4a3a5c" /></mesh>
        <mesh position={[0, 12, 0]}><boxGeometry args={[0.16, 1.4, 0.16]} /><meshStandardMaterial color="#f3d29a" emissive="#c99a4a" emissiveIntensity={0.8} /></mesh>
        <mesh position={[0, 12.25, 0]}><boxGeometry args={[0.7, 0.16, 0.16]} /><meshStandardMaterial color="#f3d29a" emissive="#c99a4a" emissiveIntensity={0.8} /></mesh>
        <mesh position={[0, 3.4, 1.52]}><planeGeometry args={[1.2, 2.6]} /><meshBasicMaterial map={gothicGlass(4)} transparent alphaTest={0.05} toneMapped={false} /></mesh>
        <mesh position={[0, 1.2, 1.52]}><planeGeometry args={[1.3, 2.2]} /><meshBasicMaterial color="#ffd9a0" toneMapped={false} /></mesh>
      </group>
      {/* 앞: 물 위 연꽃 등과 촛불 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}><circleGeometry args={[60, 64]} /><meshPhysicalMaterial color="#2c2a6a" roughness={0.08} clearcoat={1} emissive="#1c1a4a" emissiveIntensity={0.6} /></mesh>
      {Array.from({ length: 9 }, (_, i) => { const r = rnd(i * 7 + 2); return <group key={i} position={[(r() - 0.5) * 12, 0.02, 7 + r() * 9]}><Lotus position={[0, 0, 0]} scale={0.7} color={['#F7D3EA', '#FFD6A5', '#FF9CB4', '#C9B8FF'][i % 4]} /><mesh position={[0, 0.5, 0]}><sphereGeometry args={[0.16, 10, 8]} /><meshBasicMaterial color="#fff1c9" toneMapped={false} /></mesh><GlowOrb position={[0, 0.5, 0]} size={2.2} color="#ffd9a0" opacity={0.85} /></group>; })}
      {Array.from({ length: 14 }, (_, i) => <Candle key={i} position={[-2.6 + (i % 7) * 0.86, 0, 5 + Math.floor(i / 7) * 0.8]} lit />)}
      <Sparkles count={160} scale={[24, 14, 14]} position={[0, 6, 0]} size={2.2} speed={0.25} color="#fff1c9" />
    </>
  );
}

function Pose({ x, look, anim, ry = 0 }: { x: number; look: AvatarLook; anim: HumanState['anim']; ry?: number }) {
  const st = useRef<HumanState>({ x, z: 0, ry, anim });
  return <HumanAvatar look={look} state={st} />;
}
function AvatarTest() {
  const q = new URLSearchParams(location.search);
  const cz = Number(q.get('z') || 6), cy = Number(q.get('y') || 1.3);
  const looks: AvatarLook[] = [
    DEFAULT_LOOK,
    { ...DEFAULT_LOOK, body: 'm', skin: '#dca47e', hairColor: '#2a1d16', topColor: '#dfe8f2', bottomColor: '#4a6aa8', shoes: '#3a4a6a' },
    { ...DEFAULT_LOOK, body: 'm', skin: '#dca47e', hair: 'buzzed', topColor: '#b8c2c9', bottomColor: '#e6c25a', shoes: '#e8e2d4' },
    { ...DEFAULT_LOOK, skin: '#8f5a3c', hairColor: '#c95b3f', topColor: '#f4efe7', bottomColor: '#5d9a8a' },
    { ...DEFAULT_LOOK, body: 'm', skin: '#f7dcc8', hairColor: '#e3c48c', topColor: '#2b2a3f', bottomColor: '#c84b5a' },
  ];
  const anims = (q.get('anims') || 'idle,walk,pray,beads,candle').split(',') as HumanState['anim'][];
  return (
    <>
      <Cam pos={[0, cy, cz]} look={[0, Number(q.get('ly') || 1.0), 0]} fov={40} />
      <color attach="background" args={['#3a3160']} />
      <Environment files="/hdri/lobby.exr" />
      <ambientLight intensity={0.3} />
      <directionalLight position={[3, 5, 4]} intensity={1.5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[10, 48]} /><meshStandardMaterial color="#8a80a8" /></mesh>
      {anims.map((a, i) => <Pose key={i} x={(i - (anims.length - 1) / 2) * 1.0} look={looks[i % looks.length]} anim={a} ry={Number(q.get('ry') || 0)} />)}
    </>
  );
}

const SCENES: Record<string, () => React.ReactElement> = {
  avatars: AvatarTest, archive: ArchiveScene, starlight: StarlightScene, garden: GardenArtScene, sanctuary: SanctuaryArtScene };

export default function ArtStudio() {
  const { id = 'archive' } = useParams();
  const Scene = SCENES[id] || ArchiveScene;
  useEffect(() => { document.body.style.margin = '0'; document.body.style.background = '#000'; }, []);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#000' }}>
      <Canvas dpr={1} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ fov: 46, near: 0.1, far: 800 }}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15; }}>
        <Suspense fallback={null}><Scene /><Ready /></Suspense>
        <fog attach="fog" args={['#2a2160', 60, 220]} />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={0.62} luminanceSmoothing={0.25} intensity={1.15} radius={0.8} />
          <Vignette eskil={false} offset={0.28} darkness={0.5} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}

