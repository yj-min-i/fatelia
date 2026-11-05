import { guestNameRouter } from './guestNames';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { config, aiConfigured, paymentStatus, oauthConfigured, ROOT } from './config';
import { openDb, Db } from './db';
import { attachUser, authRouter } from './auth';
import { oauthRouter } from './oauth';
import { libraryRouter } from './library';
import { aiRouter } from './ai';
import { billingRouter } from './billing';
import { adminRouter, devRouter } from './admin';
import { attachWorld } from './world';
import { createBroker, Broker } from './broker';
import { createEvents } from './events';
import { mailMode } from './mail';
import { csrfGuard, securityHeaders } from './security';
import { feedbackRouter } from './feedback';

export async function createServer(opts: { db?: Db; broker?: Broker; serveStatic?: boolean } = {}) {
  const db = opts.db ?? (await openDb());
  const broker = opts.broker ?? (await createBroker());
  const events = createEvents(broker);
  const app = express();
  app.set('trust proxy', config.isProd ? 1 : false);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '300kb' }));
  app.use(cookieParser());
  if (!config.portfolio) app.use(attachUser(db)); // 포트폴리오 모드에서는 세션을 읽지 않음
  app.use('/api', csrfGuard);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/feedback', feedbackRouter());
  /** 어떤 기능이 실제로 작동하고 어떤 기능이 설정이 필요한지 솔직하게 알려주는 엔드포인트 */
  app.get('/api/status', (_req, res) => {
    const pay = paymentStatus();
    const mm = mailMode();
    res.json({
      portfolio: config.portfolio,
      operator: config.operator,
      features: config.portfolio ? {
        portfolio: { ready: true, label: '포트폴리오 데모 모드 — 로그인·결제 없이 이용' },
        database: { ready: true, label: db.dialect === 'postgres' ? '데이터베이스: PostgreSQL' : '데이터베이스: SQLite' },
        world: { ready: true, label: broker.kind === 'redis' ? '실시간 공간: 다중 서버(Redis)' : '실시간 공간: 단일 서버(게스트 입장)' },
        ai: { ready: aiConfigured(), label: aiConfigured() ? `AI 상담 연결됨 (${config.ai.provider}) · 방문자당 하루 ${config.ai.guestDaily}회${config.ai.globalDaily ? ` · 전체 하루 ${config.ai.globalDaily}회` : ''}` : 'AI 상담 꺼짐(키 미설정)', provider: config.ai.provider },
      } : {
        auth: { ready: config.passwordLogin, label: '아이디·비밀번호 로그인' },
        kakao: { ready: oauthConfigured('kakao'), label: oauthConfigured('kakao') ? '카카오 로그인 연결됨' : '카카오 로그인 설정 필요' },
        google: { ready: oauthConfigured('google'), label: oauthConfigured('google') ? '구글 로그인 연결됨' : '구글 로그인 설정 필요' },
        apple: { ready: oauthConfigured('apple'), label: oauthConfigured('apple') ? '애플 로그인 연결됨' : '애플 로그인 설정 필요(선택 · Apple Developer 유료 멤버십)' },
        mail: { ready: mm !== 'disabled', label: mm === 'smtp' ? '메일 발송(SMTP) 연결됨' : mm === 'dev-outbox' ? '메일: 개발용 메일함(실제 발송 안 함)' : '메일 발송 설정 필요' },
        database: { ready: true, label: db.dialect === 'postgres' ? '데이터베이스: PostgreSQL' : '데이터베이스: SQLite' },
        world: { ready: true, label: broker.kind === 'redis' ? '실시간 공간: 다중 서버(Redis)' : '실시간 공간: 단일 서버' },
        ai: { ready: aiConfigured(), label: aiConfigured() ? `AI 상담 연결됨 (${config.ai.provider})` : 'AI 상담 설정 필요', provider: config.ai.provider },
        payment: { ready: pay.ready, mode: pay.mode, label: pay.label, detail: pay.detail },
      },
    });
  });
  if (config.portfolio) {
    // 계정·결제·관리 API를 열지 않는다. 화면이 모드를 알 수 있도록 /me·/providers만 응답.
    const off = express.Router();
    off.get('/me', (_req, res) => res.json({ user: null, portfolio: true }));
    off.get('/providers', (_req, res) => res.json({ password: false, google: false, kakao: false, apple: false, mail: false }));
    off.post('/logout', (_req, res) => res.json({ ok: true }));
    off.use((_req, res) => res.status(404).json({ error: 'portfolio', message: '포트폴리오 데모에서는 계정 기능을 쓰지 않아요.' }));
    app.use('/api/auth', off);
    app.use('/api/ai', aiRouter(db));
    app.use('/api/guest', guestNameRouter(db));
    app.use(['/api/library', '/api/billing', '/api/admin', '/api/dev'], (_req, res) => res.status(404).json({ error: 'portfolio', message: '포트폴리오 데모에서는 쓰지 않는 기능이에요.' }));
  } else {
    app.use('/api/auth/oauth', oauthRouter(db));
    app.use('/api/auth', authRouter(db, events));
    app.use('/api/library', libraryRouter(db, events));
    app.use('/api/ai', aiRouter(db));
    app.use('/api/billing', billingRouter(db));
    app.use('/api/admin', adminRouter(db, events));
    app.use('/api/dev', devRouter(db));
  }
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found', message: '존재하지 않는 API입니다.' }));

  const dist = path.join(ROOT, 'dist');
  if (opts.serveStatic !== false && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: '요청 형식이 올바르지 않습니다.' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: '요청이 너무 큽니다.' });
    console.error('[server] error', err?.message);
    res.status(500).json({ error: 'server_error', message: '서버 오류가 발생했습니다.' });
  });

  const server = http.createServer(app);
  const world = attachWorld(server, db, broker, events);
  return { app, server, db, world, broker };
}
