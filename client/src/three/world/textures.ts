// 신앙의 공간용 절차적 텍스처 — 모두 캔버스로 직접 그림(외부 이미지 없음). 같은 인자는 한 번만 만들어 재사용.
import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();
function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  const k = `${key}:${repeat?.join('x') || ''}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  cache.set(k, t);
  return t;
}
const rng = (seed: number) => { let s = seed; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

/** 마루·목재 바닥 */
export function woodFloor(base = '#8a5a3c', repeat: [number, number] = [4, 4], seed = 3) {
  return make(`wood${base}${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    const c = new THREE.Color(base);
    for (let y = 0; y < h; y += 32) {
      let x = -Math.floor(r() * 200);
      while (x < w) {
        const len = 160 + r() * 200;
        const k = 0.82 + r() * 0.3;
        g.fillStyle = `rgb(${(c.r * 255 * k) | 0},${(c.g * 255 * k) | 0},${(c.b * 255 * k) | 0})`;
        g.fillRect(x, y, len, 32);
        g.globalAlpha = 0.18;
        for (let i = 0; i < 6; i++) { g.strokeStyle = r() > 0.5 ? '#2a170c' : '#f3d2a8'; g.lineWidth = 1; g.beginPath(); const yy = y + 3 + r() * 26; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 6, x + len * 0.6, yy + (r() - 0.5) * 6, x + len, yy); g.stroke(); }
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(20,10,5,.55)'; g.fillRect(x + len - 2, y, 2, 32);
        x += len;
      }
      g.fillStyle = 'rgba(20,10,5,.6)'; g.fillRect(0, y + 30, w, 2);
    }
  }, repeat);
}

/** 대리석·돌 타일 (체크 무늬 선택) */
export function stoneTiles(a = '#d9d2e8', b = '#b8aed0', repeat: [number, number] = [6, 6], checker = true, seed = 5) {
  return make(`stone${a}${b}${checker}${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = checker && (i + j) % 2 ? b : a;
      g.fillRect(i * s, j * s, s, s);
      g.globalAlpha = 0.12;
      for (let k = 0; k < 5; k++) { g.strokeStyle = '#ffffff'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(i * s + r() * s, j * s + r() * s); g.bezierCurveTo(i * s + r() * s, j * s + r() * s, i * s + r() * s, j * s + r() * s, i * s + r() * s, j * s + r() * s); g.stroke(); }
      g.globalAlpha = 1;
    }
    g.strokeStyle = 'rgba(60,50,80,.45)'; g.lineWidth = 3;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  }, repeat);
}

/** 박석(사찰 마당 돌) */
export function pavingStones(base = '#b7aec4', repeat: [number, number] = [8, 8], seed = 9) {
  return make(`pave${base}${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6d6580'; g.fillRect(0, 0, w, h);
    const c = new THREE.Color(base);
    for (let y = 0; y < h; y += 64) for (let x = (y / 64) % 2 ? -40 : 0; x < w; x += 90 + r() * 30) {
      const k = 0.85 + r() * 0.25;
      g.fillStyle = `rgb(${(c.r * 255 * k) | 0},${(c.g * 255 * k) | 0},${(c.b * 255 * k) | 0})`;
      const ww = 80 + r() * 30, hh = 56 + r() * 6;
      g.beginPath(); g.roundRect(x + 3, y + 3, ww - 6, hh - 2, 10); g.fill();
    }
  }, repeat);
}

