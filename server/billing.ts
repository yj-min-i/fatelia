// 결제·이용권 — 금액은 서버 상품표에서만 확정하고, PG 승인 결과를 서버에서 검증한 뒤 정확히 한 번만 이용권을 부여한다.
import { Router, Request } from 'express';
import type { Db } from './db';
import { newId, num } from './db';
import { config, paymentStatus, loadProducts } from './config';
import { requireAuth, requireAdmin } from './auth';
import { cleanText, sha256, rateLimiter } from './security';

export async function creditBalance(db: Db, userId: string): Promise<number> {
  return num((await db.get<any>('SELECT COALESCE(SUM(delta), 0) AS b FROM credit_ledger WHERE user_id = ?', [userId]))?.b);
}

/** ref가 있으면 (reason, ref) 유일 인덱스로 중복 기록을 막는다. 반환값: 실제로 기록됐는지 */
export async function addLedger(db: Db, userId: string, delta: number, reason: string, ref: string | null) {
  const r = await db.run('INSERT INTO credit_ledger (id, user_id, delta, reason, ref, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING', [newId('l_'), userId, delta, reason, ref, Date.now()]);
  return r.changes > 0;
}

function orderJson(o: any) {
  return { id: o.id, productId: o.product_id, orderName: o.order_name, amount: num(o.amount), credits: num(o.credits), status: o.status, mode: o.mode, method: o.method, failureReason: o.failure_reason, anonymized: !!o.anonymized_at, createdAt: num(o.created_at), updatedAt: num(o.updated_at) };
}

/** 승인된 주문에 이용권 부여 — 트랜잭션 + 원장 유일키로 멱등 */
export async function grantPaidOrder(db: Db, orderId: string, paymentKey: string, method: string | null) {
  return db.tx(async (t) => {
    const o: any = await t.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!o) throw new Error('order not found');
    if (o.status === 'refunded' || o.status === 'canceled') return { granted: false, order: o };
    if (o.status !== 'paid') await t.run("UPDATE orders SET status = 'paid', payment_key = ?, method = ?, failure_reason = NULL, updated_at = ? WHERE id = ?", [paymentKey, method, Date.now(), orderId]);
    const granted = o.user_id ? await addLedger(t, o.user_id, num(o.credits), 'purchase', orderId) : false;
    return { granted, order: await t.get('SELECT * FROM orders WHERE id = ?', [orderId]) };
  });
}

export async function markRefunded(db: Db, orderId: string) {
  return db.tx(async (t) => {
    const o: any = await t.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!o || o.status === 'refunded') return false;
    await t.run("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?", [Date.now(), orderId]);
    if (o.status === 'paid' && o.user_id) await addLedger(t, o.user_id, -num(o.credits), 'refund', orderId);
    return true;
  });
}

function tossAuth() { return 'Basic ' + Buffer.from(config.payment.tossSecretKey + ':').toString('base64'); }
async function tossFetch(path: string, init: { method: string; body?: unknown; idempotencyKey?: string }) {
  const headers: Record<string, string> = { authorization: tossAuth(), 'content-type': 'application/json' };
  if (init.idempotencyKey) headers['idempotency-key'] = init.idempotencyKey;
  const r = await fetch(config.payment.tossApiBase + path, { method: init.method, headers, body: init.body ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(30000) });
  let json: any = null;
  try { json = await r.json(); } catch { /* ignore */ }
  return { ok: r.ok, status: r.status, json };
}

