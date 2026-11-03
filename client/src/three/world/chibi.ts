// 둥글고 단순한 2~3등신 아바타(여자·남자 2종). 원래 사람 모델의 뼈대와 동작은 그대로 쓰고,
// 몸은 숨긴 뒤 각 뼈에 둥근 도형(머리·몸통·팔다리·손·신발·머리카락)과 판타지풍 순례자 옷을 단단히 붙인다.
// 그래서 걷기·앉기·합장·절·염주·촛불 같은 기존 동작과 손 소품이 그대로 움직인다.
import * as THREE from 'three';
import type { AvatarLook } from './HumanAvatar';

/** 뼈 크기 배율: 몸통·팔·다리를 짧게(자식 뼈에 곱해짐) */
export const CHIBI_SCALES: Record<string, number> = {
  spine_01: 0.86, spine_02: 0.86, spine_03: 0.86, upperarm_l: 0.82, upperarm_r: 0.82, thigh_l: 0.56, thigh_r: 0.56,
};

const up = new THREE.Vector3(0, 1, 0);

/** 피부·머리·옷 재질 묶음 */
function mats(look: AvatarLook) {
  const std = (color: THREE.ColorRepresentation, rough = 0.7, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: rough, sheen: 0.4, sheenRoughness: 0.7, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), ...extra });
  const robe = new THREE.Color(look.topColor), accent = new THREE.Color(look.bottomColor);
  return {
    skin: new THREE.MeshPhysicalMaterial({ color: look.skin, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color('#ffd9c9') }),
    hair: new THREE.MeshPhysicalMaterial({ color: look.hairColor, roughness: 0.45, clearcoat: 0.3 }),
    robe: std(robe),
    under: std(robe.clone().multiplyScalar(0.86)),
    accent: std(accent, 0.6),
    shoes: new THREE.MeshPhysicalMaterial({ color: look.shoes, roughness: 0.5, clearcoat: 0.4 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e2c27a', metalness: 0.75, roughness: 0.32, emissive: '#5a4012', emissiveIntensity: 0.25 }),
    face: null as THREE.Material | null,
  };
}

/** 뜬 눈·볼터치·작은 미소 */
function smileFace() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const sx of [S * 0.36, S * 0.64]) {
    // 뜬 눈: 짙은 갈색 세로 타원 + 작은 반짝임 두 개
    g.fillStyle = '#2a1c1a'; g.beginPath(); g.ellipse(sx, S * 0.5, 21, 29, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(sx - 6, S * 0.5 - 11, 7, 8, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(sx + 6, S * 0.5 + 11, 3.5, 0, 7); g.fill();
    const bl = g.createRadialGradient(sx, S * 0.62, 2, sx, S * 0.62, 46);
    bl.addColorStop(0, 'rgba(240,110,110,.55)'); bl.addColorStop(1, 'rgba(240,110,110,0)');
    g.fillStyle = bl; g.beginPath(); g.ellipse(sx, S * 0.62, 48, 30, 0, 0, 7); g.fill();
  }
  g.strokeStyle = '#4a2a26'; g.lineWidth = 8;
  g.beginPath(); g.arc(S / 2, S * 0.6, 26, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** 별 모양 장식 */
function starShape(r0: number, r1: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r1 : r0; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return s;
}

export interface ChibiBuild { parts: THREE.Object3D[]; dispose: () => void; headTop: number }

/**
 * 기준 자세에서 뼈 위치를 재어 부품을 만든 뒤, 각 부품을 뼈의 자식으로 붙인다.
 * 부품의 월드 크기가 정확히 원하는 크기가 되도록 (뼈 월드 행렬)⁻¹을 곱해 붙인다.
 */
export function buildChibi(bones: Record<string, THREE.Bone>, look: AvatarLook, root: THREE.Object3D): ChibiBuild {
  const M = mats(look);
  M.robe.side = THREE.DoubleSide; M.under.side = THREE.DoubleSide;
  // 아바타 자신의 좌표계(앞 = +z) 기준으로 잰다 — 방향·위치가 어디든 같은 모양이 나오게
  const base = root.matrixWorld.clone().invert();
  const BW = (b: THREE.Bone) => base.clone().multiply(b.matrixWorld);
  const geos: THREE.BufferGeometry[] = [], parts: THREE.Object3D[] = [];
  const P = (n: string) => new THREE.Vector3().setFromMatrixPosition(BW(bones[n]));
  const attach = (bone: string, mesh: THREE.Mesh) => {
    const b = bones[bone]; if (!b) return;
    mesh.updateMatrix();
    const local = BW(b).invert().multiply(mesh.matrix);
    local.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    b.add(mesh); parts.push(mesh); geos.push(mesh.geometry);
  };
  const capsule = (bone: string, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, rEnd?: number) => {
    const len = Math.max(0.001, a.distanceTo(b));
    const geo = rEnd === undefined ? new THREE.CapsuleGeometry(r, len, 6, 16) : new THREE.CylinderGeometry(rEnd, r, len, 18);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    attach(bone, m);
  };
  const blob = (bone: string, c: THREE.Vector3, s: [number, number, number], mat: THREE.Material, seg = 24) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), mat);
    m.position.copy(c); m.scale.set(...s); attach(bone, m); return m;
  };
  const lathe = (bone: string, pts: [number, number][], y0: number, mat: THREE.Material, open = false, sx = 1, sz = 0.85, zOff = 0) => {
    const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32);
    if (open) (mat as THREE.Material).side = THREE.DoubleSide;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y0, zOff); m.scale.set(sx, 1, sz);
    const pel = P('pelvis'); m.position.x = pel.x; m.position.z += pel.z;
    attach(bone, m); return m;
  };
  const torus = (bone: string, c: THREE.Vector3, r: number, tube: number, mat: THREE.Material, sx = 1, sz = 0.85) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 36), mat);
    m.position.copy(c); m.rotation.x = Math.PI / 2; m.scale.set(sx, sz, 1); attach(bone, m); return m;
  };

  const f = look.body === 'f';
  const pelvis = P('pelvis'), chest = P('spine_03'), neck = P('neck_01'), head = P('Head');
  const waistY = P('spine_01').y, shoulderY = P('upperarm_l').y;
  // ── 머리: 크고 둥근 머리(살짝 넓적), 귀, 얼굴 그림 ──
  const HR = 0.2;
  const hc = head.clone().add(new THREE.Vector3(0, HR * 0.72, 0.01));
  blob('Head', hc, [HR * 1.04, HR * 0.98, HR * 0.98], M.skin, 40);
  for (const sx of [-1, 1]) blob('Head', hc.clone().add(new THREE.Vector3(sx * HR * 1.0, -HR * 0.08, 0)), [HR * 0.15, HR * 0.21, HR * 0.13], M.skin, 14);
  const faceTex = smileFace();
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, alphaTest: 0.04, roughness: 0.5, depthWrite: false });
  M.face = faceMat;
  {
    const fg = new THREE.SphereGeometry(1.01, 32, 24, Math.PI / 2 - 0.9, 1.8, Math.PI / 2 - 0.75, 1.55);
    const m = new THREE.Mesh(fg, faceMat); m.position.copy(hc); m.scale.set(HR * 1.04, HR * 0.98, HR * 0.98); m.renderOrder = 2; attach('Head', m);
  }
  // ── 머리카락: 대머리(스님)는 생략 ──
  const monk = look.hair === 'buzzed';
  M.hair.side = THREE.DoubleSide;
  const hairCap = (r: number, win: number, theta: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 44, 30, Math.PI / 2 + win, Math.PI * 2 - 2 * win, 0, theta), M.hair);
    m.position.copy(hc); m.scale.set(HR * 1.04, HR * 1.0, HR * 1.0); attach('Head', m);
  };
  const fringe = (r: number, half: number, theta: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 12, Math.PI / 2 - half, half * 2, 0, theta), M.hair);
    m.position.copy(hc); m.scale.set(HR * 1.04, HR * 1.0, HR * 1.0); attach('Head', m);
  };
  if (!monk) {
    // 머리카락: 매끈한 한 덩어리 머리(얼굴 부분만 뚫음) + 끝이 살짝 물결진 앞머리. 덩어리를 여러 개 붙이면 지저분해 보여서 한 장으로 만든다
    M.hair.clearcoat = 0.1; M.hair.roughness = 0.5; M.hair.sheen = 0.7; M.hair.sheenRoughness = 0.45; M.hair.sheenColor = new THREE.Color(look.hairColor).lerp(new THREE.Color('#ffffff'), 0.4);
    const place = (geo: THREE.BufferGeometry) => { const m = new THREE.Mesh(geo, M.hair); m.position.copy(hc); m.scale.set(HR * 1.04, HR, HR); attach('Head', m); return m; };
    const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }; // e0>e1도 허용
    const chestL = (hc.y - (P('spine_03').y - 0.04)) / HR; // 머리 중심~가슴 길이(머리 반지름 단위)
    // 머리 한 장: 얼굴 쪽은 잘라내지 않고 머리 안쪽으로 부드럽게 말아 넣어(곡선 헤어라인), 끝선이 각지지 않게 한다
    {
      const R0 = 1.07, g = new THREE.SphereGeometry(R0, 80, 64);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const n = p.count, orig = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const ux = p.getX(i) / R0, uy = p.getY(i) / R0, uz = p.getZ(i) / R0;
        orig[i * 3] = ux; orig[i * 3 + 1] = uy; orig[i * 3 + 2] = uz;
        // 헤어라인(앞에서 본 높이). 계단처럼 꺾이지 않게 이마 → 관자놀이 → 옆머리가 한 줄의 사선으로 이어진다
        const ax = Math.abs(ux), sideDrop = (k: number, from: number) => k * Math.max(0, ax - from) ** 1.15;
        const hl = f
          ? 0.44 - 0.3 * Math.abs(ux - 0.1) - sideDrop(1.9, 0.55)          // 여자: 가르마(조금 오른쪽)에서 양옆으로 사선으로 내려오는 커튼 앞머리
          : 0.5 - 0.24 * (ux + 0.45) - sideDrop(1.2, 0.6);                 // 남자: 왼쪽 가르마에서 오른쪽으로 비스듬히 넘긴 앞머리
        const front = THREE.MathUtils.smoothstep(uz, -0.05, 0.3);
        const dFace = hl - uy;                                               // 얼굴 쪽으로 들어간 정도(+면 얼굴)
        let tuck = smooth(-0.03, 0.12, dFace) * front;
        if (!f) {
          // 남자: 귀 아래 옆머리·목덜미는 둥글게 짧아진다(구레나룻이 뚝 끊기지 않게 서서히)
          const sideness = smooth(0.5, 0.95, Math.abs(ux)) * smooth(-0.3, 0.2, uz);
          tuck = Math.max(tuck, smooth(-0.02, -0.3, uy) * Math.max(sideness, front), smooth(-0.32, -0.6, uy));
        }
        let rr = THREE.MathUtils.lerp(1, 0.84, tuck);
        if (!f && uy > 0) rr *= 1 + 0.04 * uy;                                // 정수리 볼륨
        // 가르마: 정수리에서 앞쪽으로 난 얕은 골
        { const px = f ? 0.1 : -0.45, w = Math.exp(-(((ux - px) / 0.045) ** 2)) * smooth(0.2, 0.6, uy) * smooth(-0.6, 0.1, uz); rr *= 1 - 0.035 * w; }
        let x = ux * R0 * rr, y = uy * R0 * rr, z = uz * R0 * rr;
        if (f && uy < 0) {
          // 긴 머리: 아래 반구를 가슴까지 늘인다. 방향은 그대로 두고 반지름만 부드럽게 바꿔 매끈한 면을 유지
          const t = Math.min(1, -uy);
          // 앞쪽 가운데를 양옆으로 갈라 열어 둔다(각도 θ: 0 = 정면). 열림은 턱 아래로 갈수록 서서히
          const th = Math.atan2(ux, uz), open = 0.8 * smooth(0.02, 0.3, t);
          const th2 = Math.sign(th || 1) * (open + (Math.PI - open) * (Math.abs(th) / Math.PI));
          const dx = Math.sin(th2), dz = Math.cos(th2);
          const s2 = smooth(0.15, 0.6, t);
          let R = R0 * THREE.MathUtils.lerp(1.0, 0.9, s2);
          if (t > 0.86) R *= Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)); // 끝은 둥글게
          R *= THREE.MathUtils.lerp(rr, 1, s2);
          x = dx * R; z = dz * R * THREE.MathUtils.lerp(1, 0.74, s2) - 0.24 * s2;
          y = THREE.MathUtils.lerp(uy * R0 * rr, -t * (chestL - 0.15) - 0.02, s2);
        }
        p.setXYZ(i, x, y, z);
      }
      if (f) {
        // 여자: 턱 아래로는 앞이 열려 옆머리가 어깨 앞으로 자연스럽게 내려온다
        const idx = g.getIndex()!, keep: number[] = [];
        // 정면 가운데 이음매(왼쪽·오른쪽으로 갈라진 곳)를 가로지르는 삼각형만 뺀다 → 끝선이 세로로 곧게 떨어짐
        const side = (i: number) => (orig[i * 3] >= 0 ? 1 : -1);
        const low = (i: number) => orig[i * 3 + 1] < -0.02 && orig[i * 3 + 2] > 0;
        for (let t = 0; t < idx.count; t += 3) {
          const a2 = idx.getX(t), b2 = idx.getX(t + 1), c2 = idx.getX(t + 2);
          const crosses = (low(a2) || low(b2) || low(c2)) && !(side(a2) === side(b2) && side(b2) === side(c2));
          if (!crosses) keep.push(a2, b2, c2);
        }
        g.setIndex(keep);
      }
      g.computeVertexNormals();
      place(g);
    }
  }
  // 아래옷 색: 남자 바지는 망토 색을 어둡게, 여자 치마는 망토 색을 조금 어둡게
  const pantsMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.bottomColor).multiplyScalar(0.55), roughness: 0.7, side: THREE.DoubleSide });
  const skirtMat = M.accent.clone(); skirtMat.color.multiplyScalar(0.82); skirtMat.side = THREE.DoubleSide;
  // ── 목·몸통 ──
  capsule('neck_01', neck, head, 0.045, M.skin);
  const tw = f ? 0.135 : 0.15; // 몸통 반지름
  const torsoTop = shoulderY + 0.02 - chest.y, torsoBot = pelvis.y - 0.05;
  // 상의(둥근 목 니트 튜닉)
  lathe('spine_02', [[0.001, torsoTop], [tw * 0.55, torsoTop], [tw * 0.92, torsoTop - 0.035], [tw, torsoTop - 0.09], [tw * 0.97, -0.02 - (chest.y - waistY) * 0.3]], chest.y, M.robe);
  lathe('pelvis', [[tw * 0.95, waistY - pelvis.y + 0.06], [tw * 1.02, 0], [tw * 0.92, torsoBot - pelvis.y + 0.02], [0.001, torsoBot - pelvis.y]], pelvis.y, monk ? M.robe : f ? skirtMat : pantsMat);
  torus('spine_03', new THREE.Vector3(chest.x, shoulderY + 0.02, chest.z), 0.06, 0.012, M.under, 1, 1); // 니트 목 둘레
  const kneeY = P('calf_l').y;
  if (monk) {
    // 스님: 회색 승복 + 왼어깨에서 내려오는 가사(한국 사찰 승복 형태)
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.36, 0.012), M.accent);
    m.position.set(chest.x - 0.005, (shoulderY + waistY) / 2 - 0.02, chest.z + tw * 0.86 + 0.004); m.rotation.z = -0.62; attach('spine_02', m);
    const back = m.clone(); back.geometry = m.geometry.clone(); back.position.z = chest.z - tw * 0.86 - 0.004; back.rotation.z = 0.62; attach('spine_02', back);
    const top = waistY - 0.02, hemY = (pelvis.y + kneeY) / 2, h = top - hemY;
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(tw, tw * 1.18, h, 32, 1, true), M.robe);
    robe.position.set(pelvis.x, top - h / 2, pelvis.z); robe.scale.set(1, 1, 0.86); attach('pelvis', robe);
  } else {
    // 여행자 망토: 앞이 트인 짧은 망토(엉덩이까지) + 목 뒤에 접힌 후드 + 별 모양 여밈 장식
    const capeTop = shoulderY + 0.035, capeBot = pelvis.y - 0.02, ch = capeTop - capeBot;
    const capeMat = M.accent.clone(); capeMat.side = THREE.DoubleSide;
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.085, tw * 1.42, ch, 40, 6, true, 0.75, Math.PI * 2 - 1.5), capeMat);
    // 위쪽은 어깨에 붙고 아래로 갈수록 퍼지도록 살짝 둥글게
    const cp = cape.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) { const y = cp.getY(i), t = 0.5 - y / ch; const k = 1 + Math.sin(Math.min(1, t * 2.2) * Math.PI / 2) * 0.12 - t * 0.12; cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); }
    cape.geometry.computeVertexNormals();
    cape.position.set(chest.x, capeTop - ch / 2, chest.z); cape.scale.set(1, 1, 0.9); attach('spine_03', cape);
    blob('spine_03', new THREE.Vector3(chest.x, shoulderY + 0.03, chest.z - tw * 0.95), [tw * 0.95, 0.06, 0.07], capeMat, 20); // 접힌 후드
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.026, 0.011), { depth: 0.008, bevelEnabled: false }), M.gold);
    star.position.set(chest.x, shoulderY - 0.005, chest.z + 0.085 * 0.9 + 0.01); attach('spine_03', star);
    // 아래옷: 여자는 무릎 위 A라인 치마, 남자는 바지(다리에서 처리)
    if (f) {
      const top = waistY - 0.01, hemY = kneeY + 0.02, h = top - hemY;
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(tw * 0.98, tw * 1.42, h, 36, 1, true), skirtMat);
      skirt.position.set(pelvis.x, top - h / 2, pelvis.z); skirt.scale.set(1, 1, 0.86); attach('pelvis', skirt);
    }
  }
  // ── 팔: 소매(상의 색) + 둥근 손 ──
  for (const s of ['l', 'r']) {
    const ua = P('upperarm_' + s), la = P('lowerarm_' + s), hd = P('hand_' + s);
    capsule('upperarm_' + s, ua, la, 0.05, M.robe);
    capsule('lowerarm_' + s, la, hd, 0.047, M.robe);
    const dir = hd.clone().sub(la).normalize();
    blob('hand_' + s, hd.clone().addScaledVector(dir, 0.035), [0.045, 0.045, 0.045], M.skin, 18);
  }
  // ── 다리: 여자는 타이츠, 남자·스님은 바지 + 짧은 부츠 ──
  const legMat = monk ? M.robe : f ? new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.shoes).lerp(new THREE.Color('#ffffff'), 0.25), roughness: 0.6 }) : pantsMat;
  for (const s of ['l', 'r']) {
    const th = P('thigh_' + s), ca = P('calf_' + s), ft = P('foot_' + s), ball = bones['ball_' + s] ? P('ball_' + s) : ft.clone().add(new THREE.Vector3(0, -0.04, 0.08));
    capsule('thigh_' + s, th, ca, 0.062, legMat);
    capsule('calf_' + s, ca, ft, 0.055, legMat);
    blob('foot_' + s, ft.clone().lerp(ball, 0.55).add(new THREE.Vector3(0, -0.02, 0.0)), [0.064, 0.052, 0.095], M.shoes, 20);
    if (!monk) capsule('calf_' + s, ca.clone().lerp(ft, 0.62), ft, 0.063, M.shoes, 0.066); // 부츠 목
  }
  const headTop = hc.y + HR;
  return {
    parts, headTop,
    dispose() {
      for (const p of parts) p.removeFromParent();
      for (const g of geos) g.dispose();
      faceTex.dispose();
    },
  };
}
