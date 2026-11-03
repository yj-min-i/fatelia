// 오늘의 별빛 — 날짜로 정해지는 "창작 메시지"와 실제 계산인 "오늘의 일진"을 분리한다.
import { dayGanzhi, Element, GENERATES, CONTROLS, ELEMENT_HANJA, tenGod, stemYang as _stemYang, type TenGod } from './saju';

export const DAILY_MESSAGES = [
  { theme: '새벽의 문', symbol: '☾', message: '아직 아무도 걷지 않은 길에도 별빛은 먼저 내려앉아 있어요. 오늘은 처음이라는 이유만으로 망설이지 않아도 괜찮아요.', action: '오늘 처음 해 보는 작은 일 하나에 “시작”이라고 이름 붙여 보세요.' },
  { theme: '잔잔한 호수', symbol: '◌', message: '흔들리던 물도 가만히 두면 하늘을 비춰요. 오늘은 서두르지 않는 마음이 가장 큰 힘이 될 거예요.', action: '중요한 답장 하나는 숨을 세 번 고른 뒤에 보내 보세요.' },
  { theme: '꽃잎의 편지', symbol: '❀', message: '말하지 못한 고마움은 꽃잎처럼 가벼워서, 꺼내는 순간 누군가의 하루가 환해져요.', action: '고마웠던 사람에게 한 문장짜리 메시지를 보내 보세요.' },
  { theme: '별의 지도', symbol: '✧', message: '모든 별을 한 번에 이을 필요는 없어요. 오늘은 바로 옆의 별 하나만 이어도 충분해요.', action: '할 일 목록에서 가장 작은 일 하나를 먼저 끝내 보세요.' },
  { theme: '달빛 정원', symbol: '☽', message: '쉬는 것도 자라는 일의 일부예요. 꽃은 밤에도 조용히 피어날 준비를 하니까요.', action: '오늘 밤에는 평소보다 15분 일찍 화면을 꺼 보세요.' },
  { theme: '수정의 빛', symbol: '◇', message: '복잡한 마음도 여러 면을 가진 수정처럼 빛날 수 있어요. 한 면만 보고 나를 판단하지 마세요.', action: '오늘 나를 칭찬할 점 세 가지를 적어 보세요.' },
  { theme: '바람의 노래', symbol: '〰', message: '정해진 길에서 잠시 벗어나는 바람이 새로운 향기를 데려와요. 오늘은 익숙한 것 하나를 바꿔 보세요.', action: '평소와 다른 길로 걷거나 새로운 음악을 들어 보세요.' },
  { theme: '등불 하나', symbol: '✺', message: '어둠을 모두 밝힐 필요는 없어요. 내 발밑을 비추는 등불 하나면 다음 걸음은 충분히 보여요.', action: '오늘의 가장 중요한 일 하나만 정해 적어 두세요.' },
  { theme: '은하의 다리', symbol: '⁂', message: '멀리 있는 사람과 나 사이에도 보이지 않는 다리가 놓여 있어요. 먼저 건너가는 용기가 인연을 만들어요.', action: '한동안 연락하지 못한 사람에게 안부를 건네 보세요.' },
  { theme: '씨앗의 시간', symbol: '❦', message: '눈에 보이지 않는다고 자라지 않는 것은 아니에요. 오늘의 노력도 흙 속에서 조용히 뿌리를 내리고 있어요.', action: '꾸준히 하고 있는 일을 오늘도 5분만 이어 가 보세요.' },
  { theme: '무지개 계단', symbol: '◠', message: '비가 지나간 자리에 색이 피어나요. 오늘의 어려움도 언젠가 나만의 색이 될 거예요.', action: '최근 힘들었던 일에서 배운 점 하나를 적어 보세요.' },
  { theme: '시계탑의 종', symbol: '◷', message: '모든 일에는 저마다의 시간이 있어요. 남의 시계가 아니라 내 시계의 종소리에 귀 기울여 보세요.', action: '오늘 하루 비교하는 생각이 들면 “나의 속도”라고 속으로 말해 보세요.' },
  { theme: '진주의 숨', symbol: '○', message: '작은 불편함이 오래 감싸이면 진주가 되듯, 천천히 다듬어지는 마음도 아름다워요.', action: '마음에 걸린 일을 한 줄로 적고, 오늘은 거기까지만 해도 괜찮다고 말해 주세요.' },
  { theme: '구름 위 산책', symbol: '☁', message: '가끔은 높은 곳에서 바라보면 고민의 크기가 달라 보여요. 오늘은 한 걸음 물러서 바라보기.', action: '고민 하나를 “1년 뒤의 나”의 시선으로 다시 읽어 보세요.' },
  { theme: '별똥별의 약속', symbol: '☄', message: '소원은 빌 때보다 기억할 때 더 강해져요. 오늘 내가 바라는 것을 한 번 더 떠올려 보세요.', action: '소원의 정원에 오늘의 다짐을 한 줄 남겨 보세요.' },
  { theme: '오로라 커튼', symbol: '≈', message: '변화는 한순간이 아니라 천천히 물드는 빛이에요. 어제와 조금 다른 오늘이면 충분해요.', action: '어제보다 조금 나아진 점 하나를 찾아보세요.' },
  { theme: '고요한 서재', symbol: '▤', message: '답이 보이지 않을 때는 질문을 다시 적어 보세요. 좋은 질문은 이미 답의 절반이에요.', action: '지금 가장 큰 고민을 질문 형태로 바꿔 적어 보세요.' },
  { theme: '하프의 현', symbol: '♫', message: '너무 팽팽한 현은 끊어지고, 너무 느슨한 현은 소리가 나지 않아요. 오늘은 나에게 맞는 긴장을 찾아요.', action: '하루 중 10분, 아무것도 하지 않는 시간을 일부러 만들어 보세요.' },
  { theme: '나비의 날개', symbol: 'ღ', message: '작은 날갯짓이 먼 곳의 바람을 바꾼대요. 오늘 나의 작은 친절도 어딘가에 닿을 거예요.', action: '누군가에게 이유 없는 친절을 하나 건네 보세요.' },
  { theme: '별빛 우체통', symbol: '✉', message: '미래의 나에게 편지를 쓴다면 어떤 말을 하고 싶나요? 그 말이 오늘의 나에게도 필요한 말일지 몰라요.', action: '한 달 뒤의 나에게 세 줄짜리 편지를 남겨 보세요.' },
  { theme: '숲의 속삭임', symbol: '♣', message: '큰 나무도 한때는 작은 새싹이었어요. 오늘 내가 작게 느껴져도, 그건 자라는 중이라는 뜻이에요.', action: '배우고 있는 것 하나를 오늘 조금 더 연습해 보세요.' },
  { theme: '달의 뒷면', symbol: '◐', message: '보이지 않는 면에도 이야기가 있어요. 오늘은 누군가의 보이지 않는 사정을 한 번 더 헤아려 보아요.', action: '오해했던 일이 있다면 상대의 입장을 한 줄로 적어 보세요.' },
  { theme: '빛의 분수', symbol: '⟡', message: '나눌수록 줄어들지 않는 것이 있어요. 미소, 응원, 그리고 따뜻한 말 한마디.', action: '오늘 만나는 사람에게 진심 어린 응원을 건네 보세요.' },
  { theme: '항해의 별', symbol: '✦', message: '파도가 높아도 북극성은 같은 자리에 있어요. 내가 소중히 여기는 가치가 오늘의 방향을 알려 줄 거예요.', action: '나에게 가장 중요한 가치 단어 하나를 골라 보세요.' },
  { theme: '종이배', symbol: '⛵', message: '완벽하게 접지 않은 종이배도 물 위에 떠요. 오늘은 완벽보다 “띄워 보기”를 선택해요.', action: '미뤄 둔 일을 70% 완성도로 먼저 내보내 보세요.' },
  { theme: '보석 상자', symbol: '◆', message: '지난날의 작은 기쁨들은 마음속 보석 상자에 그대로 남아 있어요. 오늘은 그중 하나를 꺼내 보아요.', action: '최근 웃었던 순간 하나를 나의 서재에 기록해 보세요.' },
  { theme: '안개 속 등대', symbol: '⌂', message: '앞이 잘 보이지 않을 때는 멀리 보지 말고 등대의 깜빡임만 따라가요. 한 번에 한 걸음이면 돼요.', action: '오늘 할 수 있는 일과 내일로 미룰 일을 나눠 적어 보세요.' },
  { theme: '별자리 퍼즐', symbol: '✶', message: '흩어진 경험들이 언젠가 하나의 별자리가 될 거예요. 지금은 조각을 모으는 시간이에요.', action: '최근 경험 세 가지를 적고 그 사이의 연결점을 찾아보세요.' },
  { theme: '꿈의 정원사', symbol: '✿', message: '소원은 심고 물을 주어야 자라요. 오늘 내 소원에 줄 수 있는 물 한 컵은 무엇일까요?', action: '이루고 싶은 일을 위해 오늘 할 수 있는 가장 작은 행동을 하나 해 보세요.' },
  { theme: '은빛 거울', symbol: '◎', message: '거울 속 나에게 다정한 말을 건넨 적이 있나요? 오늘은 나에게도 친구처럼 말해 주세요.', action: '“오늘도 애썼어”라고 스스로에게 소리 내어 말해 보세요.' },
  { theme: '시간의 모래', symbol: '⧗', message: '흘러간 시간은 사라지지 않고 나를 만든 모래가 되었어요. 오늘의 시간도 내일의 나를 만들어요.', action: '오늘 하루 가장 의미 있었던 30분을 기록해 보세요.' },
];

