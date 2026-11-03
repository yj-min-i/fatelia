// 데이터베이스 계층 — SQLite(기본, 설치 불필요)와 PostgreSQL(운영 권장)을 같은 인터페이스로 지원.
//  · DATABASE_URL=postgres://...      → PostgreSQL (pg 드라이버)
//  · DATABASE_URL=pglite[:폴더]        → PGlite(WASM PostgreSQL, 로컬 시험·자동 테스트용)
//  · 그 외                              → SQLite 파일(DATABASE_PATH, 기본 data/fatelia.db)
// SQL은 `?` 자리표시자로 작성하고, PostgreSQL에서는 $1, $2 … 로 자동 변환한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config';

export type Param = string | number | null;
export interface Db {
  dialect: 'sqlite' | 'postgres';
  get<T = any>(sql: string, params?: Param[]): Promise<T | undefined>;
  all<T = any>(sql: string, params?: Param[]): Promise<T[]>;
  run(sql: string, params?: Param[]): Promise<{ changes: number }>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export type DB = Db;

export const newId = (prefix = '') => prefix + crypto.randomBytes(12).toString('base64url');

// ── 스키마 ─────────────────────────────────────────────
// SQLite는 이전 배포본(v1)과의 호환을 위해 단계별 마이그레이션, PostgreSQL은 최종 스키마로 시작.
const SQLITE_V1 = `
CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, nickname TEXT NOT NULL, avatar_color TEXT NOT NULL DEFAULT '#9274CF', created_at INTEGER NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE TABLE birth_profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data_json TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE entries (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('journal','wish','talisman','report','consultation','prayer')), title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', mood TEXT, data_json TEXT, visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')), room TEXT, client_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX idx_entries_user ON entries(user_id, kind, created_at);
CREATE UNIQUE INDEX idx_entries_client ON entries(user_id, client_id) WHERE client_id IS NOT NULL;
CREATE INDEX idx_entries_public ON entries(room, visibility, created_at);
CREATE TABLE conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, topic TEXT NOT NULL DEFAULT 'free', context_text TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('user','assistant')), content TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'done', created_at INTEGER NOT NULL);
CREATE INDEX idx_messages_conv ON messages(conversation_id, created_at);
CREATE TABLE ai_usage (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_id TEXT NOT NULL, order_name TEXT NOT NULL, amount INTEGER NOT NULL, credits INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','canceled','refunded')), mode TEXT NOT NULL, payment_key TEXT, method TEXT, failure_reason TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX idx_orders_user ON orders(user_id, created_at);
CREATE TABLE credit_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, delta INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX idx_ledger_ref ON credit_ledger(reason, ref) WHERE ref IS NOT NULL;
CREATE TABLE webhook_events (id TEXT PRIMARY KEY, received_at INTEGER NOT NULL);
CREATE TABLE blocks (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_user_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, blocked_user_id));
CREATE TABLE reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_user_id TEXT NOT NULL, room TEXT, reason TEXT NOT NULL, excerpt TEXT, created_at INTEGER NOT NULL);`;

// v2: 소셜 로그인·이메일·정지·신고 처리·결제기록 익명 보존
const SQLITE_V2 = `
CREATE TABLE users_new (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT, nickname TEXT NOT NULL, avatar_color TEXT NOT NULL DEFAULT '#9274CF', email TEXT UNIQUE, email_verified_at INTEGER, suspended_until INTEGER, suspend_reason TEXT, created_at INTEGER NOT NULL);
INSERT INTO users_new (id, username, password_hash, nickname, avatar_color, created_at) SELECT id, lower(username), password_hash, nickname, avatar_color, created_at FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;
CREATE TABLE orders_new (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, product_id TEXT NOT NULL, order_name TEXT NOT NULL, amount INTEGER NOT NULL, credits INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','canceled','refunded')), mode TEXT NOT NULL, payment_key TEXT, method TEXT, failure_reason TEXT, anonymized_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
INSERT INTO orders_new (id, user_id, product_id, order_name, amount, credits, status, mode, payment_key, method, failure_reason, created_at, updated_at) SELECT id, user_id, product_id, order_name, amount, credits, status, mode, payment_key, method, failure_reason, created_at, updated_at FROM orders;
DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;
CREATE INDEX idx_orders_user ON orders(user_id, created_at);
ALTER TABLE reports ADD COLUMN status TEXT NOT NULL DEFAULT 'open';
ALTER TABLE reports ADD COLUMN handled_by TEXT;
ALTER TABLE reports ADD COLUMN handled_at INTEGER;
ALTER TABLE reports ADD COLUMN note TEXT;
CREATE TABLE oauth_identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, email TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (provider, subject));
CREATE INDEX idx_oauth_user ON oauth_identities(user_id);
CREATE TABLE oauth_states (state TEXT PRIMARY KEY, provider TEXT NOT NULL, code_verifier TEXT NOT NULL, nonce TEXT NOT NULL, link_user_id TEXT, next_path TEXT, created_at INTEGER NOT NULL);
CREATE TABLE email_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose TEXT NOT NULL, email TEXT, expires_at INTEGER NOT NULL, used_at INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE mail_outbox (id TEXT PRIMARY KEY, to_addr TEXT NOT NULL, subject TEXT NOT NULL, body_text TEXT NOT NULL, created_at INTEGER NOT NULL);`;

const PG_V1 = `
CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT, nickname TEXT NOT NULL, avatar_color TEXT NOT NULL DEFAULT '#9274CF', email TEXT UNIQUE, email_verified_at BIGINT, suspended_until BIGINT, suspend_reason TEXT, created_at BIGINT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE TABLE birth_profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data_json TEXT NOT NULL, updated_at BIGINT NOT NULL);
CREATE TABLE entries (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('journal','wish','talisman','report','consultation','prayer')), title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', mood TEXT, data_json TEXT, visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')), room TEXT, client_id TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
CREATE INDEX idx_entries_user ON entries(user_id, kind, created_at);
CREATE UNIQUE INDEX idx_entries_client ON entries(user_id, client_id) WHERE client_id IS NOT NULL;
CREATE INDEX idx_entries_public ON entries(room, visibility, created_at);
CREATE TABLE conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, topic TEXT NOT NULL DEFAULT 'free', context_text TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('user','assistant')), content TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'done', created_at BIGINT NOT NULL);
CREATE INDEX idx_messages_conv ON messages(conversation_id, created_at);
CREATE TABLE ai_usage (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE orders (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, product_id TEXT NOT NULL, order_name TEXT NOT NULL, amount INTEGER NOT NULL, credits INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','canceled','refunded')), mode TEXT NOT NULL, payment_key TEXT, method TEXT, failure_reason TEXT, anonymized_at BIGINT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
CREATE INDEX idx_orders_user ON orders(user_id, created_at);
CREATE TABLE credit_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, delta INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT, created_at BIGINT NOT NULL);
CREATE UNIQUE INDEX idx_ledger_ref ON credit_ledger(reason, ref) WHERE ref IS NOT NULL;
CREATE TABLE webhook_events (id TEXT PRIMARY KEY, received_at BIGINT NOT NULL);
CREATE TABLE blocks (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_user_id TEXT NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (user_id, blocked_user_id));
CREATE TABLE reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_user_id TEXT NOT NULL, room TEXT, reason TEXT NOT NULL, excerpt TEXT, status TEXT NOT NULL DEFAULT 'open', handled_by TEXT, handled_at BIGINT, note TEXT, created_at BIGINT NOT NULL);
CREATE TABLE oauth_identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, email TEXT, created_at BIGINT NOT NULL, PRIMARY KEY (provider, subject));
CREATE INDEX idx_oauth_user ON oauth_identities(user_id);
CREATE TABLE oauth_states (state TEXT PRIMARY KEY, provider TEXT NOT NULL, code_verifier TEXT NOT NULL, nonce TEXT NOT NULL, link_user_id TEXT, next_path TEXT, created_at BIGINT NOT NULL);
CREATE TABLE email_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose TEXT NOT NULL, email TEXT, expires_at BIGINT NOT NULL, used_at BIGINT, created_at BIGINT NOT NULL);
CREATE TABLE mail_outbox (id TEXT PRIMARY KEY, to_addr TEXT NOT NULL, subject TEXT NOT NULL, body_text TEXT NOT NULL, created_at BIGINT NOT NULL);`;

// v3: 서비스 전체 하루 AI 사용량(비용 상한용)
const V3 = 'CREATE TABLE IF NOT EXISTS ai_global_usage (day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0);';
// v4: 로그인 없는 모드의 아바타 닉네임 보관(브라우저 토큰 해시와 묶음, 90일 미사용 시 해제)
const V4 = 'CREATE TABLE IF NOT EXISTS guest_names (name_key TEXT PRIMARY KEY, nickname TEXT NOT NULL, token_hash TEXT NOT NULL, created_at BIGINT NOT NULL, last_seen BIGINT NOT NULL); CREATE INDEX IF NOT EXISTS idx_guest_names_token ON guest_names(token_hash);';
export const SQLITE_MIGRATIONS = [SQLITE_V1, SQLITE_V2, V3, V4];
export const PG_MIGRATIONS = [PG_V1, '-- v2는 PostgreSQL 최초 스키마에 포함됨', V3, V4];

// ── SQLite ─────────────────────────────────────────────
async function openSqlite(file: string): Promise<Db> {
  const { DatabaseSync } = await import('node:sqlite');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  raw.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const current = ((raw.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as any)?.v ?? 0) as number;
  raw.exec('PRAGMA foreign_keys = OFF');
  for (let i = current; i < SQLITE_MIGRATIONS.length; i++) {
    raw.exec('BEGIN');
    try {
      raw.exec(SQLITE_MIGRATIONS[i]);
      raw.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(i + 1, Date.now());
      raw.exec('COMMIT');
    } catch (e) { raw.exec('ROLLBACK'); throw e; }
  }
  raw.exec('PRAGMA foreign_keys = ON');

  const exec = {
    get: (sql: string, p: Param[] = []) => raw.prepare(sql).get(...p) as any,
    all: (sql: string, p: Param[] = []) => raw.prepare(sql).all(...p) as any[],
    run: (sql: string, p: Param[] = []) => ({ changes: Number(raw.prepare(sql).run(...p).changes) }),
  };
  // 비동기 처리 중 다른 요청의 쿼리가 트랜잭션에 섞이지 않도록 단일 큐로 직렬화
  let chain: Promise<unknown> = Promise.resolve();
  const lock = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const run = chain.then(fn);
    chain = run.catch(() => undefined);
    return run;
  };
  const txDb: Db = {
    dialect: 'sqlite',
    get: async (s, p) => exec.get(s, p), all: async (s, p) => exec.all(s, p), run: async (s, p) => exec.run(s, p),
    tx: (fn) => fn(txDb), close: async () => undefined,
  };
  return {
    dialect: 'sqlite',
    get: (s, p) => lock(() => exec.get(s, p)),
    all: (s, p) => lock(() => exec.all(s, p)),
    run: (s, p) => lock(() => exec.run(s, p)),
    tx: (fn) => lock(async () => {
      raw.exec('BEGIN IMMEDIATE');
      try { const r = await fn(txDb); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; }
    }),
    close: async () => { await chain; raw.close(); },
  };
}

