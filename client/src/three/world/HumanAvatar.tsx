// 사람 아바타 — Quaternius "Universal Base Characters"(CC0) 몸·머리카락 + "Universal Animation Library 1·2"(CC0) 동작.
// 얼굴색·머리색·헤어스타일·상의·하의·신발을 바꿀 수 있고, 옷은 몸 메시에서 직접 만들어 관절과 함께 움직인다.
// 합장·절·염주·촛불 같은 동작은 기본 애니메이션 위에 팔 IK(두 관절 역운동학)와 손 소품을 더해 표현한다.
import { forwardRef, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useLabelEntry } from './labels';
import { bindSpace, type FaceId } from './avatarShape';
import { buildChibi, CHIBI_SCALES } from './chibi';
export type { FaceId } from './avatarShape';
import type { Anim } from './useWorldSocket';

// ── 외형 ───────────────────────────────────────────────
export type BodyId = 'f' | 'm';
export type HairId = 'long' | 'buns' | 'parted' | 'pixie' | 'buzzed';
export type TopId = 'tee' | 'long' | 'robe';
export type BottomId = 'pants' | 'shorts' | 'skirt';
export interface AvatarLook { body: BodyId; skin: string; hair: HairId; hairColor: string; beard: boolean; top: TopId; topColor: string; bottom: BottomId; bottomColor: string; shoes: string; face: FaceId }

export const SKIN_TONES = ['#f7dcc8', '#efc3a3', '#dca47e', '#bf8058', '#8f5a3c', '#5f3b28'];
export const HAIR_COLORS = ['#1d1612', '#3b2a20', '#6b4a2f', '#a8794a', '#e3c48c', '#c95b3f', '#b9a3ee', '#8ca8ee', '#f2b3cf', '#eeeeee'];
/** 순례자 로브(차분한 밝은 색)와 망토·띠(포인트) 팔레트 */
export const ROBE_COLORS = ['#ece6f7', '#f4efe7', '#dfe8f2', '#e4f0ea', '#f6e6ea', '#b8c2c9', '#4a4a66', '#2b2a3f'];
export const ACCENT_COLORS = ['#9a86d6', '#4a6aa8', '#5d9a8a', '#c87a8a', '#e6c25a', '#c84b5a', '#7a5238', '#2b2a3f'];
export const CLOTH_COLORS = ['#f4efe7', '#2b2a33', '#4a5a8a', '#8ca8ee', '#9edcd3', '#eeb7da', '#b9a3ee', '#c84b5a', '#e6b64a', '#5d7a4a', '#7a5238', '#1e3a5f'];
export const HAIRS: { id: HairId; label: string }[] = [
  { id: 'long', label: '긴 머리' }, { id: 'buns', label: '번 머리' }, { id: 'parted', label: '가르마' }, { id: 'pixie', label: '숏컷' }, { id: 'buzzed', label: '삭발' },
];
export const TOPS: { id: TopId; label: string }[] = [{ id: 'tee', label: '반팔 티' }, { id: 'long', label: '긴팔 셔츠' }, { id: 'robe', label: '롱 원피스' }];
export const FACES: { id: FaceId; label: string }[] = [{ id: 'doll', label: '인형 얼굴' }, { id: 'cute', label: '큰 눈' }, { id: 'tofu', label: '두부상' }, { id: 'real', label: '기본' }];
export const BOTTOMS: { id: BottomId; label: string }[] = [{ id: 'pants', label: '긴 바지' }, { id: 'shorts', label: '반바지' }, { id: 'skirt', label: '치마' }];

/** 기본 차림: 달빛 순례자 로브(연한 라벤더) + 별빛 띠·케이프(보라) + 금빛 장식 */
export const DEFAULT_LOOK: AvatarLook = { body: 'f', skin: SKIN_TONES[1], hair: 'long', hairColor: HAIR_COLORS[1], beard: false, top: 'long', topColor: '#ece6f7', bottom: 'skirt', bottomColor: '#9a86d6', shoes: '#6b5a8a', face: 'doll' };

