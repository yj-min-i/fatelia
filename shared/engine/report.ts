// 여섯 분야 리포트 생성 — 계산 결과(사실) / 전통 상징 해석(문화 콘텐츠) / 성찰 질문(제안)을 분리해 담는다.
import { BirthInput, ResolvedBirth, resolveBirth } from './time';
import { computeSaju, SajuResult, ELEMENTS, Element, TenGod, ELEMENT_HANJA } from './saju';
import { computeZiwei, ZiweiResult, ZiweiAvailable, palaceByName, effectiveMajorStars } from './ziwei';
import { computeAstrology, AstrologyResult, SIGNS, formatDeg } from './astrology';
import {
  CHAPTERS, ChapterId, Theme, THEMES, THEME_LABEL, DAY_STEM, ELEMENT_INFO, TEN_GOD_GROUP, GROUP_INFO, TenGodGroup,
  ZIWEI_STARS, ZIWEI_MINOR_THEMES, MUTAGEN_INFO, ZIWEI_PALACE_FOR, SIGN_INFO, PLANET_ROLE, HOUSE_MEANING, ASTRO_FOCUS,
  THEME_LENS, QUESTIONS, ACTIONS, BRIGHTNESS_KO,
} from './content';

export interface Chart {
  version: 1;
  birth: ResolvedBirth;
  saju: SajuResult;
  ziwei: ZiweiResult;
  astro: AstrologyResult;
  computedAt: string;
}

export function computeChart(input: BirthInput, now = new Date()): Chart {
  const birth = resolveBirth(input);
  return { version: 1, birth, saju: computeSaju(birth, now), ziwei: computeZiwei(birth), astro: computeAstrology(birth), computedAt: now.toISOString() };
}

export interface SystemSection {
  system: 'saju' | 'ziwei' | 'astro';
  available: boolean;
  unavailableReason?: string;
  facts: string[]; // 계산된 사실
  readings: string[]; // 전통적 상징 해석
  themes: Theme[];
}

export interface ChapterReport {
  id: ChapterId;
  no: number;
  title: string;
  subtitle: string;
  intro: string;
  sections: SystemSection[];
  commonThemes: { theme: Theme; label: string; systems: string[]; lens: string }[];
  differences: string[];
  questions: string[];
  actions: string[];
  limits: string[];
  summary: string; // AI 상담 컨텍스트용 요약(생년월일 원본 미포함)
}

const SYS_KO = { saju: '사주명리', ziwei: '자미두수', astro: '서양 점성술' } as const;

function tally(themes: Theme[]) {
  const m = new Map<Theme, number>();
  for (const t of themes) m.set(t, (m.get(t) || 0) + 1);
  return m;
}
function topThemes(themes: Theme[], n: number): Theme[] {
  const m = tally(themes);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || THEMES.indexOf(a[0]) - THEMES.indexOf(b[0])).slice(0, n).map((x) => x[0]);
}

function groupCounts(s: SajuResult) {
  const g: Record<TenGodGroup, number> = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };
  for (const [tg, c] of Object.entries(s.tenGodCounts)) g[TEN_GOD_GROUP[tg as TenGod]] += c;
  return g;
}

