// 서버 간 메시지 브로커 — 단일 서버는 메모리, 여러 서버는 Redis(REDIS_URL)를 사용.
// 실시간 방 상태(접속자 목록·촛불)와 이벤트(이동·채팅·공개 소원)를 노드끼리 공유한다.
import { EventEmitter } from 'node:events';
import { config } from './config';

export type Handler = (msg: any) => void;
export interface Broker {
  kind: 'memory' | 'redis';
  publish(channel: string, msg: unknown): Promise<void>;
  subscribe(channel: string, fn: Handler): Promise<() => Promise<void>>;
  hset(key: string, field: string, value: string): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
  hgetall(key: string): Promise<Record<string, string>>;
  close(): Promise<void>;
}

/** 같은 프로세스 안의 브로커. 여러 "노드"가 같은 인스턴스를 공유하면 다중 서버 상황을 재현할 수 있다(테스트용). */
export class MemoryBroker implements Broker {
  kind = 'memory' as const;
  private em = new EventEmitter();
  private hashes = new Map<string, Map<string, string>>();
  constructor() { this.em.setMaxListeners(0); }
  async publish(channel: string, msg: unknown) {
    const data = JSON.stringify(msg); // 네트워크 전송처럼 직렬화
    setImmediate(() => this.em.emit(channel, JSON.parse(data)));
  }
  async subscribe(channel: string, fn: Handler) {
    this.em.on(channel, fn);
    return async () => { this.em.off(channel, fn); };
  }
  async hset(key: string, field: string, value: string) {
    if (!this.hashes.has(key)) this.hashes.set(key, new Map());
    this.hashes.get(key)!.set(field, value);
  }
  async hdel(key: string, field: string) { this.hashes.get(key)?.delete(field); }
  async hgetall(key: string) { return Object.fromEntries(this.hashes.get(key) ?? []); }
  async close() { this.em.removeAllListeners(); }
}

export class RedisBroker implements Broker {
  kind = 'redis' as const;
  private handlers = new Map<string, Set<Handler>>();
  constructor(private pub: any, private sub: any, private prefix = 'fatelia:') {
    this.sub.on('message', (ch: string, raw: string) => {
      const set = this.handlers.get(ch.slice(this.prefix.length));
      if (!set) return;
      let msg: unknown;
      try { msg = JSON.parse(raw); } catch { return; }
      for (const fn of set) fn(msg);
    });
  }
  async publish(channel: string, msg: unknown) { await this.pub.publish(this.prefix + channel, JSON.stringify(msg)); }
  async subscribe(channel: string, fn: Handler) {
    let set = this.handlers.get(channel);
    if (!set) { set = new Set(); this.handlers.set(channel, set); await this.sub.subscribe(this.prefix + channel); }
    set.add(fn);
    return async () => {
      set!.delete(fn);
      if (!set!.size) { this.handlers.delete(channel); await this.sub.unsubscribe(this.prefix + channel); }
    };
  }
  async hset(key: string, field: string, value: string) { await this.pub.hset(this.prefix + key, field, value); await this.pub.expire(this.prefix + key, 3600); }
  async hdel(key: string, field: string) { await this.pub.hdel(this.prefix + key, field); }
  async hgetall(key: string) { return (await this.pub.hgetall(this.prefix + key)) || {}; }
  async close() { await this.sub.quit().catch(() => {}); await this.pub.quit().catch(() => {}); }
}

export async function createBroker(url = config.redisUrl): Promise<Broker> {
  if (!url) return new MemoryBroker();
  if (url === 'mock') { // 테스트: ioredis-mock(프로세스 내 Redis 흉내)
    const Mock = (await import('ioredis-mock')).default as any;
    return new RedisBroker(new Mock(), new Mock());
  }
  const Redis = (await import('ioredis')).default as any;
  const pub = new Redis(url, { maxRetriesPerRequest: 3 });
  const sub = new Redis(url, { maxRetriesPerRequest: null });
  return new RedisBroker(pub, sub);
}
