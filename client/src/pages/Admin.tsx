import { useEffect, useState } from 'react';
import { PageHead, Notice } from '../components/Layout';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { fmtDate } from '../lib/store';

type Tab = 'reports' | 'users' | 'orders';
const ST: Record<string, string> = { open: '처리 대기', resolved: '조치 완료', dismissed: '기각' };

export default function Admin() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('reports');
  const [status, setStatus] = useState('open');
  const [reports, setReports] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const load = async () => {
    try {
      if (tab === 'reports') setReports((await api(`/api/admin/reports?status=${status}`)).reports);
      if (tab === 'users') setUsers((await api(`/api/admin/users?q=${encodeURIComponent(q)}`)).users);
      if (tab === 'orders') setOrders((await api('/api/billing/admin/orders')).orders);
    } catch (e: any) { toast(e.message, true); }
  };
  useEffect(() => { if (user?.isAdmin) load(); }, [user, tab, status]); // eslint-disable-line
  if (!user?.isAdmin) return <div className="page narrow"><Notice kind="err" icon="⛔">관리자만 볼 수 있어요. 서버 .env의 ADMIN_USERNAMES에 아이디를 등록해야 합니다.</Notice></div>;

  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast(ok); load(); } catch (e: any) { toast(e.message, true); } };
  const suspend = (id: string, nick: string) => {
    const days = prompt(`${nick} 님의 이용을 며칠 제한할까요? (1~3650)`, '3');
    if (!days) return;
    const reason = prompt('제한 사유(본인에게 표시됩니다)', '운영 정책 위반') || '운영 정책 위반';
    act(() => api(`/api/admin/users/${id}/suspend`, { method: 'POST', body: { days: Number(days), reason } }), '이용을 제한했어요. 접속 중이었다면 즉시 퇴장됩니다.');
  };
  return (
    <div className="page">
      <PageHead en="Admin" title="운영 관리" desc="신고 처리, 이용 제한, 거래 조회" />
      <div className="tabs" role="tablist">
        {([['reports', '신고'], ['users', '사용자'], ['orders', '거래']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'reports' && (
        <div className="panel solid" style={{ overflowX: 'auto' }}>
          <div className="row" style={{ marginBottom: 10 }}>
            {['open', 'resolved', 'dismissed', 'all'].map((s) => <button key={s} className={`btn small ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>{ST[s] || '전체'}</button>)}
          </div>
          {!reports.length ? <p className="muted">해당하는 신고가 없어요.</p> : (
            <table className="status-table">
              <thead><tr><th>일시</th><th>대상(누적 신고)</th><th>신고자</th><th>사유·발췌</th><th>상태</th><th>조치</th></tr></thead>
              <tbody>{reports.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.createdAt)}<div className="hint">{r.room}</div></td>
                  <td>{r.target.nickname}<div className="hint">{r.target.username} · {r.target.reportCount}건{r.target.suspendedUntil && r.target.suspendedUntil > Date.now() ? ' · 제한 중' : ''}</div></td>
                  <td>{r.reporter.nickname}</td>
                  <td>{r.reason}{r.excerpt && <div className="hint">“{r.excerpt}”</div>}{r.note && <div className="hint">메모: {r.note}</div>}</td>
                  <td>{ST[r.status]}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      {r.status === 'open' ? <>
                        <button className="btn small danger" onClick={() => suspend(r.target.id, r.target.nickname)}>이용 제한</button>
                        <button className="btn small" onClick={() => act(() => api(`/api/admin/reports/${r.id}`, { method: 'POST', body: { action: 'resolve', note: prompt('처리 메모(선택)') || '' } }), '조치 완료로 표시했어요.')}>조치 완료</button>
                        <button className="btn small ghost" onClick={() => act(() => api(`/api/admin/reports/${r.id}`, { method: 'POST', body: { action: 'dismiss' } }), '기각했어요.')}>기각</button>
                      </> : <button className="btn small ghost" onClick={() => act(() => api(`/api/admin/reports/${r.id}`, { method: 'POST', body: { action: 'reopen' } }), '다시 열었어요.')}>다시 열기</button>}
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
      {tab === 'users' && (
        <div className="panel solid" style={{ overflowX: 'auto' }}>
          <form className="row" style={{ marginBottom: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); load(); }}>
            <input className="input" placeholder="아이디·닉네임·이메일 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="사용자 검색" />
            <button className="btn small">검색</button>
          </form>
          <table className="status-table">
            <thead><tr><th>닉네임</th><th>아이디</th><th>이메일</th><th>신고</th><th>상태</th><th /></tr></thead>
            <tbody>{users.map((u) => {
              const susp = u.suspendedUntil && u.suspendedUntil > Date.now();
              return (
                <tr key={u.id}>
                  <td>{u.nickname}</td><td>{u.username}</td><td>{u.email || '-'}</td><td>{u.reportCount}</td>
                  <td>{susp ? <span className="badge off">{fmtDate(u.suspendedUntil)}까지 제한</span> : <span className="badge ok">정상</span>}{susp && <div className="hint">{u.suspendReason}</div>}</td>
                  <td>{susp ? <button className="btn small" onClick={() => act(() => api(`/api/admin/users/${u.id}/unsuspend`, { method: 'POST' }), '제한을 해제했어요.')}>해제</button> : u.id !== user.id && <button className="btn small danger" onClick={() => suspend(u.id, u.nickname)}>이용 제한</button>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {tab === 'orders' && (
        <div className="panel solid" style={{ overflowX: 'auto' }}>
          <table className="status-table">
            <thead><tr><th>일시</th><th>아이디</th><th>상품</th><th>금액</th><th>상태</th><th>방식</th><th /></tr></thead>
            <tbody>{orders.map((o) => <tr key={o.id}><td>{fmtDate(o.createdAt)}</td><td>{o.username}</td><td>{o.orderName}</td><td>{o.amount.toLocaleString()}원</td><td>{o.status}</td><td>{o.mode}</td><td>{o.status === 'paid' && <button className="btn small danger" onClick={() => { const reason = prompt('환불 사유를 입력하세요'); if (reason) act(() => api(`/api/billing/admin/orders/${o.id}/refund`, { method: 'POST', body: { reason } }), '환불 처리했어요.'); }}>환불</button>}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
