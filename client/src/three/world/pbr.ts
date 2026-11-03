// 실사 질감용 절차적 PBR 텍스처 — 색(albedo)·높이에서 계산한 노멀맵·거칠기맵을 캔버스로 만든다.
// 조명에 따라 돌 이음새·나뭇결·기와 골이 실제처럼 음영이 지도록 하는 것이 목적(외부 이미지 없음).
import * as THREE from 'three';

type Draw = (c: CanvasRenderingContext2D, h: CanvasRenderingContext2D, W: number, H: number, rnd: () => number) => void;
export interface PBR { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
const cache = new Map<string, PBR>();
const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function canvas(W: number, H: number) { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }

/** 값 노이즈(타일 반복 가능) */
function noiseField(W: number, H: number, cells: number, seed: number) {
  const r = rng(seed), g: number[] = [];
  for (let i = 0; i < cells * cells; i++) g.push(r());
  const at = (x: number, y: number) => g[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  return (px: number, py: number) => {
    const fx = (px / W) * cells, fy = (py / H) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
}
/** 여러 옥타브 노이즈를 캔버스에 칠한다(albedo 얼룩·높이 요철) */
function paintNoise(ctx: CanvasRenderingContext2D, W: number, H: number, seed: number, amp: number, base = 128, octaves = [8, 24, 64]) {
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  const fs = octaves.map((o, i) => noiseField(W, H, o, seed + i * 17));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0, a = 1, t = 0; for (const f of fs) { n += f(x, y) * a; t += a; a *= 0.5; }
    const v = (n / t - 0.5) * amp, i = (y * W + x) * 4;
    d[i] = Math.max(0, Math.min(255, d[i] + v)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v));
    void base;
  }
  ctx.putImageData(img, 0, 0);
}

function build(key: string, W: number, H: number, seed: number, draw: Draw, opts: { strength?: number; rough?: [number, number] } = {}): PBR {
  const hit = cache.get(key); if (hit) return hit;
  const cA = canvas(W, H), cH = canvas(W, H);
  const a = cA.getContext('2d', { willReadFrequently: true })!, h = cH.getContext('2d', { willReadFrequently: true })!;
  h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
  draw(a, h, W, H, rng(seed));
  // 높이 → 노멀(소벨), 높이·밝기 → 거칠기
  const hd = h.getImageData(0, 0, W, H).data, ad = a.getImageData(0, 0, W, H).data;
  const cN = canvas(W, H), cR = canvas(W, H), n = cN.getContext('2d')!, r = cR.getContext('2d')!;
  const ni = n.createImageData(W, H), ri = r.createImageData(W, H);
  const s = opts.strength ?? 2.2, [r0, r1] = opts.rough ?? [0.55, 0.95];
  const hv = (x: number, y: number) => hd[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (hv(x + 1, y - 1) + 2 * hv(x + 1, y) + hv(x + 1, y + 1)) - (hv(x - 1, y - 1) + 2 * hv(x - 1, y) + hv(x - 1, y + 1));
    const dy = (hv(x - 1, y + 1) + 2 * hv(x, y + 1) + hv(x + 1, y + 1)) - (hv(x - 1, y - 1) + 2 * hv(x, y - 1) + hv(x + 1, y - 1));
    let nx = -dx * s, ny = dy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * W + x) * 4;
    ni.data[i] = (nx * 0.5 + 0.5) * 255; ni.data[i + 1] = (ny * 0.5 + 0.5) * 255; ni.data[i + 2] = (nz * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
    const lum = (ad[i] + ad[i + 1] + ad[i + 2]) / 765, hh = hv(x, y);
    const rv = r0 + (r1 - r0) * Math.min(1, Math.max(0, 1 - hh * 0.8 + (0.5 - lum) * 0.3));
    ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rv * 255; ri.data[i + 3] = 255;
  }
  n.putImageData(ni, 0, 0); r.putImageData(ri, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const out = { map: tex(cA, true), normalMap: tex(cN, false), roughnessMap: tex(cR, false) };
  cache.set(key, out);
  return out;
}

/** 같은 질감을 다른 반복 횟수로 쓰기 위한 재질 생성 */
const matCache = new Map<string, THREE.Material>();
export function pbrMaterial(p: PBR, repeat: [number, number], extra: THREE.MeshStandardMaterialParameters = {}, physical = false) {
  const key = `${p.map.uuid}|${repeat.join('x')}|${JSON.stringify(extra, (_k, v) => (v && v.isColor ? v.getHexString() : v && v.isTexture ? v.uuid : v))}|${physical}`;
  const hit = matCache.get(key); if (hit) return hit as THREE.MeshStandardMaterial;
  const clone = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(repeat[0], repeat[1]); c.needsUpdate = true; return c; };
  const params = { map: clone(p.map), normalMap: clone(p.normalMap), roughnessMap: clone(p.roughnessMap), normalScale: new THREE.Vector2(1, 1), ...extra };
  const m = physical ? new THREE.MeshPhysicalMaterial(params as THREE.MeshPhysicalMaterialParameters) : new THREE.MeshStandardMaterial(params);
  matCache.set(key, m);
  return m;
}

const hex = (c: string) => new THREE.Color(c);
const shade = (c: string, k: number) => { const x = hex(c).multiplyScalar(k); return `rgb(${Math.min(255, x.r * 255) | 0},${Math.min(255, x.g * 255) | 0},${Math.min(255, x.b * 255) | 0})`; };

/** 마루(긴 판재·나뭇결·판 사이 홈) */
export function woodPBR(base = '#8a5a3c', seed = 3) {
  return build(`wood${base}${seed}`, 1024, 1024, seed, (a, h, W, H, r) => {
    const rows = 8;
    for (let i = 0; i < rows; i++) {
      const y0 = (i * H) / rows; let x = -r() * 400;
      while (x < W) {
        const len = 260 + r() * 360, k = 0.82 + r() * 0.3;
        a.fillStyle = shade(base, k); a.fillRect(x, y0, len, H / rows);
        for (let g = 0; g < 26; g++) { a.strokeStyle = `rgba(40,20,10,${0.05 + r() * 0.12})`; a.lineWidth = 1 + r() * 2; a.beginPath(); const yy = y0 + r() * (H / rows); a.moveTo(x, yy); a.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 8, x + len * 0.7, yy + (r() - 0.5) * 8, x + len, yy + (r() - 0.5) * 6); a.stroke(); }
        if (r() < 0.35) { a.fillStyle = 'rgba(50,25,12,.25)'; a.beginPath(); a.ellipse(x + r() * len, y0 + r() * (H / rows), 6 + r() * 10, 3 + r() * 4, 0, 0, 7); a.fill(); }
        h.fillStyle = '#303030'; h.fillRect(x, y0, 3, H / rows);
        x += len;
      }
      h.fillStyle = '#2a2a2a'; h.fillRect(0, y0, W, 3);
    }
    paintNoise(a, W, H, seed, 18);
  }, { strength: 2.6, rough: [0.35, 0.75] });
}

