// 사주명리학 계산.
// - 천간·지지 산출: lunar-javascript(6tail, MIT) 사용.
// - 년주·월주: 절기 경계가 시각에 좌우되므로, 출생 순간(UTC)을 라이브러리 내부 기준인 중국 표준시(UTC+8) 벽시계로 바꿔 계산한다.
// - 일주·시주: 출생지 현지 시각(옵션에 따라 표준시 또는 경도 보정 지방평균태양시)으로 계산한다.
// - 대운: 순행/역행이 전통적으로 성별 구분(양남음녀)에 따르므로, 사용자가 '남성식/여성식' 계산을 선택한 경우에만 산출한다.
import lunar from 'lunar-javascript';
import { ResolvedBirth, shiftToWall } from './time';

const { Solar } = lunar as any;

export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const STEMS_KO = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const BRANCHES_KO = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
export const BRANCH_ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];

export type Element = '목' | '화' | '토' | '금' | '수';
export const ELEMENTS: Element[] = ['목', '화', '토', '금', '수'];
export const ELEMENT_HANJA: Record<Element, string> = { 목: '木', 화: '火', 토: '土', 금: '金', 수: '水' };

const STEM_ELEMENT: Element[] = ['목', '목', '화', '화', '토', '토', '금', '금', '수', '수'];
const BRANCH_ELEMENT: Element[] = ['수', '토', '목', '목', '토', '화', '화', '토', '금', '금', '토', '수'];
// 지장간(본기 포함). 학파마다 여기·중기 표기에 차이가 있을 수 있어 대표적인 구성을 사용.
const HIDDEN_STEMS: string[][] = [
  ['癸'], ['癸', '辛', '己'], ['戊', '丙', '甲'], ['乙'], ['乙', '癸', '戊'], ['戊', '庚', '丙'],
  ['丙', '己', '丁'], ['丁', '乙', '己'], ['戊', '壬', '庚'], ['辛'], ['辛', '丁', '戊'], ['戊', '甲', '壬'],
];

export const TEN_GODS = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'] as const;
export type TenGod = (typeof TEN_GODS)[number];

export const GENERATES: Record<Element, Element> = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };
export const CONTROLS: Record<Element, Element> = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };

export function stemElement(stem: string): Element { return STEM_ELEMENT[STEMS.indexOf(stem)]; }
export function branchElement(branch: string): Element { return BRANCH_ELEMENT[BRANCHES.indexOf(branch)]; }
export function stemYang(stem: string) { return STEMS.indexOf(stem) % 2 === 0; }
export function branchYang(branch: string) { return BRANCHES.indexOf(branch) % 2 === 0; }
export function stemKo(stem: string) { return STEMS_KO[STEMS.indexOf(stem)]; }
export function branchKo(branch: string) { return BRANCHES_KO[BRANCHES.indexOf(branch)]; }
export function ganzhiKo(gz: string) { return stemKo(gz[0]) + branchKo(gz[1]); }

/** 일간(dayStem) 기준으로 대상 오행·음양의 십신 */
export function tenGod(dayStem: string, targetElement: Element, targetYang: boolean): TenGod {
  const me = stemElement(dayStem);
  const same = stemYang(dayStem) === targetYang;
  if (targetElement === me) return same ? '비견' : '겁재';
  if (GENERATES[me] === targetElement) return same ? '식신' : '상관';
  if (CONTROLS[me] === targetElement) return same ? '편재' : '정재';
  if (CONTROLS[targetElement] === me) return same ? '편관' : '정관';
  return same ? '편인' : '정인'; // 나를 생하는 오행
}

export interface Pillar {
  key: 'year' | 'month' | 'day' | 'hour';
  label: string;
  stem: string;
  branch: string;
  ko: string;
  stemElement: Element;
  branchElement: Element;
  stemYang: boolean;
  branchYang: boolean;
  stemTenGod: TenGod | '일간';
  branchTenGod: TenGod;
  hiddenStems: { stem: string; ko: string; element: Element; tenGod: TenGod }[];
  nayin?: string;
}

export interface SajuResult {
  available: true;
  pillars: Pillar[]; // 시간 모름이면 시주 제외
  hourPillarUnavailable: boolean;
  dayMaster: { stem: string; ko: string; element: Element; yang: boolean };
  elementCounts: Record<Element, number>; // 표면 천간·지지 기준
  tenGodCounts: Record<TenGod, number>;
  dominantElements: Element[];
  missingElements: Element[];
  yearAnimal: string;
  monthUncertain: string | null; // 시간 모름 + 출생일에 절기 변경
  luck: null | {
    direction: '순행' | '역행';
    startAgeText: string;
    cycles: { startAge: number; startYear: number; ganzhi: string; ko: string; element: Element }[];
    basis: string;
  };
  luckUnavailableReason: string | null;
  yearlyFlow: { year: number; ganzhi: string; ko: string; stemElement: Element; tenGod: TenGod }[];
  basis: string[];
  localTimeUsed: string;
}

