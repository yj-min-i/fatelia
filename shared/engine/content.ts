// 리포트 해석 문구 사전.
// 이 문구들은 사주·자미두수·점성술의 전통적 상징을 바탕으로 페이텔리아가 쓴 "규칙 기반 해석"이다.
// 과학적으로 검증된 성격 검사나 예측이 아니며, AI가 생성한 문장도 아니다.
import type { Element, TenGod } from './saju';

export type Theme = 'growth' | 'expression' | 'stability' | 'structure' | 'reflection' | 'connection' | 'drive' | 'freedom';
export const THEMES: Theme[] = ['growth', 'expression', 'stability', 'structure', 'reflection', 'connection', 'drive', 'freedom'];
export const THEME_LABEL: Record<Theme, string> = {
  growth: '성장·탐구', expression: '표현·열정', stability: '안정·돌봄', structure: '원칙·책임',
  reflection: '사색·직관', connection: '관계·조화', drive: '추진·도전', freedom: '자유·변화',
};

export type ChapterId = 'self' | 'career' | 'love' | 'study' | 'wealth' | 'health';
export const CHAPTERS: { id: ChapterId; no: number; title: string; subtitle: string; intro: string; caution: string; icon: string }[] = [
  { id: 'self', no: 1, title: '나', subtitle: '성향·흥미·적성', icon: '✦', intro: '세 가지 전통이 “나”를 비추는 방식을 나란히 놓고, 내가 어떤 순간에 힘을 얻는지 돌아봅니다.', caution: '성격을 검사 결과처럼 확정하지 않습니다. 맞지 않는 설명은 과감히 내려놓으세요.' },
  { id: 'career', no: 2, title: '진로·직업', subtitle: '일·산업·성장', icon: '✧', intro: '일에서 무엇을 중요하게 여기는지, 어떤 환경에서 성장 동력이 생기는지 살펴봅니다.', caution: '특정 직업에서의 성공이나 취업을 보장하지 않습니다. 실제 진로 결정은 경험·정보·상담을 함께 고려하세요.' },
  { id: 'love', no: 3, title: '연애·결혼', subtitle: '관계·인연·가치', icon: '❀', intro: '관계를 맺는 방식과 소통 습관, 인연을 바라보는 관점을 돌아봅니다.', caution: '특정 인물의 마음이나 결혼 시기를 단정하지 않습니다. 관계는 두 사람의 선택으로 만들어집니다.' },
  { id: 'study', no: 4, title: '학업·성장', subtitle: '배움·선택·도전', icon: '☾', intro: '배움을 즐기는 방식과 흥미를 넓혀 가는 태도, 도전하는 리듬을 살펴봅니다.', caution: '실제 성적이나 합격을 예언하지 않습니다.' },
  { id: 'wealth', no: 5, title: '재물·성공', subtitle: '저축·목표·선택', icon: '◈', intro: '돈과 목표를 대하는 태도, 소비와 계획 습관을 성찰합니다.', caution: '투자 수익·주가·재산 변동을 예측하지 않습니다. 금융 결정은 전문가 상담과 객관적 정보를 바탕으로 하세요.' },
  { id: 'health', no: 6, title: '건강·생활', subtitle: '쉼·균형·일상', icon: '❋', intro: '생활의 균형과 쉼, 나를 돌보는 방식에 대한 질문을 건넵니다.', caution: '진단·처방·질병 시기 예측이 아닙니다. 몸과 마음의 불편함은 반드시 의료 전문가와 상의하세요.' },
];

