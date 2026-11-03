// 벚꽃 나무 — 곡선 가지(튜브)와 수천 개의 꽃송이(인스턴스 1회 그리기). 히어로·관문 그림에서 함께 쓴다.
import { useMemo } from 'react';
import * as THREE from 'three';

type V3 = [number, number, number];
const rnd = (seed: number) => { let s = seed; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

export function SakuraTree({ position = [0, 0, 0] as V3, scale = 1, seed = 3, colors = ['#ffd1e8', '#ffb3d6', '#fbe3f3', '#f7c6e2', '#ffffff'], per = 40, depth = 5 }: { position?: V3; scale?: number; seed?: number; colors?: string[]; per?: number; depth?: number }) {
  const { branches, blossoms } = useMemo(() => {
    const r = rnd(seed);
    const branches: THREE.BufferGeometry[] = [];
    const tips: THREE.Vector3[] = [];
    const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
      const end = start.clone().addScaledVector(dir, len);
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * len * 0.3, 0, (r() - 0.5) * len * 0.3));
      branches.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, mid, end), 8, rad, 7, false));
      branches.push(new THREE.SphereGeometry(rad, 8, 6).translate(end.x, end.y, end.z));
      if (depth === 0) { tips.push(end); return; }
      const n = depth > 2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const nd = dir.clone().add(new THREE.Vector3((r() - 0.5) * 2.3, 0.05 + r() * 0.3, (r() - 0.5) * 2.3)).normalize();
        grow(end, nd, len * (0.78 + r() * 0.14), rad * 0.64, depth - 1);
      }
      if (depth <= 2) tips.push(end);
    };
    grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 2.2, 0.48, depth);
    const pal = colors.map((c) => new THREE.Color(c));
    const count = tips.length * per;
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: '#ff9fd0', emissiveIntensity: 0.32, flatShading: true }), count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    let k = 0;
    for (const t of tips) for (let i = 0; i < per; i++) {
      const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rr = Math.cbrt(r()) * 1.15;
      p.set(t.x + Math.sin(v) * Math.cos(u) * rr * 1.2, t.y + Math.cos(v) * rr * 0.7 + 0.2, t.z + Math.sin(v) * Math.sin(u) * rr * 1.2);
      const s = 0.07 + r() * 0.1; sc.set(s, s, s);
      q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
      im.setMatrixAt(k, m.compose(p, q, sc)); im.setColorAt(k, pal[Math.floor(r() * pal.length)]); k++;
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return { branches, blossoms: im };
  }, [seed, colors, per, depth]);
  const bark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a3150', roughness: 0.9 }), []);
  return (
    <group position={position} scale={scale}>
      {branches.map((g, i) => <mesh key={i} geometry={g} material={bark} />)}
      <primitive object={blossoms} />
    </group>
  );
}