function eightCharAt(y: number, m: number, d: number, h: number, mi: number, s = 0, sect = 2) {
  const ec = Solar.fromYmdHms(y, m, d, h, mi, s).getLunar().getEightChar();
  ec.setSect(sect);
  return ec;
}

const LABEL: Record<Pillar['key'], string> = { year: '년주', month: '월주', day: '일주', hour: '시주' };

function buildPillar(key: Pillar['key'], gz: string, dayStem: string, nayin?: string): Pillar {
  const stem = gz[0], branch = gz[1];
  const bi = BRANCHES.indexOf(branch);
  const main = HIDDEN_STEMS[bi][HIDDEN_STEMS[bi].length - 1]; // 본기
  return {
    key, label: LABEL[key], stem, branch, ko: ganzhiKo(gz),
    stemElement: stemElement(stem), branchElement: branchElement(branch),
    stemYang: stemYang(stem), branchYang: branchYang(branch),
    stemTenGod: key === 'day' ? '일간' : tenGod(dayStem, stemElement(stem), stemYang(stem)),
    branchTenGod: tenGod(dayStem, stemElement(main), stemYang(main)),
    hiddenStems: HIDDEN_STEMS[bi].map((hs) => ({ stem: hs, ko: stemKo(hs), element: stemElement(hs), tenGod: tenGod(dayStem, stemElement(hs), stemYang(hs)) })),
    nayin,
  };
}

