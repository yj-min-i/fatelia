// 신앙의 공간(대형) — 사찰 대웅전·예배당·대성당을 실제 건물 크기로 다시 지었다.
// 사람(약 1.7m)이 작게 느껴지는 층고, 수십 개의 방석·장의자, 실사 질감(나뭇결·돌 이음새·기와 골의 노멀맵), HDRI 반사광.
// 종교 인물(불상·예수상·성모상)은 직접 재현하지 않고 빛·꽃·연화대·십자가 같은 상징으로만 표현했다.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Sparkles, Environment } from '@react-three/drei';
import { TwinkleStars, GlowOrb, CrescentMoon } from '../common';
import { NebulaSky } from '../heroFx';
import { SakuraTree } from '../sakura';
import { Lantern, Candle, WishTags } from './props';
import { Cutaway, Box, LampPost, Lotus, LotusThrone, StonePagoda, StoneLantern, BellPavilion, PointedArch, LightShaft } from './sanctuary';
import { dancheongBand, dancheongCeiling, latticeDoor, gothicGlass, roseWindow } from './textures';
import { woodPBR, stonePBR, marblePBR, plasterPBR, roofTilePBR, pavingPBR, grassPBR, carpetPBR, pbrMaterial } from './pbr';
import { T, C, K } from './sanctuaryLayout';
import { Signboard, StageLights } from './figures';
import { sceneActivity } from './npcs';
import type { PublicWish } from './useWorldSocket';

type V3 = [number, number, number];
interface SceneProps { lights: Set<string>; wishes: PublicWish[]; high: boolean }
const RED = '#9e3b36', GOLD = '#e8c27a';

// ── 공통 ───────────────────────────────────────────────
interface Xf { p: V3; r?: V3; s?: V3 }
/** 같은 모양을 한 번에 여러 개(장의자·방석·기둥) */
function Inst({ geo, mat, items, shadow }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Xf[]; shadow?: boolean }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const o = new THREE.Object3D();
    items.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(...(it.r || [0, 0, 0])); o.scale.set(...(it.s || [1, 1, 1])); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.castShadow = !!shadow; m.receiveShadow = true;
    return m;
  }, [geo, mat, items, shadow]);
  return <primitive object={mesh} />;
}

/** 한옥 팔작·우진각 느낌의 곡선 지붕: 처마가 오목하게 휘고 네 귀가 들린다(기와 질감) */
function HanokRoof({ w, d, h, position, color = '#3a4058', lift = 1.4 }: { w: number; d: number; h: number; position: V3; color?: string; lift?: number }) {
  const { top, under } = useMemo(() => {
    const nx = 72, nz = 48;
    const mk = (offset: number) => {
      const g = new THREE.PlaneGeometry(w, d, nx, nz);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const ax = Math.abs(x) / (w / 2), az = Math.abs(z) / (d / 2);
        // 용마루는 x방향, 지붕면은 앞뒤·양옆으로 흘러내림(우진각)
        const fz = 1 - az, fx = ((w / 2) - Math.abs(x)) / (d / 2);
        const f = Math.max(0, Math.min(fz, fx, 1));
        let y = h * Math.pow(f, 1.55);                 // 오목한 곡면
        y += lift * Math.pow(Math.max(ax, az), 6) * (0.4 + 0.6 * Math.pow(Math.min(ax, az), 2)); // 처마 끝·귀솟음
        p.setY(i, y + offset);
      }
      g.computeVertexNormals();
      return g;
    };
    return { top: mk(0), under: mk(-0.45) };
  }, [w, d, h, lift]);
  const tile = useMemo(() => pbrMaterial(roofTilePBR(color), [w / 2.2, d / 1.4], { side: THREE.DoubleSide, roughness: 0.75 }), [w, d, color]);
  const soffit = useMemo(() => new THREE.MeshStandardMaterial({ map: dancheongCeiling([Math.round(w / 3), Math.round(d / 3)]), side: THREE.DoubleSide, roughness: 0.85 }), [w, d]);
  return (
    <group position={position}>
      <mesh geometry={top} material={tile} castShadow receiveShadow />
      <mesh geometry={under} material={soffit} />
      <mesh position={[0, h + 0.25, 0]}><boxGeometry args={[Math.max(0.5, w - d) + 1.2, 0.7, 1.0]} /><meshStandardMaterial color="#2a2f44" roughness={0.6} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * ((w - d) / 2 + 0.6), h + 0.6, 0]}><sphereGeometry args={[0.55, 16, 12]} /><meshStandardMaterial color="#2a2f44" /></mesh>)}
    </group>
  );
}

function Mountains2({ r0 = 150 }) {
  const items = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.1, r = r0 + (i % 4) * 22;
    return { p: [Math.cos(a) * r, 0, Math.sin(a) * r] as V3, h: 40 + ((i * 37) % 44), w: 50 + ((i * 53) % 40) };
  }), [r0]);
  const mat = useMemo(() => pbrMaterial(grassPBR('#28304a', 21), [6, 3], { color: '#5a5f86', roughness: 1 }), []);
  return <>{items.map((m, i) => <mesh key={i} position={[m.p[0], m.h / 2 - 3, m.p[2]]} material={mat}><coneGeometry args={[m.w, m.h, 9, 4]} /></mesh>)}</>;
}

function SkyAndLight({ hdri = 'night', env = 0.45, moon = [-60, 70, -180] as V3, stars = 1800 }) {
  return (
    <>
      <NebulaSky radius={600} />
      <TwinkleStars count={stars} radius={420} />
      <CrescentMoon position={moon} size={34} />
      <Environment files={`/hdri/${hdri}.exr`} environmentIntensity={env} />
    </>
  );
}

