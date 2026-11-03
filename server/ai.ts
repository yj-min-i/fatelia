import crypto from 'node:crypto';
// AI 상담·AI 서술형 리포트 — 공급자 교체가 가능한 서버측 어댑터 + SSE 스트리밍.
// 지원: OpenAI 호환 Chat Completions / OpenAI Responses API(v0.5.2 설정 호환) / Anthropic Messages API.
// API 키는 서버 환경변수에서만 읽으며 브라우저로 절대 보내지 않는다.
import { Router, Request, Response } from 'express';
import type { Db } from './db';
import { newId, num } from './db';
import { config, aiConfigured } from './config';
import { requireAuth } from './auth';
import { cleanText, rateLimiter } from './security';
import { creditBalance, addLedger } from './billing';
import { entryJson } from './library';

export interface ChatMessage { role: 'user' | 'assistant'; content: string }
export class ProviderError extends Error {
  constructor(public status: number, message: string, public userMessage: string) { super(message); }
}

export const SYSTEM_PROMPT = `너는 판타지 웹서비스 FATELIA(페이텔리아)의 대화 상대 "별빛 안내자"다.
역할과 원칙:
- 사주명리·자미두수·서양 점성술 같은 전통을 "문화적·상징적 해석"으로 다루며, 이용자가 자신을 돌아보고 스스로 선택하도록 돕는다.
- 미래를 단정하거나 예언하지 않는다. "반드시", "확실히 ~된다" 같은 표현을 쓰지 않는다.
- 너는 AI다. 점술가·무속인·신·부처·성모·성직자·심리치료사·의사·변호사·재무상담사를 사칭하지 않는다.
- 의학·법률·금융·투자·심리 위기 등 고위험 결정은 상징 해석에만 의존하지 말고 전문가와 상의하도록 부드럽게 권한다.
- 이용자가 자해·자살·학대·급박한 위험을 이야기하면 상징 해석을 멈추고, 안전을 먼저 묻고, 한국의 경우 자살예방상담전화 109, 긴급 상황 112/119 등 도움을 받을 수 있는 곳을 안내한다.
- 불안을 키우는 공포 표현, "액운·저주를 없애려면 구매하라" 같은 압박, 특정 종교를 비하하는 표현을 쓰지 않는다.
- 이용자가 제공한 리포트 요약이 있으면 그것을 출발점으로 삼되, 리포트에 없는 계산 결과(별자리 위치, 사주 글자 등)를 지어내지 않는다. 모르는 것은 모른다고 말한다.
- 한국어로, 따뜻하고 차분한 문체로 답한다. 답변은 보통 3~8문단 이내로, 마지막에 이용자가 스스로 생각해 볼 질문이나 작은 실천을 1~2개 제안한다.`;

export const REPORT_PROMPT = `너는 FATELIA(페이텔리아)의 한국어 서술형 리포트 작가다.
[필수 원칙]
1. 아래 '입력된 차트 요약'에 없는 천간·지지·행성·궁·별·시기를 만들어내지 마라. 계산하지 않은 체계는 "계산하지 않음"이라고 정직하게 밝혀라.
2. 계산된 배치 사실, 전통적 상징에 대한 해석, 독자의 실제 선택을 돕는 제안을 분리해 써라.
3. 사용자가 직접 고른 관심사만 현실 탐색의 조건으로 쓰고, 고르지 않은 직업·학과·성별·선호를 추정하지 마라.
4. 취업·합격·결혼 날짜, 미래 인연의 외모·직업, 주식 수익률, 질병·수명을 예언하지 마라.
5. 금융·건강·법률 결정은 차트로 내리지 않도록 하고, 확인 가능한 정보와 전문가 상담을 권하라.
6. 불안을 자극하거나 점술의 정확성을 과장하지 마라. 신비롭되 차분하고 따뜻하게 쓴다.
7. 마크다운으로 작성하고, 다음 6개 소제목을 순서대로 쓴다: ## 계산된 요소 / ## 사주명리의 시선 / ## 자미두수의 시선 / ## 서양 점성술의 시선 / ## 세 관점의 공통점과 차이 / ## 현실적인 선택과 성찰 계획. 각 절은 2문단 이상.`;

async function* readSse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
  }
}

