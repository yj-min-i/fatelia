// 계정 보조 화면: 소셜 가입 환영 / 비밀번호 찾기 / 재설정 / 이메일 인증 / 개발용 메일함
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { Notice, PageHead } from '../components/Layout';
import { PROVIDER_META } from '../components/SocialLogin';

type Kind = 'welcome' | 'forgot' | 'reset' | 'verify' | 'mailbox';

export default function AccountFlows({ kind }: { kind: Kind }) {
  if (kind === 'welcome') return <Welcome />;
  if (kind === 'forgot') return <Forgot />;
  if (kind === 'reset') return <Reset />;
  if (kind === 'verify') return <Verify />;
  return <Mailbox />;
}

function Welcome() {
  const { user, setUser, refresh } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [nick, setNick] = useState('');
  useEffect(() => { refresh(); }, []); // eslint-disable-line
  useEffect(() => { if (user) setNick(user.nickname); }, [user]);
  const next = sp.get('next')?.startsWith('/') ? sp.get('next')! : '/';
  const via = sp.get('via') as keyof typeof PROVIDER_META | null;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try { const r = await api('/api/auth/me', { method: 'PATCH', body: { nickname: nick } }); setUser(r.user); toast('닉네임을 정했어요.'); nav(next, { replace: true }); }
    catch (er: any) { toast(er.message, true); }
  };
  if (!user) return <div className="page narrow"><Notice icon="☾">로그인 정보를 확인하는 중이에요… 계속 이 화면이라면 <Link to="/login">다시 로그인</Link>해 주세요.</Notice></div>;
  return (
    <div className="page narrow">
      <PageHead en="Welcome, Traveler" title="페이텔리아에 오신 걸 환영해요" desc={`${via && PROVIDER_META[via] ? PROVIDER_META[via].label : '소셜'} 계정으로 여행자 등록을 마쳤어요. 공간에서 다른 사람에게 보일 닉네임을 정해 주세요.`} />
      <form className="panel solid stack" onSubmit={save}>
        <div className="field"><label htmlFor="wn">닉네임 (2~12자)</label><input id="wn" className="input" value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} /></div>
        <p className="hint">계정 아이디 <strong>{user.username}</strong>는 자동으로 만들어졌어요. 다른 사람에게는 닉네임만 보입니다. 나중에 설정에서 다른 소셜 계정을 연결하거나 비밀번호를 추가할 수 있어요.</p>
        <button className="btn primary">시작하기</button>
      </form>
    </div>
  );
}

function Forgot() {
  const [id, setId] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    try { setMsg((await api('/api/auth/password/forgot', { method: 'POST', body: { identifier: id } })).message); } catch (er: any) { setErr(er.message); }
  };
  return (
    <div className="page" style={{ width: 'min(480px, 100% - 40px)' }}>
      <PageHead en="Forgot Password" title="비밀번호 찾기" desc="아이디 또는 인증한 이메일을 입력하면 재설정 링크를 보내 드려요." />
      <form className="panel solid stack" onSubmit={submit}>
        <div className="field"><label htmlFor="fi">아이디 또는 이메일</label><input id="fi" className="input" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" /></div>
        {msg && <Notice icon="✉">{msg}</Notice>}
        {err && <Notice kind="err" icon="⚠">{err}</Notice>}
        <button className="btn primary" disabled={!id.trim()}>재설정 링크 받기</button>
        <p className="hint">이메일을 인증하지 않은 계정은 메일로 재설정할 수 없어요. 카카오·구글·애플로 가입했다면 해당 버튼으로 로그인하세요.</p>
      </form>
    </div>
  );
}

function Reset() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    if (pw !== pw2) return setErr('비밀번호 확인이 일치하지 않습니다.');
    try { const r = await api('/api/auth/password/reset', { method: 'POST', body: { token: sp.get('token'), newPassword: pw } }); toast(`비밀번호를 바꿨어요. ${r.username}(으)로 로그인해 주세요.`); nav('/login', { replace: true }); }
    catch (er: any) { setErr(er.message); }
  };
  return (
    <div className="page" style={{ width: 'min(480px, 100% - 40px)' }}>
      <PageHead en="Reset Password" title="새 비밀번호 설정" />
      <form className="panel solid stack" onSubmit={submit}>
        <input className="input" type="password" autoComplete="new-password" placeholder="새 비밀번호 (영문+숫자 8자 이상)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="새 비밀번호" />
        <input className="input" type="password" autoComplete="new-password" placeholder="새 비밀번호 확인" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-label="새 비밀번호 확인" />
        {err && <Notice kind="err" icon="⚠">{err}</Notice>}
        <button className="btn primary">비밀번호 바꾸기</button>
        <p className="hint">바꾸면 다른 기기의 로그인은 모두 해제돼요.</p>
      </form>
    </div>
  );
}

function Verify() {
  const [sp] = useSearchParams();
  const { refresh } = useAuth();
  const [state, setState] = useState<{ ok: boolean; msg: string } | null>(null);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    api('/api/auth/email/verify', { method: 'POST', body: { token: sp.get('token') } })
      .then((r) => { setState({ ok: true, msg: `${r.email} 인증이 완료되었어요.` }); refresh(); })
      .catch((e) => setState({ ok: false, msg: e.message }));
  }, []); // eslint-disable-line
  return (
    <div className="page narrow" style={{ textAlign: 'center' }}>
      <h1>이메일 인증</h1>
      {!state ? <p><span className="spin" /> 확인 중…</p> : <Notice kind={state.ok ? 'info' : 'err'} icon={state.ok ? '✧' : '⚠'}>{state.msg}</Notice>}
      <p style={{ marginTop: 18 }}><Link className="btn" to="/settings">계정 설정으로</Link></p>
    </div>
  );
}

function Mailbox() {
  const [mails, setMails] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/api/dev/mailbox').then((r) => setMails(r.mails)).catch(() => setErr('개발용 메일함은 개발 모드에서, 이 컴퓨터(localhost)에서 접속할 때만 열 수 있어요.'));
  useEffect(() => { load(); }, []);
  return (
    <div className="page narrow">
      <PageHead en="Dev Mailbox" title="개발용 메일함" desc="SMTP가 설정되지 않은 개발 환경에서는 메일을 실제로 보내지 않고 여기에 보관해요. 운영 모드에서는 열리지 않아요." />
      {err && <Notice kind="warn" icon="⚠">{err}</Notice>}
      <div className="row" style={{ marginBottom: 12 }}><button className="btn small" onClick={load}>새로고침</button></div>
      <div className="stack">
        {mails?.map((m) => (
          <div key={m.id} className="panel solid">
            <div className="hint">{new Date(m.createdAt).toLocaleString('ko-KR')} · 받는 사람 {m.to}</div>
            <strong>{m.subject}</strong>
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', marginTop: 8 }}>{m.body.split(/(https?:\/\/\S+)/).map((part: string, i: number) => /^https?:\/\//.test(part) ? <a key={i} href={part.replace(/^https?:\/\/[^/]+/, '')}>{part}</a> : part)}</pre>
          </div>
        ))}
        {mails && !mails.length && <p className="muted">아직 보관된 메일이 없어요.</p>}
      </div>
    </div>
  );
}
