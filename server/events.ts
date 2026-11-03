// 서비스 전역 이벤트(공개 소원 추가/삭제, 계정 정지 등)를 브로커의 'bus' 채널로 모든 노드에 전달
import type { Broker } from './broker';

export type BusEvent =
  | { t: 'public-wish'; wish: { id: string; body: string; kind: string; nickname: string; createdAt: number; room: string } }
  | { t: 'public-wish-removed'; id: string; room: string }
  | { t: 'kick-user'; userId: string; code: number; reason?: string };

export interface Events { emit(e: BusEvent): void; on(fn: (e: BusEvent) => void): Promise<() => Promise<void>> }

export function createEvents(broker: Broker): Events {
  return {
    emit: (e) => { broker.publish('bus', e).catch((err) => console.error('[bus] publish 실패', err?.message)); },
    on: (fn) => broker.subscribe('bus', fn),
  };
}
