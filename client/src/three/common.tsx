// 여러 3D 장면에서 공유하는 절차적(직접 생성) 요소 — 외부 3D 에셋 없이 기본 도형·셰이더로 구성.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export const PALETTE = { lilac: '#9274CF', pink: '#EEB7DA', blue: '#8CA8EE', mint: '#9EDDD3', night: '#292543', pearl: '#F4ECFF', gold: '#F3DCA2' };

export function SkyDome({ top = '#120e2c', mid = '#5b45a6', bottom = '#e9b5d6', radius = 260 }: { top?: string; mid?: string; bottom?: string; radius?: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.75, h)) : mix(bottom, mid, smoothstep(-0.25, 0.08, h));
      float band = exp(-pow((h-0.02)*7.0, 2.0)); c += vec3(0.25,0.12,0.22) * band * 0.6; gl_FragColor = vec4(c, 1.0); }`,
  }), [top, mid, bottom]);
  return <mesh material={mat} renderOrder={-10}><sphereGeometry args={[radius, 48, 24]} /></mesh>;
}

export function TwinkleStars({ count = 2200, radius = 180, minY = -0.05 }: { count?: number; radius?: number; minY?: number }) {
  const ref = useRef<THREE.ShaderMaterial>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), ph = new Float32Array(count), sz = new Float32Array(count);
    const pal = ['#ffffff', '#ffffff', '#ffffff', '#F7D3EA', '#CFDCFF', '#C9F3EA', '#E6DBFF', '#FFF1C9'].map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      let v: THREE.Vector3;
      do { v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      if (v.y < minY) v.y = Math.abs(v.y) + minY;
      v.normalize().multiplyScalar(radius);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = pal[(Math.random() * pal.length) | 0];
      col.set([c.r, c.g, c.b], i * 3);
      ph[i] = Math.random() * 6.28;
      sz[i] = Math.random() < 0.06 ? 3.2 + Math.random() * 2.5 : 0.8 + Math.random() * 1.6;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    return g;
  }, [count, radius, minY]);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { t: { value: 0 }, pr: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: `attribute float phase; attribute float size; varying vec3 vC; varying float vA; uniform float t; uniform float pr;
      void main(){ vC = color; vA = 0.45 + 0.55 * sin(t * (0.6 + fract(phase) * 1.8) + phase); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * pr * 1.6; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p); float core = smoothstep(0.5, 0.0, d); float cross = max(0.0, 1.0 - abs(p.x)*14.0) * max(0.0, 1.0 - abs(p.y)*2.2) + max(0.0, 1.0 - abs(p.y)*14.0) * max(0.0, 1.0 - abs(p.x)*2.2);
      float a = (pow(core, 2.2) + cross * 0.35) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * 1.3, a); }`,
  }), []);
  useFrame((_, dt) => { if (ref.current) ref.current.uniforms.t.value += dt; });
  return <points geometry={geo}><primitive object={mat} ref={ref} attach="material" /></points>;
}

/** 부드러운 원형 그라데이션 텍스처(구름·빛무리용) */
export function useSoftTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, inner); grad.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.5)')); grad.addColorStop(1, outer);
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [inner, outer]);
}

export function CloudSea({ count = 40, y = -6, spread = 70, colors = [PALETTE.pink, PALETTE.lilac, PALETTE.blue, '#ffffff'] }: { count?: number; y?: number; spread?: number; colors?: string[] }) {
  const tex = useSoftTexture();
  const group = useRef<THREE.Group>(null);
  const items = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: (Math.random() - 0.5) * spread * 2, z: (Math.random() - 0.5) * spread - 10, y: y + Math.random() * 4,
    s: 12 + Math.random() * 20, c: colors[i % colors.length], o: 0.32 + Math.random() * 0.3, sp: 0.2 + Math.random() * 0.4,
  })), [count, spread, y, colors]);
  useFrame((_, dt) => {
    group.current?.children.forEach((c, i) => {
      c.position.x += items[i].sp * dt;
      if (c.position.x > spread) c.position.x = -spread;
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <sprite key={i} position={[it.x, it.y, it.z]} scale={[it.s * 1.8, it.s * 0.8, 1]}>
          <spriteMaterial map={tex} color={it.c} transparent opacity={it.o} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function CrescentMoon({ position = [-40, 34, -110] as [number, number, number], size = 16 }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const halo = g.createRadialGradient(128, 128, 30, 128, 128, 128);
    halo.addColorStop(0, 'rgba(255,235,248,0.55)'); halo.addColorStop(1, 'rgba(255,235,248,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 256, 256);
    g.save();
    g.beginPath(); g.arc(128, 128, 54, 0, Math.PI * 2); g.closePath(); g.clip();
    const body = g.createRadialGradient(110, 110, 4, 128, 128, 60);
    body.addColorStop(0, '#ffffff'); body.addColorStop(1, '#f7d3ea');
    g.fillStyle = body; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(152, 112, 50, 0, Math.PI * 2); g.fill();
    g.restore();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return <sprite position={position} scale={[size, size, 1]}><spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} /></sprite>;
}

export function GlowOrb({ color = PALETTE.pink, size = 4, position = [0, 0, 0] as [number, number, number], opacity = 0.8 }) {
  const tex = useSoftTexture();
  return <sprite position={position} scale={[size, size, 1]}><spriteMaterial map={tex} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></sprite>;
}

export function pearlMaterial(color = PALETTE.pearl) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.2, iridescence: 0.7, iridescenceIOR: 1.4, sheen: 0.6, sheenColor: new THREE.Color(PALETTE.pink) });
}

export function BlossomTree({ position = [0, 0, 0] as [number, number, number], scale = 1, color = PALETTE.pink, glow = 0.35 }) {
  const blobs = useMemo(() => Array.from({ length: 14 }, () => ({
    p: [(Math.random() - 0.5) * 3.4, 3.2 + Math.random() * 2.2, (Math.random() - 0.5) * 3.4] as [number, number, number], r: 0.8 + Math.random() * 0.8,
  })), []);
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.6, 0]} castShadow><cylinderGeometry args={[0.18, 0.32, 3.4, 8]} /><meshStandardMaterial color="#6d5374" roughness={0.9} /></mesh>
      {blobs.map((b, i) => (
        <mesh key={i} position={b.p}><icosahedronGeometry args={[b.r, 1]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.6} flatShading /></mesh>
      ))}
    </group>
  );
}