// ── 사주 ───────────────────────────────────────────────
export const DAY_STEM: Record<string, { image: string; text: string; themes: Theme[] }> = {
  甲: { image: '곧게 자라는 큰 나무', text: '위로 뻗어 나가려는 기상과 새로운 일을 시작하는 힘을 상징합니다.', themes: ['growth', 'drive'] },
  乙: { image: '유연한 풀과 덩굴', text: '환경에 맞춰 휘어지면서도 끝내 뻗어 가는 적응력과, 사람 사이를 잇는 부드러움을 상징합니다.', themes: ['connection', 'growth'] },
  丙: { image: '하늘의 태양', text: '숨기지 않고 밝게 드러내는 표현력과 주변을 환하게 만드는 개방성을 상징합니다.', themes: ['expression', 'drive'] },
  丁: { image: '어둠을 밝히는 촛불·별빛', text: '한 곳을 오래 비추는 섬세한 집중력과 가까운 사람을 데우는 따뜻함을 상징합니다.', themes: ['reflection', 'expression'] },
  戊: { image: '넓고 묵직한 산', text: '쉽게 흔들리지 않는 안정감과 많은 것을 품어 주는 포용력을 상징합니다.', themes: ['stability', 'structure'] },
  己: { image: '생명을 기르는 밭의 흙', text: '무언가를 돌보고 길러 내는 꾸준함과 실용적인 섬세함을 상징합니다.', themes: ['stability', 'connection'] },
  庚: { image: '단단한 바위와 원석', text: '분명한 결단과 원칙, 필요할 때 끊어 내는 단호함을 상징합니다.', themes: ['structure', 'drive'] },
  辛: { image: '세공된 보석', text: '높은 기준과 정제된 감각, 디테일을 다듬는 섬세함을 상징합니다.', themes: ['structure', 'reflection'] },
  壬: { image: '넓은 강과 바다', text: '멀리 내다보는 시야와 막히면 돌아서라도 흐르는 유연한 지혜를 상징합니다.', themes: ['freedom', 'reflection'] },
  癸: { image: '스며드는 이슬과 비', text: '조용히 스며드는 감수성과 보이지 않는 흐름을 읽는 직관을 상징합니다.', themes: ['reflection', 'connection'] },
};

export const ELEMENT_INFO: Record<Element, { image: string; keyword: string; themes: Theme[]; strong: string; weak: string; life: string }> = {
  목: { image: '나무', keyword: '성장·시작', themes: ['growth', 'freedom'], strong: '새로운 시작과 확장의 기운이 두드러진다고 해석합니다.', weak: '꾸준히 뻗어 가는 기운을 의식적으로 북돋아 볼 수 있다고 해석합니다.', life: '아침 산책이나 식물 돌보기처럼 “자라나는 것” 곁에 머무는 시간' },
  화: { image: '불', keyword: '표현·열정', themes: ['expression', 'drive'], strong: '표현하고 드러내려는 열기가 두드러진다고 해석합니다.', weak: '마음을 밖으로 표현하는 연습이 도움이 될 수 있다고 해석합니다.', life: '좋아하는 것을 이야기하거나 햇볕을 쬐며 기분을 환기하는 시간' },
  토: { image: '흙', keyword: '안정·중심', themes: ['stability', 'connection'], strong: '중심을 지키고 품어 주는 기운이 두드러진다고 해석합니다.', weak: '생활의 중심을 잡아 주는 루틴을 만들어 볼 수 있다고 해석합니다.', life: '정해진 시간에 먹고 자는 리듬, 정리정돈처럼 중심을 다지는 일' },
  금: { image: '쇠·보석', keyword: '결단·원칙', themes: ['structure', 'drive'], strong: '기준을 세우고 결단하는 기운이 두드러진다고 해석합니다.', weak: '불필요한 것을 덜어 내고 기준을 세우는 연습을 해 볼 수 있다고 해석합니다.', life: '책상과 일정에서 하나씩 덜어 내는 정리, 깊은 호흡' },
  수: { image: '물', keyword: '지혜·흐름', themes: ['reflection', 'freedom'], strong: '생각하고 흐름을 읽는 기운이 두드러진다고 해석합니다.', weak: '잠시 멈춰 생각을 흘려보내는 시간이 도움이 될 수 있다고 해석합니다.', life: '충분한 수면, 물 마시기, 조용히 생각을 적는 시간' },
};

