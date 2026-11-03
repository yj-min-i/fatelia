// FATELIA 브라우저 E2E 테스트
//  - 빌드된 앱(dist)을 임시 DB·임시 포트의 실제 서버로 띄우고, Playwright(Chromium)로 사용자처럼 조작한다.
//  - 외부 AI 공급자는 이 스크립트 안의 "테스트 더블"(OpenAI 호환 스트리밍 흉내)로 대체한다. 실제 AI 연동 검증이 아님.
//  - 결제는 PAYMENT_MODE=mock(모의 결제)으로 흐름만 검증한다. 실제 PG 연동 검증이 아님.
// 사용법: npm run build && npm run test:e2e   (처음 한 번: npx playwright install chromium)
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { chromium } = pw.default || pw;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SHOTS = path.join(ROOT, 'test-results', 'e2e');
fs.mkdirSync(SHOTS, { recursive: true });
if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) { console.error('dist가 없습니다. 먼저 npm run build 를 실행하세요.'); process.exit(1); }

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`); };

// ── 테스트 더블: OpenAI 호환 AI + 카카오·구글 OAuth(동의 화면 없이 즉시 승인) ──
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const fakeAi = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const u = new URL(req.url, 'http://x');
    const form = Object.fromEntries(new URLSearchParams(body));
    if (u.pathname === '/kakao/authorize') { res.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?code=55501&state=${u.searchParams.get('state')}` }); return res.end(); }
    if (u.pathname === '/kakao/token') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ access_token: 'k-' + form.code })); }
    if (u.pathname === '/kakao/me') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ id: 55501, kakao_account: { profile: { nickname: '카카오여행자' } } })); }
    if (u.pathname === '/google/authorize') { const code = b64u({ nonce: u.searchParams.get('nonce') }); res.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?code=${code}&state=${u.searchParams.get('state')}` }); return res.end(); }
    if (u.pathname === '/google/token') { const c = JSON.parse(Buffer.from(form.code, 'base64url').toString()); res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ access_token: 'g-at', id_token: `${b64u({ alg: 'none' })}.${b64u({ iss: 'https://accounts.google.com', aud: 'e2e-google', sub: 'g-e2e', nonce: c.nonce, exp: Math.floor(Date.now() / 1000) + 600 })}.x` })); }
    if (u.pathname === '/google/userinfo') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ sub: 'g-e2e', email: 'e2e@gmail.example', email_verified: true, name: '구글여행자' })); }
    const j = JSON.parse(body || '{}');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const hasCtx = (j.messages?.[0]?.content || '').includes('리포트 요약');
    for (const c of ['[테스트 더블 응답] ', '별빛 안내자가 ', `질문을 받았어요${hasCtx ? '(리포트 요약 포함)' : ''}.`]) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
      await new Promise((r) => setTimeout(r, 60));
    }
    res.end('data: [DONE]\n\n');
  });
}).listen(0);
await new Promise((r) => fakeAi.once('listening', r));

const port = 18000 + Math.floor(Math.random() * 1000);
const dbFile = path.join(os.tmpdir(), `fatelia-e2e-${Date.now()}.db`);
const origin = `http://localhost:${port}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'server/index.ts'], {
  cwd: ROOT,
  env: {
    ...process.env, NODE_ENV: 'test', PORT: String(port), DATABASE_PATH: dbFile, PUBLIC_ORIGIN: origin, ALLOWED_ORIGINS: origin,
    PAYMENT_MODE: 'mock', AI_PROVIDER: 'openai_compatible', AI_BASE_URL: `http://127.0.0.1:${fakeAi.address().port}`, AI_API_KEY: 'e2e-test', AI_MODEL: 'e2e-test-double',
    RATE_LIMIT_SIGNUP_PER_HOUR: '100', ADMIN_USERNAMES: 'e2e_star',
    DATABASE_URL: process.env.E2E_DB === 'pglite' ? 'pglite' : '',
    KAKAO_REST_API_KEY: 'e2e-kakao', KAKAO_AUTH_URL: `http://127.0.0.1:${fakeAi.address().port}/kakao/authorize`, KAKAO_TOKEN_URL: `http://127.0.0.1:${fakeAi.address().port}/kakao/token`, KAKAO_USERINFO_URL: `http://127.0.0.1:${fakeAi.address().port}/kakao/me`,
    GOOGLE_CLIENT_ID: 'e2e-google', GOOGLE_CLIENT_SECRET: 'e2e-secret', GOOGLE_AUTH_URL: `http://127.0.0.1:${fakeAi.address().port}/google/authorize`, GOOGLE_TOKEN_URL: `http://127.0.0.1:${fakeAi.address().port}/google/token`, GOOGLE_USERINFO_URL: `http://127.0.0.1:${fakeAi.address().port}/google/userinfo`,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stderr.on('data', (d) => process.env.E2E_VERBOSE && process.stderr.write(d));
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server start timeout')), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('서버 실행 중')) { clearTimeout(t); resolve(); } });
});

