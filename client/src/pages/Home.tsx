import type React from 'react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArchiveArt, DailyArt, GardenArt, SanctuaryArt } from '../components/PortalArt';
import { CHAPTERS } from '@shared/engine/content';
import { usePrefersReducedMotion, webglAvailable, loadQuality, saveQuality, Quality } from '../lib/motion';
import { ambient } from '../lib/sound';
import { dailyContent, seoulDateString } from '@shared/engine/daily';

const HeroScene = lazy(() => import('../three/HeroScene'));
import { HeroCinematic } from '../components/HeroCinematic';

// 카드 그림: pages/ArtStudio.tsx의 3D 장면을 직접 렌더링한 이미지(840×1232). 이미지를 불러오지 못하면 직접 그린 SVG로 대체.
const PORTALS = [
  { to: '/archive', en: 'Fate Archive', title: '운명의 기록관', sub: '사주·자미두수·점성술과\n나만의 인생 리포트', img: '/art/fatelia-gateway-1.webp', Art: ArchiveArt, glow: 'rgba(140,168,238,.55)' },
  { to: '/daily', en: 'Stellar Guide', title: '별빛의 안내', sub: '오늘의 운세와\n작은 디지털 부적', img: '/art/fatelia-gateway-2.webp', Art: DailyArt, glow: 'rgba(238,183,218,.6)' },
  { to: '/world', en: 'Wish Garden', title: '소원의 정원', sub: '소원을 남기고\n함께 머무는 가상 세계', img: '/art/fatelia-gateway-3.webp', Art: GardenArt, glow: 'rgba(247,198,226,.6)' },
  { to: '/sanctuary', en: 'Sanctuary of Hope', title: '희망의 안식처', sub: '서로 다른 전통을 존중하며\n고요히 머무는 시간', img: '/art/fatelia-gateway-4.webp', Art: SanctuaryArt, glow: 'rgba(243,220,162,.5)' },
];

