// FATELIA 포트폴리오 모드 브라우저 E2E — 로그인·결제 없이 모든 기능을 둘러보는 데모 구성 검증
//  - 빌드된 앱(dist)을 PORTFOLIO_MODE=true, 임시 DB·포트의 실제 서버로 띄우고 Playwright(Chromium)로 조작한다.
//  - AI 공급자는 이 스크립트 안의 테스트 더블(OpenAI 호환 스트리밍 흉내)로 대체한다. 실제 AI 연동 검증이 아님.
//  - GPU 없는 검증 환경을 위해 '동작 줄이기' + 저화질로 실행한다(run-e2e.mjs와 같은 이유).
// 사용법: npm run build && npm run test:e2e:portfolio
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { chromium } = pw.default || pw;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SHOTS = path.join(ROOT, 'test-results', 'e2e-portfolio');
fs.mkdirSync(SHOTS, { recursive: true });
if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) { console.error('dist가 없습니다. 먼저 npm run build 를 실행하세요.'); process.exit(1); }

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`); };

let aiCalls = 0;
const fakeAi = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    aiCalls++;
    const j = JSON.parse(body || '{}');
    const hasCtx = (j.messages?.[0]?.content || '').includes('리포트 요약');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const c of ['[테스트 더블 응답] ', '체험판 안내자가 ', `답했어요${hasCtx ? '(리포트 요약 포함)' : ''}.`]) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
      await new Promise((r) => setTimeout(r, 50));
    }
    res.end('data: [DONE]\n\n');
  });
}).listen(0);
await new Promise((r) => fakeAi.once('listening', r));

const port = 19000 + Math.floor(Math.random() * 900);
const dbFile = path.join(os.tmpdir(), `fatelia-pf-e2e-${Date.now()}.db`);
const origin = `http://localhost:${port}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'server/index.ts'], {
  cwd: ROOT,
  env: {
    ...process.env, NODE_ENV: 'test', PORT: String(port), DATABASE_PATH: dbFile, PUBLIC_ORIGIN: origin, ALLOWED_ORIGINS: origin,
    PORTFOLIO_MODE: 'true', PAYMENT_MODE: 'mock', AI_PROVIDER: 'openai_compatible', AI_BASE_URL: `http://127.0.0.1:${fakeAi.address().port}`, AI_API_KEY: 'e2e', AI_MODEL: 'e2e-double',
    AI_GUEST_DAILY: '20', OPERATOR_NAME: 'E2E 운영자', OPERATOR_CONTACT: 'e2e@example.com',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stderr.on('data', (d) => process.env.E2E_VERBOSE && process.stderr.write(d));
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server start timeout')), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('서버 실행 중')) { clearTimeout(t); resolve(); } });
});

const launchArgs = process.platform === 'linux' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ args: launchArgs });
const errors = [];
async function visitor(label, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('fatelia.quality', 'low'); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  return { ctx, page };
}

