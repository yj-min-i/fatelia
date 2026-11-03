// 서버 통합 테스트 — PostgreSQL(PGlite: WASM으로 실행되는 실제 PostgreSQL 엔진)
process.env.TEST_DATABASE_URL = 'pglite';
await import('./server-suite');
export {};
