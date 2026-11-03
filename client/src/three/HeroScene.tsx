// 홈 히어로 — 원래 디자인 시안(밝은 라벤더 하늘·큰 달을 등진 고딕 첨탑 궁전·마법 궤도선·구름바다)을 3D로 재구성.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { NebulaSky, Aurora, GodRays, MagicSpiral, Astrolabe, ShootingStars, LightFall } from './heroFx';
import { roseWindow } from './world/textures';
import { SakuraTree } from './sakura';
import { TwinkleStars, CloudSea, GlowOrb, pearlMaterial, BlossomTree, PALETTE, useSoftTexture } from './common';

const TINTS = ['#FFF7FD', '#F1EBFF', '#EAF1FF', '#FFF0F8', '#F4EEFF'];

/** 큰 달 — 은은한 표면 무늬와 빛무리 */
function Moon({ position, radius }: { position: [number, number, number]; radius: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(200, 190, 20, 256, 256, 260);
    grd.addColorStop(0, '#fffaff'); grd.addColorStop(0.55, '#f1e6ff'); grd.addColorStop(0.9, '#cdbdf2'); grd.addColorStop(1, '#a99ae6');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
    let s = 7; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    g.filter = 'blur(14px)';
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(150,128,205,${0.14 + r() * 0.12})`; g.beginPath(); g.arc(90 + r() * 330, 90 + r() * 330, 30 + r() * 60, 0, 7); g.fill(); }
    g.filter = 'blur(2px)';
    for (let i = 0; i < 40; i++) { const x = 60 + r() * 392, y = 60 + r() * 392, rr = 3 + r() * 13; g.strokeStyle = `rgba(140,120,200,${0.18 + r() * 0.15})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.5, 0, 7); g.fill(); }
    g.filter = 'none';
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const halo = useSoftTexture('rgba(255,240,252,1)');
  return (
    <group position={position}>
      <mesh><circleGeometry args={[radius, 64]} /><meshBasicMaterial map={tex} toneMapped={false} fog={false} /></mesh>
      <sprite scale={[radius * 4.2, radius * 4.2, 1]} position={[0, 0, -0.5]}><spriteMaterial map={halo} color="#fde9ff" transparent opacity={0.55} depthWrite={false} fog={false} /></sprite>
    </group>
  );
}

const ROOFS = new Map<string, THREE.Material>();
function roofMaterial(c: string) {
  let m = ROOFS.get(c);
  if (!m) { m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1, iridescence: 0.8, emissive: c, emissiveIntensity: 0.18 }); ROOFS.set(c, m); }
  return m;
}

/** 저화질: 초당 30프레임으로 제한해 배터리·CPU 부담 줄이기 */
function FrameLimiter({ fps }: { fps: number }) {
  const { invalidate } = useThree();
  useEffect(() => { const id = setInterval(() => invalidate(), 1000 / fps); return () => clearInterval(id); }, [fps, invalidate]);
  return null;
}