function sajuSection(ch: ChapterId, s: SajuResult): SystemSection {
  const facts: string[] = [];
  const readings: string[] = [];
  const themes: Theme[] = [];
  const dm = s.dayMaster;
  const pillarsText = s.pillars.map((p) => `${p.label} ${p.stem}${p.branch}(${p.ko})`).join(' · ');
  const counts = ELEMENTS.map((e) => `${e}${ELEMENT_HANJA[e]} ${s.elementCounts[e]}`).join(', ');
  const g = groupCounts(s);
  const groupsText = (Object.keys(g) as TenGodGroup[]).map((k) => `${k} ${g[k]}`).join(', ');
  const total = s.pillars.length * 2;
  facts.push(`${pillarsText}${s.hourPillarUnavailable ? ' · 시주 계산 안 함(시간 모름)' : ''}`);
  const stemInfo = DAY_STEM[dm.stem];

  if (ch === 'self') {
    facts.push(`일간: ${dm.stem}(${dm.ko}) — ${dm.element}${ELEMENT_HANJA[dm.element]}, ${dm.yang ? '양' : '음'}`);
    facts.push(`오행 분포(천간·지지 ${total}자): ${counts}`);
    readings.push(`일간 ${dm.stem}${dm.ko}은 전통적으로 “${stemInfo.image}”에 비유됩니다. ${stemInfo.text}`);
    themes.push(...stemInfo.themes);
    for (const e of s.dominantElements) { readings.push(`${e}(${ELEMENT_INFO[e].keyword}) 기운이 ${s.elementCounts[e]}자로 가장 많아, ${ELEMENT_INFO[e].strong}`); themes.push(...ELEMENT_INFO[e].themes); }
    for (const e of s.missingElements) readings.push(`${e}(${ELEMENT_INFO[e].keyword}) 기운은 표면 글자에 보이지 않아, ${ELEMENT_INFO[e].weak} (지장간·운의 흐름까지 보는 해석에서는 달라질 수 있습니다.)`);
  } else if (ch === 'career' || ch === 'study' || ch === 'wealth' || ch === 'love') {
    facts.push(`십신 분포(일간 제외 ${total - 1}자): ${groupsText}`);
    const order = (Object.keys(g) as TenGodGroup[]).sort((a, b) => g[b] - g[a]);
    const focus: Record<string, TenGodGroup[]> = { career: ['관성', '식상', '재성'], study: ['인성', '식상'], wealth: ['재성', '식상'], love: ['재성', '관성', '식상'] };
    const strongest = order[0];
    readings.push(`가장 많이 보이는 십신 묶음은 ${strongest}(${GROUP_INFO[strongest].meaning})입니다. ${ch === 'career' ? '일에서는' : ch === 'study' ? '배움에서는' : ch === 'wealth' ? '재물에서는' : '관계에서는'} “${GROUP_INFO[strongest][ch]}”과 연결해 해석할 수 있습니다.`);
    themes.push(...GROUP_INFO[strongest].themes);
    for (const grp of focus[ch]) {
      if (grp === strongest) continue;
      if (g[grp] === 0) readings.push(`${grp}(${GROUP_INFO[grp].meaning})은 표면에 드러나지 않습니다. 전통적으로는 부족한 기운을 운의 흐름이나 의식적인 노력으로 보완한다고 봅니다.`);
      else { readings.push(`${grp} ${g[grp]}자 — “${GROUP_INFO[grp][ch]}”의 면모도 함께 읽힙니다.`); themes.push(...GROUP_INFO[grp].themes); }
    }
    if (ch === 'career') {
      const m = s.pillars.find((p) => p.key === 'month')!;
      facts.push(`월주 ${m.stem}${m.branch}: 천간 ${m.stemTenGod}, 지지 ${m.branchTenGod}`);
      readings.push(`월주는 전통적으로 사회 환경과 일하는 무대를 보는 자리로 해석되며, 이곳의 ${m.branchTenGod}(${GROUP_INFO[TEN_GOD_GROUP[m.branchTenGod]].meaning}) 기운이 눈에 띕니다.`);
    }
    if (ch === 'love') {
      const d = s.pillars.find((p) => p.key === 'day')!;
      facts.push(`일지(배우자 자리로 보는 전통): ${d.branch}(${d.ko[1]}) — ${d.branchElement}, ${d.branchTenGod}`);
      readings.push(`일지에 ${d.branchTenGod}이 놓여, 가까운 관계에서 “${GROUP_INFO[TEN_GOD_GROUP[d.branchTenGod]].love}”을 중요하게 여길 수 있다고 해석합니다.`);
      themes.push(...GROUP_INFO[TEN_GOD_GROUP[d.branchTenGod]].themes);
    }
  } else if (ch === 'health') {
    facts.push(`오행 분포: ${counts}`);
    for (const e of s.dominantElements) { readings.push(`${e} 기운이 많은 구성은 전통적으로 그 기운을 적절히 흘려보내는 생활 리듬을 권합니다. 예: ${ELEMENT_INFO[e].life}.`); themes.push(...ELEMENT_INFO[e].themes); }
    for (const e of s.missingElements) readings.push(`${e} 기운이 드러나지 않는 구성에는 상징적으로 ${ELEMENT_INFO[e].life}을(를) 더해 보라는 해석이 있습니다.`);
    if (!s.missingElements.length) readings.push('오행 다섯 가지가 모두 표면에 나타나, 전통적으로는 비교적 고른 구성으로 봅니다.');
    readings.push('※ 오행 해석은 생활 리듬을 돌아보는 상징일 뿐, 신체 장기나 질병과 연결된 의학적 판단이 아닙니다.');
  }
  if (s.monthUncertain) facts.push(`⚠ ${s.monthUncertain}`);
  return { system: 'saju', available: true, facts, readings, themes };
}

function starLine(st: { name: string; brightness: string; mutagen: string }) {
  return `${st.name}${st.brightness ? ` ${BRIGHTNESS_KO[st.brightness] ?? st.brightness}` : ''}${st.mutagen ? ` 화${st.mutagen}` : ''}`;
}

