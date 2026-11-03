import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Notice } from '../components/Layout';

export default function BillingResult({ kind }: { kind: 'success' | 'fail' }) {
  const [sp] = useSearchParams();
  const [state, setState] = useState<{ ok: boolean; msg: string } | null>(null);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const orderId = sp.get('orderId');
    if (kind === 'success') {
      api('/api/billing/confirm', { method: 'POST', body: { orderId, paymentKey: sp.get('paymentKey'), amount: Number(sp.get('amount')) } })
        .then((r) => setState({ ok: true, msg: r.alreadyProcessed ? `이미 승인된 결제예요. 현재 이용권 ${r.credits}회.` : `결제가 서버에서 확인되었어요. 현재 이용권 ${r.credits}회.` }))
        .catch((e) => setState({ ok: false, msg: e.message }));
    } else {
      if (orderId) api('/api/billing/fail', { method: 'POST', body: { orderId, code: sp.get('code'), message: sp.get('message') } }).catch(() => {});
      setState({ ok: false, msg: sp.get('message') || '결제가 취소되었거나 실패했어요.' });
    }
  }, [kind, sp]);
  return (
    <div className="page narrow" style={{ textAlign: 'center' }}>
      <h1>{kind === 'success' ? '결제 확인' : '결제 실패'}</h1>
      {!state ? <p><span className="spin" /> 서버에서 결제를 검증하는 중…</p> : <Notice kind={state.ok ? 'info' : 'err'} icon={state.ok ? '✧' : '⚠'}>{state.msg}</Notice>}
      <p style={{ marginTop: 20 }}><Link className="btn" to="/billing">이용권 페이지로</Link> <Link className="btn primary" to="/consultation">AI 상담으로</Link></p>
    </div>
  );
}