function Spire({ x, z, h, r, tint, glow = '#BFE3FF', roof, ownWindows = true }: { x: number; z: number; h: number; r: number; tint: string; glow?: string; roof?: string; ownWindows?: boolean }) {
  const pearl = useMemo(() => pearlMaterial(tint), [tint]);
  const roofMat = useMemo(() => roofMaterial(roof || '#E8DEFF'), [roof]);
  const windows = Math.max(1, Math.floor(h / 2.4));
  return (
    <group position={[x, 0, z]}>
      <mesh material={pearl} position={[0, h / 2, 0]}><cylinderGeometry args={[r * 0.88, r, h, 16]} /></mesh>
      {ownWindows && Array.from({ length: windows }, (_, i) => (
        <group key={i} position={[0, 1.4 + i * 2.4, 0]}>
          {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
            <mesh key={a} position={[Math.sin(a) * r * 0.93, 0, Math.cos(a) * r * 0.93]} rotation={[0, a, 0]}>
              <planeGeometry args={[r * 0.42, 1.1]} /><meshBasicMaterial color={glow} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, h + 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r * 1.05, 0.06, 6, 24]} /><meshStandardMaterial color={PALETTE.gold} metalness={0.8} roughness={0.25} emissive={PALETTE.gold} emissiveIntensity={0.4} /></mesh>
      <mesh material={roofMat} position={[0, h + r * 2.6, 0]}><coneGeometry args={[r * 1.12, r * 5.2, 12]} /></mesh>
      <mesh position={[0, h + r * 5.3, 0]}><octahedronGeometry args={[0.16 + r * 0.08]} /><meshBasicMaterial color="#fff" toneMapped={false} /></mesh>
    </group>
  );
}

/** 첨탑 창문 수백 개를 한 번의 그리기 호출로 — 저사양 기기 부담 줄이기 */
function SpireWindows({ spires }: { spires: { x: number; z: number; h: number; r: number; glow: string }[] }) {
  const mesh = useMemo(() => {
    const items: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const sp of spires) {
      const n = Math.max(1, Math.floor(sp.h / 2.4));
      for (let i = 0; i < n; i++) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        p.set(sp.x + Math.sin(a) * sp.r * 0.93, 1.4 + i * 2.4, sp.z + Math.cos(a) * sp.r * 0.93);
        q.setFromEuler(e.set(0, a, 0)); sc.set(sp.r * 0.42, 1.1, 1);
        items.push({ m: new THREE.Matrix4().compose(p, q, sc), c: new THREE.Color(sp.glow) });
      }
    }
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), items.length);
    items.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return im;
  }, [spires]);
  return <primitive object={mesh} />;
}