// ── PostgreSQL ─────────────────────────────────────────
export function toPg(sql: string) {
  let n = 0, out = '', q: string | null = null;
  for (const ch of sql) {
    if (q) { out += ch; if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; out += ch; continue; }
    out += ch === '?' ? `$${++n}` : ch;
  }
  return out;
}

interface PgLike { query(sql: string, params?: any[]): Promise<{ rows: any[]; rowCount?: number | null; affectedRows?: number }> }

async function migratePg(q: (s: string, p?: any[]) => Promise<any>, execMany: (s: string) => Promise<void>) {
  await q('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at BIGINT NOT NULL)');
  const cur = Number((await q('SELECT MAX(version) AS v FROM schema_migrations')).rows[0]?.v ?? 0);
  if (cur === 0) {
    await execMany('BEGIN');
    try {
      await execMany(PG_V1);
      for (let v = 1; v <= 2; v++) await q('INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2)', [v, Date.now()]);
      await execMany('COMMIT');
    } catch (e) { await execMany('ROLLBACK'); throw e; }
  }
  // v3부터는 순서대로 하나씩 적용
  const done = Math.max(cur, 2);
  for (let i = done; i < PG_MIGRATIONS.length; i++) {
    await execMany('BEGIN');
    try {
      await execMany(PG_MIGRATIONS[i]);
      await q('INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2)', [i + 1, Date.now()]);
      await execMany('COMMIT');
    } catch (e) { await execMany('ROLLBACK'); throw e; }
  }
}