// ══════════════════════════════════════════════════════
// 사찰
// ══════════════════════════════════════════════════════
function GrandHall({ high }: { high: boolean }) {
  const H = T.hall;
  const cx = (H.x0 + H.x1) / 2, cz = (H.z0 + H.z1) / 2, W = H.x1 - H.x0, D = H.z1 - H.z0;
  const floor = useMemo(() => pbrMaterial(woodPBR('#7d5236', 31), [W / 4, D / 4]), [W, D]);
  const plaster = useMemo(() => pbrMaterial(plasterPBR('#efe2d0', 32), [W / 6, H.h / 6]), [W, H.h]);
  const plasterIn = useMemo(() => pbrMaterial(plasterPBR('#e8d6bf', 33), [W / 6, H.h / 6], { side: THREE.DoubleSide }), [W, H.h]);
  const band = useMemo(() => new THREE.MeshStandardMaterial({ map: dancheongBand(), roughness: 0.7 }), []);
  const ceil = useMemo(() => new THREE.MeshStandardMaterial({ map: dancheongCeiling([10, 8]), roughness: 0.85, side: THREE.DoubleSide }), []);
  const door = useMemo(() => { const t = latticeDoor(true); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffcf91', emissiveIntensity: 0.25, roughness: 0.8 }); }, []);
  const redWood = useMemo(() => pbrMaterial(woodPBR('#8e3a33', 34), [1, 3], { roughness: 0.55 }), []);
  const stone = useMemo(() => pbrMaterial(stonePBR('#c9c1d3', 35, 6, 3), [8, 1]), []);
  const colGeo = useMemo(() => new THREE.CylinderGeometry(0.42, 0.48, 9.2, 20), []);
  const bays = T.bays;
  const outerCols: Xf[] = useMemo(() => [
    ...bays.map((x) => ({ p: [x, 4.6, H.z1 + 0.6] as V3 })),
    ...bays.map((x) => ({ p: [x, 4.6, H.z0 - 0.6] as V3 })),
    ...[-24.5, -19, -13.5].flatMap((z) => [{ p: [H.x0 - 0.6, 4.6, z] as V3 }, { p: [H.x1 + 0.6, 4.6, z] as V3 }]),
  ], [bays, H]);
  const cushionGeo = useMemo(() => new THREE.CylinderGeometry(0.42, 0.46, 0.14, 24), []);
  const cushionMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#6a3a64', roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#e7b8e0') }), []);
  const lanternColors = ['#FF9CB4', '#FFD6A5', '#9EDDD3', '#8CA8EE', '#F7D3EA', '#C9B8FF', '#FFE08A'];
  const hanging = useMemo(() => { const out: { p: V3; c: string }[] = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) out.push({ p: [-10.5 + c * 3, 7.6 - ((r + c) % 2) * 0.5, -11.5 - r * 3.4], c: lanternColors[(r * 8 + c) % lanternColors.length] }); return out; }, []); // eslint-disable-line
  return (
    <group>
      {/* 기단 테두리 */}
      <mesh position={[cx, 0.03, cz]} material={stone}><boxGeometry args={[W + 3, 0.06, D + 3]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.065, cz]} material={floor} receiveShadow><planeGeometry args={[W, D]} /></mesh>
      {/* 벽 */}
      <mesh position={[cx, H.h / 2, H.z0 - 0.25]} material={plaster}><boxGeometry args={[W + 1, H.h, 0.5]} /></mesh>
      {[H.x0 - 0.25, H.x1 + 0.25].map((x) => <mesh key={x} position={[x, H.h / 2, cz]} material={plaster}><boxGeometry args={[0.5, H.h, D + 1]} /></mesh>)}
      <mesh position={[cx, H.h / 2, H.z0 + 0.01]} material={plasterIn}><planeGeometry args={[W, H.h]} /></mesh>
      {/* 벽의 목재 틀 */}
      {[-12, -6, 0, 6, 12].map((x) => <Box key={x} p={[x, H.h / 2, H.z0 + 0.06]} s={[0.35, H.h, 0.12]} c="#6e3b2a" />)}
      {[3.2, 7.4].map((y) => <Box key={y} p={[cx, y, H.z0 + 0.07]} s={[W, 0.3, 0.12]} c={RED} />)}
      {/* 천장: 단청 우물반자, 가운데는 더 높게 */}
      <mesh position={[cx, H.h, cz]} rotation={[Math.PI / 2, 0, 0]} material={ceil}><planeGeometry args={[W, D]} /></mesh>
      <group position={[0, H.h, -19]}>
        {[[-6, 0, 0.6, 9], [6, 0, 0.6, 9], [0, -4.5, 12, 0.6], [0, 4.5, 12, 0.6]].map(([x, z, sx, sz], i) => <mesh key={i} position={[x, (H.coffer - H.h) / 2, z]} material={band}><boxGeometry args={[sx, H.coffer - H.h, sz]} /></mesh>)}
        <mesh position={[0, H.coffer - H.h, 0]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[12, 9]} /><meshStandardMaterial map={dancheongCeiling([4, 3])} side={THREE.DoubleSide} /></mesh>
      </group>
      {[-24.5, -19, -13.5].map((z) => <mesh key={z} position={[cx, H.h - 0.4, z]} material={band}><boxGeometry args={[W, 0.8, 0.6]} /></mesh>)}
      {/* 안 기둥 */}
      {T.innerCols.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.5, 0]} material={stone}><cylinderGeometry args={[0.85, 0.95, 0.5, 16]} /></mesh>
          <mesh position={[0, H.h / 2, 0]} material={redWood}><cylinderGeometry args={[0.55, 0.6, H.h, 24]} /></mesh>
          <mesh position={[0, H.h - 0.6, 0]} material={band}><boxGeometry args={[1.5, 0.9, 1.5]} /></mesh>
        </group>
      ))}
      {/* 수미단·연화대·광배·닫집 */}
      <group>
        <mesh position={[0, T.altar.h / 2, (T.altar.z0 + T.altar.z1) / 2]}><boxGeometry args={[T.altar.x1 - T.altar.x0, T.altar.h, T.altar.z1 - T.altar.z0]} /><meshPhysicalMaterial color="#7a2f35" roughness={0.45} clearcoat={0.5} /></mesh>
        {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[-9.6 + i * 1.75, T.altar.h / 2, T.altar.z1 + 0.01]}><planeGeometry args={[1.5, 1.0]} /><meshStandardMaterial color="#c9973f" metalness={0.85} roughness={0.3} emissive="#6a4a1a" emissiveIntensity={0.25} /></mesh>)}
        <mesh position={[0, T.altar.h + 0.04, (T.altar.z0 + T.altar.z1) / 2]}><boxGeometry args={[T.altar.x1 - T.altar.x0 + 0.3, 0.08, T.altar.z1 - T.altar.z0 + 0.3]} /><meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.25} /></mesh>
        <LotusThrone position={[0, T.altar.h, -27.6]} scale={2.4} statue />
        <LotusThrone position={[-6.6, T.altar.h, -27.6]} scale={1.7} statue />
        <LotusThrone position={[6.6, T.altar.h, -27.6]} scale={1.7} statue />
        {[-8.5, -4, 4, 8.5].map((x) => <group key={x} position={[x, T.altar.h, -25.4]} scale={1.6}><Candle position={[0, 0, 0]} lit /></group>)}
        <group position={[0, 8.6, -27]}>
          <mesh material={band}><boxGeometry args={[9, 1.2, 4.6]} /></mesh>
          <mesh position={[0, 0.8, 0]}><boxGeometry args={[9.8, 0.3, 5.2]} /><meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.25} /></mesh>
          {[-4, -1.3, 1.3, 4].map((x) => <mesh key={x} position={[x, -0.9, 2.2]}><coneGeometry args={[0.2, 0.7, 6]} /><meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} /></mesh>)}
        </group>
        {/* 공양 탁자와 향 */}
        <group position={[0, 0, -23.6]}>
          <Box p={[0, 0.45, 0]} s={[5, 0.9, 1.2]} c="#5b2e24" />
          {[-1.6, -0.5, 0.6, 1.7].map((x, i) => <group key={x} position={[x, 0.95, 0]}><mesh><cylinderGeometry args={[0.28, 0.18, 0.12, 16]} /><meshStandardMaterial color="#d8c08a" metalness={0.7} roughness={0.3} /></mesh>{Array.from({ length: 5 }, (_, k) => <mesh key={k} position={[Math.cos(k * 1.3) * 0.12, 0.14 + (k % 2) * 0.1, Math.sin(k * 1.3) * 0.12]}><sphereGeometry args={[0.09, 12, 10]} /><meshStandardMaterial color={['#e05a4a', '#f2b33d', '#9bc35a', '#e88a3a'][i]} roughness={0.5} /></mesh>)}</group>)}
          <mesh position={[0, 1.05, 0.3]}><cylinderGeometry args={[0.22, 0.16, 0.25, 16]} /><meshStandardMaterial color="#6b5a3a" metalness={0.75} roughness={0.35} /></mesh>
          <Sparkles count={high ? 30 : 12} scale={[0.5, 3, 0.5]} position={[0, 2.6, 0.3]} size={2.5} speed={0.2} color="#efe6ff" opacity={0.6} />
        </group>
      </group>
      {/* 방석 */}
      <Inst geo={cushionGeo} mat={cushionMat} items={T.cushions.map(([x, z]) => ({ p: [x, 0.14, z] as V3 }))} />
      {/* 매단 연등 */}
      {hanging.map((l, i) => <group key={i} position={l.p}><mesh position={[0, 1.2, 0]}><cylinderGeometry args={[0.01, 0.01, 2.4, 3]} /><meshStandardMaterial color="#5a4636" /></mesh><Lantern position={[0, 0, 0]} lit color={l.c} size={0.42} glow={0.55} /></group>)}
      <pointLight position={[0, 6.5, -16]} intensity={60} distance={26} color="#ffd29a" decay={1.6} />
      <pointLight position={[0, 5, -25]} intensity={50} distance={16} color="#ffcf7a" decay={1.6} />
      <pointLight position={[-10, 5, -14]} intensity={18} distance={14} color="#ffc8a0" />
      <pointLight position={[10, 5, -14]} intensity={18} distance={14} color="#ffc8a0" />
      {/* 정면: 가운데 어간문은 닫고, 양옆 협칸이 출입구 — 안에 들어가면 숨김 */}
      <Cutaway zone="hall">
        {[[-15, -9], [-3, 3], [9, 15]].map(([a, b]) => (
          <group key={a}>
            {[0, 1, 2].map((k) => <mesh key={k} position={[a + ((b - a) * (k + 0.5)) / 3, T.doorH / 2 + 0.3, H.z1 + 0.05]} material={door}><planeGeometry args={[(b - a) / 3 - 0.08, T.doorH]} /></mesh>)}
            <mesh position={[(a + b) / 2, T.doorH / 2 + 0.3, H.z1 - 0.05]} rotation={[0, Math.PI, 0]}><planeGeometry args={[b - a, T.doorH]} /><meshStandardMaterial color="#5b2e24" /></mesh>
          </group>
        ))}
        <mesh position={[cx, (H.h + T.doorH + 0.3) / 2, H.z1]} material={plaster}><boxGeometry args={[W, H.h - T.doorH - 0.3, 0.4]} /></mesh>
        <Box p={[cx, T.doorH + 0.45, H.z1 + 0.22]} s={[W, 0.3, 0.12]} c={RED} />
        <group position={[0, T.doorH + 2.4, H.z1 + 0.35]}>
          <Box p={[0, 0, 0]} s={[5.2, 1.3, 0.18]} c="#1f2a44" />
          <mesh position={[0, 0, 0.1]}><planeGeometry args={[4.7, 0.9]} /><meshStandardMaterial color="#e9c46a" metalness={0.6} roughness={0.3} emissive="#7a5a1a" emissiveIntensity={0.3} /></mesh>
        </group>
      </Cutaway>
      <Inst geo={colGeo} mat={redWood} items={outerCols} shadow />
      {/* 공포·단청 띠 */}
      <mesh position={[cx, 9.9, H.z1 + 0.6]} material={band}><boxGeometry args={[W + 2.4, 1.4, 1]} /></mesh>
      <mesh position={[cx, 9.9, H.z0 - 0.6]} material={band}><boxGeometry args={[W + 2.4, 1.4, 1]} /></mesh>
      {[H.x0 - 0.6, H.x1 + 0.6].map((x) => <mesh key={x} position={[x, 9.9, cz]} material={band}><boxGeometry args={[1, 1.4, D + 2.4]} /></mesh>)}
      <HanokRoof w={W + 12} d={D + 10} h={8.5} position={[cx, 10.5, cz]} />
    </group>
  );
}

