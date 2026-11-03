// 출생 정보 검증과 시간대 변환.
// 역사적 시간대(한국의 UTC+8:30 시기, 1948~1961·1987~1988 서머타임 등)는
// 직접 표를 만들지 않고, 브라우저/Node에 내장된 IANA 시간대 데이터베이스(Intl API)에 맡긴다.
// IANA tzdb의 1970년 이전 기록은 "최선의 추정"이며 일부 날짜는 학계/역서마다 다를 수 있다.

export interface Region {
  id: string;
  name: string;
  lat: number;
  lon: number;
  note: string;
}

// 17개 시·도 대표 좌표 — 시청/도청 소재지 부근의 근사값(소수점 4자리).
export const KOREA_REGIONS: Region[] = [
  { id: 'seoul', name: '서울', lat: 37.5665, lon: 126.978, note: '서울시청 부근' },
  { id: 'busan', name: '부산', lat: 35.1796, lon: 129.0756, note: '부산시청 부근' },
  { id: 'daegu', name: '대구', lat: 35.8714, lon: 128.6014, note: '대구시청 부근' },
  { id: 'incheon', name: '인천', lat: 37.4563, lon: 126.7052, note: '인천시청 부근' },
  { id: 'gwangju', name: '광주', lat: 35.1595, lon: 126.8526, note: '광주시청 부근' },
  { id: 'daejeon', name: '대전', lat: 36.3504, lon: 127.3845, note: '대전시청 부근' },
  { id: 'ulsan', name: '울산', lat: 35.5384, lon: 129.3114, note: '울산시청 부근' },
  { id: 'sejong', name: '세종', lat: 36.48, lon: 127.289, note: '세종시청 부근' },
  { id: 'gyeonggi', name: '경기', lat: 37.2752, lon: 127.0095, note: '수원(경기도청 부근)' },
  { id: 'gangwon', name: '강원', lat: 37.8813, lon: 127.7298, note: '춘천(강원도청 부근)' },
  { id: 'chungbuk', name: '충북', lat: 36.6424, lon: 127.489, note: '청주(충북도청 부근)' },
  { id: 'chungnam', name: '충남', lat: 36.6588, lon: 126.6728, note: '홍성 내포(충남도청 부근)' },
  { id: 'jeonbuk', name: '전북', lat: 35.8242, lon: 127.148, note: '전주(전북도청 부근)' },
  { id: 'jeonnam', name: '전남', lat: 34.8161, lon: 126.4629, note: '무안 남악(전남도청 부근)' },
  { id: 'gyeongbuk', name: '경북', lat: 36.576, lon: 128.5056, note: '안동(경북도청 부근)' },
  { id: 'gyeongnam', name: '경남', lat: 35.2383, lon: 128.6924, note: '창원(경남도청 부근)' },
  { id: 'jeju', name: '제주', lat: 33.4996, lon: 126.5312, note: '제주시(제주도청 부근)' },
];

export const OVERSEAS_TIMEZONES = [
  'Asia/Seoul', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Taipei', 'Asia/Hong_Kong', 'Asia/Singapore',
  'Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Kolkata', 'Australia/Sydney', 'Europe/London',
  'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'America/Toronto', 'America/Vancouver', 'Pacific/Honolulu', 'UTC',
];

export type ZiweiMethod = 'none' | 'male' | 'female';

export interface BirthInput {
  date: string; // YYYY-MM-DD (양력)
  time: string; // HH:mm (24시간) — timeUnknown이면 무시
  timeUnknown: boolean;
  regionId: string; // KOREA_REGIONS id 또는 'custom'
  lat?: number | null;
  lon?: number | null;
  timeZone?: string; // custom일 때 IANA 이름
  ziweiMethod: ZiweiMethod;
  sajuDayBoundary?: 'midnight' | 'zi23'; // 23시 일주 경계
  trueSolarTime?: boolean; // 경도 보정(지방평균태양시)
  houseSystem?: 'placidus' | 'equal' | 'whole';
}

