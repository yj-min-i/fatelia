// 브라우저 저장소 — 출생 정보(세션/기기), 비로그인 서재 기록(localStorage).
import type { BirthInput } from '@shared/engine/time';
import { api } from './api';
import type { User } from './auth';

const SESSION_KEY = 'fatelia.birth.session';
const DEVICE_KEY = 'fatelia.birth.device';
const GUEST_LIB = 'fatelia.library.v1';
const GUEST_NICK = 'fatelia.guest.nick';

function safeGet(storage: Storage, k: string) { try { return storage.getItem(k); } catch { return null; } }
function safeSet(storage: Storage, k: string, v: string | null) { try { if (v === null) storage.removeItem(k); else storage.setItem(k, v); } catch { /* 저장소 사용 불가 */ } }

export function loadBirth(): BirthInput | null {
  const raw = safeGet(sessionStorage, SESSION_KEY) || safeGet(localStorage, DEVICE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
export function saveBirthSession(b: BirthInput) { safeSet(sessionStorage, SESSION_KEY, JSON.stringify(b)); }
export function saveBirthDevice(b: BirthInput | null) { safeSet(localStorage, DEVICE_KEY, b ? JSON.stringify(b) : null); }
export function isBirthOnDevice() { return !!safeGet(localStorage, DEVICE_KEY); }
/** 포트폴리오 데모: 실시간 공간에서 쓸 임시 닉네임(이 브라우저에만 보관) */
export function loadGuestNick() { return safeGet(localStorage, GUEST_NICK) || ''; }
export function saveGuestNick(n: string) { safeSet(localStorage, GUEST_NICK, n.trim() || null); }
export function clearBirth() { safeSet(sessionStorage, SESSION_KEY, null); safeSet(localStorage, DEVICE_KEY, null); }

export type EntryKind = 'journal' | 'wish' | 'talisman' | 'report' | 'consultation' | 'prayer';
export interface Entry {
  id: string; kind: EntryKind; title: string; body: string; mood?: string | null; data?: any;
  visibility: 'private' | 'public'; room?: string | null; clientId?: string | null; createdAt: number; updatedAt?: number; local?: boolean;
}
export type NewEntry = Omit<Entry, 'id' | 'createdAt' | 'visibility'> & { visibility?: 'private' | 'public' };

export function guestEntries(): Entry[] {
  const raw = safeGet(localStorage, GUEST_LIB);
  try { return raw ? JSON.parse(raw) : []; } catch { return []; }
}
function saveGuest(list: Entry[]) { safeSet(localStorage, GUEST_LIB, JSON.stringify(list)); }
export function clearGuestEntries() { safeSet(localStorage, GUEST_LIB, null); }

const rid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

/** 로그인 상태에 따라 서버 또는 이 브라우저에 저장 */
export async function addEntry(user: User | null, e: NewEntry): Promise<Entry> {
  if (user) {
    const r = await api<{ entry: Entry }>('/api/library/entries', { method: 'POST', body: e });
    return r.entry;
  }
  const entry: Entry = { ...e, visibility: 'private', id: rid(), clientId: rid(), createdAt: Date.now(), local: true };
  saveGuest([entry, ...guestEntries()]);
  return entry;
}
export async function listEntries(user: User | null, sort: 'newest' | 'oldest' = 'newest'): Promise<Entry[]> {
  if (user) return (await api<{ entries: Entry[] }>(`/api/library/entries?sort=${sort}`)).entries;
  const l = guestEntries();
  return sort === 'oldest' ? [...l].sort((a, b) => a.createdAt - b.createdAt) : [...l].sort((a, b) => b.createdAt - a.createdAt);
}
export async function deleteEntry(user: User | null, id: string) {
  if (user) return api(`/api/library/entries/${id}`, { method: 'DELETE' });
  saveGuest(guestEntries().filter((e) => e.id !== id));
}
export async function updateEntry(user: User | null, id: string, patch: Partial<Entry>) {
  if (user) return (await api<{ entry: Entry }>(`/api/library/entries/${id}`, { method: 'PATCH', body: patch })).entry;
  saveGuest(guestEntries().map((e) => (e.id === id ? { ...e, ...patch, visibility: 'private', updatedAt: Date.now() } : e)));
}

export function downloadJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const fmtDate = (t: number) => new Date(t).toLocaleString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// ── 아바타 외형·게스트 닉네임 소유 토큰(이 브라우저에만 저장) ──
const LOOK_KEY = 'fatelia.avatar.look', TOKEN_KEY = 'fatelia.guest.token';
export function loadLookString() { return safeGet(localStorage, LOOK_KEY) || ''; }
export function saveLookString(s: string) { safeSet(localStorage, LOOK_KEY, s || null); }
/** 닉네임을 이 브라우저가 쓰고 있음을 서버에 증명하는 비밀값(서버는 해시만 저장) */
export function guestToken() {
  let t = safeGet(localStorage, TOKEN_KEY);
  if (!t || !/^[A-Za-z0-9_-]{32,64}$/.test(t)) {
    const b = new Uint8Array(32); crypto.getRandomValues(b);
    t = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    safeSet(localStorage, TOKEN_KEY, t);
  }
  return t;
}
