import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ambient } from '../lib/sound';
import { usePrefersReducedMotion } from '../lib/motion';

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#EEB7DA" /><stop offset="1" stopColor="#9EDDD3" /></linearGradient>
      </defs>
      <circle cx="20" cy="20" r="17.5" fill="none" stroke="url(#bm)" strokeWidth=".8" opacity=".7" />
      <ellipse cx="20" cy="20" rx="17.5" ry="6" fill="none" stroke="url(#bm)" strokeWidth=".6" opacity=".55" transform="rotate(-28 20 20)" />
      <path d="M20 6.5l2.6 9.6 9.4 3.9-9.4 3.9L20 33.5l-2.6-9.6L8 20l9.4-3.9z" fill="url(#bm)" />
    </svg>
  );
}

export function SkyBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = usePrefersReducedMotion();
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const colors = ['#ffffff', '#ffffff', '#f7d3ea', '#cfdcff', '#c9f3ea', '#e6dbff'];
    let stars: { x: number; y: number; r: number; c: string; p: number; s: number }[] = [];
    let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      c.width = innerWidth * dpr; c.height = innerHeight * dpr;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((innerWidth * innerHeight) / 5200);
      stars = Array.from({ length: n }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 1.3 + 0.2, c: colors[(Math.random() * colors.length) | 0], p: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.6 }));
    };
    let last = -1e9;
    const draw = (t: number) => {
      // 반짝임은 느린 변화라 초당 ~24프레임이면 충분 — 저사양 기기·배터리 부담 줄이기. 탭이 가려지면 그리지 않음.
      if (!reduce && (t - last < 42 || document.hidden)) { raf = requestAnimationFrame(draw); return; }
      last = t;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const s of stars) {
        const a = reduce ? 0.7 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.s + s.p));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.c;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        if (s.r > 1.25) { ctx.globalAlpha = a * 0.25; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 3.2, 0, Math.PI * 2); ctx.fill(); }
      }
      if (!reduce) {
        if (!shoot && Math.random() < 0.002) shoot = { x: Math.random() * innerWidth * 0.8, y: Math.random() * innerHeight * 0.35, vx: 7, vy: 2.6, life: 1 };
        if (shoot) {
          const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * 14, shoot.y - shoot.vy * 14);
          g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(238,183,218,0)');
          ctx.globalAlpha = shoot.life; ctx.strokeStyle = g; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(shoot.x, shoot.y); ctx.lineTo(shoot.x - shoot.vx * 14, shoot.y - shoot.vy * 14); ctx.stroke();
          shoot.x += shoot.vx; shoot.y += shoot.vy; shoot.life -= 0.012;
          if (shoot.life <= 0) shoot = null;
        }
        raf = requestAnimationFrame(draw);
      }
      ctx.globalAlpha = 1;
    };
    resize();
    addEventListener('resize', resize);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, [reduce]);
  return (<><div className="sky-bg" aria-hidden="true" /><canvas ref={ref} className="star-canvas" aria-hidden="true" /></>);
}