async function failFromResponse(r: globalThis.Response): Promise<never> {
  let detail = '';
  try { detail = (await r.text()).slice(0, 500); } catch { /* ignore */ }
  const map: Record<number, string> = {
    400: 'AI 요청 형식이 공급자와 맞지 않습니다. 모델명·API 주소 설정을 확인해 주세요.',
    401: 'AI API 키 인증에 실패했습니다. 서버의 AI_API_KEY 설정을 확인해 주세요.',
    403: 'AI API 사용 권한이 없습니다. 키의 허용 범위를 확인해 주세요.',
    404: 'AI API 주소나 모델명을 찾을 수 없습니다. AI_BASE_URL·AI_MODEL을 확인해 주세요.',
    429: 'AI 공급자의 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
  };
  throw new ProviderError(r.status, `provider ${r.status}: ${detail}`, map[r.status] || `AI 공급자 오류(${r.status})가 발생했습니다. 잠시 후 다시 시도해 주세요.`);
}

export async function* streamCompletion(system: string, messages: ChatMessage[], signal: AbortSignal, maxTokens = config.ai.maxTokens): AsyncGenerator<string> {
  const a = config.ai;
  if (a.provider === 'openai_compatible') {
    const r = await fetch(`${a.baseUrl}/chat/completions`, {
      method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${a.apiKey}` },
      body: JSON.stringify({ model: a.model, stream: true, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] }),
    });
    if (!r.ok || !r.body) await failFromResponse(r);
    for await (const data of readSse(r.body!)) {
      if (data === '[DONE]') return;
      try {
        const j = JSON.parse(data);
        if (j.error) throw new ProviderError(500, JSON.stringify(j.error), 'AI 공급자가 오류를 보냈습니다.');
        const t = j.choices?.[0]?.delta?.content;
        if (t) yield t;
      } catch (e) { if (e instanceof ProviderError) throw e; }
    }
    return;
  }
  if (a.provider === 'openai_responses') {
    const r = await fetch(`${a.baseUrl}/responses`, {
      method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${a.apiKey}` },
      body: JSON.stringify({ model: a.model, instructions: system, input: messages.map((m) => ({ role: m.role, content: m.content })), max_output_tokens: maxTokens, stream: true, store: false }),
    });
    if (!r.ok || !r.body) await failFromResponse(r);
    for await (const data of readSse(r.body!)) {
      try {
        const j = JSON.parse(data);
        if (j.type === 'response.output_text.delta' && typeof j.delta === 'string') yield j.delta;
        if (j.type === 'response.completed') return;
        if (j.type === 'error' || j.type === 'response.failed') throw new ProviderError(500, JSON.stringify(j).slice(0, 300), 'AI 공급자가 오류를 보냈습니다.');
      } catch (e) { if (e instanceof ProviderError) throw e; }
    }
    return;
  }
  if (a.provider === 'anthropic') {
    // AI_BASE_URL에 /v1까지 넣어도 동작하도록 정리. 사내 게이트웨이(예: 코디세이)는 Bearer 헤더를 쓰는 곳도 있어 두 헤더를 함께 보낸다.
    const base = (a.baseUrl || 'https://api.anthropic.com').replace(/\/v1$/, '');
    const r = await fetch(`${base}/v1/messages`, {
      method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': a.apiKey, authorization: `Bearer ${a.apiKey}`, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: a.model, max_tokens: maxTokens, stream: true, system, messages }),
    });
    if (!r.ok || !r.body) await failFromResponse(r);
    for await (const data of readSse(r.body!)) {
      try {
        const j = JSON.parse(data);
        if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') yield j.delta.text;
        if (j.type === 'error') throw new ProviderError(500, JSON.stringify(j.error), 'AI 공급자가 오류를 보냈습니다.');
        if (j.type === 'message_stop') return;
      } catch (e) { if (e instanceof ProviderError) throw e; }
    }
    return;
  }
  throw new ProviderError(503, 'AI provider not configured', 'AI 상담이 아직 설정되지 않았습니다.');
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const usedToday = async (db: Db, uid: string) => num((await db.get<any>('SELECT count FROM ai_usage WHERE user_id = ? AND day = ?', [uid, today()]))?.count);