function PortalImage({ img, Art }: { img: string; Art: () => React.ReactElement }) {
  const [failed, setFailed] = useState(false);
  return failed ? <Art /> : <img src={img} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function LogoMark() {
  return (
    <div className="hero-logo-wrap">
      <svg className="hero-orbit" viewBox="0 0 600 200" aria-hidden="true">
        <defs><linearGradient id="orb-g" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".3" stopColor="#fff" stopOpacity=".9" /><stop offset=".7" stopColor="#f7d3ea" stopOpacity=".9" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
        <ellipse cx="300" cy="104" rx="292" ry="58" fill="none" stroke="url(#orb-g)" strokeWidth="1.2" transform="rotate(-7 300 104)" />
        <path d="M512 34 l5 15 15 5 -15 5 -5 15 -5 -15 -15 -5 15 -5z" fill="#fff" />
        <circle cx="512" cy="54" r="16" fill="#fff" opacity=".18" />
      </svg>
      <h1 className="logo-word hero-logo">Fatelia</h1>
    </div>
  );
}

export default function Home() {
  const reduce = usePrefersReducedMotion();
  const [gl] = useState(() => webglAvailable());
  const [quality, setQuality] = useState<Quality>(() => loadQuality());
  const [noImage, setNoImage] = useState(false);
  useEffect(() => { ambient.start('home'); }, []);
  const today = dailyContent(seoulDateString());
  return (
    <>
      <section className="hero" aria-label="페이텔리아 소개">
        {!noImage ? <HeroCinematic reduce={reduce} onMissing={() => setNoImage(true)} /> : gl ? (
          <Suspense fallback={<div className="hero-fallback" />}>
            <HeroScene quality={quality} reduce={reduce} />
          </Suspense>
        ) : <div className="hero-fallback" />}
        <div className="hero-vignette" />
        <div className="hero-controls no-print">
 {gl && noImage && (
            <button className="btn small" onClick={() => { const q = quality === 'high' ? 'low' : 'high'; setQuality(q); saveQuality(q); }} aria-label="3D 그래픽 품질 전환">
              {quality === 'high' ? '✦ 고품질' : '◇ 가벼운 모드'}
            </button>
          )}
        </div>
        <Link to="/daily" className="hero-today panel" aria-label="별빛의 안내 — 오늘의 메시지 보기">
          <span className="eyebrow" style={{ fontSize: '.68rem' }}>✦ 별빛의 안내 ›</span>
          <strong>{today.theme}</strong>
          <span className="hero-today-msg">{today.message.slice(0, 44)}…</span>
          <span className="hero-today-card" aria-hidden="true">{today.symbol}</span>
        </Link>
        <div className="hero-copy">
          <span className="eyebrow">✧ Where Fate Meets Possibility ✧</span>
          <LogoMark />
          <span className="hero-ko">페이텔리아</span>
          <p className="hero-headline">운명 너머, 나의 가능성을 만나는 곳.</p>
          <p className="hero-desc">별들이 들려주는 나의 이야기, 마음이 쉬어가는 작은 세계.<br />당신의 다음 이야기를 페이텔리아에서 펼쳐보세요.</p>
          <div className="hero-ctas">
            <Link className="btn primary" to="/archive">나의 이야기 펼치기</Link>
            <Link className="btn" to="/world/garden">소원의 정원 산책하기</Link>
          </div>
          <p className="hero-trust">전통적·상징적 해석과 자기 탐색을 위한 콘텐츠입니다. 미래를 확정적으로 예측하지 않습니다.</p>
        </div>
        <div className="scroll-cue" aria-hidden="true">SCROLL ✧</div>
      </section>

      <section className="section" style={{ paddingBottom: 0 }} aria-labelledby="start-title">
        <div className="section-title">
          <span className="eyebrow">✧ First Visit ✧</span>
          <h2 id="start-title">처음이라면 이렇게 시작해 보세요</h2>
        </div>
        <div className="philosophy">
          {[
            { n: '1', t: '생년월일 넣기', d: '“나의 이야기 펼치기”를 누르고 생년월일·태어난 시간·태어난 시·도를 넣어요. 시간을 몰라도 괜찮아요.' },
            { n: '2', t: '한눈에 보는 나', d: '결과 맨 위 요약 카드에서 나를 한 문장으로 확인해요. 어려운 표는 궁금할 때만 펼쳐 보면 돼요.' },
            { n: '3', t: '궁금한 분야 고르기', d: '진로·연애·재물 등 여섯 분야 중 하나를 골라 읽어요. 오늘의 운세는 “별빛의 안내”에 있어요.' },
          ].map((p) => (
            <div key={p.n} className="panel phil-card">
              <div className="num">{p.n}</div>
              <h3 style={{ marginTop: 14 }}>{p.t}</h3>
              <p className="muted" style={{ margin: 0 }}>{p.d}</p>
            </div>
          ))}
        </div>
        <div style={{ textAlign: 'center', marginTop: 20 }}><Link className="btn primary" to="/archive">지금 시작하기</Link></div>
      </section>

      <section className="section" aria-labelledby="portal-title">
        <div className="section-title">
          <span className="eyebrow">✧ Four Gates of Fatelia ✧</span>
          <h2 id="portal-title">네 개의 관문</h2>
          <p className="muted">페이텔리아는 하나의 세계입니다. 관문마다 다른 빛과 이야기가 기다리고 있어요.</p>
        </div>
        <div className="portals">
          {PORTALS.map(({ to, en, title, sub, img, Art, glow }) => (
            <Link key={to} to={to} className="portal" style={{ ['--glow' as any]: glow }}>
              <div className="portal-art"><PortalImage img={img} Art={Art} /></div>
              <svg className="portal-frame" viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden="true">
                <path d="M8 412 V120 Q8 8 150 8 Q292 8 292 120 V412 Z" fill="none" stroke="rgba(255,255,255,.75)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                <path d="M18 402 V124 Q18 20 150 20 Q282 20 282 124 V402 Z" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              </svg>
              <span className="portal-gem" aria-hidden="true">✦</span>
              <div className="portal-body">
                <span className="portal-en">{en}</span>
                <h3>{title} <span className="star">✦</span></h3>
                <p>{sub.split('\n').map((l, i) => <span key={i}>{l}<br /></span>)}</p>
                <span className="portal-go" aria-hidden="true">→</span>
              </div>
              <span className="shine" />
            </Link>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="phil-title">
        <div className="section-title">
          <span className="eyebrow">✧ Our Philosophy ✧</span>
          <h2 id="phil-title">미래를 맞히는 곳이 아니라, 나를 이해하는 곳</h2>
          <p className="muted" style={{ maxWidth: 680, margin: '0 auto' }}>페이텔리아는 운명을 해석하는 여러 문화적 관점을 빌려 나를 돌아보고, 마음을 쉬게 하고, 다시 한 걸음 나아갈 용기를 찾도록 돕습니다.</p>
        </div>
        <div className="philosophy">
          {[
            { n: 'I', t: '이해', d: '나는 어떤 사람인지, 무엇에 마음이 움직이는지 세 가지 전통의 관점으로 돌아봅니다.' },
            { n: 'II', t: '위안', d: '불안하고 지친 순간 마음을 적고, 소원과 묵상 속에 잠시 머무릅니다.' },
            { n: 'III', t: '가능성', d: '정해진 예언 대신, 나의 다음 선택을 스스로 생각하고 시도할 힘을 얻습니다.' },
          ].map((p) => (
            <div key={p.n} className="panel phil-card">
              <div className="num">{p.n}</div>
              <h3 style={{ marginTop: 14 }}>{p.t}</h3>
              <p className="muted" style={{ margin: 0 }}>{p.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="ch-title">
        <div className="section-title">
          <span className="eyebrow">✧ Six Chapters of Life ✧</span>
          <h2 id="ch-title">여섯 갈래의 인생 리포트</h2>
          <p className="muted">사주명리 · 자미두수 · 서양 점성술의 계산 결과를 나란히 놓고, 분야마다 다른 질문을 건넵니다.</p>
        </div>
        <div className="chapter-strip">
          {CHAPTERS.map((c) => (
            <Link key={c.id} to={`/archive/report/${c.id}`} className="chapter-chip">
              <span className="ic" aria-hidden="true">{c.icon}</span>
              <span className="t">{c.title}</span>
              <span className="s">{c.subtitle}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 20 }} aria-label="더 둘러보기">
        <div className="side-links">
          <Link to="/library" className="panel side-link" style={{ ['--c' as any]: '#9EDDD3' }}>
            <span className="orb">▤</span>
            <span><span className="portal-en">My Little Universe</span><br /><strong>나의 작은 서재</strong><br /><span className="faint">지나간 마음과 다짐을 다시 꺼내 보는 곳.</span></span>
          </Link>
          <Link to="/consultation" className="panel side-link" style={{ ['--c' as any]: '#EEB7DA' }}>
            <span className="orb">✦</span>
            <span><span className="portal-en">AI Consultation</span><br /><strong>운명의 대화</strong><br /><span className="faint">상징적 해석을 출발점으로, 지금 궁금한 이야기를 함께 풀어봐요.</span></span>
          </Link>
          <Link to="/about" className="panel side-link" style={{ ['--c' as any]: '#8CA8EE' }}>
            <span className="orb">☾</span>
            <span><span className="portal-en">About Fatelia</span><br /><strong>세계관과 이용 안내</strong><br /><span className="faint">세 전통과 신앙 공간, 해석의 한계를 소개합니다.</span></span>
          </Link>
        </div>
      </section>
    </>
  );
}