try {
  const A = await visitor('A');
  const B = await visitor('B');
  const a = A.page, b = B.page;

  // 계정·결제 화면이 없음
  await a.goto(`${origin}/library`);
  await a.waitForSelector('.site-footer >> text=포트폴리오 데모');
  check('상단 메뉴에 로그인 없음', !(await a.locator('.site-header nav >> text=로그인').count()));
  check('하단 링크에 이용권 없음', !(await a.locator('.site-footer >> text=이용권').count()) && (await a.locator('.site-footer >> text=포트폴리오 데모').count()) > 0);
  for (const p of ['/login', '/signup', '/billing', '/settings', '/admin']) {
    await a.goto(`${origin}${p}`);
    await a.waitForURL(`${origin}/`, { timeout: 8000 });
  }
  check('로그인·가입·이용권·설정·관리자 주소는 홈으로 이동', true);
  check('쿠키를 만들지 않음', (await A.ctx.cookies()).length === 0);

  // 차트 → 리포트 → AI 서술형 리포트(게스트) → 이 브라우저의 서재
  await a.goto(`${origin}/archive`);
  await a.fill('#bd', '19970914'); await a.fill('#bt', '1349');
  await a.selectOption('#rg', 'seoul');
  await a.click('button:has-text("나의 차트 펼치기")');
  await a.waitForSelector('.pillar');
  check('로그인 없이 차트 계산', true);
  check('계정 저장 체크박스·로그인 안내 없음', !(await a.locator('text=내 계정에 출생 정보 저장').count()) && !(await a.locator('text=로그인하면 계정에 저장').count()));
  await a.goto(`${origin}/archive/report/career`);
  await a.locator('label.check:has-text("AI 공급자에게 보내는 데 동의")').click();
  await a.click('button:has-text("AI 서술형 리포트 만들기")');
  await a.waitForSelector('text=서재에서 보기', { timeout: 15000 });
  check('AI 서술형 리포트(게스트) 생성', (await a.locator('text=체험판 안내자가').count()) > 0);
  await a.goto(`${origin}/library`);
  await a.waitForSelector('text=AI 서술형 리포트 — 진로·직업', { timeout: 8000 });
  check('AI 리포트가 이 브라우저의 서재에 저장', true);

  // AI 상담(게스트): 대화는 브라우저에 저장
  await a.goto(`${origin}/consultation`);
  await a.click('button:has-text("새 상담")');
  await a.locator('.modal label.radio-chip:has-text("연애·결혼") input').check();
  await a.click('.modal button:has-text("상담 시작")');
  await a.fill('textarea[aria-label="질문 입력"]', '요즘 관계가 고민이에요');
  await a.click('button:has-text("보내기")');
  await a.waitForSelector('.msg.assistant >> text=리포트 요약 포함', { timeout: 10000 });
  check('AI 상담(게스트) 스트리밍 응답', true);
  await a.reload({ waitUntil: 'domcontentloaded' });
  await a.locator('.conv-item').first().click();
  await a.waitForSelector('.msg.assistant');
  check('새로고침 후 브라우저에 저장된 상담 다시 보기', (await a.locator('.msg').count()) >= 2);
  check('다른 방문자에게는 내 상담이 없음', await (async () => { await b.goto(`${origin}/consultation`); await b.waitForSelector('text=아직 상담이 없어요'); return true; })());

  // 실시간 공간: 아바타 만들기 + 닉네임 정하기(중복 금지) 후 함께 입장
  await a.goto(`${origin}/world`);
  check('닉네임을 정하기 전에는 함께 입장 버튼 비활성', await a.locator('button:has-text("함께 입장하기")').isDisabled());
  await a.fill('#nick', '별하');
  await a.waitForSelector('#nick-msg:has-text("사용할 수 있는 닉네임")', { timeout: 40000 });
  await a.click('button:has-text("이 이름으로 정하기")');
  await a.waitForSelector('#nick-msg:has-text("닉네임을 정했어요")', { timeout: 40000 });
  await a.click('button:has-text("여자")');
  await b.goto(`${origin}/world`);
  await b.fill('#nick', '별하');
  await b.waitForSelector('#nick-msg:has-text("이미 다른 여행자가 쓰고 있는 이름")', { timeout: 40000 });
  check('이미 쓰는 닉네임이면 다른 이름을 정하라는 안내', await b.locator('button:has-text("이 이름으로 정하기")').isDisabled());
  await b.fill('#nick', '달비');
  await b.waitForSelector('#nick-msg:has-text("사용할 수 있는 닉네임")', { timeout: 40000 });
  await b.click('button:has-text("이 이름으로 정하기")');
  await b.waitForSelector('#nick-msg:has-text("닉네임을 정했어요")', { timeout: 40000 });
  await b.click('button:has-text("남자")');
  check('캐릭터(여자·남자) 선택', (await b.locator('button[aria-pressed="true"]:has-text("남자")').count()) === 1);
  for (const p of [a, b]) {
    await p.click('button:has-text("함께 입장하기")');
    await p.waitForSelector('text=실시간 연결됨', { timeout: 60000 });
  }
  // 처음 들어온 공간: '할 수 있는 일' 목록이 먼저 열린다(가까이 가지 않아도 활동을 미리 알 수 있게)
  check('첫 입장 시 할 수 있는 일 목록 표시', await a.waitForSelector('text=소원의 정원에서 할 수 있는 일', { timeout: 20000 }).then(() => true, () => false));
  check('활동 표지(✧)가 공간에 표시', (await a.locator('.spot-tag', { hasText: '소원 나무' }).count()) > 0);
  for (const p of [a, b]) await p.locator('.side-panel button[aria-label="닫기"]').click().catch(() => {});
  await a.waitForSelector('button:has-text("함께 있는 사람 1")', { timeout: 30000 });
  await b.waitForSelector('button:has-text("함께 있는 사람 1")', { timeout: 30000 });
  check('로그인 없이 두 방문자가 같은 공간에서 서로를 인식', true);
  let plate = 0;
  for (let i = 0; i < 20 && !plate; i++) { plate = await b.locator('.nameplate', { hasText: '별하' }).count(); if (!plate) await b.waitForTimeout(500); }
  check('상대 닉네임 라벨 표시', plate > 0);
  await a.fill('#chat-input', '안녕하세요, 달비 님!');
  await a.click('button:has-text("보내기")');
  await b.waitForSelector('.chat-log >> text=안녕하세요, 달비 님!', { timeout: 5000 });
  check('채팅 실시간 전달', true);
  await a.waitForTimeout(800);
  check('보낸 사람 화면에 내 채팅이 한 번만 표시', (await a.locator('.chat-log >> text=안녕하세요, 달비 님!').count()) === 1);

  // 소원 나무까지 걸어가 공개 소원 남기기
  await a.bringToFront();
  await a.evaluate(() => (document.activeElement)?.blur?.()); // 채팅 입력창에서 포커스를 빼야 이동 키가 먹음
  let prompt = 0;
  for (let i = 0; i < 40 && !prompt; i++) { await a.keyboard.down('w'); await a.waitForTimeout(600); await a.keyboard.up('w'); prompt = await a.locator('.prompt-pop >> text=소원 나무에 소원 걸기').count(); }
  if (!prompt) { await a.screenshot({ path: path.join(SHOTS, 'tree-fail.png') }); throw new Error('소원 나무에 도달하지 못함'); }
  await a.click('.prompt-pop button');
  await a.fill('textarea[aria-label="소원 내용"]', '포트폴리오 공개 소원');
  await a.locator('label.radio-chip:has-text("이 공간에 공개") input').check();
  await a.click('button:has-text("빛으로 남기기")');
  await b.waitForSelector('.wish-tag >> text=포트폴리오 공개 소원', { state: 'attached', timeout: 8000 });
  check('공개 소원이 다른 방문자 공간에 실시간 표시', true);
  await a.screenshot({ path: path.join(SHOTS, 'world-A.png') });

  // 처리방침: 운영자 정보와 실제 처리만
  await b.goto(`${origin}/privacy`);
  await b.waitForSelector('text=포트폴리오 데모');
  check('개인정보 안내: 데모용 문서와 운영자 연락처 표시', await b.waitForSelector('text=E2E 운영자', { timeout: 8000 }).then(() => true, () => false));
  await b.screenshot({ path: path.join(SHOTS, 'privacy.png'), fullPage: true });

  // 서버에 남은 것 확인
  const st = await (await fetch(`${origin}/api/status`)).json();
  check('상태 API: 포트폴리오 모드', st.portfolio === true && !st.features.payment);
  check('AI 테스트 더블 호출 수(리포트 1 + 상담 1)', aiCalls === 2, `calls=${aiCalls}`);
} catch (e) {
  check('E2E 실행 중 예외', false, e.message.split('\n')[0]);
} finally {
  check('브라우저 페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  await new Promise((r) => { server.once('exit', r); server.kill(); setTimeout(r, 5000); });
  fakeAi.close();
  // 서버 DB에 사용자 기록이 하나도 없는지 직접 확인
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbFile);
    const n = ['users', 'entries', 'conversations', 'messages', 'blocks', 'reports', 'orders'].map((t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n);
    check('서버 DB에 회원·서재·상담·주문 기록 0건', n.every((x) => x === 0), n.join(','));
    db.close();
  } catch (e) { check('서버 DB 확인', false, e.message); }
  for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  console.log(`\n결과: ${results.length - failed.length}/${results.length} 통과`);
  process.exit(failed.length ? 1 : 0);
}