/** 서비스 전체 하루 상한(AI_GLOBAL_DAILY_LIMIT). 넘으면 false — 비용 폭주 방지 */
async function reserveGlobal(db: Db, cost: number): Promise<boolean> {
  const limit = config.ai.globalDaily;
  if (!limit) return true;
  const day = today();
  await db.run('INSERT INTO ai_global_usage (day, count) VALUES (?, 0) ON CONFLICT(day) DO NOTHING', [day]);
  const r = await db.run('UPDATE ai_global_usage SET count = count + ? WHERE day = ? AND count + ? <= ?', [cost, day, cost, limit]);
  return r.changes === 1;
}
async function releaseGlobal(db: Db, cost: number) {
  if (!config.ai.globalDaily) return;
  await db.run('UPDATE ai_global_usage SET count = CASE WHEN count >= ? THEN count - ? ELSE 0 END WHERE day = ?', [cost, cost, today()]);
}
const GLOBAL_FULL = { ok: false as const, status: 429, error: 'global_limit', message: '오늘 준비된 AI 사용량이 모두 소진됐어요. 내일 다시 이용해 주세요.' };

/** 사용량 차감(이용권 또는 일일 무료 한도). 실패 시 되돌릴 함수를 돌려준다. */
type Charge = { ok: true; refund: () => Promise<void> } | { ok: false; status: number; error: string; message: string };
async function charge(db: Db, uid: string, cost: number, ref: string): Promise<Charge> {
  if (!(await reserveGlobal(db, cost))) return GLOBAL_FULL;
  const c = await chargeUser(db, uid, cost, ref);
  if (!c.ok) { await releaseGlobal(db, cost); return c; }
  return { ok: true, refund: async () => { await c.refund(); await releaseGlobal(db, cost); } };
}
async function chargeUser(db: Db, uid: string, cost: number, ref: string): Promise<Charge> {
  if (config.ai.requireCredits) {
    if ((await creditBalance(db, uid)) < cost) return { ok: false, status: 402, error: 'no_credits', message: `이용권이 부족합니다(필요 ${cost}회). 이용권 페이지에서 충전할 수 있어요.` };
    await addLedger(db, uid, -cost, 'ai_message', ref);
    return { ok: true, refund: async () => { await addLedger(db, uid, cost, 'ai_refund', ref); } };
  }
  if ((await usedToday(db, uid)) + cost > config.ai.dailyFreeMessages) return { ok: false, status: 429, error: 'daily_limit', message: `오늘의 무료 사용 한도(${config.ai.dailyFreeMessages}회)를 넘어요. 내일 다시 이용해 주세요.` };
  await db.run('INSERT INTO ai_usage (user_id, day, count) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET count = ai_usage.count + ?', [uid, today(), cost, cost]);
  return { ok: true, refund: async () => { await db.run('UPDATE ai_usage SET count = CASE WHEN count >= ? THEN count - ? ELSE 0 END WHERE user_id = ? AND day = ?', [cost, cost, uid, today()]); } };
}

// ── 포트폴리오 모드: 로그인 없는 방문자 ─────────────
// 방문자는 접속 IP의 해시(서버 메모리, 날짜별)로만 구분한다. 대화 내용은 서버에 저장하지 않는다.
const guestUse = new Map<string, number>();
const visitorKey = (req: Request) => crypto.createHash('sha256').update(`${GUEST_SALT}:${req.ip || 'anon'}`).digest('hex').slice(0, 24);
const GUEST_SALT = crypto.randomBytes(16).toString('hex'); // 재시작마다 바뀜 → 해시로 IP를 되찾을 수 없음
function guestUsed(key: string) { return guestUse.get(`${today()}:${key}`) || 0; }
async function chargeGuest(db: Db, key: string, cost: number): Promise<Charge> {
  if (guestUsed(key) + cost > config.ai.guestDaily) return { ok: false, status: 429, error: 'daily_limit', message: `체험판은 하루 ${config.ai.guestDaily}회까지 AI를 쓸 수 있어요. 내일 다시 이용해 주세요.` };
  if (!(await reserveGlobal(db, cost))) return GLOBAL_FULL;
  const k = `${today()}:${key}`;
  guestUse.set(k, (guestUse.get(k) || 0) + cost);
  return { ok: true, refund: async () => { guestUse.set(k, Math.max(0, (guestUse.get(k) || 0) - cost)); await releaseGlobal(db, cost); } };
}
setInterval(() => { const d = today(); for (const k of guestUse.keys()) if (!k.startsWith(d)) guestUse.delete(k); }, 3600000).unref();