function ziweiSection(ch: ChapterId, z: ZiweiResult): SystemSection {
  if (!z.available) return { system: 'ziwei', available: false, unavailableReason: z.reason, facts: [], readings: [], themes: [] };
  const facts: string[] = [];
  const readings: string[] = [];
  const themes: Theme[] = [];
  if (ch === 'self') facts.push(`오행국 ${z.fiveElementsClass} · 명주 ${z.soulStar} · 신주 ${z.bodyStar}`);
  for (const { palace, why } of ZIWEI_PALACE_FOR[ch]) {
    const p = palaceByName(z as ZiweiAvailable, palace);
    if (!p) continue;
    const { stars, borrowed } = effectiveMajorStars(z as ZiweiAvailable, p);
    const minor = p.minorStars.map((m) => m.name);
    facts.push(`${p.name.endsWith('궁') ? p.name : p.name + '궁'}(${p.stem}${p.branch}) — 주성: ${p.majorStars.length ? p.majorStars.map(starLine).join(', ') : '없음(공궁)'}${minor.length ? ` · 보조성: ${minor.join(', ')}` : ''} · 대한 ${p.decadal[0]}~${p.decadal[1]}세`);
    if (borrowed) readings.push(`${palace}은(는) 주성이 없는 공궁이라, 전통적으로 맞은편 궁의 ${stars.map((s) => s.name).join('·')}을(를) 빌려 봅니다.`);
    for (const st of stars) {
      const info = ZIWEI_STARS[st.name];
      if (!info) continue;
      readings.push(`${why} 자리의 ${st.name}: “${info.keyword}”로 상징됩니다.`);
      themes.push(...info.themes);
      if (st.mutagen && MUTAGEN_INFO[st.mutagen]) readings.push(`${st.name}에 ${MUTAGEN_INFO[st.mutagen]}이 붙어 있습니다.`);
    }
    for (const m of p.minorStars) {
      if (ZIWEI_MINOR_THEMES[m.name]) themes.push(...ZIWEI_MINOR_THEMES[m.name]);
      if (m.mutagen && MUTAGEN_INFO[m.mutagen]) readings.push(`보조성 ${m.name}에 ${MUTAGEN_INFO[m.mutagen]}이 붙어 있습니다.`);
    }
  }
  if (ch === 'study') {
    const wen = (z as ZiweiAvailable).palaces.filter((p) => p.minorStars.some((m) => m.name === '문창' || m.name === '문곡'));
    if (wen.length) facts.push(`문창·문곡(학문·글의 별) 위치: ${wen.map((p) => `${p.name}(${p.minorStars.filter((m) => m.name === '문창' || m.name === '문곡').map((m) => m.name).join('·')})`).join(', ')}`);
  }
  return { system: 'ziwei', available: true, facts, readings, themes };
}

function astroSection(ch: ChapterId, a: AstrologyResult): SystemSection {
  const facts: string[] = [];
  const readings: string[] = [];
  const themes: Theme[] = [];
  const focus = ASTRO_FOCUS[ch];
  for (const id of focus.planets) {
    if (id === 'ASC' || id === 'MC') {
      const pt = id === 'ASC' ? a.ascendant : a.midheaven;
      if (!pt) { facts.push(`${id === 'ASC' ? '상승궁' : '중천(MC)'}: 계산 불가(태어난 시간 모름)`); continue; }
      facts.push(`${id === 'ASC' ? '상승궁' : '중천(MC)'}: ${pt.signName} ${formatDeg(pt.degInSign)}`);
      readings.push(`${PLANET_ROLE[id]}이(가) ${pt.signName}의 “${SIGN_INFO[pt.sign].keyword}”로 나타난다고 해석합니다.`);
      themes.push(...SIGN_INFO[pt.sign].themes);
      continue;
    }
    const p = a.planets.find((x) => x.id === id)!;
    const moonNote = p.id === 'Moon' && a.moonSignUncertain ? ' (별자리 확정 불가)' : p.uncertain ? ' (정오 기준 근사)' : '';
    facts.push(`${p.ko} ${p.glyph}: ${p.signName} ${formatDeg(p.degInSign)}${p.retrograde ? ' · 역행' : ''}${p.house ? ` · ${p.house}하우스` : ''}${moonNote}`);
    if (p.id === 'Moon' && a.moonSignUncertain) { readings.push(a.moonSignUncertain); continue; }
    readings.push(`${p.ko}(${PLANET_ROLE[p.id]})이 ${p.signName}에 있어 “${SIGN_INFO[p.sign].keyword}”의 색채를 띤다고 봅니다.`);
    themes.push(...SIGN_INFO[p.sign].themes);
    if (p.retrograde) readings.push(`${p.ko} 역행은 전통적으로 그 영역을 “안으로 다시 돌아보는” 경향으로 해석됩니다.`);
  }
  if (a.houses) {
    for (const h of focus.houses) {
      const inside = a.planets.filter((p) => p.house === h);
      const cuspSign = SIGNS[Math.floor(a.houses.cusps[h - 1] / 30)];
      facts.push(`${h}하우스(${HOUSE_MEANING[h]}) 시작: ${cuspSign}${inside.length ? ` · 행성: ${inside.map((p) => p.ko).join(', ')}` : ''}`);
      if (inside.length) readings.push(`${HOUSE_MEANING[h]} 영역에 ${inside.map((p) => p.ko).join('·')}이(가) 머물러 이 주제에 관심과 에너지가 모이기 쉽다고 해석합니다.`);
    }
    const asp = a.aspects.filter((x) => focus.planets.includes(x.a) || focus.planets.includes(x.b)).slice(0, 3);
    if (asp.length) facts.push(`주요 각: ${asp.map((x) => `${koOf(x.a)}–${koOf(x.b)} ${x.ko} (오차 ${x.orb.toFixed(1)}°)`).join(', ')}`);
  } else if (a.timeDependentUnavailable) {
    facts.push(`하우스: 계산 불가 — ${a.timeDependentUnavailable}`);
  }
  return { system: 'astro', available: true, facts, readings, themes };
}