function GothicPalace() {
  const pearl = useMemo(() => pearlMaterial('#F6F1FF'), []);
  // 첨탑 숲: 중심부는 높게, 바깥은 낮게
  const spires = useMemo(() => {
    const out: { x: number; z: number; h: number; r: number; tint: string; roof: string; glow: string }[] = [];
    const roofs = ['#E9DEFF', '#F7D3EA', '#D9E6FF', '#E3D2FF'];
    const glows = ['#BFE3FF', '#FFD9F0', '#C9F3EA'];
    let s = 3; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (const ring of [{ R: 3.6, n: 6, h: [9, 13] }, { R: 6, n: 9, h: [5.5, 9] }, { R: 8.3, n: 11, h: [3.2, 5.6] }]) {
      for (let i = 0; i < ring.n; i++) {
        const a = (i / ring.n) * Math.PI * 2 + rnd() * 0.3;
        out.push({ x: Math.cos(a) * ring.R, z: Math.sin(a) * ring.R, h: ring.h[0] + rnd() * (ring.h[1] - ring.h[0]), r: 0.45 + rnd() * 0.35, tint: TINTS[i % TINTS.length], roof: roofs[i % roofs.length], glow: glows[i % glows.length] });
      }
    }
    return out;
  }, []);
  return (
    <group position={[0, 1.1, 0]}>
      <mesh material={pearl} position={[0, 0.5, 0]}><cylinderGeometry args={[9.6, 10, 1, 48]} /></mesh>
      <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[9.7, 0.08, 8, 96]} /><meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold} emissiveIntensity={0.6} metalness={0.8} roughness={0.25} /></mesh>
      <mesh material={pearl} position={[0, 2.2, 0]}><cylinderGeometry args={[7, 7.3, 2.4, 40, 1, true]} /></mesh>
      {/* 중앙 대성당 */}
      <mesh material={pearl} position={[0, 7.5, 0]}><cylinderGeometry args={[2.1, 2.6, 15, 24]} /></mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <group key={i}>
            <mesh position={[Math.cos(a) * 2.24, 9, Math.sin(a) * 2.24]} rotation={[0, -a + Math.PI / 2, 0]}><planeGeometry args={[0.55, 3.2]} /><meshBasicMaterial color={i % 2 ? '#FFD9F0' : '#BFE3FF'} toneMapped={false} side={THREE.DoubleSide} /></mesh>
            <mesh position={[Math.cos(a) * 2.5, 3.2, Math.sin(a) * 2.5]} rotation={[0, -a + Math.PI / 2, 0]}><planeGeometry args={[0.9, 2.4]} /><meshBasicMaterial color="#FFF1C9" toneMapped={false} side={THREE.DoubleSide} /></mesh>
          </group>
        );
      })}
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
        <group key={a} position={[Math.sin(a) * 2.32, 12.6, Math.cos(a) * 2.32]} rotation={[0, a, 0]}>
          <mesh><circleGeometry args={[1.05, 48]} /><meshBasicMaterial map={roseWindow(3)} toneMapped={false} /></mesh>
          <mesh position={[0, 0, 0.02]}><torusGeometry args={[1.08, 0.08, 8, 48]} /><meshStandardMaterial color={PALETTE.gold} metalness={0.85} roughness={0.2} emissive={PALETTE.gold} emissiveIntensity={0.5} /></mesh>
        </group>
      ))}
      <mesh position={[0, 15.1, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[2.2, 0.1, 8, 40]} /><meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold} emissiveIntensity={0.7} metalness={0.8} roughness={0.2} /></mesh>
      <mesh position={[0, 20, 0]}><coneGeometry args={[1.7, 10, 16]} /><meshPhysicalMaterial color="#EDE4FF" roughness={0.15} clearcoat={1} iridescence={1} emissive="#b9a3ee" emissiveIntensity={0.2} /></mesh>
      <mesh position={[0, 25.6, 0]}><coneGeometry args={[0.18, 1.6, 8]} /><meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold} emissiveIntensity={1} /></mesh>
      <Float speed={2} rotationIntensity={1.4} floatIntensity={0.5}>
        <mesh position={[0, 27.4, 0]}><octahedronGeometry args={[0.75]} /><meshBasicMaterial color="#ffffff" toneMapped={false} /></mesh>
        <GlowOrb position={[0, 27.4, 0]} size={8} color={PALETTE.pink} />
      </Float>
      {spires.map((sp, i) => <Spire key={i} {...sp} ownWindows={false} />)}
      <SpireWindows spires={spires} />
      {/* 떠다니는 수정 */}
      {[[4.6, 12, 2], [-4.2, 10.5, -2.5], [2.5, 15, -4], [-6, 8, 3]].map(([x, y, z], i) => (
        <Float key={i} speed={1.5 + i * 0.3} floatIntensity={1.2} rotationIntensity={1}>
          <mesh position={[x, y, z]}><octahedronGeometry args={[0.55]} /><meshStandardMaterial color="#9fd0ff" emissive="#8fc4ff" emissiveIntensity={1.6} toneMapped={false} /></mesh>
        </Float>
      ))}
      <pointLight position={[0, 8, 4]} color="#ffc4ea" intensity={60} distance={34} />
    </group>
  );
}