export function billingRouter(db: Db) {
  const r = Router();
  const limiter = rateLimiter({ windowMs: 60000, max: 30, key: (req) => `bill:${req.user?.id || req.ip}` });
  const productMap = () => new Map(loadProducts().map((p) => [p.id, p]));

  r.get('/status', async (req, res) => {
    const s = paymentStatus();
    res.json({ ...s, clientKey: s.mode === 'toss' && s.ready ? config.payment.tossClientKey : null, credits: req.user ? await creditBalance(db, req.user.id) : null });
  });
  r.get('/products', (_req, res) => res.json({ products: loadProducts() }));
  r.get('/orders', requireAuth, async (req, res) => {
    res.json({ orders: (await db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [req.user!.id])).map(orderJson), credits: await creditBalance(db, req.user!.id) });
  });
  r.get('/ledger', requireAuth, async (req, res) => {
    res.json({ ledger: await db.all('SELECT delta, reason, ref, created_at FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', [req.user!.id]) });
  });

  r.post('/orders', requireAuth, limiter, async (req, res) => {
    const s = paymentStatus();
    if (!s.ready) return res.status(503).json({ error: 'payment_not_ready', message: `결제를 사용할 수 없습니다: ${s.detail}` });
    const product = productMap().get(String(req.body?.productId || ''));
    if (!product) return res.status(400).json({ error: 'invalid', message: '존재하지 않는 상품입니다.' });
    const id = newId('ord_');
    const now = Date.now();
    const mode = s.mode === 'mock' ? 'mock' : config.payment.keyKind === 'live' ? 'toss_live' : 'toss_test';
    await db.run("INSERT INTO orders (id, user_id, product_id, order_name, amount, credits, status, mode, created_at, updated_at) VALUES (?,?,?,?,?,?, 'pending', ?, ?, ?)", [id, req.user!.id, product.id, product.name, product.amount, product.credits, mode, now, now]);
    res.status(201).json({ order: orderJson(await db.get('SELECT * FROM orders WHERE id = ?', [id])), customerKey: 'ck_' + sha256('fatelia:' + req.user!.id).slice(0, 40), clientKey: s.mode === 'toss' ? config.payment.tossClientKey : null, mode: s.mode });
  });

  const loadOwnOrder = (req: Request) => db.get<any>('SELECT * FROM orders WHERE id = ? AND user_id = ?', [String(req.body?.orderId || ''), req.user!.id]);

  r.post('/confirm', requireAuth, limiter, async (req, res) => {
    if (paymentStatus().mode !== 'toss' || !paymentStatus().ready) return res.status(400).json({ error: 'invalid', message: '토스페이먼츠 결제가 설정되지 않았습니다.' });
    const o = await loadOwnOrder(req);
    const paymentKey = cleanText(req.body?.paymentKey, 200);
    const amount = Number(req.body?.amount);
    if (!o) return res.status(404).json({ error: 'not_found', message: '주문을 찾을 수 없습니다.' });
    if (!paymentKey) return res.status(400).json({ error: 'invalid', message: '결제 키가 없습니다.' });
    if (amount !== num(o.amount)) {
      await db.run("UPDATE orders SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'", ['금액 불일치', Date.now(), o.id]);
      return res.status(400).json({ error: 'amount_mismatch', message: '결제 금액이 주문 금액과 다릅니다. 결제가 승인되지 않았습니다.' });
    }
    if (o.status === 'paid') return res.json({ ok: true, alreadyProcessed: true, order: orderJson(o), credits: await creditBalance(db, req.user!.id) });
    if (o.status !== 'pending' && o.status !== 'failed') return res.status(409).json({ error: 'invalid_state', message: '이미 처리된 주문입니다.' });
    const result = await tossFetch('/v1/payments/confirm', { method: 'POST', body: { paymentKey, orderId: o.id, amount: num(o.amount) }, idempotencyKey: `confirm-${o.id}` });
    let payment = result.json;
    if (!result.ok && payment?.code === 'ALREADY_PROCESSED_PAYMENT') {
      const q = await tossFetch(`/v1/payments/${encodeURIComponent(paymentKey)}`, { method: 'GET' });
      payment = q.ok ? q.json : null;
    } else if (!result.ok) {
      await db.run("UPDATE orders SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'", [String(payment?.message || result.status).slice(0, 200), Date.now(), o.id]);
      return res.status(400).json({ error: 'confirm_failed', message: `결제 승인에 실패했습니다: ${payment?.message || '알 수 없는 오류'}` });
    }
    if (!payment || payment.status !== 'DONE' || payment.orderId !== o.id || Number(payment.totalAmount) !== num(o.amount)) {
      return res.status(400).json({ error: 'verify_failed', message: '결제 상태를 검증하지 못했습니다. 이용권이 부여되지 않았습니다.' });
    }
    const g = await grantPaidOrder(db, o.id, payment.paymentKey, payment.method || null);
    res.json({ ok: true, granted: g.granted, order: orderJson(g.order), credits: await creditBalance(db, req.user!.id) });
  });

  r.post('/fail', requireAuth, async (req, res) => {
    const o = await loadOwnOrder(req);
    if (!o) return res.status(404).json({ error: 'not_found', message: '주문을 찾을 수 없습니다.' });
    const reason = cleanText(req.body?.message || req.body?.code, 200) || '사용자 취소 또는 결제 실패';
    await db.run("UPDATE orders SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'", [reason, Date.now(), o.id]);
    res.json({ ok: true });
  });

  r.post('/mock/approve', requireAuth, limiter, async (req, res) => {
    if (paymentStatus().mode !== 'mock') return res.status(403).json({ error: 'forbidden', message: '모의 결제가 비활성화되어 있습니다.' });
    const o = await loadOwnOrder(req);
    if (!o) return res.status(404).json({ error: 'not_found', message: '주문을 찾을 수 없습니다.' });
    if (o.mode !== 'mock') return res.status(400).json({ error: 'invalid', message: '모의 결제 주문이 아닙니다.' });
    if (o.status === 'refunded' || o.status === 'canceled') return res.status(409).json({ error: 'invalid_state', message: '이미 환불된 주문입니다.' });
    const g = await grantPaidOrder(db, o.id, 'mock_' + o.id, 'MOCK');
    res.json({ ok: true, granted: g.granted, order: orderJson(g.order), credits: await creditBalance(db, req.user!.id) });
  });

  r.post('/webhook/toss', async (req, res) => {
    const body = req.body || {};
    const eventId = sha256(JSON.stringify(body));
    if (await db.get('SELECT 1 FROM webhook_events WHERE id = ?', [eventId])) return res.json({ ok: true, duplicate: true });
    const paymentKey = body?.data?.paymentKey;
    const orderId = body?.data?.orderId;
    if (!paymentKey || !orderId || paymentStatus().mode !== 'toss' || !paymentStatus().ready) return res.json({ ok: true, ignored: true });
    const o: any = await db.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!o) return res.json({ ok: true, ignored: true });
    const q = await tossFetch(`/v1/payments/${encodeURIComponent(paymentKey)}`, { method: 'GET' });
    if (!q.ok || q.json?.orderId !== o.id) return res.status(400).json({ ok: false });
    const st = q.json.status;
    if (st === 'DONE' && Number(q.json.totalAmount) === num(o.amount)) await grantPaidOrder(db, o.id, paymentKey, q.json.method || null);
    else if (st === 'CANCELED' || st === 'PARTIAL_CANCELED') await markRefunded(db, o.id);
    else if (st === 'ABORTED' || st === 'EXPIRED') await db.run("UPDATE orders SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'", [st, Date.now(), o.id]);
    await db.run('INSERT INTO webhook_events (id, received_at) VALUES (?, ?) ON CONFLICT DO NOTHING', [eventId, Date.now()]);
    res.json({ ok: true });
  });

  r.get('/admin/orders', requireAuth, requireAdmin, async (_req, res) => {
    const rows = await db.all('SELECT o.*, u.username FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 300');
    res.json({ orders: rows.map((o: any) => ({ ...orderJson(o), username: o.username || (o.anonymized_at ? '(탈퇴 회원)' : '-') })) });
  });

  r.post('/admin/orders/:id/refund', requireAuth, requireAdmin, async (req, res) => {
    const o: any = await db.get('SELECT * FROM orders WHERE id = ?', [String(req.params.id)]);
    if (!o) return res.status(404).json({ error: 'not_found', message: '주문이 없습니다.' });
    if (o.status !== 'paid') return res.status(409).json({ error: 'invalid_state', message: '결제 완료 상태의 주문만 환불할 수 있습니다.' });
    const reason = cleanText(req.body?.reason, 200) || '관리자 환불';
    if (o.mode !== 'mock') {
      const c = await tossFetch(`/v1/payments/${encodeURIComponent(o.payment_key)}/cancel`, { method: 'POST', body: { cancelReason: reason }, idempotencyKey: `cancel-${o.id}` });
      if (!c.ok && c.json?.code !== 'ALREADY_CANCELED_PAYMENT') return res.status(400).json({ error: 'cancel_failed', message: `환불 실패: ${c.json?.message || c.status}` });
    }
    await markRefunded(db, o.id);
    res.json({ ok: true });
  });

  return r;
}