const HEX = /^#[0-9a-f]{6}$/i;
/** 네트워크로 보내는 짧은 문자열(서버도 같은 형식만 받는다) */
export function encodeLook(l: AvatarLook) {
  return ['2', l.body, l.skin, l.hair, l.hairColor, l.beard ? '1' : '0', l.top, l.topColor, l.bottom, l.bottomColor, l.shoes, l.face].join(';');
}
export function decodeLook(s?: string | null): AvatarLook | null {
  if (!s) return null;
  const p = s.split(';');
  // v1(얼굴 항목 없음)도 받아 기본 얼굴로 보여 준다
  if (!((p.length === 11 && p[0] === '1') || (p.length === 12 && p[0] === '2'))) return null;
  const [, body, skin, hair, hairColor, beard, top, topColor, bottom, bottomColor, shoes] = p;
  const face = (p[11] ?? 'cute') as FaceId;
  if (!FACES.some((f) => f.id === face)) return null;
  if (!['f', 'm'].includes(body) || !HAIRS.some((h) => h.id === hair) || !TOPS.some((t) => t.id === top) || !BOTTOMS.some((b) => b.id === bottom)) return null;
  if (![skin, hairColor, topColor, bottomColor, shoes].every((c) => HEX.test(c))) return null;
  return { body: body as BodyId, skin, hair: hair as HairId, hairColor, beard: beard === '1', top: top as TopId, topColor, bottom: bottom as BottomId, bottomColor, shoes, face };
}

// ── 자원 ───────────────────────────────────────────────
const URL_F = '/models/avatar-f.glb', URL_M = '/models/avatar-m.glb', URL_ANIM = '/models/avatar-anims.glb';
export function preloadAvatars() { useGLTF.preload(URL_F); useGLTF.preload(URL_M); useGLTF.preload(URL_ANIM); }

const CLIP: Record<string, string> = {
  idle: 'Idle_Loop', walk: 'Jog_Fwd_Loop', sit: 'Sitting_Idle_Loop', meditate: 'Sitting_Idle_Loop', kneel: 'Fixing_Kneeling', pray: 'Idle_Loop', gassho: 'Idle_Loop', bow: 'Idle_Loop',
  beads: 'Idle_Loop', candle: 'Idle_Loop', lantern: 'Idle_Lantern_Loop', wave: 'Idle_Talking_Loop', heart: 'Yes', dance: 'Dance_Loop',
};
const SKIN_REF = new THREE.Color('rgb(168,117,81)');
/** 2~3등신 비율(뼈별 크기 배율, 자식 뼈에 곱해진다). 머리는 몸통이 줄어든 만큼 되돌린 뒤 더 키운다 */
/**
 * 인형 같은 세미 리얼 비율(늘씬한 몸·좁은 어깨·긴 다리·큰 머리). 뼈 크기 배율은 자식 뼈에 곱해지므로 줄인 만큼 아래에서 되돌린다.
 * 어깨는 쇄골 뼈를 줄여 좁히고, 팔은 위팔에서 길이를 되돌린다(굵기는 avatarShape의 마른 체형이 담당).
 */
function styleScales(body: BodyId): Record<string, number> {
  const sp = [0.96, 0.95, 0.93], torso = sp[0] * sp[1] * sp[2];
  const clav = body === 'f' ? 0.7 : 0.72;
  const arm = (body === 'f' ? 0.95 : 0.9) / (torso * clav);
  const neck = 0.98 / torso;
  return {
    spine_01: sp[0], spine_02: sp[1], spine_03: sp[2], clavicle_l: clav, clavicle_r: clav, upperarm_l: arm, upperarm_r: arm,
    neck_01: neck, Head: (body === 'f' ? 1.85 : 1.75) / 0.98, thigh_l: 1.05, thigh_r: 1.05, hand_l: 0.88, hand_r: 0.88, foot_l: 0.85, foot_r: 0.85,
  };
}
const HAIR_MESH: Record<HairId, string> = { long: 'Hair_Long', buns: 'Hair_Buns', parted: 'Hair_SimpleParted', pixie: 'Hair_BuzzedFemale', buzzed: 'Hair_Buzzed' };