export type TenGodGroup = '비겁' | '식상' | '재성' | '관성' | '인성';
export const TEN_GOD_GROUP: Record<TenGod, TenGodGroup> = {
  비견: '비겁', 겁재: '비겁', 식신: '식상', 상관: '식상', 편재: '재성', 정재: '재성', 편관: '관성', 정관: '관성', 편인: '인성', 정인: '인성',
};
export const GROUP_INFO: Record<TenGodGroup, { meaning: string; themes: Theme[]; career: string; love: string; study: string; wealth: string }> = {
  비겁: { meaning: '나와 같은 기운 — 주관·독립·동료', themes: ['drive', 'freedom'], career: '스스로 판단하고 주도할 수 있는 역할', love: '대등한 친구 같은 관계', study: '혼자 목표를 세우고 밀어붙이는 학습', wealth: '스스로 벌고 스스로 결정하려는 태도' },
  식상: { meaning: '내가 만들어 내는 기운 — 표현·재능·창작', themes: ['expression', 'growth'], career: '아이디어와 결과물이 드러나는 일', love: '마음을 표현하고 함께 즐기는 관계', study: '배운 것을 말하고 만들어 보며 익히는 방식', wealth: '재능과 결과물을 가치로 바꾸는 흐름' },
  재성: { meaning: '내가 다루는 기운 — 현실 감각·관리·결과', themes: ['stability', 'drive'], career: '자원과 결과를 관리하는 일', love: '현실적으로 서로를 챙기는 관계', study: '실용적인 목적이 분명한 공부', wealth: '돈의 흐름을 직접 관리하려는 감각' },
  관성: { meaning: '나를 다듬는 기운 — 책임·규칙·조직', themes: ['structure'], career: '역할과 책임이 분명한 조직', love: '약속과 신뢰를 중시하는 관계', study: '체계와 기준이 있는 학습', wealth: '규칙과 계획 속에서 지키는 재정' },
  인성: { meaning: '나를 돕는 기운 — 배움·사색·보살핌', themes: ['reflection', 'growth'], career: '배움과 전문성이 쌓이는 일', love: '서로를 이해하고 보살피는 관계', study: '원리를 깊이 이해하는 공부', wealth: '배움과 준비에 투자하는 태도' },
};