export function computeSaju(b: ResolvedBirth, now = new Date()): SajuResult {
  const sect = b.input.sajuDayBoundary === 'zi23' ? 1 : 2;
  const basis: string[] = [];
  // 1) 년·월주: 출생 순간을 UTC+8 벽시계로
  const cst = shiftToWall(b.utc, 480);
  const ecCst = eightCharAt(cst.y, cst.m, cst.d, cst.h, cst.mi, cst.s, sect);
  let yearGz: string = ecCst.getYear();
  let monthGz: string = ecCst.getMonth();
  let monthUncertain: string | null = null;
  if (b.hour === null) {
    // 시간 모름: 그날 현지 00:00과 23:59의 년·월주가 다르면 확정 불가로 표시
    const offset = b.utcOffsetMinutes;
    const startUtc = new Date(Date.UTC(b.year, b.month - 1, b.day, 0, 0) - offset * 60000);
    const endUtc = new Date(Date.UTC(b.year, b.month - 1, b.day, 23, 59) - offset * 60000);
    const a = shiftToWall(startUtc, 480), z = shiftToWall(endUtc, 480);
    const ea = eightCharAt(a.y, a.m, a.d, a.h, a.mi, 0, sect), ez = eightCharAt(z.y, z.m, z.d, z.h, z.mi, 0, sect);
    if (ea.getMonth() !== ez.getMonth() || ea.getYear() !== ez.getYear()) {
      monthUncertain = `출생일에 절기가 바뀌어(${ganzhiKo(ea.getYear())}년 ${ganzhiKo(ea.getMonth())}월 → ${ganzhiKo(ez.getYear())}년 ${ganzhiKo(ez.getMonth())}월) 태어난 시간 없이는 월주${ea.getYear() !== ez.getYear() ? '·년주' : ''}를 확정할 수 없습니다. 아래는 정오 기준 결과입니다.`;
    }
  }
  basis.push('년주·월주는 절기 경계(입춘·각 월의 절입 시각)를 출생 순간 기준으로 비교해 산출했습니다.');

  // 2) 일·시주: 현지 시각 (옵션: 경도 보정)
  const useLmt = !!b.input.trueSolarTime;
  const localOffset = useLmt ? Math.round(b.lon * 4) : b.utcOffsetMinutes;
  const local = shiftToWall(b.utc, localOffset);
  const dayCalcHour = b.hour === null ? 12 : local.h;
  const dayCalcMin = b.hour === null ? 0 : local.mi;
  const localDate = b.hour === null ? { y: b.year, m: b.month, d: b.day } : local;
  const ecLocal = eightCharAt(localDate.y, localDate.m, localDate.d, dayCalcHour, dayCalcMin, 0, sect);
  const dayGz: string = ecLocal.getDay();
  const hourGz: string | null = b.hour === null ? null : ecLocal.getTime();
  const localTimeUsed = b.hour === null
    ? `${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')} (시간 모름)`
    : `${local.y}-${String(local.m).padStart(2, '0')}-${String(local.d).padStart(2, '0')} ${String(local.h).padStart(2, '0')}:${String(local.mi).padStart(2, '0')} ${useLmt ? `(경도 ${b.lon.toFixed(2)}° 기준 지방평균태양시)` : `(표준시 UTC${b.utcOffsetMinutes >= 0 ? '+' : ''}${(b.utcOffsetMinutes / 60).toFixed(b.utcOffsetMinutes % 60 ? 1 : 0)})`}`;
  basis.push(useLmt
    ? '일주·시주는 경도 보정(경도 1°당 4분)을 적용한 지방평균태양시로 계산했습니다. 균시차(계절에 따른 ±16분 차이)는 반영하지 않았습니다.'
    : '일주·시주는 출생지의 법정 표준시(벽시계 시각) 그대로 계산했습니다. 경도 보정을 원하면 옵션을 켜세요.');
  basis.push(sect === 1
    ? '23시 이후 출생은 다음 날 일주로 계산했습니다(자시 시작 기준).'
    : '23시~24시 출생도 같은 날 일주로 계산했습니다(자정 기준, 야자시 구분).');
    if (b.hour !== null) {
    const r = ((local.h * 60 + local.mi - 60) % 120 + 120) % 120;
    if (Math.min(r, 120 - r) <= 40) basis.push('출생 시각이 시진 경계(홀수 시 정각)에 가까워, 경도 보정·야자시 설정에 따라 다른 앱과 시주가 다를 수 있습니다.');
  }

  const dayStem = dayGz[0];
  const pillars: Pillar[] = [
    buildPillar('year', yearGz, dayStem, ecCst.getYearNaYin()),
    buildPillar('month', monthGz, dayStem, ecCst.getMonthNaYin()),
    buildPillar('day', dayGz, dayStem, ecLocal.getDayNaYin()),
  ];
  if (hourGz) pillars.push(buildPillar('hour', hourGz, dayStem, ecLocal.getTimeNaYin()));

  const elementCounts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 } as Record<Element, number>;
  const tenGodCounts = Object.fromEntries(TEN_GODS.map((t) => [t, 0])) as Record<TenGod, number>;
  for (const p of pillars) {
    elementCounts[p.stemElement]++;
    elementCounts[p.branchElement]++;
    if (p.stemTenGod !== '일간') tenGodCounts[p.stemTenGod]++;
    tenGodCounts[p.branchTenGod]++;
  }
  const max = Math.max(...Object.values(elementCounts));
  const dominantElements = ELEMENTS.filter((e) => elementCounts[e] === max);
  const missingElements = ELEMENTS.filter((e) => elementCounts[e] === 0);

  // 3) 대운
  let luck: SajuResult['luck'] = null;
  let luckUnavailableReason: string | null = null;
  if (b.hour === null) luckUnavailableReason = '대운의 시작 나이는 출생 시각과 절입 시각의 차이로 계산하므로, 태어난 시간을 모르면 산출하지 않습니다.';
  else if (b.input.ziweiMethod === 'none') luckUnavailableReason = '전통 대운은 순행/역행 방향을 남성식·여성식 구분으로 정합니다. “계산 방식”에서 남성식 또는 여성식을 선택하면 대운을 함께 보여드립니다(성별 정체성을 묻는 항목이 아닙니다).';
  else {
    const yun = ecCst.getYun(b.input.ziweiMethod === 'male' ? 1 : 0);
    const cycles = yun.getDaYun().filter((d: any) => d.getGanZhi()).slice(0, 8).map((d: any, i: number) => ({
      startAge: yun.getStartYear() + 1 + i * 10,
      startYear: d.getStartYear(),
      ganzhi: d.getGanZhi(),
      ko: ganzhiKo(d.getGanZhi()),
      element: stemElement(d.getGanZhi()[0]),
    }));
    luck = {
      direction: yun.isForward() ? '순행' : '역행',
      startAgeText: `출생 후 약 ${yun.getStartYear()}년 ${yun.getStartMonth()}개월 ${yun.getStartDay()}일`,
      cycles,
      basis: '대운 시작 시점은 출생 순간부터 다음(순행) 또는 이전(역행) 절입까지의 시간을 “3일=1년” 규칙으로 환산해 구합니다. 나이는 한국식 세는나이로 표기합니다(경과 N년이면 N+1세부터).',
    };
  }

  // 4) 세운(연도별 간지) — 참고용 달력
  const thisYear = now.getFullYear();
  const yearlyFlow = Array.from({ length: 10 }, (_, i) => {
    const year = thisYear + i;
    const gz: string = Solar.fromYmd(year, 6, 1).getLunar().getYearInGanZhiByLiChun();
    return { year, ganzhi: gz, ko: ganzhiKo(gz), stemElement: stemElement(gz[0]), tenGod: tenGod(dayStem, stemElement(gz[0]), stemYang(gz[0])) };
  });

  return {
    available: true,
    pillars,
    hourPillarUnavailable: hourGz === null,
    dayMaster: { stem: dayStem, ko: stemKo(dayStem), element: stemElement(dayStem), yang: stemYang(dayStem) },
    elementCounts, tenGodCounts, dominantElements, missingElements,
    yearAnimal: BRANCH_ANIMALS[BRANCHES.indexOf(yearGz[1])],
    monthUncertain, luck, luckUnavailableReason, yearlyFlow, basis, localTimeUsed,
  };
}

/** 오늘의 일진(실제 계산) */
export function dayGanzhi(y: number, m: number, d: number) {
  const gz: string = Solar.fromYmd(y, m, d).getLunar().getDayInGanZhi();
  return { ganzhi: gz, ko: ganzhiKo(gz), stemElement: stemElement(gz[0]), branchElement: branchElement(gz[1]) };
}
