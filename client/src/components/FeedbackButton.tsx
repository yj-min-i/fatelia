// 모든 화면 오른쪽 아래의 "의견 보내기" 버튼과 작은 입력 창
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../lib/api';

export function FeedbackButton({ immersive }: { immersive: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'idea' | 'bug' | 'other'>('idea');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  const loc = useLocation();
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5) { setErr('내용을 5자 이상 적어 주세요.'); return; }
    setState('sending'); setErr('');
    try {
      await api('/api/feedback', { method: 'POST', body: { kind, message, contact, page: loc.pathname, website: '' } });
      setState('done'); setMessage(''); setContact('');
    } catch (e: any) {
      setState('error'); setErr(e?.message || '보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  };

  return (
    <>
      <button type="button" className={`feedback-fab${immersive ? ' immersive' : ''}`} onClick={() => { setOpen((v) => !v); setState('idle'); }}
        aria-expanded={open} aria-controls="feedback-panel" title="의견·건의 보내기">
        <span aria-hidden="true">✉</span><span className="feedback-fab-label">의견 보내기</span>
      </button>
      {open && (
        <div id="feedback-panel" className={`feedback-panel panel solid${immersive ? ' immersive' : ''}`} role="dialog" aria-label="의견 보내기">
          <div className="row" style={{ alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>의견 보내기</h3><span className="spacer" />
            <button type="button" className="btn small icon" onClick={() => setOpen(false)} aria-label="닫기">✕</button>
          </div>
          {state === 'done' ? (
            <div className="stack" style={{ marginTop: 12 }}>
              <p>소중한 의견 고마워요! 페이텔리아를 다듬는 데 꼭 참고할게요. ✦</p>
              <button type="button" className="btn small" onClick={() => setState('idle')}>하나 더 보내기</button>
            </div>
          ) : (
            <form className="stack" style={{ marginTop: 12, gap: 10 }} onSubmit={send}>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="종류">
                {([['idea', '💡 개선 아이디어'], ['bug', '🐞 오류 신고'], ['other', '💬 기타']] as const).map(([k, l]) => (
                  <button key={k} type="button" className={`btn small${kind === k ? ' primary' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
                ))}
              </div>
              <textarea ref={box} className="input" maxLength={1000} placeholder="불편했던 점, 있었으면 하는 기능, 오류가 난 상황 등을 자유롭게 적어 주세요." value={message} onChange={(e) => setMessage(e.target.value)} aria-label="의견 내용" />
              <input className="input" maxLength={100} placeholder="답장받을 연락처(선택 — 이메일·인스타 등)" value={contact} onChange={(e) => setContact(e.target.value)} aria-label="연락처(선택)" />
              {/* 사람에게는 안 보이는 스팸 방지 칸 */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="feedback-hp" aria-hidden="true" />
              <p className="hint" style={{ margin: 0 }}>보낸 내용은 운영자에게만 전달돼요. 연락처를 적지 않으면 답장할 수 없어요. 주민번호·비밀번호 같은 민감한 정보는 적지 마세요.</p>
              {err && <p className="hint" role="alert" style={{ color: '#ffb3c1', margin: 0 }}>{err}</p>}
              <button className="btn primary" disabled={state === 'sending'}>{state === 'sending' ? '보내는 중…' : '보내기'}</button>
            </form>
          )}
        </div>
      )}
    </>
  );
}