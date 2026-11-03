import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import type { Db } from './db';
import { newId } from './db';
import { config, oauthConfigured } from './config';
import { hashPassword, verifyPassword, sha256, rateLimiter, cleanText } from './security';
import { sendMail, mailReady } from './mail';
import type { Events } from './events';

export const COOKIE = 'fatelia_sid';

export interface AuthUser {
  id: string; username: string; nickname: string; avatarColor: string; isAdmin: boolean; createdAt: number;
  email: string | null; emailVerified: boolean; hasPassword: boolean; suspendedUntil: number | null; suspendReason: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: AuthUser } }
}

const USERNAME_RE = /^[a-z0-9_]{4,20}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function validatePassword(username: string, password: string) {
  if (password.length < 8 || password.length > 72) return '비밀번호는 8~72자여야 합니다.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return '비밀번호에는 영문과 숫자가 모두 포함되어야 합니다.';
  if (username && password.toLowerCase().includes(username)) return '비밀번호에 아이디를 포함할 수 없습니다.';
  return null;
}
export function validateCredentials(username: string, password: string) {
  if (!USERNAME_RE.test(username)) return '아이디는 영문 소문자·숫자·밑줄(_)로 4~20자여야 합니다.';
  return validatePassword(username, password);
}
export const validNickname = (n: string) => n.length >= 2 && n.length <= 12 && !/[<>]/.test(n);
/** 계정 닉네임 중복 확인(대소문자·공백 차이 무시) */
export async function nicknameTaken(db: Db, nick: string, exceptUserId = '') {
  const key = nick.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const rows = await db.all('SELECT id, nickname FROM users WHERE id <> ?', [exceptUserId]);
  return rows.some((r: any) => String(r.nickname).normalize('NFKC').toLowerCase().replace(/\s+/g, '') === key);
}
export const isSuspended = (u: AuthUser | undefined | null) => !!u?.suspendedUntil && u.suspendedUntil > Date.now();

export function toAuthUser(row: any): AuthUser {
  return {
    id: row.id, username: row.username, nickname: row.nickname, avatarColor: row.avatar_color,
    isAdmin: config.adminUsernames.includes(String(row.username).toLowerCase()), createdAt: Number(row.created_at),
    email: row.email ?? null, emailVerified: !!row.email_verified_at, hasPassword: !!row.password_hash,
    suspendedUntil: row.suspended_until ? Number(row.suspended_until) : null, suspendReason: row.suspend_reason ?? null,
  };
}

export async function userFromToken(db: Db, token: string | undefined): Promise<AuthUser | null> {
  if (!token || token.length > 200) return null;
  const row = await db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', [sha256(token), Date.now()]);
  return row ? toAuthUser(row) : null;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* 잘못된 쿠키 무시 */ }
  }
  return out;
}

export function attachUser(db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try { req.user = (await userFromToken(db, req.cookies?.[COOKIE])) ?? undefined; next(); } catch (e) { next(e); }
  };
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'unauthorized', message: '로그인이 필요합니다.' });
  next();
}
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: 'forbidden', message: '관리자 권한이 필요합니다.' });
  next();
}
export function requireNotSuspended(req: Request, res: Response, next: NextFunction) {
  if (isSuspended(req.user)) return res.status(403).json({ error: 'suspended', message: `이용이 일시 제한된 계정입니다 (${new Date(req.user!.suspendedUntil!).toLocaleString('ko-KR')}까지). 사유: ${req.user!.suspendReason || '운영 정책 위반'}` });
  next();
}

export async function issueSession(db: Db, res: Response, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  await db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [sha256(token), userId, now, now + config.sessionDays * 86400000]);
  await db.run('DELETE FROM sessions WHERE expires_at < ?', [now]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: config.sessionDays * 86400000, path: '/' });
}

export async function getUser(db: Db, id: string) {
  const row = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  return row ? toAuthUser(row) : null;
}