function pgDb(querier: PgLike, withClient: <T>(fn: (c: PgLike) => Promise<T>) => Promise<T>, close: () => Promise<void>): Db {
  const wrap = (c: PgLike): Omit<Db, 'tx' | 'close'> => ({
    dialect: 'postgres',
    get: async (s, p = []) => (await c.query(toPg(s), p)).rows[0],
    all: async (s, p = []) => (await c.query(toPg(s), p)).rows,
    run: async (s, p = []) => { const r = await c.query(toPg(s), p); return { changes: Number(r.rowCount ?? r.affectedRows ?? 0) }; },
  });
  const base = wrap(querier);
  return {
    ...base,
    dialect: 'postgres',
    tx: (fn) => withClient(async (c) => {
      await c.query('BEGIN');
      const inner: Db = { ...wrap(c), dialect: 'postgres', tx: (f) => f(inner), close: async () => undefined };
      try { const r = await fn(inner); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; }
    }),
    close,
  };
}

async function openPg(url: string): Promise<Db> {
  const pg = (await import('pg')).default;
  pg.types.setTypeParser(20, (v: string) => Number(v)); // BIGINT → number
  pg.types.setTypeParser(1700, (v: string) => Number(v)); // NUMERIC(SUM) → number
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX || 10), ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined });
  await migratePg((s, p) => pool.query(s, p), async (s) => { await pool.query(s); });
  return pgDb(pool as any, async (fn) => { const c = await pool.connect(); try { return await fn(c as any); } finally { c.release(); } }, () => pool.end());
}