export function GrandTempleScene({ lights, wishes, high }: SceneProps) {
  const yard = useMemo(() => pbrMaterial(pavingPBR('#b9b0c6', 41), [22, 22]), []);
  const path = useMemo(() => pbrMaterial(pavingPBR('#d4cbe0', 42), [2, 26]), []);
  const turf = useMemo(() => pbrMaterial(grassPBR('#33503f', 43), [60, 60]), []);
  const wallMat = useMemo(() => pbrMaterial(plasterPBR('#ddd0c0', 44), [1, 1]), []);
  const tileMat = useMemo(() => pbrMaterial(roofTilePBR('#3a4058', 45), [2, 1]), []);
  const segs = useMemo(() => Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2).filter((a) => !(Math.sin(a) > 0.985)), []);
  const lotusPos = useMemo(() => Array.from({ length: 12 }, (_, i) => [-20 + (i % 6) * 8, 6.2 + (i % 2) * 0.4, T.lanternRows[i < 6 ? 0 : 1]] as V3), []);
  const colors = ['#FF9CB4', '#FFD6A5', '#9EDDD3', '#8CA8EE', '#F7D3EA', '#C9B8FF'];
  return (
    <>
      <SkyAndLight hdri="night" env={0.55} />
      <Mountains2 r0={150} />
      <ambientLight intensity={0.35} color="#d8ccff" />
      <hemisphereLight args={['#ffd9c9', '#3d4f7a', 0.55]} />
      <directionalLight position={[-40, 60, 50]} intensity={0.9} color="#e2dcff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} name="ground" material={turf} receiveShadow><circleGeometry args={[220, 64]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 0]} material={yard} receiveShadow><circleGeometry args={[T.yardR + 1.5, 96]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 16]} material={path}><planeGeometry args={[4.4, 52]} /></mesh>
      {/* 담장 */}
      {segs.map((a, i) => (
        <group key={i} position={[Math.cos(a) * (T.yardR + 2.5), 0, Math.sin(a) * (T.yardR + 2.5)]} rotation={[0, -a + Math.PI / 2, 0]}>
          <mesh position={[0, 1.2, 0]} material={wallMat}><boxGeometry args={[4.1, 2.4, 0.7]} /></mesh>
          <mesh position={[0, 2.55, 0]} material={tileMat}><boxGeometry args={[4.3, 0.35, 1.3]} /></mesh>
        </group>
      ))}
      {/* 일주문 */}
      <Cutaway zone="gate">
        <group position={[0, 0, T.gateZ + 3.5]}>
          {[-3.6, 3.6].map((x) => <mesh key={x} position={[x, 3.8, 0]}><cylinderGeometry args={[0.5, 0.55, 7.6, 20]} /><meshStandardMaterial color={RED} roughness={0.55} /></mesh>)}
          <mesh position={[0, 7.8, 0]}><boxGeometry args={[9.5, 1.1, 1.4]} /><meshStandardMaterial map={dancheongBand()} /></mesh>
          <HanokRoof w={13} d={5.5} h={2.6} position={[0, 8.3, 0]} lift={0.8} />
        </group>
      </Cutaway>
      <GrandHall high={high} />
      {T.pagodas.map(([x, z], i) => <group key={i} position={[x, 0, z]} scale={1.8}><StonePagoda position={[0, 0, 0]} /></group>)}
      {T.stoneLanterns.map(([x, z], i) => <group key={i} position={[x, 0, z]} scale={1.7}><StoneLantern position={[0, 0, 0]} /></group>)}
      <group position={[T.bell[0], 0, T.bell[1]]} scale={1.7}><BellPavilion position={[0, 0, 0]} /></group>
      {/* 연등 다는 곳 표지 */}
      <Signboard position={[15.2, 0, 19]} ry={-0.5} title="연등 달기" sub="소원을 적으면 위 연등 줄에 불이 켜져요" />
      {/* 연등 줄(밝힐 수 있음) */}
      {T.lanternRows.map((z) => <mesh key={z} position={[0, 6.9, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 48, 4]} /><meshStandardMaterial color="#4a3c48" /></mesh>)}
      {lotusPos.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.4, 0]}><cylinderGeometry args={[0.01, 0.01, 0.8, 3]} /><meshStandardMaterial color="#4a3c48" /></mesh>
          <Lantern position={[0, 0, 0]} lit={lights.has(`lotus-${i + 1}`)} color={colors[i % colors.length]} size={0.6} />
        </group>
      ))}
      {[[-32, -8], [-33, 22], [31, 14], [28, 31], [-15, 35], [16, 37]].map(([x, z], i) => (
        <SakuraTree key={i} position={[x, 0, z]} scale={1.6} seed={50 + i} per={high ? 30 : 14} depth={high ? 5 : 4} colors={i % 2 ? ['#e8846b', '#f2a65a', '#d9616f', '#f0c674'] : ['#f2b26b', '#e07a5f', '#f6c58b', '#c94f4f']} />
      ))}
      {/* 연못 */}
      <group position={[T.pond.x, 0, T.pond.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}><circleGeometry args={[T.pond.r, 64]} /><meshPhysicalMaterial color="#20305a" roughness={0.02} metalness={0.2} clearcoat={1} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}><ringGeometry args={[T.pond.r, T.pond.r + 0.8, 64]} /><meshStandardMaterial color="#9f96b4" roughness={0.9} /></mesh>
        {[[1.8, 1.2], [-2.2, -1.2], [0.6, -3], [-0.8, 2.6], [3, -1.6], [-3.4, 1.4]].map(([x, z], i) => <Lotus key={i} position={[x, 0.06, z]} scale={0.9} color={['#F7D3EA', '#FFD6A5', '#FF9CB4', '#C9B8FF'][i % 4]} />)}
      </group>
      <WishTags wishes={wishes} anchor={[0, 12]} radius={7} height={8} />
      <Sparkles count={high ? 120 : 40} scale={[80, 14, 80]} position={[0, 6, 0]} size={3} speed={0.18} color="#FFE3B8" />
      <fog attach="fog" args={['#2a2756', 70, 260]} />
    </>
  );
}