// ── 옷: 몸 메시를 부위별 "포함 정도" 장으로 잘라(삼각형 절단) 매끈한 단을 가진 껍데기로 만든다 ──
// 각 정점의 값 = Σ(뼈 가중치 × 그 뼈가 이 옷에 포함되는 정도[0..1]) − 0.5. 0인 선을 따라 삼각형을 잘라 단이 톱니처럼 보이지 않게 한다.
interface Ctx { waist: number; ankle: number; knee: number; elbowX: number; shoulderX: number; midThighY: number; height: number }
type Cover = (bone: string, p: THREE.Vector3, ctx: Ctx) => number;
const sat = (x: number) => Math.max(0, Math.min(1, x));
const above = (y: number, h: number) => sat(0.5 + (y - h) * 25);
const below = (y: number, h: number) => sat(0.5 + (h - y) * 25);
const within = (x: number, h: number) => sat(0.5 + (h - Math.abs(x)) * 25);
const COVERS: Record<string, Cover> = {
  tee: (b, p, c) => /^(spine_0[123]|clavicle_[lr])$/.test(b) ? 1 : b === 'pelvis' ? above(p.y, c.waist - 0.03) : /^upperarm_/.test(b) ? within(p.x, c.shoulderX + (c.elbowX - c.shoulderX) * 0.5) : /^neck/.test(b) ? below(p.y, c.height * 0.83) : 0,
  long: (b, p, c) => /^(spine_0[123]|clavicle_[lr]|upperarm_[lr])$/.test(b) ? 1 : b === 'pelvis' ? above(p.y, c.waist - 0.03) : /^lowerarm_/.test(b) ? within(p.x, c.elbowX + (c.elbowX - c.shoulderX) * 0.9) : /^neck/.test(b) ? below(p.y, c.height * 0.83) : 0,
  pants: (b, p, c) => b === 'pelvis' ? below(p.y, c.waist + 0.02) : /^thigh_/.test(b) ? 1 : /^calf_/.test(b) ? above(p.y, c.ankle + 0.04) : 0,
  shorts: (b, p, c) => b === 'pelvis' ? below(p.y, c.waist + 0.02) : /^thigh_/.test(b) ? above(p.y, c.midThighY + 0.02) : 0,
  brief: (b, p, c) => b === 'pelvis' ? below(p.y, c.waist + 0.01) : /^thigh_/.test(b) ? above(p.y, c.midThighY + 0.14) : 0,
  shoes: (b, p, c) => /^(foot|ball)_/.test(b) ? 1 : /^calf_/.test(b) ? below(p.y, c.ankle + 0.06) : 0,
};

/** 몸 메시 좌표 → 기준 자세 월드 좌표 (뼈 월드행렬 × 역바인드행렬; 원본 리그가 축척을 갖고 있어 단위행렬이 아님) */
// bindSpace: 몸 메시 좌표 → 기준 자세 월드 좌표(리그를 만들 때 한 번 계산해 둔 값을 쓴다)