// ── 자미두수 ─────────────────────────────────────────────
export const ZIWEI_STARS: Record<string, { keyword: string; themes: Theme[] }> = {
  자미: { keyword: '중심을 잡고 이끄는 제왕의 별', themes: ['structure', 'drive'] },
  천기: { keyword: '생각이 빠르고 계획하는 지혜의 별', themes: ['reflection', 'growth'] },
  태양: { keyword: '드러내고 베푸는 빛의 별', themes: ['expression', 'drive'] },
  무곡: { keyword: '실행하고 성과를 다지는 재물의 별', themes: ['structure', 'stability'] },
  천동: { keyword: '편안함과 즐거움을 아는 복의 별', themes: ['connection', 'stability'] },
  염정: { keyword: '열정과 원칙 사이를 오가는 별', themes: ['drive', 'expression'] },
  천부: { keyword: '저장하고 지키는 창고의 별', themes: ['stability', 'structure'] },
  태음: { keyword: '섬세하게 살피고 모으는 달의 별', themes: ['reflection', 'stability'] },
  탐랑: { keyword: '욕구와 재능이 다채로운 별', themes: ['expression', 'freedom'] },
  거문: { keyword: '말과 탐구, 깊이 파고드는 별', themes: ['reflection', 'structure'] },
  천상: { keyword: '균형을 맞추고 돕는 재상의 별', themes: ['connection', 'structure'] },
  천량: { keyword: '보호하고 조언하는 어른의 별', themes: ['stability', 'reflection'] },
  칠살: { keyword: '단독으로 돌파하는 장수의 별', themes: ['drive', 'freedom'] },
  파군: { keyword: '낡은 것을 바꾸고 새로 여는 개척의 별', themes: ['freedom', 'drive'] },
};
export const ZIWEI_MINOR_THEMES: Record<string, Theme[]> = {
  문창: ['reflection', 'growth'], 문곡: ['expression', 'growth'], 좌보: ['connection'], 우필: ['connection'],
  천괴: ['connection'], 천월: ['connection'], 녹존: ['stability'], 천마: ['freedom'],
};
export const MUTAGEN_INFO: Record<string, string> = {
  록: '화록(化祿) — 흐름이 순조롭고 얻는 것이 생기는 상징',
  권: '화권(化權) — 주도권과 힘이 실리는 상징',
  과: '화과(化科) — 이름과 평판, 배움이 빛나는 상징',
  기: '화기(化忌) — 마음이 쓰이고 집착하기 쉬운 지점을 알려 주는 상징',
};
export const ZIWEI_PALACE_FOR: Record<ChapterId, { palace: string; why: string }[]> = {
  self: [{ palace: '명궁', why: '나 자신의 기본 성향' }, { palace: '복덕', why: '마음이 편안해지는 방식' }],
  career: [{ palace: '관록', why: '일과 사회적 역할' }],
  love: [{ palace: '부처', why: '배우자·연인 관계' }],
  study: [{ palace: '관록', why: '학업·성취의 장' }, { palace: '부모', why: '전통적으로 문서·윗사람·배움의 자리로도 해석' }],
  wealth: [{ palace: '재백', why: '돈을 벌고 쓰는 방식' }, { palace: '전택', why: '모으고 지키는 기반' }],
  health: [{ palace: '질액', why: '몸과 생활 리듬(의학적 진단 아님)' }, { palace: '복덕', why: '정신적 여유' }],
};
export const BRIGHTNESS_KO: Record<string, string> = {
  '[+3]': '묘(매우 밝음)', '[+2]': '왕(밝음)', '[+1]': '득(조금 밝음)', '[0]': '리(보통)', '[-1]': '평(평이)', '[-2]': '불(약함)', '[-3]': '함(어두움)',
  묘: '묘(매우 밝음)', 왕: '왕(밝음)', 득: '득(조금 밝음)', 리: '리(보통)', 평: '평(평이)', 불: '불(약함)', 함: '함(어두움)',
};

// ── 점성술 ───────────────────────────────────────────────
export const SIGN_INFO: { keyword: string; themes: Theme[] }[] = [
  { keyword: '먼저 시작하는 용기', themes: ['drive', 'expression'] },
  { keyword: '감각적인 안정과 꾸준함', themes: ['stability'] },
  { keyword: '호기심과 가벼운 소통', themes: ['growth', 'connection'] },
  { keyword: '보살핌과 정서적 안전', themes: ['stability', 'connection'] },
  { keyword: '당당한 자기표현', themes: ['expression', 'drive'] },
  { keyword: '분석과 세심한 개선', themes: ['structure', 'reflection'] },
  { keyword: '균형과 관계의 조화', themes: ['connection'] },
  { keyword: '깊이와 몰입, 변화', themes: ['reflection', 'drive'] },
  { keyword: '자유로운 탐험과 의미 찾기', themes: ['freedom', 'growth'] },
  { keyword: '책임감 있는 목표 달성', themes: ['structure', 'drive'] },
  { keyword: '독창성과 공동체적 이상', themes: ['freedom', 'growth'] },
  { keyword: '공감과 상상력', themes: ['reflection', 'connection'] },
];
export const PLANET_ROLE: Record<string, string> = {
  Sun: '삶의 중심이 되는 자아와 활력', Moon: '감정의 결과 편안함을 느끼는 방식', Mercury: '생각하고 말하고 배우는 방식',
  Venus: '애정·즐거움·가치를 느끼는 방식', Mars: '행동하고 욕구를 추구하는 방식', Jupiter: '기회를 넓히고 믿음을 갖는 영역',
  Saturn: '책임과 시간이 필요한 과제', Uranus: '변화와 독립의 충동', Neptune: '이상과 상상, 흐릿해지기 쉬운 경계', Pluto: '깊은 변화와 재생',
  ASC: '첫인상과 세상을 대하는 태도', MC: '사회적 방향과 목표 이미지',
};
export const HOUSE_MEANING = ['', '나·외모·시작', '돈·소유·가치', '소통·배움·가까운 환경', '가정·뿌리', '창작·연애·즐거움', '일상·건강 습관·일', '파트너·관계', '공유 자원·깊은 변화', '탐구·고등 학문·여행', '사회적 목표·직업', '친구·공동체·희망', '내면·휴식·무의식'];
export const ASTRO_FOCUS: Record<ChapterId, { planets: string[]; houses: number[] }> = {
  self: { planets: ['Sun', 'Moon', 'ASC'], houses: [1] },
  career: { planets: ['MC', 'Saturn', 'Sun'], houses: [10, 6] },
  love: { planets: ['Venus', 'Mars', 'Moon'], houses: [7, 5] },
  study: { planets: ['Mercury', 'Jupiter'], houses: [3, 9] },
  wealth: { planets: ['Venus', 'Jupiter', 'Saturn'], houses: [2, 8] },
  health: { planets: ['Moon', 'Mars'], houses: [6, 12] },
};