function koOf(id: string) {
  if (id === 'ASC') return '상승궁';
  if (id === 'MC') return '중천';
  return { Sun: '태양', Moon: '달', Mercury: '수성', Venus: '금성', Mars: '화성', Jupiter: '목성', Saturn: '토성', Uranus: '천왕성', Neptune: '해왕성', Pluto: '명왕성' }[id] || id;
}

export function buildChapter(chart: Chart, ch: ChapterId): ChapterReport {
  const meta = CHAPTERS.find((c) => c.id === ch)!;
  const sections = [sajuSection(ch, chart.saju), ziweiSection(ch, chart.ziwei), astroSection(ch, chart.astro)];
  const perSystem = sections.filter((s) => s.available).map((s) => ({ sys: s.system, set: new Set(s.themes) }));
  const commonThemes = THEMES.map((t) => ({ theme: t, systems: perSystem.filter((p) => p.set.has(t)).map((p) => SYS_KO[p.sys]) }))
    .filter((x) => x.systems.length >= 2)
    .sort((a, b) => b.systems.length - a.systems.length)
    .map((x) => ({ theme: x.theme, label: THEME_LABEL[x.theme], systems: x.systems, lens: THEME_LENS[ch][x.theme] }));
  const differences: string[] = [];
  for (const p of perSystem) {
    const others = perSystem.filter((q) => q !== p);
    const unique = [...p.set].filter((t) => others.every((o) => !o.set.has(t)));
    if (unique.length) differences.push(`${SYS_KO[p.sys]}에서만 두드러지는 결: ${unique.map((t) => THEME_LABEL[t]).join(', ')} — ${THEME_LENS[ch][unique[0]]}.`);
  }
  if (perSystem.length < 2) differences.push('계산 가능한 체계가 하나뿐이라 비교는 생략했습니다.');
  const allThemes = sections.flatMap((s) => s.themes);
  const ranked = commonThemes.length ? [...commonThemes.map((c) => c.theme), ...topThemes(allThemes, 3)] : topThemes(allThemes, 3);
  const picks = [...new Set(ranked)].slice(0, 3);
  const questions = picks.map((t) => QUESTIONS[ch][t]);
  const actions = picks.slice(0, 2).map((t) => ACTIONS[ch][t]);
  const limits = [meta.caution];
  const b = chart.birth;
  if (b.hour === null) limits.push('태어난 시간을 모르는 상태라 시주·자미두수 명반·상승궁/하우스는 해석에 포함하지 않았습니다.');
  if (b.usedRepresentativeCoords) limits.push('출생 지역의 대표 좌표를 사용했습니다. 실제 출생 위치에 따라 상승궁·경도 보정 결과가 달라질 수 있습니다.');
  limits.push('세 가지 전통을 함께 본다고 예측 정확도가 높아지는 것은 아닙니다. 겹치는 주제는 “함께 생각해 볼 실마리”로만 활용하세요.');
  const summary = [
    `[${meta.title}] 겹치는 주제: ${commonThemes.map((c) => c.label).join(', ') || '없음'}.`,
    ...sections.filter((s) => s.available).map((s) => `${SYS_KO[s.system]} 근거: ${s.facts.slice(0, 2).join(' / ')}`),
    ...sections.filter((s) => !s.available).map((s) => `${SYS_KO[s.system]}: 계산 안 함`),
  ].join('\n');
  return { id: ch, no: meta.no, title: meta.title, subtitle: meta.subtitle, intro: meta.intro, sections, commonThemes, differences, questions, actions, limits, summary };
}

export function buildAllChapters(chart: Chart) {
  return CHAPTERS.map((c) => buildChapter(chart, c.id));
}

export { ELEMENTS };
export type { Element };
