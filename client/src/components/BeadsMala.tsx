// 108 나무 염주 — 손가락 사이에 걸린 염주를 직접 끌어 굴린다(또는 저절로 굴리기).
// 한 알이 손가락을 지날 때마다 '딸깍' 나무 소리와 함께 수가 올라간다. 공간 속 내 아바타도 같은 염주를 손에 쥐고 굴린다.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { playChime, playWood } from '../lib/sound';

const TOTAL = 108, R = 1.55;
const STEP = (Math.PI * 2) / TOTAL;

function woodTexture(seed: number) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d')!;
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#9b6636'; g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 1) {
    const w = Math.sin(y * 0.35 + rnd() * 0.6) * 0.5 + 0.5;
    g.fillStyle = `rgba(${70 + w * 40},${40 + w * 22},${18 + w * 10},${0.25 + rnd() * 0.25})`; g.fillRect(0, y, 128, 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function Mala({ angle }: { angle: React.MutableRefObject<number> }) {
  const ring = useRef<THREE.Group>(null);
  const mats = useMemo(() => [11, 23, 37].map((sd, i) => new THREE.MeshPhysicalMaterial({ map: woodTexture(sd), color: ['#ffffff', '#f0dcc6', '#e6cbb0'][i], roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 })), []);
  const geo = useMemo(() => new THREE.SphereGeometry(0.068, 20, 14), []);
  useFrame(() => { if (ring.current) ring.current.rotation.z = angle.current; });
  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efc3a3', roughness: 0.6 }), []);
  return (
    <group rotation={[0.38, 0, 0]}>
      <group ref={ring}>
        {Array.from({ length: TOTAL }, (_, i) => {
          const a = Math.PI / 2 + i * STEP;
          return <mesh key={i} position={[Math.cos(a) * R, Math.sin(a) * R, 0]} rotation={[0, 0, a]} geometry={geo} material={mats[(i * 5) % 3]} />;
        })}
        {/* 모주(큰 알)와 술 */}
        <group position={[0, -R - 0.02, 0]}>
          <mesh><sphereGeometry args={[0.11, 24, 16]} /><meshPhysicalMaterial color="#5a3620" roughness={0.35} clearcoat={0.7} /></mesh>
          <mesh position={[0, -0.26, 0]}><coneGeometry args={[0.07, 0.36, 12]} /><meshStandardMaterial color="#a8323a" roughness={0.9} /></mesh>
        </group>
        <mesh><torusGeometry args={[R, 0.006, 4, 200]} /><meshStandardMaterial color="#5b3a22" /></mesh>
      </group>
      {/* 염주를 쥔 손(엄지·검지) — 맨 위에서 알을 넘긴다 */}
      <group position={[0, R + 0.02, 0.06]}>
        <mesh position={[-0.13, 0.05, 0.08]} rotation={[0.2, 0, -1.1]} material={skin}><capsuleGeometry args={[0.06, 0.26, 8, 16]} /></mesh>
        <mesh position={[0.1, 0.1, -0.05]} rotation={[-0.2, 0, 1.3]} material={skin}><capsuleGeometry args={[0.055, 0.34, 8, 16]} /></mesh>
        <mesh position={[0.32, 0.22, -0.05]} scale={[1.3, 0.9, 0.6]} material={skin}><sphereGeometry args={[0.18, 20, 14]} /></mesh>
      </group>
    </group>
  );
}

export function BeadsMala() {
  const angle = useRef(0), vel = useRef(0), passed = useRef(0);
  const [count, setCount] = useState(0);
  const [auto, setAuto] = useState(false);
  const autoRef = useRef(false); autoRef.current = auto;
  const drag = useRef<{ a: number; t: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const advance = (d: number) => {
    angle.current += d;
    // 시계 방향(음의 회전)으로 굴릴 때 알을 센다
    const n = Math.floor(-angle.current / STEP);
    if (n > passed.current) {
      const add = n - passed.current; passed.current = n;
      playWood(1500 + Math.random() * 200, 0.04);
      setCount((c) => { const v = c + add; if (Math.floor(v / TOTAL) > Math.floor(c / TOTAL)) playChime('bell'); return v; });
    }
  };
  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!drag.current) {
        if (autoRef.current) vel.current += (-0.55 - vel.current) * Math.min(1, dt * 3);
        else vel.current *= Math.pow(0.08, dt);
        if (Math.abs(vel.current) > 0.002) advance(vel.current * dt);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line
  const polar = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return Math.atan2(-(e.clientY - (r.top + r.height * 0.52)), e.clientX - (r.left + r.width / 2));
  };
  return (
    <div style={{ textAlign: 'center' }}>
      <h3>108 염주</h3>
      <p className="hint">염주를 손가락으로 잡고 <strong>오른쪽(시계 방향)으로 끌어</strong> 굴려 보세요. 맨 위 손가락을 지나는 알마다 하나씩 세어져요.</p>
      <div ref={box} className="mala-stage" role="slider" tabIndex={0} aria-label="염주 굴리기" aria-valuemin={0} aria-valuemax={TOTAL} aria-valuenow={count % TOTAL}
        onKeyDown={(e) => { if (['ArrowRight', 'ArrowDown', ' '].includes(e.key)) { e.preventDefault(); advance(-STEP * 1.01); } }}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { a: polar(e), t: performance.now() }; vel.current = 0; }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const a = polar(e); let d = a - drag.current.a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
          const now = performance.now(), dt = Math.max(0.008, (now - drag.current.t) / 1000);
          drag.current = { a, t: now }; vel.current = d / dt; advance(d);
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <Canvas camera={{ position: [0, 0.2, 4.6], fov: 45 }} dpr={[1, 1.6]} gl={{ antialias: true }}>
          <Environment files="/hdri/lobby.exr" />
          <ambientLight intensity={0.4} />
          <directionalLight position={[2, 3, 4]} intensity={1.6} />
          <Mala angle={angle} />
        </Canvas>
        <div className="mala-count"><div className="deco" style={{ fontSize: '2rem' }}>{count % TOTAL}</div><div className="hint">/ {TOTAL} · {Math.floor(count / TOTAL)}바퀴</div></div>
      </div>
      <label className="check" style={{ justifyContent: 'center' }}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> 저절로 천천히 굴리기</label>
      <p className="faint" style={{ fontSize: '.78rem', marginTop: 10 }}>108은 흔히 “백팔번뇌”를 상징한다고 설명됩니다. 종단·전통마다 염주 사용법이 다를 수 있어요. 공간 속 내 아바타도 손에 염주를 쥐고 굴리고 있어요.</p>
    </div>
  );
}
