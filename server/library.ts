import { Router } from 'express';
import type { Db } from './db';
import { newId } from './db';
import { requireAuth, isSuspended } from './auth';
import { cleanText, rateLimiter } from './security';
import type { Events } from './events';

export const ENTRY_KINDS = ['journal', 'wish', 'talisman', 'report', 'consultation', 'prayer'] as const;
export const ROOMS = ['garden', 'temple', 'church', 'cathedral'] as const;
export const MOODS = ['편안해요', '설레요', '복잡해요', '쉬고 싶어요'];

export function entryJson(r: any) {
  return {
    id: r.id, kind: r.kind, title: r.title, body: r.body, mood: r.mood,
    data: r.data_json ? JSON.parse(r.data_json) : null,
    visibility: r.visibility, room: r.room, clientId: r.client_id,
    createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
  };
}

/** 공개 월드에 노출할 때 쓰는 최소 정보 — 작성자 식별자·아이디는 넣지 않는다 */
export function publicWishJson(r: any) {
  return { id: r.id, body: r.body, kind: r.kind, nickname: r.nickname, createdAt: Number(r.created_at), room: r.room };
}

export async function publicWishes(db: Db, room: string, viewerId: string, limit = 40) {
  const rows = await db.all(`SELECT e.id, e.body, e.kind, e.room, e.created_at, u.nickname FROM entries e JOIN users u ON u.id = e.user_id
    WHERE e.room = ? AND e.visibility = 'public' AND e.kind IN ('wish','prayer')
    AND e.user_id NOT IN (SELECT blocked_user_id FROM blocks WHERE user_id = ?)
    AND (u.suspended_until IS NULL OR u.suspended_until < ?)
    ORDER BY e.created_at DESC LIMIT ${Math.min(100, Math.max(1, limit | 0))}`, [room, viewerId, Date.now()]);
  return rows.map(publicWishJson);
}

function parseEntry(body: any) {
  const kind = ENTRY_KINDS.includes(body?.kind) ? body.kind : null;
  const visibility = body?.visibility === 'public' ? 'public' : 'private';
  const room = ROOMS.includes(body?.room) ? body.room : null;
  let data: string | null = null;
  if (body?.data !== undefined && body.data !== null) {
    data = JSON.stringify(body.data);
    if (data.length > 200_000) return { error: '첨부 데이터가 너무 큽니다.' };
  }
  const mood = MOODS.includes(body?.mood) ? body.mood : null;
  return { kind, visibility, room, data, mood, title: cleanText(body?.title, 120), text: cleanText(body?.body, 8000), clientId: typeof body?.clientId === 'string' ? body.clientId.slice(0, 80) : null };
}

