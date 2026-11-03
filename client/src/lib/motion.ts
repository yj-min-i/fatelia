import { useEffect, useState } from 'react';
export function usePrefersReducedMotion() {
  const [v, setV] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setV(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return v;
}
export function isLowPowerDevice() {
  const nav: any = navigator;
  return (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || /Android|iPhone|iPad/i.test(navigator.userAgent) || (nav.deviceMemory && nav.deviceMemory < 4);
}
export function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
export type Quality = 'high' | 'low';
export function loadQuality(): Quality {
  const qp = new URLSearchParams(location.search).get('quality');
  if (qp === 'high' || qp === 'low') return qp;
  try { const q = localStorage.getItem('fatelia.quality'); if (q === 'high' || q === 'low') return q; } catch { /* ignore */ }
  return isLowPowerDevice() ? 'low' : 'high';
}
export function saveQuality(q: Quality) { try { localStorage.setItem('fatelia.quality', q); } catch { /* ignore */ } }