/** 단청 띠(처마·보) */
export function dancheongBand() {
  return make('dancheong-band', 512, 128, (g, w, h) => {
    g.fillStyle = '#2f7f74'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d4f6e'; g.fillRect(0, 0, w, 18); g.fillRect(0, h - 18, w, 18);
    g.fillStyle = '#c94a4a'; g.fillRect(0, 18, w, 6); g.fillRect(0, h - 24, w, 6);
    for (let x = 0; x < w; x += 128) {
      const cx = x + 64, cy = h / 2;
      for (const [rad, col] of [[44, '#f3dca2'], [36, '#c94a4a'], [27, '#ffffff'], [19, '#3b6fb6'], [10, '#f3dca2']] as const) {
        g.fillStyle = col; g.beginPath();
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const rr = i % 2 ? rad * 0.78 : rad; g.lineTo(cx + Math.cos(a) * rr * 1.2, cy + Math.sin(a) * rr * 0.62); }
        g.closePath(); g.fill();
      }
      g.fillStyle = '#f3dca2'; g.fillRect(x + 4, 30, 6, h - 60); g.fillRect(x + 118, 30, 6, h - 60);
    }
  }, [6, 1]);
}

/** 단청 우물천장 */
export function dancheongCeiling(repeat: [number, number] = [5, 4]) {
  return make('dancheong-ceiling', 256, 256, (g, w, h) => {
    g.fillStyle = '#245e57'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c94a4a'; g.fillRect(0, 0, w, 14); g.fillRect(0, 0, 14, h);
    g.fillStyle = '#f3dca2'; g.fillRect(14, 14, w, 4); g.fillRect(14, 14, 4, h);
    const cx = w / 2 + 7, cy = h / 2 + 7;
    g.fillStyle = '#1b3f66'; g.beginPath(); g.arc(cx, cy, 86, 0, 7); g.fill();
    for (let ring = 0; ring < 3; ring++) {
      const n = 8 + ring * 4, rad = 70 - ring * 20;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        g.fillStyle = ['#f7d3ea', '#f3dca2', '#ffffff'][ring];
        g.beginPath(); g.ellipse(cx + Math.cos(a) * rad * 0.62, cy + Math.sin(a) * rad * 0.62, rad * 0.3, rad * 0.14, a, 0, 7); g.fill();
      }
    }
    g.fillStyle = '#e8b84a'; g.beginPath(); g.arc(cx, cy, 12, 0, 7); g.fill();
  }, repeat);
}

/** 창호지 문살(꽃살문) — 안쪽 빛이 비치는 느낌 */
export function latticeDoor(glow = true) {
  return make(`lattice${glow}`, 256, 384, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h / 2, h * 0.7);
    grd.addColorStop(0, glow ? '#fff3d6' : '#efe2c8'); grd.addColorStop(1, glow ? '#f2c98e' : '#d9c6a6');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7a3f2e'; g.lineWidth = 7;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 4;
    for (let y = 30; y < h - 20; y += 34) for (let x = 24; x < w - 10; x += 34) {
      g.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15); }
      g.closePath(); g.stroke();
    }
  });
}

/** 고딕 첨두형 스테인드글라스 */
export function gothicGlass(seed = 1, palette = ['#EEB7DA', '#8CA8EE', '#9EDDD3', '#F3DCA2', '#B9A3EE', '#FF9CB4', '#5f7fe0']) {
  return make(`gothic${seed}${palette.join('')}`, 256, 512, (g, w, h) => {
    const r = rng(seed);
    g.save();
    // 첨두 아치 모양으로 자르기
    g.beginPath();
    g.moveTo(0, h); g.lineTo(0, h * 0.32);
    g.quadraticCurveTo(0, 0, w / 2, 0);
    g.quadraticCurveTo(w, 0, w, h * 0.32);
    g.lineTo(w, h); g.closePath(); g.clip();
    // 유리 조각
    for (let y = 0; y < h; y += 28) for (let x = 0; x < w; x += 28) {
      g.fillStyle = palette[Math.floor(r() * palette.length)];
      g.beginPath(); g.moveTo(x + r() * 6, y + r() * 6); g.lineTo(x + 28 + r() * 6, y + r() * 4); g.lineTo(x + 28 - r() * 4, y + 28 + r() * 6); g.lineTo(x - r() * 4, y + 28 - r() * 4); g.closePath(); g.fill();
    }
    // 가운데 메달리온
    const cx = w / 2, cy = h * 0.42;
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(cx, cy, 46, 0, 7); g.fill();
    for (let i = 0; i < 8; i++) { g.fillStyle = palette[i % palette.length]; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 40, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2); g.closePath(); g.fill(); }
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill();
    // 납선
    g.strokeStyle = '#1e1630'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 28) { g.beginPath(); g.moveTo(0, y + r() * 4); g.lineTo(w, y + r() * 4); g.stroke(); }
    for (let x = 0; x < w; x += 28) { g.beginPath(); g.moveTo(x + r() * 4, 0); g.lineTo(x + r() * 4, h); g.stroke(); }
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 46, 0, 7); g.stroke();
    g.lineWidth = 8; g.beginPath(); g.moveTo(cx, h * 0.62); g.lineTo(cx, h); g.stroke();
    g.restore();
    // 테두리 돌
    g.strokeStyle = '#d8cfe8'; g.lineWidth = 14;
    g.beginPath(); g.moveTo(7, h); g.lineTo(7, h * 0.32); g.quadraticCurveTo(7, 7, w / 2, 7); g.quadraticCurveTo(w - 7, 7, w - 7, h * 0.32); g.lineTo(w - 7, h); g.stroke();
  });
}