function shellGeometry(body: THREE.SkinnedMesh, cover: Cover, ctx: Ctx, offset: number) {
  const g = body.geometry as THREE.BufferGeometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nrm = g.getAttribute('normal') as THREE.BufferAttribute, uvA = g.getAttribute('uv') as THREE.BufferAttribute;
  const si = g.getAttribute('skinIndex') as THREE.BufferAttribute, sw = g.getAttribute('skinWeight') as THREE.BufferAttribute;
  const bones = body.skeleton.bones;
  const M = bindSpace(body), off = offset / (M.getMaxScaleOnAxis() || 1);
  const n = pos.count, val = new Float32Array(n), P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  const v = new THREE.Vector3(), w = new THREE.Vector3(), nv = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); nv.fromBufferAttribute(nrm, i).normalize();
    w.copy(v).applyMatrix4(M);
    let f = 0;
    for (let k = 0; k < 4; k++) { const wt = sw.getComponent(i, k); if (wt > 0) f += wt * cover(bones[si.getComponent(i, k)]?.name || '', w, ctx); }
    val[i] = f - 0.5;
    P[i * 3] = v.x + nv.x * off; P[i * 3 + 1] = v.y + nv.y * off; P[i * 3 + 2] = v.z + nv.z * off;
    N[i * 3] = nv.x; N[i * 3 + 1] = nv.y; N[i * 3 + 2] = nv.z;
  }
  const oP: number[] = [], oN: number[] = [], oU: number[] = [], oI: number[] = [], oW: number[] = [];
  const push = (i: number, j = i, t = 0) => {
    for (let c = 0; c < 3; c++) { oP.push(P[i * 3 + c] + (P[j * 3 + c] - P[i * 3 + c]) * t); oN.push(N[i * 3 + c] + (N[j * 3 + c] - N[i * 3 + c]) * t); }
    oU.push(uvA.getX(i) + (uvA.getX(j) - uvA.getX(i)) * t, uvA.getY(i) + (uvA.getY(j) - uvA.getY(i)) * t);
    const src = t < 0.5 ? i : j; // 잘린 점은 가까운 쪽 정점의 뼈 가중치를 쓴다
    for (let c = 0; c < 4; c++) { oI.push(si.getComponent(src, c)); oW.push(sw.getComponent(src, c)); }
  };
  const idx = g.getIndex()!;
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const ins = tri.map((i) => val[i] >= 0);
    const cnt = ins.filter(Boolean).length;
    if (cnt === 0) continue;
    if (cnt === 3) { tri.forEach((i) => push(i)); continue; }
    // 한 꼭짓점만 안쪽/바깥쪽인 경우로 나눠 0선에서 자른다(감기 방향 유지)
    const lone = ins.findIndex((x) => (cnt === 1 ? x : !x));
    const a0 = tri[lone], b0 = tri[(lone + 1) % 3], c0 = tri[(lone + 2) % 3];
    const tab = val[a0] / (val[a0] - val[b0]), tac = val[a0] / (val[a0] - val[c0]);
    if (cnt === 1) { push(a0); push(a0, b0, tab); push(a0, c0, tac); }
    else { push(a0, b0, tab); push(b0); push(c0); push(a0, b0, tab); push(c0); push(a0, c0, tac); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(oP, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(oN, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(oU, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(oI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(oW, 4));
  geo.computeBoundingSphere();
  return geo;
}

function weaveTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) { g.fillStyle = 'rgba(150,128,255,.9)'; g.fillRect(0, y, 128, 2); }
  for (let x = 0; x < 128; x += 4) { g.fillStyle = 'rgba(128,150,255,.5)'; g.fillRect(x, 0, 2, 128); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40);
  return t;
}
let WEAVE: THREE.Texture | null = null;

/** 치마·원피스 자락: 허리에서 퍼지는 원뿔, 골반·허벅지 뼈에 나눠 묶어 걸을 때 함께 흔들림 */
function skirtGeometry(body: THREE.SkinnedMesh, ctx: Ctx, bottomY: number, flare: number, hip = 0.158) {
  const bones = body.skeleton.bones;
  const bi = (nm: string) => bones.findIndex((b) => b.name === nm);
  const P = bi('pelvis'), TL = bi('thigh_l'), TR = bi('thigh_r'), CL = bi('calf_l'), CR = bi('calf_r');
  const seg = 40, rings = 12, top = ctx.waist + 0.02;
  const pos: number[] = [], skI: number[] = [], skW: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings, y = top + (bottomY - top) * t;
    const rad = hip + t * flare + Math.sin(t * Math.PI) * 0.012;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const x = Math.sin(a) * rad * 1.08, z = Math.cos(a) * rad * 0.92 - 0.03;
      pos.push(x, y, z); uv.push(s / seg, t);
      const side = x >= 0 ? 'l' : 'r';
      const leg = side === 'l' ? TL : TR, calf = side === 'l' ? CL : CR;
      const sideW = Math.min(1, Math.abs(x) / 0.12) * Math.min(1, t * 1.6);
      // 다리 뼈를 줄였으므로 치마는 주로 골반을 따라가고 다리는 살짝만 따라간다(찌그러짐 방지)
      const calfW = 0;
      const legW = sideW * 0.3;
      skI.push(P, leg, calf, P); skW.push(1 - legW - calfW, legW, calfW, 0);
    }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
    const a = r * (seg + 1) + s, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skW, 4));
  geo.setIndex(idx);
  geo.applyMatrix4(bindSpace(body).invert()); // 월드 기준으로 만든 좌표를 몸 메시 좌표계로
  geo.computeVertexNormals();
  return geo;
}

function fabric(color: string, sheen = 0.6) {
  if (!WEAVE) WEAVE = weaveTexture();
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.82, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), normalMap: WEAVE, normalScale: new THREE.Vector2(0.25, 0.25), side: THREE.DoubleSide });
}

// ── 손에 드는 소품 ─────────────────────────────────────
function Beads() {
  const g = useMemo(() => {
    const grp = new THREE.Group();
    const ring = new THREE.Group(); ring.name = 'ring';
    // 나무 염주: 알마다 나뭇결 색이 조금씩 다르다
    const woods = ['#a8733f', '#9a6435', '#b58050', '#8f5a2e'].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.4 }));
    const n = 40, R0 = 0.1, bg = new THREE.SphereGeometry(0.0115, 12, 10);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const m = new THREE.Mesh(i === 0 ? new THREE.SphereGeometry(0.017, 12, 10) : bg, i === 0 ? new THREE.MeshPhysicalMaterial({ color: '#6b4226', roughness: 0.4, clearcoat: 0.6 }) : woods[(i * 7) % 4]); m.position.set(Math.cos(a) * R0, Math.sin(a) * R0, 0); ring.add(m); }
    grp.add(ring);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 8), new THREE.MeshStandardMaterial({ color: '#b03a3a', roughness: 0.9 }));
    tassel.position.set(0, -0.14, 0); grp.add(tassel);
    return grp;
  }, []);
  return <primitive object={g} />;
}
function HeldCandle() {
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (flame.current) { flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 13) * 0.15; flame.current.scale.x = 1 + Math.sin(clock.elapsedTime * 9) * 0.08; } });
  return (
    <group>
      <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[0.018, 0.018, 0.2, 14]} /><meshStandardMaterial color="#fbf3e4" roughness={0.6} /></mesh>
      <mesh position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.05, 0.006, 6, 20]} /><meshStandardMaterial color="#d8c08a" metalness={0.7} roughness={0.3} /></mesh>
      <mesh position={[0, -0.034, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.05, 20]} /><meshStandardMaterial color="#efe6d4" side={THREE.DoubleSide} /></mesh>
      <mesh ref={flame} position={[0, 0.19, 0]}><coneGeometry args={[0.011, 0.045, 10]} /><meshBasicMaterial color="#ffd38a" toneMapped={false} /></mesh>
      <pointLight position={[0, 0.22, 0]} intensity={0.5} distance={2.2} color="#ffc27a" />
    </group>
  );
}
function HeldLantern({ color = '#FF9CB4' }) {
  return (
    <group position={[0, -0.32, 0]}>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.004, 0.004, 0.3, 4]} /><meshStandardMaterial color="#5a4636" /></mesh>
      <mesh><sphereGeometry args={[0.11, 18, 14]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} transparent opacity={0.93} /></mesh>
      <pointLight intensity={0.5} distance={2.2} color={color} />
    </group>
  );
}

