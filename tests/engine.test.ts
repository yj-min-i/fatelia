import { describe, it, expect } from 'vitest';
import { computeChart, buildAllChapters } from '../shared/engine/report';
import { validateBirth, normalizeDateText, normalizeTimeText, resolveBirth, BirthInput, tzOffsetMinutes } from '../shared/engine/time';
import { dayGanzhi } from '../shared/engine/saju';
import { ascMc, eclipticLongitude } from '../shared/engine/astrology';
import { timeIndexFromHour } from '../shared/engine/ziwei';
import { dailyContent, personalDaily } from '../shared/engine/daily';

const base: BirthInput = { date: '1997-09-14', time: '13:49', timeUnknown: false, regionId: 'seoul', ziweiMethod: 'female', sajuDayBoundary: 'midnight', trueSolarTime: false };
const today = new Date('2026-11-02T00:00:00Z');

describe('입력 검증 — 직접 타이핑', () => {
  it('1997-09-14 과 13:49 를 유효하게 처리', () => {
    expect(validateBirth(base, today)).toEqual({});
  });
  it('자유 형식 날짜/시간 정규화', () => {
    expect(normalizeDateText('19970914')).toBe('1997-09-14');
    expect(normalizeDateText('1997.9.14')).toBe('1997-09-14');
    expect(normalizeDateText('2006/1/7')).toBe('2006-01-07');
    expect(normalizeTimeText('1349')).toBe('13:49');
    expect(normalizeTimeText('8:05')).toBe('08:05');
  });
  it('존재하지 않는 날짜·윤년·시간 형식 오류', () => {
    expect(validateBirth({ ...base, date: '2023-02-29' }, today).date).toMatch(/윤년/);
    expect(validateBirth({ ...base, date: '2024-02-29' }, today).date).toBeUndefined();
    expect(validateBirth({ ...base, date: '2006-04-31' }, today).date).toMatch(/존재하지 않는 날짜/);
    expect(validateBirth({ ...base, time: '24:10' }, today).time).toMatch(/시간 형식 오류/);
    expect(validateBirth({ ...base, time: '8시' }, today).time).toMatch(/시간 형식 오류/);
    expect(validateBirth({ ...base, regionId: '' }, today).region).toMatch(/출생 지역 미선택/);
    expect(validateBirth({ ...base, date: '2030-01-01' }, today).date).toMatch(/미래/);
  });
  it('시간 모름이면 시간 오류를 검사하지 않음', () => {
    expect(validateBirth({ ...base, time: '', timeUnknown: true }, today)).toEqual({});
  });
});

describe('시간대 처리(IANA tzdb)', () => {
  it('현재 한국은 UTC+9', () => {
    expect(tzOffsetMinutes(Date.UTC(1997, 8, 14), 'Asia/Seoul')).toBe(540);
  });
  it('1988년 서머타임(UTC+10) 반영', () => {
    expect(tzOffsetMinutes(Date.UTC(1988, 6, 1), 'Asia/Seoul')).toBe(600);
  });
  it('1955년 UTC+8:30 시기 반영', () => {
    expect(tzOffsetMinutes(Date.UTC(1955, 0, 15), 'Asia/Seoul')).toBe(510);
  });
  it('출생 순간 UTC 변환', () => {
    const r = resolveBirth(base);
    expect(r.utc.toISOString()).toBe('1997-09-14T04:49:00.000Z');
  });
});

