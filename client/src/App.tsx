import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation, Link, Navigate } from 'react-router-dom';
import { Header, Footer, BottomNav, SkyBackground } from './components/Layout';
import { FeedbackButton } from './components/FeedbackButton';
import { useAuth } from './lib/auth';
import Home from './pages/Home';

const Archive = lazy(() => import('./pages/Archive'));
const Report = lazy(() => import('./pages/Report'));
const Daily = lazy(() => import('./pages/Daily'));
const WorldLobby = lazy(() => import('./pages/WorldLobby'));
const Sanctuary = lazy(() => import('./pages/Sanctuary'));
const Room = lazy(() => import('./pages/Room'));
// 개발 서버 전용: 관문 카드 그림 렌더링용(배포 빌드에서는 이 분기가 통째로 제거됨)
const ArtStudio = import.meta.env.DEV ? lazy(() => import('./pages/ArtStudio')) : null;
const Library = lazy(() => import('./pages/Library'));
const Consultation = lazy(() => import('./pages/Consultation'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Billing = lazy(() => import('./pages/Billing'));
const BillingResult = lazy(() => import('./pages/BillingResult'));
const Settings = lazy(() => import('./pages/Settings'));
const Admin = lazy(() => import('./pages/Admin'));
const About = lazy(() => import('./pages/About'));
const Legal = lazy(() => import('./pages/Legal'));
const Status = lazy(() => import('./pages/Status'));
const AccountFlows = lazy(() => import('./pages/AccountFlows'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Loading() {
  return <div className="page" style={{ textAlign: 'center' }}><span className="spin" /> <span className="muted">별빛을 모으는 중…</span></div>;
}

function NotFound() {
  return <div className="page narrow" style={{ textAlign: 'center' }}><h1>길을 잃은 별</h1><p className="muted">찾으시는 페이지가 없어요.</p><Link className="btn primary" to="/">홈으로</Link></div>;
}

export default function App() {
  const loc = useLocation();
  const { serverDown, portfolio } = useAuth();
  const immersive = /^\/world\/[^/]+/.test(loc.pathname);
  return (
    <>
      {!immersive && <SkyBackground />}
      {!immersive && <Header />}
      {serverDown && !immersive && (
        <div className="notice err" role="alert" style={{ position: 'fixed', zIndex: 60, top: 76, left: '50%', transform: 'translateX(-50%)', width: 'min(640px, 92%)' }}>
          <span className="ico">⚠</span><div>백엔드 서버에 연결할 수 없습니다. 계산·오늘의 운세 등 브라우저 기능은 동작하지만, 로그인·서재 동기화·월드·AI·결제는 서버가 필요합니다. 터미널에서 <code>npm run dev</code>를 실행했는지 확인해 주세요.</div>
        </div>
      )}
      <ScrollTop />
      <main id="main">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/archive" element={<Archive />} />
            <Route path="/archive/report/:topic" element={<Report />} />
            <Route path="/daily" element={<Daily />} />
            <Route path="/world" element={<WorldLobby />} />
            <Route path="/sanctuary" element={<Sanctuary />} />
            <Route path="/world/:room" element={<Room />} />
            {ArtStudio && <Route path="/__art/:id" element={<ArtStudio />} />}
            <Route path="/library" element={<Library />} />
            <Route path="/consultation" element={<Consultation />} />
            {/* 포트폴리오 데모에서는 계정·결제·관리 화면을 열지 않고 홈으로 */}
            <Route path="/login" element={portfolio ? <Navigate to="/" replace /> : <AuthPage mode="login" />} />
            <Route path="/signup" element={portfolio ? <Navigate to="/" replace /> : <AuthPage mode="signup" />} />
            <Route path="/billing" element={portfolio ? <Navigate to="/" replace /> : <Billing />} />
            <Route path="/billing/success" element={portfolio ? <Navigate to="/" replace /> : <BillingResult kind="success" />} />
            <Route path="/billing/fail" element={portfolio ? <Navigate to="/" replace /> : <BillingResult kind="fail" />} />
            <Route path="/settings" element={portfolio ? <Navigate to="/" replace /> : <Settings />} />
            <Route path="/admin" element={portfolio ? <Navigate to="/" replace /> : <Admin />} />
            <Route path="/about" element={<About />} />
            <Route path="/guide" element={<About />} />
            <Route path="/privacy" element={<Legal kind="privacy" />} />
            <Route path="/terms" element={<Legal kind="terms" />} />
            <Route path="/status" element={<Status />} />
            <Route path="/welcome" element={portfolio ? <Navigate to="/" replace /> : <AccountFlows kind="welcome" />} />
            <Route path="/forgot-password" element={portfolio ? <Navigate to="/" replace /> : <AccountFlows kind="forgot" />} />
            <Route path="/reset-password" element={portfolio ? <Navigate to="/" replace /> : <AccountFlows kind="reset" />} />
            <Route path="/verify-email" element={portfolio ? <Navigate to="/" replace /> : <AccountFlows kind="verify" />} />
            <Route path="/dev/mailbox" element={portfolio ? <Navigate to="/" replace /> : <AccountFlows kind="mailbox" />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!immersive && loc.pathname !== '/consultation' && <Footer />}
      {!immersive && <BottomNav />}
      <FeedbackButton immersive={immersive} />
    </>
  );
}
