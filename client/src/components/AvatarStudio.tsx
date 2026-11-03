// 아바타 만들기 — 3D 미리보기 + 체형·피부색·헤어·머리색·옷·신발 + 닉네임(중복 확인)
import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { HumanAvatar, AvatarLook, DEFAULT_LOOK, SKIN_TONES, HAIR_COLORS, CLOTH_COLORS, ROBE_COLORS, ACCENT_COLORS, encodeLook, decodeLook, type HumanState } from '../three/world/HumanAvatar';
import { webglAvailable } from '../lib/motion';
import { useAuth } from '../lib/auth';
import { api, ApiError } from '../lib/api';
import { loadGuestNick, saveGuestNick, loadLookString, saveLookString, guestToken } from '../lib/store';

export function loadLook(): AvatarLook { return decodeLook(loadLookString()) || DEFAULT_LOOK; }

function Turntable({ look, pose }: { look: AvatarLook; pose: HumanState['anim'] }) {
  const st = useRef<HumanState>({ x: 0, z: 0, ry: 0.35, anim: pose });
  st.current.anim = pose;
  const drag = useRef<{ x: number; ry: number } | null>(null);
  useFrame((_, dt) => { if (!drag.current) st.current.ry += dt * 0.25; });
  return (
    <group onPointerDown={(e) => { drag.current = { x: e.clientX, ry: st.current.ry }; (e.target as any).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current) st.current.ry = drag.current.ry + (e.clientX - drag.current.x) * 0.01; }}
      onPointerUp={() => { drag.current = null; }}>
      <HumanAvatar look={look} state={st} />
      <mesh position={[0, 0.9, 0]} visible={false}><boxGeometry args={[0.8, 1.9, 0.8]} /></mesh>
    </group>
  );
}

