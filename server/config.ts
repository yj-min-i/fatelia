import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';

const env = process.env;
const bool = (v: string | undefined, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase()));
const int = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) ? parseInt(v, 10) : d);

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

export type PaymentMode = 'disabled' | 'mock' | 'toss';
export type AiProvider = 'none' | 'openai_compatible' | 'openai_responses' | 'anthropic';

const isProd = env.NODE_ENV === 'production';
/** 포트폴리오 모드: 계정·결제 없이 누구나 둘러보는 공개 데모. 계정·결제 API는 열리지 않는다. */
const portfolio = bool(env.PORTFOLIO_MODE, false);
let paymentMode = (env.PAYMENT_MODE || 'disabled') as PaymentMode;
if (!['disabled', 'mock', 'toss'].includes(paymentMode)) paymentMode = 'disabled';
if (portfolio) paymentMode = 'disabled';
const mockBlockedInProd = paymentMode === 'mock' && isProd;
if (mockBlockedInProd) paymentMode = 'disabled'; // 운영 환경에서 모의 결제 금지

const tossSecret = env.TOSS_SECRET_KEY || '';
const tossClient = env.TOSS_CLIENT_KEY || '';
// v0.5.2의 FATELIA_AI_KEY / FATELIA_AI_MODEL 설정도 그대로 인식(OpenAI Responses API)
const legacyAiKey = env.FATELIA_AI_KEY || env.ARUSAEUM_AI_KEY || '';
const aiProvider = (env.AI_PROVIDER || (legacyAiKey ? 'openai_responses' : 'none')) as AiProvider;