function Island({ high }: { high: boolean }) {
  const rock = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9b8ad6', roughness: 0.8, flatShading: true, emissive: '#5a4aa0', emissiveIntensity: 0.25 }), []);
  return (
    <group>
      <mesh material={rock} position={[0, -6, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[12.2, 12, 14, 3]} /></mesh>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[12.3, 11.9, 1, 56]} /><meshStandardMaterial color="#b6e4dc" roughness={0.7} emissive="#7bb9b0" emissiveIntensity={0.2} /></mesh>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const r = 4 + (i % 4) * 2;
        return <mesh key={i} position={[Math.cos(a) * r, -3 - (i % 5) * 1.6, Math.sin(a) * r]} rotation={[Math.PI, i, 0]}><octahedronGeometry args={[0.5 + (i % 3) * 0.25]} /><meshStandardMaterial color={[PALETTE.blue, PALETTE.pink, PALETTE.mint][i % 3]} emissive={[PALETTE.blue, PALETTE.pink, PALETTE.mint][i % 3]} emissiveIntensity={1.3} toneMapped={false} /></mesh>;
      })}
      {[-0.5, 1.2, 1.9, 3.6, 5.1].map((a, i) => (
        <LightFall key={i} position={[Math.cos(a) * 12.1, -6.4, Math.sin(a) * 12.1]} rotationY={-a + Math.PI / 2} width={1.4 + (i % 2) * 0.8} length={13 + (i % 3) * 2} color={['#d9f6f0', '#f7d3ea', '#cfdcff'][i % 3]} />
      ))}
      <SakuraTree position={[-9.2, 0.6, 4]} scale={0.72} seed={7} per={high ? 30 : 20} depth={high ? 5 : 4} />
      <SakuraTree position={[9.6, 0.6, 3.6]} scale={0.64} seed={19} per={high ? 30 : 20} depth={high ? 5 : 4} colors={['#fbe3f3', '#f7c6e2', '#ffffff', '#ffd1e8']} />
      <SakuraTree position={[-7, 0.6, -7]} scale={0.58} seed={27} per={high ? 26 : 16} depth={4} colors={['#e6dbff', '#c9b8ff', '#f7d3ea', '#ffffff']} />
      <SakuraTree position={[7, 0.6, -7.5]} scale={0.56} seed={33} per={high ? 26 : 16} depth={4} colors={['#c9f3ea', '#ffd1e8', '#ffffff', '#bfe3ff']} />
    </group>
  );
}

function SmallIsland({ position, color, scale = 1 }: { position: [number, number, number]; color: string; scale?: number }) {
  return (
    <Float speed={0.8} floatIntensity={1.2} rotationIntensity={0.15}>
      <group position={position} scale={scale}>
        <mesh position={[0, -2.2, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[3, 4.6, 8, 2]} /><meshStandardMaterial color="#6f60b0" roughness={0.9} flatShading /></mesh>
        <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[3.05, 2.9, 0.5, 24]} /><meshStandardMaterial color="#b6e4dc" roughness={0.7} /></mesh>
        <BlossomTree position={[-0.8, 0.3, 0]} scale={0.6} color={color} glow={0.5} />
        <Spire x={1.3} z={0.3} h={2.6} r={0.45} tint="#FFF7FD" roof="#E9DEFF" glow="#FFD9F0" />
        <mesh position={[0.2, -4, 0.9]}><planeGeometry args={[0.5, 4]} /><meshBasicMaterial color="#d9f6f0" transparent opacity={0.45} side={THREE.DoubleSide} toneMapped={false} /></mesh>
      </group>
    </Float>
  );
}

function Rig({ reduce }: { reduce: boolean }) {
  const { camera, pointer, size } = useThree();
  const wide = size.width / size.height > 1.15;
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const baseX = wide ? -17 : 0, baseY = wide ? 13 : 10, baseZ = wide ? 76 : 104;
    if (!reduce) {
      camera.position.x += (baseX + pointer.x * 3 - camera.position.x) * 0.03;
      camera.position.y += (baseY + pointer.y * 1.6 - camera.position.y) * 0.03;
      camera.position.z += (baseZ - camera.position.z) * 0.05;
    } else camera.position.set(baseX, baseY, baseZ);
    target.set(wide ? -14 : 0, wide ? 10.5 : -7, 0);
    camera.lookAt(target);
  });
  return null;
}

function Spin({ children, speed = 0.03 }: { children: React.ReactNode; speed?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * speed; });
  return <group ref={ref}>{children}</group>;
}

