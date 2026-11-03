// 서양 점성술(트로피컬, 지구중심) 차트 계산.
// 천체 위치: astronomy-engine(Don Cross, MIT) — 참값 황도좌표(true ecliptic of date), 광행차 보정 포함.
// 상승궁(ASC)·중천(MC): 겉보기 항성시 + 출생지 경도로 RAMC를 구하고 표준 구면삼각 공식으로 계산.
// 하우스: 등분 하우스(Equal House, ASC에서 30°씩). 플라시두스 등 다른 체계와 결과가 다르다.
import * as A from 'astronomy-engine';
import { ResolvedBirth } from './time';

export const SIGNS = ['양자리', '황소자리', '쌍둥이자리', '게자리', '사자자리', '처녀자리', '천칭자리', '전갈자리', '사수자리', '염소자리', '물병자리', '물고기자리'];
export const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
export const SIGN_ELEMENT = ['불', '흙', '공기', '물', '불', '흙', '공기', '물', '불', '흙', '공기', '물'] as const;

export const PLANETS = [
  { id: 'Sun', ko: '태양', glyph: '☉' },
  { id: 'Moon', ko: '달', glyph: '☽' },
  { id: 'Mercury', ko: '수성', glyph: '☿' },
  { id: 'Venus', ko: '금성', glyph: '♀' },
  { id: 'Mars', ko: '화성', glyph: '♂' },
  { id: 'Jupiter', ko: '목성', glyph: '♃' },
  { id: 'Saturn', ko: '토성', glyph: '♄' },
  { id: 'Uranus', ko: '천왕성', glyph: '♅' },
  { id: 'Neptune', ko: '해왕성', glyph: '♆' },
  { id: 'Pluto', ko: '명왕성', glyph: '♇' },
] as const;
export type PlanetId = (typeof PLANETS)[number]['id'];

export const ASPECTS = [
  { id: 'conjunction', ko: '합(0°)', angle: 0, orb: 8 },
  { id: 'sextile', ko: '육분(60°)', angle: 60, orb: 5 },
  { id: 'square', ko: '사각(90°)', angle: 90, orb: 7 },
  { id: 'trine', ko: '삼분(120°)', angle: 120, orb: 7 },
  { id: 'opposition', ko: '충(180°)', angle: 180, orb: 8 },
] as const;

export interface PlanetPos {
  id: PlanetId; ko: string; glyph: string;
  lon: number; sign: number; signName: string; degInSign: number;
  retrograde: boolean; house: number | null; uncertain: boolean;
}
export interface Aspect { a: PlanetId | 'ASC' | 'MC'; b: PlanetId | 'ASC' | 'MC'; type: string; ko: string; exact: number; orb: number; uncertain: boolean }
export type HouseSystem = 'placidus' | 'equal' | 'whole';
export const HOUSE_SYSTEM_LABEL: Record<HouseSystem, string> = { placidus: '플라시두스(Placidus)', equal: '등분 하우스(Equal)', whole: '홀사인(Whole Sign)' };

export interface AstrologyResult {
  planets: PlanetPos[];
  ascendant: null | { lon: number; sign: number; signName: string; degInSign: number };
  midheaven: null | { lon: number; sign: number; signName: string; degInSign: number };
  houses: null | { system: HouseSystem; label: string; cusps: number[] };
  aspects: Aspect[];
  timeDependentUnavailable: string | null;
  moonSignUncertain: string | null;
  basis: string[];
}

const norm = (x: number) => ((x % 360) + 360) % 360;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function signOf(lon: number) {
  const l = norm(lon);
  const sign = Math.floor(l / 30);
  return { lon: l, sign, signName: SIGNS[sign], degInSign: l - sign * 30 };
}

export function formatDeg(d: number) {
  const whole = Math.floor(d);
  const min = Math.floor((d - whole) * 60);
  return `${whole}°${String(min).padStart(2, '0')}′`;
}

export function eclipticLongitude(id: PlanetId, date: Date): number {
  if (id === 'Sun') return A.SunPosition(date).elon;
  if (id === 'Moon') return A.EclipticGeoMoon(date).lon;
  return A.Ecliptic(A.GeoVector(id as A.Body, date, true)).elon;
}