/** 장미창 */
export function roseWindow(seed = 2) {
  return make(`rose${seed}`, 512, 512, (g, w) => {
    const cols = ['#EEB7DA', '#8CA8EE', '#9EDDD3', '#F3DCA2', '#B9A3EE', '#FF9CB4', '#4a63c9'];
    g.translate(w / 2, w / 2);
    g.fillStyle = '#1e1630'; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill();
    for (let ring = 4; ring >= 1; ring--) {
      const n = ring === 4 ? 24 : ring * 4 + 4;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        g.fillStyle = cols[(i + ring * 2 + seed) % cols.length];
        g.beginPath(); g.arc(0, 0, ring * 58, a0 + 0.02, a1 - 0.02); g.arc(0, 0, (ring - 1) * 58 + 6, a1 - 0.02, a0 + 0.02, true); g.closePath(); g.fill();
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.arc(Math.cos(a) * 205, Math.sin(a) * 205, 26, 0, 7); g.fill();
      g.strokeStyle = '#1e1630'; g.lineWidth = 6; g.stroke();
    }
    g.strokeStyle = '#1e1630'; g.lineWidth = 7;
    for (let ring = 1; ring <= 4; ring++) { g.beginPath(); g.arc(0, 0, ring * 58, 0, 7); g.stroke(); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 58, Math.sin(a) * 58); g.lineTo(Math.cos(a) * 232, Math.sin(a) * 232); g.stroke(); }
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill();
    g.strokeStyle = '#d8cfe8'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 246, 0, 7); g.stroke();
  });
}

/** 회벽 + 은은한 얼룩 */
export function plaster(base = '#efe6f6', repeat: [number, number] = [3, 2], seed = 4) {
  return make(`plaster${base}${seed}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(80,60,100,.035)'; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 2.6, 0, 7); g.fill(); }
  }, repeat);
}

/** 사각 석재 벽(성당 외벽) */
export function ashlar(base = '#cfc6e0', repeat: [number, number] = [4, 6], seed = 6) {
  return make(`ashlar${base}${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    const c = new THREE.Color(base);
    g.fillStyle = '#8f86a8'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 48) for (let x = (y / 48) % 2 ? -60 : 0; x < w; x += 120) {
      const k = 0.88 + r() * 0.2;
      g.fillStyle = `rgb(${(c.r * 255 * k) | 0},${(c.g * 255 * k) | 0},${(c.b * 255 * k) | 0})`;
      g.fillRect(x + 2, y + 2, 116, 44);
    }
  }, repeat);
}

/** 잔디·흙 */
export function grass(base = '#3d5b5a', repeat: [number, number] = [10, 10], seed = 7) {
  return make(`grass${base}${seed}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = r() > 0.5 ? 'rgba(160,220,200,.10)' : 'rgba(10,30,40,.14)'; g.fillRect(r() * w, r() * h, 1.5, 3 + r() * 4); }
  }, repeat);
}