// ── 팔 IK ──────────────────────────────────────────────
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _ax0 = new THREE.Vector3(), _ax1 = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _r = new THREE.Quaternion(), _inv = new THREE.Quaternion();
const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));
/** 두 관절 IK(D. Holden 방식): 어깨-팔꿈치-손목이 target에 닿도록, 팔꿈치는 pole 쪽으로 굽힘 */
function twoBoneIK(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3, w: number) {
  if (w <= 0.001) return;
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); hand.getWorldPosition(_c);
  _t.copy(_c).lerp(target, w);
  const lab = _b.distanceTo(_a), lcb = _b.distanceTo(_c);
  const lat = Math.max(0.01, Math.min(_t.distanceTo(_a), lab + lcb - 0.01));
  const ca = _c.clone().sub(_a).normalize(), ba = _b.clone().sub(_a).normalize(), ab = _a.clone().sub(_b).normalize(), cb = _c.clone().sub(_b).normalize(), ta = _t.clone().sub(_a).normalize();
  const ac_ab_0 = Math.acos(clamp1(ca.dot(ba))), ba_bc_0 = Math.acos(clamp1(ab.dot(cb))), ac_at_0 = Math.acos(clamp1(ca.dot(ta)));
  const ac_ab_1 = Math.acos(clamp1((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat)));
  const ba_bc_1 = Math.acos(clamp1((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb)));
  _ax0.copy(ca).cross(pole.clone().sub(_a)).normalize();
  _ax1.copy(ca).cross(ta).normalize();
  upper.getWorldQuaternion(_qa); lower.getWorldQuaternion(_qb);
  _inv.copy(_qa).invert();
  const r0 = new THREE.Quaternion().setFromAxisAngle(_ax0.clone().applyQuaternion(_inv), ac_ab_1 - ac_ab_0);
  const r2 = _ax1.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromAxisAngle(_ax1.clone().applyQuaternion(_inv), ac_at_0) : new THREE.Quaternion();
  _inv.copy(_qb).invert();
  const r1 = new THREE.Quaternion().setFromAxisAngle(_ax0.clone().applyQuaternion(_inv), ba_bc_1 - ba_bc_0);
  upper.quaternion.multiply(r0.multiply(r2));
  lower.quaternion.multiply(r1);
  upper.updateMatrixWorld(true);
}
function rotateWorld(bone: THREE.Bone, axis: THREE.Vector3, angle: number) {
  bone.getWorldQuaternion(_qa);
  _r.setFromAxisAngle(axis.clone().applyQuaternion(_inv.copy(_qa).invert()), angle);
  bone.quaternion.multiply(_r);
  bone.updateMatrixWorld(true);
}
function aimHand(hand: THREE.Bone, worldQ: THREE.Quaternion, w: number) {
  // 손 뼈의 월드 회전을 worldQ 쪽으로
  const parentQ = new THREE.Quaternion(); hand.parent!.getWorldQuaternion(parentQ);
  const local = parentQ.invert().multiply(worldQ);
  hand.quaternion.slerp(local, w);
  hand.updateMatrixWorld(true);
}

export interface HumanState { x: number; z: number; ry: number; /** 바닥보다 높은 단(무대·강단) 위에 설 때 */ y?: number; anim: Anim; emote?: string; emoteAt?: number; bubble?: string; bubbleAt?: number }

