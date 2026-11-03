import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Notice, Modal } from '../components/Layout';
import { useAuth } from '../lib/auth';
import { api, streamSse } from '../lib/api';
import { useToast } from '../lib/toast';
import { loadBirth, addEntry } from '../lib/store';
import { useChart } from './Archive';
import { buildAllChapters } from '@shared/engine/report';
import { guestChat } from '../lib/guestChat';

interface Conv { id: string; title: string; topic: string; hasContext: boolean; messageCount: number; updatedAt: number }
interface Msg { id: string; role: 'user' | 'assistant'; content: string; status: string; createdAt: number; pending?: boolean }
interface Status { configured: boolean; provider: string; model: string | null; requireCredits: boolean; dailyFree: number; usedToday: number; credits: number; globalLeft?: number | null }

const TOPICS = [['free', '자유 주제'], ['self', '나의 성향'], ['career', '진로·직업'], ['love', '연애·관계'], ['study', '학업·성장'], ['wealth', '재물·목표'], ['health', '생활·쉼']];
const time = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

export default function Consultation() {
  const { user, loading, portfolio } = useAuth();
  const guest = portfolio && !user; // 포트폴리오 데모: 대화는 이 브라우저에만 저장
  const toast = useToast();
  const loc = useLocation() as { state?: { context?: string; topic?: string; title?: string } };
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status | null>(null);
  const [convs, setConvs] = useState<Conv[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [context, setContext] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const refreshStatus = () => (guest ? guestChat.status() : api<Status>('/api/ai/status')).then(setStatus).catch(() => {});
  const loadConvs = () => guest ? Promise.resolve(setConvs(guestChat.list())) : api<{ conversations: Conv[] }>('/api/ai/conversations').then((r) => setConvs(r.conversations)).catch((e) => toast(e.message, true));

  useEffect(() => {
    if (!user && !guest) return;
    refreshStatus(); loadConvs();
    if (loc.state?.context) setNewOpen(true);
  }, [user, guest]); // eslint-disable-line

  const open = async (id: string) => {
    setActive(id); setError(null);
    if (guest) { const r = guestChat.get(id); setMsgs(r?.messages || []); setContext(r?.context || null); return; }
    try { const r = await api(`/api/ai/conversations/${id}`); setMsgs(r.messages); setContext(r.conversation.context); }
    catch (e: any) { toast(e.message, true); }
  };
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }); }, [msgs]);

  const send = async (retry = false) => {
    if (!active || streaming) return;
    const content = input.trim();
    if (!retry && !content) return;
    setError(null);
    setStreaming(true);
    const ac = new AbortController();
    abort.current = ac;
    const tempUser: Msg | null = retry ? null : { id: 'tmp-u', role: 'user', content, status: 'done', createdAt: Date.now() };
    const tempAsst: Msg = { id: 'tmp-a', role: 'assistant', content: '', status: 'pending', createdAt: Date.now(), pending: true };
    setMsgs((m) => [...(retry ? m.filter((x) => !(x.role === 'assistant' && x.status !== 'done' && x === m[m.length - 1])) : m), ...(tempUser ? [tempUser] : []), tempAsst]);
    if (!retry) setInput('');
    try {
      const onEv = (ev: string, data: any) => {
        if (ev === 'start') setMsgs((m) => m.map((x) => (x.id === 'tmp-u' ? { ...x, id: data.userMessageId } : x.id === 'tmp-a' ? { ...x, id: data.assistantMessageId } : x)));
        if (ev === 'delta') setMsgs((m) => { const c = [...m]; const last = c[c.length - 1]; c[c.length - 1] = { ...last, content: last.content + data.text }; return c; });
        if (ev === 'done') setMsgs((m) => { const c = [...m]; c[c.length - 1] = { ...c[c.length - 1], status: 'done', pending: false }; return c; });
        if (ev === 'error') { setError(data.message); setMsgs((m) => { const c = [...m]; const last = c[c.length - 1]; if (!last.content) c.pop(); else c[c.length - 1] = { ...last, status: 'error', pending: false }; return c; }); }
      };
      if (guest) await guestChat.send(active, retry ? null : content, ac.signal, onEv);
      else await streamSse(`/api/ai/conversations/${active}/messages`, retry ? { retry: true } : { content }, ac.signal, onEv);
    } catch (e: any) {
      if (e?.name === 'AbortError') setMsgs((m) => { const c = [...m]; const last = c[c.length - 1]; if (last?.role === 'assistant') { if (!last.content) c.pop(); else c[c.length - 1] = { ...last, status: 'stopped', pending: false }; } return c; });
      else { setError(e.message); setMsgs((m) => m.filter((x) => x.id !== 'tmp-a' && !(x.pending && !x.content))); }
    }
    setStreaming(false);
    abort.current = null;
    refreshStatus(); loadConvs();
  };

  const remove = async (id: string) => {
    if (!confirm('이 상담 기록을 삭제할까요?')) return;
    try { if (guest) guestChat.remove(id); else await api(`/api/ai/conversations/${id}`, { method: 'DELETE' }); if (active === id) { setActive(null); setMsgs([]); } loadConvs(); toast('상담 기록을 삭제했어요.'); }
    catch (e: any) { toast(e.message, true); }
  };

  const saveToLibrary = async () => {
    const conv = convs.find((c) => c.id === active);
    if (!conv) return;
    const firstQ = msgs.find((m) => m.role === 'user')?.content || '';
    const lastA = [...msgs].reverse().find((m) => m.role === 'assistant')?.content || '';
    try { await addEntry(user, { kind: 'consultation', title: conv.title, body: `질문: ${firstQ}\n\n마지막 답변 요약(앞부분): ${lastA.slice(0, 400)}`, data: { conversationId: conv.id } }); toast('서재에 상담 기록을 보관했어요.'); }
    catch (e: any) { toast(e.message, true); }
  };

  if (loading) return <div className="page" />;
  if (!user && !guest) return (
    <div className="page narrow">
      <div className="page-head"><span className="eyebrow">✧ AI Consultation ✧</span><h1>운명의 대화</h1><p className="muted">상징적 해석을 출발점으로, 지금 궁금한 이야기를 함께 풀어봐요.</p></div>
      <Notice icon="🔒">AI 상담은 대화 기록을 계정별로 안전하게 보관하기 위해 로그인이 필요해요. <Link className="btn small" style={{ marginLeft: 8 }} to="/login?next=/consultation">로그인</Link></Notice>
    </div>
  );

  return (
    <div className="page" style={{ paddingBottom: 30 }}>
      <div className="consult">
        <aside className="panel conv-list" aria-label="상담 목록">
          <button className="btn primary" style={{ width: '100%' }} onClick={() => setNewOpen(true)}>＋ 새 상담</button>
          {status && (
            <div className="hint" style={{ margin: '12px 4px' }}>
              {status.configured ? <><span className="badge ok">AI 연결됨</span> {status.requireCredits ? `이용권 ${status.credits}회` : `오늘 ${guest ? '체험' : '무료'} ${Math.max(0, status.dailyFree - status.usedToday)}/${status.dailyFree}회`}</> : <span className="badge off">AI 설정 필요</span>}
            </div>
          )}
          {guest && <p className="hint" style={{ margin: '0 4px 10px' }}>회원가입 없는 체험판이에요. 대화 기록은 <strong>이 브라우저에만</strong> 저장되고, 질문할 때 최근 대화가 AI 공급자에게 전송돼요. 서버에는 남기지 않아요.</p>}
          {convs.map((c) => (
            <div key={c.id} className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
              <button className={`conv-item ${active === c.id ? 'active' : ''}`} onClick={() => open(c.id)}>
                <div style={{ fontWeight: 500, fontSize: '.92rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</div>
                <div className="faint" style={{ fontSize: '.74rem' }}>{TOPICS.find((t) => t[0] === c.topic)?.[1] || c.topic} · {c.messageCount}개 · {new Date(c.updatedAt).toLocaleDateString('ko-KR')}{c.hasContext ? ' · 리포트 공유' : ''}</div>
              </button>
              <button className="btn small icon ghost" onClick={() => remove(c.id)} aria-label={`${c.title} 삭제`}>✕</button>
            </div>
          ))}
          {!convs.length && <p className="hint" style={{ marginTop: 10 }}>아직 상담이 없어요.</p>}
        </aside>

        <section className="panel chat-main" aria-label="대화">
          {status && !status.configured && (
            <div style={{ padding: 18 }}>
              <Notice kind="warn" icon="⚙">
                <strong>실제 AI 공급자가 아직 연결되지 않았어요.</strong> 서버의 <code>.env</code>에 <code>AI_PROVIDER</code>, <code>AI_API_KEY</code>, <code>AI_MODEL</code>(OpenAI 호환 API라면 <code>AI_BASE_URL</code>도)을 설정하고 서버를 다시 시작하면 실제 모델이 답변해요. 가짜 답변이나 미리 준비한 문장은 보여드리지 않습니다. 코디세이 등 교육용 키는 해당 서비스의 API 주소·인증 방식이 OpenAI 호환인지 먼저 확인해야 해요. 자세한 방법은 README를 참고하세요.
              </Notice>
            </div>
          )}
          {!active ? (
            <div style={{ padding: 40, textAlign: 'center', margin: 'auto' }}>
              <span className="eyebrow">✧ AI Consultation ✧</span>
              <h1 style={{ marginTop: 10 }}>운명의 대화</h1>
              <p className="muted" style={{ maxWidth: 520, margin: '0 auto 18px' }}>상징적 해석을 출발점으로, 지금 궁금한 이야기를 함께 풀어봐요. 원하면 내 리포트 요약을 대화의 실마리로 공유할 수 있어요.</p>
              <button className="btn primary" onClick={() => setNewOpen(true)}>새 상담 시작하기</button>
              <p className="hint" style={{ marginTop: 18 }}>AI는 점술가·성직자·상담 전문가가 아니에요. 의료·법률·금융·심리 위기 등 중요한 문제는 반드시 전문가와 상의하세요. 힘든 마음이 크다면 자살예방상담전화 109(24시간)에 연락할 수 있어요.</p>
            </div>
          ) : (
            <>
              <div className="row" style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.08)' }}>
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{convs.find((c) => c.id === active)?.title}</strong>
                {context && <details style={{ fontSize: '.8rem' }}><summary className="badge suggest">공유한 리포트 요약</summary><pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', maxWidth: 520 }} className="hint">{context}</pre></details>}
                <span className="spacer" />
                <button className="btn small ghost" onClick={saveToLibrary}>서재에 보관</button>
              </div>
              <div ref={scroller} className="chat-scroll" aria-live="polite">
                {!msgs.length && <p className="muted" style={{ textAlign: 'center', marginTop: 40 }}>무엇이든 편하게 물어보세요. 예: “요즘 진로 선택이 막막해요. 제 리포트에서 어떤 점을 참고하면 좋을까요?”</p>}
                {msgs.map((m) => (
                  <div key={m.id} className={`msg ${m.role}`}>
                    {m.content || (m.pending && <span className="typing-dots" aria-label="답변 생성 중"><span /><span /><span /></span>)}
                    <div className="meta">{m.role === 'assistant' ? '별빛 안내자(AI)' : '나'} · {time(m.createdAt)}{m.status === 'stopped' && ' · 중지됨'}{m.status === 'error' && ' · 오류로 중단'}</div>
                  </div>
                ))}
                {error && (
                  <div className="notice err"><span className="ico">⚠</span><div>{error} <button className="btn small" style={{ marginLeft: 8 }} onClick={() => send(true)} disabled={streaming}>다시 시도</button></div></div>
                )}
              </div>
              <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <textarea className="input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder="고민이나 궁금한 점을 적어 주세요 (Shift+Enter 줄바꿈)" aria-label="질문 입력"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} disabled={!status?.configured} />
                {streaming ? <button type="button" className="btn" onClick={() => abort.current?.abort()}>■ 중지</button> : <button className="btn primary" disabled={!input.trim() || !status?.configured}>보내기</button>}
              </form>
            </>
          )}
        </section>
      </div>
      {newOpen && <NewConversation guest={guest} prefill={loc.state} onClose={() => { setNewOpen(false); navigate('.', { replace: true, state: null }); }} onCreated={(c) => { setNewOpen(false); navigate('.', { replace: true, state: null }); loadConvs(); open(c.id); }} />}
    </div>
  );
}

function NewConversation({ guest, prefill, onClose, onCreated }: { guest: boolean; prefill?: { context?: string; topic?: string; title?: string }; onClose: () => void; onCreated: (c: Conv) => void }) {
  const toast = useToast();
  const [topic, setTopic] = useState(prefill?.topic || 'free');
  const [birth] = useState(() => loadBirth());
  const chart = useChart(birth);
  const chapters = useMemo(() => (chart ? buildAllChapters(chart) : []), [chart]);
  const [picked, setPicked] = useState<string[]>(prefill?.topic && prefill.context ? [prefill.topic] : []);
  const [usePrefill, setUsePrefill] = useState(!!prefill?.context);
  const context = usePrefill && prefill?.context ? prefill.context : chapters.filter((c) => picked.includes(c.id)).map((c) => c.summary).join('\n\n');
  const create = async () => {
    try {
      if (guest) return onCreated(guestChat.create({ topic, title: prefill?.title || '새 상담', context: context || undefined }));
      const r = await api<{ conversation: Conv }>('/api/ai/conversations', { method: 'POST', body: { topic, title: prefill?.title || '새 상담', context: context || undefined } });
      onCreated(r.conversation);
    } catch (e: any) { toast(e.message, true); }
  };
  return (
    <Modal title="새 상담 시작" onClose={onClose}>
      <div className="stack">
        <div>
          <span className="label">주제</span>
          <div className="radio-group" style={{ marginTop: 6 }}>{TOPICS.map(([v, l]) => <label key={v} className="radio-chip"><input type="radio" checked={topic === v} onChange={() => setTopic(v)} /><span>{l}</span></label>)}</div>
        </div>
        <div>
          <span className="label">리포트 요약 공유 (선택)</span>
          {prefill?.context ? (
            <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={usePrefill} onChange={(e) => setUsePrefill(e.target.checked)} /><span>방금 본 리포트 요약을 대화 실마리로 공유</span></label>
          ) : chapters.length ? (
            <div className="radio-group" style={{ marginTop: 6 }}>
              {chapters.map((c) => <label key={c.id} className="radio-chip"><input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id))} /><span>{c.title}</span></label>)}
            </div>
          ) : <p className="hint">운명의 기록관에서 차트를 만들면 리포트 요약을 공유할 수 있어요.</p>}
          <p className="hint" style={{ marginTop: 6 }}>공유하는 것은 계산된 간지·별 배치와 해석 키워드 요약뿐이며, <strong>생년월일·출생 시각·출생지 원문은 보내지 않아요.</strong> 공유한 요약은 이 상담과 함께 서버에 저장되고, 답변 생성을 위해 설정된 AI 공급자에게 전송됩니다.</p>
          {context && <details><summary className="hint">전송될 내용 미리보기</summary><pre className="hint" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{context}</pre></details>}
        </div>
        <button className="btn primary" onClick={create}>상담 시작</button>
      </div>
    </Modal>
  );
}
