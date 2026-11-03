export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      signal: opts.signal,
      headers: { 'content-type': 'application/json', 'x-fatelia-request': '1', ...opts.headers },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, 'network', '서버에 연결할 수 없습니다. 서버가 실행 중인지(npm run dev) 확인해 주세요.');
  }
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!r.ok) throw new ApiError(r.status, json?.error || 'error', json?.message || (r.status === 404 || r.status === 502 || r.status === 504 ? '서버 API에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해 주세요.' : `요청에 실패했습니다 (${r.status})`));
  return json as T;
}

/** POST 요청의 SSE 응답을 읽는다 */
export async function streamSse(path: string, body: unknown, signal: AbortSignal, onEvent: (event: string, data: any) => void) {
  const r = await fetch(path, { method: 'POST', credentials: 'same-origin', signal, headers: { 'content-type': 'application/json', 'x-fatelia-request': '1' }, body: JSON.stringify(body) });
  if (!r.ok || !r.body) {
    let msg = `요청 실패 (${r.status})`;
    try { msg = (await r.json()).message || msg; } catch { /* ignore */ }
    throw new ApiError(r.status, 'stream', msg);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1] || 'message';
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (data) onEvent(ev, JSON.parse(data));
    }
  }
}
