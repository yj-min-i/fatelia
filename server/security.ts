import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config';

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** 비밀번호 해시: scrypt$N$r$p$salt$hash (원문은 저장하지 않음) */
export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, N, r, p, saltB64, hashB64] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const got = await scrypt(pw, Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(expected, got);
}

export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** 간단한 메모리 기반 요청 제한(단일 서버용). 다중 서버라면 Redis 등 공유 저장소로 교체 */
export function rateLimiter(opts: { windowMs: number; max: number; key?: (req: Request) => string; message?: string }) {
  const hits = new Map<string, { n: number; reset: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, 60000).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const k = (opts.key ? opts.key(req) : req.ip) || 'anon';
    const now = Date.now();
    const h = hits.get(k);
    if (!h || h.reset < now) { hits.set(k, { n: 1, reset: now + opts.windowMs }); return next(); }
    h.n++;
    if (h.n > opts.max) {
      res.setHeader('Retry-After', Math.ceil((h.reset - now) / 1000));
      return res.status(429).json({ error: 'rate_limited', message: opts.message || '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
    }
    next();
  };
}

/**
 * CSRF 방어: 상태를 바꾸는 요청은 (1) 커스텀 헤더 X-Fatelia-Request 필수(일반 HTML 폼은 설정 불가),
 * (2) Origin 헤더가 있으면 허용 목록과 일치해야 함. 세션 쿠키는 SameSite=Lax.
 */
export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.originalUrl.startsWith('/api/billing/webhook/')) return next();
  if (/^\/api\/auth\/oauth\/[a-z]+\/callback/.test(req.originalUrl)) return next(); // 애플 form_post: state 값으로 검증
  const origin = req.get('origin');
  if (origin && !config.allowedOrigins.includes(origin) && origin !== config.publicOrigin) {
    return res.status(403).json({ error: 'bad_origin', message: '허용되지 않은 출처의 요청입니다.' });
  }
  if (req.get('x-fatelia-request') !== '1') return res.status(403).json({ error: 'csrf', message: '잘못된 요청 형식입니다.' });
  next();
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (config.isProd) {
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval' https://js.tosspayments.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' data: blob: wss: ws: https://*.tosspayments.com",
      "frame-src https://*.tosspayments.com",
      "worker-src 'self' blob:",
    ].join('; '));
  }
  next();
}

/** 제어문자 제거 + 길이 제한 */
export function cleanText(v: unknown, max: number) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

/** 로그에 남길 때 민감정보 마스킹 */
export function maskSecret(s: string) {
  if (!s) return '';
  return s.length <= 8 ? '****' : s.slice(0, 5) + '…' + s.slice(-2);
}