/** 이메일 인증·비밀번호 재설정 토큰(원문은 메일로만, DB에는 해시) */
async function createEmailToken(db: Db, userId: string, purpose: 'verify' | 'reset', email: string, ttlMin: number) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run("UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL", [Date.now(), userId, purpose]);
  await db.run('INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', [sha256(token), userId, purpose, email, Date.now() + ttlMin * 60000, Date.now()]);
  return token;
}
async function peekEmailToken(db: Db, token: string, purpose: 'verify' | 'reset') {
  if (!token || token.length > 200) return null;
  const row: any = await db.get('SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ?', [sha256(token), purpose]);
  if (!row || row.used_at || Number(row.expires_at) < Date.now()) return null;
  return row;
}
async function consumeEmailToken(db: Db, token: string, purpose: 'verify' | 'reset') {
  const row = await peekEmailToken(db, token, purpose);
  if (!row) return null;
  const r = await db.run('UPDATE email_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL', [Date.now(), row.token_hash]);
  return r.changes ? row : null; // 동시에 두 번 쓰려 해도 한 번만 성공
}

let dummyHash: Promise<string> | null = null;

export function authRouter(db: Db, events: Events) {
  const r = Router();
  const loginLimiter = rateLimiter({ windowMs: 15 * 60000, max: config.loginPer15Min, key: (req) => `login:${req.ip}`, message: '로그인 시도가 너무 많습니다. 15분 후 다시 시도해 주세요.' });
  const signupLimiter = rateLimiter({ windowMs: 60 * 60000, max: config.signupPerHour, key: (req) => `signup:${req.ip}`, message: '가입 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
  const mailLimiter = rateLimiter({ windowMs: 60 * 60000, max: 8, key: (req) => `mail:${req.ip}`, message: '메일 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });

  r.get('/providers', (_req, res) => {
    res.json({ password: config.passwordLogin, google: oauthConfigured('google'), kakao: oauthConfigured('kakao'), apple: oauthConfigured('apple'), mail: mailReady() });
  });

  r.post('/signup', signupLimiter, async (req, res) => {
    if (!config.passwordLogin) return res.status(403).json({ error: 'disabled', message: '아이디 가입이 비활성화되어 있습니다. 소셜 로그인을 이용해 주세요.' });
    const username = cleanText(req.body?.username, 40).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const nickname = cleanText(req.body?.nickname, 30) || username;
    if (!req.body?.agreeTerms) return res.status(400).json({ error: 'terms', message: '이용 안내와 개인정보 처리 안내에 동의해야 가입할 수 있습니다.' });
    const err = validateCredentials(username, password);
    if (err) return res.status(400).json({ error: 'invalid', message: err });
    if (!validNickname(nickname)) return res.status(400).json({ error: 'invalid', message: '닉네임은 2~12자로 입력해 주세요.' });
    if (await nicknameTaken(db, nickname)) return res.status(409).json({ error: 'nickname_taken', message: '이미 다른 여행자가 쓰고 있는 닉네임이에요. 다른 닉네임을 정해 주세요.' });
    if (await db.get('SELECT 1 FROM users WHERE username = ?', [username])) return res.status(409).json({ error: 'taken', message: '이미 사용 중인 아이디입니다.' });
    const id = newId('u_');
    try {
      await db.run('INSERT INTO users (id, username, password_hash, nickname, created_at) VALUES (?, ?, ?, ?, ?)', [id, username, await hashPassword(password), nickname, Date.now()]);
    } catch { return res.status(409).json({ error: 'taken', message: '이미 사용 중인 아이디입니다.' }); }
    await issueSession(db, res, id);
    res.status(201).json({ user: await getUser(db, id) });
  });

  r.post('/login', loginLimiter, async (req, res) => {
    const username = cleanText(req.body?.username, 40).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
    const row: any = await db.get('SELECT * FROM users WHERE username = ?', [username]);
    if (!row || !row.password_hash) {
      dummyHash ??= hashPassword('dummy-password-1');
      await verifyPassword(password, await dummyHash);
      return res.status(401).json({ error: 'invalid_login', message: row ? '이 계정은 소셜 로그인으로 가입되었습니다. 카카오·구글·애플 버튼으로 로그인해 주세요.' : '아이디 또는 비밀번호가 올바르지 않습니다.' });
    }
    if (!(await verifyPassword(password, row.password_hash))) return res.status(401).json({ error: 'invalid_login', message: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    await issueSession(db, res, row.id);
    res.json({ user: toAuthUser(row) });
  });

  r.post('/logout', async (req, res) => {
    const t = req.cookies?.[COOKIE];
    if (t) await db.run('DELETE FROM sessions WHERE token_hash = ?', [sha256(t)]);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  r.get('/me', async (req, res) => {
    if (!req.user) return res.json({ user: null, portfolio: false });
    const ids: any[] = await db.all('SELECT provider, email, created_at FROM oauth_identities WHERE user_id = ?', [req.user.id]);
    res.json({ portfolio: false, user: { ...req.user, providers: ids.map((i) => ({ provider: i.provider, email: i.email, linkedAt: Number(i.created_at) })) } });
  });

  r.patch('/me', requireAuth, async (req, res) => {
    const nickname = req.body?.nickname !== undefined ? cleanText(req.body.nickname, 30) : undefined;
    const color = req.body?.avatarColor;
    if (nickname !== undefined && !validNickname(nickname)) return res.status(400).json({ error: 'invalid', message: '닉네임은 2~12자로 입력해 주세요.' });
    if (nickname !== undefined && await nicknameTaken(db, nickname, req.user!.id)) return res.status(409).json({ error: 'nickname_taken', message: '이미 다른 여행자가 쓰고 있는 닉네임이에요. 다른 닉네임을 정해 주세요.' });
    if (color !== undefined && !COLOR_RE.test(color)) return res.status(400).json({ error: 'invalid', message: '색상 형식이 올바르지 않습니다.' });
    if (nickname !== undefined) await db.run('UPDATE users SET nickname = ? WHERE id = ?', [nickname, req.user!.id]);
    if (color !== undefined) await db.run('UPDATE users SET avatar_color = ? WHERE id = ?', [color, req.user!.id]);
    res.json({ user: await getUser(db, req.user!.id) });
  });

  /** 비밀번호 변경(기존 비밀번호 필요) 또는 소셜 전용 계정의 비밀번호 최초 설정 */
  r.post('/change-password', requireAuth, loginLimiter, async (req, res) => {
    const row: any = await db.get('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (row.password_hash && !(await verifyPassword(String(req.body?.currentPassword || ''), row.password_hash))) return res.status(400).json({ error: 'invalid', message: '현재 비밀번호가 올바르지 않습니다.' });
    const err = validatePassword(row.username, String(req.body?.newPassword || ''));
    if (err) return res.status(400).json({ error: 'invalid', message: err });
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(req.body.newPassword), row.id]);
    await db.run('DELETE FROM sessions WHERE user_id = ?', [row.id]);
    await issueSession(db, res, row.id);
    res.json({ ok: true, user: await getUser(db, row.id) });
  });

  // ── 이메일 등록·인증 ─────────────────────────────
  r.post('/email', requireAuth, mailLimiter, async (req, res) => {
    const email = cleanText(req.body?.email, 254).toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'invalid', message: '이메일 형식이 올바르지 않습니다.' });
    const taken: any = await db.get('SELECT id FROM users WHERE email = ? AND id <> ?', [email, req.user!.id]);
    if (taken) return res.status(409).json({ error: 'taken', message: '이미 다른 계정에서 인증한 이메일입니다.' });
    if (!mailReady()) return res.status(503).json({ error: 'mail_not_configured', message: '메일 발송이 설정되지 않았습니다(SMTP_URL). 운영자에게 문의해 주세요.' });
    const token = await createEmailToken(db, req.user!.id, 'verify', email, 60 * 24);
    await sendMail(db, email, '[FATELIA] 이메일 인증을 완료해 주세요', `${req.user!.nickname} 님, 페이텔리아 이메일 인증 링크입니다(24시간 유효).\n\n${config.publicOrigin}/verify-email?token=${token}\n\n본인이 요청하지 않았다면 이 메일을 무시하세요.`);
    res.json({ ok: true, message: `${email}로 인증 메일을 보냈어요.` });
  });

  r.post('/email/verify', async (req, res) => {
    const row: any = await consumeEmailToken(db, String(req.body?.token || ''), 'verify');
    if (!row) return res.status(400).json({ error: 'invalid_token', message: '인증 링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.' });
    const taken: any = await db.get('SELECT id FROM users WHERE email = ? AND id <> ?', [row.email, row.user_id]);
    if (taken) return res.status(409).json({ error: 'taken', message: '이미 다른 계정에서 인증한 이메일입니다.' });
    await db.run('UPDATE users SET email = ?, email_verified_at = ? WHERE id = ?', [row.email, Date.now(), row.user_id]);
    res.json({ ok: true, email: row.email });
  });

  // ── 비밀번호 찾기 ───────────────────────────────
  r.post('/password/forgot', mailLimiter, async (req, res) => {
    const id = cleanText(req.body?.identifier, 254).toLowerCase();
    const generic = { ok: true, message: '입력한 정보와 일치하는 계정에 인증된 이메일이 있다면 비밀번호 재설정 링크를 보냈어요. 메일함을 확인해 주세요.' };
    if (!id) return res.status(400).json({ error: 'invalid', message: '아이디 또는 이메일을 입력해 주세요.' });
    if (!mailReady()) return res.status(503).json({ error: 'mail_not_configured', message: '메일 발송이 설정되지 않아 비밀번호를 재설정할 수 없습니다. 운영자에게 문의해 주세요.' });
    const row: any = await db.get('SELECT * FROM users WHERE (username = ? OR email = ?) AND email IS NOT NULL AND email_verified_at IS NOT NULL', [id, id]);
    if (row) {
      const token = await createEmailToken(db, row.id, 'reset', row.email, 30);
      await sendMail(db, row.email, '[FATELIA] 비밀번호 재설정 링크', `아이디 ${row.username} 계정의 비밀번호 재설정 링크입니다(30분 유효, 1회용).\n\n${config.publicOrigin}/reset-password?token=${token}\n\n본인이 요청하지 않았다면 이 메일을 무시하세요. 비밀번호는 바뀌지 않습니다.`);
    }
    res.json(generic); // 계정 존재 여부를 노출하지 않음
  });

  r.post('/password/reset', loginLimiter, async (req, res) => {
    const pw = String(req.body?.newPassword || '');
    const token = String(req.body?.token || '');
    const peek: any = await peekEmailToken(db, token, 'reset');
    if (!peek) return res.status(400).json({ error: 'invalid_token', message: '재설정 링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.' });
    const user: any = await db.get('SELECT * FROM users WHERE id = ?', [peek.user_id]);
    const err = validatePassword(user.username, pw);
    if (err) return res.status(400).json({ error: 'invalid', message: err });
    if (!(await consumeEmailToken(db, token, 'reset'))) return res.status(400).json({ error: 'invalid_token', message: '재설정 링크가 만료되었거나 이미 사용되었습니다.' });
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(pw), user.id]);
    await db.run('DELETE FROM sessions WHERE user_id = ?', [user.id]); // 다른 기기 로그아웃
    res.json({ ok: true, username: user.username });
  });

  /** 계정 삭제 — 결제 기록은 전자상거래 기록 보관을 위해 개인 식별 연결을 끊고 익명으로 보존 */
  r.delete('/me', requireAuth, async (req, res) => {
    const row: any = await db.get('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (row.password_hash) {
      if (!(await verifyPassword(String(req.body?.password || ''), row.password_hash))) return res.status(400).json({ error: 'invalid', message: '비밀번호가 올바르지 않습니다.' });
    } else if (req.body?.confirm !== '탈퇴합니다') {
      return res.status(400).json({ error: 'confirm', message: '확인 문구 “탈퇴합니다”를 입력해 주세요.' });
    }
    const pub: any[] = await db.all("SELECT id, room FROM entries WHERE user_id = ? AND visibility = 'public'", [row.id]);
    await db.tx(async (t) => {
      await t.run('UPDATE orders SET user_id = NULL, anonymized_at = ? WHERE user_id = ?', [Date.now(), row.id]);
      await t.run('DELETE FROM users WHERE id = ?', [row.id]);
    });
    for (const p of pub) if (p.room) events.emit({ t: 'public-wish-removed', id: p.id, room: p.room });
    events.emit({ t: 'kick-user', userId: row.id, code: 4002 });
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  return r;
}
