import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead, Notice } from '../components/Layout';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { clearBirth, downloadJson, isBirthOnDevice, fmtDate } from '../lib/store';
import { SocialButton, useProviders, PROVIDER_META } from '../components/SocialLogin';

export default function Settings() {
  const { user, setUser, logout, loading, refresh } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const providers = useProviders();
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [cur, setCur] = useState(''); const [npw, setNpw] = useState('');
  const [delPw, setDelPw] = useState('');
  useEffect(() => {
    if (sp.get('linked')) { toast(`${PROVIDER_META[sp.get('linked') as 'kakao']?.label || ''} 계정을 연결했어요.`); refresh(); setSp({}, { replace: true }); }
    if (sp.get('error')) { toast(sp.get('error')!, true); setSp({}, { replace: true }); }
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!user) return;
    setNickname(user.nickname);
    api('/api/library/birth-profile').then((r) => setProfile(r.profile)).catch(() => {});
  }, [user]);
  if (loading) return <div className="page" />;
  if (!user) return <div className="page narrow"><Notice icon="🔒">로그인이 필요해요. <Link to="/login?next=/settings">로그인</Link></Notice></div>;

  const linked = new Set((user.providers || []).map((p) => p.provider));
  const loginMethods = (user.hasPassword ? 1 : 0) + linked.size;
  const run = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast(ok); await refresh(); } catch (e: any) { toast(e.message, true); } };
  const delAccount = async () => {
    if (!confirm('계정과 기록(서재·상담·출생 정보)이 삭제됩니다. 결제 기록은 법령상 보관을 위해 개인 식별 연결을 끊은 채 남습니다. 계속할까요?')) return;
    try { await api('/api/auth/me', { method: 'DELETE', body: user.hasPassword ? { password: delPw } : { confirm: delPw } }); clearBirth(); setUser(null); toast('계정을 삭제했어요. 그동안 고마웠어요.'); nav('/'); } catch (e: any) { toast(e.message, true); }
  };
  return (
    <div className="page narrow">
      <PageHead en="Account" title="나의 계정" desc={`${user.username} · 가입 ${fmtDate(user.createdAt)}`} />
      {user.suspendedUntil && user.suspendedUntil > Date.now() && <div style={{ marginBottom: 16 }}><Notice kind="err" icon="⛔">이용이 일시 제한된 계정입니다({fmtDate(user.suspendedUntil)}까지). 사유: {user.suspendReason}. 함께 쓰는 공간 입장과 소원 공개가 제한되며, 기록 열람·내보내기는 가능합니다.</Notice></div>}
      <div className="stack">
        <div className="panel solid stack">
          <h3>닉네임</h3>
          <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" value={nickname} maxLength={12} onChange={(e) => setNickname(e.target.value)} aria-label="닉네임" /><button className="btn small" onClick={() => run(async () => setUser((await api('/api/auth/me', { method: 'PATCH', body: { nickname } })).user), '닉네임을 바꿨어요.')}>저장</button></div>
          <p className="hint">3D 공간과 공개 소원에 표시되는 이름이에요.</p>
        </div>

        <div className="panel solid stack">
          <h3>로그인 수단</h3>
          <div className="stack" style={{ gap: 8 }}>
            {(['kakao', 'google', 'apple'] as const).map((p) => (
              <div key={p} className="row">
                <span style={{ minWidth: 70 }}>{PROVIDER_META[p].label}</span>
                {linked.has(p) ? (
                  <>
                    <span className="badge ok">연결됨{user.providers?.find((x) => x.provider === p)?.email ? ` · ${user.providers?.find((x) => x.provider === p)?.email}` : ''}</span>
                    <span className="spacer" />
                    <button className="btn small ghost" disabled={loginMethods <= 1} title={loginMethods <= 1 ? '마지막 로그인 수단은 해제할 수 없어요' : ''} onClick={() => run(() => api(`/api/auth/oauth/${p}`, { method: 'DELETE' }), '연결을 해제했어요.')}>연결 해제</button>
                  </>
                ) : providers?.[p] ? <><span className="spacer" /><div style={{ width: 230 }}><SocialButton provider={p} next="/settings" link label={`${PROVIDER_META[p].label} 계정 연결`} /></div></> : <span className="faint">운영자 설정 전</span>}
              </div>
            ))}
          </div>
          <hr className="divider" style={{ margin: '8px 0' }} />
          <strong style={{ fontSize: '.95rem' }}>{user.hasPassword ? '비밀번호 변경' : '비밀번호 추가 (아이디로도 로그인)'}</strong>
          {user.hasPassword && <input className="input" type="password" autoComplete="current-password" placeholder="현재 비밀번호" value={cur} onChange={(e) => setCur(e.target.value)} aria-label="현재 비밀번호" />}
          <input className="input" type="password" autoComplete="new-password" placeholder="새 비밀번호 (영문+숫자 8자 이상)" value={npw} onChange={(e) => setNpw(e.target.value)} aria-label="새 비밀번호" />
          <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => run(async () => { await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: cur, newPassword: npw } }); setCur(''); setNpw(''); }, user.hasPassword ? '비밀번호를 바꿨어요. 다른 기기는 다시 로그인해야 해요.' : `비밀번호를 추가했어요. 아이디 ${user.username}로도 로그인할 수 있어요.`)}>{user.hasPassword ? '변경' : '추가'}</button>
        </div>

        <div className="panel solid stack">
          <h3>이메일</h3>
          {user.email ? <p className="muted">{user.email} {user.emailVerified ? <span className="badge ok">인증됨</span> : <span className="badge warn">미인증</span>}</p> : <p className="muted">등록된 이메일이 없어요. 인증해 두면 비밀번호를 잊었을 때 재설정할 수 있어요.</p>}
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input className="input" type="email" placeholder="example@email.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="이메일" />
            <button className="btn small" disabled={!email} onClick={() => run(async () => { const r = await api('/api/auth/email', { method: 'POST', body: { email } }); setEmail(''); toast(r.message); }, '메일함에서 인증 링크를 눌러 주세요.')}>인증 메일 받기</button>
          </div>
          {providers && !providers.mail && <p className="hint">메일 발송이 아직 설정되지 않았어요(운영자 SMTP 설정 필요).</p>}
          {providers?.mail && location.hostname === 'localhost' && <p className="hint">개발 환경에서는 메일이 실제로 발송되지 않고 <Link to="/dev/mailbox">개발용 메일함</Link>에 보관돼요.</p>}
        </div>

        <div className="panel solid stack">
          <h3>출생 정보</h3>
          {profile ? <p className="muted">계정에 저장됨: {profile.date} {profile.timeUnknown ? '(시간 모름)' : profile.time}</p> : <p className="muted">계정에 저장된 출생 정보가 없어요.</p>}
          <div className="row">
            {profile && <button className="btn small danger" onClick={() => run(async () => { await api('/api/library/birth-profile', { method: 'DELETE' }); setProfile(null); }, '계정의 출생 정보를 삭제했어요.')}>계정에서 삭제</button>}
            {isBirthOnDevice() && <button className="btn small" onClick={() => { clearBirth(); toast('이 기기의 출생 정보를 지웠어요.'); }}>이 기기에서 지우기</button>}
            <Link className="btn small ghost" to="/archive">기록관으로</Link>
          </div>
        </div>

        <div className="panel solid stack">
          <h3>내 데이터</h3>
          <div className="row"><button className="btn small" onClick={async () => { try { downloadJson(`fatelia-export-${new Date().toISOString().slice(0, 10)}.json`, await api('/api/library/export')); } catch (e: any) { toast(e.message, true); } }}>전체 데이터 내보내기(JSON)</button><Link className="btn small ghost" to="/privacy">개인정보 처리 안내</Link><Link className="btn small ghost" to="/billing">이용권·결제 내역</Link>{user.isAdmin && <Link className="btn small" to="/admin">관리자</Link>}</div>
        </div>

        <div className="panel solid stack">
          <h3>로그아웃</h3>
          <p className="hint">공용 기기라면 로그아웃 후 “나의 서재 → 전체 삭제”로 이 브라우저의 로컬 기록도 지워 주세요.</p>
          <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={async () => { await logout(); toast('로그아웃했어요.'); nav('/'); }}>로그아웃</button>
        </div>

        <div className="panel solid stack" style={{ borderColor: 'rgba(255,156,180,.4)' }}>
          <h3 style={{ color: 'var(--danger)' }}>계정 삭제</h3>
          <p className="hint">서재·상담·출생 정보·연결된 소셜 계정 정보가 삭제됩니다. 결제(주문) 기록은 전자상거래 관련 법령에 따른 보관을 위해 계정과의 연결을 끊고 익명으로 남습니다.</p>
          <input className="input" type={user.hasPassword ? 'password' : 'text'} placeholder={user.hasPassword ? '비밀번호 확인' : '확인 문구 “탈퇴합니다” 입력'} value={delPw} onChange={(e) => setDelPw(e.target.value)} aria-label="계정 삭제 확인" />
          <button className="btn small danger" style={{ alignSelf: 'flex-start' }} onClick={delAccount} disabled={!delPw}>계정 삭제</button>
        </div>
      </div>
    </div>
  );
}