export interface ResolvedBirth {
  input: BirthInput;
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute: number | null;
  timeZone: string;
  lat: number;
  lon: number;
  locationLabel: string;
  usedRepresentativeCoords: boolean;
  utc: Date; // 시간 모름이면 현지 정오 기준
  utcOffsetMinutes: number;
  warnings: string[];
}

export type ValidationErrors = Partial<Record<'date' | 'time' | 'region' | 'coords' | 'timeZone', string>>;

export function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number) {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

/** 자유 입력(19950315, 1995.3.15, 1995/03/15 등)을 YYYY-MM-DD로 정규화 */
export function normalizeDateText(text: string): string {
  const t = text.trim();
  const digits = t.replace(/\D/g, '');
  const m = t.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if (/^\d{8}$/.test(digits) && digits.length === t.replace(/\s/g, '').length) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return t;
}

export function normalizeTimeText(text: string): string {
  const t = text.trim();
  const m = t.match(/^(\d{1,2})\D+(\d{1,2})$/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
  if (/^\d{3,4}$/.test(t)) {
    const p = t.padStart(4, '0');
    return `${p.slice(0, 2)}:${p.slice(2)}`;
  }
  return t;
}

export function validateDate(date: string, today = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return '날짜 형식 오류: YYYY-MM-DD 형태(예: 1995-03-15)로 입력해 주세요.';
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < MIN_YEAR || y > MAX_YEAR) return `연도는 ${MIN_YEAR}~${MAX_YEAR} 사이로 입력해 주세요.`;
  if (mo < 1 || mo > 12) return '존재하지 않는 날짜입니다: 월은 1~12 사이여야 합니다.';
  if (d < 1 || d > daysInMonth(y, mo)) {
    if (mo === 2 && d === 29) return `존재하지 않는 날짜입니다: ${y}년은 윤년이 아니어서 2월 29일이 없습니다.`;
    return `존재하지 않는 날짜입니다: ${y}년 ${mo}월은 ${daysInMonth(y, mo)}일까지 있습니다.`;
  }
  const ymd = y * 10000 + mo * 100 + d;
  const t = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  if (ymd > t) return '미래의 날짜는 출생일로 입력할 수 없습니다.';
  return null;
}

export function validateTime(time: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return '시간 형식 오류: 24시간 HH:mm 형태(예: 14:30)로 입력해 주세요.';
  if (+m[1] > 23 || +m[2] > 59) return '시간 형식 오류: 시는 00~23, 분은 00~59 사이여야 합니다.';
  return null;
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function validateBirth(input: BirthInput, today = new Date()): ValidationErrors {
  const e: ValidationErrors = {};
  const de = validateDate(input.date, today);
  if (de) e.date = de;
  if (!input.timeUnknown) {
    const te = validateTime(input.time);
    if (te) e.time = te;
  }
  if (!input.regionId) e.region = '출생 지역 미선택: 17개 시·도 중 하나 또는 “직접 입력”을 선택해 주세요.';
  const hasLat = input.lat !== null && input.lat !== undefined && !Number.isNaN(input.lat);
  const hasLon = input.lon !== null && input.lon !== undefined && !Number.isNaN(input.lon);
  if (input.regionId === 'custom') {
    if (!hasLat || !hasLon) e.coords = '직접 입력을 선택했다면 위도와 경도를 모두 입력해 주세요.';
    if (!input.timeZone || !isValidTimeZone(input.timeZone)) e.timeZone = '올바른 시간대(IANA 이름, 예: Asia/Seoul)를 선택해 주세요.';
  }
  if (hasLat && (input.lat! < -90 || input.lat! > 90)) e.coords = '위도는 -90~90 사이여야 합니다.';
  if (hasLon && (input.lon! < -180 || input.lon! > 180)) e.coords = '경도는 -180~180 사이여야 합니다.';
  if (hasLat !== hasLon && input.regionId !== 'custom') e.coords = '위도와 경도는 함께 입력하거나 둘 다 비워 주세요.';
  return e;
}

/** 특정 UTC 시각에서 시간대의 UTC 오프셋(분) */
export function tzOffsetMinutes(utcMs: number, timeZone: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(utcMs))) if (part.type !== 'literal') p[part.type] = +part.value;
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/** 현지 벽시계 시각 → UTC. 서머타임 공백/중복 시간도 경고와 함께 처리 */
export function wallTimeToUtc(y: number, mo: number, d: number, h: number, mi: number, timeZone: string) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall - tzOffsetMinutes(wall, timeZone) * 60000;
  guess = wall - tzOffsetMinutes(guess, timeZone) * 60000;
  const off = tzOffsetMinutes(guess, timeZone);
  const back = guess + off * 60000;
  const warnings: string[] = [];
  if (back !== wall) warnings.push('입력한 시각은 해당 지역의 서머타임 전환으로 존재하지 않는 시각일 수 있어 가장 가까운 시각으로 처리했습니다.');
  const offA = tzOffsetMinutes(guess - 3 * 3600000, timeZone);
  const offB = tzOffsetMinutes(guess + 3 * 3600000, timeZone);
  if (offA !== offB) warnings.push('출생일 전후로 해당 지역의 시간대(서머타임 등)가 바뀌었습니다. 기록된 시각이 어느 기준인지 확인해 보세요.');
  return { utc: new Date(guess), offsetMinutes: off, warnings };
}