describe('사주 — 알려진 값과 대조', () => {
  it('2000-01-01 일주는 戊午', () => {
    expect(dayGanzhi(2000, 1, 1).ganzhi).toBe('戊午');
  });
  it('1997-09-14 13:49 서울: 丁丑년 己酉월 己未일 辛未시 (v0.5.2 기준값과 같음)', () => {
    const c = computeChart(base, today);
    expect(c.saju.pillars.map((p) => p.stem + p.branch)).toEqual(['丁丑', '己酉', '己未', '辛未']);
    // 丁壬년 → 寅월이 壬寅으로 시작하므로 酉월은 己酉 (월건 규칙과 일치)
    expect(c.saju.dayMaster.element).toBe('토');
    expect(c.saju.pillars[0].stemTenGod).toBe('편인'); // 丁(음화)은 己(음토)를 생 → 음양 같음 → 편인
  });
  it('입춘 경계: 1984-02-04 입춘 이전/이후 년주', () => {
    const before = computeChart({ ...base, date: '1984-02-01', time: '12:00' }, today);
    const after = computeChart({ ...base, date: '1984-02-10', time: '12:00' }, today);
    expect(before.saju.pillars[0].stem + before.saju.pillars[0].branch).toBe('癸亥');
    expect(after.saju.pillars[0].stem + after.saju.pillars[0].branch).toBe('甲子');
  });
  it('시간 모름: 시주를 만들지 않음, 대운 생략', () => {
    const c = computeChart({ ...base, timeUnknown: true, time: '' }, today);
    expect(c.saju.pillars).toHaveLength(3);
    expect(c.saju.hourPillarUnavailable).toBe(true);
    expect(c.saju.luck).toBeNull();
  });
  it('시간 모름 + 절입일: 월주 불확정 경고', () => {
    // 2006년 한로(寒露)는 10월 8일 — 하루 중 절입
    const c = computeChart({ ...base, date: '2006-10-08', timeUnknown: true, time: '' }, today);
    expect(c.saju.monthUncertain).toMatch(/절기/);
  });
  it('23시 일주 경계 옵션', () => {
    const mid = computeChart({ ...base, time: '23:30', sajuDayBoundary: 'midnight' }, today);
    const zi = computeChart({ ...base, time: '23:30', sajuDayBoundary: 'zi23' }, today);
    expect(mid.saju.pillars[2].stem + mid.saju.pillars[2].branch).toBe('己未');
    expect(zi.saju.pillars[2].stem + zi.saju.pillars[2].branch).toBe('庚申');
  });
  it('대운: 계산 방식 선택 시 산출', () => {
    const c = computeChart(base, today);
    expect(c.saju.luck?.cycles.length).toBeGreaterThan(0);
    const none = computeChart({ ...base, ziweiMethod: 'none' }, today);
    expect(none.saju.luck).toBeNull();
    expect(none.saju.luckUnavailableReason).toMatch(/성별 정체성/);
  });
});

describe('자미두수', () => {
  it('시진 인덱스', () => {
    expect(timeIndexFromHour(0)).toBe(0);
    expect(timeIndexFromHour(8)).toBe(4);
    expect(timeIndexFromHour(23)).toBe(12);
    expect(timeIndexFromHour(1)).toBe(1);
    expect(timeIndexFromHour(22)).toBe(11);
  });
  it('명반 12궁 생성', () => {
    const c = computeChart(base, today);
    expect(c.ziwei.available).toBe(true);
    if (c.ziwei.available) {
      expect(c.ziwei.palaces).toHaveLength(12);
      expect(c.ziwei.palaces.some((p) => p.name.includes('명'))).toBe(true);
      expect(c.ziwei.palaces.flatMap((p) => p.majorStars).length).toBe(14);
    }
  });
  it('시간 모름 / 방식 미선택 시 계산 불가 사유', () => {
    const a = computeChart({ ...base, timeUnknown: true, time: '' }, today);
    expect(a.ziwei.available).toBe(false);
    const b = computeChart({ ...base, ziweiMethod: 'none' }, today);
    expect(b.ziwei.available).toBe(false);
    if (!b.ziwei.available) expect(b.ziwei.reason).toMatch(/성별 정체성/);
  });
});

