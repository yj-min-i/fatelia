// 3D 위치를 화면 좌표로 투영해 DOM 라벨(닉네임·말풍선·공개 소원)을 표시하는 가벼운 오버레이.
// (매 프레임 React 렌더 없이 DOM 스타일만 갱신)
import { createContext, useContext, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { HumanState as AvatarState } from './HumanAvatar';
import { camMode } from './worldState';

export interface LabelEntry { pos: THREE.Vector3; el: HTMLDivElement | null; state?: AvatarState; maxDist?: number }
export type LabelRegistry = Map<string, LabelEntry>;

export const LabelContext = createContext<LabelRegistry | null>(null);
export const useLabels = () => useContext(LabelContext);

export function useLabelEntry(id: string | null, maxDist = 40) {
  const reg = useLabels();
  const entry = useRef<LabelEntry | null>(null);
  if (reg && id && !entry.current) {
    entry.current = reg.get(id) || { pos: new THREE.Vector3(0, -999, 0), el: null, maxDist };
    reg.set(id, entry.current);
  }
  useEffect(() => () => { if (id) reg?.delete(id); }, [reg, id]);
  return entry.current;
}

const v = new THREE.Vector3();

export function LabelProjector({ registry }: { registry: LabelRegistry }) {
  const { camera, size } = useThree();
  useFrame(() => {
    const now = performance.now();
    for (const [id, e] of registry) {
      const el = e.el;
      if (!el) continue;
      if (id === 'me' && camMode.current === 'first') { el.style.display = 'none'; continue; }
      v.copy(e.pos);
      const dist = camera.position.distanceTo(v);
      v.project(camera);
      if (v.z > 1 || dist > (e.maxDist ?? 40) || e.pos.y < -100) { el.style.display = 'none'; continue; }
      el.style.display = 'flex';
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      const sc = Math.max(0.55, Math.min(1.15, 12 / dist));
      el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(3)})`;
      el.style.zIndex = String(Math.round(1000 - dist * 10));
      const s = e.state;
      if (s) {
        const bubble = el.querySelector<HTMLDivElement>('[data-bubble]');
        const bAge = s.bubbleAt ? (now - s.bubbleAt) / 1000 : 99;
        if (bubble) {
          if (bAge < 6) { if (bubble.textContent !== s.bubble) bubble.textContent = s.bubble || ''; bubble.style.display = 'block'; bubble.style.opacity = String(Math.min(1, (6 - bAge) * 2)); }
          else bubble.style.display = 'none';
        }
      }
    }
  });
  return null;
}

export interface LabelItem { id: string; kind: 'player' | 'wish' | 'spot'; text: string; sub?: string; me?: boolean; pos?: [number, number, number]; onClick?: () => void; maxDist?: number }
export function LabelLayer({ registry, items }: { registry: LabelRegistry; items: LabelItem[] }) {
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 2 }} >
      {items.map((it) => (
        <div key={it.id} ref={(el) => {
          let e = registry.get(it.id); if (!e) { e = { pos: new THREE.Vector3(0, -999, 0), el: null }; registry.set(it.id, e); }
          e.el = el; if (it.pos) e.pos.set(...it.pos); if (it.maxDist) e.maxDist = it.maxDist;
        }}
          aria-hidden={it.kind !== 'spot'}
          style={{ position: 'absolute', left: 0, top: 0, display: 'none', flexDirection: 'column', alignItems: 'center', transformOrigin: '50% 100%', willChange: 'transform' }}>
          {it.kind === 'player' ? (
            <>
              <div data-bubble="" className="bubble" style={{ display: 'none' }} />
              <div className="nameplate" style={it.me ? { borderColor: '#EEB7DA' } : undefined}>{it.text}</div>
            </>
          ) : it.kind === 'spot' ? (
            <button type="button" className="spot-tag" style={{ pointerEvents: 'auto' }} onClick={it.onClick} title="누르면 그곳으로 가서 시작해요">✧ {it.text}{it.sub && <span className="spot-sub">{it.sub}</span>}</button>
          ) : (
            <div className="wish-tag">✧ {it.text}{it.sub && <div style={{ opacity: 0.6, fontSize: 10 }}>— {it.sub}</div>}</div>
          )}
        </div>
      ))}
    </div>
  );
}