export function resolveBirth(input: BirthInput): ResolvedBirth {
  const [y, mo, d] = input.date.split('-').map(Number);
  const region = KOREA_REGIONS.find((r) => r.id === input.regionId);
  const timeZone = input.regionId === 'custom' ? input.timeZone || 'UTC' : 'Asia/Seoul';
  const hasCoords = input.lat !== null && input.lat !== undefined && input.lon !== null && input.lon !== undefined && !Number.isNaN(input.lat) && !Number.isNaN(input.lon);
  const lat = hasCoords ? Number(input.lat) : region?.lat ?? 37.5665;
  const lon = hasCoords ? Number(input.lon) : region?.lon ?? 126.978;
  const usedRepresentativeCoords = !hasCoords;
  let hour: number | null = null, minute: number | null = null;
  if (!input.timeUnknown) [hour, minute] = input.time.split(':').map(Number);
  const conv = wallTimeToUtc(y, mo, d, hour ?? 12, minute ?? 0, timeZone);
  const warnings = [...conv.warnings];
  if (timeZone === 'Asia/Seoul' && conv.offsetMinutes !== 540) {
    const h = Math.floor(conv.offsetMinutes / 60), m = conv.offsetMinutes % 60;
    warnings.push(`이 날짜의 한국 표준시는 UTC+${h}${m ? ':' + String(m).padStart(2, '0') : ''}로 기록되어 있어(IANA 시간대 데이터 기준) 이를 반영했습니다.`);
  }
  const locationLabel = input.regionId === 'custom'
    ? `직접 입력 (${lat.toFixed(4)}, ${lon.toFixed(4)}, ${timeZone})`
    : `${region?.name ?? ''}${usedRepresentativeCoords ? ` — 대표 좌표(${region?.note})` : ` (${lat.toFixed(4)}, ${lon.toFixed(4)})`}`;
  return { input, year: y, month: mo, day: d, hour, minute, timeZone, lat, lon, locationLabel, usedRepresentativeCoords, utc: conv.utc, utcOffsetMinutes: conv.offsetMinutes, warnings };
}

/** UTC 시각을 특정 오프셋(분)의 벽시계 값으로 */
export function shiftToWall(utc: Date, offsetMinutes: number) {
  const t = new Date(utc.getTime() + offsetMinutes * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds() };
}
