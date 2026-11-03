// 포트폴리오(로그인 없는) 모드의 아바타 닉네임 보관.
// - 브라우저가 만든 비밀 토큰(로컬 저장)의 해시와 닉네임을 묶어 저장 → 다른 사람은 같은 이름을 쓸 수 없다.
// - 대소문자·공백·전각/반각 차이는 같은 이름으로 본다.
// - 90일 동안 쓰지 않은 이름은 다시 쓸 수 있게 풀린다.
// 개인정보: 이름과 토큰 해시, 시각만 저장한다(IP·기기 정보 저장 안 함).
import crypto from 'node:crypto';
import { Router } from 'express';
import type { Db } from './db';
import { validNickname } from './auth';
import { cleanText, rateLimiter } from './security';

export const NAME_TTL_MS = 90 * 24 * 3600 * 1000;
const RESERVED = ['운영자', '관리자', '페이텔리아', 'fatelia', 'admin', 'administrator', 'system', '시스템', '여행자'];
const PERSONAL = /(\d{2,3}[-\s]?\d{3,4}[-\s]?\d{4})|([\w.+-]+@[\w-]+\.[\w.]+)/;

export const nameKey = (n: string) => n.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
export const tokenHash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const validToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(t);

export type NameCheck = { ok: true } | { ok: false; reason: 'invalid' | 'reserved' | 'personal' | 'taken'; message: string };

export function nameRule(nick: string): NameCheck {
  if (!validNickname(nick) || /[;\n]/.test(nick)) return { ok: false, reason: 'invalid', message: '닉네임은 2~12자로 정해 주세요.' };
  if (PERSONAL.test(nick)) return { ok: false, reason: 'personal', message: '전화번호·이메일처럼 보이는 이름은 쓸 수 없어요.' };
  const k = nameKey(nick);
  if (RESERVED.some((r) => k === nameKey(r)) || /^여행자\d+$/.test(k)) return { ok: false, reason: 'reserved', message: '운영용으로 남겨 둔 이름이에요. 다른 이름을 정해 주세요.' };
  return { ok: true };
}

/** 이 이름을 이 토큰이 쓸 수 있는가(비어 있거나, 이미 내 것이거나, 오래돼 풀린 이름) */
export async function nameAvailable(db: Db, nick: string, token?: string): Promise<NameCheck> {
  const rule = nameRule(nick);
  if (!rule.ok) return rule;
  const row = await db.get('SELECT token_hash, last_seen FROM guest_names WHERE name_key = ?', [nameKey(nick)]);
  if (row && row.token_hash !== (token ? tokenHash(token) : '') && Date.now() - Number(row.last_seen) < NAME_TTL_MS) {
    return { ok: false, reason: 'taken', message: '이미 다른 여행자가 쓰고 있는 이름이에요. 다른 이름을 정해 주세요.' };
  }
  return { ok: true };
}

export async function claimName(db: Db, nick: string, token: string): Promise<NameCheck> {
  const check = await nameAvailable(db, nick, token);
  if (!check.ok) return check;
  const now = Date.now(), h = tokenHash(token), k = nameKey(nick);
  await db.tx(async (t) => {
    await t.run('DELETE FROM guest_names WHERE token_hash = ? AND name_key <> ?', [h, k]); // 한 브라우저는 이름 하나
    await t.run('DELETE FROM guest_names WHERE name_key = ? AND token_hash <> ?', [k, h]); // 기간이 지나 풀린 이름
    const mine = await t.get('SELECT 1 AS x FROM guest_names WHERE name_key = ?', [k]);
    if (mine) await t.run('UPDATE guest_names SET nickname = ?, last_seen = ? WHERE name_key = ?', [nick, now, k]);
    else await t.run('INSERT INTO guest_names (name_key, nickname, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?, ?)', [k, nick, h, now, now]);
  });
  return { ok: true };
}

/** 실시간 접속 때: 토큰이 이 이름의 주인이면 그 이름을, 아니면 null */
export async function verifyName(db: Db, nick: string, token: string | null): Promise<string | null> {
  if (!token || !validToken(token) || !nick) return null;
  const row = await db.get('SELECT nickname, token_hash FROM guest_names WHERE name_key = ?', [nameKey(nick)]);
  if (!row || row.token_hash !== tokenHash(token)) return null;
  await db.run('UPDATE guest_names SET last_seen = ? WHERE name_key = ?', [Date.now(), nameKey(nick)]);
  return row.nickname;
}

export function guestNameRouter(db: Db) {
  const r = Router();
  const limit = rateLimiter({ windowMs: 60_000, max: 30, message: '잠시 후 다시 시도해 주세요.' });
  r.get('/nickname/check', limit, async (req, res) => {
    const nick = cleanText(req.query.name, 30);
    const token = String(req.header('x-guest-token') || '');
    const c = await nameAvailable(db, nick, validToken(token) ? token : undefined);
    res.json(c.ok ? { available: true } : { available: false, reason: c.reason, message: c.message });
  });
  r.post('/nickname', limit, async (req, res) => {
    const nick = cleanText(req.body?.nickname, 30);
    const token = String(req.header('x-guest-token') || '');
    if (!validToken(token)) return res.status(400).json({ error: 'token', message: '브라우저 확인 정보가 올바르지 않아요. 새로고침 후 다시 시도해 주세요.' });
    const c = await claimName(db, nick, token);
    if (!c.ok) return res.status(c.reason === 'taken' ? 409 : 400).json({ error: c.reason, message: c.message });
    res.json({ ok: true, nickname: nick });
  });
  return r;
}
