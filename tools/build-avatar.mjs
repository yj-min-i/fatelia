// Quaternius Universal Base Characters(CC0) + 헤어스타일 + Universal Animation Library 1·2(CC0)를
// 웹용 GLB로 합치는 스크립트. 사용: node build-avatar.mjs <작업폴더> <출력폴더>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, textureCompress, meshopt, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import path from 'node:path';

const [, , W, OUT] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const HAIRS = ['Hair_Long', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Beard'];

async function buildBody(name, browName) {
  const doc = await io.read(path.join(W, `${name}.gltf`));
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const bodySkin = root.listSkins()[0];
  const jointByName = new Map(bodySkin.listJoints().map((j) => [j.getName(), j]));
  // 기본 포함된 눈썹/머리 메시 이름 정리
  for (const n of root.listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    const mn = m.getName();
    if (/Eyes|Face\.001/.test(mn)) n.setName('Eyes');
    else if (/Eyebrows|^Face$/.test(mn)) n.setName('Eyebrows');
    else if (n.getSkin()) n.setName('Body');
  }
  for (const h of HAIRS) {
    const hdoc = await io.read(path.join(W, `${h}.gltf`));
    const before = new Set(root.listNodes());
    const beforeScenes = new Set(root.listScenes());
    mergeDocuments(doc, hdoc);
    const added = root.listNodes().filter((n) => !before.has(n));
    const newScenes = root.listScenes().filter((s) => !beforeScenes.has(s));
    for (const n of added) {
      const skin = n.getSkin();
      if (n.getMesh() && skin) {
        // 머리카락 메시를 본체 뼈대에 다시 묶기(같은 이름의 관절)
        const joints = skin.listJoints();
        for (const j of joints) { skin.removeJoint(j); }
        for (const j of joints) { const t = jointByName.get(j.getName()); if (!t) throw new Error('joint missing ' + j.getName()); skin.addJoint(t); }
        skin.setSkeleton(bodySkin.getSkeleton());
        n.setName(h);
        for (const p of n.listParents()) if (p.propertyType === 'Node') p.removeChild(n);
        for (const s of newScenes) s.removeChild(n);
        scene.addChild(n);
      }
    }
    for (const s of newScenes) s.dispose();
    // 머리카락 파일에 딸려 온 뼈대 복사본 제거(메시는 이미 본체 뼈대에 묶음)
    for (const n of added) if (!n.getMesh()) n.dispose();
  }
  await doc.transform(prune(), dedup(), unpartition());
  // 머리카락 재질: 회색 텍스처 × 색(실행 중 바꿀 수 있게) — 이름 통일
  for (const m of root.listMaterials()) {
    if (/Hair/.test(m.getName())) m.setName('Hair');
    else if (/Eyes/.test(m.getName())) m.setName('Eyes');
    else m.setName('Skin');
  }
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(path.join(OUT, `${name.includes('Female') ? 'avatar-f' : 'avatar-m'}.glb`), doc);
}

async function buildAnims() {
  const KEEP1 = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit', 'Interact', 'Idle_Talking_Loop', 'Dance_Loop', 'Idle_Torch_Loop', 'Fixing_Kneeling', 'Crouch_Idle_Loop', 'Spell_Simple_Idle_Loop', 'PickUp_Table'];
  const KEEP2 = ['Idle_Lantern_Loop', 'Yes', 'Idle_FoldArms_Loop', 'Consume'];
  const out = [];
  for (const [file, keep] of [['UAL1_Standard.glb', KEEP1], ['UAL2_Standard.glb', KEEP2]]) {
    const doc = await io.read(path.join(W, file));
    const root = doc.getRoot();
    for (const a of root.listAnimations()) if (!keep.includes(a.getName())) a.dispose();
    // 마네킹 메시는 버리고 애니메이션만
    for (const n of root.listNodes()) { if (n.getMesh()) { n.getMesh().dispose(); n.setMesh(null); n.setSkin(null); } }
    for (const s of root.listSkins()) s.dispose();
    for (const m of root.listMaterials()) m.dispose();
    for (const t of root.listTextures()) t.dispose();
    for (const a of root.listAnimations()) for (const c of a.listChannels()) {
      const tp = c.getTargetPath(), nn = c.getTargetNode()?.getName() || '';
      if (tp === 'scale' || (tp === 'translation' && !/^(root|pelvis)$/.test(nn))) { const smp = c.getSampler(); c.dispose(); smp?.dispose(); }
    }
    await doc.transform(resample({ tolerance: 0.001 }), prune({ keepLeaves: true }), dedup());
    out.push(doc);
  }
  const [d1, d2] = out;
  const firstNodes = new Map(d1.getRoot().listNodes().map((n) => [n.getName(), n]));
  mergeDocuments(d1, d2);
  // 두 번째 파일의 동작을 첫 번째 뼈대(같은 이름)에 다시 연결 — 이름이 겹치면 로더가 pelvis_1처럼 바꿔 버리기 때문
  for (const a of d1.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const n = c.getTargetNode(); const t = n && firstNodes.get(n.getName());
    if (n && t && t !== n) c.setTargetNode(t);
  }
  for (const n of d1.getRoot().listNodes()) if (!new Set(firstNodes.values()).has(n)) n.dispose();
  for (const sc of d1.getRoot().listScenes().slice(1)) sc.dispose();
  await d1.transform(prune({ keepLeaves: true }), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(path.join(OUT, 'avatar-anims.glb'), d1);
}

await buildBody('Superhero_Female_FullBody');
await buildBody('Superhero_Male_FullBody');
await buildAnims();
console.log('done');
