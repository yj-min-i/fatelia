// 소셜 로그인 — 카카오(OAuth 2.0), 구글(OpenID Connect + PKCE), 애플(Sign in with Apple, form_post).
// 공통 흐름: /start → 공급자 동의 화면 → /callback → 토큰 교환(서버↔공급자 직접 TLS) → 신원 확인 → 로그인/가입/계정 연결.
// state·nonce·PKCE 검증값은 DB(oauth_states)에 10분간 보관 → 여러 서버에서도 동작.
import express, { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import type { Db } from './db';
import { newId } from './db';
import { config, oauthConfigured, OAuthProvider } from './config';
import { requireAuth, issueSession, validNickname } from './auth';
import { cleanText, rateLimiter } from './security';

const PROVIDERS: OAuthProvider[] = ['google', 'kakao', 'apple'];
const LABEL: Record<OAuthProvider, string> = { google: '구글', kakao: '카카오', apple: '애플' };
const b64url = (b: Buffer) => b.toString('base64url');
const redirectUri = (p: OAuthProvider) => `${config.publicOrigin}/api/auth/oauth/${p}/callback`;
const safeNext = (n: unknown) => (typeof n === 'string' && /^\/(?!\/)[\w\-./?=&%#]*$/.test(n) ? n.slice(0, 200) : '/');

export function decodeJwt(token: string): { header: any; payload: any } {
  const [h, p] = String(token).split('.');
  if (!h || !p) throw new Error('잘못된 토큰 형식');
  return { header: JSON.parse(Buffer.from(h, 'base64url').toString()), payload: JSON.parse(Buffer.from(p, 'base64url').toString()) };
}

/** 애플 토큰 요청용 client_secret(ES256 JWT, 5분 유효) */
export function appleClientSecret(now = Math.floor(Date.now() / 1000)) {
  const a = config.oauth.apple;
  const header = b64url(Buffer.from(JSON.stringify({ alg: 'ES256', kid: a.keyId })));
  const payload = b64url(Buffer.from(JSON.stringify({ iss: a.teamId, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: a.clientId })));
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), { key: a.privateKey, dsaEncoding: 'ieee-p1363' });
  return `${header}.${payload}.${b64url(sig)}`;
}

async function postForm(url: string, form: Record<string, string>) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8', accept: 'application/json' }, body: new URLSearchParams(form).toString(), signal: AbortSignal.timeout(15000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`토큰 교환 실패(${r.status}): ${j.error_description || j.error || ''}`.slice(0, 200));
  return j;
}
async function getJson(url: string, accessToken: string) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`사용자 정보 조회 실패(${r.status})`);
  return j;
}

function checkIdToken(idToken: string, opts: { aud: string; issuers: string[]; nonce?: string }) {
  // 토큰 엔드포인트에서 TLS로 직접 받은 ID 토큰이므로 서명 대신 핵심 클레임을 검증(OIDC Core 3.1.3.7)
  const { payload } = decodeJwt(idToken);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(opts.aud)) throw new Error('ID 토큰 대상(aud) 불일치');
  if (!opts.issuers.includes(payload.iss)) throw new Error('ID 토큰 발급자(iss) 불일치');
  if (!payload.exp || payload.exp * 1000 < Date.now() - 60000) throw new Error('ID 토큰 만료');
  if (opts.nonce && payload.nonce !== opts.nonce) throw new Error('nonce 불일치');
  return payload;
}

interface Identity { subject: string; email: string | null; emailVerified: boolean; nickname: string | null }

