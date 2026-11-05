import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHead, Notice } from '../components/Layout';
import { BirthForm, SaveChoice } from '../components/BirthForm';
import { SajuChart, ZiweiChart, AstroWheel, InfoCard, Info } from '../charts/Charts';
import { computeChart } from '@shared/engine/report';
import { CHAPTERS } from '@shared/engine/content';
import type { BirthInput } from '@shared/engine/time';
import { loadBirth, saveBirthSession, saveBirthDevice, clearBirth } from '../lib/store';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { GLOSSARY } from '../charts/glossary';
import { ambient } from '../lib/sound';
import { ResultSummary } from '../components/ResultSummary';

type Tab = 'saju' | 'ziwei' | 'astro';

export function useChart(birth: BirthInput | null) {
  return useMemo(() => {
    if (!birth) return null;
    try { return computeChart(birth); } catch (e) { console.error(e); return null; }
  }, [birth]);
}

export default function Archive() {
  const { user } = useAuth();
  const toast = useToast();
  const [birth, setBirth] = useState<BirthInput | null>(() => loadBirth());
  const [editing, setEditing] = useState(!birth);
  const [tab, setTab] = useState<Tab>('saju');
  const [info, setInfo] = useState<Info | null>(null);
  const [accountProfile, setAccountProfile] = useState<BirthInput | null>(null);
  const chart = useChart(birth);
  useEffect(() => { ambient.start('home'); }, []);

  useEffect(() => {
    if (!user) return;
    api<{ profile: BirthInput | null }>('/api/library/birth-profile').then((r) => setAccountProfile(r.profile)).catch(() => {});
  }, [user]);

  const onSubmit = async (b: BirthInput, save: SaveChoice) => {
    setBirth(b);
    saveBirthSession(b);
    saveBirthDevice(save.device ? b : null);
    setEditing(false);
    setTab('saju');
    if (save.account) {
      try { await api('/api/library/birth-profile', { method: 'PUT', body: { profile: b, consent: true } }); toast('계정에 출생 정보를 저장했어요.'); setAccountProfile(b); }
      catch (e: any) { toast(e.message, true); }
    }
    setTimeout(() => document.getElementById('chart-area')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const b = chart?.birth;
  return (
    <div className="page">
      <PageHead en="Fate Archive" title="운명의 기록관" desc="생년월일을 넣으면 사주·자미두수·점성술로 나를 한눈에 정리해 드려요. 어려운 표는 궁금할 때만 펼쳐 보세요." />

      {accountProfile && !birth && (
        <div style={{ marginBottom: 16 }}>
          <Notice icon="☾">계정에 저장된 출생 정보가 있어요. <button className="btn small" style={{ marginLeft: 8 }} onClick={() => { setBirth(accountProfile); saveBirthSession(accountProfile); setEditing(false); }}>불러오기</button></Notice>
        </div>
      )}

      {editing || !chart ? (
        <BirthForm initial={birth} onSubmit={onSubmit} />
      ) : (
        <div className="panel solid row" style={{ gap: 16 }}>
          <div>
            <span className="eyebrow" style={{ fontSize: '.7rem' }}>Your Moment</span>
            <div style={{ fontSize: '1.15rem' }}>{b!.input.date} {b!.hour === null ? '· 시간 모름' : `· ${b!.input.time}`} · {b!.locationLabel}</div>
          </div>
          <span className="spacer" />
          <button className="btn small" onClick={() => setEditing(true)}>정보 수정</button>
          <button className="btn small ghost" onClick={() => { clearBirth(); setBirth(null); setEditing(true); }}>이 기기에서 지우기</button>
        </div>
      )}

      {chart && !editing && (
        <div id="chart-area" style={{ marginTop: 34, scrollMarginTop: 90 }} className="fade-in">
          {b!.warnings.length > 0 && <div style={{ marginBottom: 16 }} className="stack">{b!.warnings.map((w, i) => <Notice key={i} kind="warn" icon="⚠">{w}</Notice>)}</div>}
          <ResultSummary chart={chart} />

          <div className="section-title" style={{ marginTop: 48 }}>
            <h2 style={{ fontSize: '1.3rem' }}>계산 결과 자세히 보기</h2>
            <p className="muted">글자나 칸을 누르면 쉬운 설명이 열려요.</p>
          </div>
          <div className="tabs" role="tablist" aria-label="차트 종류">
            {([['saju', '사주명리'], ['ziwei', '자미두수'], ['astro', '서양 점성술']] as [Tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === 'saju' && <SajuChart s={chart.saju} onInfo={setInfo} />}
            {tab === 'ziwei' && <ZiweiChart z={chart.ziwei} onInfo={setInfo} />}
            {tab === 'astro' && <AstroWheel a={chart.astro} onInfo={setInfo} />}
          </div>

          <div className="stack" style={{ marginTop: 20 }}>
            <details className="panel solid">
              <summary>ⓘ 어려운 용어 풀이</summary>
              <dl style={{ marginTop: 12 }}>{Object.entries(GLOSSARY).map(([k, v]) => <div key={k} style={{ marginBottom: 10 }}><dt style={{ color: 'var(--pink-2)', fontWeight: 600 }}>{k}</dt><dd style={{ margin: 0 }} className="muted">{v}</dd></div>)}</dl>
            </details>
            <details className="panel solid prose">
              <summary>ⓘ 계산 방법이 궁금하다면</summary>
              <p className="muted">적용한 방식 — 운의 흐름: {b!.input.ziweiMethod === 'none' ? '선택 안 함' : b!.input.ziweiMethod === 'male' ? '남성식' : '여성식'} · 23시 경계: {b!.input.sajuDayBoundary === 'zi23' ? '23시 기준' : '자정 기준'} · 경도 보정: {b!.input.trueSolarTime ? '적용' : '미적용'} · 하우스: {chart.astro.houses?.label ?? '시간 모름'}</p>
              <p className="muted">출생 순간: UTC {b!.utc.toISOString().replace('T', ' ').slice(0, 16)} · 사주 일·시주 기준 시각: {chart.saju.localTimeUsed}</p>
              <h4>사주명리</h4><ul>{chart.saju.basis.map((x, i) => <li key={i}>{x}</li>)}<li>시간대 변환은 IANA 시간대 데이터베이스를 사용합니다(한국의 1954~1961 UTC+8:30, 1948~1960·1987~1988 서머타임 반영). 1970년 이전 기록은 자료마다 차이가 있을 수 있습니다.</li></ul>
              <h4>자미두수</h4>{chart.ziwei.available ? <ul>{chart.ziwei.basis.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{chart.ziwei.reason}</p>}
              <h4>서양 점성술</h4><ul>{chart.astro.basis.map((x, i) => <li key={i}>{x}</li>)}</ul>
              <Notice kind="warn" icon="✧">세 전통은 서로 다른 문화권의 상징 체계입니다. 함께 본다고 예측 정확도가 높아지지 않으며, 계산 결과는 “사실”이지만 그 해석은 “문화적 콘텐츠”입니다.</Notice>
            </details>
          </div>

          <div id="chapters" className="section-title" style={{ marginTop: 60, scrollMarginTop: 90 }}>
            <span className="eyebrow">✧ Six Chapters ✧</span>
            <h2>여섯 분야 인생 리포트</h2>
            <p className="muted">관심 있는 분야를 골라 세 전통의 해석을 비교해 보세요.</p>
          </div>
          <div className="report-cards">
            {CHAPTERS.map((c) => (
              <Link key={c.id} to={`/archive/report/${c.id}`} className="report-card">
                <span className="no">CHAPTER {c.no}</span>
                <strong style={{ fontSize: '1.2rem' }}><span style={{ color: 'var(--pink-2)' }}>{c.icon}</span> {c.title}</strong>
                <span className="faint">{c.subtitle}</span>
                <span className="muted" style={{ fontSize: '.9rem' }}>{c.intro}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <InfoCard info={info} onClose={() => setInfo(null)} />
    </div>
  );
}
