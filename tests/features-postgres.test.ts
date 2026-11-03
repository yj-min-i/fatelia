// 새 기능 통합 테스트 — PostgreSQL(PGlite)
process.env.TEST_DATABASE_URL = 'pglite';
await import('./features-suite');
export {};
