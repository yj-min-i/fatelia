import { FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BirthInput, KOREA_REGIONS, OVERSEAS_TIMEZONES, validateBirth, normalizeDateText, normalizeTimeText, ValidationErrors } from '@shared/engine/time';
import { useAuth } from '../lib/auth';

/** 숫자만 입력해도 YYYY-MM-DD 로 자동 정리 */
function formatDateTyping(v: string) {
  if (/[^\d-]/.test(v)) return v; // 점·슬래시 등은 제출 시 정규화
  const d = v.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
}
function formatTimeTyping(v: string) {
  if (/[^\d:]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}:${d.slice(2)}`;
}

export interface SaveChoice { device: boolean; account: boolean }

export function BirthForm({ initial, onSubmit, busy }: { initial: BirthInput | null; onSubmit: (b: BirthInput, save: SaveChoice) => void; busy?: boolean }) {
  const { user, portfolio } = useAuth();
  const [date, setDate] = useState(initial?.date ?? '');
  const [time, setTime] = useState(initial?.time ?? '');
  const [timeUnknown, setTimeUnknown] = useState(initial?.timeUnknown ?? false);
  const [regionId, setRegionId] = useState(initial?.regionId ?? '');
  const [lat, setLat] = useState(initial?.lat != null ? String(initial.lat) : '');
  const [lon, setLon] = useState(initial?.lon != null ? String(initial.lon) : '');
  const [timeZone, setTimeZone] = useState(initial?.timeZone ?? 'Asia/Seoul');
  const [ziweiMethod, setZiwei] = useState<BirthInput['ziweiMethod']>(initial?.ziweiMethod ?? 'none');
  const [boundary, setBoundary] = useState<'midnight' | 'zi23'>(initial?.sajuDayBoundary ?? 'midnight');
  const [lmt, setLmt] = useState(initial?.trueSolarTime ?? false);
  const [houses, setHouses] = useState<'placidus' | 'equal' | 'whole'>(initial?.houseSystem ?? 'placidus');
  const [saveDevice, setSaveDevice] = useState(false);
  const [saveAccount, setSaveAccount] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const pickerRef = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const nd = normalizeDateText(date);
    const nt = timeUnknown ? '' : normalizeTimeText(time);
    setDate(nd); setTime(nt);
    const input: BirthInput = {
      date: nd, time: nt, timeUnknown, regionId,
      lat: lat.trim() === '' ? null : Number(lat), lon: lon.trim() === '' ? null : Number(lon),
      timeZone: regionId === 'custom' ? timeZone : 'Asia/Seoul',
      ziweiMethod, sajuDayBoundary: boundary, trueSolarTime: lmt, houseSystem: houses,
    };
    const errs = validateBirth(input);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.focus();
      return;
    }
    onSubmit(input, { device: saveDevice, account: saveAccount && !!user });
  };

  const err = (k: keyof ValidationErrors) => errors[k] && <span className="error-text" role="alert">⚠ {errors[k]}</span>;

  return (
    <form className="panel solid stack" onSubmit={submit} noValidate aria-label="나의 시간 열기 — 출생 정보 입력">
      <div className="row"><h2 style={{ margin: 0 }}>나의 시간 열기</h2><span className="spacer" /><span className="badge">양력 기준</span></div>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="bd">생년월일</label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="bd" className="input" inputMode="numeric" autoComplete="bday" placeholder="예: 1995-03-15 또는 19950315" value={date}
              aria-invalid={!!errors.date} aria-describedby="bd-hint"
              onChange={(e) => setDate(formatDateTyping(e.target.value))} maxLength={12} />
            <button type="button" className="btn small" onClick={() => pickerRef.current?.showPicker?.()} title="달력에서 고르기(선택)" aria-label="달력에서 고르기">📅</button>
            <input ref={pickerRef} type="date" tabIndex={-1} aria-hidden="true" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
              onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
          <span id="bd-hint" className="hint">키보드로 바로 입력하세요. 숫자 8자리만 쳐도 자동으로 정리됩니다. 달력은 보조 수단입니다.</span>
          {err('date')}
        </div>
        <div className="field">
          <label htmlFor="bt">태어난 시간 (24시간)</label>
          <input id="bt" className="input" inputMode="numeric" placeholder="예: 14:30" value={timeUnknown ? '' : time} disabled={timeUnknown}
            aria-invalid={!!errors.time} aria-describedby="bt-hint" onChange={(e) => setTime(formatTimeTyping(e.target.value))} maxLength={5} />
          <label className="check" style={{ marginTop: 4 }}>
            <input type="checkbox" checked={timeUnknown} onChange={(e) => setTimeUnknown(e.target.checked)} />
            <span>태어난 시간 모름</span>
          </label>
          <span id="bt-hint" className="hint">{timeUnknown ? '시간을 임의로 채우지 않습니다. 시주·자미두수 명반·상승궁/하우스는 “계산 불가”로 표시됩니다.' : '출생증명서·기록의 시각을 그대로 입력하세요(서머타임 시기는 자동 반영).'}</span>
          {err('time')}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="rg">출생 지역</label>
          <select id="rg" className="input" value={regionId} onChange={(e) => setRegionId(e.target.value)} aria-invalid={!!errors.region}>
            <option value="">시·도를 선택하세요</option>
            {KOREA_REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            <option value="custom">해외·직접 입력 (위도/경도/시간대)</option>
          </select>
          {err('region')}
          {regionId && regionId !== 'custom' && <span className="hint">위치를 따로 입력하지 않으면 {KOREA_REGIONS.find((r) => r.id === regionId)?.note} 대표 좌표를 사용하며, 결과에 그 사실을 표시합니다.</span>}
        </div>
        <div className="field">
          <span className="label">자미두수·대운 계산 방식</span>
          <div className="radio-group" role="radiogroup" aria-label="자미두수 계산 방식">
            {[['none', '선택하지 않음'], ['male', '남성식 명반'], ['female', '여성식 명반']].map(([v, l]) => (
              <label key={v} className="radio-chip"><input type="radio" name="zw" value={v} checked={ziweiMethod === v} onChange={() => setZiwei(v as any)} /><span>{l}</span></label>
            ))}
          </div>
          <span className="hint">성별 정체성을 묻는 항목이 아닙니다. 자미두수 명반과 사주 대운은 전통적으로 이 구분에 따라 계산 방향이 달라지므로, 원하는 계산 규칙을 고르는 옵션입니다. “선택하지 않음”이면 해당 계산을 생략합니다.</span>
        </div>
      </div>

      <details open={regionId === 'custom' || !!errors.coords}>
        <summary>자세한 위치 (선택)</summary>
        <div className="grid grid-3" style={{ marginTop: 12 }}>
          <div className="field"><label htmlFor="lat">위도</label><input id="lat" className="input" inputMode="decimal" placeholder="예: 37.5665" value={lat} onChange={(e) => setLat(e.target.value)} aria-invalid={!!errors.coords} /></div>
          <div className="field"><label htmlFor="lon">경도</label><input id="lon" className="input" inputMode="decimal" placeholder="예: 126.9780" value={lon} onChange={(e) => setLon(e.target.value)} aria-invalid={!!errors.coords} /></div>
          {regionId === 'custom' && (
            <div className="field"><label htmlFor="tz">시간대</label>
              <select id="tz" className="input" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} aria-invalid={!!errors.timeZone}>
                {OVERSEAS_TIMEZONES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
        </div>
        {err('coords')}{err('timeZone')}
        <p className="hint" style={{ marginTop: 6 }}>주소는 필요하지 않습니다. 지도 앱에서 위치를 길게 눌러 좌표를 확인할 수 있어요. 상승궁·경도 보정에만 쓰입니다.</p>
      </details>

      <details>
        <summary>고급 계산 옵션</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <div className="field">
            <span className="label">23시~24시 출생의 일주</span>
            <div className="radio-group">
              <label className="radio-chip"><input type="radio" name="bd23" checked={boundary === 'midnight'} onChange={() => setBoundary('midnight')} /><span>자정 기준(같은 날)</span></label>
              <label className="radio-chip"><input type="radio" name="bd23" checked={boundary === 'zi23'} onChange={() => setBoundary('zi23')} /><span>23시 기준(다음 날)</span></label>
            </div>
            <span className="hint">학파에 따라 23시 이후 출생의 일주를 다르게 봅니다(야자시/조자시 논쟁). 기본값은 자정 기준입니다.</span>
          </div>
          <div className="field">
            <span className="label">점성술 하우스 체계</span>
            <div className="radio-group">
              {([['placidus', '플라시두스(기본)'], ['equal', '등분 하우스'], ['whole', '홀사인']] as const).map(([v, l]) => (
                <label key={v} className="radio-chip"><input type="radio" name="hs" checked={houses === v} onChange={() => setHouses(v)} /><span>{l}</span></label>
              ))}
            </div>
            <span className="hint">하우스를 나누는 방식은 여러 학파가 있어요. 플라시두스는 이전 버전(v0.5.2)과 같은 방식이며, 위도 66° 이상에서는 등분 하우스로 대체됩니다.</span>
          </div>
          <label className="check"><input type="checkbox" checked={lmt} onChange={(e) => setLmt(e.target.checked)} /><span>경도 보정(지방평균태양시) 적용 — 한국은 표준시 기준 경도(135°)보다 서쪽이라 보통 30분 안팎 이릅니다. 균시차는 반영하지 않습니다.</span></label>
        </div>
      </details>

      <div className="stack" style={{ borderTop: '1px solid rgba(255,255,255,.08)', paddingTop: 16 }}>
        <label className="check"><input type="checkbox" checked={saveDevice} onChange={(e) => setSaveDevice(e.target.checked)} /><span>이 기기에 출생 정보 기억하기 <span className="faint">(공용 기기에서는 선택하지 마세요)</span></span></label>
        {user ? (
          <label className="check"><input type="checkbox" checked={saveAccount} onChange={(e) => setSaveAccount(e.target.checked)} /><span>내 계정에 출생 정보 저장에 동의합니다 <span className="faint">— 다른 기기에서도 불러올 수 있고, 설정에서 언제든 삭제할 수 있습니다.</span></span></label>
        ) : portfolio ? null : <span className="hint">로그인하면 계정에 저장할지 선택할 수 있어요. <Link to="/login">로그인</Link></span>}
        <div className="notice info"><span className="ico">🔒</span><div>차트 계산은 <strong>이 브라우저 안에서</strong> 이루어지며 출생 정보는 서버로 전송되지 않습니다. 계정 저장에 동의한 경우에만 서버에 저장되고, AI 상담에는 생년월일 원문이 아닌 리포트 요약을 사용자가 선택했을 때만 보냅니다.</div></div>
      </div>
      <button className="btn primary" type="submit" disabled={busy} style={{ alignSelf: 'center', minWidth: 220 }}>{busy ? '계산 중…' : '✧ 나의 차트 펼치기'}</button>
    </form>
  );
}
