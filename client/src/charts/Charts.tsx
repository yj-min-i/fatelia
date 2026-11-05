import { ReactNode, useEffect, useRef, useState } from 'react';
import type { SajuResult, Element } from '@shared/engine/saju';
import { ELEMENTS, ELEMENT_HANJA } from '@shared/engine/saju';
import type { ZiweiResult, ZiweiPalace } from '@shared/engine/ziwei';
import type { AstrologyResult } from '@shared/engine/astrology';
import { SIGNS, SIGN_GLYPHS, formatDeg } from '@shared/engine/astrology';
import { BRIGHTNESS_KO, ZIWEI_STARS, MUTAGEN_INFO, SIGN_INFO, PLANET_ROLE, HOUSE_MEANING, DAY_STEM, ELEMENT_INFO } from '@shared/engine/content';
import { GLOSSARY, TEN_GOD_DESC } from './glossary';

export interface Info { title: string; body: ReactNode }

export function InfoCard({ info, onClose }: { info: Info | null; onClose: () => void }) {
  if (!info) return null;
  return (
    <div className="info-card panel solid fade-in" role="dialog" aria-label={info.title}>
      <div className="row"><strong style={{ color: 'var(--pink-2)' }}>{info.title}</strong><span className="spacer" /><button className="btn small icon" onClick={onClose} aria-label="설명 닫기">✕</button></div>
      <div style={{ fontSize: '.92rem', marginTop: 8 }} className="muted">{info.body}</div>
    </div>
  );
}

/** 확대/축소·전체 화면·이미지 저장을 지원하는 차트 영역 */
export function Zoomable({ children, name, svgId }: { children: ReactNode; name: string; svgId?: string }) {
  const [scale, setScale] = useState(1);
  const [full, setFull] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await ref.current?.requestFullscreen();
    } catch { setFull((f) => !f); }
  };
  const savePng = () => {
    const svg = svgId ? document.getElementById(svgId) as unknown as SVGSVGElement | null : null;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1400; c.height = 1400;
      const g = c.getContext('2d')!;
      g.fillStyle = '#1b1733'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png'); a.download = `fatelia-${name}.png`; a.click();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  };
  return (
    <div ref={ref} className="chart-wrap" style={full ? { background: '#16122c', padding: 20, overflow: 'auto', height: '100%' } : undefined}>
      <div className="chart-toolbar no-print">
        <button className="btn small icon" onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))} aria-label="축소">−</button>
        <span className="hint" style={{ alignSelf: 'center', minWidth: 46, textAlign: 'center' }}>{Math.round(scale * 100)}%</span>
        <button className="btn small icon" onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))} aria-label="확대">＋</button>
        <button className="btn small" onClick={() => setScale(1)}>원래 크기</button>
        <button className="btn small" onClick={toggleFull}>{full ? '전체 화면 닫기' : '전체 화면'}</button>
        {svgId && <button className="btn small" onClick={savePng}>이미지 저장</button>}
      </div>
      <div className="zoom-area"><div className="zoom-inner" style={{ transform: `scale(${scale})`, width: scale > 1 ? `${100 / scale}%` : undefined }}>{children}</div></div>
    </div>
  );
}

const g = (k: string) => GLOSSARY[k];
export const EL_COLOR: Record<string, string> = { 목: '#9eddb4', 화: '#ff9cb4', 토: '#f3dca2', 금: '#e6e9ff', 수: '#8ca8ee' };

