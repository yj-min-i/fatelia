// 포트폴리오 데모용 AI 상담 저장소 — 대화 기록은 이 브라우저(localStorage)에만 보관하고,
// 질문할 때 최근 대화를 서버(/api/ai/guest/chat)로 보내 응답만 받는다. 서버는 대화를 저장하지 않는다.
import { api, streamSse } from './api';

export interface GuestMsg { id: string; role: 'user' | 'assistant'; content: string; status: string; createdAt: number }
interface GuestConv { id: string; title: string; topic: string; context: string | null; createdAt: number; updatedAt: number; messages: GuestMsg[] }

const KEY = 'fatelia.consult.v1';
const rid = (p: string) => p + (crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2));
function readAll(): GuestConv[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
function writeAll(list: GuestConv[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* 저장 공간 부족 등 */ } }
function update(id: string, fn: (c: GuestConv) => void) { const all = readAll(); const c = all.find((x) => x.id === id); if (c) { fn(c); c.updatedAt = Date.now(); writeAll(all); } }

export const guestChat = {
  async status() {
    const s = await api<{ configured: boolean; provider: string; model: string | null; dailyLimit: number; usedToday: number; globalLeft: number | null }>('/api/ai/guest/status');
    return { configured: s.configured, provider: s.provider, model: s.model, requireCredits: false, dailyFree: s.dailyLimit, usedToday: s.usedToday, credits: 0, globalLeft: s.globalLeft };
  },
  list() {
    return readAll().sort((a, b) => b.updatedAt - a.updatedAt).map((c) => ({ id: c.id, title: c.title, topic: c.topic, hasContext: !!c.context, messageCount: c.messages.length, updatedAt: c.updatedAt }));
  },
  create(o: { topic: string; title: string; context?: string }) {
    const now = Date.now();
    const c: GuestConv = { id: rid('lc_'), title: o.title || '새 상담', topic: o.topic, context: o.context || null, createdAt: now, updatedAt: now, messages: [] };
    writeAll([c, ...readAll()]);
    return { id: c.id, title: c.title, topic: c.topic, hasContext: !!c.context, messageCount: 0, updatedAt: now };
  },
  get(id: string) {
    const c = readAll().find((x) => x.id === id);
    return c ? { context: c.context, messages: c.messages } : null;
  },
  remove(id: string) { writeAll(readAll().filter((c) => c.id !== id)); },
  clearAll() { try { localStorage.removeItem(KEY); } catch { /* */ } },
  /** 질문 보내기(재시도면 마지막 질문을 다시 보냄). 이벤트 형식은 계정 모드의 상담 API와 같게 맞춘다. */
  async send(id: string, content: string | null, signal: AbortSignal, on: (ev: string, data: any) => void) {
    const c = readAll().find((x) => x.id === id);
    if (!c) throw new Error('상담을 찾을 수 없습니다.');
    const now = Date.now();
    const userId = content ? rid('lm_') : null;
    if (!content) update(id, (x) => { const last = x.messages[x.messages.length - 1]; if (last?.role === 'assistant' && last.status !== 'done') x.messages.pop(); });
    const stored = readAll().find((x) => x.id === id)?.messages || [];
    const history = [...stored.filter((m) => m.role === 'user' || m.status === 'done').map((m) => ({ role: m.role, content: m.content })), ...(content ? [{ role: 'user' as const, content }] : [])].slice(-20);
    // 질문은 서버가 받아들였을 때(start)에만 기록 — 한도 초과 등으로 거절되면 남기지 않음
    const keepQuestion = () => { if (content) update(id, (x) => { x.messages.push({ id: userId!, role: 'user', content, status: 'done', createdAt: now }); if (x.title === '새 상담') x.title = content.slice(0, 30); }); };
    const asstId = rid('lm_');
    let text = '';
    const save = (status: string) => { if (text) update(id, (x) => x.messages.push({ id: asstId, role: 'assistant', content: text, status, createdAt: Math.max(Date.now(), now + 1) })); };
    try {
      await streamSse('/api/ai/guest/chat', { messages: history, context: c.context || undefined }, signal, (ev, data) => {
        if (ev === 'start') { keepQuestion(); on('start', { userMessageId: userId, assistantMessageId: asstId }); }
        if (ev === 'delta') { text += data.text; on('delta', data); }
        if (ev === 'done') { save('done'); on('done', { assistantMessageId: asstId }); }
        if (ev === 'error') { save('error'); on('error', data); }
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') save('stopped');
      throw e;
    }
  },
};
