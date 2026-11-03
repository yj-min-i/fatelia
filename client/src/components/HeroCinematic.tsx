// 홈 히어로(실사풍 배경 + 가벼운 움직임): 고해상도 판타지 배경 그림 위에
// 천천히 다가가는 카메라(켄 번스), 마우스 시차, 떠오르는 빛 입자·반짝임·흐르는 안개·빛줄기를 겹친다.
// 배경 그림(/art/hero.webp)이 없으면 onMissing으로 3D 장면에 자리를 넘긴다.
import { useEffect, useRef, useState } from 'react';

export function HeroCinematic({ reduce, onMissing }: { reduce: boolean; onMissing: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const [ok, setOk] = useState(false);

  const missing = useRef(onMissing); missing.current = onMissing;
  useEffect(() => {
    const img = new Image();
    img.onload = () => setOk(true);
    img.onerror = () => missing.current();
    img.src = '/art/hero.webp';
  }, []);

  // 마우스 시차
  useEffect(() => {
    if (reduce || !ok) return;
    const el = wrap.current; if (!el) return;
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const move = (e: PointerEvent) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; };
    const tick = () => { x += (tx - x) * 0.04; y += (ty - y) * 0.04; el.style.setProperty('--px', x.toFixed(3)); el.style.setProperty('--py', y.toFixed(3)); raf = requestAnimationFrame(tick); };
    addEventListener('pointermove', move); raf = requestAnimationFrame(tick);
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, [reduce, ok]);

  // 빛 입자(가볍게 2D 캔버스로, 화면 밖이면 멈춤)
  useEffect(() => {
    if (!ok) return;
    const c = cvs.current; if (!c) return;
    const g = c.getContext('2d')!;
    let W = 0, H = 0, raf = 0, visible = true;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const resize = () => { W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener('resize', resize);
    const N = Math.round(Math.min(160, (innerWidth * innerHeight) / 9000));
    const cols = ['255,236,250', '214,226,255', '206,248,236', '255,236,196'];
    const ps = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.004 + Math.random() * 0.012, w: Math.random() * 6.28, c: cols[(Math.random() * cols.length) | 0], tw: Math.random() * 6.28 }));
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(c);
    let last = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        if (!reduce) { p.y -= p.s * dt * 6; p.x += Math.sin(now / 2400 + p.w) * 0.00025; p.tw += dt * 2; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); } }
        const a = 0.35 + 0.65 * Math.abs(Math.sin(p.tw));
        const x = p.x * W, y = p.y * H, rr = p.r * (2.6 + a);
        const grd = g.createRadialGradient(x, y, 0, x, y, rr * 3);
        grd.addColorStop(0, `rgba(${p.c},${0.9 * a})`); grd.addColorStop(0.35, `rgba(${p.c},${0.25 * a})`); grd.addColorStop(1, `rgba(${p.c},0)`);
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, rr * 3, 0, 6.283); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); io.disconnect(); };
  }, [ok, reduce]);

  return (
    <div ref={wrap} className={`hero-cine ${ok ? 'ready' : ''} ${reduce ? 'still' : ''}`} aria-hidden="true">
      <div className="hero-cine-img" style={{ backgroundImage: ok ? 'url(/art/hero.webp)' : undefined }} />
      <div className="hero-cine-mist" />
      <div className="hero-cine-rays" />
      <canvas ref={cvs} className="hero-cine-fx" />
    </div>
  );
}
