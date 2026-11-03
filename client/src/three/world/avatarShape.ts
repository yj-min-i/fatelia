// 아바타 체형·얼굴 다듬기 — 원본(근육질 "슈퍼히어로" 비율) 몸 메시를 실행 중에 고친다.
// 1) 마른 체형: 각 정점을 자기 뼈의 축 쪽으로 당겨 팔·다리·몸통을 가늘게.
// 2) 얼굴: 얼굴 앞부분을 매끄럽게 펴(코·입술·눈두덩 요철 제거) 귀여운/두부상 얼굴 그림을 얹을 바탕을 만든다.
import * as THREE from 'three';

export type FaceId = 'doll' | 'cute' | 'tofu' | 'real';

// [가로(x), 앞뒤(z)] 줄임 비율. 몸통은 앞뒤를 더 줄여 가슴·복근 볼륨을 누른다
const SLIM: Record<string, [number, number]> = {
  upperarm_l: [0.6, 0.6], upperarm_r: [0.6, 0.6], lowerarm_l: [0.66, 0.66], lowerarm_r: [0.66, 0.66],
  thigh_l: [0.72, 0.72], thigh_r: [0.72, 0.72], calf_l: [0.74, 0.74], calf_r: [0.74, 0.74],
  spine_01: [0.78, 0.7], spine_02: [0.74, 0.55], spine_03: [0.74, 0.55], clavicle_l: [0.75, 0.6], clavicle_r: [0.75, 0.6], pelvis: [0.88, 0.8], neck_01: [0.68, 0.68],
};

/** 몸 메시 좌표 → 기준 자세 월드 좌표 */
export function bindSpace(body: THREE.SkinnedMesh): THREE.Matrix4 {
  if (body.userData.bindM) return (body.userData.bindM as THREE.Matrix4).clone();
  const i = body.skeleton.bones.findIndex((b) => b.name === 'pelvis');
  return body.skeleton.bones[i].matrixWorld.clone().multiply(body.skeleton.boneInverses[i]);
}

const cache = new Map<string, THREE.BufferGeometry>();

/** 마른 체형 + (선택) 얼굴 펴기를 적용한 새 몸 지오메트리. 같은 원본·옵션이면 재사용 */
export function shapedBodyGeometry(body: THREE.SkinnedMesh, cutHead: boolean, extra = 1): THREE.BufferGeometry {
  const src = body.geometry as THREE.BufferGeometry;
  const key = `${src.uuid}|${cutHead}|${extra}`;
  const hit = cache.get(key); if (hit) return hit;
  const g = src.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const si = g.getAttribute('skinIndex') as THREE.BufferAttribute, sw = g.getAttribute('skinWeight') as THREE.BufferAttribute;
  const bones = body.skeleton.bones;
  const M = bindSpace(body), Minv = M.clone().invert();
  // 뼈의 기준 자세 위치(월드)와 첫 자식 뼈까지의 선분
  const bp = bones.map((_, i) => new THREE.Vector3().applyMatrix4(M.clone().multiply(body.skeleton.boneInverses[i].clone().invert())));
  const childOf = bones.map((b) => { const c = b.children.find((x) => (x as THREE.Bone).isBone); return c ? bones.indexOf(c as THREE.Bone) : -1; });
  const proj = (i: number, p: THREE.Vector3, out: THREE.Vector3) => {
    const a = bp[i], ci = childOf[i];
    if (ci < 0) return out.copy(a);
    const b = bp[ci], ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    return out.copy(a).addScaledVector(ab, t);
  };
  const n = pos.count, P = new Float32Array(n * 3), v = new THREE.Vector3(), acc = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    acc.set(0, 0, 0); let wsum = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k); if (w <= 0) continue;
      const bi = si.getComponent(i, k), f = SLIM[bones[bi]?.name] ?? [1, 1];
      proj(bi, v, q);
      const e = f[0] < 1 ? extra : 1; const d = v.clone().sub(q); d.x *= f[0] * e; d.z *= f[1] * e;
      acc.addScaledVector(q.clone().add(d), w); wsum += w;
    }
    if (wsum > 0) acc.multiplyScalar(1 / wsum); else acc.copy(v);
    P[i * 3] = acc.x; P[i * 3 + 1] = acc.y; P[i * 3 + 2] = acc.z;
  }
  smoothMuscles(g, P, bones, si, sw);
  if (cutHead) {
    // 그림 얼굴용 둥근 머리로 바꿀 때: 머리뼈에 주로 붙은 삼각형(두상·얼굴)을 지운다
    const hi = bones.findIndex((b) => b.name === 'Head');
    const hw = (i: number) => { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); return w; };
    const idx = g.getIndex()!, keep: number[] = [];
    for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (Math.min(hw(a), hw(b), hw(c)) < 0.6) keep.push(a, b, c); }
    g.setIndex(keep);
  }
  // 다시 몸 메시 좌표로
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(Minv); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeVertexNormals();
  cache.set(key, g);
  return g;
}

