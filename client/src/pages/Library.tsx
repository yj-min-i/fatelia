import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHead, Notice, Modal } from '../components/Layout';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { api } from '../lib/api';
import { addEntry, deleteEntry, downloadJson, Entry, EntryKind, fmtDate, guestEntries, clearGuestEntries, listEntries, updateEntry } from '../lib/store';
import { ambient } from '../lib/sound';
import { Markdown } from '../lib/markdown';

const MOODS = [{ m: '편안해요', i: '☾' }, { m: '설레요', i: '✧' }, { m: '복잡해요', i: '≈' }, { m: '쉬고 싶어요', i: '❀' }];
const KIND_LABEL: Record<EntryKind | 'all', string> = { all: '전체', journal: '마음 일기', wish: '소원', prayer: '기도·감사', talisman: '부적', report: '리포트', consultation: '상담 기록' };
const ROOM_LABEL: Record<string, string> = { garden: '소원의 정원', temple: '고요한 산사', church: '빛의 예배당', cathedral: '별빛 성당' };

export default function Library() {
  const { user, loading, portfolio } = useAuth();
  const toast = useToast();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [filter, setFilter] = useState<EntryKind | 'all'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [mood, setMood] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Entry | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [guestCount, setGuestCount] = useState(0);
  const [importConsent, setImportConsent] = useState(false);

  const load = useCallback(async () => {
    try { setEntries(await listEntries(user, sort)); } catch (e: any) { toast(e.message, true); }
    setGuestCount(guestEntries().length);
  }, [user, sort, toast]);
  useEffect(() => { if (!loading) load(); }, [load, loading]);
  useEffect(() => { ambient.start('home'); }, []);

  const write = async () => {
    if (!text.trim() && !mood) return;
    setBusy(true);
    try { await addEntry(user, { kind: 'journal', title: mood ? `오늘의 마음: ${mood}` : '마음 일기', body: text.trim(), mood }); setText(''); setMood(null); await load(); toast('마음을 기록했어요.'); }
    catch (e: any) { toast(e.message, true); }
    setBusy(false);
  };

  const remove = async (e: Entry) => {
    if (!confirm('이 기록을 삭제할까요? 되돌릴 수 없어요.')) return;
    try { await deleteEntry(user, e.id); setOpen(null); await load(); toast('삭제했어요.'); } catch (er: any) { toast(er.message, true); }
  };
  const toggleVis = async (e: Entry) => {
    try { await updateEntry(user, e.id, { visibility: e.visibility === 'public' ? 'private' : 'public' }); await load(); setOpen(null); } catch (er: any) { toast(er.message, true); }
  };
  const exportAll = async () => {
    if (user) {
      try { downloadJson(`fatelia-export-${new Date().toISOString().slice(0, 10)}.json`, await api('/api/library/export')); } catch (e: any) { toast(e.message, true); }
    } else downloadJson(`fatelia-local-${new Date().toISOString().slice(0, 10)}.json`, { exportedAt: new Date().toISOString(), entries: guestEntries() });
  };
  const deleteAll = async () => {
    try {
      if (user) await api('/api/library/entries', { method: 'DELETE', body: { confirm: confirmText } });
      else { if (confirmText !== '모두 삭제') throw new Error('확인 문구 “모두 삭제”를 입력해 주세요.'); clearGuestEntries(); }
      setConfirmAll(false); setConfirmText(''); await load(); toast('모든 기록을 삭제했어요.');
    } catch (e: any) { toast(e.message, true); }
  };
  const importLocal = async () => {
    try {
      const r = await api<{ imported: number; skipped: number }>('/api/library/import', { method: 'POST', body: { consent: true, entries: guestEntries() } });
      toast(`${r.imported}개를 계정으로 가져왔어요${r.skipped ? ` (중복 등 ${r.skipped}개 제외)` : ''}.`);
      if (confirm('가져오기가 끝났어요. 이 브라우저에 남아 있는 기록을 지울까요? (공용 기기라면 지우는 것을 권장해요)')) clearGuestEntries();
      await load();
    } catch (e: any) { toast(e.message, true); }
  };

  const shown = entries.filter((e) => filter === 'all' || e.kind === filter);
  return (
    <div className="page">
      <PageHead en="My Little Universe" title="나의 작은 서재" desc="지나간 마음과 다짐을 다시 꺼내 보는 곳." />
      {!user && (
        <div style={{ marginBottom: 20 }}>
          <Notice kind="warn" icon="🔒">로그인하지 않은 상태라 기록이 <strong>이 브라우저(localStorage)</strong>에만 저장돼요. 공용 기기에서는 다른 사람이 볼 수 있으니 사용 후 “전체 삭제”를 눌러 주세요.{portfolio ? ' 이 체험판은 회원가입이 없어 서버에 기록을 보관하지 않아요. 필요하면 “전체 내보내기(JSON)”로 파일로 받아 두세요.' : <> <Link to="/login?next=/library">로그인</Link>하면 계정에 안전하게 보관할 수 있어요.</>}</Notice>
        </div>
      )}
      {user && guestCount > 0 && (
        <div className="panel solid" style={{ marginBottom: 20 }}>
          <h3>이 브라우저에 저장된 기록 {guestCount}개가 있어요</h3>
          <p className="muted">계정으로 가져오면 다른 기기에서도 볼 수 있어요. 가져온 기록은 모두 비공개로 저장되며, 이미 가져온 기록은 중복 저장되지 않아요.</p>
          <label className="check"><input type="checkbox" checked={importConsent} onChange={(e) => setImportConsent(e.target.checked)} /><span>이 브라우저의 기록을 내 계정(서버)으로 옮기는 데 동의합니다.</span></label>
          <button className="btn small primary" style={{ marginTop: 10 }} disabled={!importConsent} onClick={importLocal}>계정으로 가져오기</button>
        </div>
      )}
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="panel">
          <h2 style={{ fontSize: '1.25rem' }}>오늘의 마음</h2>
          <div className="mood-chips" role="radiogroup" aria-label="오늘의 마음 선택">
            {MOODS.map((m) => <label key={m.m} className="radio-chip"><input type="radio" name="mood" checked={mood === m.m} onChange={() => setMood(m.m)} /><span>{m.i} {m.m}</span></label>)}
          </div>
          <textarea className="input" style={{ marginTop: 12 }} maxLength={4000} placeholder="지금 떠오르는 생각, 고마운 일, 내일의 다짐을 적어 보세요." value={text} onChange={(e) => setText(e.target.value)} aria-label="마음 일기" />
          <div className="row" style={{ marginTop: 10 }}>
            <span className="hint">{user ? '계정에 비공개로 저장돼요.' : '이 브라우저에 저장돼요.'}</span>
            <span className="spacer" />
            <button className="btn primary small" onClick={write} disabled={busy || (!text.trim() && !mood)}>기록하기</button>
          </div>
        </div>
        <div className="panel solid">
          <h2 style={{ fontSize: '1.25rem' }}>보관함 관리</h2>
          <p className="muted" style={{ fontSize: '.92rem' }}>소원·부적·리포트·상담 기록이 한곳에 모여요. 소원은 기본 비공개이며 공개한 소원만 해당 공간에 보여요.</p>
          <div className="row">
            <button className="btn small" onClick={exportAll}>전체 내보내기(JSON)</button>
            <button className="btn small danger" onClick={() => setConfirmAll(true)}>전체 삭제</button>
            {user && <Link className="btn small ghost" to="/consultation">상담 기록 보기</Link>}
          </div>
        </div>
      </div>

      <div className="row" style={{ margin: '30px 0 14px' }}>
        <div className="tabs" role="tablist" style={{ margin: 0 }}>
          {(Object.keys(KIND_LABEL) as (EntryKind | 'all')[]).map((k) => <button key={k} className="tab" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{KIND_LABEL[k]}</button>)}
        </div>
        <span className="spacer" />
        <select className="input" style={{ width: 'auto', minHeight: 40 }} value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="정렬">
          <option value="newest">최신순</option><option value="oldest">오래된순</option>
        </select>
      </div>
      {!shown.length ? <p className="muted" style={{ textAlign: 'center', padding: 40 }}>아직 기록이 없어요. 오늘의 마음을 남기거나 <Link to="/daily">오늘의 별빛</Link>에서 부적을 보관해 보세요.</p> : (
        <div className="grid grid-3">
          {shown.map((e) => (
            <button key={e.id} className="entry" style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--text)' }} onClick={() => setOpen(e)}>
              <div className="row" style={{ gap: 6 }}>
                <span className="badge">{KIND_LABEL[e.kind]}</span>
                {e.room && <span className="badge">{ROOM_LABEL[e.room]}</span>}
                {e.visibility === 'public' && <span className="badge ok">공개</span>}
                {e.mood && <span className="badge reading">{e.mood}</span>}
                {e.data?.ai && <span className="badge">AI</span>}
              </div>
              <strong style={{ display: 'block', marginTop: 8 }}>{e.title || KIND_LABEL[e.kind]}</strong>
              <p className="muted" style={{ fontSize: '.9rem', margin: '4px 0', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{e.body}</p>
              <span className="when">{fmtDate(e.createdAt)}</span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <Modal title={open.title || KIND_LABEL[open.kind]} onClose={() => setOpen(null)}>
          <p className="hint">{KIND_LABEL[open.kind]} · {fmtDate(open.createdAt)}{open.room ? ` · ${ROOM_LABEL[open.room]}` : ''}</p>
          {open.data?.ai ? <><span className="badge">AI 생성 · {open.data.model}</span><Markdown text={open.body} /></> : <div style={{ whiteSpace: 'pre-wrap' }}>{open.body}</div>}
          {open.kind === 'report' && open.data?.chapter && <p style={{ marginTop: 12 }}><Link className="btn small" to={`/archive/report/${open.data.chapter}`}>현재 출생 정보로 리포트 다시 보기</Link></p>}
          {open.kind === 'talisman' && open.data?.message && <p className="muted" style={{ marginTop: 12 }}>그날의 메시지: {open.data.message}</p>}
          <div className="row" style={{ marginTop: 18 }}>
            {user && (open.kind === 'wish' || open.kind === 'prayer') && open.room && <button className="btn small" onClick={() => toggleVis(open)}>{open.visibility === 'public' ? '비공개로 바꾸기' : '공간에 공개하기'}</button>}
            <span className="spacer" />
            <button className="btn small danger" onClick={() => remove(open)}>삭제</button>
          </div>
        </Modal>
      )}
      {confirmAll && (
        <Modal title="모든 기록 삭제" onClose={() => setConfirmAll(false)}>
          <p className="muted">{user ? '계정에 저장된 일기·소원·부적·리포트 기록을 모두 삭제합니다(AI 상담 기록은 상담 화면에서 따로 삭제). ' : '이 브라우저에 저장된 기록을 모두 삭제합니다. '}되돌릴 수 없어요. 계속하려면 “모두 삭제”를 입력하세요.</p>
          <input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="모두 삭제" aria-label="확인 문구" />
          <div className="row" style={{ marginTop: 14 }}><span className="spacer" /><button className="btn small" onClick={() => setConfirmAll(false)}>취소</button><button className="btn small danger" onClick={deleteAll}>삭제</button></div>
        </Modal>
      )}
    </div>
  );
}