async function exchange(p: OAuthProvider, code: string, st: any, extra: { appleUser?: string }): Promise<Identity> {
  const o = config.oauth;
  if (p === 'google') {
    const tok = await postForm(o.google.tokenUrl, { code, client_id: o.google.clientId, client_secret: o.google.clientSecret, redirect_uri: redirectUri(p), grant_type: 'authorization_code', code_verifier: st.code_verifier });
    const claims = checkIdToken(tok.id_token, { aud: o.google.clientId, issuers: ['https://accounts.google.com', 'accounts.google.com', ...(process.env.GOOGLE_ISSUER ? [process.env.GOOGLE_ISSUER] : [])], nonce: st.nonce });
    const info = await getJson(o.google.userinfoUrl, tok.access_token);
    if (info.sub !== claims.sub) throw new Error('사용자 정보 불일치');
    return { subject: String(claims.sub), email: info.email || null, emailVerified: info.email_verified === true, nickname: info.name || info.given_name || null };
  }
  if (p === 'kakao') {
    const form: Record<string, string> = { grant_type: 'authorization_code', client_id: o.kakao.clientId, redirect_uri: redirectUri(p), code };
    if (o.kakao.clientSecret) form.client_secret = o.kakao.clientSecret;
    const tok = await postForm(o.kakao.tokenUrl, form);
    const info = await getJson(o.kakao.userinfoUrl, tok.access_token);
    const acc = info.kakao_account || {};
    return { subject: String(info.id), email: acc.email || null, emailVerified: acc.is_email_valid === true && acc.is_email_verified === true, nickname: acc.profile?.nickname || info.properties?.nickname || null };
  }
  // apple
  const tok = await postForm(o.apple.tokenUrl, { client_id: o.apple.clientId, client_secret: appleClientSecret(), code, grant_type: 'authorization_code', redirect_uri: redirectUri(p) });
  const claims = checkIdToken(tok.id_token, { aud: o.apple.clientId, issuers: [o.apple.issuer], nonce: st.nonce });
  let nickname: string | null = null;
  try { const u = extra.appleUser ? JSON.parse(extra.appleUser) : null; nickname = [u?.name?.lastName, u?.name?.firstName].filter(Boolean).join('') || null; } catch { /* 이름은 최초 1회만 전달됨 */ }
  return { subject: String(claims.sub), email: claims.email || null, emailVerified: claims.email_verified === true || claims.email_verified === 'true', nickname };
}

async function uniqueUsername(db: Db, p: OAuthProvider) {
  for (let i = 0; i < 10; i++) {
    const u = `${p[0]}_${crypto.randomBytes(4).toString('hex')}`;
    if (!(await db.get('SELECT 1 FROM users WHERE username = ?', [u]))) return u;
  }
  throw new Error('아이디 생성 실패');
}

