// v0.5.2(Python·Swiss Ephemeris·korean-lunar-calendar)가 계산한 307개 사례와 현재 엔진을 비교하는 회귀 테스트.
// 픽스처 생성: tests/fixtures/v052-generate.py (v0.5.2 폴더에서 실행)
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { computeChart } from '../shared/engine/report';

const cases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'v052-regression.json'), 'utf8'));
const KO: Record<string, string> = { 태양: 'Sun', 달: 'Moon', 수성: 'Mercury', 금성: 'Venus', 화성: 'Mars', 목성: 'Jupiter', 토성: 'Saturn' };
const angd = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

describe(`v0.5.2 회귀 비교 (${cases.length}개 사례, 서울)`, () => {
  const results = cases.map((c: any) => ({ c, ch: computeChart({ date: c.date, time: c.time, timeUnknown: false, regionId: 'seoul', ziweiMethod: 'none', sajuDayBoundary: 'midnight', trueSolarTime: false, houseSystem: 'placidus' }) }));
  it('년주·월주·일주 전부 일치', () => {
    for (const { c, ch } of results) expect(ch.saju.pillars.slice(0, 3).map((p: any) => p.stem + p.branch)).toEqual(c.pillars.slice(0, 3));
  });
  it('시주는 23시대(야자시 규칙 차이)를 제외하고 전부 일치', () => {
    for (const { c, ch } of results) {
      const hour = Number(c.time.slice(0, 2));
      const p = ch.saju.pillars[3];
      if (hour === 23) expect(p.branch).toBe(c.pillars[3][1]); // 지지(子)는 같고 천간 규칙만 다름
      else expect(p.stem + p.branch).toBe(c.pillars[3]);
    }
  });
  it('행성 황경 차이 0.01° 미만, ASC·MC·플라시두스 커스프 차이 0.01° 미만', () => {
    for (const { c, ch } of results) {
      for (const [k, v] of Object.entries(c.bodies)) expect(angd(ch.astro.planets.find((p: any) => p.id === KO[k]).lon, v as number)).toBeLessThan(0.01);
      expect(angd(ch.astro.ascendant.lon, c.asc)).toBeLessThan(0.01);
      expect(angd(ch.astro.midheaven.lon, c.mc)).toBeLessThan(0.01);
      c.cusps.forEach((v: number, i: number) => expect(angd(ch.astro.houses.cusps[i], v)).toBeLessThan(0.01));
    }
  });
});