// ══════════════════════════════════════════════════════
// 교회
// ══════════════════════════════════════════════════════
function Pews({ rows, banks, wood, cushion }: { rows: number[]; banks: [number, number][]; wood: THREE.Material; cushion?: THREE.Material }) {
  const seat = useMemo(() => new THREE.BoxGeometry(1, 0.1, 0.55), []);
  const back = useMemo(() => new THREE.BoxGeometry(1, 0.85, 0.08), []);
  const end = useMemo(() => new THREE.BoxGeometry(0.1, 1.05, 0.75), []);
  const kneel = useMemo(() => new THREE.BoxGeometry(1, 0.1, 0.18), []);
  const { seats, backs, ends, kneels } = useMemo(() => {
    const seats: Xf[] = [], backs: Xf[] = [], ends: Xf[] = [], kneels: Xf[] = [];
    for (const z of rows) for (const [a, b] of banks) {
      const w = b - a, x = (a + b) / 2;
      seats.push({ p: [x, 0.46, z], s: [w, 1, 1] });
      backs.push({ p: [x, 0.9, z + 0.3], r: [-0.12, 0, 0], s: [w, 1, 1] });
      ends.push({ p: [a, 0.55, z + 0.05] }, { p: [b, 0.55, z + 0.05] });
      kneels.push({ p: [x, 0.16, z - 0.55], s: [w, 1, 1] });
    }
    return { seats, backs, ends, kneels };
  }, [rows, banks]);
  return (
    <>
      <Inst geo={seat} mat={cushion || wood} items={seats} />
      <Inst geo={back} mat={wood} items={backs} />
      <Inst geo={end} mat={wood} items={ends} />
      <Inst geo={kneel} mat={wood} items={kneels} />
    </>
  );
}

function GlassWindow({ position, ry, w, h, seed }: { position: V3; ry: number; w: number; h: number; seed: number }) {
  const tex = useMemo(() => gothicGlass(seed), [seed]);
  return <mesh position={position} rotation={[0, ry, 0]}><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} transparent alphaTest={0.05} toneMapped={false} side={THREE.DoubleSide} /></mesh>;
}

function BigChandelier({ position, r = 1.8, tiers = 2, color = '#ffe2b8', intensity = 20 }: { position: V3; r?: number; tiers?: number; color?: string; intensity?: number }) {
  return (
    <group position={position}>
      <mesh position={[0, 4, 0]}><cylinderGeometry args={[0.03, 0.03, 8, 4]} /><meshStandardMaterial color="#3a2c22" /></mesh>
      {Array.from({ length: tiers }, (_, t) => {
        const rr = r * (1 - t * 0.38), y = t * 0.9, n = 12 - t * 4;
        return (
          <group key={t} position={[0, y, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[rr, 0.07, 10, 48]} /><meshStandardMaterial color="#c9a46a" metalness={0.9} roughness={0.25} /></mesh>
            {Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return <group key={i} position={[Math.cos(a) * rr, 0.08, Math.sin(a) * rr]}><mesh position={[0, 0.12, 0]}><cylinderGeometry args={[0.03, 0.03, 0.22, 8]} /><meshStandardMaterial color="#fff6e6" /></mesh><mesh position={[0, 0.28, 0]}><sphereGeometry args={[0.045, 8, 6]} /><meshBasicMaterial color="#ffe0a0" toneMapped={false} /></mesh></group>; })}
          </group>
        );
      })}
      <GlowOrb size={r * 2.6} color={color} opacity={0.14} />
      <pointLight intensity={intensity} distance={20} decay={1.5} color={color} />
    </group>
  );
}