export function oauthRouter(db: Db) {
  const r = Router();
  const limiter = rateLimiter({ windowMs: 10 * 60000, max: 40, key: (req) => `oauth:${req.ip}` });

  r.get('/:provider/start', limiter, async (req, res) => {
    const p = req.params.provider as OAuthProvider;
    if (!PROVIDERS.includes(p)) return res.status(404).end();
    if (!oauthConfigured(p)) return res.redirect(`/login?error=${encodeURIComponent(`${LABEL[p]} 로그인이 아직 설정되지 않았습니다(운영자 설정 필요).`)}`);
    const linking = req.query.link === '1';
    if (linking && !req.user) return res.redirect('/login?next=/settings');
    const state = b64url(crypto.randomBytes(24)), nonce = b64url(crypto.randomBytes(16)), verifier = b64url(crypto.randomBytes(32));
    await db.run('DELETE FROM oauth_states WHERE created_at < ?', [Date.now() - 10 * 60000]);
    await db.run('INSERT INTO oauth_states (state, provider, code_verifier, nonce, link_user_id, next_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [state, p, verifier, nonce, linking ? req.user!.id : null, safeNext(req.query.next), Date.now()]);
    const o = config.oauth;
    let url: URL;
    if (p === 'google') {
      url = new URL(o.google.authUrl);
      const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      Object.entries({ client_id: o.google.clientId, redirect_uri: redirectUri(p), response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' }).forEach(([k, v]) => url.searchParams.set(k, v));
    } else if (p === 'kakao') {
      url = new URL(o.kakao.authUrl);
      Object.entries({ client_id: o.kakao.clientId, redirect_uri: redirectUri(p), response_type: 'code', state }).forEach(([k, v]) => url.searchParams.set(k, v));
    } else {
      url = new URL(o.apple.authUrl);
      Object.entries({ client_id: o.apple.clientId, redirect_uri: redirectUri(p), response_type: 'code', response_mode: 'form_post', scope: 'name email', state, nonce }).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    res.redirect(url.toString());
  });

  const callback = async (req: Request, res: Response) => {
    const p = req.params.provider as OAuthProvider;
    const q: any = req.method === 'POST' ? req.body : req.query;
    const fail = (msg: string, next = '/login') => res.redirect(303, `${next}${next.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
    if (!PROVIDERS.includes(p) || !oauthConfigured(p)) return fail('지원하지 않는 로그인 방식입니다.');
    if (q.error) return fail(q.error === 'access_denied' || q.error === 'user_cancelled_authorize' || q.error === 'user_cancelled' ? `${LABEL[p]} 로그인을 취소했어요.` : `${LABEL[p]} 로그인 오류: ${cleanText(q.error_description || q.error, 100)}`);
    const st: any = await db.get('SELECT * FROM oauth_states WHERE state = ? AND provider = ?', [String(q.state || ''), p]);
    if (!st || Number(st.created_at) < Date.now() - 10 * 60000) return fail('로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.');
    await db.run('DELETE FROM oauth_states WHERE state = ?', [st.state]); // 1회용
    const back = st.link_user_id ? '/settings' : '/login';
    let id: Identity;
    try { id = await exchange(p, String(q.code || ''), st, { appleUser: typeof q.user === 'string' ? q.user : undefined }); }
    catch (e: any) { console.error(`[oauth:${p}]`, e?.message); return fail(`${LABEL[p]} 로그인 확인에 실패했어요. 잠시 후 다시 시도해 주세요.`, back); }

    const existing: any = await db.get('SELECT * FROM oauth_identities WHERE provider = ? AND subject = ?', [p, id.subject]);
    if (st.link_user_id) { // 계정 연결
      if (existing && existing.user_id !== st.link_user_id) return fail(`이 ${LABEL[p]} 계정은 이미 다른 페이텔리아 계정에 연결되어 있어요.`, '/settings');
      if (!existing) await db.run('INSERT INTO oauth_identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)', [p, id.subject, st.link_user_id, id.email, Date.now()]);
      return res.redirect(303, `/settings?linked=${p}`);
    }
    let userId: string;
    let isNew = false;
    if (existing) userId = existing.user_id;
    else {
      // 새 계정: 같은 이메일의 기존 계정이 있어도 자동 병합하지 않음(계정 탈취 방지) — 로그인 후 설정에서 직접 연결
      userId = newId('u_');
      isNew = true;
      const nick = cleanText(id.nickname || '', 30);
      const nickname = validNickname(nick) ? nick : `여행자${crypto.randomInt(1000, 9999)}`;
      const emailFree = id.email && id.emailVerified && !(await db.get('SELECT 1 FROM users WHERE email = ?', [id.email.toLowerCase()]));
      await db.tx(async (t) => {
        await t.run('INSERT INTO users (id, username, password_hash, nickname, email, email_verified_at, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)',
          [userId, await uniqueUsername(t, p), nickname, emailFree ? id.email!.toLowerCase() : null, emailFree ? Date.now() : null, Date.now()]);
        await t.run('INSERT INTO oauth_identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)', [p, id.subject, userId, id.email, Date.now()]);
      });
    }
    await issueSession(db, res, userId);
    const next = st.next_path || '/';
    res.redirect(303, isNew ? `/welcome?next=${encodeURIComponent(next)}&via=${p}` : next);
  };
  r.get('/:provider/callback', limiter, callback);
  r.post('/:provider/callback', limiter, express.urlencoded({ extended: false, limit: '20kb' }), callback);

  r.delete('/:provider', requireAuth, async (req, res) => {
    const p = req.params.provider as OAuthProvider;
    const u: any = await db.get('SELECT password_hash FROM users WHERE id = ?', [req.user!.id]);
    const n = Number((await db.get<any>('SELECT COUNT(*) AS n FROM oauth_identities WHERE user_id = ?', [req.user!.id]))?.n ?? 0);
    if (!u.password_hash && n <= 1) return res.status(400).json({ error: 'last_login', message: '마지막 로그인 수단은 해제할 수 없어요. 비밀번호를 먼저 설정하거나 다른 소셜 계정을 연결해 주세요.' });
    await db.run('DELETE FROM oauth_identities WHERE user_id = ? AND provider = ?', [req.user!.id, p]);
    res.json({ ok: true });
  });
  return r;
}
