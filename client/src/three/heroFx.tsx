// 홈 히어로 연출 효과 — 성운 하늘·오로라·빛줄기·마법 입자 나선·천체의(아스트롤라베) 다이얼·유성·폭포.
// 전부 셰이더/캔버스로 직접 만든 효과입니다(외부 이미지·모델 없음). 무거운 후처리 없이 GPU에서 가볍게 돌도록 설계.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const NOISE = /* glsl */ `
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 3.1; a *= 0.5; } return v; }
`;

/** 성운 하늘 — 그라데이션 위에 천천히 흐르는 성운 구름과 은하수 띠 */
export function NebulaSky({ radius = 400 }: { radius?: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `
      varying vec3 vDir; uniform float uTime;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 top = vec3(0.055, 0.04, 0.2), mid = vec3(0.33, 0.22, 0.66), low = vec3(0.93, 0.66, 0.86);
        vec3 col = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.7, h)) : mix(mid, low, smoothstep(0.02, -0.3, h));
        col = mix(col, low, smoothstep(0.22, 0.0, h) * 0.55);
        float n = fbm(d * 2.4 + vec3(uTime * 0.006, 0.0, uTime * 0.004));
        float n2 = fbm(d * 5.0 - vec3(0.0, uTime * 0.005, 0.0));
        vec3 neb = mix(vec3(1.0, 0.45, 0.78), vec3(0.42, 0.72, 1.0), smoothstep(0.3, 0.7, n2));
        neb = mix(neb, vec3(0.55, 1.0, 0.9), smoothstep(0.62, 0.8, n2) * 0.5);
        float mask = smoothstep(0.42, 0.82, n) * smoothstep(-0.05, 0.3, h) * (1.0 - smoothstep(0.75, 1.0, h));
        col += neb * mask * 0.6;
        float band = exp(-pow((d.y - 0.42 + 0.28 * d.x) * 4.0, 2.0));
        col += vec3(0.92, 0.84, 1.0) * band * smoothstep(0.35, 0.9, fbm(d * 9.0)) * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }), []);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  return <mesh material={mat} renderOrder={-10}><sphereGeometry args={[radius, 48, 32]} /></mesh>;
}

/** 오로라 커튼 — 호를 따라 늘어선 띠, 세로 줄무늬가 천천히 일렁인다 */
export function Aurora({ radius = 150, height = 60, y = 14, from = -0.9, to = 0.9, colorA = '#7ef2d6', colorB = '#c99bff', intensity = 0.7, seed = 0 }: { radius?: number; height?: number; y?: number; from?: number; to?: number; colorA?: string; colorB?: string; intensity?: number; seed?: number }) {
  const geo = useMemo(() => {
    const seg = 160, g = new THREE.PlaneGeometry(1, 1, seg, 1);
    const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      const a = -Math.PI / 2 + from + (to - from) * u;
      const r = radius + Math.sin(u * 9 + seed) * 8;
      p.setXYZ(i, Math.cos(a) * r, v * height, Math.sin(a) * r);
    }
    g.computeBoundingSphere();
    return g;
  }, [radius, height, from, to, seed]);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    uniforms: { uTime: { value: seed * 10 }, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) }, uI: { value: intensity } },
    vertexShader: `varying vec2 vUv; uniform float uTime; void main(){ vUv = uv; vec3 p = position; p.y += sin(uv.x * 14.0 + uTime * 0.35) * 3.5 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: NOISE + `
      varying vec2 vUv; uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uI;
      void main(){
        float x = vUv.x, t = uTime;
        float c = 0.5 + 0.5 * sin(x * 70.0 + sin(x * 9.0 + t * 0.3) * 4.0 + t * 0.5);
        c = pow(c, 2.5);
        float n = noise(vec3(x * 14.0, t * 0.12, 0.0));
        float a = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.3, 1.0, vUv.y));
        a *= (0.25 + 0.75 * c) * (0.35 + 0.9 * n) * smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.88, 1.0, x));
        vec3 col = mix(uA, uB, smoothstep(0.1, 0.8, vUv.y));
        gl_FragColor = vec4(col * a * uI, a * uI);
      }`,
  }), [colorA, colorB, intensity, seed]);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  return <mesh geometry={geo} material={mat} position={[0, y, 0]} renderOrder={-5} />;
}

/** 달빛 빛줄기 — 끝으로 갈수록 사라지는 원뿔 몇 개 */
export function GodRays({ from, to, count = 5, color = '#ffe9fb', opacity = 0.1 }: { from: [number, number, number]; to: [number, number, number]; count?: number; color?: string; opacity?: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    uniforms: { uC: { value: new THREE.Color(color) }, uO: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uC; uniform float uO; uniform float uTime;
      void main(){ float along = vUv.y; float side = sin(vUv.x * 3.14159 * 2.0 * 3.0 + uTime * 0.2) * 0.5 + 0.5;
        float a = pow(along, 1.6) * (0.4 + 0.6 * side) * uO; gl_FragColor = vec4(uC * a, a); }`,
  }), [color, opacity]);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  const rays = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    return Array.from({ length: count }, (_, i) => {
      const end = b.clone().add(new THREE.Vector3((i - (count - 1) / 2) * 9, (i % 2) * 6 - 3, (i % 3) * 4));
      const dir = end.clone().sub(a), len = dir.length();
      const mid = a.clone().add(dir.clone().multiplyScalar(0.5));
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
      return { mid, q, len, r: 3 + (i % 3) * 2.5 };
    });
  }, [from, to, count]);
  return <>{rays.map((r, i) => <mesh key={i} position={r.mid} quaternion={r.q} material={mat} renderOrder={-4}><cylinderGeometry args={[1.2, r.r * 2.2, r.len, 24, 1, true]} /></mesh>)}</>;
}