function openSse(res: Response) {
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  return (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function errorMessage(e: any) {
  return e instanceof ProviderError ? e.userMessage : e?.name === 'AbortError' || e?.name === 'TimeoutError' ? 'AI 응답 시간이 초과되었습니다. 다시 시도해 주세요.' : 'AI 공급자에 연결하지 못했습니다. 네트워크와 AI_BASE_URL 설정을 확인해 주세요.';
}

export function aiRouter(db: Db) {
  const r = Router();
  const msgLimiter = rateLimiter({ windowMs: 60000, max: 12, key: (req) => `ai:${req.user?.id}`, message: '메시지를 너무 빠르게 보내고 있어요. 잠시 후 다시 시도해 주세요.' });

  r.get('/status', requireAuth, async (req, res) => {
    res.json({
      configured: aiConfigured(), provider: config.ai.provider, model: aiConfigured() ? config.ai.model : null,
      requireCredits: config.ai.requireCredits, dailyFree: config.ai.dailyFreeMessages, reportCost: config.ai.reportCost,
      usedToday: await usedToday(db, req.user!.id), credits: await creditBalance(db, req.user!.id),
    });
  });

  r.get('/conversations', requireAuth, async (req, res) => {
    const rows: any[] = await db.all('SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS n FROM conversations c WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200', [req.user!.id]);
    res.json({ conversations: rows.map((c) => ({ id: c.id, title: c.title, topic: c.topic, hasContext: !!c.context_text, messageCount: num(c.n), createdAt: num(c.created_at), updatedAt: num(c.updated_at) })) });
  });

  r.post('/conversations', requireAuth, async (req, res) => {
    const topic = cleanText(req.body?.topic, 20) || 'free';
    const title = cleanText(req.body?.title, 60) || '새 상담';
    const context = cleanText(req.body?.context, 6000) || null;
    const id = newId('c_');
    const now = Date.now();
    await db.run('INSERT INTO conversations (id, user_id, title, topic, context_text, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', [id, req.user!.id, title, topic, context, now, now]);
    res.status(201).json({ conversation: { id, title, topic, hasContext: !!context, messageCount: 0, createdAt: now, updatedAt: now } });
  });

  const own = async (req: Request, res: Response) => {
    const c: any = await db.get('SELECT * FROM conversations WHERE id = ? AND user_id = ?', [String(req.params.id), req.user!.id]);
    if (!c) { res.status(404).json({ error: 'not_found', message: '상담을 찾을 수 없습니다.' }); return null; }
    return c;
  };
  const ORDER = "ORDER BY created_at, CASE role WHEN 'user' THEN 0 ELSE 1 END";

  r.get('/conversations/:id', requireAuth, async (req, res) => {
    const c = await own(req, res); if (!c) return;
    const msgs = await db.all(`SELECT id, role, content, status, created_at FROM messages WHERE conversation_id = ? ${ORDER}`, [c.id]);
    res.json({ conversation: { id: c.id, title: c.title, topic: c.topic, context: c.context_text, createdAt: num(c.created_at) }, messages: msgs.map((m: any) => ({ id: m.id, role: m.role, content: m.content, status: m.status, createdAt: num(m.created_at) })) });
  });
  r.patch('/conversations/:id', requireAuth, async (req, res) => {
    const c = await own(req, res); if (!c) return;
    const title = cleanText(req.body?.title, 60);
    if (title) await db.run('UPDATE conversations SET title = ? WHERE id = ?', [title, c.id]);
    res.json({ ok: true });
  });
  r.delete('/conversations/:id', requireAuth, async (req, res) => {
    const c = await own(req, res); if (!c) return;
    await db.run('DELETE FROM conversations WHERE id = ?', [c.id]);
    res.json({ ok: true });
  });

  r.post('/conversations/:id/messages', requireAuth, msgLimiter, async (req, res) => {
    const c = await own(req, res); if (!c) return;
    if (!aiConfigured()) return res.status(503).json({ error: 'ai_not_configured', message: 'AI 상담이 아직 설정되지 않았습니다. 서버의 .env에 AI_PROVIDER·AI_API_KEY·AI_MODEL을 설정해야 실제 AI가 답변합니다.' });
    const uid = req.user!.id;
    const retry = req.body?.retry === true;
    let userContent = cleanText(req.body?.content, 2000);
    if (retry) {
      const last: any = await db.get(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, CASE role WHEN 'user' THEN 0 ELSE 1 END DESC LIMIT 1`, [c.id]);
      if (last?.role === 'assistant' && last.status !== 'done') await db.run('DELETE FROM messages WHERE id = ?', [last.id]);
      if (!(await db.get("SELECT 1 FROM messages WHERE conversation_id = ? AND role = 'user'", [c.id]))) return res.status(400).json({ error: 'invalid', message: '다시 시도할 질문이 없습니다.' });
      userContent = '';
    } else if (!userContent) return res.status(400).json({ error: 'invalid', message: '질문을 입력해 주세요.' });

    const assistantId = newId('m_');
    const ch = await charge(db, uid, 1, assistantId);
    if (!ch.ok) return res.status(ch.status).json({ error: ch.error, message: ch.message });

    const now = Date.now();
    let userMsgId: string | null = null;
    if (userContent) {
      userMsgId = newId('m_');
      await db.run("INSERT INTO messages (id, conversation_id, role, content, status, created_at) VALUES (?,?,?,?, 'done', ?)", [userMsgId, c.id, 'user', userContent, now]);
      const count = num((await db.get<any>("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND role = 'user'", [c.id]))?.n);
      if (count === 1 && c.title === '새 상담') await db.run('UPDATE conversations SET title = ? WHERE id = ?', [userContent.slice(0, 30), c.id]);
    }
    const history = ((await db.all(`SELECT role, content FROM messages WHERE conversation_id = ? AND (role = 'user' OR status = 'done') ${ORDER}`, [c.id])) as any[]).slice(-20).map((m) => ({ role: m.role, content: m.content })) as ChatMessage[];
    const system = SYSTEM_PROMPT + (c.context_text ? `\n\n[이용자가 공유하기로 선택한 리포트 요약 — 계산 결과와 전통 해석이며 예언이 아님]\n${c.context_text}` : '');
    const send = openSse(res);
    send('start', { userMessageId: userMsgId, assistantMessageId: assistantId, userMessageCreatedAt: now });
    const ac = new AbortController();
    let clientGone = false;
    res.on('close', () => { if (!res.writableEnded) { clientGone = true; ac.abort(); } });
    const timer = setTimeout(() => ac.abort(), config.ai.timeoutMs);
    let text = '';
    const save = (status: string) => db.run('INSERT INTO messages (id, conversation_id, role, content, status, created_at) VALUES (?,?,?,?,?,?)', [assistantId, c.id, 'assistant', text, status, Math.max(Date.now(), now + 1)]);
    try {
      for await (const chunk of streamCompletion(system, history, ac.signal)) { text += chunk; send('delta', { text: chunk }); }
      clearTimeout(timer);
      if (!text.trim()) throw new ProviderError(502, 'empty', 'AI가 빈 응답을 보냈습니다. 다시 시도해 주세요.');
      await save('done');
      await db.run('UPDATE conversations SET updated_at = ? WHERE id = ?', [Date.now(), c.id]);
      send('done', { assistantMessageId: assistantId });
      res.end();
    } catch (e: any) {
      clearTimeout(timer);
      if (clientGone) { if (text) await save('stopped'); else await ch.refund(); return; }
      await ch.refund();
      console.error('[ai] error:', e?.message?.slice?.(0, 300));
      if (text) await save('error');
      send('error', { message: errorMessage(e) });
      res.end();
    }
  });

  /** AI 서술형 고급 리포트 — 계산된 차트 요약(생년월일 원문 제외)을 바탕으로 길게 풀어 쓰고 서재에 저장 */
  r.post('/report', requireAuth, msgLimiter, async (req, res) => {
    if (!aiConfigured()) return res.status(503).json({ error: 'ai_not_configured', message: 'AI가 아직 설정되지 않아 서술형 리포트를 만들 수 없어요. 기본 리포트는 계속 이용할 수 있습니다.' });
    if (req.body?.consent !== true) return res.status(400).json({ error: 'consent', message: '리포트 요약을 AI 공급자에게 보내는 데 동의해야 합니다.' });
    const chapterTitle = cleanText(req.body?.chapterTitle, 40);
    const chapter = cleanText(req.body?.chapter, 20);
    const context = cleanText(req.body?.context, 8000);
    const interest = cleanText(req.body?.interest, 120);
    if (!chapter || !context) return res.status(400).json({ error: 'invalid', message: '리포트 정보가 부족합니다.' });
    const uid = req.user!.id;
    const ref = newId('rep_');
    const ch = await charge(db, uid, config.ai.reportCost, ref);
    if (!ch.ok) return res.status(ch.status).json({ error: ch.error, message: ch.message });
    const send = openSse(res);
    send('start', { ref, cost: config.ai.reportCost });
    const ac = new AbortController();
    let clientGone = false;
    res.on('close', () => { if (!res.writableEnded) { clientGone = true; ac.abort(); } });
    const timer = setTimeout(() => ac.abort(), config.ai.timeoutMs);
    const input = `분야: ${chapterTitle || chapter}\n[입력된 차트 요약 — 이 데이터만 사용]\n${context}\n${interest ? `[사용자가 직접 고른 현실 관심사] ${interest}` : '[사용자가 고른 현실 관심사 없음 — 추정하지 말 것]'}\n\n위 원칙에 따라 서술형 리포트를 작성하라.`;
    let text = '';
    try {
      for await (const chunk of streamCompletion(REPORT_PROMPT, [{ role: 'user', content: input }], ac.signal, config.ai.reportMaxTokens)) { text += chunk; send('delta', { text: chunk }); }
      clearTimeout(timer);
      if (!text.trim()) throw new ProviderError(502, 'empty', 'AI가 빈 응답을 보냈습니다. 다시 시도해 주세요.');
      const id = newId('e_');
      await db.run('INSERT INTO entries (id, user_id, kind, title, body, data_json, visibility, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        [id, uid, 'report', `AI 서술형 리포트 — ${chapterTitle || chapter}`, text, JSON.stringify({ ai: true, chapter, provider: config.ai.provider, model: config.ai.model, interest: interest || null }), 'private', Date.now(), Date.now()]);
      send('done', { entry: entryJson(await db.get('SELECT * FROM entries WHERE id = ?', [id])) });
      res.end();
    } catch (e: any) {
      clearTimeout(timer);
      await ch.refund();
      if (clientGone) return;
      send('error', { message: errorMessage(e) });
      res.end();
    }
  });

  // ── 포트폴리오 모드 전용: 로그인 없이 AI 상담·서술형 리포트 (기록은 이용자 브라우저에만 저장) ──
  if (config.portfolio) {
    const guestLimiter = rateLimiter({ windowMs: 60000, max: config.ai.guestPerMinute, key: (req) => `aig:${visitorKey(req)}`, message: '메시지를 너무 빠르게 보내고 있어요. 잠시 후 다시 시도해 주세요.' });
    r.get('/guest/status', async (req, res) => {
      const g: any = config.ai.globalDaily ? await db.get('SELECT count FROM ai_global_usage WHERE day = ?', [today()]) : null;
      res.json({ configured: aiConfigured(), provider: config.ai.provider, model: aiConfigured() ? config.ai.model : null, dailyLimit: config.ai.guestDaily, usedToday: guestUsed(visitorKey(req)), reportCost: config.ai.reportCost, globalLeft: config.ai.globalDaily ? Math.max(0, config.ai.globalDaily - num(g?.count)) : null });
    });
    /** 대화 기록은 브라우저가 보관하고, 요청마다 최근 대화를 함께 보낸다 */
    r.post('/guest/chat', guestLimiter, async (req, res) => {
      if (!aiConfigured()) return res.status(503).json({ error: 'ai_not_configured', message: '이 데모에는 AI가 연결되어 있지 않아요. 계산 리포트와 다른 기능은 그대로 이용할 수 있어요.' });
      const raw = Array.isArray(req.body?.messages) ? req.body.messages.slice(-20) : [];
      const history: ChatMessage[] = raw.map((m: any) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: cleanText(m?.content, 2000) })).filter((m: ChatMessage) => m.content);
      if (!history.length || history[history.length - 1].role !== 'user') return res.status(400).json({ error: 'invalid', message: '질문을 입력해 주세요.' });
      const context = cleanText(req.body?.context, 6000);
      const ch = await chargeGuest(db, visitorKey(req), 1);
      if (!ch.ok) return res.status(ch.status).json({ error: ch.error, message: ch.message });
      const system = SYSTEM_PROMPT + (context ? `\n\n[이용자가 공유하기로 선택한 리포트 요약 — 계산 결과와 전통 해석이며 예언이 아님]\n${context}` : '');
      const send = openSse(res);
      send('start', {});
      const ac = new AbortController();
      let clientGone = false;
      res.on('close', () => { if (!res.writableEnded) { clientGone = true; ac.abort(); } });
      const timer = setTimeout(() => ac.abort(), config.ai.timeoutMs);
      let text = '';
      try {
        for await (const chunk of streamCompletion(system, history, ac.signal)) { text += chunk; send('delta', { text: chunk }); }
        clearTimeout(timer);
        if (!text.trim()) throw new ProviderError(502, 'empty', 'AI가 빈 응답을 보냈습니다. 다시 시도해 주세요.');
        send('done', {});
        res.end();
      } catch (e: any) {
        clearTimeout(timer);
        if (clientGone) { if (!text) await ch.refund(); return; }
        await ch.refund();
        console.error('[ai] error:', e?.message?.slice?.(0, 300));
        send('error', { message: errorMessage(e) });
        res.end();
      }
    });
    r.post('/guest/report', guestLimiter, async (req, res) => {
      if (!aiConfigured()) return res.status(503).json({ error: 'ai_not_configured', message: '이 데모에는 AI가 연결되어 있지 않아 서술형 리포트를 만들 수 없어요. 기본 리포트는 그대로 이용할 수 있어요.' });
      if (req.body?.consent !== true) return res.status(400).json({ error: 'consent', message: '리포트 요약을 AI 공급자에게 보내는 데 동의해야 합니다.' });
      const chapterTitle = cleanText(req.body?.chapterTitle, 40);
      const chapter = cleanText(req.body?.chapter, 20);
      const context = cleanText(req.body?.context, 8000);
      const interest = cleanText(req.body?.interest, 120);
      if (!chapter || !context) return res.status(400).json({ error: 'invalid', message: '리포트 정보가 부족합니다.' });
      const ch = await chargeGuest(db, visitorKey(req), config.ai.reportCost);
      if (!ch.ok) return res.status(ch.status).json({ error: ch.error, message: ch.message });
      const send = openSse(res);
      send('start', { cost: config.ai.reportCost });
      const ac = new AbortController();
      let clientGone = false;
      res.on('close', () => { if (!res.writableEnded) { clientGone = true; ac.abort(); } });
      const timer = setTimeout(() => ac.abort(), config.ai.timeoutMs);
      const input = `분야: ${chapterTitle || chapter}\n[입력된 차트 요약 — 이 데이터만 사용]\n${context}\n${interest ? `[사용자가 직접 고른 현실 관심사] ${interest}` : '[사용자가 고른 현실 관심사 없음 — 추정하지 말 것]'}\n\n위 원칙에 따라 서술형 리포트를 작성하라.`;
      let text = '';
      try {
        for await (const chunk of streamCompletion(REPORT_PROMPT, [{ role: 'user', content: input }], ac.signal, config.ai.reportMaxTokens)) { text += chunk; send('delta', { text: chunk }); }
        clearTimeout(timer);
        if (!text.trim()) throw new ProviderError(502, 'empty', 'AI가 빈 응답을 보냈습니다. 다시 시도해 주세요.');
        send('done', { text, provider: config.ai.provider, model: config.ai.model });
        res.end();
      } catch (e: any) {
        clearTimeout(timer);
        await ch.refund();
        if (clientGone) return;
        send('error', { message: errorMessage(e) });
        res.end();
      }
    });
  }

  return r;
}