/** 근육 굴곡 펴기: 몸통·팔다리 정점을 Taubin 평활(줄어듦 적음)로 매끈하게. 손·발·머리는 그대로 */
const SMOOTH_BONES = /^(spine_0[123]|pelvis|neck_01|clavicle_[lr]|upperarm_[lr]|lowerarm_[lr]|thigh_[lr]|calf_[lr])$/;
function smoothMuscles(g: THREE.BufferGeometry, P: Float32Array, bones: THREE.Bone[], si: THREE.BufferAttribute, sw: THREE.BufferAttribute) {
  const n = P.length / 3;
  const keyOf = (i: number) => `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
  const id = new Int32Array(n), groups = new Map<string, number>(); let m = 0;
  for (let i = 0; i < n; i++) { const k = keyOf(i); let gid = groups.get(k); if (gid === undefined) { gid = m++; groups.set(k, gid); } id[i] = gid; }
  const nb: number[][] = Array.from({ length: m }, () => []);
  const idx = g.getIndex()!;
  const link = (a: number, b: number) => { if (!nb[a].includes(b)) nb[a].push(b); };
  for (let t = 0; t < idx.count; t += 3) {
    const a = id[idx.getX(t)], b = id[idx.getX(t + 1)], c = id[idx.getX(t + 2)];
    link(a, b); link(a, c); link(b, a); link(b, c); link(c, a); link(c, b);
  }
  const W = new Float32Array(m), Q = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (SMOOTH_BONES.test(bones[si.getComponent(i, k)]?.name ?? '')) w += sw.getComponent(i, k);
    const gi = id[i]; W[gi] = Math.max(W[gi], w); Q[gi * 3] = P[i * 3]; Q[gi * 3 + 1] = P[i * 3 + 1]; Q[gi * 3 + 2] = P[i * 3 + 2];
  }
  const tmp = new Float32Array(m * 3);
  const pass = (lam: number) => {
    tmp.set(Q);
    for (let gi = 0; gi < m; gi++) {
      const w = W[gi]; if (w <= 0.01 || !nb[gi].length) continue;
      let sx = 0, sy = 0, sz = 0; for (const j of nb[gi]) { sx += tmp[j * 3]; sy += tmp[j * 3 + 1]; sz += tmp[j * 3 + 2]; }
      const c = nb[gi].length, k = lam * w;
      Q[gi * 3] += (sx / c - tmp[gi * 3]) * k; Q[gi * 3 + 1] += (sy / c - tmp[gi * 3 + 1]) * k; Q[gi * 3 + 2] += (sz / c - tmp[gi * 3 + 2]) * k;
    }
  };
  for (let it = 0; it < 14; it++) { pass(0.55); pass(-0.57); }
  for (let i = 0; i < n; i++) { const gi = id[i]; P[i * 3] = Q[gi * 3]; P[i * 3 + 1] = Q[gi * 3 + 1]; P[i * 3 + 2] = Q[gi * 3 + 2]; }
}

/** 얼굴 그림(투명 바탕 위 눈·눈썹·볼터치·입) */
function faceTexture(style: FaceId, hair: string, eye: string) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  // 구면 조각 전체에 늘어나므로 그림을 가운데 기준으로 크게
  g.translate(S / 2, S * 0.5); g.scale(1.75, 1.6); g.translate(-S / 2, -S * 0.5);
  const ex = 0.27 * S, ey = 0.5 * S;
  if (style === 'doll') {
    // 인형 같은 세미 리얼 얼굴: 아몬드형 큰 눈(아이라인·속눈썹), 가는 아치형 눈썹, 작은 코, 윤기 있는 작은 입술
    const brow = new THREE.Color(hair).multiplyScalar(0.7).getStyle();
    for (const [sx, side] of [[S / 2 - ex / 2 - 14, -1], [S / 2 + ex / 2 + 14, 1]] as const) {
      const w = 52, h1 = 40, h2 = 22, ox = sx + side * w, ix = sx - side * w;
      const eye = new Path2D();
      eye.moveTo(ix, ey + 3);
      eye.bezierCurveTo(ix + side * w * 0.45, ey - h1, ox - side * w * 0.35, ey - h1 * 1.05, ox, ey - 5);
      eye.bezierCurveTo(ox - side * w * 0.4, ey + h2, ix + side * w * 0.4, ey + h2 * 1.05, ix, ey + 3);
      g.fillStyle = '#fbf7f4'; g.fill(eye);
      g.save(); g.clip(eye);
      const ir = g.createRadialGradient(sx, ey + 3, 3, sx, ey + 1, 33);
      ir.addColorStop(0, '#120c0c'); ir.addColorStop(0.35, '#3a2216'); ir.addColorStop(0.8, '#7a5236'); ir.addColorStop(1, '#2a1810');
      g.fillStyle = ir; g.beginPath(); g.arc(sx, ey + 2, 33, 0, 7); g.fill();
      g.fillStyle = '#0a0606'; g.beginPath(); g.arc(sx, ey + 1, 12, 0, 7); g.fill();
      g.fillStyle = 'rgba(40,20,20,.35)'; g.fillRect(sx - 60, ey - 40, 120, 22); // 윗눈꺼풀 그림자
      g.restore();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(sx - 9 * side, ey - 10, 8, 9, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(sx + 10 * side, ey + 11, 4, 0, 7); g.fill();
      // 아이라인 + 꼬리
      g.strokeStyle = '#1a1012'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(ix + side * 4, ey); g.bezierCurveTo(ix + side * w * 0.45, ey - h1 - 1, ox - side * w * 0.35, ey - h1 * 1.05 - 1, ox, ey - 5); g.lineTo(ox + side * 9, ey - 11); g.stroke();
      g.lineWidth = 2.2; for (let k = 0; k < 4; k++) { const t = 0.55 + k * 0.13, x = ix + (ox - ix) * t, y = ey - h1 * (0.95 - (t - 0.55) * 1.2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * 7, y - 9 + k); g.stroke(); }
      g.strokeStyle = 'rgba(60,30,30,.45)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(ix + side * 10, ey + 8); g.bezierCurveTo(ix + side * w * 0.6, ey + h2 + 2, ox - side * w * 0.3, ey + h2, ox - side * 3, ey); g.stroke();
      // 쌍꺼풀 선
      g.strokeStyle = 'rgba(90,50,40,.4)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(ix + side * 12, ey - h1 * 0.75); g.bezierCurveTo(ix + side * w * 0.6, ey - h1 - 12, ox - side * w * 0.3, ey - h1 - 10, ox - side * 2, ey - 14); g.stroke();
      // 눈썹
      g.strokeStyle = brow; g.lineWidth = 6;
      g.beginPath(); g.moveTo(ix + side * 2, ey - 56); g.quadraticCurveTo(sx + side * 6, ey - 76, ox + side * 8, ey - 60); g.stroke();
      // 볼터치
      const bl = g.createRadialGradient(sx + 6 * side, ey + 58, 2, sx + 6 * side, ey + 58, 34);
      bl.addColorStop(0, 'rgba(255,135,150,.33)'); bl.addColorStop(1, 'rgba(255,135,150,0)');
      g.fillStyle = bl; g.beginPath(); g.ellipse(sx + 6 * side, ey + 58, 34, 20, 0, 0, 7); g.fill();
    }
    // 코: 그림자 선과 작은 콧볼
    g.strokeStyle = 'rgba(120,70,50,.35)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(S / 2 - 9, 0.635 * S); g.quadraticCurveTo(S / 2, 0.65 * S, S / 2 + 9, 0.635 * S); g.stroke();
    g.fillStyle = 'rgba(120,60,50,.3)'; for (const dx of [-6, 6]) { g.beginPath(); g.ellipse(S / 2 + dx, 0.64 * S, 3, 2, 0, 0, 7); g.fill(); }
    // 입술
    const my = 0.725 * S, mw = 31;
    const lip = new Path2D();
    lip.moveTo(S / 2 - mw, my); lip.quadraticCurveTo(S / 2 - mw * 0.5, my - 9, S / 2, my - 5); lip.quadraticCurveTo(S / 2 + mw * 0.5, my - 9, S / 2 + mw, my);
    lip.quadraticCurveTo(S / 2, my + 22, S / 2 - mw, my);
    const lg = g.createLinearGradient(0, my - 9, 0, my + 12); lg.addColorStop(0, '#d9667a'); lg.addColorStop(1, '#e98a96');
    g.fillStyle = lg; g.fill(lip);
    g.strokeStyle = 'rgba(140,40,60,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(S / 2 - mw + 2, my); g.quadraticCurveTo(S / 2, my + 3, S / 2 + mw - 2, my); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(S / 2 + 4, my + 8, 9, 3, 0, 0, 7); g.fill();
  } else if (style === 'tofu') {
    // 예시 그림처럼 단순한 세로 타원 눈과 작은 미소
    for (const sx of [S / 2 - ex / 2 - 4, S / 2 + ex / 2 + 4]) {
      g.fillStyle = '#17121a'; g.beginPath(); g.ellipse(sx, ey + 4, 17, 25, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(sx - 5, ey - 6, 5.5, 7, 0, 0, 7); g.fill();
      const bl = g.createRadialGradient(sx, ey + 48, 2, sx, ey + 48, 26);
      bl.addColorStop(0, 'rgba(255,130,150,.35)'); bl.addColorStop(1, 'rgba(255,130,150,0)');
      g.fillStyle = bl; g.beginPath(); g.ellipse(sx, ey + 48, 26, 16, 0, 0, 7); g.fill();
    }
    g.strokeStyle = '#2a2026'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(S / 2 - 26, 0.72 * S); g.quadraticCurveTo(S / 2 + 4, 0.75 * S, S / 2 + 30, 0.7 * S); g.stroke();
  } else {
    // 귀여운 큰 눈: 홍채 그라데이션, 큰 반짝임, 위 속눈썹, 둥근 눈썹, 볼터치
    for (const [sx, side] of [[S / 2 - ex / 2 - 6, -1], [S / 2 + ex / 2 + 6, 1]] as const) {
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(sx, ey, 36, 42, 0, 0, 7); g.fill();
      const ir = g.createRadialGradient(sx, ey + 6, 4, sx, ey + 4, 36);
      ir.addColorStop(0, '#120c14'); ir.addColorStop(0.45, eye); ir.addColorStop(1, '#1a1220');
      g.fillStyle = ir; g.beginPath(); g.ellipse(sx, ey + 4, 30, 37, 0, 0, 7); g.fill();
      g.fillStyle = '#0c080e'; g.beginPath(); g.ellipse(sx, ey + 6, 13, 16, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(sx - 11 * side, ey - 10, 10, 12, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(sx + 9 * side, ey + 18, 5, 0, 7); g.fill();
      g.strokeStyle = '#1b1218'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.ellipse(sx, ey + 2, 39, 44, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(sx + 36 * side, ey - 18); g.lineTo(sx + 48 * side, ey - 28); g.stroke();
      g.strokeStyle = hair; g.lineWidth = 7;
      g.beginPath(); g.moveTo(sx - 28, ey - 66); g.quadraticCurveTo(sx, ey - 78, sx + 28, ey - 66); g.stroke();
      const bl = g.createRadialGradient(sx + 6 * side, ey + 70, 2, sx + 6 * side, ey + 70, 34);
      bl.addColorStop(0, 'rgba(255,120,150,.5)'); bl.addColorStop(1, 'rgba(255,120,150,0)');
      g.fillStyle = bl; g.beginPath(); g.ellipse(sx + 6 * side, ey + 70, 34, 22, 0, 0, 7); g.fill();
    }
    g.strokeStyle = '#8a3a48'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(S / 2 - 16, 0.73 * S); g.quadraticCurveTo(S / 2, 0.755 * S, S / 2 + 16, 0.73 * S); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** 그림 얼굴 머리: 원래 두상 크기에 맞춘 둥근 "두부" 머리 + 앞면에 얼굴 그림. Head 뼈의 자식으로 붙인다 */
export function headMesh(body: THREE.SkinnedMesh, style: Exclude<FaceId, 'real'>, skin: string, hair: string): THREE.Group {
  const g = body.geometry as THREE.BufferGeometry, src = (body.userData.origGeo as THREE.BufferGeometry) ?? g;
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const si = src.getAttribute('skinIndex') as THREE.BufferAttribute, sw = src.getAttribute('skinWeight') as THREE.BufferAttribute;
  const bones = body.skeleton.bones, hi = bones.findIndex((b) => b.name === 'Head'), M = bindSpace(body);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
    if (w > 0.6) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(M));
  }
  const c = box.getCenter(new THREE.Vector3()), e = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const rx = e.x * 0.98, ry = e.y * 0.9, rz = e.z * 0.9;
  c.y += e.y * 0.06; c.z -= e.z * 0.04;
  // 기준 자세 월드 → Head 뼈 로컬
  const boneW = M.clone().multiply(body.skeleton.boneInverses[hi].clone().invert());
  const toLocal = boneW.clone().invert().multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)).multiply(new THREE.Matrix4().makeScale(rx, ry, rz));
  const grp = new THREE.Group(); grp.name = 'toon-head';
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 });
  // 인형 얼굴은 갸름한 달걀형(턱 쪽이 좁아지는 V라인)
  const shape = (geo: THREE.BufferGeometry) => {
    if (style !== 'doll') return geo;
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 1.012, k = y < 0 ? 1 - 0.3 * Math.pow(-y, 1.5) : 1, kz = y < 0 ? 1 - 0.12 * Math.pow(-y, 1.5) : 1;
      p.setXYZ(i, p.getX(i) * k * 0.94, p.getY(i) * 1.06, p.getZ(i) * kz);
    }
    geo.computeVertexNormals(); return geo;
  };
  const head = new THREE.Mesh(shape(new THREE.SphereGeometry(1, 40, 28)), skinMat);
  head.geometry.applyMatrix4(toLocal); head.castShadow = true;
  // 얼굴 그림: 앞쪽 일부만 덮는 조금 큰 구면 조각(UV가 0..1로 펴진다)
  const face = new THREE.Mesh(shape(new THREE.SphereGeometry(1.012, 32, 24, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.85, 1.75)),
    new THREE.MeshStandardMaterial({ map: faceTexture(style, hair, '#5a3a24'), transparent: true, alphaTest: 0.04, roughness: 0.35, depthWrite: false }));
  face.geometry.applyMatrix4(toLocal); face.renderOrder = 2;
  // 귀(작은 반구)
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMat);
    ear.geometry.applyMatrix4(boneW.clone().invert().multiply(new THREE.Matrix4().makeTranslation(c.x + sx * rx * 0.97, c.y - ry * 0.08, c.z)).multiply(new THREE.Matrix4().makeScale(rx * 0.16, ry * 0.24, rz * 0.18)));
    grp.add(ear);
  }
  grp.add(head, face);
  return grp;
}