// ── 테마 × 분야 해석 렌즈 ─────────────────────────────────
export const THEME_LENS: Record<ChapterId, Record<Theme, string>> = {
  self: {
    growth: '새로운 것을 배우고 경험을 넓혀 갈 때 스스로가 살아 있다고 느끼는 모습',
    expression: '생각과 감정을 밖으로 꺼내 보일 때 에너지가 차오르는 모습',
    stability: '익숙한 리듬과 믿을 수 있는 사람들 곁에서 힘을 얻는 모습',
    structure: '스스로 정한 기준과 원칙을 지키며 중심을 잡는 모습',
    reflection: '혼자 생각을 정리하고 내면을 들여다보는 시간이 꼭 필요한 모습',
    connection: '사람 사이의 분위기를 세심하게 읽고 조화를 만드는 모습',
    drive: '목표가 생기면 먼저 움직여 길을 여는 모습',
    freedom: '정해진 틀보다 나만의 방식과 변화를 원하는 모습',
  },
  career: {
    growth: '배울 거리가 계속 생기고 성장 곡선이 보이는 환경',
    expression: '내 아이디어와 결과물이 눈에 보이게 드러나는 일',
    stability: '예측 가능한 구조 속에서 성과가 꾸준히 쌓이는 일',
    structure: '역할과 책임이 분명하고 기준을 세우는 일',
    reflection: '깊이 파고드는 분석·연구·기획처럼 몰입이 필요한 일',
    connection: '사람과 사람, 팀과 팀을 잇고 조율하는 역할',
    drive: '도전적인 목표와 빠른 실행이 요구되는 자리',
    freedom: '자율성이 있고 새로운 방식을 시도할 여지가 있는 환경',
  },
  love: {
    growth: '함께 새로운 경험을 하며 서로 자라는 관계',
    expression: '마음을 솔직하고 생생하게 표현하고 확인받고 싶은 마음',
    stability: '신뢰와 꾸준함, 평범한 일상을 함께 지키는 관계',
    structure: '약속과 책임을 소중히 여기는 관계',
    reflection: '깊은 대화와 말하지 않아도 이해받는 감각',
    connection: '상대의 감정을 잘 살피고 맞춰 주려는 태도 — 내 마음도 같은 무게로 돌볼 것',
    drive: '마음이 생기면 적극적으로 다가가는 용기',
    freedom: '서로의 개인 공간과 자유를 존중하는 관계',
  },
  study: {
    growth: '호기심에서 출발해 넓게 탐색하는 배움',
    expression: '배운 것을 말하고 써 보고 만들어 보며 익히는 방식',
    stability: '반복과 루틴으로 차곡차곡 쌓는 방식',
    structure: '계획표와 목차, 체계를 세워 공부하는 방식',
    reflection: '원리가 이해될 때까지 깊이 파고드는 방식',
    connection: '함께 공부하거나 누군가에게 설명하며 익히는 방식',
    drive: '분명한 목표와 마감이 있을 때 생기는 집중력',
    freedom: '스스로 고른 주제와 방식으로 배울 때의 몰입',
  },
  wealth: {
    growth: '배움과 경험에 쓰는 돈에 가치를 두는 태도',
    expression: '나를 표현하고 즐거움을 주는 소비',
    stability: '저축과 안전망을 먼저 만들려는 태도',
    structure: '예산과 규칙을 세워 관리하는 습관',
    reflection: '충분히 비교하고 검토한 뒤 결정하는 신중함',
    connection: '소중한 사람과 나누는 데 쓰는 돈의 의미',
    drive: '목표를 위해 과감하게 움직이는 태도 — 위험 점검과 함께',
    freedom: '돈을 “선택의 자유”로 여기는 관점',
  },
  health: {
    growth: '새로운 활동을 시도하며 활력을 얻는 방식',
    expression: '감정을 표현하고 털어놓는 것이 곧 쉼이 되는 방식',
    stability: '규칙적인 생활 리듬이 회복의 바탕이 되는 방식',
    structure: '계획한 루틴을 지킬 때 마음이 편해지는 방식',
    reflection: '혼자만의 조용한 회복 시간이 필요한 방식',
    connection: '좋은 사람들과 보내는 시간이 회복이 되는 방식',
    drive: '몸을 움직여 에너지를 쓰는 방식 — 무리하지 않는 선에서',
    freedom: '답답할 때 환경을 바꾸고 환기하는 방식',
  },
};