export function SajuChart({ s, onInfo }: { s: SajuResult; onInfo: (i: Info) => void }) {
  const order = ['hour', 'day', 'month', 'year'] as const; // 전통 표기: 오른쪽부터 년·월·일·시
  const max = Math.max(...ELEMENTS.map((e) => s.elementCounts[e]), 1);
  return (
    <div className="stack">
      <p className="hint" style={{ margin: 0 }}>글자를 누르면 쉬운 설명이 나와요. 글자 위아래의 이름표(편관·식신 등)는 태어난 날의 글자 “나”와 어떤 관계인지를 뜻해요.</p>
      <Zoomable name="saju">
        <div className="pillars" role="table" aria-label="사주 네 기둥">
          {order.map((k) => {
            const p = s.pillars.find((x) => x.key === k);
            if (!p) return (
              <div key={k} className="pillar na" role="cell">
                <div className="lab">시주</div>
                <div className="glyph" style={{ color: 'var(--text-3)' }}>?</div>
                <div className="glyph" style={{ color: 'var(--text-3)' }}>?</div>
                <div className="hint">태어난 시간 모름 — 계산하지 않음</div>
              </div>
            );
            return (
              <div key={k} className="pillar" role="cell">
                <div className="lab">{p.label}</div>
                <div className="hint">{p.stemTenGod}</div>
                <button className={`glyph-btn bg-${p.stemElement}`} onClick={() => onInfo({ title: `천간 ${p.stem}(${p.ko[0]})`, body: <>오행 {p.stemElement}{ELEMENT_HANJA[p.stemElement]}, {p.stemYang ? '양' : '음'}. 십신: {p.stemTenGod} — {TEN_GOD_DESC[p.stemTenGod]}{p.key === 'day' && DAY_STEM[p.stem] ? <><br />전통 비유: {DAY_STEM[p.stem].image}. {DAY_STEM[p.stem].text}</> : null}<br /><span className="faint">{g('천간')}</span></> })}>
                  <div className={`glyph el-${p.stemElement}`}>{p.stem}</div>
                  <div className="glyph-sub">{p.ko[0]} · {p.stemElement}</div>
                </button>
                <button className={`glyph-btn bg-${p.branchElement}`} style={{ marginTop: 6 }} onClick={() => onInfo({ title: `지지 ${p.branch}(${p.ko[1]})`, body: <>오행 {p.branchElement}{ELEMENT_HANJA[p.branchElement]}, {p.branchYang ? '양' : '음'}. 십신: {p.branchTenGod} — {TEN_GOD_DESC[p.branchTenGod]}<br />지장간: {p.hiddenStems.map((h) => `${h.stem}(${h.ko}·${h.tenGod})`).join(', ')}<br /><span className="faint">{g('지지')} {g('지장간')}</span></> })}>
                  <div className={`glyph el-${p.branchElement}`}>{p.branch}</div>
                  <div className="glyph-sub">{p.ko[1]} · {p.branchElement}</div>
                </button>
                <div className="hint" style={{ marginTop: 6 }}>{p.branchTenGod}</div>
                {p.nayin && <div className="faint" style={{ fontSize: '.72rem' }}>납음 {p.nayin}</div>}
              </div>
            );
          })}
        </div>
      </Zoomable>
      {s.monthUncertain && <div className="notice warn"><span className="ico">⚠</span><div>{s.monthUncertain}</div></div>}
      <div className="grid grid-2">
        <div className="panel solid">
          <h3>오행 분포 <span className="badge fact">계산</span></h3>
          <div className="element-bars">
            {ELEMENTS.map((e: Element) => (
              <button key={e} className="element-bar glyph-btn" onClick={() => onInfo({ title: `${e}${ELEMENT_HANJA[e]} — ${ELEMENT_INFO[e].keyword}`, body: <>{g('오행')}<br />상징: {ELEMENT_INFO[e].image}</> })}>
                <div className="bar"><div className="fill" style={{ height: `${(s.elementCounts[e] / max) * 100}%`, minHeight: 4, background: `linear-gradient(180deg, ${EL_COLOR[e]}, ${EL_COLOR[e]}55)` }} /></div>
                <div className={`el-${e}`} style={{ fontWeight: 600 }}>{e}</div>
                <div className="hint">{s.elementCounts[e]}자</div>
              </button>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 10 }}>천간·지지 표면 글자 {s.pillars.length * 2}자 기준(지장간 제외).</p>
        </div>
        <div className="panel solid">
          <h3>대운 <span className="badge fact">계산</span></h3>
          {s.luck ? (
            <>
              <p className="hint">{s.luck.direction} · 시작: {s.luck.startAgeText}</p>
              <div className="row" style={{ gap: 6 }}>
                {s.luck.cycles.map((c) => (
                  <div key={c.startYear} className={`pillar bg-${c.element}`} style={{ padding: '8px 10px', minWidth: 64 }}>
                    <div className={`el-${c.element}`} style={{ fontSize: '1.2rem' }}>{c.ganzhi}</div>
                    <div className="hint">{c.startAge}세~</div>
                  </div>
                ))}
              </div>
              <details style={{ marginTop: 10 }}><summary className="hint">계산 규칙</summary><p className="hint">{s.luck.basis}</p></details>
            </>
          ) : <p className="muted">{s.luckUnavailableReason}</p>}
        </div>
      </div>
      <div className="panel solid">
        <h3>세운 — 연도별 간지 <span className="badge">참고용 달력</span></h3>
        <div className="row" style={{ gap: 6 }}>
          {s.yearlyFlow.map((y) => (
            <div key={y.year} className={`pillar bg-${y.stemElement}`} style={{ padding: '8px 10px', minWidth: 76 }} title={`${y.year}년 ${y.ko}년 · 일간 기준 ${y.tenGod}`}>
              <div className="hint">{y.year}</div>
              <div className={`el-${y.stemElement}`} style={{ fontSize: '1.1rem' }}>{y.ganzhi}</div>
              <div className="faint" style={{ fontSize: '.72rem' }}>{y.tenGod}</div>
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 8 }}>{g('세운')} 각 해의 의미를 예언으로 받아들이지 마세요.</p>
      </div>
    </div>
  );
}

// 전통 명반 배치(4×4 테두리): 지지 기준 고정 위치
const BRANCH_POS: Record<string, [number, number]> = {
  사: [1, 1], 오: [1, 2], 미: [1, 3], 신: [1, 4],
  진: [2, 1], 유: [2, 4],
  묘: [3, 1], 술: [3, 4],
  인: [4, 1], 축: [4, 2], 자: [4, 3], 해: [4, 4],
};

export function ZiweiChart({ z, onInfo }: { z: ZiweiResult; onInfo: (i: Info) => void }) {
  if (!z.available) return <div className="notice warn"><span className="ico">☾</span><div><strong>자미두수 명반을 계산하지 않았습니다.</strong><br />{z.reason}</div></div>;
  const open = (p: ZiweiPalace) => onInfo({
    title: `${p.name.endsWith('궁') ? p.name : p.name + '궁'} (${p.stem}${p.branch})`,
    body: (
      <>
        주성: {p.majorStars.length ? p.majorStars.map((s) => `${s.name}${s.brightness ? `(${BRIGHTNESS_KO[s.brightness] || s.brightness})` : ''}${s.mutagen ? ` 화${s.mutagen}` : ''}`).join(', ') : '없음(공궁 — 맞은편 궁의 별을 빌려 봅니다)'}<br />
        {p.majorStars.map((s) => ZIWEI_STARS[s.name] && <span key={s.name}>· {s.name}: {ZIWEI_STARS[s.name].keyword}<br /></span>)}
        {p.majorStars.filter((s) => s.mutagen).map((s) => <span key={s.name + 'm'}>· {MUTAGEN_INFO[s.mutagen]}<br /></span>)}
        보조성: {p.minorStars.map((s) => s.name + (s.mutagen ? ` 화${s.mutagen}` : '')).join(', ') || '없음'}<br />
        기타 별: {p.adjectiveStars.join(', ') || '없음'}<br />
        대한: {p.decadal[0]}~{p.decadal[1]}세 · 장생 12신: {p.changsheng}
      </>
    ),
  });
  return (
    <div className="stack">
      <Zoomable name="ziwei">
        <div className="ziwei-grid">
          {z.palaces.map((p) => {
            const [r, c] = BRANCH_POS[p.branch] || [1, 1];
            const soul = p.name.includes('명');
            return (
              <button key={p.index} className={`zw-cell ${soul ? 'soul' : ''}`} style={{ gridRow: r, gridColumn: c }} onClick={() => open(p)}>
                <div className="row" style={{ gap: 4, justifyContent: 'space-between' }}>
                  <span className="pn">{p.name.endsWith('궁') ? p.name : p.name + '궁'}{p.isBodyPalace ? ' · 신궁' : ''}</span>
                  <span className="faint">{p.stem}{p.branch}</span>
                </div>
                <div className="major">{p.majorStars.map((s) => <span key={s.name}>{s.name}{s.mutagen && <sup style={{ color: 'var(--mint)' }}>{s.mutagen}</sup>} </span>)}{!p.majorStars.length && <span className="faint">공궁</span>}</div>
                <div className="minor">{p.minorStars.map((s) => s.name).join(' ')}</div>
                <div className="faint" style={{ fontSize: '.7rem', marginTop: 4 }}>{p.decadal[0]}–{p.decadal[1]}세</div>
              </button>
            );
          })}
          <div className="zw-center">
            <span className="eyebrow" style={{ fontSize: '.7rem' }}>Zi Wei Dou Shu</span>
            <strong style={{ fontSize: '1.1rem', margin: '6px 0' }}>{z.method === 'male' ? '남성식' : '여성식'} 명반</strong>
            <span className="hint">{z.lunarDate} · {z.timeLabel}</span>
            <span className="hint">{z.chineseDate}</span>
            <span className="hint">오행국 {z.fiveElementsClass} · 명주 {z.soulStar} · 신주 {z.bodyStar}</span>
          </div>
        </div>
      </Zoomable>
      <p className="hint">궁을 누르면 별 설명이 열립니다. {g('명반')} {g('사화')}</p>
    </div>
  );
}

export function AstroWheel({ a, onInfo }: { a: AstrologyResult; onInfo: (i: Info) => void }) {
  const size = 560, cx = size / 2, cy = size / 2;
  const R1 = 262, R2 = 222, R3 = 160, R4 = 120;
  const asc = a.ascendant?.lon ?? 0; // 시간 모르면 양자리 0°를 왼쪽에 둠
  const toXY = (lon: number, r: number) => {
    const ang = Math.PI - ((lon - asc) * Math.PI) / 180; // ASC가 왼쪽(9시)
    return [cx + r * Math.cos(ang), cy - r * Math.sin(ang)];
  };
  const signColors = ['#ff9cb4', '#9eddb4', '#cfdcff', '#8ca8ee'];
  // 겹치는 행성 라벨 분산
  const placed: { lon: number; r: number }[] = [];
  const planetR = (lon: number) => {
    let r = R3 - 18;
    while (placed.some((p) => Math.abs(((p.lon - lon + 540) % 360) - 180) < 7 && p.r === r)) r -= 26;
    placed.push({ lon, r });
    return r;
  };
  const sorted = [...a.planets].sort((x, y) => x.lon - y.lon);
  return (
    <div className="stack">
      <Zoomable name="astrology" svgId="astro-wheel">
        <svg id="astro-wheel" className="astro-svg" viewBox={`-34 -24 ${size + 68} ${size + 48}`} role="img" aria-label="출생 차트 원형 도표" xmlns="http://www.w3.org/2000/svg" fontFamily="Pretendard Variable, sans-serif">
          <defs>
            <radialGradient id="wheel-bg"><stop offset="0" stopColor="#3a2f72" /><stop offset="1" stopColor="#1b1733" /></radialGradient>
          </defs>
          <circle cx={cx} cy={cy} r={R1} fill="url(#wheel-bg)" stroke="#eeb7da" strokeOpacity=".5" />
          <circle cx={cx} cy={cy} r={R2} fill="none" stroke="#eeb7da" strokeOpacity=".4" />
          <circle cx={cx} cy={cy} r={R3} fill="rgba(18,15,36,.5)" stroke="#8ca8ee" strokeOpacity=".4" />
          <circle cx={cx} cy={cy} r={R4} fill="none" stroke="#8ca8ee" strokeOpacity=".25" />
          {SIGNS.map((name, i) => {
            const [x1, y1] = toXY(i * 30, R2), [x2, y2] = toXY(i * 30, R1);
            const [tx, ty] = toXY(i * 30 + 15, (R1 + R2) / 2);
            return (
              <g key={name}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#eeb7da" strokeOpacity=".4" />
                <text x={tx} y={ty} fill={signColors[i % 4]} fontSize="20" textAnchor="middle" dominantBaseline="central" style={{ cursor: 'pointer', fontFamily: '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols", serif' }}
                  onClick={() => onInfo({ title: `${name} ${SIGN_GLYPHS[i]}`, body: <>{SIGN_INFO[i].keyword}. 황경 {i * 30}°~{i * 30 + 30}°.<br /><span className="faint">{GLOSSARY['별자리']}</span></> })}>{SIGN_GLYPHS[i] + '\uFE0E'}</text>
              </g>
            );
          })}
          {a.houses && a.houses.cusps.map((c, i) => {
            const [x1, y1] = toXY(c, R4), [x2, y2] = toXY(c, R2);
            const [hx, hy] = toXY(c + 15, R4 - 14);
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 3 === 0 ? '#f3dca2' : '#8ca8ee'} strokeOpacity={i % 3 === 0 ? 0.9 : 0.3} strokeWidth={i % 3 === 0 ? 1.6 : 1} />
                <text x={hx} y={hy} fill="#a59bc9" fontSize="11" textAnchor="middle" dominantBaseline="central">{i + 1}</text>
              </g>
            );
          })}
          {a.aspects.filter((x) => !['ASC', 'MC'].includes(x.a) && !['ASC', 'MC'].includes(x.b)).slice(0, 18).map((x, i) => {
            const pa = a.planets.find((p) => p.id === x.a)!, pb = a.planets.find((p) => p.id === x.b)!;
            const [x1, y1] = toXY(pa.lon, R4 - 4), [x2, y2] = toXY(pb.lon, R4 - 4);
            const col = { conjunction: '#f3dca2', sextile: '#9eddd3', square: '#ff9cb4', trine: '#8ca8ee', opposition: '#eeb7da' }[x.type] || '#fff';
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeOpacity={x.uncertain ? 0.25 : 0.55} strokeDasharray={x.uncertain ? '4 4' : undefined} />;
          })}
          {sorted.map((p) => {
            const r = planetR(p.lon);
            const [x, y] = toXY(p.lon, r);
            const [mx, my] = toXY(p.lon, R3);
            return (
              <g key={p.id} style={{ cursor: 'pointer' }} onClick={() => onInfo({ title: `${p.ko} ${p.glyph} — ${p.signName} ${formatDeg(p.degInSign)}`, body: <>{PLANET_ROLE[p.id]}.{p.retrograde ? ' 역행 중.' : ''}{p.house ? ` ${p.house}하우스(${HOUSE_MEANING[p.house]}).` : ''}{p.uncertain ? ' (태어난 시간을 몰라 정오 기준 근사값)' : ''}<br /><span className="faint">{p.signName}: {SIGN_INFO[p.sign].keyword}</span></> })}>
                <line x1={mx} y1={my} x2={x} y2={y} stroke="#fff" strokeOpacity=".2" />
                <circle cx={x} cy={y} r="13" fill="rgba(42,31,77,.9)" stroke={p.uncertain ? '#ffd7a0' : '#eeb7da'} strokeOpacity=".7" />
                <text x={x} y={y + 1} fill="#fff" fontSize="15" textAnchor="middle" dominantBaseline="central">{p.glyph}</text>
                {p.retrograde && <text x={x + 13} y={y - 10} fill="#ffd7a0" fontSize="9">R</text>}
              </g>
            );
          })}
          {a.ascendant && (() => { const [x, y] = toXY(a.ascendant.lon, R1 + 2); return <text x={x - 6} y={y} fill="#f3dca2" fontSize="12" textAnchor="end" dominantBaseline="central">ASC</text>; })()}
          {a.midheaven && (() => { const [x, y] = toXY(a.midheaven.lon, R1 + 12); return <text x={x} y={y} fill="#f3dca2" fontSize="12" textAnchor="middle" dominantBaseline="central">MC</text>; })()}
          {!a.ascendant && <text x={cx} y={cy} fill="#a59bc9" fontSize="12" textAnchor="middle">시간 모름 · 하우스 없음</text>}
        </svg>
      </Zoomable>
      {a.timeDependentUnavailable && <div className="notice warn"><span className="ico">⚠</span><div>{a.timeDependentUnavailable}</div></div>}
      {a.moonSignUncertain && <div className="notice warn"><span className="ico">☽</span><div>{a.moonSignUncertain}</div></div>}
      <div className="panel solid" style={{ overflowX: 'auto' }}>
        <table className="planet-table">
          <thead><tr><th>천체</th><th>별자리</th><th>도수</th><th>하우스</th><th>비고</th></tr></thead>
          <tbody>
            {a.ascendant && <tr><td>상승궁 ASC</td><td>{a.ascendant.signName}</td><td>{formatDeg(a.ascendant.degInSign)}</td><td>1 시작</td><td /></tr>}
            {a.midheaven && <tr><td>중천 MC</td><td>{a.midheaven.signName}</td><td>{formatDeg(a.midheaven.degInSign)}</td><td>—</td><td /></tr>}
            {a.planets.map((p) => (
              <tr key={p.id}><td>{p.glyph} {p.ko}</td><td>{p.signName}</td><td>{formatDeg(p.degInSign)}</td><td>{p.house ?? '—'}</td><td>{[p.retrograde && '역행', p.uncertain && '정오 기준 근사'].filter(Boolean).join(', ')}</td></tr>
            ))}
          </tbody>
        </table>
        {a.aspects.length > 0 && (
          <details style={{ marginTop: 12 }}>
            <summary>주요 각(aspect) {a.aspects.length}개 보기</summary>
            <ul className="fact-list">{a.aspects.slice(0, 30).map((x, i) => <li key={i}>{x.a} – {x.b}: {x.ko}, 오차 {x.orb.toFixed(1)}°{x.uncertain ? ' (달 위치 근사)' : ''}</li>)}</ul>
          </details>
        )}
      </div>
    </div>
  );
}