/** 궁전을 감싸며 솟아오르는 빛 입자 나선 */
export function MagicSpiral({ count = 1400, radius = 13, height = 34, y = -6, colors = ['#ffd9f3', '#bfe3ff', '#c9f3ea', '#fff1c9'] }: { count?: number; radius?: number; height?: number; y?: number; colors?: string[] }) {
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(count * 4), col = new Float32Array(count * 3), pos = new Float32Array(count * 3);
    const pal = colors.map((c) => new THREE.Color(c));
    let s = 11; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < count; i++) {
      seed.set([r(), 0.6 + r() * 0.8, r() < 0.5 ? 0 : 1, r()], i * 4);
      const c = pal[i % pal.length]; col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), radius * 2 + height);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uR: { value: radius }, uH: { value: height }, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `attribute vec4 aSeed; attribute vec3 aCol; uniform float uTime; uniform float uR; uniform float uH; uniform float uPx; varying vec3 vCol; varying float vFade;
        void main(){
          float f = fract(aSeed.x + uTime * 0.018 * aSeed.y);
          float strand = aSeed.z * 3.14159;
          float ang = f * 9.0 + strand + uTime * 0.15;
          float r = uR * (1.05 - f * 0.55) + sin(aSeed.w * 40.0 + uTime) * 0.7;
          vec3 p = vec3(cos(ang) * r, f * uH + sin(aSeed.w * 20.0) * 0.8, sin(ang) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vFade = smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.75, 1.0, f));
          vCol = aCol;
          gl_PointSize = (0.6 + aSeed.w * 1.8) * uPx * (220.0 / -mv.z);
        }`,
      fragmentShader: `varying vec3 vCol; varying float vFade; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); a = a * a * vFade; gl_FragColor = vec4(vCol * a * 1.6, a); }`,
    });
    return { geo: g, mat: m };
  }, [count, radius, height, colors]);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  return <points geometry={geo} material={mat} position={[0, y, 0]} />;
}

