import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHead, Notice } from '../components/Layout';
import { useAuth } from '../lib/auth';
import { ambient } from '../lib/sound';
import { AvatarStudio, useAvatarSetup } from '../components/AvatarStudio';

export default function WorldLobby() {
  const { user, portfolio } = useAuth();
  const nav = useNavigate();
  const av = useAvatarSetup();
  const canJoin = av.ready;
  useEffect(() => { ambient.start('garden'); }, []);
  const go = (room: string, solo = false) => goTo(room, solo);
  const goTo = (room: string, solo = false) => nav(`/world/${room}${solo ? '?solo=1' : ''}`);
  return (
    <div className="page">
      <PageHead en="Wish Garden" title="소원의 정원" desc="나만의 아바타로 입장해 다른 방문자와 함께 머무는 3D 공간이에요. 소원은 기본적으로 비공개이며, 공개를 선택한 것만 공간에 떠올라요." />
      <div className="panel" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.3rem' }}>나의 아바타</h2>
        <AvatarStudio s={av} />
      </div>
      {portfolio && !canJoin && <div style={{ marginBottom: 20 }}><Notice icon="✧">함께 입장하려면 위에서 <strong>닉네임을 정해</strong> 주세요. 혼자 둘러보기는 바로 할 수 있어요.</Notice></div>}
      {!user && !portfolio && (
        <div style={{ marginBottom: 20 }}>
          <Notice kind="warn" icon="✧">다른 이용자와 실시간으로 함께하려면 <Link to="/login?next=/world">로그인</Link>이 필요해요. 로그인하지 않아도 “혼자 둘러보기”로 공간을 탐험할 수 있어요(소원은 이 브라우저에만 비공개로 저장).</Notice>
        </div>
      )}
      <div className="grid grid-2">
        <div className="portal" style={{ minHeight: 0 }}>
          <div className="portal-art"><img src="/art/fatelia-gateway-3.webp" alt="" loading="lazy" /><div className="portal-arch" /></div>
          <div className="portal-body">
            <span className="portal-en">Wish Garden</span>
            <h3>소원의 정원</h3>
            <p>거대한 소원 나무, 꽃잎이 흐르는 연못, 별빛 원. 소원을 걸고, 꽃잎을 띄우고, 고요히 앉아 호흡을 가다듬어요.</p>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" onClick={() => go('garden')} disabled={!canJoin}>함께 입장하기</button>
              <button className="btn" onClick={() => go('garden', true)}>혼자 둘러보기</button>
            </div>
          </div>
        </div>
        <div className="portal" style={{ minHeight: 0 }}>
          <div className="portal-art"><img src="/art/fatelia-gateway-4.webp" alt="" loading="lazy" /><div className="portal-arch" /></div>
          <div className="portal-body">
            <span className="portal-en">Sanctuary of Hope</span>
            <h3>희망의 안식처</h3>
            <p>사찰·교회·성당을 존중하며 체험하는 공간. 종교가 없어도 누구나 조용히 머물 수 있어요.</p>
            <div className="row" style={{ marginTop: 10 }}><Link className="btn" to="/sanctuary">성소 고르기 →</Link></div>
          </div>
        </div>
      </div>
      <div className="panel solid" style={{ marginTop: 24 }}>
        <h3>함께 방문하는 3D 공간 이용 안내</h3>
        <ul className="read-list muted">
          <li>같은 공간에는 방마다 최대 인원이 있으며, 가득 차면 자동으로 다음 방(인스턴스)으로 안내돼요.</li>
          <li>다른 이용자에게는 닉네임·아바타 외형·위치·동작·공개 채팅만 보여요. 아이디는 공개되지 않아요.</li>
          <li>불편한 이용자는 아바타를 눌러 차단·신고할 수 있어요. 채팅은 도배 방지와 개인정보(전화번호·이메일) 차단 규칙이 적용돼요.</li>
          <li>이용자 간 채팅은 AI 상담과 완전히 별개의 기능이에요.</li>
        </ul>
      </div>
    </div>
  );
}