export const TALISMAN_THEMES = [
  { id: 'courage', name: '용기의 부적', blessing: '두려움보다 한 걸음 더 큰 마음이 함께하기를', colors: ['#9274CF', '#EEB7DA', '#FFE7A8'] },
  { id: 'calm', name: '평온의 부적', blessing: '흔들리는 마음이 잔잔한 호수처럼 고요해지기를', colors: ['#8CA8EE', '#9EDDD3', '#F4F1FF'] },
  { id: 'bond', name: '인연의 부적', blessing: '좋은 사람과 좋은 마음이 서로를 알아보기를', colors: ['#EEB7DA', '#F6D6E8', '#9274CF'] },
  { id: 'study', name: '배움의 부적', blessing: '오늘 배운 한 줄이 내일의 별빛이 되기를', colors: ['#8CA8EE', '#9274CF', '#E8E0FF'] },
  { id: 'rest', name: '쉼의 부적', blessing: '애쓴 하루 끝에 포근한 쉼이 머물기를', colors: ['#9EDDD3', '#C9F0E8', '#8CA8EE'] },
  { id: 'wish', name: '소망의 부적', blessing: '마음속 소원이 별빛 한 조각처럼 반짝이기를', colors: ['#9274CF', '#8CA8EE', '#EEB7DA'] },
  { id: 'new', name: '새 시작의 부적', blessing: '처음의 설렘이 끝까지 나를 데려가기를', colors: ['#FFD6A5', '#EEB7DA', '#9EDDD3'] },
];