export function SoundToggle() {
  const [on, setOn] = useState(() => { try { return localStorage.getItem('fatelia.sound') === '1'; } catch { return false; } });
  useEffect(() => { if (on) ambient.setEnabled(true); }, []); // eslint-disable-line
  return (
    <button className={`btn small icon ${on ? 'active' : ''}`} aria-pressed={on} title={on ? '배경음 끄기' : '배경음 켜기 (직접 합성한 오리지널 사운드)'} aria-label={on ? '배경음 끄기' : '배경음 켜기'}
      onClick={() => { const v = !on; setOn(v); ambient.setEnabled(v); }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9h3l5-4v14l-5-4H4z" />
        {on ? <><path d="M16 9a4 4 0 0 1 0 6" /><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" /></> : <><path d="M16 9l5 6" /><path d="M21 9l-5 6" /></>}
      </svg>
    </button>
  );
}

const NAV = [
  { to: '/', label: '홈', end: true },
  { to: '/archive', label: '운명의 기록관' },
  { to: '/daily', label: '별빛의 안내' },
  { to: '/world', label: '소원의 정원' },
  { to: '/sanctuary', label: '희망의 안식처' },
  { to: '/library', label: '나의 서재' },
  { to: '/consultation', label: 'AI 상담' },
];

export function Header() {
  const { user, portfolio, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <header className="site-header">
      <Link to="/" className="brand" aria-label="FATELIA 페이텔리아 홈">
        <BrandMark />
        <span className="logo-word">Fatelia</span>
      </Link>
      <nav className={`nav ${open ? 'open' : ''}`} aria-label="주요 메뉴">
        {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
        {!portfolio && !loading && <NavLink to={user ? '/settings' : '/login'}>{user ? `${user.nickname} 님` : '로그인'}</NavLink>}
      </nav>
      <div className="header-tools">
        <SoundToggle />
        <button className="btn small menu-btn" aria-expanded={open} aria-label="메뉴 열기" onClick={() => setOpen(!open)}>{open ? '✕' : '☰'}</button>
      </div>
    </header>
  );
}

export function BottomNav() {
  const { user, portfolio } = useAuth();
  const items = [
    { to: '/', i: '✦', t: '홈', end: true },
    { to: '/archive', i: '☾', t: '기록관' },
    { to: '/daily', i: '✧', t: '별빛' },
    { to: '/world', i: '❀', t: '정원' },
    { to: '/sanctuary', i: '✙', t: '안식처' },
    { to: user || portfolio ? '/library' : '/login', i: '▤', t: user || portfolio ? '서재' : '로그인' },
  ];
  return (
    <nav className="bottom-nav" aria-label="하단 메뉴">
      {items.map((n) => <NavLink key={n.t} to={n.to} end={n.end}><span className="i" aria-hidden="true">{n.i}</span>{n.t}</NavLink>)}
    </nav>
  );
}

export function Footer() {
  const { portfolio, loading } = useAuth();
  return (
    <footer className="site-footer">
      <span className="logo-word">Fatelia</span>
      <div className="deco">Where Fate Meets Possibility · 운명이 가능성과 만나는 곳</div>
      {portfolio && <p style={{ margin: '8px 0 0' }}>포트폴리오 데모 — 회원가입·결제 없이 이용하며, 기록은 이 브라우저에만 저장돼요.</p>}
      <nav aria-label="안내 링크">
        <Link to="/about">세계관·이용 안내</Link>
        <Link to="/sanctuary">희망의 안식처 안내</Link>
        {!portfolio && !loading && <Link to="/billing">이용권</Link>}
        <Link to="/privacy">개인정보 처리 안내(초안)</Link>
        <Link to="/terms">이용 약관(초안)</Link>
        <Link to="/status">서비스 상태</Link>
      </nav>
      <p style={{ maxWidth: 760, margin: '10px auto 0' }}>
        사주·자미두수·점성술은 전통적·상징적 해석이며, 과학적으로 검증된 미래 예측이나 중요한 결정의 유일한 근거가 아닙니다.
        디지털 부적과 가상 의례는 문화적·창작적 체험이며 초자연적 효능을 보장하지 않습니다. 신앙의 공간은 특정 종교단체의 공식 예배·미사·종교의례를 대신하지 않습니다.
        AI 상담은 전문 의료·법률·금융·심리 상담을 대신하지 않습니다.
      </p>
    </footer>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => { removeEventListener('keydown', k); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="modal panel solid" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={wide ? { width: 'min(960px, 100%)' } : undefined}>
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem' }}>{title}</h2>
          <span className="spacer" />
          <button className="btn small icon" onClick={onClose} aria-label="닫기">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Notice({ kind = 'info', icon = '✧', children }: { kind?: 'info' | 'warn' | 'err' | 'plain'; icon?: string; children: ReactNode }) {
  return <div className={`notice ${kind}`}><span className="ico" aria-hidden="true">{icon}</span><div>{children}</div></div>;
}

export function PageHead({ en, title, desc }: { en: string; title: string; desc?: ReactNode }) {
  return (
    <div className="page-head fade-in">
      <span className="eyebrow">✧ {en} ✧</span>
      <h1>{title}</h1>
      {desc && <p className="muted" style={{ maxWidth: 640, margin: '0 auto' }}>{desc}</p>}
    </div>
  );
}
