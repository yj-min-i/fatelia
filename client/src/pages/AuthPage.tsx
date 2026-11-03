import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { SocialButton, useProviders } from '../components/SocialLogin';

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { setUser, refresh } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const providers = useProviders();
  const next = sp.get('next')?.startsWith('/') ? sp.get('next')! : '/';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [nickname, setNickname] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(sp.get('error'));
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(mode === 'signup');
  const signup = mode === 'signup';
  const socials = providers ? (['kakao', 'google', 'apple'] as const).filter((p) => providers[p]) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (signup && password !== password2) { setError('비밀번호 확인이 일치하지 않습니다.'); return; }
    setBusy(true);
    try {
      const r = await api(`/api/auth/${mode}`, { method: 'POST', body: signup ? { username, password, nickname: nickname || undefined, agreeTerms: agree } : { username, password } });
      setUser(r.user);
      await refresh();
      toast(signup ? `환영해요, ${r.user.nickname} 님! 페이텔리아에 오신 걸 환영합니다.` : `다시 만나서 반가워요, ${r.user.nickname} 님.`);
      nav(next, { replace: true });
    } catch (er: any) { setError(er.message); }
    setBusy(false);
  };

  return (
    <div className="page" style={{ width: 'min(480px, 100% - 40px)' }}>
      <div className="page-head"><span className="eyebrow">✧ {signup ? 'Join Fatelia' : 'Welcome Back'} ✧</span><h1>{signup ? '페이텔리아 여행자 등록' : '페이텔리아 입장'}</h1></div>
      <div className="panel solid stack">
        {error && <div className="notice err" role="alert"><span className="ico">⚠</span><div>{error}</div></div>}
        {socials.length > 0 ? (
          <div className="stack" style={{ gap: 10 }}>
            {socials.map((p) => <SocialButton key={p} provider={p} next={next} />)}
            <p className="hint" style={{ textAlign: 'center', margin: 0 }}>처음이라면 자동으로 가입돼요. 계속하면 <Link to="/terms">이용 약관(초안)</Link>과 <Link to="/privacy">개인정보 처리 안내(초안)</Link>에 동의하는 것으로 봅니다.</p>
          </div>
        ) : providers && (
          <div className="notice info"><span className="ico">ℹ</span><div>카카오·구글·애플 로그인은 운영자가 각 개발자 콘솔에서 키를 발급해 서버에 설정하면 이곳에 나타나요(README 참고). 지금은 아이디로 이용할 수 있어요.</div></div>
        )}
        {providers?.password && (
          <>
            {socials.length > 0 && (
              <div className="ornament" style={{ margin: '6px 0' }}>{showPw ? '또는 아이디로' : <button className="btn small ghost" onClick={() => setShowPw(true)}>아이디로 {signup ? '가입' : '로그인'}하기</button>}</div>
            )}
            {(showPw || socials.length === 0) && (
              <form className="stack" onSubmit={submit} noValidate>
                <div className="field"><label htmlFor="un">아이디</label><input id="un" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder="영문 소문자·숫자·밑줄 4~20자" required /></div>
                <div className="field"><label htmlFor="pw">비밀번호</label><input id="pw" className="input" type="password" autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={signup ? '영문+숫자 포함 8자 이상' : ''} required /></div>
                {signup && <>
                  <div className="field"><label htmlFor="pw2">비밀번호 확인</label><input id="pw2" className="input" type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required /></div>
                  <div className="field"><label htmlFor="nn">닉네임 (공간에서 다른 사람에게 보이는 이름)</label><input id="nn" className="input" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} placeholder="2~12자" /></div>
                  <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span><Link to="/terms" target="_blank">이용 약관(초안)</Link>과 <Link to="/privacy" target="_blank">개인정보 처리 안내(초안)</Link>를 읽고 동의합니다.</span></label>
                  <p className="hint">가입 후 설정에서 이메일을 인증해 두면 비밀번호를 잊었을 때 재설정할 수 있어요.</p>
                </>}
                <button className="btn primary" disabled={busy}>{busy ? '잠시만요…' : signup ? '가입하고 시작하기' : '로그인'}</button>
                {!signup && <p className="hint" style={{ textAlign: 'center', margin: 0 }}><Link to="/forgot-password">비밀번호를 잊으셨나요?</Link></p>}
              </form>
            )}
          </>
        )}
        <p className="hint" style={{ textAlign: 'center' }}>{signup ? <>이미 계정이 있나요? <Link to={`/login?next=${encodeURIComponent(next)}`}>로그인</Link></> : <>아이디로 새로 가입하려면 <Link to={`/signup?next=${encodeURIComponent(next)}`}>회원가입</Link></>}</p>
      </div>
    </div>
  );
}
