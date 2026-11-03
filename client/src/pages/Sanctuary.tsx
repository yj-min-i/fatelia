import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHead, Notice } from '../components/Layout';
import { ROOMS, CULTURE_INFO } from '../three/world/rooms';
import { useAuth } from '../lib/auth';
import { ambient } from '../lib/sound';
import { AvatarStudio, useAvatarSetup } from '../components/AvatarStudio';

const CARDS = [
  { id: 'temple', icon: '☸', tradition: '불교', color: '#F3DCA2', acts: ['합장 반배', '좌선', '108 염주', '연등 달기', '소원 적기'] },
  { id: 'church', icon: '✝', tradition: '개신교', color: '#EEB7DA', acts: ['조용히 기도', '감사·소망 카드', '촛불 밝히기', '묵상'] },
  { id: 'cathedral', icon: '✙', tradition: '가톨릭', color: '#8CA8EE', acts: ['무릎 꿇고 기도', '봉헌초', '기도 지향', '성모 공경 전통 알아보기'] },
] as const;

export default function Sanctuary() {
  const { user, portfolio } = useAuth();
  const av = useAvatarSetup();
  const canJoin = av.ready;
  const nav = useNavigate();
  useEffect(() => { ambient.start('temple'); }, []);
  const go = (room: string, solo = false) => goTo(room, solo);
  const goTo = (room: string, solo = false) => nav(`/world/${room}${solo ? '?solo=1' : ''}`);
  return (
    <div className="page">
      <PageHead en="Sanctuary of Hope" title="희망의 안식처" desc="서로 다른 전통을 존중하며 고요히 머무르는 시간. 믿음이 있든 없든 누구나 환영합니다." />
      <div style={{ marginBottom: 24 }}>
        <Notice icon="✧">각 공간의 상징과 활동은 <strong>문화적 체험과 개인 묵상</strong>을 위한 것입니다. 신앙의 공간은 특정 종교단체의 공식 예배·미사·종교의례를 대신하지 않으며, 페이텔리아는 어떤 종교단체·성직자·사찰·교회와도 제휴 관계가 없습니다. 기도와 소원에 초자연적 응답을 약속하지 않습니다.</Notice>
      </div>
      <div className="panel" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.3rem' }}>나의 아바타</h2>
        <AvatarStudio s={av} />
      </div>
      {portfolio && !canJoin && <div style={{ marginBottom: 20 }}><Notice icon="✧">함께 입장하려면 위에서 <strong>닉네임을 정해</strong> 주세요. 혼자 둘러보기는 바로 할 수 있어요.</Notice></div>}
      <div className="grid grid-3">
        {CARDS.map((c) => {
          const r = ROOMS[c.id];
          const info = CULTURE_INFO[c.id];
          return (
            <article key={c.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: '2.4rem', color: c.color, lineHeight: 1 }} aria-hidden="true">{c.icon}</div>
              <span className="portal-en">{r.en} · {c.tradition}</span>
              <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{r.name}</h2>
              <p className="muted" style={{ fontSize: '.92rem' }}>{r.intro}</p>
              <div>{c.acts.map((a) => <span key={a} className="theme-pill" style={{ fontSize: '.8rem' }}>{a}</span>)}</div>
              <details>
                <summary>{info.title}</summary>
                <ul className="read-list">{info.items.map((x, i) => <li key={i} className="muted" style={{ fontSize: '.88rem' }}>{x}</li>)}</ul>
              </details>
              <p className="hint">{r.cultural}</p>
              <span className="spacer" />
              <div className="row">
                <button className="btn primary small" disabled={!canJoin} onClick={() => go(c.id)}>함께 입장</button>
                <button className="btn small" onClick={() => go(c.id, true)}>혼자 둘러보기</button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="panel solid" style={{ marginTop: 24 }}>
        <h3>성모 공경 전통</h3>
        <ul className="read-list muted">{CULTURE_INFO.marian.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        <p className="hint">종교 관련 설명은 일반적으로 알려진 전통을 요약한 것으로, 교단·종단·지역에 따라 다를 수 있습니다. 정확한 내용은 각 공동체의 공식 안내를 확인해 주세요. {!user && <><Link to="/login?next=/sanctuary">로그인</Link>하면 다른 방문자와 함께 머물 수 있어요.</>}</p>
      </div>
    </div>
  );
}