async function openPglite(dir?: string): Promise<Db> {
  const mod = await import('@electric-sql/pglite');
  const lite = new mod.PGlite(dir || undefined, { parsers: { 20: (v: string) => Number(v), 1700: (v: string) => Number(v) } } as any);
  await migratePg((s, p) => lite.query(s, p), async (s) => { await lite.exec(s); });
  // PGlite는 단일 연결이므로 모든 쿼리를 큐로 직렬화(트랜잭션 내부 쿼리만 직접 실행)
  let chain: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(fn: () => Promise<T>): Promise<T> => { const r = chain.then(fn); chain = r.catch(() => undefined); return r; };
  const direct: PgLike = { query: (s, p) => lite.query(s, p) as any };
  const queued: PgLike = { query: (s, p) => enqueue(() => lite.query(s, p) as any) };
  return pgDb(queued, (fn) => enqueue(() => fn(direct)), () => lite.close());
}

export async function openDb(url = config.databaseUrl, file = config.dbPath): Promise<Db> {
  if (url && /^postgres(ql)?:\/\//.test(url)) return openPg(url);
  if (url && url.startsWith('pglite')) return openPglite(url.split(':')[1]);
  return openSqlite(file);
}

/** 문자열 수치를 숫자로 (집계 결과 등) */
export const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