const launchArgs = process.platform === 'linux' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [];
const _browser = await chromium.launch({ args: launchArgs });
// 이 검증 환경은 GPU가 없어 소프트웨어 렌더러(swiftshader, CPU 2코어)를 쓴다. 상시 애니메이션이 합성기를 붙잡아
// Playwright 대기가 수십 초씩 밀리므로, 기능 검증용으로 '동작 줄이기' + 저화질 모드로 고정한다(실제 사용자 기본값과 다름).
const browser = { newContext: async (o = {}) => { const c = await _browser.newContext({ reducedMotion: 'reduce', ...o }); await c.addInitScript(() => { try { localStorage.setItem('fatelia.quality', 'low'); } catch {} }); return c; }, close: () => _browser.close() };
const errors = [];
const pages = [];
async function newUser(name, nick, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  pages.push(page);
  page.on('console', (m) => { if (process.env.E2E_VERBOSE && m.type() !== 'debug') console.log(`[${nick}] ${m.type()}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`${nick}: ${e.message}`));
  await page.goto(`${origin}/signup`);
  await page.fill('#un', name);
  await page.fill('#pw', 'starlight123');
  await page.fill('#pw2', 'starlight123');
  await page.fill('#nn', nick);
  await page.locator('label.check input').check();
  await page.click('button:has-text("가입하고 시작하기")');
  await page.waitForURL(`${origin}/`);
  // 소프트웨어 GPU(swiftshader)는 프로세스 하나를 공유해, 3D 홈 화면 두 개를 동시에 띄우면 서로 굶긴다 → 3D 없는 페이지로 이동
  await page.goto(`${origin}/library`);
  return { ctx, page };
}

try {
  const A = await newUser('e2e_star', '별하');
  const B = await newUser('e2e_moon', '달비');
  check('회원가입 → 홈 이동(두 계정)', true);

  // 로그인 유지(새로고침)
  await A.page.reload({ waitUntil: 'domcontentloaded' });
  await A.page.waitForSelector('text=별하 님', { timeout: 10000 });
  check('새로고침 후 세션 유지', true);

  // 생년월일 직접 입력 + 시간 모름
  await A.page.goto(`${origin}/archive`);
  await A.page.fill('#bd', '19970914');
  await A.page.fill('#bt', '1349');
  check('생년월일·시간 직접 타이핑 자동 정리', (await A.page.inputValue('#bd')) === '1997-09-14' && (await A.page.inputValue('#bt')) === '13:49');
  await A.page.click('button:has-text("나의 차트 펼치기")');
  check('출생 지역 미선택 오류 표시', await A.page.locator('text=출생 지역 미선택').isVisible());
  await A.page.selectOption('#rg', 'seoul');
  await A.page.locator('input[name="zw"][value="female"]').check();
  await A.page.click('button:has-text("나의 차트 펼치기")');
  await A.page.waitForSelector('.pillar');
  const glyphs = await A.page.locator('.pillar .glyph').allTextContents();
  check('사주 4주 계산 표시(丁丑·己酉·己未·辛未)', ['辛', '未', '己', '未', '己', '酉', '丁', '丑'].every((g, i) => glyphs[i] === g), glyphs.join(''));
  await A.page.click('button:has-text("정보 수정")');
  await A.page.locator('label.check:has-text("태어난 시간 모름") input').check();
  check('시간 모름 체크 시 시간 입력 비활성화', await A.page.locator('#bt').isDisabled());
  await A.page.click('button:has-text("나의 차트 펼치기")');
  await A.page.waitForSelector('text=태어난 시간 모름 — 계산하지 않음');
  await A.page.click('role=tab[name="자미두수"]');
  check('시간 모름 → 자미두수 계산 불가 사유 표시', await A.page.locator('text=자미두수 명반을 계산하지 않았습니다').isVisible());
  await A.page.click('role=tab[name="서양 점성술"]');
  check('시간 모름 → 상승궁·하우스 계산 불가 표시', await A.page.locator('text=상승궁(ASC), 중천(MC), 하우스는 계산하지 않았습니다').first().isVisible());
  // 시간 정보 다시 입력
  await A.page.click('button:has-text("정보 수정")');
  await A.page.locator('label.check:has-text("태어난 시간 모름") input').uncheck();
  await A.page.fill('#bt', '13:49');
  await A.page.click('button:has-text("나의 차트 펼치기")');
  await A.page.waitForSelector('.pillar');
  await A.page.goto(`${origin}/archive/report/love`);
  const loveTitle = await A.page.locator('h1').textContent();
  const loveFacts = await A.page.locator('.fact-list').first().textContent();
  await A.page.goto(`${origin}/archive/report/wealth`);
  const wealthFacts = await A.page.locator('.fact-list').first().textContent();
  check('분야별 리포트 내용이 서로 다름', loveFacts !== wealthFacts && !!loveTitle?.includes('연애'));
  await A.page.click('button:has-text("서재에 저장")');
  await A.page.waitForSelector('text=나의 서재(계정)에 저장했어요');
  check('리포트 서재 저장', true);

  // 오늘의 별빛
  await A.page.goto(`${origin}/daily`);
  await A.page.click('.flip-card');
  const dl = A.page.waitForEvent('download');
  await A.page.click('button:has-text("이미지 저장")');
  const download = await dl;
  check('부적 이미지 저장(PNG 다운로드)', download.suggestedFilename().endsWith('.png'), download.suggestedFilename());

  // 서재
  await A.page.goto(`${origin}/library`);
  await A.page.locator('label.radio-chip:has-text("설레요")').click();
  await A.page.fill('textarea', 'E2E 테스트 일기');
  await A.page.click('button:has-text("기록하기")');
  await A.page.waitForSelector('text=E2E 테스트 일기');
  await B.page.goto(`${origin}/library`);
  await B.page.waitForTimeout(800);
  check('다른 사용자 서재에 내 기록이 보이지 않음', !(await B.page.locator('text=E2E 테스트 일기').count()));

  // 실시간 월드: 두 세션
  await A.page.goto(`${origin}/world/garden?quality=low`);
  await A.page.waitForSelector('text=실시간 연결됨', { timeout: 60000 });
  await B.page.goto(`${origin}/world/garden?quality=low`);
  await B.page.waitForSelector('text=실시간 연결됨', { timeout: 60000 });
  await A.page.waitForSelector('button:has-text("함께 있는 사람 1")', { timeout: 30000 });
  await B.page.waitForSelector('button:has-text("함께 있는 사람 1")', { timeout: 30000 });
  check('두 브라우저가 같은 공간에서 서로를 인식', true);
  check('상대 닉네임 라벨 표시', (await B.page.locator('.nameplate', { hasText: '별하' }).count()) > 0);
  // A 이동 → B 화면의 A 라벨 위치 변화
  await B.page.bringToFront(); await B.page.waitForTimeout(800);
  let before = null;
  for (let i = 0; i < 20 && !before; i++) { before = await B.page.locator('.nameplate', { hasText: '별하' }).boundingBox(); if (!before) await B.page.waitForTimeout(500); }
  await A.page.bringToFront(); await A.page.mouse.click(5, 400).catch(() => {});
  await A.page.keyboard.down('a'); await A.page.waitForTimeout(2500); await A.page.keyboard.up('a');
  await B.page.bringToFront();
  let after = null;
  for (let i = 0; i < 10; i++) { await B.page.waitForTimeout(500); after = await B.page.locator('.nameplate', { hasText: '별하' }).boundingBox(); if (before && after && Math.abs(after.x - before.x) > 15) break; }
  check('A의 이동이 B 화면에 실시간 반영', !!before && !!after && Math.abs(after.x - before.x) > 15, `Δx=${before && after ? Math.round(after.x - before.x) : `? (before=${!!before}, after=${!!after})`}px`);
  await A.page.fill('#chat-input', '안녕하세요, 달비 님!');
  await A.page.click('button:has-text("보내기")');
  await B.page.waitForSelector('.chat-log >> text=안녕하세요, 달비 님!', { timeout: 5000 });
  check('채팅 실시간 전달', true);
  await A.page.click('button:has-text("👋 인사")');
  // 공개/비공개 소원
  await B.page.evaluate(async () => {
    const h = { 'content-type': 'application/json', 'x-fatelia-request': '1' };
    await fetch('/api/library/entries', { method: 'POST', headers: h, body: JSON.stringify({ kind: 'wish', body: 'E2E 비공개 소원', room: 'garden', visibility: 'private' }) });
    await fetch('/api/library/entries', { method: 'POST', headers: h, body: JSON.stringify({ kind: 'wish', body: 'E2E 공개 소원', room: 'garden', visibility: 'public' }) });
  });
  await A.page.waitForSelector('.wish-tag >> text=E2E 공개 소원', { state: 'attached', timeout: 5000 });
  check('공개 소원은 다른 사용자 공간에 실시간 표시', true);
  check('비공개 소원은 다른 사용자에게 보이지 않음', !(await A.page.locator('text=E2E 비공개 소원').count()));
  await A.page.screenshot({ path: path.join(SHOTS, 'world-A.png') });
  await B.page.screenshot({ path: path.join(SHOTS, 'world-B.png') });
  await A.page.goto(`${origin}/`);
  await B.page.waitForSelector('button:has-text("함께 있는 사람 0")', { timeout: 8000 });
  check('A 퇴장이 B에게 실시간 반영', true);

  // AI 상담(테스트 더블)
  await A.page.goto(`${origin}/consultation`);
  await A.page.click('button:has-text("새 상담")');
  await A.page.locator('.modal label.radio-chip:has-text("연애·결혼") input').check();
  await A.page.click('.modal button:has-text("상담 시작")');
  await A.page.fill('textarea[aria-label="질문 입력"]', '요즘 관계가 고민이에요');
  await A.page.click('button:has-text("보내기")');
  await A.page.waitForSelector('.msg.assistant >> text=리포트 요약 포함', { timeout: 10000 });
  check('AI 상담: 서버 경유 스트리밍 응답 표시(테스트 더블)', true);
  await A.page.reload({ waitUntil: 'domcontentloaded' });
  await A.page.locator('.conv-item').first().click();
  await A.page.waitForSelector('.msg.assistant');
  check('AI 상담 기록 저장·재열람', (await A.page.locator('.msg').count()) >= 2);

  // 결제(모의)
  await A.page.goto(`${origin}/billing`);
  await A.page.locator('button:has-text("모의 결제하기")').first().click();
  await A.page.click('button:has-text("모의 승인")');
  await A.page.waitForSelector('text=현재 10회');
  await A.page.reload({ waitUntil: 'domcontentloaded' });
  check('모의 결제 → 서버 검증 후 이용권 10회 부여', await A.page.waitForSelector('strong:has-text("10회")', { timeout: 15000 }).then(() => true, () => false));

  // 리포트: 관심사 탐색 + AI 서술형 리포트
  await A.page.goto(`${origin}/archive/report/career`);
  await A.page.locator('label.radio-chip:has-text("AI·IT·디지털")').click();
  check('리포트 관심사 탐색 단계 표시(v0.5.2 이식)', await A.page.locator('text=AI·IT 직무 공고 5개에서 공통 역량 추출').isVisible());
  await A.page.locator('label.check:has-text("AI 공급자에게 보내는 데 동의")').click();
  await A.page.click('button:has-text("AI 서술형 리포트 만들기")');
  await A.page.waitForSelector('text=서재에서 보기', { timeout: 15000 });
  await A.page.locator('text=서재에서 보기').scrollIntoViewIfNeeded();
  await A.page.screenshot({ path: path.join(SHOTS, 'ai-report.png') });
  check('AI 서술형 리포트 생성·서재 저장(테스트 더블)', true);

  // 이메일 인증 → 비밀번호 찾기 → 재설정 (개발용 메일함)
  await A.page.goto(`${origin}/settings`);
  await A.page.fill('input[aria-label="이메일"]', 'e2e-star@example.com');
  await A.page.click('button:has-text("인증 메일 받기")');
  await A.page.waitForTimeout(600);
  await A.page.goto(`${origin}/dev/mailbox`);
  await A.page.locator('pre a').first().click();
  await A.page.waitForSelector('text=인증이 완료되었어요');
  check('이메일 인증 링크(개발용 메일함)', true);
  await A.page.click('button[aria-label="메뉴 열기"]').catch(() => {});
  await A.page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', headers: { 'x-fatelia-request': '1' } }));
  await A.page.goto(`${origin}/forgot-password`);
  await A.page.fill('#fi', 'e2e_star');
  await A.page.click('button:has-text("재설정 링크 받기")');
  await A.page.waitForSelector('text=메일함을 확인해 주세요');
  await A.page.goto(`${origin}/dev/mailbox`);
  await A.page.locator('.panel:has-text("비밀번호 재설정") pre a').first().click();
  await A.page.fill('input[aria-label="새 비밀번호"]', 'newmoon2026');
  await A.page.fill('input[aria-label="새 비밀번호 확인"]', 'newmoon2026');
  await A.page.click('button:has-text("비밀번호 바꾸기")');
  await A.page.waitForURL(`${origin}/login`);
  await A.page.waitForSelector('a.social-btn');
  check('소셜 로그인 설정 시 로그인 화면에 카카오·구글 버튼 우선 표시', (await A.page.locator('a.social-btn').count()) === 2);
  await A.page.screenshot({ path: path.join(SHOTS, 'login-social.png') });
  await A.page.click('button:has-text("아이디로 로그인하기")');
  await A.page.fill('#un', 'e2e_star'); await A.page.fill('#pw', 'newmoon2026');
  await A.page.click('form button:has-text("로그인")');
  await A.page.waitForURL(`${origin}/`);
  check('비밀번호 찾기 → 메일 링크 → 재설정 → 새 비밀번호로 로그인', true);

  // 소셜 로그인 (가짜 OAuth 서버: 동의 화면 없이 즉시 승인)
  const S = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const sp = await S.newPage();
  sp.on('pageerror', (e) => errors.push(`social: ${e.message}`));
  await sp.goto(`${origin}/login`);
  await sp.click('a:has-text("카카오 로그인")');
  await sp.waitForURL(/\/welcome/);
  await sp.fill('#wn', '카카오별');
  await sp.click('button:has-text("시작하기")');
  await sp.waitForSelector('text=카카오별 님');
  check('카카오 로그인 → 신규 가입 → 닉네임 설정', true);
  await sp.goto(`${origin}/settings`);
  await sp.click('a:has-text("구글 계정 연결")');
  await sp.waitForSelector('text=구글 계정을 연결했어요');
  await sp.locator('text=로그인 수단').first().scrollIntoViewIfNeeded().catch(() => {});
  await sp.screenshot({ path: path.join(SHOTS, 'settings-logins.png') });
  check('설정에서 구글 계정 추가 연결', (await sp.locator('.badge.ok:has-text("연결됨")').count()) === 2);
  const S2 = await browser.newContext(); const sp2 = await S2.newPage();
  await sp2.goto(`${origin}/login`);
  await sp2.click('a:has-text("Google 계정으로 로그인")');
  await sp2.waitForURL(`${origin}/`);
  await sp2.waitForSelector('text=카카오별 님');
  check('연결한 구글 계정으로 같은 계정에 로그인', true);

  // 관리자: 사용자 검색 → 이용 제한 → 접속 중인 공간에서 즉시 퇴장
  await B.page.goto(`${origin}/world/garden?quality=low`);
  await B.page.waitForSelector('text=실시간 연결됨', { timeout: 60000 });
  A.page.on('dialog', (d) => d.accept(d.message().includes('며칠') ? '2' : '테스트 제한'));
  await A.page.goto(`${origin}/admin`);
  await A.page.click('role=tab[name="사용자"]');
  await A.page.fill('input[aria-label="사용자 검색"]', 'e2e_moon');
  await A.page.click('form button:has-text("검색")');
  await A.page.locator('tr:has-text("e2e_moon") button:has-text("이용 제한")').click();
  await A.page.waitForSelector('text=제한을 해제했어요, text=까지 제한', { timeout: 8000 }).catch(() => {});
  await B.page.bringToFront();
  await B.page.waitForSelector('.chat-log >> text=이용이 제한되어', { timeout: 10000 });
  await A.page.screenshot({ path: path.join(SHOTS, 'admin-users.png') });
  check('관리자 이용 제한 → 접속 중인 사용자 즉시 퇴장', true);

  // 모바일
  const M = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await M.newPage();
  await mp.goto(`${origin}/archive`);
  await mp.fill('#bd', '1995.3.2');
  await mp.fill('#bt', '1940');
  await mp.selectOption('#rg', 'busan');
  await mp.click('button:has-text("나의 차트 펼치기")');
  await mp.waitForSelector('.pillar');
  check('모바일: 점 구분 날짜·숫자 시간 입력 후 차트 생성', true);
  await mp.screenshot({ path: path.join(SHOTS, 'mobile-archive.png') });
  await mp.goto(`${origin}/`);
  await mp.waitForTimeout(3000);
  await mp.screenshot({ path: path.join(SHOTS, 'mobile-home.png') });
  check('모바일 하단 내비게이션 표시', await mp.locator('.bottom-nav').isVisible());
} catch (e) {
  { const t0 = Date.now(); try { const r = await fetch(`${origin}/api/status`, { signal: AbortSignal.timeout(10000) }); console.log('서버 응답 확인', r.status, Date.now() - t0, 'ms'); } catch (er) { console.log('서버 응답 없음', er.message); } }
  for (const [i, p] of pages.entries()) console.log('실패 시점 페이지', i, p.url());
  check('E2E 실행 중 예외', false, e.message.split('\n')[0]);
  for (const [i, p] of pages.entries()) await p.screenshot({ path: path.join(SHOTS, `failure-${i}.png`) }).catch(() => {});
} finally {
  check('브라우저 페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  server.kill();
  fakeAi.close();
  for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  console.log(`\n결과: ${results.length - failed.length}/${results.length} 통과`);
  process.exit(failed.length ? 1 : 0);
}