/** 적경(도) → 황경(도): 황도 위의 점 */
function raToLon(raDeg: number, oblDeg: number) {
  const ra = rad(raDeg), e = rad(oblDeg);
  return norm(deg(Math.atan2(Math.sin(ra), Math.cos(ra) * Math.cos(e))));
}

/** 플라시두스 하우스 커스프(반호 분할, 반복 계산). 극권(|위도|>66°)에서는 정의되지 않음 → null */
export function placidusCusps(ramcDeg: number, oblDeg: number, latDeg: number, asc: number, mc: number): number[] | null {
  if (Math.abs(latDeg) > 66) return null;
  const e = rad(oblDeg), phi = rad(latDeg);
  const cusp = (fraction: number, below: boolean) => {
    // 위(11·12): RA = RAMC + f·SDA, 아래(2·3): RA = RAMC + 180 − f·SNA (IC 기준)
    let lon = norm(ramcDeg + (below ? 180 : 0));
    for (let i = 0; i < 60; i++) {
      const dec = Math.asin(Math.sin(e) * Math.sin(rad(lon)));
      const x = Math.tan(phi) * Math.tan(dec);
      if (Math.abs(x) >= 1) return NaN;
      const ad = deg(Math.asin(x));
      const ra = below ? ramcDeg + 180 - fraction * (90 - ad) : ramcDeg + fraction * (90 + ad);
      const next = raToLon(norm(ra), oblDeg);
      if (Math.abs(((next - lon + 540) % 360) - 180) < 1e-9) { lon = next; break; }
      lon = next;
    }
    return lon;
  };
  const c11 = cusp(1 / 3, false), c12 = cusp(2 / 3, false), c2 = cusp(2 / 3, true), c3 = cusp(1 / 3, true);
  if ([c11, c12, c2, c3].some(Number.isNaN)) return null;
  return [asc, c2, c3, norm(mc + 180), norm(c11 + 180), norm(c12 + 180), norm(asc + 180), norm(c2 + 180), norm(c3 + 180), mc, c11, c12];
}

/** RAMC(도), 진황도경사(도), 위도 → ASC, MC */
export function ascMc(ramcDeg: number, oblDeg: number, latDeg: number) {
  const r = rad(ramcDeg), e = rad(oblDeg), f = rad(latDeg);
  const mc = norm(deg(Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(e))));
  const asc = norm(deg(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(e) + Math.tan(f) * Math.sin(e)))));
  return { asc, mc };
}

/** 커스프 목록에서 황경이 속한 하우스(1~12) */
export function houseOf(lon: number, cusps: number[]) {
  for (let i = 0; i < 12; i++) {
    const a = cusps[i], b = cusps[(i + 1) % 12];
    const span = norm(b - a), off = norm(lon - a);
    if (off < span) return i + 1;
  }
  return 1;
}