function Swatches({ label, value, options, onChange, id }: { label: string; value: string; options: string[]; onChange: (c: string) => void; id: string }) {
  return (
    <div className="field">
      <span className="label" id={id}>{label}</span>
      <div className="row" role="radiogroup" aria-labelledby={id} style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {options.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} aria-label={c} onClick={() => onChange(c)}
            style={{ width: 28, height: 28, borderRadius: 14, background: c, border: value.toLowerCase() === c.toLowerCase() ? '3px solid #fff' : '1px solid rgba(255,255,255,.35)', boxShadow: value.toLowerCase() === c.toLowerCase() ? '0 0 0 2px #b9a3ee' : 'none', cursor: 'pointer' }} />
        ))}
        <label className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>
          직접 <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} 직접 고르기`} style={{ width: 32, height: 28, border: 0, background: 'none', padding: 0 }} />
        </label>
      </div>
    </div>
  );
}
function Chips<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {options.map((o) => <button key={o.id} type="button" className={`btn small ${value === o.id ? 'primary' : ''}`} aria-pressed={value === o.id} disabled={disabled} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export type NickState = { value: string; status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'saved'; message: string };

/** 아바타 외형 + (포트폴리오 모드) 닉네임 */
export function useAvatarSetup() {
  const { user, portfolio } = useAuth();
  const [look, setLookState] = useState<AvatarLook>(() => loadLook());
  const saved = loadGuestNick();
  const [nick, setNick] = useState<NickState>({ value: saved, status: saved ? 'saved' : 'idle', message: '' });
  const setLook = (l: AvatarLook) => { setLookState(l); saveLookString(encodeLook(l)); };
  // 저장된 닉네임이 아직 내 것인지 확인(90일 지나 풀렸을 수도 있음)
  useEffect(() => {
    if (!portfolio || !saved) return;
    api(`/api/guest/nickname/check?name=${encodeURIComponent(saved)}`, { headers: { 'x-guest-token': guestToken() } })
      .then((r) => { if (!r.available) setNick({ value: saved, status: 'taken', message: r.message }); })
      .catch(() => {});
  }, [portfolio]); // eslint-disable-line
  const ready = !!user || (portfolio && nick.status === 'saved');
  return { user, portfolio, look, setLook, nick, setNick, ready };
}

export function AvatarStudio({ s }: { s: ReturnType<typeof useAvatarSetup> }) {
  const { look, setLook, nick, setNick, portfolio, user } = s;
  const [gl] = useState(() => webglAvailable());
  const [pose, setPose] = useState<HumanState['anim']>('idle');
  const timer = useRef<number>(0);
  const up = (p: Partial<AvatarLook>) => setLook({ ...look, ...p });

  const onNick = (v: string) => {
    setNick({ value: v, status: 'checking', message: '' });
    clearTimeout(timer.current);
    const t = v.trim();
    if (t.length < 2) { setNick({ value: v, status: 'invalid', message: '닉네임은 2~12자로 정해 주세요.' }); return; }
    timer.current = window.setTimeout(async () => {
      try {
        const r = await api(`/api/guest/nickname/check?name=${encodeURIComponent(t)}`, { headers: { 'x-guest-token': guestToken() } });
        setNick({ value: v, status: r.available ? (t === loadGuestNick() ? 'saved' : 'available') : r.reason === 'taken' ? 'taken' : 'invalid', message: r.available ? (t === loadGuestNick() ? '지금 쓰고 있는 내 닉네임이에요.' : '사용할 수 있는 닉네임이에요.') : r.message });
      } catch (e: any) { setNick({ value: v, status: 'invalid', message: e.message }); }
    }, 350);
  };
  const claim = async () => {
    const t = nick.value.trim();
    try {
      await api('/api/guest/nickname', { method: 'POST', body: { nickname: t }, headers: { 'x-guest-token': guestToken() } });
      saveGuestNick(t);
      setNick({ value: t, status: 'saved', message: `“${t}” 닉네임을 정했어요. 이 브라우저에서 계속 쓸 수 있어요.` });
    } catch (e: any) {
      setNick({ value: nick.value, status: e instanceof ApiError && e.status === 409 ? 'taken' : 'invalid', message: e.message });
    }
  };
  const nickColor = nick.status === 'available' || nick.status === 'saved' ? 'var(--mint, #9edcd3)' : nick.status === 'taken' || nick.status === 'invalid' ? '#ff9cb4' : undefined;

  return (
    <div className="avatar-studio">
      <div className="avatar-stage" aria-label="아바타 미리보기 — 끌어서 돌려 볼 수 있어요">
        {gl ? (
          <Canvas dpr={[1, 1.75]} camera={{ position: [0, 1.25, 3.1], fov: 34 }} gl={{ antialias: true }} onCreated={({ gl: r, camera }) => { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; camera.lookAt(0, 0.95, 0); }}>
            <Suspense fallback={null}>
              <Environment files="/hdri/lobby.exr" />
              <directionalLight position={[2, 4, 3]} intensity={1.2} />
              <Turntable look={look} pose={pose} />
              <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={3} blur={2.4} far={2} />
            </Suspense>
          </Canvas>
        ) : <p className="muted" style={{ padding: 20 }}>이 브라우저에서는 3D 미리보기를 표시할 수 없어요.</p>}
        <div className="row avatar-poses" style={{ gap: 6 }}>
          {([['idle', '서 있기'], ['walk', '걷기'], ['gassho', '합장'], ['beads', '염주'], ['candle', '촛불']] as const).map(([p, l]) => <button key={p} type="button" className={`btn small ${pose === p ? 'primary' : 'ghost'}`} onClick={() => setPose(p)}>{l}</button>)}
        </div>
      </div>
      <div className="avatar-controls">
        {portfolio && (
          <div className="field">
            <label htmlFor="nick">닉네임 <span className="faint">(2~12자, 다른 여행자와 겹칠 수 없어요)</span></label>
            <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
              <input id="nick" className="input" value={nick.value} maxLength={12} placeholder="예: 별빛여행자" onChange={(e) => onNick(e.target.value)} aria-describedby="nick-msg" aria-invalid={nick.status === 'taken' || nick.status === 'invalid'} />
              <button type="button" className="btn primary small" disabled={nick.status !== 'available'} onClick={claim}>이 이름으로 정하기</button>
            </div>
            <span id="nick-msg" className="hint" role="status" aria-live="polite" style={{ color: nickColor }}>
              {nick.status === 'checking' ? '확인하는 중…' : nick.message || (nick.status === 'saved' ? '지금 쓰고 있는 내 닉네임이에요.' : '정한 닉네임은 이 브라우저에 묶여 보관돼요(90일 동안 쓰지 않으면 다른 사람이 쓸 수 있게 풀려요). 실명·연락처는 쓰지 마세요.')}
            </span>
          </div>
        )}
        {!portfolio && user && <p className="hint">공간에서는 계정 닉네임 “{user.nickname}”으로 표시돼요. 닉네임은 설정에서 바꿀 수 있어요(다른 사람과 겹칠 수 없어요).</p>}
        <Chips label="캐릭터" value={look.body} options={[{ id: 'f', label: '여자' }, { id: 'm', label: '남자' }]} onChange={(b) => up({ body: b, hair: 'long', beard: false })} />
        <Swatches id="sw-skin" label="피부색" value={look.skin} options={SKIN_TONES} onChange={(c) => up({ skin: c })} />
        <Swatches id="sw-hair" label="머리색" value={look.hairColor} options={HAIR_COLORS} onChange={(c) => up({ hairColor: c })} />
        <Swatches id="sw-top" label="상의 색" value={look.topColor} options={ROBE_COLORS} onChange={(c) => up({ topColor: c })} />
        <Swatches id="sw-bottom" label="망토 색(치마·바지도 같은 계열)" value={look.bottomColor} options={ACCENT_COLORS} onChange={(c) => up({ bottomColor: c })} />
        <Swatches id="sw-shoes" label="신발 색" value={look.shoes} options={['#6b5a8a', '#3a4a6a', '#7a5238', '#2b2a33', '#e8e2d4', '#9a86d6']} onChange={(c) => up({ shoes: c })} />
        <p className="hint">차림은 ‘별빛 여행자’ 옷이에요. 니트 상의 위에 어깨 망토(뒤에 접힌 후드)를 걸치고 작은 별 여밈을 달았어요. 여자는 무릎 위 치마와 타이츠, 남자는 바지예요. 희망의 안식처에서도 튀지 않게 단정한 형태로 만들었어요.</p>
        <p className="hint">뼈대·동작: Quaternius “Universal Base Characters”, “Universal Animation Library”(CC0) — 둥근 몸과 옷은 페이텔리아가 직접 만든 도형이에요. 외형은 이 브라우저에 저장되고, 함께 있는 사람에게는 외형·닉네임만 보여요.</p>
      </div>
    </div>
  );
}