/** 천체의(아스트롤라베) 다이얼 — 금빛 눈금·로마숫자·별자리 점을 캔버스로 그려 투명 원판에 */
export function dialTexture(seed: number, numerals: boolean) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, m = S / 2;
  g.translate(m, m);
  const gold = 'rgba(255,206,130,', pink = 'rgba(255,170,225,';
  const ring = (r: number, w: number, a: number, col = gold) => { g.strokeStyle = col + a + ')'; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  ring(500, 5, 0.95); ring(486, 1.5, 0.7); ring(420, 2, 0.8); ring(330, 1.2, 0.55, pink); ring(250, 2.5, 0.7);
  for (let i = 0; i < 360; i += 2) {
    const a = (i / 180) * Math.PI, long = i % 30 === 0, mid = i % 10 === 0;
    const r0 = 486, r1 = long ? 440 : mid ? 458 : 472;
    g.strokeStyle = gold + (long ? 0.95 : 0.6) + ')'; g.lineWidth = long ? 3 : 1.3;
    g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
  }
  if (numerals) {
    const N = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    g.fillStyle = gold + '0.95)'; g.font = '600 40px "Cormorant Garamond", "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    N.forEach((t, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2 + Math.PI / 12; g.save(); g.rotate(a + Math.PI / 2); g.fillText(t, 0, -380); g.restore(); });
  }
  // 별자리 점과 선
  let s = seed; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let k = 0; k < 12; k++) {
    const base = (k / 12) * Math.PI * 2;
    const pts = Array.from({ length: 3 + Math.floor(r() * 3) }, () => { const a = base + r() * 0.42, rr = 270 + r() * 50; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
    g.strokeStyle = pink + '0.45)'; g.lineWidth = 1.2; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    pts.forEach(([x, y]) => { const grd = g.createRadialGradient(x, y, 0, x, y, 9); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,220,245,0)'); g.fillStyle = grd; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); });
  }
  // 가운데 별 무늬
  g.strokeStyle = gold + '0.5)'; g.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); g.lineTo(Math.cos(a) * 240, Math.sin(a) * 240); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function Astrolabe({ radius = 19, position = [0, 12, 0] as [number, number, number] }: { radius?: number; position?: [number, number, number] }) {
  const a = useRef<THREE.Mesh>(null), b = useRef<THREE.Mesh>(null), c = useRef<THREE.Group>(null);
  const [t1, t2] = useMemo(() => [dialTexture(5, true), dialTexture(17, false)], []);
  const m1 = useMemo(() => new THREE.MeshBasicMaterial({ map: t1, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.62 }), [t1]);
  const m2 = useMemo(() => new THREE.MeshBasicMaterial({ map: t2, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.38 }), [t2]);
  useFrame((_, dt) => {
    if (a.current) a.current.rotation.z += dt * 0.035;
    if (b.current) b.current.rotation.z -= dt * 0.05;
    if (c.current) c.current.rotation.y += dt * 0.06;
  });
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3d29a', metalness: 0.9, roughness: 0.22, emissive: '#c99a4a', emissiveIntensity: 0.55 }), []);
  return (
    <group position={position}>
      <group rotation={[-1.32, 0, 0.12]}><mesh ref={a} material={m1}><planeGeometry args={[radius * 2.2, radius * 2.2]} /></mesh></group>
      <group rotation={[-1.05, 0.5, -0.35]}><mesh ref={b} material={m2}><planeGeometry args={[radius * 1.7, radius * 1.7]} /></mesh></group>
      <group ref={c}>
        <mesh rotation={[0.35, 0, 0.5]} material={gold}><torusGeometry args={[radius * 0.86, 0.09, 8, 160]} /></mesh>
        <mesh rotation={[1.2, 0.4, 0]} material={gold}><torusGeometry args={[radius * 0.74, 0.07, 8, 160]} /></mesh>
        {Array.from({ length: 5 }, (_, i) => { const ang = (i / 5) * Math.PI * 2; return <mesh key={i} position={[Math.cos(ang) * radius * 0.86 * Math.cos(0.5), Math.sin(ang) * radius * 0.86 * 0.6, Math.sin(ang) * radius * 0.86 * 0.8]}><sphereGeometry args={[Math.max(0.12, radius * 0.02), 16, 12]} /><meshBasicMaterial color={['#ffd9f3', '#bfe3ff', '#c9f3ea', '#fff1c9', '#e6dbff'][i]} toneMapped={false} /></mesh>; })}
      </group>
    </group>
  );
}

/** 이따금 하늘을 가로지르는 유성 */
export function ShootingStars({ count = 3 }: { count?: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const state = useMemo(() => Array.from({ length: count }, (_, i) => ({ t: -i * 3.3 - 1, dur: 1.6 + i * 0.3, from: new THREE.Vector3(), dir: new THREE.Vector3() })), [count]);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uA; void main(){ float a = pow(vUv.x, 3.0) * (1.0 - abs(vUv.y - 0.5) * 2.0); gl_FragColor = vec4(vec3(1.0, 0.93, 1.0) * a * uA, a * uA); }`,
  }), []);
  const reset = (s: (typeof state)[number]) => {
    s.from.set(-120 + Math.random() * 200, 70 + Math.random() * 50, -180 - Math.random() * 40);
    s.dir.set(1, -0.42 - Math.random() * 0.25, 0.1).normalize();
  };
  useFrame((_, dt) => {
    state.forEach((s, i) => {
      const m = refs.current[i]; if (!m) return;
      s.t += dt;
      if (s.t > s.dur + 5 + i * 2) { s.t = 0; reset(s); }
      const k = s.t / s.dur;
      m.visible = k >= 0 && k <= 1 && s.from.lengthSq() > 0;
      if (!m.visible) return;
      const p = s.from.clone().addScaledVector(s.dir, k * 140);
      m.position.copy(p);
      m.rotation.z = Math.atan2(s.dir.y, s.dir.x);
      const sc = Math.sin(k * Math.PI);
      m.scale.set(26 * sc + 0.01, 0.5, 1);
    });
  });
  return <>{state.map((_, i) => <mesh key={i} ref={(el) => { refs.current[i] = el; }} material={mat} visible={false}><planeGeometry args={[1, 1]} /></mesh>)}</>;
}

/** 섬 가장자리에서 흘러내리는 빛의 폭포 */
export function LightFall({ position, rotationY = 0, width = 1.8, length = 14, color = '#d9f6f0' }: { position: [number, number, number]; rotationY?: number; width?: number; length?: number; color?: string }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: { value: Math.random() * 10 }, uC: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uC;
      void main(){ float s = 0.5 + 0.5 * sin(vUv.x * 40.0 + sin(vUv.y * 6.0) * 2.0); float flow = 0.5 + 0.5 * sin(vUv.y * 30.0 + uTime * 6.0 + vUv.x * 12.0);
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x); float fade = smoothstep(0.0, 0.6, vUv.y);
        float a = (0.25 + 0.5 * s * flow) * edge * fade * 0.8; gl_FragColor = vec4(uC * a, a); }`,
  }), [color]);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  return <mesh position={position} rotation={[0, rotationY, 0]} material={mat}><planeGeometry args={[width, length]} /></mesh>;
}
