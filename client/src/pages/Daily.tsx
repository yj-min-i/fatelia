import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHead, Notice } from '../components/Layout';
import { dailyContent, personalDaily, seoulDateString, iljinRelation } from '@shared/engine/daily';
import { ELEMENT_HANJA } from '@shared/engine/saju';
import { loadBirth, addEntry } from '../lib/store';
import { useChart } from './Archive';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { ambient, playChime } from '../lib/sound';

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  let cur = '';
  for (const ch of text) {
    if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch.trim() ? ch : ''; }
    else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawTalisman(c: HTMLCanvasElement, t: { name: string; blessing: string; colors: string[]; seed: number }, date: string) {
  const W = 600, H = 1000;
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  let s = t.seed || 1;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#231c48'); bg.addColorStop(0.5, '#3b2c6e'); bg.addColorStop(1, '#1b1733');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 400, 20, W / 2, 400, 420);
  glow.addColorStop(0, t.colors[0] + 'cc'); glow.addColorStop(0.45, t.colors[1] + '55'); glow.addColorStop(1, 'transparent');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { g.globalAlpha = 0.3 + rnd() * 0.7; g.fillStyle = rnd() > 0.7 ? t.colors[2] : '#fff'; g.beginPath(); g.arc(rnd() * W, rnd() * H, rnd() * 1.6 + 0.3, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#fff4d6'); gold.addColorStop(0.5, '#f3dca2'); gold.addColorStop(1, '#e6c9ff');
  g.strokeStyle = gold; g.lineWidth = 2.5; g.strokeRect(24, 24, W - 48, H - 48);
  g.lineWidth = 1; g.strokeRect(38, 38, W - 76, H - 76);
  const star = (x: number, y: number, r: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const rr = i % 2 ? r * 0.32 : r; g.lineTo(x + Math.cos(a - Math.PI / 2) * rr, y + Math.sin(a - Math.PI / 2) * rr); }
    g.closePath(); g.fill();
  };
  [[38, 38], [W - 38, 38], [38, H - 38], [W - 38, H - 38]].forEach(([x, y]) => star(x, y, 16, gold));
  // 중앙 문양
  const cx = W / 2, cy = 400;
  g.strokeStyle = gold; g.lineWidth = 1.4;
  [190, 170, 120].forEach((r) => { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); });
  const n = 5 + Math.floor(rnd() * 4);
  g.lineWidth = 1.2; g.beginPath();
  for (let i = 0; i <= n * 2; i++) { const a = (i * Math.PI * 2 * 2) / (n * 2) - Math.PI / 2; g.lineTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170); }
  g.stroke();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 175, cy + Math.sin(a) * 175); g.lineTo(cx + Math.cos(a) * (i % 2 ? 185 : 190), cy + Math.sin(a) * (i % 2 ? 185 : 190)); g.stroke(); }
  const pts = Array.from({ length: 6 }, () => [cx + (rnd() - 0.5) * 180, cy + (rnd() - 0.5) * 180]);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  pts.forEach(([x, y]) => star(x, y, 7, '#fff'));
  const orb = g.createRadialGradient(cx - 14, cy - 14, 4, cx, cy, 64);
  orb.addColorStop(0, '#fff'); orb.addColorStop(0.45, t.colors[1]); orb.addColorStop(1, t.colors[0] + '00');
  g.fillStyle = orb; g.beginPath(); g.arc(cx, cy, 64, 0, 7); g.fill();
  star(cx, cy, 30, '#fff');
  // 글자
  g.textAlign = 'center';
  g.fillStyle = '#f7d3ea'; g.font = 'italic 400 22px "Cormorant Garamond", serif';
  g.fillText('✧ TALISMAN OF FATELIA ✧', cx, 120);
  g.fillStyle = '#fff'; g.font = '500 44px "Pretendard Variable", Pretendard, sans-serif';
  g.fillText(t.name, cx, 680);
  g.font = '400 26px "Pretendard Variable", Pretendard, sans-serif'; g.fillStyle = '#e8e0ff';
  wrap(g, t.blessing, W - 140).forEach((l, i) => g.fillText(l, cx, 740 + i * 40));
  g.font = '400 20px "Pretendard Variable", Pretendard, sans-serif'; g.fillStyle = '#a59bc9';
  g.fillText(date, cx, 860);
  g.font = '400 30px "Bodoni Moda", serif'; g.fillStyle = gold;
  g.fillText('F A T E L I A', cx, 920);
  g.font = '400 13px "Pretendard Variable", Pretendard, sans-serif'; g.fillStyle = '#8f86b3';
  g.fillText('문화적·창작적 디지털 카드이며 초자연적 효능을 보장하지 않습니다', cx, 950);
}

