// 자미두수 명반 계산 — iztro(SylarLong, MIT) 라이브러리 사용.
// iztro는 중주파(中州派) 계열의 일반적인 배치 규칙을 따르며, 다른 학파/서적과 일부 별 배치·밝기 표기가 다를 수 있다.
import { astro } from 'iztro';
import { ResolvedBirth, shiftToWall } from './time';

export interface ZiweiStar { name: string; type: string; brightness: string; mutagen: string }
export interface ZiweiPalace {
  index: number;
  name: string; // 명궁, 형제, 부처 ...
  stem: string;
  branch: string;
  isBodyPalace: boolean;
  majorStars: ZiweiStar[];
  minorStars: ZiweiStar[];
  adjectiveStars: string[];
  decadal: [number, number];
  changsheng: string;
}

export interface ZiweiAvailable {
  available: true;
  method: 'male' | 'female';
  timeIndex: number;
  timeLabel: string;
  lunarDate: string;
  chineseDate: string;
  fiveElementsClass: string;
  soulStar: string;
  bodyStar: string;
  soulPalaceBranch: string;
  bodyPalaceBranch: string;
  palaces: ZiweiPalace[];
  basis: string[];
}
export interface ZiweiUnavailable { available: false; reason: string; }
export type ZiweiResult = ZiweiAvailable | ZiweiUnavailable;

/** 시각 → iztro 시진 인덱스(0: 조자시 00~01, 1: 축시 … 11: 해시, 12: 야자시 23~24) */
export function timeIndexFromHour(h: number) {
  if (h === 23) return 12;
  if (h === 0) return 0;
  return Math.floor((h + 1) / 2);
}

export function palaceByName(z: ZiweiAvailable, name: string) {
  return z.palaces.find((p) => p.name === name || p.name === name + '궁');
}

/** 주성이 없는 공궁은 전통적으로 맞은편(대궁) 주성을 빌려 본다 */
export function effectiveMajorStars(z: ZiweiAvailable, p: ZiweiPalace) {
  if (p.majorStars.length) return { stars: p.majorStars, borrowed: false };
  const opp = z.palaces.find((q) => q.index === (p.index + 6) % 12)!;
  return { stars: opp.majorStars, borrowed: true };
}

export function computeZiwei(b: ResolvedBirth): ZiweiResult {
  if (b.hour === null) {
    return { available: false, reason: '자미두수 명반은 명궁 위치를 태어난 시진(2시간 단위)으로 정하기 때문에, 태어난 시간을 모르면 명반을 계산하지 않습니다. 임의의 시간을 넣어 계산하지 않았습니다.' };
  }
  if (b.input.ziweiMethod === 'none') {
    return { available: false, reason: '자미두수는 전통적으로 남성식/여성식 명반에 따라 대한(10년 운) 방향 등이 달라집니다. “계산 방식”에서 하나를 선택하면 명반을 계산합니다. 이 선택은 성별 정체성을 묻는 것이 아니라 전통 계산 규칙을 고르는 항목입니다.' };
  }
  const useLmt = !!b.input.trueSolarTime;
  const local = shiftToWall(b.utc, useLmt ? Math.round(b.lon * 4) : b.utcOffsetMinutes);
  const timeIndex = timeIndexFromHour(local.h);
  const dateStr = `${local.y}-${local.m}-${local.d}`;
  const a: any = astro.bySolar(dateStr, timeIndex, b.input.ziweiMethod, true, 'ko-KR');
  const palaces: ZiweiPalace[] = a.palaces.map((p: any) => ({
    index: p.index,
    name: p.name,
    stem: p.heavenlyStem,
    branch: p.earthlyBranch,
    isBodyPalace: p.isBodyPalace,
    majorStars: p.majorStars.map((s: any) => ({ name: s.name, type: s.type, brightness: s.brightness || '', mutagen: s.mutagen || '' })),
    minorStars: p.minorStars.map((s: any) => ({ name: s.name, type: s.type, brightness: s.brightness || '', mutagen: s.mutagen || '' })),
    adjectiveStars: p.adjectiveStars.map((s: any) => s.name),
    decadal: p.decadal.range,
    changsheng: p.changsheng12,
  }));
  return {
    available: true,
    method: b.input.ziweiMethod,
    timeIndex,
    timeLabel: a.time,
    lunarDate: a.lunarDate,
    chineseDate: a.chineseDate,
    fiveElementsClass: a.fiveElementsClass,
    soulStar: a.soul,
    bodyStar: a.body,
    soulPalaceBranch: a.earthlyBranchOfSoulPalace,
    bodyPalaceBranch: a.earthlyBranchOfBodyPalace,
    palaces,
    basis: [
      `명반 계산: iztro 라이브러리(중주파 계열 규칙), ${b.input.ziweiMethod === 'male' ? '남성식' : '여성식'} 명반, 윤달은 월 중간 기준 분할(fixLeap) 적용.`,
      `시진: ${a.time} (${useLmt ? '경도 보정 지방평균태양시' : '현지 표준시'} ${String(local.h).padStart(2, '0')}:${String(local.mi).padStart(2, '0')} 기준). 시진 경계(홀수 시 정각) 근처 출생은 결과가 바뀔 수 있습니다.`,
      '별의 밝기(묘·왕·득·리·평·불·함 등) 표기는 iztro의 기본 표를 그대로 사용했습니다.',
    ],
  };
}