export function GrandChurchScene({ lights, wishes, high }: SceneProps) {
  const bandRef = useMemo(() => ({ get current() { return sceneActivity.band; }, set current(_v: number) { /* 읽기 전용 */ } }), []);
  const I = C.in, W = I.x1 - I.x0, D = I.z1 - I.z0, cz = (I.z0 + I.z1) / 2;
  const floor = useMemo(() => pbrMaterial(woodPBR('#8a5d3f', 51), [W / 5, D / 5]), [W, D]);
  const wallOut = useMemo(() => pbrMaterial(stonePBR('#e9e1d4', 52, 12, 4), [D / 6, I.h / 5]), [D, I.h]);
  const wallIn = useMemo(() => pbrMaterial(plasterPBR('#f2ebf2', 53), [D / 6, I.h / 6]), [D, I.h]);
  const wood = useMemo(() => pbrMaterial(woodPBR('#6b4330', 54), [1, 0.4], { roughness: 0.5 }), []);
  const dark = useMemo(() => pbrMaterial(woodPBR('#4a2d20', 55), [2, 2], { side: THREE.DoubleSide }), []);
  const roofIn = useMemo(() => pbrMaterial(woodPBR('#7a5136', 56), [4, 10], { side: THREE.DoubleSide }), []);
  const roofOut = useMemo(() => pbrMaterial(roofTilePBR('#4a3a5c', 57), [10, 6], { side: THREE.DoubleSide }), []);
  const carpet = useMemo(() => pbrMaterial(carpetPBR('#7a2a3c', 58), [1, 12]), []);
  const plaza = useMemo(() => pbrMaterial(pavingPBR('#bbb2cc', 59), [10, 8]), []);
  const turf = useMemo(() => pbrMaterial(grassPBR('#2f4a44', 60), [60, 60]), []);
  const pewCushion = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#7a2a3c', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#e5a0b8') }), []);
  const slope = Math.atan2(I.ridge - I.h, W / 2), slopeLen = Math.hypot(I.ridge - I.h, W / 2) + 1.2;
  return (
    <>
      <SkyAndLight hdri="night" env={0.5} moon={[70, 80, -200]} />
      <Mountains2 r0={170} />
      <ambientLight intensity={0.35} color="#e6dcff" />
      <hemisphereLight args={['#fff1e0', '#3b3a6a', 0.45]} />
      <directionalLight position={[40, 50, 60]} intensity={0.7} color="#c9d4ff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 10]} name="ground" material={turf}><planeGeometry args={[400, 400]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, (I.z1 + C.plazaZ) / 2]} material={plaza}><planeGeometry args={[40, C.plazaZ - I.z1 + 2]} /></mesh>
      {[0, 1, 2].map((i) => <Box key={i} p={[0, 0.05 + i * 0.05, I.z1 + 0.9 + i * 0.6]} s={[9 - i * 0.8, 0.1, 0.6]} c="#d4cce2" />)}
      {[[-6, 26], [6, 26], [-6, 36], [6, 36], [-14, 31], [14, 31]].map(([x, z], i) => <LampPost key={i} position={[x, 0, z]} />)}
      {[[-17, 28], [17, 33], [-19, 40], [20, 24]].map(([x, z], i) => <SakuraTree key={i} position={[x, 0, z]} scale={1.5} seed={70 + i} per={high ? 28 : 14} depth={high ? 5 : 4} />)}
      {/* 외벽·지붕 */}
      {[I.x0 - 0.3, I.x1 + 0.3].map((x) => <mesh key={x} position={[x, I.h / 2, cz]} material={wallOut}><boxGeometry args={[0.6, I.h, D + 0.6]} /></mesh>)}
      <mesh position={[0, I.h / 2, I.z0 - 0.3]} material={wallOut}><boxGeometry args={[W + 1.2, I.h, 0.6]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * W / 4, (I.h + I.ridge) / 2 + 0.2, cz]} rotation={[0, 0, -s * slope]} material={roofOut}><boxGeometry args={[slopeLen, 0.35, D + 2.4]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`i${s}`} position={[s * W / 4, (I.h + I.ridge) / 2 - 0.2, cz]} rotation={[0, 0, -s * slope]} material={roofIn}><boxGeometry args={[slopeLen - 1.2, 0.1, D]} /></mesh>)}
      <mesh position={[0, I.h, I.z0 - 0.3]} material={wallOut}><extrudeGeometry args={[(() => { const sh = new THREE.Shape(); sh.moveTo(-W / 2 - 0.6, 0); sh.lineTo(W / 2 + 0.6, 0); sh.lineTo(0, I.ridge - I.h + 0.4); sh.closePath(); return sh; })(), { depth: 0.6, bevelEnabled: false }]} /></mesh>
      {/* 실내 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, cz]} material={floor} receiveShadow><planeGeometry args={[W, D]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, cz + 4]} material={carpet}><planeGeometry args={[3.2, D - 8]} /></mesh>
      {[I.x0 + 0.01, I.x1 - 0.01].map((x) => <mesh key={x} position={[x, I.h / 2, cz]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={wallIn}><planeGeometry args={[D, I.h]} /></mesh>)}
      <mesh position={[0, I.h / 2, I.z0 + 0.01]} material={wallIn}><planeGeometry args={[W, I.h]} /></mesh>
      {[I.x0 + 0.08, I.x1 - 0.08].map((x) => <mesh key={`w${x}`} position={[x, 0.75, cz]} material={dark}><boxGeometry args={[0.12, 1.5, D]} /></mesh>)}
      {/* 목재 트러스 */}
      {Array.from({ length: 9 }, (_, i) => {
        const z = I.z0 + 2 + i * 5.2;
        return (
          <group key={i} position={[0, 0, z]}>
            <mesh position={[0, I.h + 0.2, 0]} material={dark}><boxGeometry args={[W, 0.5, 0.5]} /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[s * W / 4, (I.h + I.ridge) / 2 - 0.4, 0]} rotation={[0, 0, -s * slope]} material={dark}><boxGeometry args={[slopeLen - 1.6, 0.45, 0.45]} /></mesh>)}
            <mesh position={[0, (I.h + I.ridge) / 2 - 0.4, 0]} material={dark}><boxGeometry args={[0.35, I.ridge - I.h - 0.6, 0.35]} /></mesh>
            {[-1, 1].map((s) => <mesh key={`c${s}`} position={[s * (W / 2 - 0.4), I.h - 1, 0]} rotation={[0, 0, s * 0.8]} material={dark}><boxGeometry args={[0.3, 2.6, 0.3]} /></mesh>)}
          </group>
        );
      })}
      {/* 스테인드글라스 창과 빛줄기 */}
      {C.windowsZ.map((z, i) => [I.x0, I.x1].map((x) => (
        <group key={`${x}${z}`}>
          <GlassWindow position={[x + (x < 0 ? 0.04 : -0.04), 5.6, z]} ry={Math.PI / 2} w={2.4} h={6.4} seed={i * 7 + (x > 0 ? 3 : 1)} />
          <GlassWindow position={[x + (x < 0 ? -0.32 : 0.32), 5.6, z]} ry={Math.PI / 2} w={2.4} h={6.4} seed={i * 7 + (x > 0 ? 3 : 1)} />
        </group>
      )))}
      {C.windowsZ.map((z) => <LightShaft key={z} position={[-6.5, 4.4, z]} rotation={[0, 0, -0.9]} length={15} r0={0.9} r1={3} opacity={0.018} />)}
      {/* 강단 */}
      <Box p={[0, C.chancel.h / 2, (C.chancel.z0 + C.chancel.z1) / 2]} s={[W - 2, C.chancel.h, C.chancel.z1 - C.chancel.z0]} mat={floor} />
      {[0, 1].map((i) => <Box key={i} p={[0, 0.1 + i * 0.2, C.chancel.z1 + 0.35 + (1 - i) * 0.4]} s={[8, 0.2, 0.4]} c="#7a5240" />)}
      <group position={[0, C.chancel.h, -23.1]}>
        <Box p={[0, 0.55, 0]} s={[4, 1.1, 1.6]} mat={wood} />
        <Box p={[0, 1.12, 0]} s={[4.2, 0.06, 1.8]} c="#f6f0e8" />
        <Box p={[0, 0.7, 0.82]} s={[1.6, 0.9, 0.02]} c="#b9a3ee" />
        {[-1.4, 1.4].map((x) => <group key={x} position={[x, 1.15, 0]} scale={1.4}><Candle position={[0, 0, 0]} lit /></group>)}
      </group>
      <group position={[-6, C.chancel.h, -17.5]}>
        <Box p={[0, 0.8, 0]} s={[1.4, 1.6, 1.1]} mat={wood} />
        <Box p={[0, 1.65, 0.05]} s={[1.5, 0.08, 1]} c="#6d4632" rot={[0.3, 0, 0]} />
      </group>
      <group position={[0, 7.2, I.z0 + 0.35]}>
        <mesh position={[0, 0, -0.1]}><circleGeometry args={[4.4, 64]} /><meshBasicMaterial color="#ffe2b0" transparent opacity={0.07} /></mesh>
        <Box p={[0, 0, 0]} s={[0.6, 7.4, 0.4]} mat={wood} />
        <Box p={[0, 1.4, 0]} s={[4.2, 0.6, 0.4]} mat={wood} />
        <GlowOrb size={10} color="#ffd9a0" opacity={0.18} />
        <pointLight position={[0, 0, 2]} intensity={14} distance={12} color="#ffd9a0" />
      </group>
      <group position={[7.5, C.chancel.h, -22.6]}>
        <Box p={[0, 1.2, 0]} s={[5, 2.4, 1.2]} mat={dark} />
        {Array.from({ length: 17 }, (_, i) => { const h = 3 + Math.sin((i / 16) * Math.PI) * 4.2; return <mesh key={i} position={[-2.2 + i * 0.275, 2.4 + h / 2, 0]}><cylinderGeometry args={[0.11, 0.11, h, 14]} /><meshStandardMaterial color="#e2c58c" metalness={0.95} roughness={0.2} /></mesh>; })}
      </group>
      <Pews rows={C.pewRows} banks={C.pewBanks} wood={wood} cushion={pewCushion} />
      {[-12, -2, 8].map((z) => <BigChandelier key={z} position={[0, 7.4, z]} />)}
      {/* 찬양 무대: 조명·스피커·뒷배경 빛(밴드와 싱어는 npcs.tsx) */}
      <StageLights position={[0, 9.2, -18.5]} colors={['#8ca8ee', '#eeb7da', '#ffe2a8', '#9edcd3']} active={bandRef} />
      {[-9.4, 9.4].map((x) => <group key={x} position={[x, C.chancel.h, -16.2]}><Box p={[0, 0.8, 0]} s={[0.8, 1.6, 0.6]} c="#1c1a22" /><mesh position={[0, 1.1, 0.31]}><circleGeometry args={[0.24, 24]} /><meshStandardMaterial color="#333" /></mesh><mesh position={[0, 0.5, 0.31]}><circleGeometry args={[0.18, 24]} /><meshStandardMaterial color="#333" /></mesh></group>)}
      <Signboard position={[-10.2, 0, -10.6]} ry={0.6} title="촛불 밝히기" sub="초를 들고 촛불대에 불을 켜요" scale={0.8} />
      <Signboard position={[10.2, 0, -10.2]} ry={-0.6} title="감사·소망 카드" sub="카드를 적어 게시판에 붙여요" scale={0.8} />
      {/* 촛불 탁자·감사 카드 */}
      <group position={[-8.6, 0, -13]}>
        <Box p={[0, 0.5, 0]} s={[2.6, 1, 0.9]} mat={wood} />
        {Array.from({ length: 5 }, (_, i) => <Candle key={i} position={[-1 + i * 0.5, 1, 0]} lit={lights.has(`candle-${i + 1}`)} />)}
      </group>
      <group position={[I.x1 - 0.1, 0, -13]} rotation={[0, -Math.PI / 2, 0]}>
        <Box p={[0, 2, 0]} s={[3.4, 2.6, 0.12]} mat={dark} />
        {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[-1.3 + (i % 5) * 0.65, 1.4 + Math.floor(i / 5) * 1.0, 0.08]} rotation={[0, 0, (i % 3 - 1) * 0.08]}><planeGeometry args={[0.5, 0.62]} /><meshStandardMaterial color={['#F7D3EA', '#C9F3EA', '#FFF1C9', '#CFDCFF'][i % 4]} /></mesh>)}
      </group>
      {/* 정면 파사드와 종탑(안에서는 앞벽 숨김) */}
      <Cutaway zone="nave">
        {[-1, 1].map((s) => <mesh key={s} position={[s * (W / 4 + C.door / 2 + 0.3), I.h / 2, I.z1 + 0.3]} material={wallOut}><boxGeometry args={[W / 2 - C.door + 0.6, I.h, 0.6]} /></mesh>)}
        <mesh position={[0, (I.h + 6) / 2 + 0.5, I.z1 + 0.3]} material={wallOut}><boxGeometry args={[C.door * 2 + 0.2, I.h - 6, 0.6]} /></mesh>
        <mesh position={[0, I.h, I.z1]} material={wallOut}><extrudeGeometry args={[(() => { const sh = new THREE.Shape(); sh.moveTo(-W / 2 - 0.6, 0); sh.lineTo(W / 2 + 0.6, 0); sh.lineTo(0, I.ridge - I.h + 0.4); sh.closePath(); return sh; })(), { depth: 0.6, bevelEnabled: false }]} /></mesh>
        <PointedArch position={[0, 0, I.z1 + 0.65]} w={C.door * 2} h={6.2} depth={0.4} color="#d9cfe0" />
        <mesh position={[0, 12.4, I.z1 + 0.64]}><circleGeometry args={[2.2, 64]} /><meshBasicMaterial map={roseWindow(4)} toneMapped={false} /></mesh>
        <mesh position={[0, 12.4, I.z1 + 0.68]}><torusGeometry args={[2.3, 0.18, 10, 64]} /><meshStandardMaterial color="#d9cfe0" /></mesh>
      </Cutaway>
      <group position={[I.x1 + 3.2, 0, I.z1 - 3]}>
        <mesh position={[0, 15, 0]} material={wallOut}><boxGeometry args={[5, 30, 5]} /></mesh>
        {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => <group key={a} position={[Math.sin(a) * 2.52, 24, Math.cos(a) * 2.52]} rotation={[0, a, 0]}><PointedArch position={[0, -1.6, 0]} w={1.8} h={3.4} depth={0.2} color="#e2dbef" /><mesh position={[0, 0, -0.02]}><planeGeometry args={[1.8, 3]} /><meshStandardMaterial color="#1e1a33" emissive="#ffcf91" emissiveIntensity={0.15} /></mesh></group>)}
        <mesh position={[0, 36, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[3.7, 12, 4]} /><meshStandardMaterial color="#4a3a5c" roughness={0.55} /></mesh>
        <group position={[0, 43, 0]}><Box p={[0, 0, 0]} s={[0.3, 3, 0.3]} c={GOLD} /><Box p={[0, 0.6, 0]} s={[1.5, 0.3, 0.3]} c={GOLD} /><GlowOrb size={5} color="#ffe2b0" opacity={0.5} /></group>
      </group>
      <pointLight position={[0, 3.5, I.z1 + 3]} intensity={10} distance={12} color="#ffd9a0" />
      <WishTags wishes={wishes} anchor={[7.5, -13]} radius={2} height={3.6} />
      <Sparkles count={high ? 110 : 36} scale={[20, 9, 40]} position={[0, 5, cz]} size={2.2} speed={0.12} color="#fff1d6" />
      <fog attach="fog" args={['#211d48', 80, 300]} />
    </>
  );
}