export default function Daily() {
  const { user } = useAuth();
  const toast = useToast();
  const [date, setDate] = useState(() => seoulDateString());
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [birth] = useState(() => loadBirth());
  const chart = useChart(birth);
  // 출생 정보가 있으면 내 사주(일간·일지·부족한 오행)에 맞춘 메시지·부적, 없으면 날짜 공통 메시지
  const d = useMemo(() => {
    if (!chart) return { ...dailyContent(date), personal: null as null | { tenGod: string; branchNote: string; fillNote: string } };
    const day = chart.saju.pillars.find((p) => p.key === 'day')!;
    return personalDaily(date, { dayStem: day.stem, dayBranch: day.branch, dayElement: chart.saju.dayMaster.element, missing: chart.saju.missingElements, signature: chart.saju.pillars.map((p) => p.stem + p.branch).join('') });
  }, [date, chart]);
  const rel = chart ? iljinRelation(chart.saju.dayMaster.element, d.iljin.stemElement) : null;
  useEffect(() => { ambient.start('home'); }, []);
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => { if (alive && canvas.current) drawTalisman(canvas.current, d.talisman, date.replace(/-/g, '. ')); });
    return () => { alive = false; };
  }, [d, date]);
  useEffect(() => { setOpen(false); }, [date]);

  const savePng = () => {
    const a = document.createElement('a');
    a.href = canvas.current!.toDataURL('image/png');
    a.download = `fatelia-talisman-${date}.png`;
    a.click();
  };
  const copy = async () => {
    const text = `[${d.talisman.name}] ${d.talisman.blessing}\n오늘의 별빛 — ${d.theme}: ${d.message}\n— FATELIA ${date}`;
    try { await navigator.clipboard.writeText(text); toast('부적 문구를 복사했어요.'); } catch { toast('복사 권한이 없어요. 문구를 길게 눌러 복사해 주세요.', true); }
  };
  const save = async () => {
    try {
      await addEntry(user, { kind: 'talisman', title: d.talisman.name, body: d.talisman.blessing, data: { date, theme: d.theme, message: d.message, talismanId: d.talisman.id, seed: d.talisman.seed } });
      toast('나의 서재에 부적을 보관했어요.');
    } catch (e: any) { toast(e.message, true); }
  };

  return (
    <div className="page">
      <PageHead en="Stellar Guide" title="별빛의 안내" desc="오늘의 당신에게 도착한 작은 마법을 열어보세요." />
      <div className="row" style={{ justifyContent: 'center', marginBottom: 20 }}>
        <label className="hint" htmlFor="dd">날짜</label>
        <input id="dd" className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 'auto', minHeight: 40 }} />
        {date !== seoulDateString() && <button className="btn small" onClick={() => setDate(seoulDateString())}>오늘로</button>}
      </div>
      <div className="daily-stage">
        <div>
          <button className={`flip-card ${open ? 'open' : ''}`} onClick={() => { setOpen(true); playChime(); }} aria-label={open ? '오늘의 메시지' : '카드를 눌러 오늘의 메시지 열기'}>
            <div className="flip-inner">
              <div className="flip-face flip-front">
                <div className="moon-orb" />
                <p className="eyebrow" style={{ marginTop: 30 }}>Today's Starlight</p>
                <p style={{ fontSize: '1.2rem', fontWeight: 300 }}>카드를 눌러 오늘의 메시지를 열어보세요</p>
                <p className="faint">{date}</p>
              </div>
              <div className="flip-face flip-back">
                <div style={{ fontSize: '3rem', color: 'var(--pink-2)', lineHeight: 1 }}>{d.symbol}</div>
                <p className="eyebrow" style={{ margin: '14px 0 6px' }}>{d.theme}</p>
                <p style={{ fontSize: '1.08rem', lineHeight: 1.85, fontWeight: 300 }}>{d.message}</p>
                <div className="notice" style={{ marginTop: 10, textAlign: 'left' }}><span className="ico">❀</span><div><strong>오늘의 작은 행동</strong><br />{d.action}</div></div>
                {d.personal ? (
                  <>
                    {[d.personal.branchNote, d.personal.fillNote].filter(Boolean).map((t, i) => <p key={i} className="muted" style={{ fontSize: '.9rem', marginTop: 8, textAlign: 'left' }}>✧ {t}</p>)}
                    <p className="faint" style={{ marginTop: 12, fontSize: '.78rem' }}>나의 사주(일간 {chart!.saju.dayMaster.stem})와 오늘 일진의 관계 — 오늘은 <strong>{d.personal.tenGod}</strong>의 날 — 로 고른 메시지예요. 전통적 상징 해석이며 미래를 예측하지 않아요.</p>
                  </>
                ) : <p className="faint" style={{ marginTop: 14, fontSize: '.78rem' }}>지금은 모두에게 같은 날짜 메시지예요. <Link to="/archive" onClick={(e) => e.stopPropagation()}>출생 정보를 입력</Link>하면 내 사주에 맞춘 메시지와 부적으로 바뀌어요.</p>}
              </div>
            </div>
          </button>
          <div className="panel solid" style={{ marginTop: 20 }}>
            <h3>오늘의 일진 <span className="badge fact">실제 계산</span></h3>
            <p style={{ fontSize: '1.4rem', margin: '4px 0' }}>{d.iljin.ganzhi} <span className="muted" style={{ fontSize: '1rem' }}>({d.iljin.ko}일) · 천간 {d.iljin.stemElement}{ELEMENT_HANJA[d.iljin.stemElement]}</span></p>
            {rel ? (
              <>
                <p className="muted" style={{ marginBottom: 6 }}><span className="badge reading">전통 상징 해석</span> 나의 일간 {chart!.saju.dayMaster.stem}({chart!.saju.dayMaster.element})과의 관계: <strong>{rel.kind}</strong></p>
                <p className="muted">{rel.text}</p>
              </>
            ) : <p className="hint">운명의 기록관에서 출생 정보를 입력하면 오늘 일진과 나의 일간의 전통적 관계(생·극)를 함께 보여드려요. <Link to="/archive">입력하기</Link></p>}
          </div>
        </div>
        <div className="panel solid" style={{ textAlign: 'center' }}>
          <h3 style={{ marginBottom: 4 }}>오늘의 부적</h3>
          <p className="hint">{d.talisman.name} — {d.personal ? `나의 일간(${chart!.saju.dayMaster.element}) 색과 오늘의 ${d.personal.tenGod} 기운으로 만든 나만의 부적이에요.` : '출생 정보를 입력하면 나만의 부적으로 바뀌어요.'} 이미지로 저장하거나 문구를 복사할 수 있어요.</p>
          <canvas ref={canvas} className="talisman-canvas" role="img" aria-label={`${d.talisman.name}: ${d.talisman.blessing}`} />
          <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
            <button className="btn primary small" onClick={savePng}>이미지 저장</button>
            <button className="btn small" onClick={copy}>문구 복사</button>
            <button className="btn small" onClick={save}>서재에 보관</button>
            <Link className="btn small ghost" to="/world/garden">소원의 정원에 다짐 남기기 →</Link>
          </div>
          <div style={{ marginTop: 14 }}><Notice kind="plain" icon="✧">디지털 부적은 문화적·창작적 체험입니다. 행운·건강·재물 등의 효험을 약속하지 않습니다.</Notice></div>
        </div>
      </div>
    </div>
  );
}