export function computeAstrology(b: ResolvedBirth): AstrologyResult {
  const date = b.utc;
  const timeKnown = b.hour !== null;
  const basis = [
    '천체 위치는 astronomy-engine으로 계산한 지구중심·트로피컬(춘분점 기준) 참값 황경입니다.',
    `출생 순간 UTC ${date.toISOString().replace('T', ' ').slice(0, 16)} (현지 오프셋 UTC${b.utcOffsetMinutes >= 0 ? '+' : ''}${b.utcOffsetMinutes / 60}).`,
  ];
  const planets: PlanetPos[] = PLANETS.map((p) => {
    const lon = eclipticLongitude(p.id, date);
    const before = eclipticLongitude(p.id, new Date(date.getTime() - 12 * 3600000));
    const after = eclipticLongitude(p.id, new Date(date.getTime() + 12 * 3600000));
    let delta = after - before;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const s = signOf(lon);
    return { id: p.id, ko: p.ko, glyph: p.glyph, lon: s.lon, sign: s.sign, signName: s.signName, degInSign: s.degInSign, retrograde: p.id !== 'Sun' && p.id !== 'Moon' && delta < 0, house: null, uncertain: false };
  });

  let ascendant: AstrologyResult['ascendant'] = null;
  let midheaven: AstrologyResult['midheaven'] = null;
  let houses: AstrologyResult['houses'] = null;
  let timeDependentUnavailable: string | null = null;
  let moonSignUncertain: string | null = null;

  if (timeKnown) {
    const gast = A.SiderealTime(date); // 그리니치 겉보기 항성시(시간)
    const ramc = norm(gast * 15 + b.lon);
    const obl = A.e_tilt(A.MakeTime(date)).tobl;
    const { asc, mc } = ascMc(ramc, obl, b.lat);
    ascendant = signOf(asc);
    midheaven = signOf(mc);
    let system: HouseSystem = b.input.houseSystem || 'placidus';
    let cusps: number[] | null = null;
    if (system === 'placidus') {
      cusps = placidusCusps(ramc, obl, b.lat, asc, mc);
      if (!cusps) { system = 'equal'; basis.push('이 위도에서는 플라시두스 하우스가 정의되지 않아 등분 하우스로 대체했습니다.'); }
    }
    if (system === 'whole') { const s0 = Math.floor(asc / 30) * 30; cusps = Array.from({ length: 12 }, (_, i) => norm(s0 + i * 30)); }
    if (!cusps) cusps = Array.from({ length: 12 }, (_, i) => norm(asc + i * 30));
    houses = { system, label: HOUSE_SYSTEM_LABEL[system], cusps };
    for (const p of planets) p.house = houseOf(p.lon, cusps);
    basis.push(`상승궁·중천: 출생지 위도 ${b.lat.toFixed(2)}°, 경도 ${b.lon.toFixed(2)}° 기준. 하우스: ${HOUSE_SYSTEM_LABEL[system]}.`);
    if (Math.abs(b.lat) > 66) basis.push('극지방에 가까운 위도에서는 상승궁 계산이 불안정할 수 있습니다.');
  } else {
    timeDependentUnavailable = '태어난 시간을 모르기 때문에 상승궁(ASC), 중천(MC), 하우스는 계산하지 않았습니다. 행성 위치는 현지 정오 기준이며 하루 동안 크게 움직이는 달은 오차가 있을 수 있습니다.';
    const offset = b.utcOffsetMinutes;
    const startUtc = new Date(Date.UTC(b.year, b.month - 1, b.day, 0, 0) - offset * 60000);
    const endUtc = new Date(Date.UTC(b.year, b.month - 1, b.day, 23, 59) - offset * 60000);
    const m0 = signOf(eclipticLongitude('Moon', startUtc)), m1 = signOf(eclipticLongitude('Moon', endUtc));
    const moon = planets.find((p) => p.id === 'Moon')!;
    moon.uncertain = true;
    if (m0.sign !== m1.sign) {
      moonSignUncertain = `출생일 하루 동안 달이 ${m0.signName}에서 ${m1.signName}로 이동했습니다. 태어난 시간 없이는 달 별자리를 확정할 수 없습니다.`;
    }
  }

  const points: { id: Aspect['a']; lon: number; uncertain: boolean }[] = planets.map((p) => ({ id: p.id, lon: p.lon, uncertain: p.uncertain }));
  if (ascendant) points.push({ id: 'ASC', lon: ascendant.lon, uncertain: false });
  if (midheaven) points.push({ id: 'MC', lon: midheaven.lon, uncertain: false });
  const aspects: Aspect[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if ((points[i].id === 'ASC' && points[j].id === 'MC')) continue;
      let diff = Math.abs(points[i].lon - points[j].lon);
      if (diff > 180) diff = 360 - diff;
      for (const asp of ASPECTS) {
        const orb = Math.abs(diff - asp.angle);
        if (orb <= asp.orb) {
          aspects.push({ a: points[i].id, b: points[j].id, type: asp.id, ko: asp.ko, exact: diff, orb, uncertain: points[i].uncertain || points[j].uncertain });
          break;
        }
      }
    }
  }
  aspects.sort((x, y) => x.orb - y.orb);
  basis.push('주요 각(aspect) 허용 오차: 합·충 8°, 사각·삼분 7°, 육분 5°.');
  return { planets, ascendant, midheaven, houses, aspects, timeDependentUnavailable, moonSignUncertain, basis };
}

export function planetById(r: AstrologyResult, id: PlanetId) {
  return r.planets.find((p) => p.id === id)!;
}