describe('서양 점성술', () => {
  it('2024 춘분(03-20 03:06 UTC) 태양 황경 ≈ 0°', () => {
    const lon = eclipticLongitude('Sun', new Date('2024-03-20T03:06:00Z'));
    const d = Math.min(lon, 360 - lon);
    expect(d).toBeLessThan(0.05);
  });
  it('1997-09-14 태양은 처녀자리', () => {
    const c = computeChart(base, today);
    expect(c.astro.planets[0].signName).toBe('처녀자리');
  });
  it('ASC 공식: 적도에서 RAMC 0° → ASC 90°, MC 0°', () => {
    const r = ascMc(0, 23.44, 0);
    expect(r.asc).toBeCloseTo(90, 5);
    expect(r.mc).toBeCloseTo(0, 5);
  });
  it('시간 있으면 ASC·하우스, 시간 모르면 계산 불가 표시', () => {
    const c = computeChart(base, today);
    expect(c.astro.ascendant).not.toBeNull();
    expect(c.astro.houses?.system).toBe('placidus');
    const u = computeChart({ ...base, timeUnknown: true, time: '' }, today);
    expect(u.astro.ascendant).toBeNull();
    expect(u.astro.timeDependentUnavailable).toMatch(/상승궁/);
  });
});

describe('여섯 분야 리포트', () => {
  it('6개 챕터가 서로 다른 내용과 근거를 가짐', () => {
    const c = computeChart(base, today);
    const reps = buildAllChapters(c);
    expect(reps).toHaveLength(6);
    const sigs = reps.map((r) => JSON.stringify([r.sections.map((s) => s.facts), r.questions]));
    expect(new Set(sigs).size).toBe(6);
    for (const r of reps) {
      expect(r.sections.find((s) => s.system === 'saju')!.facts.length).toBeGreaterThan(0);
      expect(r.questions.length).toBeGreaterThan(0);
      expect(r.limits.length).toBeGreaterThan(0);
    }
  });
  it('다른 출생 정보면 리포트가 달라짐', () => {
    const a = buildAllChapters(computeChart(base, today));
    const b = buildAllChapters(computeChart({ ...base, date: '1995-03-02', time: '19:40', regionId: 'busan' }, today));
    expect(JSON.stringify(a[0].sections)).not.toEqual(JSON.stringify(b[0].sections));
  });
  it('요약에는 생년월일 원문이 들어가지 않음', () => {
    const reps = buildAllChapters(computeChart(base, today));
    for (const r of reps) expect(r.summary).not.toContain('1997-09-14');
  });
});

describe('오늘의 별빛', () => {
  it('날짜별로 결정적이며 일진은 실제 계산', () => {
    const a = dailyContent('2026-11-02');
    expect(dailyContent('2026-11-02')).toEqual(a);
    expect(a.iljin.ganzhi).toHaveLength(2);
  });
  it('사주 맞춤: 같은 날이라도 일간이 다르면 십신·부적이 달라지고, 같은 사람은 매번 같은 결과', () => {
    const date = '2026-11-02';
    const sig = (b: typeof base) => { const c = computeChart(b, today); const d = c.saju.available ? c.saju.pillars.find((p) => p.key === 'day')! : null; return c.saju.available && d ? { dayStem: d.stem, dayBranch: d.branch, dayElement: c.saju.dayMaster.element, missing: c.saju.missingElements, signature: c.saju.pillars.map((p) => p.stem + p.branch).join('') } : null; };
    const people = ['1997-09-14', '1997-09-15', '1997-09-16', '1997-09-17', '1997-09-18'].map((date) => sig({ ...base, date })!);
    const results = people.map((p) => personalDaily(date, p));
    expect(new Set(results.map((r) => r.personal.tenGod)).size).toBeGreaterThan(2);
    expect(new Set(results.map((r) => r.talisman.name)).size).toBeGreaterThan(2);
    expect(personalDaily(date, people[0])).toEqual(results[0]);
    expect(results[0].iljin).toEqual(dailyContent(date).iljin); // 일진 계산은 공통
  });
});