/** 다듬은 돌 벽(블록·줄눈) */
export function stonePBR(base = '#cfc7e0', seed = 5, rows = 10, cols = 5) {
  return build(`stone${base}${seed}${rows}${cols}`, 1024, 1024, seed, (a, h, W, H, r) => {
    a.fillStyle = shade(base, 0.6); a.fillRect(0, 0, W, H);
    h.fillStyle = '#202020'; h.fillRect(0, 0, W, H);
    const bh = H / rows;
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? W / cols / 2 : 0;
      for (let x = -1; x < cols + 1; x++) {
        const bx = x * (W / cols) + off, k = 0.86 + r() * 0.22;
        a.fillStyle = shade(base, k); a.fillRect(bx + 4, y * bh + 4, W / cols - 8, bh - 8);
        const g = h.createLinearGradient(bx, y * bh, bx, y * bh + bh); g.addColorStop(0, '#a8a8a8'); g.addColorStop(0.5, '#c8c8c8'); g.addColorStop(1, '#a0a0a0');
        h.fillStyle = g; h.fillRect(bx + 4, y * bh + 4, W / cols - 8, bh - 8);
      }
    }
    paintNoise(a, W, H, seed, 26); paintNoise(h, W, H, seed + 3, 40, 128, [16, 48, 128]);
  }, { strength: 3, rough: [0.6, 0.95] });
}