export function libraryRouter(db: Db, events: Events) {
  const r = Router();
  const writeLimiter = rateLimiter({ windowMs: 60000, max: 60, key: (req) => `lib:${req.user?.id}` });

  r.get('/entries', requireAuth, async (req, res) => {
    const kind = typeof req.query.kind === 'string' && ENTRY_KINDS.includes(req.query.kind as any) ? req.query.kind : null;
    const order = req.query.sort === 'oldest' ? 'ASC' : 'DESC';
    const rows = kind
      ? await db.all(`SELECT * FROM entries WHERE user_id = ? AND kind = ? ORDER BY created_at ${order} LIMIT 500`, [req.user!.id, kind])
      : await db.all(`SELECT * FROM entries WHERE user_id = ? ORDER BY created_at ${order} LIMIT 1000`, [req.user!.id]);
    res.json({ entries: rows.map(entryJson) });
  });

  r.post('/entries', requireAuth, writeLimiter, async (req, res) => {
    const p = parseEntry(req.body);
    if ('error' in p) return res.status(400).json({ error: 'invalid', message: p.error });
    if (!p.kind) return res.status(400).json({ error: 'invalid', message: '기록 종류가 올바르지 않습니다.' });
    if (!p.text && !p.title && !p.data) return res.status(400).json({ error: 'invalid', message: '내용을 입력해 주세요.' });
    if (p.visibility === 'public') {
      if (!['wish', 'prayer'].includes(p.kind)) return res.status(400).json({ error: 'invalid', message: '소원과 기도만 공개할 수 있습니다.' });
      if (p.text.length > 140) return res.status(400).json({ error: 'invalid', message: '공개 소원은 140자 이내로 적어 주세요.' });
      if (isSuspended(req.user)) return res.status(403).json({ error: 'suspended', message: '이용이 제한된 계정은 소원을 공개할 수 없어요. 비공개로는 저장할 수 있습니다.' });
    }
    const now = Date.now();
    const id = newId('e_');
    try {
      await db.run('INSERT INTO entries (id, user_id, kind, title, body, mood, data_json, visibility, room, client_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [id, req.user!.id, p.kind, p.title, p.text, p.mood, p.data, p.visibility, p.room, p.clientId, now, now]);
    } catch { return res.status(409).json({ error: 'duplicate', message: '이미 저장된 기록입니다.' }); }
    const row: any = await db.get('SELECT * FROM entries WHERE id = ?', [id]);
    if (row.visibility === 'public' && row.room) events.emit({ t: 'public-wish', wish: publicWishJson({ ...row, nickname: req.user!.nickname }) });
    res.status(201).json({ entry: entryJson(row) });
  });

  r.patch('/entries/:id', requireAuth, writeLimiter, async (req, res) => {
    const row: any = await db.get('SELECT * FROM entries WHERE id = ? AND user_id = ?', [String(req.params.id), req.user!.id]);
    if (!row) return res.status(404).json({ error: 'not_found', message: '기록을 찾을 수 없습니다.' });
    const title = req.body?.title !== undefined ? cleanText(req.body.title, 120) : row.title;
    const body = req.body?.body !== undefined ? cleanText(req.body.body, 8000) : row.body;
    let visibility = row.visibility;
    if (req.body?.visibility !== undefined) {
      visibility = req.body.visibility === 'public' ? 'public' : 'private';
      if (visibility === 'public' && !['wish', 'prayer'].includes(row.kind)) return res.status(400).json({ error: 'invalid', message: '소원과 기도만 공개할 수 있습니다.' });
    }
    if (visibility === 'public' && body.length > 140) return res.status(400).json({ error: 'invalid', message: '공개 소원은 140자 이내로 적어 주세요.' });
    await db.run('UPDATE entries SET title = ?, body = ?, visibility = ?, updated_at = ? WHERE id = ?', [title, body, visibility, Date.now(), row.id]);
    const updated: any = await db.get('SELECT * FROM entries WHERE id = ?', [row.id]);
    if (row.room) {
      if (visibility === 'public') events.emit({ t: 'public-wish', wish: publicWishJson({ ...updated, nickname: req.user!.nickname }) });
      if (row.visibility === 'public' && visibility === 'private') events.emit({ t: 'public-wish-removed', id: row.id, room: row.room });
    }
    res.json({ entry: entryJson(updated) });
  });

  r.delete('/entries/:id', requireAuth, async (req, res) => {
    const row: any = await db.get('SELECT * FROM entries WHERE id = ? AND user_id = ?', [String(req.params.id), req.user!.id]);
    if (!row) return res.status(404).json({ error: 'not_found', message: '기록을 찾을 수 없습니다.' });
    await db.run('DELETE FROM entries WHERE id = ?', [row.id]);
    if (row.visibility === 'public' && row.room) events.emit({ t: 'public-wish-removed', id: row.id, room: row.room });
    res.json({ ok: true });
  });

  r.delete('/entries', requireAuth, async (req, res) => {
    if (req.body?.confirm !== '모두 삭제') return res.status(400).json({ error: 'confirm', message: '확인 문구 “모두 삭제”를 입력해 주세요.' });
    const pub: any[] = await db.all("SELECT id, room FROM entries WHERE user_id = ? AND visibility = 'public'", [req.user!.id]);
    await db.run('DELETE FROM entries WHERE user_id = ?', [req.user!.id]);
    for (const p of pub) if (p.room) events.emit({ t: 'public-wish-removed', id: p.id, room: p.room });
    res.json({ ok: true });
  });

  /** 브라우저(localStorage) 기록을 계정으로 가져오기 — 명시적 동의 시에만, client_id로 중복 방지 */
  r.post('/import', requireAuth, async (req, res) => {
    if (req.body?.consent !== true) return res.status(400).json({ error: 'consent', message: '가져오기에 동의해야 합니다.' });
    const items = Array.isArray(req.body?.entries) ? req.body.entries.slice(0, 500) : [];
    let imported = 0, skipped = 0;
    await db.tx(async (t) => {
      for (const it of items) {
        const p = parseEntry({ ...it, visibility: 'private' });
        if ('error' in p || !p.kind || !p.clientId) { skipped++; continue; }
        const created = Number.isFinite(it.createdAt) ? Math.min(Number(it.createdAt), Date.now()) : Date.now();
        const result = await t.run('INSERT INTO entries (id, user_id, kind, title, body, mood, data_json, visibility, room, client_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
          [newId('e_'), req.user!.id, p.kind, p.title, p.text, p.mood, p.data, 'private', p.room, p.clientId, created, Date.now()]);
        if (result.changes) imported++; else skipped++;
      }
    });
    res.json({ imported, skipped });
  });

  r.get('/public-wishes', requireAuth, async (req, res) => {
    const room = ROOMS.includes(req.query.room as any) ? String(req.query.room) : 'garden';
    res.json({ wishes: await publicWishes(db, room, req.user!.id, 60) });
  });

  // ── 출생 정보(저장 동의 시) ─────────────────────────
  r.get('/birth-profile', requireAuth, async (req, res) => {
    const row: any = await db.get('SELECT * FROM birth_profiles WHERE user_id = ?', [req.user!.id]);
    res.json({ profile: row ? JSON.parse(row.data_json) : null, updatedAt: row ? Number(row.updated_at) : null });
  });
  r.put('/birth-profile', requireAuth, async (req, res) => {
    if (req.body?.consent !== true) return res.status(400).json({ error: 'consent', message: '출생 정보 저장에 동의해야 저장할 수 있습니다.' });
    const p = req.body?.profile;
    if (!p || typeof p.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return res.status(400).json({ error: 'invalid', message: '출생 정보 형식이 올바르지 않습니다.' });
    const safe = {
      date: p.date, time: typeof p.time === 'string' ? p.time.slice(0, 5) : '', timeUnknown: !!p.timeUnknown,
      regionId: String(p.regionId || '').slice(0, 20), lat: Number.isFinite(p.lat) ? p.lat : null, lon: Number.isFinite(p.lon) ? p.lon : null,
      timeZone: typeof p.timeZone === 'string' ? p.timeZone.slice(0, 60) : undefined,
      ziweiMethod: ['male', 'female', 'none'].includes(p.ziweiMethod) ? p.ziweiMethod : 'none',
      sajuDayBoundary: p.sajuDayBoundary === 'zi23' ? 'zi23' : 'midnight', trueSolarTime: !!p.trueSolarTime,
      houseSystem: ['placidus', 'equal', 'whole'].includes(p.houseSystem) ? p.houseSystem : 'placidus',
    };
    await db.run('INSERT INTO birth_profiles (user_id, data_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at', [req.user!.id, JSON.stringify(safe), Date.now()]);
    res.json({ ok: true });
  });
  r.delete('/birth-profile', requireAuth, async (req, res) => {
    await db.run('DELETE FROM birth_profiles WHERE user_id = ?', [req.user!.id]);
    res.json({ ok: true });
  });

  r.get('/export', requireAuth, async (req, res) => {
    const uid = req.user!.id;
    const bp: any = await db.get('SELECT data_json FROM birth_profiles WHERE user_id = ?', [uid]);
    const convs: any[] = await db.all('SELECT * FROM conversations WHERE user_id = ? ORDER BY created_at', [uid]);
    const data = {
      exportedAt: new Date().toISOString(),
      account: { username: req.user!.username, nickname: req.user!.nickname, email: req.user!.email, createdAt: req.user!.createdAt },
      linkedLogins: await db.all('SELECT provider, email, created_at FROM oauth_identities WHERE user_id = ?', [uid]),
      birthProfile: bp ? JSON.parse(bp.data_json) : null,
      entries: (await db.all('SELECT * FROM entries WHERE user_id = ? ORDER BY created_at', [uid])).map(entryJson),
      conversations: await Promise.all(convs.map(async (c) => ({
        id: c.id, title: c.title, topic: c.topic, createdAt: Number(c.created_at),
        messages: await db.all('SELECT role, content, status, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at', [c.id]),
      }))),
      orders: await db.all('SELECT id, product_id, order_name, amount, credits, status, mode, created_at FROM orders WHERE user_id = ? ORDER BY created_at', [uid]),
    };
    res.setHeader('Content-Disposition', `attachment; filename="fatelia-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(data);
  });

  return r;
}