export default function HeroScene({ quality, reduce }: { quality: 'high' | 'low'; reduce: boolean }) {
  const high = quality === 'high';
  const fx = high && !new URLSearchParams(location.search).has('nofx');
  return (
    <Canvas className="hero-canvas" dpr={high ? [1, 1.75] : 1} camera={{ position: [-14, 11, 58], fov: 42, near: 0.5, far: 700 }}
      frameloop={reduce || !high ? 'demand' : 'always'} gl={{ antialias: high, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15; }}>
      <NebulaSky />
      <TwinkleStars count={high ? 2600 : 1200} />
      <Aurora radius={170} height={70} y={4} from={-1.25} to={0.35} colorA="#7ef2d6" colorB="#b48cff" intensity={high ? 0.75 : 0.55} seed={1} />
      <Aurora radius={190} height={60} y={18} from={0.05} to={1.2} colorA="#ff9fd6" colorB="#8fb0ff" intensity={high ? 0.55 : 0.4} seed={4} />
      <GodRays from={[3, 34, -92]} to={[0, 6, 0]} count={high ? 5 : 3} opacity={high ? 0.085 : 0.06} />
      {!reduce && <ShootingStars count={high ? 3 : 2} />}
      <Moon position={[3, 30, -95]} radius={26} />
      <ambientLight intensity={0.7} color="#d6c8ff" />
      <hemisphereLight args={['#fde4f5', '#6d7fd6', 1]} />
      <directionalLight position={[-20, 30, 25]} intensity={1.7} color="#fff3fb" />
      <directionalLight position={[25, 12, -10]} intensity={0.9} color="#9fb6ff" />
      <Environment resolution={64}>
        <Lightformer form="ring" intensity={2.2} color="#f7c6e2" position={[0, 8, -10]} scale={12} />
        <Lightformer intensity={1.6} color="#a9bdf5" position={[-10, 2, 6]} scale={[8, 4, 1]} />
        <Lightformer intensity={1.6} color="#b8ece2" position={[10, 2, 6]} scale={[8, 4, 1]} />
        <Lightformer intensity={1.2} color="#ffffff" position={[0, 14, 0]} rotation-x={Math.PI / 2} scale={12} />
      </Environment>
      <Float speed={0.6} floatIntensity={0.8} rotationIntensity={0.04}>
        <Spin speed={reduce ? 0 : 0.03}>
          <Island high={high} />
          <GothicPalace />
        </Spin>
        <Astrolabe radius={15.5} position={[0, 12, 0]} />
      </Float>
      <MagicSpiral count={high ? 1600 : 600} radius={14} height={36} y={-8} />
      <SmallIsland position={[34, 26, -40]} color={PALETTE.pink} scale={0.9} />
      <SmallIsland position={[23, 5, -2]} color={PALETTE.mint} scale={0.85} />
      <SmallIsland position={[14, -6, 14]} color={PALETTE.lilac} scale={0.6} />
      <SmallIsland position={[16, 16, -18]} color="#F7D3EA" scale={0.55} />
      <Sparkles count={high ? 160 : 60} scale={[52, 32, 34]} position={[0, 12, 0]} size={4} speed={0.3} color="#ffe6f6" />
      <Sparkles count={high ? 90 : 30} scale={[46, 28, 30]} position={[0, 12, 0]} size={3} speed={0.25} color={PALETTE.mint} />
      <CloudSea count={high ? 70 : 34} y={-13} colors={['#ffffff', '#fbe3f3', '#e7dcff', '#f7d3ea']} />
      <group position={[0, 0, 26]}><CloudSea count={high ? 26 : 12} y={-9} spread={70} colors={['#ffffff', '#f7e6f6', '#efe6ff']} /></group>
      <fog attach="fog" args={['#a991e0', 80, 260]} />
      <Rig reduce={reduce} />
      {!reduce && !high && <FrameLimiter fps={30} />}
      {fx && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.7} luminanceSmoothing={0.2} intensity={0.95} radius={0.75} />
          <Vignette eskil={false} offset={0.3} darkness={0.4} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