// ══════════════════════════════════════════════════════
// 성당
// ══════════════════════════════════════════════════════
function GothicColumn({ h, mat }: { h: number; mat: THREE.Material }) {
  return (
    <group>
      <mesh position={[0, 0.4, 0]} material={mat}><boxGeometry args={[2.2, 0.8, 2.2]} /></mesh>
      <mesh position={[0, h / 2, 0]} material={mat}><cylinderGeometry args={[0.72, 0.8, h, 24]} /></mesh>
      {[0, 1, 2, 3].map((k) => <mesh key={k} position={[Math.cos(k * Math.PI / 2 + Math.PI / 4) * 0.78, h / 2, Math.sin(k * Math.PI / 2 + Math.PI / 4) * 0.78]} material={mat}><cylinderGeometry args={[0.22, 0.24, h, 12]} /></mesh>)}
      <mesh position={[0, h + 0.35, 0]}><cylinderGeometry args={[1.2, 0.8, 0.7, 20]} /><meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.35} /></mesh>
    </group>
  );
}

export function GrandCathedralScene({ lights, wishes, high }: SceneProps) {
  const I = K.in, W = I.x1 - I.x0, D = I.z1 - I.z0, cz = (I.z0 + I.z1) / 2;
  const marble = useMemo(() => pbrMaterial(marblePBR('#ece6f4', '#8f80bd', 61), [W / 6, D / 6], { roughness: 0.2 }, true), [W, D]);
  const stoneOut = useMemo(() => pbrMaterial(stonePBR('#cfc7e2', 62, 14, 5), [W / 6, 32 / 5]), [W]);
  const stoneTall = useMemo(() => pbrMaterial(stonePBR('#cfc7e2', 63, 14, 4), [2, 12]), []);
  const stoneIn = useMemo(() => pbrMaterial(stonePBR('#e6e0f0', 64, 10, 4), [D / 8, I.h / 6], { side: THREE.DoubleSide }), [D, I.h]);
  const colMat = useMemo(() => pbrMaterial(stonePBR('#efe9f6', 65, 16, 2), [1, 4]), []);
  const wood = useMemo(() => pbrMaterial(woodPBR('#5e3f33', 66), [1, 0.4], { roughness: 0.5 }), []);
  const plaza = useMemo(() => pbrMaterial(pavingPBR('#bdb5cd', 67), [12, 12]), []);
  const turf = useMemo(() => pbrMaterial(grassPBR('#2c4450', 68), [60, 60]), []);
  const roofMat = useMemo(() => pbrMaterial(roofTilePBR('#3e3560', 69), [8, 20], { side: THREE.DoubleSide }), []);
  const springY = 16, vaultR = I.nave;
  const vault = useMemo(() => {
    // 첨두형 궁륭(두 원호) — 신랑 길이만큼 늘린 단면
    const r = vaultR * 1.25, c = r - vaultR;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 32; i++) { const t = i / 32, a = Math.PI - t * (Math.PI - Math.acos(-c / r)); pts.push(new THREE.Vector2(c + Math.cos(a) * r, Math.sin(a) * r)); }
    for (let i = 31; i >= 0; i--) { const p = pts[i]; pts.push(new THREE.Vector2(-p.x, p.y)); }
    const g = new THREE.BufferGeometry();
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const segZ = 24;
    for (let zi = 0; zi <= segZ; zi++) for (let i = 0; i < pts.length; i++) { pos.push(pts[i].x, pts[i].y, I.z0 + (D * zi) / segZ); uv.push(i / (pts.length - 1) * 3, zi / segZ * 10); }
    for (let zi = 0; zi < segZ; zi++) for (let i = 0; i < pts.length - 1; i++) { const a = zi * pts.length + i, b = a + pts.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return { geo: g, apex: Math.sqrt(r * r - c * c) };
  }, [vaultR, D, I.z0]);
  const vaultMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2468', emissive: '#2c2470', emissiveIntensity: 0.35, roughness: 0.9, side: THREE.DoubleSide }), []);
  const pewCushion = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#4a3a7a', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#c9b8ff') }), []);
  const S = K.sanctuary;
  return (
    <>
      <SkyAndLight hdri="night" env={0.5} moon={[-80, 90, -220]} stars={2000} />
      <Mountains2 r0={200} />
      <ambientLight intensity={0.32} color="#d8ccff" />
      <hemisphereLight args={['#e8e0ff', '#2e2a5a', 0.45]} />
      <directionalLight position={[-50, 70, 80]} intensity={0.7} color="#c9d4ff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 10]} name="ground" material={turf}><planeGeometry args={[500, 500]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, (I.z1 + K.plazaZ) / 2]} material={plaza}><planeGeometry args={[60, K.plazaZ - I.z1 + 4]} /></mesh>
      {[0, 1, 2, 3].map((i) => <Box key={i} p={[0, 0.05 + i * 0.05, I.z1 + 1 + i * 0.7]} s={[16 - i * 1.2, 0.1, 0.7]} c="#d4cce2" />)}
      {[[-9, 32], [9, 32], [-9, 44], [9, 44], [-20, 38], [20, 38]].map(([x, z], i) => <LampPost key={i} position={[x, 0, z]} color="#e6d9ff" />)}
      {[[-26, 46], [26, 50], [-28, 30], [28, 30]].map(([x, z], i) => <SakuraTree key={i} position={[x, 0, z]} scale={1.8} seed={90 + i} per={high ? 28 : 14} depth={high ? 5 : 4} colors={['#e6dbff', '#c9b8ff', '#f7d3ea', '#ffffff']} />)}
      {/* 몸체 외벽·지붕·버팀벽 */}
      {[I.x0 - 0.4, I.x1 + 0.4].map((x) => <mesh key={x} position={[x, 7.5, cz]} material={stoneOut}><boxGeometry args={[0.8, 15, D + 0.8]} /></mesh>)}
      <mesh position={[0, 17, I.z0 - 0.4]} material={stoneOut}><boxGeometry args={[W + 1.6, 34, 0.8]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * (I.nave + 0.4), springY + 4.5, cz]} material={stoneOut}><boxGeometry args={[0.8, 9, D]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`ar${s}`} position={[s * ((I.nave + I.x1) / 2 + 0.2), 15.6, cz]} rotation={[0, 0, s * 0.28]} material={roofMat}><boxGeometry args={[9.6, 0.4, D + 1]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`nr${s}`} position={[s * 4.9, springY + 6 + vault.apex * 0.62 + 1.2, cz]} rotation={[0, 0, -s * Math.atan2(vault.apex + 2, 9.8)]} material={roofMat}><boxGeometry args={[Math.hypot(vault.apex + 2, 9.8) + 1, 0.5, D + 1.4]} /></mesh>)}
      {[I.x0 - 1.8, I.x1 + 1.8].map((x) => K.colZ.map((z) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 8, 0]} material={stoneTall}><boxGeometry args={[2.2, 16, 2.2]} /></mesh>
          <mesh position={[0, 17.8, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1.4, 3.6, 4]} /><meshStandardMaterial color="#bdb4d4" /></mesh>
          <mesh position={[x < 0 ? 3 : -3, 19, 0]} rotation={[0, 0, x < 0 ? -0.7 : 0.7]} material={stoneTall}><boxGeometry args={[0.7, 7.5, 0.9]} /></mesh>
        </group>
      )))}
      {/* 실내 바닥·측랑 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, cz]} material={marble} receiveShadow><planeGeometry args={[W, D]} /></mesh>
      {[I.x0 + 0.01, I.x1 - 0.01].map((x) => <mesh key={x} position={[x, 7, cz]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={stoneIn}><planeGeometry args={[D, 14]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`ac${s}`} position={[s * (I.nave + I.x1) / 2, I.aisleH, cz]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[I.x1 - I.nave, D]} /><meshStandardMaterial color="#2a2468" emissive="#2c2470" emissiveIntensity={0.3} side={THREE.DoubleSide} /></mesh>)}
      <mesh position={[0, 17, I.z0 + 0.02]} material={stoneIn}><planeGeometry args={[W, 34]} /></mesh>
      {/* 기둥 열·아케이드·고창 벽 */}
      {[-I.nave, I.nave].map((x) => K.colZ.map((z) => <group key={`${x}${z}`} position={[x, 0, z]}><GothicColumn h={springY - 2} mat={colMat} /></group>))}
      {[-I.nave, I.nave].map((x) => K.colZ.slice(0, -1).map((z) => <group key={`a${x}${z}`} position={[x, springY - 2, z + 3.5]} rotation={[0, Math.PI / 2, 0]}><PointedArch position={[0, -3.2, 0]} w={5.2} h={5.2} depth={1.2} thick={0.55} color="#e8e2f2" /></group>))}
      {[-I.nave, I.nave].map((x) => <mesh key={`cl${x}`} position={[x, springY + 2, cz]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={stoneIn}><planeGeometry args={[D, 8]} /></mesh>)}
      {[-I.nave, I.nave].map((x) => K.colZ.slice(0, -1).map((z, i) => <GlassWindow key={`cw${x}${z}`} position={[x + (x < 0 ? 0.06 : -0.06), springY + 2.6, z + 3.5]} ry={Math.PI / 2} w={2.6} h={6} seed={i * 5 + (x > 0 ? 2 : 9)} />))}
      {[I.x0, I.x1].map((x) => K.colZ.slice(0, -1).map((z, i) => <GlassWindow key={`aw${x}${z}`} position={[x + (x < 0 ? 0.06 : -0.06), 6.5, z + 3.5]} ry={Math.PI / 2} w={2.6} h={8} seed={i * 3 + (x > 0 ? 4 : 1)} />))}
      {K.colZ.slice(0, -1).filter((_, i) => i % 2 === 0).map((z) => <LightShaft key={z} position={[-10, 9, z + 3.5]} rotation={[0, 0, -0.75]} length={22} r0={1} r1={4} opacity={0.016} color="#e6dcff" />)}
      {/* 별빛 궁륭과 금빛 늑재 */}
      <mesh geometry={vault.geo} position={[0, springY + 6, 0]} material={vaultMat} />
      <group position={[0, springY + 6, cz]}><TwinkleStars count={high ? 700 : 250} radius={vaultR * 1.1} minY={0.2} /></group>
      {K.colZ.map((z) => <mesh key={`rb${z}`} position={[0, springY + 6, z]}><torusGeometry args={[vaultR, 0.22, 8, 48, Math.PI]} /><meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.25} emissive="#7a5a1a" emissiveIntensity={0.3} /></mesh>)}
      {/* 제대 쪽 장미창 */}
      <group position={[0, 23, I.z0 + 0.4]}>
        <mesh><circleGeometry args={[6.2, 96]} /><meshBasicMaterial map={roseWindow(2)} toneMapped={false} /></mesh>
        <mesh position={[0, 0, 0.08]}><torusGeometry args={[6.35, 0.4, 10, 96]} /><meshStandardMaterial color="#d8cfe8" /></mesh>
        <GlowOrb size={18} color="#B9A3EE" opacity={0.28} />
      </group>
      <LightShaft position={[0, 14, I.z0 + 9]} rotation={[0.85, 0, 0]} length={22} r0={2.4} r1={6} opacity={0.016} color="#d9c9ff" />
      {/* 제대·발다키노 */}
      {[0, 1, 2].map((i) => <Box key={i} p={[0, S.h / 3 * (i + 0.5), S.z1 - (2 - i) * 0.5 + 0.25]} s={[S.x1 - S.x0 + 1 - i * 0.3, S.h / 3, (S.z1 - S.z0) - i * 0.5]} mat={marble} />)}
      <group position={[0, S.h, -42]}>
        <Box p={[0, 0.75, 0]} s={[5, 1.5, 1.8]} c="#f4ecff" />
        <Box p={[0, 1.53, 0]} s={[5.3, 0.1, 2]} c={GOLD} />
        <Box p={[0, 0.75, 0.91]} s={[4.2, 1.2, 0.02]} c="#e8c27a" />
        {[-2, -1, 1, 2].map((x) => <group key={x} position={[x, 1.58, 0]} scale={1.5}><Candle position={[0, 0, 0]} lit /></group>)}
        {[[-3.4, -2], [3.4, -2], [-3.4, 2], [3.4, 2]].map(([x, z], i) => <mesh key={i} position={[x, 5, z]}><cylinderGeometry args={[0.2, 0.24, 10, 16]} /><meshStandardMaterial color="#e8c27a" metalness={0.9} roughness={0.2} /></mesh>)}
        <Box p={[0, 10.2, 0]} s={[8, 0.6, 5]} c="#e8c27a" />
        <mesh position={[0, 11.6, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[3.6, 2.4, 4]} /><meshStandardMaterial color="#d6b06a" metalness={0.85} roughness={0.25} /></mesh>
        <group position={[0, 13.4, 0]}><Box p={[0, 0, 0]} s={[0.22, 1.6, 0.22]} c={GOLD} /><Box p={[0, 0.35, 0]} s={[0.8, 0.2, 0.22]} c={GOLD} /></group>
        <pointLight position={[0, 6, 2]} intensity={45} distance={22} decay={1.5} color="#ffe2b0" />
      </group>
      <Pews rows={K.pewRows} banks={K.pewBanks} wood={wood} cushion={pewCushion} />
      {[-24, -10, 4].map((z) => <BigChandelier key={z} position={[0, 13, z]} r={2.6} tiers={3} intensity={30} />)}
      {/* 봉헌초 받침 */}
      <Signboard position={[I.x0 + 3.6, 0, -26.4]} ry={Math.PI / 2 - 0.5} title="봉헌초" sub="기도하는 마음을 담아 켜는 초" scale={0.9} />
      <group position={[I.x0 + 1.5, 0, -30]} rotation={[0, Math.PI / 2, 0]}>
        {[0, 1].map((row) => <Box key={row} p={[0, 0.75 + row * 0.5, -row * 0.35]} s={[4, 0.12, 0.5]} mat={wood} />)}
        <Box p={[0, 0.38, -0.15]} s={[4, 0.75, 0.8]} mat={wood} />
        {Array.from({ length: 14 }, (_, i) => <Candle key={i} position={[-1.7 + (i % 7) * 0.56, i < 7 ? 0.81 : 1.31, i < 7 ? 0 : -0.35]} lit={lights.has(`candle-${i + 1}`)} />)}
      </group>
      {/* 성모 공경 경당 — 상(像) 없이 꽃과 푸른빛 */}
      <group position={[I.x1 - 0.6, 0, -36]}>
        <group rotation={[0, -Math.PI / 2, 0]}><PointedArch position={[0, 0, 0]} w={4} h={7} depth={0.5} color="#e2dbef" /></group>
        <mesh position={[0.3, 3.4, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[3.8, 6.8]} /><meshStandardMaterial color="#c9d6ff" emissive="#5f78d6" emissiveIntensity={0.55} /></mesh>
        <GlowOrb position={[-0.8, 4.2, 0]} size={7} color="#8CA8EE" opacity={0.5} />
        {Array.from({ length: 18 }, (_, i) => <mesh key={i} position={[-1 - (i % 2) * 0.35, 0.3 + (i % 3) * 0.15, -2 + i * 0.24]}><sphereGeometry args={[0.19, 12, 10]} /><meshStandardMaterial color={['#ffffff', '#CFDCFF', '#F7D3EA'][i % 3]} /></mesh>)}
        <pointLight position={[-1.6, 3.6, 0]} intensity={8} distance={9} color="#9fb4ff" />
      </group>
      <group position={[I.x1 - 1.5, 0, -24]}>
        <Box p={[0, 0.6, 0]} s={[1, 1.2, 1.6]} mat={wood} />
        <Box p={[0, 1.25, 0]} s={[0.7, 0.06, 1.1]} c="#fff6e8" rot={[0, 0, 0.2]} />
      </group>
      {/* 정면: 쌍탑·장미창·첨두 정문(안에서는 숨김) */}
      <Cutaway zone="nave">
        {[-1, 1].map((s) => <mesh key={s} position={[s * (W / 4 + K.door / 2), 16, I.z1 + 0.4]} material={stoneOut}><boxGeometry args={[W / 2 - K.door, 32, 0.8]} /></mesh>)}
        <mesh position={[0, 20.5, I.z1 + 0.4]} material={stoneOut}><boxGeometry args={[K.door * 2 + 0.2, 23, 0.8]} /></mesh>
        {[4.4, 3.8, 3.2].map((ww, i) => <PointedArch key={i} position={[0, 0, I.z1 + 0.9 + (2 - i) * 0.25]} w={ww * 2} h={9 + i * 0.6} depth={0.3} thick={0.35} color={i % 2 ? '#e2dbef' : '#cfc6e0'} />)}
        {[-1, 1].map((s) => <mesh key={`d${s}`} position={[s * 3.6, 4.2, I.z1 - 0.6]} rotation={[0, s * 1.2, 0]}><boxGeometry args={[3.2, 8.4, 0.18]} /><meshStandardMaterial color="#4f3328" roughness={0.6} /></mesh>)}
        <group position={[0, 21, I.z1 + 0.85]}>
          <mesh><circleGeometry args={[5.4, 96]} /><meshBasicMaterial map={roseWindow(5)} toneMapped={false} /></mesh>
          <mesh position={[0, 0, 0.08]}><torusGeometry args={[5.55, 0.45, 12, 96]} /><meshStandardMaterial color="#e2dbef" /></mesh>
        </group>
        <mesh position={[0, 32, I.z1 + 0.4]} material={stoneOut}><extrudeGeometry args={[(() => { const sh = new THREE.Shape(); sh.moveTo(-9, 0); sh.lineTo(9, 0); sh.lineTo(0, 8); sh.closePath(); return sh; })(), { depth: 0.8, bevelEnabled: false }]} /></mesh>
      </Cutaway>
      {[-K.towersX, K.towersX].map((x) => (
        <group key={x} position={[x, 0, I.z1 + 4.4]}>
          <mesh position={[0, 24, 0]} material={stoneTall}><boxGeometry args={[8, 48, 8]} /></mesh>
          {[10, 20, 30, 40].map((y) => <GlassWindow key={y} position={[0, y, 4.04]} ry={0} w={2} h={5.2} seed={Math.round(y + x)} />)}
          <mesh position={[0, 48.6, 0]}><boxGeometry args={[8.8, 1.2, 8.8]} /><meshStandardMaterial color="#cfc6e0" /></mesh>
          {[[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].map(([dx, dz], i) => <mesh key={i} position={[dx, 51.5, dz]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.7, 4.6, 4]} /><meshStandardMaterial color="#bdb4d4" /></mesh>)}
          <mesh position={[0, 59, 0]} rotation={[0, Math.PI / 4, 0]} material={roofMat}><coneGeometry args={[4.6, 20, 4]} /></mesh>
          <group position={[0, 70, 0]}><Box p={[0, 0, 0]} s={[0.35, 2.6, 0.35]} c={GOLD} /><Box p={[0, 0.5, 0]} s={[1.3, 0.35, 0.35]} c={GOLD} /><GlowOrb size={5} color="#ffe2b0" opacity={0.5} /></group>
        </group>
      ))}
      <pointLight position={[0, 6, I.z1 + 4]} intensity={14} distance={16} color="#ffe2b0" />
      <WishTags wishes={wishes} anchor={[14, -24]} radius={1.8} height={3.8} />
      <Sparkles count={high ? 160 : 50} scale={[30, 22, 64]} position={[0, 10, cz]} size={2.6} speed={0.1} color="#E6DBFF" />
      <fog attach="fog" args={['#1d1a46', 90, 360]} />
    </>
  );
}