export const HumanAvatar = forwardRef<THREE.Group, { look: AvatarLook; state: React.MutableRefObject<HumanState>; labelId?: string; onClick?: () => void; lanternColor?: string; staticPose?: boolean }>(
  function HumanAvatar({ look, state, labelId, onClick, lanternColor, staticPose }, outerRef) {
    const gf = useGLTF(URL_F), gm = useGLTF(URL_M), ga = useGLTF(URL_ANIM);
    const src = gf; void gm; // 두 체형 모두 같은 뼈대 위에 둥근 몸을 만든다
    const root = useRef<THREE.Group>(null);
    const label = useLabelEntry(labelId ?? null);
    if (label) label.state = state.current as any;

    // 모델 복제 + 뼈 찾기(외형이 바뀌어도 몸 종류가 같으면 재사용)
    const rig = useMemo(() => {
      const scene = skeletonClone(src.scene) as THREE.Group;
      const bones: Record<string, THREE.Bone> = {};
      let body: THREE.SkinnedMesh | null = null;
      const meshes: Record<string, THREE.Object3D> = {};
      scene.traverse((o) => {
        if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) { meshes[o.name] = o; o.frustumCulled = false; (o as THREE.Mesh).castShadow = true; if (o.name === 'Body') body = o as THREE.SkinnedMesh; }
      });
      const mixer = new THREE.AnimationMixer(scene);
      const actions: Record<string, THREE.AnimationAction> = {};
      for (const clip of ga.animations) actions[clip.name] = mixer.clipAction(clip);
      // 옷 기준 높이(원래 비율에서 잰다 — 옷 껍데기는 원래 몸 메시 좌표로 만들기 때문)
      scene.updateMatrixWorld(true);
      const origGeo = body ? (body as THREE.SkinnedMesh).geometry : null;
      if (body) { (body as THREE.SkinnedMesh).userData.bindM = bindSpace(body as THREE.SkinnedMesh); (body as THREE.SkinnedMesh).userData.origGeo = origGeo; }
      const wp = (n: string) => bones[n] ? bones[n].getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
      const ctx: Ctx = {
        waist: wp('spine_01').y - 0.03, ankle: wp('foot_l').y + 0.02, knee: wp('calf_l').y, elbowX: Math.abs(wp('lowerarm_l').x), shoulderX: Math.abs(wp('upperarm_l').x),
        midThighY: (wp('thigh_l').y + wp('calf_l').y) / 2, height: wp('Head').y + 0.15,
      };
      // 2~3등신: 몸통·팔·다리 뼈를 짧게(둥근 몸 부품이 뼈를 따라 붙는다)
      const foot0 = wp('foot_l').y;
      for (const [n, k] of Object.entries(CHIBI_SCALES)) bones[n]?.scale.setScalar(k);
      scene.updateMatrixWorld(true);
      const drop = wp('foot_l').y - foot0; // 다리가 짧아진 만큼 몸을 내려 발이 바닥에 닿게
      ctx.height = wp('Head').y - drop + 0.42; scene.position.y = -drop;
      for (const m of Object.values(meshes)) m.visible = false; // 원래 사람 몸·머리카락은 숨김
      const boneList = Object.values(bones);
      const rest = boneList.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
      return { scene, bones, boneList, rest, body: body as THREE.SkinnedMesh | null, origGeo, meshes, mixer, actions, ctx, drop };
    }, [src, ga]);

    // 외형 적용: 기준 자세로 잠시 되돌려 둥근 몸·옷·머리카락을 뼈에 붙인다
    useEffect(() => {
      const now = rig.boneList.map((bn) => ({ p: bn.position.clone(), q: bn.quaternion.clone() }));
      rig.boneList.forEach((bn, i) => { bn.position.copy(rig.rest[i].p); bn.quaternion.copy(rig.rest[i].q); });
      rig.scene.updateMatrixWorld(true);
      const built = buildChibi(rig.bones, look, rig.scene);
      rig.boneList.forEach((bn, i) => { bn.position.copy(now[i].p); bn.quaternion.copy(now[i].q); });
      rig.scene.updateMatrixWorld(true);
      return () => built.dispose();
    }, [rig, look]);

    // 소품
    const propR = useRef<THREE.Group>(null);
    const propL = useRef<THREE.Group>(null);
    useEffect(() => {
      const hr = rig.bones.hand_r, hl = rig.bones.hand_l;
      if (hr && propR.current) hr.add(propR.current);
      if (hl && propL.current) hl.add(propL.current);
    }, [rig]);

    // 동작
    const cur = useRef<string>('');
    const savedQ = useRef<THREE.Quaternion[]>([]);
    useEffect(() => { savedQ.current = []; }, [rig]);
    const t = useRef(Math.random() * 10);
    const ikW = useRef({ pray: 0, bow: 0, beads: 0, wave: 0, candle: 0 });
    useFrame((_, dtRaw) => {
      const dt = Math.min(dtRaw, 0.05);
      const s = state.current, g = root.current;
      if (!g) return;
      t.current += dt;
      if (!staticPose) { g.position.set(s.x, s.y ?? 0, s.z); g.rotation.y = s.ry; }
      const emoteAge = s.emoteAt ? (performance.now() - s.emoteAt) / 1000 : 99;
      let mode: string = s.anim;
      const em = emoteAge < 2.6 ? s.emote : undefined;
      if (em && mode !== 'walk' && ['wave', 'heart', 'gassho', 'pray', 'bow', 'dance'].includes(em)) mode = em;
      const clipName = CLIP[mode] || 'Idle_Loop';
      if (cur.current !== clipName) {
        const next = rig.actions[clipName];
        const prev = cur.current ? rig.actions[cur.current] : null;
        if (next) {
          next.reset().setEffectiveWeight(1).play();
          if (clipName === 'Fixing_Kneeling') next.timeScale = 0.6;
          if (prev) next.crossFadeFrom(prev, 0.35, true);
        }
        cur.current = clipName;
      }
      // 혼합기는 값이 바뀐 관절만 다시 쓰므로, 지난 프레임에 IK로 고친 관절을 먼저 애니메이션 값으로 되돌린다
      const saved = savedQ.current;
      if (saved.length) rig.boneList.forEach((b, i) => b.quaternion.copy(saved[i]));
      rig.mixer.update(dt);
      if (!saved.length) rig.boneList.forEach((b) => saved.push(b.quaternion.clone()));
      else rig.boneList.forEach((b, i) => saved[i].copy(b.quaternion));
      // 앉기: 의자 높이 보정 / 좌선은 방석 높이
            const sitY = mode === 'meditate' ? -0.28 - rig.drop * 0.35 : mode === 'sit' ? -rig.drop * 0.15 : mode === 'kneel' ? -rig.drop * 0.55 : -rig.drop;
      rig.scene.position.y += (sitY - rig.scene.position.y) * Math.min(1, dt * 8);
      if (label) {
        const low = ['sit', 'meditate'].includes(mode) ? 0.45 : mode === 'kneel' ? 0.5 : mode === 'bow' ? 0.2 : 0;
        label.pos.set(g.position.x, g.position.y + rig.ctx.height + 0.22 - low + rig.scene.position.y, g.position.z);
        label.state = s as any;
      }

      // IK 가중치 보간
      const w = ikW.current;
      const want = { pray: ['pray', 'gassho', 'bow', 'kneel'].includes(mode) ? 1 : 0, bow: mode === 'bow' ? 1 : 0, beads: mode === 'beads' ? 1 : 0, wave: mode === 'wave' ? 1 : 0, candle: mode === 'candle' ? 1 : 0 };
      for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] += (want[k] - w[k]) * Math.min(1, dt * 6);
      const B = rig.bones;
      if (!B.upperarm_r || !B.spine_03) return;
      rig.scene.updateMatrixWorld(true);
      if (mode === 'kneel') {
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(g.quaternion);
        rotateWorld(B.spine_01, right, -0.35); rotateWorld(B.spine_02, right, -0.25); rotateWorld(B.neck_01, right, -0.15);
      }
      if (w.bow > 0.01) {
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(g.quaternion);
        rotateWorld(B.spine_01, right, 0.22 * w.bow); rotateWorld(B.spine_02, right, 0.16 * w.bow); rotateWorld(B.neck_01, right, 0.15 * w.bow);
      }
      const chest = B.spine_03.getWorldPosition(new THREE.Vector3());
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(B.spine_03.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
      if (fwd.lengthSq() < 0.5) fwd.set(0, 0, 1).applyQuaternion(g.quaternion);
      const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fwd).normalize(); // 캐릭터의 왼쪽
      const gq = new THREE.Quaternion(); g.getWorldQuaternion(gq);
      if (w.pray > 0.01) {
        // 합장: 두 손을 가슴 앞 가운데로
        const tgt = chest.clone().addScaledVector(fwd, 0.2).add(new THREE.Vector3(0, -0.05, 0));
        twoBoneIK(B.upperarm_l, B.lowerarm_l, B.hand_l, tgt.clone().addScaledVector(side, 0.025), chest.clone().addScaledVector(side, 0.5).addScaledVector(fwd, -0.2).add(new THREE.Vector3(0, -0.4, 0)), w.pray);
        twoBoneIK(B.upperarm_r, B.lowerarm_r, B.hand_r, tgt.clone().addScaledVector(side, -0.025), chest.clone().addScaledVector(side, -0.5).addScaledVector(fwd, -0.2).add(new THREE.Vector3(0, -0.4, 0)), w.pray);
        // 손바닥이 마주 보고 손끝이 위로
        const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
        aimHand(B.hand_l, gq.clone().multiply(up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)), w.pray);
        aimHand(B.hand_r, gq.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)), w.pray);
      }
      if (w.beads > 0.01) {
        // 염주: 오른손은 가슴 앞에서 염주를 쥐고, 왼손은 아래에서 받친다
        const tr = chest.clone().addScaledVector(fwd, 0.28).addScaledVector(side, -0.06).add(new THREE.Vector3(0, -0.12, 0));
        const tl = chest.clone().addScaledVector(fwd, 0.26).addScaledVector(side, 0.08).add(new THREE.Vector3(0, -0.24, 0));
        twoBoneIK(B.upperarm_r, B.lowerarm_r, B.hand_r, tr, chest.clone().addScaledVector(side, -0.6).add(new THREE.Vector3(0, -0.5, 0)), w.beads);
        twoBoneIK(B.upperarm_l, B.lowerarm_l, B.hand_l, tl, chest.clone().addScaledVector(side, 0.6).add(new THREE.Vector3(0, -0.5, 0)), w.beads);
        // 엄지로 한 알씩 넘기는 손가락 움직임
        const flick = Math.max(0, Math.sin(t.current * 4)) * 0.5;
        if (B.thumb_02_r) B.thumb_02_r.rotation.z += -flick * w.beads;
        for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of ['01', '02', '03']) { const b = B[`${f}_${k}_r`]; if (b) b.rotation.z += -0.7 * w.beads; }
      }
      if (w.candle > 0.01) {
        // 촛불: 두 손으로 초를 가슴 아래에 받쳐 든다
        const tc = chest.clone().addScaledVector(fwd, 0.3).add(new THREE.Vector3(0, -0.2, 0));
        twoBoneIK(B.upperarm_r, B.lowerarm_r, B.hand_r, tc.clone().addScaledVector(side, -0.035), chest.clone().addScaledVector(side, -0.6).add(new THREE.Vector3(0, -0.5, 0)), w.candle);
        twoBoneIK(B.upperarm_l, B.lowerarm_l, B.hand_l, tc.clone().addScaledVector(side, 0.035).add(new THREE.Vector3(0, -0.03, 0)), chest.clone().addScaledVector(side, 0.6).add(new THREE.Vector3(0, -0.5, 0)), w.candle);
        for (const sd of ['l', 'r']) for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of ['01', '02', '03']) { const b = B[`${f}_${k}_${sd}`]; if (b) b.rotation.z += -0.6 * w.candle; }
      }
      if (w.wave > 0.01) {
        const tr = chest.clone().addScaledVector(side, -0.42).add(new THREE.Vector3(0, 0.42, 0)).addScaledVector(fwd, 0.1 + Math.sin(t.current * 10) * 0.08);
        twoBoneIK(B.upperarm_r, B.lowerarm_r, B.hand_r, tr, chest.clone().addScaledVector(side, -0.6).add(new THREE.Vector3(0, -0.3, 0)), w.wave);
      }
      // 소품 표시
      if (propR.current) {
        const show = mode === 'beads' ? 'beads' : mode === 'candle' ? 'candle' : mode === 'lantern' ? 'lantern' : '';
        for (const c of propR.current.children) c.visible = c.name === show;
        const ring = propR.current.getObjectByName('beads')?.getObjectByName('ring');
        if (ring) ring.rotation.z -= dt * 0.9; // 염주알이 손가락 사이로 한 알씩 굴러감
        // 소품은 손 위치를 따라가되, 방향은 세상 기준으로 똑바로(초는 위로, 등은 아래로, 염주는 몸 앞을 향해)
        if (show) {
          const hq = new THREE.Quaternion(); B.hand_r.getWorldQuaternion(hq);
          const wantQ = gq.clone();
          for (const c of propR.current.children) if (c.visible) c.quaternion.copy(hq.clone().invert().multiply(wantQ));
        }
      }
    });

    return (
      <group ref={(el) => { (root as any).current = el; if (typeof outerRef === 'function') outerRef(el); else if (outerRef) outerRef.current = el; }}
        onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}>
        <primitive object={rig.scene} />
        <group ref={propR}>
          <group name="beads" position={[0.08, 0, 0.02]} visible={false}><Beads /></group>
          <group name="candle" position={[0.07, 0.01, 0.03]} visible={false}><HeldCandle /></group>
          <group name="lantern" position={[0.09, 0, 0.02]} visible={false}><HeldLantern color={lanternColor} /></group>
        </group>
        <group ref={propL} />
      </group>
    );
  });
