// 운영 관리 — 신고 처리, 이용 제한(정지)·해제, 사용자 검색, 개발용 메일함.
import { Router } from 'express';
import type { Db } from './db';
import { num } from './db';
import { config } from './config';
import { requireAuth, requireAdmin } from './auth';
import { cleanText } from './security';
import type { Events } from './events';

export function adminRouter(db: Db, events: Events) {
  const r = Router();
  r.use(requireAuth, requireAdmin);

  r.get('/reports', async (req, res) => {
    const status = ['open', 'resolved', 'dismissed', 'all'].includes(String(req.query.status)) ? String(req.query.status) : 'open';
    const rows: any[] = await db.all(`SELECT r.*, t.nickname AS target_nickname, t.username AS target_username, t.suspended_until AS target_suspended_until,
        p.nickname AS reporter_nickname,
        (SELECT COUNT(*) FROM reports r2 WHERE r2.target_user_id = r.target_user_id) AS target_report_count
      FROM reports r LEFT JOIN users t ON t.id = r.target_user_id LEFT JOIN users p ON p.id = r.reporter_id
      ${status === 'all' ? '' : 'WHERE r.status = ?'} ORDER BY r.created_at DESC LIMIT 300`, status === 'all' ? [] : [status]);
    res.json({ reports: rows.map((x) => ({
      id: x.id, reason: x.reason, excerpt: x.excerpt, room: x.room, status: x.status, note: x.note, createdAt: num(x.created_at), handledAt: x.handled_at ? num(x.handled_at) : null,
      target: { id: x.target_user_id, nickname: x.target_nickname || '(탈퇴/알 수 없음)', username: x.target_username, suspendedUntil: x.target_suspended_until ? num(x.target_suspended_until) : null, reportCount: num(x.target_report_count) },
      reporter: { id: x.reporter_id, nickname: x.reporter_nickname || '(탈퇴/알 수 없음)' },
    })) });
  });

  r.post('/reports/:id', async (req, res) => {
    const action = req.body?.action;
    if (!['resolve', 'dismiss', 'reopen'].includes(action)) return res.status(400).json({ error: 'invalid', message: '처리 방식이 올바르지 않습니다.' });
    const status = action === 'resolve' ? 'resolved' : action === 'dismiss' ? 'dismissed' : 'open';
    const r1 = await db.run('UPDATE reports SET status = ?, handled_by = ?, handled_at = ?, note = ? WHERE id = ?', [status, req.user!.id, Date.now(), cleanText(req.body?.note, 300) || null, String(req.params.id)]);
    if (!r1.changes) return res.status(404).json({ error: 'not_found', message: '신고를 찾을 수 없습니다.' });
    res.json({ ok: true });
  });

  r.get('/users', async (req, res) => {
    const q = cleanText(req.query.q, 40).toLowerCase();
    const rows: any[] = await db.all(`SELECT id, username, nickname, email, suspended_until, suspend_reason, created_at,
        (SELECT COUNT(*) FROM reports r WHERE r.target_user_id = users.id) AS report_count
      FROM users ${q ? 'WHERE username LIKE ? OR lower(nickname) LIKE ? OR email LIKE ?' : ''} ORDER BY created_at DESC LIMIT 100`, q ? [`%${q}%`, `%${q}%`, `%${q}%`] : []);
    res.json({ users: rows.map((u) => ({ id: u.id, username: u.username, nickname: u.nickname, email: u.email, suspendedUntil: u.suspended_until ? num(u.suspended_until) : null, suspendReason: u.suspend_reason, reportCount: num(u.report_count), createdAt: num(u.created_at) })) });
  });

  r.post('/users/:id/suspend', async (req, res) => {
    const days = Math.min(3650, Math.max(1, Math.floor(Number(req.body?.days) || 0)));
    const reason = cleanText(req.body?.reason, 200) || '운영 정책 위반';
    if (String(req.params.id) === req.user!.id) return res.status(400).json({ error: 'invalid', message: '자기 자신은 정지할 수 없습니다.' });
    const until = Date.now() + days * 86400000;
    const r1 = await db.run('UPDATE users SET suspended_until = ?, suspend_reason = ? WHERE id = ?', [until, reason, String(req.params.id)]);
    if (!r1.changes) return res.status(404).json({ error: 'not_found', message: '사용자를 찾을 수 없습니다.' });
    events.emit({ t: 'kick-user', userId: String(req.params.id), code: 4003, reason }); // 접속 중인 공간에서 즉시 퇴장
    res.json({ ok: true, suspendedUntil: until });
  });

  r.post('/users/:id/unsuspend', async (req, res) => {
    await db.run('UPDATE users SET suspended_until = NULL, suspend_reason = NULL WHERE id = ?', [String(req.params.id)]);
    res.json({ ok: true });
  });

  return r;
}

/** 개발용 메일함(SMTP 미설정 + 운영 모드가 아닐 때만). 실제 발송 대신 저장된 메일을 확인한다. */
export function devRouter(db: Db) {
  const r = Router();
  r.get('/mailbox', async (req, res) => {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
    if (config.isProd || !local) return res.status(404).json({ error: 'not_found' });
    const rows = await db.all('SELECT id, to_addr, subject, body_text, created_at FROM mail_outbox ORDER BY created_at DESC LIMIT 50');
    res.json({ mails: rows.map((m: any) => ({ id: m.id, to: m.to_addr, subject: m.subject, body: m.body_text, createdAt: num(m.created_at) })) });
  });
  return r;
}
