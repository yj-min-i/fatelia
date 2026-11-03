import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { buildChapter } from '@shared/engine/report';
import { CHAPTERS, ChapterId, SYSTEM_LABEL } from '@shared/engine/content';
import { loadBirth, addEntry } from '../lib/store';
import { useChart } from './Archive';
import { Notice, PageHead } from '../components/Layout';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { EXPLORE } from '@shared/engine/explore';
import { api, streamSse } from '../lib/api';
import { Markdown, reportToMarkdown } from '../lib/markdown';

const SYS_COLOR = { saju: '#EEB7DA', ziwei: '#9EDDD3', astro: '#8CA8EE' };

export default function Report() {
  const { topic } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [birth] = useState(() => loadBirth());
  const chart = useChart(birth);
  const meta = CHAPTERS.find((c) => c.id === topic);
  const rep = useMemo(() => (chart && meta ? buildChapter(chart, meta.id as ChapterId) : null), [chart, meta]);
  const [saving, setSaving] = useState(false);
  const [interest, setInterest] = useState<string | null>(null);
  useEffect(() => setInterest(null), [topic]);

  if (!meta) return <div className="page narrow"><Notice kind="err">존재하지 않는 리포트 분야입니다.</Notice></div>;
  if (!chart || !rep) {
    return (
      <div className="page narrow">
        <PageHead en={`Chapter ${meta.no}`} title={`${meta.title} 리포트`} desc={meta.intro} />
        <Notice icon="☾">리포트를 보려면 먼저 운명의 기록관에서 출생 정보를 입력해 주세요. <Link className="btn small" style={{ marginLeft: 8 }} to="/archive">나의 시간 열기</Link></Notice>
      </div>
    );
  }
  const idx = CHAPTERS.findIndex((c) => c.id === meta.id);
  const prev = CHAPTERS[(idx + 5) % 6], next = CHAPTERS[(idx + 1) % 6];

  const save = async () => {
    setSaving(true);
    try {
      await addEntry(user, { kind: 'report', title: `${rep.title} 리포트`, body: rep.summary, data: { chapter: rep.id, report: rep, birthDate: chart.birth.input.date } });
      toast(user ? '나의 서재(계정)에 저장했어요.' : '이 브라우저의 서재에 저장했어요. 로그인하면 계정으로 옮길 수 있어요.');
    } catch (e: any) { toast(e.message, true); }
    setSaving(false);
  };

  return (
    <div className="page narrow">
      <PageHead en={`Chapter ${rep.no} · ${meta.subtitle}`} title={`${meta.icon} ${rep.title}`} desc={rep.intro} />
      <div className="row no-print" style={{ justifyContent: 'center', marginBottom: 22 }}>
        <button className="btn small" onClick={save} disabled={saving}>✧ 서재에 저장</button>
        <button className="btn small" onClick={() => window.print()}>인쇄 / PDF로 저장</button>
        <button className="btn small" onClick={() => { const blob = new Blob([reportToMarkdown(rep)], { type: 'text/markdown' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `fatelia-${rep.id}-report.md`; a.click(); }}>텍스트(.md) 저장</button>
        <button className="btn small primary" onClick={() => nav('/consultation', { state: { context: rep.summary, topic: rep.id, title: `${rep.title} 리포트 이어서` } })}>AI 상담에서 이어서 묻기</button>
      </div>

      <div className="row no-print" style={{ justifyContent: 'center', gap: 8, marginBottom: 26 }}>
        <span className="badge fact">◆ 계산된 사실</span>
        <span className="badge reading">✧ 전통적 상징 해석</span>
        <span className="badge suggest">❀ 성찰 질문·제안</span>
      </div>

      <article className="panel reading">
        {rep.sections.map((s) => (
          <section key={s.system} className="sys-section" style={{ ['--c' as any]: SYS_COLOR[s.system] }}>
            <h3>{SYSTEM_LABEL[s.system]}{!s.available && <span className="badge warn">계산 안 함</span>}</h3>
            {s.available ? (
              <>
                <div className="badge fact" style={{ marginBottom: 4 }}>계산된 사실</div>
                <ul className="fact-list">{s.facts.map((f, i) => <li key={i}>{f}</li>)}</ul>
                {s.readings.length > 0 && <>
                  <div className="badge reading" style={{ margin: '8px 0 4px' }}>전통적 상징 해석</div>
                  <ul className="read-list">{s.readings.map((f, i) => <li key={i}>{f}</li>)}</ul>
                </>}
              </>
            ) : <p className="muted">{s.unavailableReason}</p>}
          </section>
        ))}
        <hr className="divider" />
        <h3>세 전통이 겹치는 주제</h3>
        {rep.commonThemes.length ? (
          <>
            <div>{rep.commonThemes.map((c) => <span key={c.theme} className="theme-pill">{c.label} · {c.systems.join('·')}</span>)}</div>
            <ul className="read-list">{rep.commonThemes.map((c) => <li key={c.theme}><strong>{c.label}</strong> — {c.lens}</li>)}</ul>
          </>
        ) : <p className="muted">이번 분야에서는 두 체계 이상에서 공통으로 두드러지는 주제가 없었어요. 서로 다른 관점이 각각의 실마리를 주고 있습니다.</p>}
        {rep.differences.length > 0 && <>
          <h3 style={{ marginTop: 20 }}>서로 다른 관점</h3>
          <ul className="read-list">{rep.differences.map((d, i) => <li key={i}>{d}</li>)}</ul>
        </>}
        <hr className="divider" />
        <h3>생각해 볼 질문 <span className="badge suggest">제안</span></h3>
        <ol>{rep.questions.map((q, i) => <li key={i} style={{ marginBottom: 6 }}>{q}</li>)}</ol>
        <h3>작은 실천 아이디어 <span className="badge suggest">제안</span></h3>
        <ul className="read-list">{rep.actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
        <hr className="divider" />
        <h3>해석의 조건과 한계</h3>
        <ul className="fact-list">{rep.limits.map((l, i) => <li key={i} className="muted">{l}</li>)}</ul>
        <p className="hint">이 리포트는 규칙 기반 해석 문장으로 구성되었으며, AI가 작성한 글이 아닙니다.</p>
      </article>

      <Explore chapter={meta.id as ChapterId} picked={interest} onPick={setInterest} />
      <AiNarrative chapter={meta.id} title={rep.title} summary={rep.summary} interest={interest} />

      <div className="row no-print" style={{ justifyContent: 'space-between', marginTop: 24 }}>
        <Link className="btn small" to={`/archive/report/${prev.id}`}>← {prev.title}</Link>
        <Link className="btn small ghost" to="/archive">차트로 돌아가기</Link>
        <Link className="btn small" to={`/archive/report/${next.id}`}>{next.title} →</Link>
      </div>
    </div>
  );
}

function Explore({ chapter, picked, onPick }: { chapter: ChapterId; picked: string | null; onPick: (id: string | null) => void }) {
  const ex = EXPLORE[chapter];
  const [done, setDone] = useState<Record<string, boolean>>({});
  if (!ex) return null;
  const choice = ex.choices.find((c) => c.id === picked);
  return (
    <section className="panel solid no-print" style={{ marginTop: 26 }} aria-labelledby="explore-title">
      <span className="eyebrow" style={{ fontSize: '.72rem' }}>Real-life Exploration</span>
      <h2 id="explore-title" style={{ fontSize: '1.25rem', marginTop: 6 }}>현실 탐색 — {ex.hook}</h2>
      <p className="muted" style={{ fontSize: '.92rem' }}>출생 정보와 상관없이, <strong>직접 고른 관심사</strong>에 대해서만 현실에서 확인해 볼 단계를 제안해요. {ex.question}</p>
      <div className="radio-group" role="radiogroup" aria-label={ex.question}>
        {ex.choices.map((c) => <label key={c.id} className="radio-chip"><input type="radio" name="explore" checked={picked === c.id} onChange={() => onPick(c.id)} /><span>{c.label}</span></label>)}
        {picked && <button className="btn small ghost" onClick={() => onPick(null)}>선택 해제</button>}
      </div>
      {choice && (
        <div className="grid grid-2" style={{ marginTop: 16 }}>
          <div>
            <h3 style={{ fontSize: '1rem' }}>{choice.label} <span className="badge suggest">제안</span></h3>
            <p className="hint">{choice.desc}</p>
            <ul style={{ listStyle: 'none', padding: 0 }}>{choice.steps.map((s, i) => (
              <li key={i}><label className="check"><input type="checkbox" checked={!!done[choice.id + i]} onChange={(e) => setDone((d) => ({ ...d, [choice.id + i]: e.target.checked }))} /><span style={done[choice.id + i] ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{s}</span></label></li>
            ))}</ul>
          </div>
          <div>
            <h3 style={{ fontSize: '1rem' }}>참고할 방향</h3>
            <ul className="read-list">{choice.resources.map((r, i) => <li key={i} className="muted">{r}</li>)}</ul>
            <p className="hint">특정 기업·학과·상품을 추천하거나 결과를 보장하지 않아요. 최신 정보는 공식 채용·입학·금융 안내에서 확인하세요.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function AiNarrative({ chapter, title, summary, interest }: { chapter: string; title: string; summary: string; interest: string | null }) {
  const { user, portfolio } = useAuth();
  const guest = portfolio && !user; // 포트폴리오 데모: 결과는 이 브라우저의 서재에 저장
  const toast = useToast();
  const [status, setStatus] = useState<any>(null);
  const [consent, setConsent] = useState(false);
  const loadStatus = () => (guest ? api('/api/ai/guest/status').then((s) => ({ ...s, requireCredits: false, dailyFree: s.dailyLimit })) : api('/api/ai/status')).then(setStatus).catch(() => {});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const ac = useRef<AbortController | null>(null);
  useEffect(() => { if (user || guest) loadStatus(); }, [user, guest]); // eslint-disable-line
  useEffect(() => { setText(''); setSaved(false); setErr(null); }, [chapter]);
  const ex = (EXPLORE as any)[chapter];
  const interestLabel = interest && ex ? ex.choices.find((c: any) => c.id === interest)?.label : null;
  const run = async () => {
    setBusy(true); setText(''); setErr(null); setSaved(false);
    ac.current = new AbortController();
    try {
      await streamSse(guest ? '/api/ai/guest/report' : '/api/ai/report', { consent: true, chapter, chapterTitle: title, context: summary, interest: interestLabel || undefined }, ac.current.signal, async (ev, d) => {
        if (ev === 'delta') setText((t) => t + d.text);
        if (ev === 'done' && guest) {
          await addEntry(null, { kind: 'report', title: `AI 서술형 리포트 — ${title}`, body: d.text, data: { ai: true, chapter, provider: d.provider, model: d.model, interest: interestLabel || null } });
          setSaved(true); toast('AI 서술형 리포트를 이 브라우저의 서재에 저장했어요.');
        } else if (ev === 'done') { setSaved(true); toast('AI 서술형 리포트를 나의 서재에 저장했어요.'); }
        if (ev === 'error') setErr(d.message);
      });
    } catch (e: any) { if (e?.name !== 'AbortError') setErr(e.message); }
    setBusy(false);
    loadStatus();
  };
  return (
    <section className="panel reading no-print" style={{ marginTop: 22 }} aria-labelledby="ai-rep-title">
      <span className="eyebrow" style={{ fontSize: '.72rem' }}>AI Narrative</span>
      <h2 id="ai-rep-title" style={{ fontSize: '1.25rem', marginTop: 6 }}>AI 서술형 리포트 <span className="badge">AI 생성</span></h2>
      {!user && !guest ? <p className="muted">로그인하면 계산된 차트 요약을 바탕으로 AI가 길게 풀어 쓴 리포트를 만들 수 있어요. <Link to="/login?next=/archive">로그인</Link></p>
        : status && !status.configured ? <p className="muted">AI 공급자가 아직 설정되지 않아 만들 수 없어요(운영자 설정 필요). 위의 기본 리포트는 그대로 이용할 수 있어요.</p>
        : (
          <>
            <p className="muted" style={{ fontSize: '.92rem' }}>이 분야의 <strong>계산된 간지·별 배치 요약</strong>{interestLabel ? `과 직접 고른 관심사 “${interestLabel}”` : ''}만 AI 공급자에게 보내요. 생년월일·출생 시각·출생지 원문은 보내지 않아요. AI는 요약에 없는 계산 결과를 지어내지 않도록 지시받지만, 생성된 글에는 오류가 있을 수 있어요.</p>
            {status && <p className="hint">사용량: {status.requireCredits ? `이용권 ${status.reportCost}회 (보유 ${status.credits}회)` : `${guest ? '체험' : '무료'} 한도 ${status.reportCost}회 차감 (오늘 남은 ${Math.max(0, status.dailyFree - status.usedToday)}회)`}</p>}
            <details><summary className="hint">보낼 내용 미리보기</summary><pre className="hint" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{summary}{interestLabel ? `\n[관심사] ${interestLabel}` : ''}</pre></details>
            <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>위 요약을 AI 공급자에게 보내는 데 동의합니다.</span></label>
            <div className="row" style={{ marginTop: 10 }}>
              {busy ? <button className="btn" onClick={() => ac.current?.abort()}>■ 중지</button> : <button className="btn primary" disabled={!consent} onClick={run}>✧ AI 서술형 리포트 만들기</button>}
              {saved && <Link className="btn small ghost" to="/library">서재에서 보기</Link>}
            </div>
          </>
        )}
      {err && <div className="notice err" style={{ marginTop: 12 }}><span className="ico">⚠</span><div>{err}</div></div>}
      {(text || busy) && <div style={{ marginTop: 16 }}>{text ? <Markdown text={text} /> : <span className="typing-dots"><span /><span /><span /></span>}</div>}
    </section>
  );
}