export const QUESTIONS: Record<ChapterId, Record<Theme, string>> = {
  self: {
    growth: '최근에 “더 알고 싶다”고 느낀 주제는 무엇이었나요?', expression: '요즘 마음속에만 두고 꺼내지 못한 이야기가 있나요?',
    stability: '나를 가장 편안하게 만드는 일상의 장면은 무엇인가요?', structure: '내가 끝까지 지키고 싶은 원칙 한 가지는 무엇인가요?',
    reflection: '혼자 있는 시간에 주로 어떤 생각을 하나요?', connection: '다른 사람을 맞춰 주느라 미뤄 둔 내 마음은 없나요?',
    drive: '지금 당장 시작할 수 있는데 미루고 있는 일은 무엇인가요?', freedom: '나를 답답하게 하는 틀이 있다면 무엇인가요?',
  },
  career: {
    growth: '5년 뒤 “이건 늘었다”고 말하고 싶은 능력은 무엇인가요?', expression: '내 이름이 걸린 결과물을 만든다면 무엇을 만들고 싶나요?',
    stability: '일에서 꼭 지켜져야 하는 조건(시간·장소·보상)은 무엇인가요?', structure: '어떤 역할을 맡았을 때 가장 책임감이 생기나요?',
    reflection: '시간 가는 줄 모르고 파고들었던 주제는 무엇이었나요?', connection: '누군가를 도왔을 때 가장 보람 있었던 순간은 언제였나요?',
    drive: '가장 도전해 보고 싶은 목표는 무엇이고, 첫 단계는 무엇일까요?', freedom: '정해진 방식 대신 내 방식으로 해 보고 싶은 일은 무엇인가요?',
  },
  love: {
    growth: '관계 속에서 함께 해 보고 싶은 새로운 경험은 무엇인가요?', expression: '나는 사랑을 어떤 방식으로 표현하고, 어떤 방식으로 받고 싶나요?',
    stability: '관계에서 내가 가장 안심하는 순간은 언제인가요?', structure: '관계에서 꼭 지키고 싶은 약속은 무엇인가요?',
    reflection: '말하지 않아도 알아주길 바랐던 마음이 있었나요? 말로 전해 본다면?', connection: '상대에게 맞추느라 내가 놓친 것은 없었나요?',
    drive: '다가가고 싶지만 망설이는 마음이 있다면, 무엇이 망설이게 하나요?', freedom: '관계 안에서 내게 필요한 “나만의 시간”은 어느 정도인가요?',
  },
  study: {
    growth: '요즘 가장 궁금한 질문 하나를 적는다면?', expression: '배운 것을 누군가에게 설명해 본다면 어떤 주제가 좋을까요?',
    stability: '매일 10분이라도 지킬 수 있는 공부 루틴은 무엇일까요?', structure: '이번 달 배움의 목차를 세 줄로 정리한다면?',
    reflection: '“왜 그럴까?”를 끝까지 물어보고 싶은 개념은 무엇인가요?', connection: '함께 배우고 싶은 사람이나 모임이 있나요?',
    drive: '가장 가까운 마감이나 목표는 무엇이고, 오늘 할 수 있는 한 가지는?', freedom: '시험과 상관없이 순수하게 배우고 싶은 것은 무엇인가요?',
  },
  wealth: {
    growth: '나의 성장을 위해 기꺼이 쓰고 싶은 돈은 어디에 있나요?', expression: '최근 가장 만족스러웠던 소비는 무엇이었고, 왜 그랬나요?',
    stability: '마음이 놓이려면 어느 정도의 비상금이 필요하다고 느끼나요?', structure: '지난달 지출을 세 가지 범주로 나눠 본다면?',
    reflection: '돈에 대해 내가 가진 믿음은 어디에서 왔을까요?', connection: '함께 나누는 데 쓰는 돈은 내게 어떤 의미인가요?',
    drive: '이루고 싶은 재정 목표와 그 이유는 무엇인가요?', freedom: '돈이 충분하다면 어떤 선택을 하고 싶나요?',
  },
  health: {
    growth: '몸과 마음이 가벼워졌던 새로운 활동이 있었나요?', expression: '요즘 털어놓고 싶은 감정이 있다면 누구에게 말할 수 있을까요?',
    stability: '내 하루에서 가장 흔들리는 리듬(수면·식사·이동)은 무엇인가요?', structure: '무리하지 않고 지킬 수 있는 작은 건강 습관은 무엇일까요?',
    reflection: '진짜로 쉬었다고 느낀 마지막 순간은 언제였나요?', connection: '함께 있으면 회복되는 사람은 누구인가요?',
    drive: '에너지를 너무 많이 쓰고 있는 곳은 없나요?', freedom: '오늘 환기가 필요하다면 어디로, 무엇으로 바꿔 볼까요?',
  },
};