/** 한국 날짜(Asia/Seoul) 문자열 */
export function seoulDateString(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  return f.format(d);
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function dailyContent(dateStr: string) {
  const h = hash('fatelia:' + dateStr);
  const msg = DAILY_MESSAGES[h % DAILY_MESSAGES.length];
  const tal = TALISMAN_THEMES[(h >>> 8) % TALISMAN_THEMES.length];
  const [y, m, d] = dateStr.split('-').map(Number);
  const iljin = dayGanzhi(y, m, d);
  return { date: dateStr, ...msg, talisman: { ...tal, seed: h }, iljin };
}

/** 오늘 일진 천간 오행과 나의 일간 오행의 전통적 관계(생·극·비화) */
export function iljinRelation(myElement: Element, todayElement: Element) {
  if (myElement === todayElement) return { kind: '비화(比和)', text: `오늘의 일진 천간이 나의 일간과 같은 ${todayElement}${ELEMENT_HANJA[todayElement]} 기운이에요. 전통적으로 “나와 같은 편”이 있는 날로 해석하며, 함께하는 일이나 자기 주관을 세우는 일을 떠올려 볼 수 있어요.` };
  if (GENERATES[todayElement] === myElement) return { kind: '생(生)을 받음', text: `오늘의 ${todayElement} 기운이 나의 ${myElement} 기운을 북돋는(생하는) 관계로 해석돼요. 배움을 받아들이거나 도움을 청하기 좋은 상징으로 읽을 수 있어요.` };
  if (GENERATES[myElement] === todayElement) return { kind: '생(生)을 줌', text: `나의 ${myElement} 기운이 오늘의 ${todayElement} 기운을 북돋는 관계예요. 표현하고 나누는 날의 상징으로 읽을 수 있지만, 에너지를 너무 쓰지 않도록 쉼도 챙겨 보세요.` };
  if (CONTROLS[myElement] === todayElement) return { kind: '극(剋)을 함', text: `나의 ${myElement} 기운이 오늘의 ${todayElement} 기운을 다스리는 관계예요. 정리하고 마무리하는 일의 상징으로 해석할 수 있어요.` };
  return { kind: '극(剋)을 받음', text: `오늘의 ${todayElement} 기운이 나의 ${myElement} 기운을 다스리는 관계예요. 전통적으로 규칙과 책임을 의식하는 날로 읽으며, 무리하기보다 차분히 점검해 보는 하루를 제안해요.` };
}

// ── 사주 맞춤 오늘의 메시지·부적 ──────────────────────────
// 오늘 일진의 천간이 "나의 일간"에게 어떤 십신(十神)인지, 오늘 지지와 "나의 일지"가 합·충인지,
// 그리고 내 원국에 부족한 오행이 오늘 들어오는지를 보고 메시지와 부적을 고른다.
// 같은 날이라도 일간·일지·원국이 다르면 결과가 달라진다(전통적 상징 해석이며 미래 예측이 아님).

type Personal = { theme: string; symbol: string; message: string; action: string };
const BY_TEN_GOD: Record<TenGod, { talisman: { id: string; name: string; blessing: string }; msgs: Personal[] }> = {
  비견: { talisman: { id: 'self', name: '나다움의 부적', blessing: '남의 속도가 아닌 나의 걸음으로 단단히 나아가기를' }, msgs: [
    { theme: '나란히 걷는 별', symbol: '✦', message: '오늘은 나와 닮은 기운이 곁에 머무는 날로 읽혀요. 혼자 버티기보다 비슷한 마음을 가진 사람과 나란히 걸어 보세요.', action: '함께 하면 좋을 일을 한 사람에게 먼저 제안해 보세요.' },
    { theme: '단단한 기둥', symbol: '▮', message: '내 생각을 또렷하게 세우기 좋은 기운이에요. 흔들릴 때마다 “내가 정한 기준”을 떠올려 보세요.', action: '오늘 지키고 싶은 원칙 하나를 짧게 적어 두세요.' },
    { theme: '거울 속 친구', symbol: '◎', message: '나와 같은 결의 사람에게서 나를 비춰 보는 날이에요. 비교 대신 응원을 주고받으면 마음이 가벼워져요.', action: '요즘 힘이 되어 준 사람에게 고맙다고 한 줄 남겨 보세요.' } ] },
  겁재: { talisman: { id: 'brave', name: '용기의 부적', blessing: '두려움보다 한 걸음 더 큰 마음이 함께하기를' }, msgs: [
    { theme: '경쟁의 바람', symbol: '〰', message: '승부욕이 살짝 올라오는 기운이에요. 이기는 것보다 “나답게 해냈다”에 점수를 주면 마음이 편해져요.', action: '오늘의 목표를 남이 아닌 어제의 나와 비교해 보세요.' },
    { theme: '나누는 손', symbol: '❖', message: '가진 것을 나눌 때 오히려 마음이 채워지는 날로 읽혀요. 다만 무리한 약속은 조금 아껴 두세요.', action: '부탁을 받으면 바로 답하지 말고 한 번 생각할 시간을 가져 보세요.' },
    { theme: '불꽃의 결심', symbol: '✺', message: '미뤄 둔 결심에 불을 붙이기 좋은 기운이에요. 크게보다 짧고 굵게 시작해 보세요.', action: '10분 타이머를 켜고 미뤄 둔 일을 바로 시작해 보세요.' } ] },
  식신: { talisman: { id: 'express', name: '표현의 부적', blessing: '마음속 이야기가 따뜻한 말과 작품이 되어 흘러나오기를' }, msgs: [
    { theme: '흘러나오는 노래', symbol: '♫', message: '오늘은 내 안의 것을 밖으로 꺼내기 좋은 기운으로 읽혀요. 글, 그림, 요리처럼 손으로 만드는 일에 마음이 실려요.', action: '좋아하는 것을 하나 만들어 사진으로 남겨 보세요.' },
    { theme: '맛있는 쉼', symbol: '☕', message: '여유와 즐거움이 힘이 되는 날이에요. 잘 먹고 잘 쉬는 것도 오늘의 중요한 일이에요.', action: '천천히 맛을 음미하며 식사 한 끼를 해 보세요.' },
    { theme: '꽃 피는 재능', symbol: '✿', message: '작은 재능이 조용히 꽃을 피우는 기운이에요. 완벽하지 않아도 보여 주는 용기가 다음 기회를 불러요.', action: '만든 것 하나를 가까운 사람에게 보여 주세요.' } ] },
  상관: { talisman: { id: 'spark', name: '영감의 부적', blessing: '새로운 생각이 별똥별처럼 반짝이며 길을 열기를' }, msgs: [
    { theme: '반짝이는 생각', symbol: '☄', message: '틀을 깨는 아이디어가 잘 떠오르는 기운이에요. 다만 말이 빨라질 수 있으니 한 박자 쉬고 전해 보세요.', action: '떠오른 아이디어를 메모하고, 공유는 다시 읽어 본 뒤에 해 보세요.' },
    { theme: '새 길의 지도', symbol: '⌁', message: '익숙한 방식에 질문을 던지기 좋은 날로 읽혀요. “왜 꼭 이렇게 해야 할까?”가 오늘의 열쇠예요.', action: '반복하는 일 하나를 더 쉬운 방법으로 바꿔 보세요.' },
    { theme: '솔직한 편지', symbol: '✉', message: '마음을 솔직하게 표현하고 싶어지는 기운이에요. 부드러운 말투를 입히면 진심이 더 잘 닿아요.', action: '하고 싶은 말을 쓰고, 날카로운 단어 하나를 다정한 말로 바꿔 보세요.' } ] },
  편재: { talisman: { id: 'chance', name: '기회의 부적', blessing: '스쳐 가는 좋은 기회를 알아보는 밝은 눈이 함께하기를' }, msgs: [
    { theme: '넓은 바다', symbol: '≈', message: '바깥으로 활동이 넓어지는 기운이에요. 새로운 사람, 새로운 장소에서 뜻밖의 연결이 생길 수 있어요.', action: '평소 안 가던 곳에 들르거나 새 모임 소식을 찾아보세요.' },
    { theme: '흐르는 물길', symbol: '⟿', message: '움직일수록 길이 보이는 날로 읽혀요. 다만 충동적인 지출은 하루만 미뤄 보세요.', action: '사고 싶은 것이 생기면 장바구니에만 담아 두고 내일 다시 보세요.' },
    { theme: '모험가의 나침반', symbol: '✧', message: '새로운 시도에 마음이 끌리는 기운이에요. 작게 실험해 보면 부담 없이 배울 수 있어요.', action: '관심 있던 분야를 30분만 직접 체험해 보세요.' } ] },
  정재: { talisman: { id: 'steady', name: '성실의 부적', blessing: '차곡차곡 쌓은 하루들이 든든한 결실이 되기를' }, msgs: [
    { theme: '차곡차곡 쌓는 돌', symbol: '▤', message: '꾸준함이 빛나는 기운으로 읽혀요. 눈에 띄지 않던 노력이 하나씩 자리를 잡는 날이에요.', action: '이번 주 할 일을 정리하고 가장 확실한 하나를 끝내 보세요.' },
    { theme: '알뜰한 정원', symbol: '❦', message: '내가 가진 것을 돌보는 데 마음이 가는 날이에요. 정리 정돈이 생각까지 맑게 해 줘요.', action: '책상이나 휴대폰 사진첩을 10분만 정리해 보세요.' },
    { theme: '믿음의 열쇠', symbol: '⚿', message: '약속을 지키는 모습이 신뢰를 쌓는 기운이에요. 작은 약속부터 지켜 보세요.', action: '미뤄 둔 답장이나 약속 하나를 오늘 마무리해 보세요.' } ] },
  편관: { talisman: { id: 'courage', name: '극복의 부적', blessing: '어려운 고개를 넘는 단단한 힘이 함께하기를' }, msgs: [
    { theme: '높은 고개', symbol: '⛰', message: '도전과 압박이 함께 오는 기운으로 읽혀요. 한 번에 다 하려 하지 말고 오르막을 나눠 오르세요.', action: '부담되는 일을 세 단계로 나누고 첫 단계만 해 보세요.' },
    { theme: '단련의 불', symbol: '🜂', message: '긴장감이 나를 단련하는 날이에요. 몸을 움직이면 마음의 긴장도 함께 풀려요.', action: '짧게라도 걷거나 스트레칭으로 몸을 풀어 보세요.' },
    { theme: '용기의 깃발', symbol: '⚑', message: '피하고 싶던 일과 마주할 힘이 생기는 기운이에요. 오늘의 작은 용기가 내일을 가볍게 해요.', action: '미뤄 둔 어려운 연락 하나를 오늘 해 보세요.' } ] },
  정관: { talisman: { id: 'order', name: '바른 길의 부적', blessing: '맡은 자리에서 반듯하게 빛나며 인정받기를' }, msgs: [
    { theme: '반듯한 길', symbol: '⊟', message: '규칙과 책임이 잘 맞물리는 기운이에요. 맡은 일을 차분히 해내면 신뢰가 쌓이는 날로 읽혀요.', action: '오늘 해야 할 일을 시간 순서대로 적어 보세요.' },
    { theme: '단정한 옷깃', symbol: '◇', message: '단정함과 예의가 좋은 인상을 남기는 날이에요. 작은 배려가 큰 차이를 만들어요.', action: '약속 시간보다 5분 일찍 도착해 보세요.' },
    { theme: '등대의 약속', symbol: '⌂', message: '내가 지키는 원칙이 다른 사람에게 길잡이가 되는 기운이에요.', action: '도움이 필요한 사람에게 내가 아는 것을 하나 알려 주세요.' } ] },
  편인: { talisman: { id: 'insight', name: '직관의 부적', blessing: '조용한 마음에서 깊은 깨달음이 떠오르기를' }, msgs: [
    { theme: '달의 뒷면', symbol: '◐', message: '혼자만의 시간에서 영감이 오는 기운으로 읽혀요. 남들과 다른 관점이 오늘의 강점이에요.', action: '조용한 곳에서 15분 동안 생각을 자유롭게 적어 보세요.' },
    { theme: '비밀의 서재', symbol: '❡', message: '깊이 파고드는 공부와 탐구가 잘 맞는 날이에요. 궁금했던 것을 끝까지 찾아보세요.', action: '궁금했던 주제 하나를 검색해 핵심을 세 줄로 정리해 보세요.' },
    { theme: '안개 속 별', symbol: '✶', message: '생각이 많아질 수 있는 기운이에요. 머릿속을 종이에 옮기면 안개가 걷혀요.', action: '걱정되는 일을 적고 “내가 할 수 있는 일”에만 표시해 보세요.' } ] },
  정인: { talisman: { id: 'study', name: '배움의 부적', blessing: '오늘 배운 한 줄이 내일의 별빛이 되기를' }, msgs: [
    { theme: '포근한 담요', symbol: '☁', message: '도움과 배움을 받기 좋은 기운으로 읽혀요. 혼자 해결하려 애쓰기보다 물어보면 길이 쉬워져요.', action: '막힌 일 하나를 믿을 만한 사람에게 물어보세요.' },
    { theme: '등불 아래 책', symbol: '▥', message: '차분히 익히고 정리하는 공부가 잘 되는 날이에요. 기초를 다지는 시간이 든든한 바탕이 돼요.', action: '배운 내용을 남에게 설명하듯 짧게 정리해 보세요.' },
    { theme: '감사의 편지', symbol: '♡', message: '나를 아껴 준 사람들을 떠올리게 되는 기운이에요. 받은 마음을 기억하면 내 마음도 따뜻해져요.', action: '고마운 사람에게 안부 메시지를 보내 보세요.' } ] },
};
const ELEMENT_COLORS: Record<Element, string[]> = {
  목: ['#6fbf8e', '#9EDDD3', '#E9F7EF'], 화: ['#EE8FB0', '#FFC6A8', '#FFF1E8'], 토: ['#D9B26A', '#F3DCA2', '#FFF6E0'], 금: ['#B9C3E6', '#E8E0FF', '#FFFFFF'], 수: ['#6F8EE0', '#8CA8EE', '#DDE7FF'],
};
const BRANCHES_ORDER = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const SIX_HARMONY: Record<string, string> = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };

export interface PersonalInput { dayStem: string; dayBranch: string; dayElement: Element; missing: Element[]; signature: string }

export function personalDaily(dateStr: string, me: PersonalInput) {
  const base = dailyContent(dateStr);
  const todayStem = base.iljin.ganzhi[0], todayBranch = base.iljin.ganzhi[1];
  const god = tenGod(me.dayStem, base.iljin.stemElement, _stemYang(todayStem));
  const set = BY_TEN_GOD[god];
  const h = hash(`fatelia:${dateStr}:${me.signature}`);
  const msg = set.msgs[h % set.msgs.length];
  // 지지 관계(일지 기준): 육합·충·같음
  const bi = BRANCHES_ORDER.indexOf(todayBranch), mi = BRANCHES_ORDER.indexOf(me.dayBranch);
  let branchNote = '';
  if (SIX_HARMONY[me.dayBranch] === todayBranch) branchNote = '오늘의 지지가 나의 일지와 육합(六合)을 이루는 날로 해석돼요. 마음이 잘 맞는 사람과의 대화가 순조로운 상징으로 읽을 수 있어요.';
  else if (bi >= 0 && mi >= 0 && Math.abs(bi - mi) === 6) branchNote = '오늘의 지지가 나의 일지와 충(沖)을 이루는 날로 해석돼요. 일정이 바뀌기 쉬운 상징이니 여유 시간을 조금 남겨 두면 좋아요.';
  else if (todayBranch === me.dayBranch) branchNote = '오늘의 지지가 나의 일지와 같아요. 나의 평소 리듬을 지키는 것이 힘이 되는 날로 읽어요.';
  const fills = me.missing.filter((e) => e === base.iljin.stemElement || e === base.iljin.branchElement);
  const fillNote = fills.length ? `내 원국에 드물던 ${fills.map((e) => `${e}${ELEMENT_HANJA[e]}`).join('·')} 기운이 오늘 들어와요. 평소와 다른 방식이 의외로 잘 맞을 수 있어요.` : '';
  const talisman = { id: set.talisman.id, name: set.talisman.name, blessing: set.talisman.blessing, colors: ELEMENT_COLORS[me.dayElement], seed: h };
  return { ...base, ...msg, talisman, personal: { tenGod: god, branchNote, fillNote } };
}
