import { createServer } from './app';
import { config, aiConfigured, paymentStatus, oauthConfigured } from './config';
import { maskSecret } from './security';
import { mailMode } from './mail';

const { server, world, db, broker } = await createServer();

server.listen(config.port, () => {
  const pay = paymentStatus();
  const social = (['kakao', 'google', 'apple'] as const).map((p) => `${p}:${oauthConfigured(p) ? '연결' : '미설정'}`).join(' ');
  console.log(`\n✧ FATELIA 서버 실행 중 → http://localhost:${config.port}`);
  console.log(`  · DB: ${db.dialect === 'postgres' ? 'PostgreSQL' : `SQLite (${config.dbPath})`} · 실시간: ${broker.kind === 'redis' ? 'Redis(다중 서버)' : '단일 서버'} · 노드 ${world.node}`);
  if (config.portfolio) console.log(`  · 모드: 포트폴리오 데모 — 로그인·결제 없음, 게스트 AI 방문자당 하루 ${config.ai.guestDaily}회${config.ai.globalDaily ? ` · 전체 하루 ${config.ai.globalDaily}회` : ''}`);
  else console.log(`  · 로그인: 아이디/비밀번호 ${config.passwordLogin ? '사용' : '끔'} · 소셜 ${social}`);
  if (!config.portfolio) console.log(`  · 메일: ${mailMode() === 'smtp' ? 'SMTP 발송' : mailMode() === 'dev-outbox' ? '개발용 메일함(/dev/mailbox, 실제 발송 안 함)' : '설정 필요'}`);
  console.log(`  · AI 상담: ${aiConfigured() ? `연결됨 (${config.ai.provider}, 모델 ${config.ai.model}, 키 ${maskSecret(config.ai.apiKey)})` : '설정 필요 (.env의 AI_PROVIDER/AI_API_KEY/AI_MODEL)'}`);
  if (!config.portfolio) console.log(`  · 결제: ${pay.label}${pay.ready ? '' : ` — ${pay.detail}`}`);
  if (!config.isProd) console.log('  · 개발 모드: 화면은 http://localhost:5173 (npm run dev) 에서 확인하세요.\n');
});

async function shutdown() {
  setTimeout(() => process.exit(0), 4000).unref();
  await world.close().catch(() => {});
  server.close(async () => { await db.close().catch(() => {}); await broker.close().catch(() => {}); process.exit(0); });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