export const ACTIONS: Record<ChapterId, Record<Theme, string>> = {
  self: {
    growth: '이번 주에 처음 해 보는 일 하나를 골라 작게 시도해 보세요.', expression: '오늘 느낀 감정 하나를 세 문장으로 적어 보세요.',
    stability: '나를 편안하게 하는 루틴 하나를 정해 사흘 동안 지켜 보세요.', structure: '나의 원칙 세 가지를 적어 책상 가까이에 두세요.',
    reflection: '하루 10분, 휴대폰 없이 생각을 정리하는 시간을 가져 보세요.', connection: '오늘 하루는 “나는 어떻게 느끼지?”를 먼저 물어보세요.',
    drive: '미뤄 둔 일의 첫 5분만 지금 시작해 보세요.', freedom: '평소와 다른 길로 걷거나 다른 자리에서 일해 보세요.',
  },
  career: {
    growth: '관심 분야의 강의·글 하나를 골라 이번 주에 끝까지 보세요.', expression: '작은 포트폴리오 조각(글·작업물) 하나를 공개해 보세요.',
    stability: '내가 원하는 근무 조건을 우선순위대로 적어 보세요.', structure: '관심 직무의 실제 업무 목록을 찾아 나와 맞는지 표시해 보세요.',
    reflection: '관심 분야 현직자의 인터뷰나 기록을 하나 찾아 읽어 보세요.', connection: '궁금한 분야의 사람에게 짧은 질문 메시지를 보내 보세요.',
    drive: '목표를 위한 첫 단계를 날짜와 함께 달력에 적어 두세요.', freedom: '사이드 프로젝트 아이디어 하나를 한 페이지로 정리해 보세요.',
  },
  love: {
    growth: '소중한 사람과 함께 해 보지 않은 일을 하나 제안해 보세요.', expression: '고마운 마음을 구체적인 문장으로 전해 보세요.',
    stability: '관계에서 내가 안심하는 조건을 적고, 대화로 나눠 보세요.', structure: '지키고 싶은 약속 하나를 정해 꾸준히 지켜 보세요.',
    reflection: '“말하지 않아도 알겠지”라고 생각했던 것을 한 가지 말로 표현해 보세요.', connection: '오늘은 내 감정을 먼저 표현하는 연습을 해 보세요.',
    drive: '부담 없는 방식으로 먼저 안부를 건네 보세요.', freedom: '각자의 시간이 필요하다는 이야기를 편안하게 나눠 보세요.',
  },
  study: {
    growth: '궁금한 질문 하나에 대해 자료 세 개를 찾아 비교해 보세요.', expression: '오늘 배운 것을 다섯 줄로 요약해 누군가에게 설명해 보세요.',
    stability: '같은 시간, 같은 자리에서 25분 공부를 사흘 이어 가 보세요.', structure: '이번 주 공부 계획을 하루 단위로 쪼개 적어 보세요.',
    reflection: '이해되지 않은 개념 하나를 원리부터 다시 정리해 보세요.', connection: '스터디 친구나 질문할 사람을 한 명 찾아보세요.',
    drive: '가장 가까운 목표까지 남은 일을 체크리스트로 만들어 보세요.', freedom: '정해진 범위 밖에서 흥미로운 주제 하나를 탐험해 보세요.',
  },
  wealth: {
    growth: '배움에 쓰는 예산을 따로 정해 보세요.', expression: '만족도가 높은 소비 세 가지를 찾아 그 공통점을 적어 보세요.',
    stability: '작은 금액이라도 자동 저축을 설정해 보세요.', structure: '이번 달 예산을 세 범주로 나눠 기록해 보세요.',
    reflection: '큰 지출 전에 하루 기다리는 규칙을 시도해 보세요.', connection: '함께 쓰는 돈의 원칙을 가까운 사람과 이야기해 보세요.',
    drive: '목표 금액과 기한을 적고, 첫 달의 작은 목표를 정해 보세요.', freedom: '“이 돈으로 얻고 싶은 자유”를 한 문장으로 적어 보세요.',
  },
  health: {
    growth: '가볍게 할 수 있는 새로운 움직임(스트레칭·산책)을 시도해 보세요.', expression: '오늘의 감정을 일기에 한 줄 남겨 보세요.',
    stability: '잠드는 시간을 일정하게 맞추는 것부터 시작해 보세요.', structure: '물 마시기처럼 아주 작은 습관 하나를 체크해 보세요.',
    reflection: '잠들기 전 10분, 화면을 끄고 호흡에 집중해 보세요.', connection: '편안한 사람과 함께 걷거나 식사하는 시간을 만들어 보세요.',
    drive: '오늘 할 일 중 하나를 내려놓고 쉬는 시간을 확보해 보세요.', freedom: '짧은 산책으로 공간을 바꿔 기분을 환기해 보세요.',
  },
};

export const SYSTEM_LABEL = { saju: '사주명리', ziwei: '자미두수', astro: '서양 점성술' } as const;