/** 대리석 바닥(체크 무늬·결) */
export function marblePBR(a1 = '#ece6f4', a2 = '#8f80bd', seed = 7) {
  return build(`marble${a1}${a2}${seed}`, 1024, 1024, seed, (a, h, W, H, r) => {
    const n = 4, s = W / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { a.fillStyle = (x + y) % 2 ? a2 : a1; a.fillRect(x * s, y * s, s, s); }
    for (let v = 0; v < 40; v++) { a.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`; a.lineWidth = 1 + r() * 3; a.beginPath(); let x = r() * W, y = r() * H; a.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.3) * 160; y += (r() - 0.5) * 160; a.lineTo(x, y); } a.stroke(); }
    paintNoise(a, W, H, seed, 14);
    h.fillStyle = '#c0c0c0'; h.fillRect(0, 0, W, H); h.fillStyle = '#404040';
    for (let i = 0; i <= n; i++) { h.fillRect(i * s - 2, 0, 4, H); h.fillRect(0, i * s - 2, W, 4); }
  }, { strength: 1.4, rough: [0.08, 0.28] });
}

/** 회벽(미세한 요철) */
export function plasterPBR(base = '#efe6f6', seed = 4) {
  return build(`plaster${base}${seed}`, 512, 512, seed, (a, h, W, H) => {
    a.fillStyle = base; a.fillRect(0, 0, W, H); paintNoise(a, W, H, seed, 14, 128, [6, 20, 60]);
    paintNoise(h, W, H, seed + 9, 60, 128, [24, 80, 200]);
  }, { strength: 1.2, rough: [0.8, 0.98] });
}

/** 한옥 기와(골·이음) — 지붕면 */
export function roofTilePBR(base = '#3a4058', seed = 11) {
  return build(`tile${base}${seed}`, 512, 512, seed, (a, h, W, H, r) => {
    const cols = 8, rows = 6, cw = W / cols, rh = H / rows;
    for (let c = 0; c < cols; c++) {
      const g = a.createLinearGradient(c * cw, 0, c * cw + cw, 0); g.addColorStop(0, shade(base, 0.6)); g.addColorStop(0.5, shade(base, 1.15)); g.addColorStop(1, shade(base, 0.6));
      a.fillStyle = g; a.fillRect(c * cw, 0, cw, H);
      const gh = h.createLinearGradient(c * cw, 0, c * cw + cw, 0); gh.addColorStop(0, '#303030'); gh.addColorStop(0.5, '#e0e0e0'); gh.addColorStop(1, '#303030');
      h.fillStyle = gh; h.fillRect(c * cw, 0, cw, H);
    }
    for (let y = 0; y < rows; y++) { a.fillStyle = 'rgba(0,0,0,.35)'; a.fillRect(0, y * rh, W, 4); h.fillStyle = 'rgba(0,0,0,.6)'; h.fillRect(0, y * rh, W, 5); }
    void r; paintNoise(a, W, H, seed, 20);
  }, { strength: 3.2, rough: [0.45, 0.8] });
}

/** 돌 포장 마당 */
export function pavingPBR(base = '#b7aec4', seed = 9) {
  return build(`pave${base}${seed}`, 1024, 1024, seed, (a, h, W, H, r) => {
    a.fillStyle = shade(base, 0.55); a.fillRect(0, 0, W, H); h.fillStyle = '#202020'; h.fillRect(0, 0, W, H);
    const rows = 9;
    for (let y = 0; y < rows; y++) { let x = -r() * 120; const rh = H / rows; while (x < W) { const w = 90 + r() * 120; a.fillStyle = shade(base, 0.82 + r() * 0.28); a.beginPath(); a.roundRect(x + 5, y * rh + 5, w - 10, rh - 10, 10); a.fill(); h.fillStyle = `rgb(${170 + r() * 50 | 0},${170 + r() * 50 | 0},${170 + r() * 50 | 0})`; h.beginPath(); h.roundRect(x + 5, y * rh + 5, w - 10, rh - 10, 10); h.fill(); x += w; } }
    paintNoise(a, W, H, seed, 24); paintNoise(h, W, H, seed + 2, 30);
  }, { strength: 2.4, rough: [0.7, 0.98] });
}

/** 잔디·흙 */
export function grassPBR(base = '#3d5b4a', seed = 13) {
  return build(`grass${base}${seed}`, 512, 512, seed, (a, h, W, H, r) => {
    a.fillStyle = base; a.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { const x = r() * W, y = r() * H, l = 3 + r() * 7; a.strokeStyle = r() > 0.5 ? 'rgba(170,220,170,.18)' : 'rgba(10,30,20,.22)'; a.beginPath(); a.moveTo(x, y); a.lineTo(x + (r() - 0.5) * 3, y - l); a.stroke(); h.strokeStyle = 'rgba(255,255,255,.25)'; h.beginPath(); h.moveTo(x, y); h.lineTo(x, y - l); h.stroke(); }
    paintNoise(a, W, H, seed, 30, 128, [4, 12, 40]);
  }, { strength: 1.8, rough: [0.85, 1] });
}

/** 카펫(통로) */
export function carpetPBR(base = '#7a2a3c', seed = 15) {
  return build(`carpet${base}${seed}`, 256, 256, seed, (a, h, W, H) => {
    a.fillStyle = base; a.fillRect(0, 0, W, H);
    a.strokeStyle = 'rgba(230,190,120,.5)'; a.lineWidth = 6; a.strokeRect(10, -10, W - 20, H + 20);
    paintNoise(a, W, H, seed, 16, 128, [32, 96, 256]); paintNoise(h, W, H, seed + 1, 50, 128, [64, 128, 256]);
  }, { strength: 0.8, rough: [0.9, 1] });
}
