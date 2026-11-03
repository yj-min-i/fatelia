import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHead, Notice, Modal } from '../components/Layout';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { fmtDate } from '../lib/store';

interface Product { id: string; name: string; description: string; amount: number; credits: number; priceIsPlaceholder: boolean }
interface Order { id: string; orderName: string; amount: number; credits: number; status: string; mode: string; createdAt: number; failureReason?: string }
const STATUS_KO: Record<string, string> = { pending: '결제 대기', paid: '결제 완료', failed: '실패·취소', canceled: '취소', refunded: '환불됨' };
const MODE_KO: Record<string, string> = { mock: '모의 결제', toss_test: '토스 테스트', toss_live: '토스 실결제' };

function loadTossScript(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).TossPayments) return resolve((window as any).TossPayments);
    const s = document.createElement('script');
    s.src = 'https://js.tosspayments.com/v2/standard';
    s.onload = () => resolve((window as any).TossPayments);
    s.onerror = () => reject(new Error('토스페이먼츠 결제 모듈을 불러오지 못했어요. 네트워크를 확인해 주세요.'));
    document.head.appendChild(s);
  });
}

export default function Billing() {
  const { user } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [credits, setCredits] = useState(0);
  const [mock, setMock] = useState<{ order: Order } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      setStatus(await api('/api/billing/status'));
      setProducts((await api('/api/billing/products')).products);
      if (user) { const r = await api('/api/billing/orders'); setOrders(r.orders); setCredits(r.credits); }
    } catch (e: any) { toast(e.message, true); }
  };
  useEffect(() => { load(); }, [user]); // eslint-disable-line

  const buy = async (p: Product) => {
    setBusy(true);
    try {
      const r = await api('/api/billing/orders', { method: 'POST', body: { productId: p.id } });
      if (r.mode === 'mock') setMock({ order: r.order });
      else {
        const TossPayments = await loadTossScript();
        const tp = TossPayments(r.clientKey);
        const payment = tp.payment({ customerKey: r.customerKey });
        await payment.requestPayment({
          method: 'CARD', amount: { currency: 'KRW', value: r.order.amount }, orderId: r.order.id, orderName: r.order.orderName,
          successUrl: `${location.origin}/billing/success`, failUrl: `${location.origin}/billing/fail`,
        });
      }
    } catch (e: any) { toast(e.message || '결제를 시작하지 못했어요.', true); }
    setBusy(false);
  };
  const mockDecide = async (ok: boolean) => {
    if (!mock) return;
    try {
      if (ok) { const r = await api('/api/billing/mock/approve', { method: 'POST', body: { orderId: mock.order.id } }); toast(`모의 결제 완료 — 이용권 ${mock.order.credits}회가 추가되었어요 (현재 ${r.credits}회).`); }
      else { await api('/api/billing/fail', { method: 'POST', body: { orderId: mock.order.id, message: '사용자가 모의 결제를 취소함' } }); toast('결제를 취소했어요.'); }
    } catch (e: any) { toast(e.message, true); }
    setMock(null); load();
  };

  return (
    <div className="page">
      <PageHead en="Starlight Pass" title="이용권" desc="AI 상담 이용권을 확인하고 충전할 수 있어요." />
      {status && (
        <div style={{ marginBottom: 20 }}>
          <Notice kind={status.ready ? (status.mode === 'mock' ? 'warn' : 'info') : 'err'} icon={status.ready ? '✧' : '⚙'}>
            <strong>{status.label}</strong> — {status.detail}
          </Notice>
        </div>
      )}
      <div style={{ marginBottom: 20 }}>
        <Notice kind="warn" icon="ℹ">실제 판매 가격·횟수·환불 정책은 아직 확정되지 않았어요. 아래 상품의 가격은 결제 흐름 시험용 <strong>예시값</strong>입니다(서버의 <code>server/products.json</code>에서 변경). 출시 전 사업자 정보·약관·환불 정책을 마련해야 합니다.</Notice>
      </div>
      {user ? <p className="muted">현재 이용권: <strong style={{ fontSize: '1.3rem', color: '#fff' }}>{credits}회</strong> <span className="hint">(AI 상담이 무료 일일 한도 모드라면 이용권이 차감되지 않아요)</span></p>
        : <Notice icon="🔒">결제하려면 <Link to="/login?next=/billing">로그인</Link>이 필요해요.</Notice>}
      <div className="grid grid-2" style={{ marginTop: 18 }}>
        {products.map((p) => (
          <div key={p.id} className="panel product">
            <div className="row"><h3 style={{ margin: 0 }}>{p.name}</h3>{p.priceIsPlaceholder && <span className="badge warn">예시 가격</span>}</div>
            <p className="muted">{p.description}</p>
            <div className="price">{p.amount.toLocaleString('ko-KR')}<span style={{ fontSize: '1rem' }}>원</span></div>
            <button className="btn primary" disabled={!user || !status?.ready || busy} onClick={() => buy(p)}>{status?.mode === 'mock' ? '모의 결제하기' : '결제하기'}</button>
          </div>
        ))}
      </div>
      {user && (
        <div className="panel solid" style={{ marginTop: 26, overflowX: 'auto' }}>
          <h3>결제 내역</h3>
          {!orders.length ? <p className="muted">결제 내역이 없어요.</p> : (
            <table className="status-table">
              <thead><tr><th>일시</th><th>상품</th><th>금액</th><th>상태</th><th>방식</th></tr></thead>
              <tbody>{orders.map((o) => <tr key={o.id}><td>{fmtDate(o.createdAt)}</td><td>{o.orderName}</td><td>{o.amount.toLocaleString('ko-KR')}원</td><td>{STATUS_KO[o.status]}{o.failureReason ? <div className="hint">{o.failureReason}</div> : null}</td><td>{MODE_KO[o.mode] || o.mode}</td></tr>)}</tbody>
            </table>
          )}
          {user.isAdmin && <p style={{ marginTop: 12 }}><Link className="btn small" to="/admin">관리자: 거래 조회</Link></p>}
        </div>
      )}
      {mock && (
        <Modal title="모의 결제창 (개발용)" onClose={() => mockDecide(false)}>
          <Notice kind="warn" icon="⚠">이 창은 실제 결제창이 아닙니다. 실제 돈이 이동하지 않으며, 서버의 결제 검증·이용권 부여 흐름을 시험하기 위한 개발용 화면이에요.</Notice>
          <p style={{ marginTop: 14 }}>{mock.order.orderName}<br /><strong style={{ fontSize: '1.4rem' }}>{mock.order.amount.toLocaleString('ko-KR')}원</strong></p>
          <div className="row"><span className="spacer" /><button className="btn" onClick={() => mockDecide(false)}>취소</button><button className="btn primary" onClick={() => mockDecide(true)}>모의 승인</button></div>
        </Modal>
      )}
    </div>
  );
}