export const config = {
  isProd,
  portfolio,
  /** 처리방침·안내 화면에 표시할 운영자 정보(직접 입력한 값만 표시, 비우면 "미설정"으로 경고) */
  operator: { name: env.OPERATOR_NAME || '', contact: env.OPERATOR_CONTACT || '' },
  port: int(env.PORT, 8787),
  publicOrigin: (env.PUBLIC_ORIGIN || 'http://localhost:5173').replace(/\/$/, ''),
  allowedOrigins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:8787,http://127.0.0.1:5173,http://127.0.0.1:8787').split(',').map((s) => s.trim()).filter(Boolean),
  databaseUrl: env.DATABASE_URL || '',
  dbPath: env.DATABASE_PATH ? path.resolve(ROOT, env.DATABASE_PATH) : path.join(ROOT, 'data', 'fatelia.db'),
  redisUrl: env.REDIS_URL || '',
  nodeId: env.NODE_ID || `node-${process.pid}`,
  sessionDays: int(env.SESSION_DAYS, 14),
  cookieSecure: bool(env.COOKIE_SECURE, isProd),
  signupPerHour: int(env.RATE_LIMIT_SIGNUP_PER_HOUR, 10),
  loginPer15Min: int(env.RATE_LIMIT_LOGIN_PER_15MIN, 20),
  adminUsernames: (env.ADMIN_USERNAMES || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  passwordLogin: bool(env.PASSWORD_LOGIN, true),

  oauth: {
    google: { clientId: env.GOOGLE_CLIENT_ID || '', clientSecret: env.GOOGLE_CLIENT_SECRET || '',
      authUrl: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
      userinfoUrl: env.GOOGLE_USERINFO_URL || 'https://openidconnect.googleapis.com/v1/userinfo' },
    kakao: { clientId: env.KAKAO_REST_API_KEY || '', clientSecret: env.KAKAO_CLIENT_SECRET || '',
      authUrl: env.KAKAO_AUTH_URL || 'https://kauth.kakao.com/oauth/authorize', tokenUrl: env.KAKAO_TOKEN_URL || 'https://kauth.kakao.com/oauth/token',
      userinfoUrl: env.KAKAO_USERINFO_URL || 'https://kapi.kakao.com/v2/user/me' },
    apple: { clientId: env.APPLE_SERVICES_ID || '', teamId: env.APPLE_TEAM_ID || '', keyId: env.APPLE_KEY_ID || '',
      privateKey: (env.APPLE_PRIVATE_KEY || (env.APPLE_PRIVATE_KEY_PATH && fs.existsSync(env.APPLE_PRIVATE_KEY_PATH) ? fs.readFileSync(env.APPLE_PRIVATE_KEY_PATH, 'utf8') : '')).replace(/\\n/g, '\n'),
      authUrl: env.APPLE_AUTH_URL || 'https://appleid.apple.com/auth/authorize', tokenUrl: env.APPLE_TOKEN_URL || 'https://appleid.apple.com/auth/token',
      issuer: env.APPLE_ISSUER || 'https://appleid.apple.com', jwksUrl: env.APPLE_JWKS_URL || 'https://appleid.apple.com/auth/keys' },
  },

  mail: {
    smtpUrl: env.SMTP_URL || '',
    from: env.MAIL_FROM || 'FATELIA <no-reply@localhost>',
  },

  ai: {
    provider: aiProvider,
    baseUrl: (env.AI_BASE_URL || (aiProvider === 'openai_responses' ? 'https://api.openai.com/v1' : '')).replace(/\/$/, ''),
    apiKey: env.AI_API_KEY || legacyAiKey,
    model: env.AI_MODEL || env.FATELIA_AI_MODEL || '',
    maxTokens: int(env.AI_MAX_TOKENS, 1200),
    reportMaxTokens: int(env.AI_REPORT_MAX_TOKENS, 3000),
    dailyFreeMessages: int(env.AI_DAILY_FREE_MESSAGES, 10),
    reportCost: int(env.AI_REPORT_COST, 3),
    requireCredits: bool(env.AI_REQUIRE_CREDITS, false),
    timeoutMs: int(env.AI_TIMEOUT_MS, 90000),
    /** 포트폴리오 모드: 방문자(접속 IP 기준) 1명당 하루 AI 사용 횟수 */
    guestDaily: int(env.AI_GUEST_DAILY, 5),
    guestPerMinute: int(env.AI_GUEST_PER_MINUTE, 8),
    /** 서비스 전체 하루 AI 사용 상한(비용 보호). 0이면 제한 없음. 포트폴리오 모드 기본 100 */
    globalDaily: int(env.AI_GLOBAL_DAILY_LIMIT, portfolio ? 100 : 0),
  },

  payment: {
    mode: paymentMode,
    tossClientKey: tossClient,
    tossSecretKey: tossSecret,
    tossApiBase: (env.TOSS_API_BASE || 'https://api.tosspayments.com').replace(/\/$/, ''),
    allowLive: bool(env.TOSS_ALLOW_LIVE, false),
    keyKind: tossSecret.startsWith('live_') ? 'live' : tossSecret.startsWith('test_') ? 'test' : 'unknown',
  },

  world: {
    roomCapacity: int(env.WORLD_ROOM_CAPACITY, 30),
    maxSpeed: 7,
  },
};

export function aiConfigured() {
  const a = config.ai;
  if (a.provider === 'none') return false;
  if (!a.apiKey || !a.model) return false;
  if ((a.provider === 'openai_compatible' || a.provider === 'openai_responses') && !a.baseUrl) return false;
  return true;
}

export type OAuthProvider = 'google' | 'kakao' | 'apple';
export function oauthConfigured(p: OAuthProvider) {
  const o = config.oauth;
  if (p === 'google') return !!(o.google.clientId && o.google.clientSecret);
  if (p === 'kakao') return !!o.kakao.clientId;
  return !!(o.apple.clientId && o.apple.teamId && o.apple.keyId && o.apple.privateKey);
}

export function paymentStatus() {
  const p = config.payment;
  if (p.mode === 'disabled') return { mode: 'disabled' as const, ready: false, label: '결제 비활성화', detail: mockBlockedInProd ? '운영 모드(NODE_ENV=production)에서는 모의 결제(PAYMENT_MODE=mock)가 자동으로 꺼집니다. 토스페이먼츠 키를 설정하세요.' : 'PAYMENT_MODE가 설정되지 않았습니다. README의 결제 설정을 참고하세요.' };
  if (p.mode === 'mock') return { mode: 'mock' as const, ready: true, label: '모의 결제(개발용)', detail: '실제 돈이 이동하지 않는 개발용 모의 결제입니다. 운영 환경(NODE_ENV=production)에서는 자동으로 꺼집니다.' };
  if (!p.tossClientKey || !p.tossSecretKey) return { mode: 'toss' as const, ready: false, label: '토스페이먼츠 키 필요', detail: 'TOSS_CLIENT_KEY와 TOSS_SECRET_KEY를 .env에 설정해야 합니다.' };
  if (p.keyKind === 'live' && !p.allowLive) return { mode: 'toss' as const, ready: false, label: '실결제 키 차단됨', detail: '라이브 키가 감지되었지만 TOSS_ALLOW_LIVE=true가 아닙니다. 사업자 등록·약관·환불정책 준비 후에만 켜세요.' };
  const clientKind = p.tossClientKey.startsWith('live_') ? 'live' : p.tossClientKey.startsWith('test_') ? 'test' : 'unknown';
  if (clientKind !== p.keyKind) return { mode: 'toss' as const, ready: false, label: '키 종류 불일치', detail: '클라이언트 키와 시크릿 키의 test/live 종류가 다릅니다.' };
  return { mode: 'toss' as const, ready: true, label: p.keyKind === 'live' ? '토스페이먼츠 실결제' : '토스페이먼츠 테스트 결제', detail: p.keyKind === 'live' ? '실제 결제가 이루어집니다.' : '토스페이먼츠 테스트 키 — 실제 돈은 청구되지 않습니다.' };
}

export interface Product { id: string; name: string; description: string; amount: number; credits: number; priceIsPlaceholder: boolean }

export function loadProducts(): Product[] {
  const file = env.PRODUCTS_FILE ? path.resolve(ROOT, env.PRODUCTS_FILE) : path.join(ROOT, 'server', 'products.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return data.products.filter((p: Product) => Number.isInteger(p.amount) && p.amount > 0 && Number.isInteger(p.credits) && p.credits > 0);
}
