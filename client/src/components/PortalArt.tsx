// 홈의 네 관문 카드용 오리지널 SVG 아트워크(직접 제작).
const stars = (seed: number, n: number, w = 400, h = 260) => {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, (_, i) => <circle key={i} cx={rnd() * w} cy={rnd() * h * 0.7} r={rnd() * 1.4 + 0.3} fill="#fff" opacity={0.3 + rnd() * 0.7} />);
};

export function ArchiveArt() {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="a-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1a1640" /><stop offset=".6" stopColor="#3b3486" /><stop offset="1" stopColor="#7d8fe0" /></linearGradient>
        <radialGradient id="a-glow" cx=".5" cy=".55" r=".5"><stop offset="0" stopColor="#cfdcff" stopOpacity=".9" /><stop offset="1" stopColor="#8ca8ee" stopOpacity="0" /></radialGradient>
        <linearGradient id="a-stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e6e0ff" /><stop offset="1" stopColor="#8f84cf" /></linearGradient>
        <linearGradient id="a-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4d6" /><stop offset=".5" stopColor="#f3dca2" /><stop offset="1" stopColor="#c7a6ff" /></linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#a-sky)" />
      {stars(7, 60)}
      <path d="M40 120 L80 90 L120 110 L170 70 L215 95" stroke="#cfdcff" strokeOpacity=".5" strokeWidth=".8" fill="none" />
      {[[40, 120], [80, 90], [120, 110], [170, 70], [215, 95]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#fff" />)}
      <ellipse cx="200" cy="170" rx="170" ry="90" fill="url(#a-glow)" />
      {/* 도서관 아치 파사드 */}
      <path d="M110 260 V150 Q110 92 200 82 Q290 92 290 150 V260 Z" fill="url(#a-stone)" opacity=".92" />
      <path d="M130 260 V158 Q130 110 200 102 Q270 110 270 158 V260 Z" fill="#2a2462" />
      {Array.from({ length: 5 }, (_, r) => (
        <g key={r}>
          <rect x="140" y={162 + r * 19} width="120" height="2" fill="#f3dca2" opacity=".6" />
          {Array.from({ length: 14 }, (_, k) => <rect key={k} x={142 + k * 8.4} y={148 + r * 19} width={5 + ((k * 7 + r) % 3)} height={13} rx="1" fill={['#eeb7da', '#8ca8ee', '#9eddd3', '#b9a3ee', '#f3dca2'][(k + r) % 5]} opacity=".85" />)}
        </g>
      ))}
      {/* 천체의 */}
      <g transform="translate(200 128)">
        <circle r="46" fill="none" stroke="url(#a-gold)" strokeWidth="2" />
        <ellipse rx="46" ry="16" fill="none" stroke="url(#a-gold)" strokeWidth="1.4" transform="rotate(-24)" />
        <ellipse rx="16" ry="46" fill="none" stroke="url(#a-gold)" strokeWidth="1.2" transform="rotate(30)" />
        <circle r="9" fill="#fff" />
        <circle r="22" fill="url(#a-glow)" />
        <circle cx="40" cy="-18" r="3.5" fill="#eeb7da" />
      </g>
      {/* 떠다니는 책 */}
      <g opacity=".95">
        <path d="M58 182 l22 -6 l0 16 l-22 6z" fill="#eeb7da" /><path d="M80 176 l22 6 l0 16 l-22 -6z" fill="#f7d3ea" />
        <path d="M312 160 l18 -5 l0 13 l-18 5z" fill="#9eddd3" /><path d="M330 155 l18 5 l0 13 l-18 -5z" fill="#c9f3ea" />
      </g>
    </svg>
  );
}

export function DailyArt() {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="d-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b1d55" /><stop offset=".55" stopColor="#7a5bb8" /><stop offset="1" stopColor="#eeb7da" /></linearGradient>
        <radialGradient id="d-ball" cx=".38" cy=".32" r=".7"><stop offset="0" stopColor="#ffffff" /><stop offset=".3" stopColor="#d9f6f0" /><stop offset=".65" stopColor="#9eddd3" /><stop offset="1" stopColor="#6b58b8" /></radialGradient>
        <radialGradient id="d-halo" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#f7d3ea" stopOpacity=".8" /><stop offset="1" stopColor="#f7d3ea" stopOpacity="0" /></radialGradient>
        <linearGradient id="d-stand" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#c7a6ff" /><stop offset=".5" stopColor="#fff4d6" /><stop offset="1" stopColor="#c7a6ff" /></linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#d-sky)" />
      {stars(21, 55)}
      <circle cx="300" cy="64" r="44" fill="url(#d-halo)" />
      <path d="M300 30 a34 34 0 1 0 22 60 a28 28 0 1 1 -22 -60z" fill="#fff6fb" />
      <circle cx="200" cy="150" r="96" fill="url(#d-halo)" />
      <circle cx="200" cy="142" r="56" fill="url(#d-ball)" />
      <ellipse cx="184" cy="120" rx="18" ry="9" fill="#fff" opacity=".7" transform="rotate(-30 184 120)" />
      <path d="M200 112 l3 10 l10 3 l-10 3 l-3 10 l-3 -10 l-10 -3 l10 -3z" fill="#fff" opacity=".9" />
      <path d="M150 196 Q200 184 250 196 L238 214 Q200 206 162 214 Z" fill="url(#d-stand)" />
      <rect x="168" y="214" width="64" height="10" rx="5" fill="url(#d-stand)" />
      {/* 카드 */}
      <g transform="translate(70 150) rotate(-14)"><rect width="46" height="70" rx="6" fill="#1f1840" stroke="#f3dca2" strokeWidth="1.2" /><path d="M23 18 l4 13 l13 4 l-13 4 l-4 13 l-4 -13 l-13 -4 l13 -4z" fill="#eeb7da" /></g>
      <g transform="translate(300 150) rotate(12)"><rect width="46" height="70" rx="6" fill="#1f1840" stroke="#f3dca2" strokeWidth="1.2" /><circle cx="23" cy="35" r="12" fill="none" stroke="#9eddd3" /><circle cx="23" cy="35" r="4" fill="#9eddd3" /></g>
    </svg>
  );
}

export function GardenArt() {
  const blossoms: [number, number, number][] = [[200, 78, 34], [160, 92, 28], [240, 94, 30], [182, 60, 24], [222, 58, 26], [138, 112, 20], [266, 116, 22], [200, 108, 30], [120, 90, 16], [280, 88, 16]];
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2f7a" /><stop offset=".55" stopColor="#8ca8ee" /><stop offset="1" stopColor="#c9f3ea" /></linearGradient>
        <radialGradient id="g-bl" cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#f7d3ea" /><stop offset="1" stopColor="#d988bb" /></radialGradient>
        <linearGradient id="g-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9eddd3" stopOpacity=".7" /><stop offset="1" stopColor="#6b58b8" stopOpacity=".8" /></linearGradient>
        <radialGradient id="g-lan" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff4d6" /><stop offset=".5" stopColor="#ffd6a5" stopOpacity=".7" /><stop offset="1" stopColor="#ffd6a5" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="400" height="260" fill="url(#g-sky)" />
      {stars(33, 30)}
      <path d="M0 200 Q100 176 200 190 T400 186 V260 H0Z" fill="#7cc7b9" opacity=".7" />
      <ellipse cx="200" cy="222" rx="150" ry="22" fill="url(#g-water)" />
      <path d="M196 214 C192 180 186 150 172 122 M200 214 C204 170 210 140 228 120 M198 190 C190 170 160 150 140 140" stroke="#6b4d6e" strokeWidth="7" strokeLinecap="round" fill="none" />
      {blossoms.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="url(#g-bl)" opacity=".95" />)}
      {[[150, 140], [250, 140], [200, 150], [120, 120], [282, 128]].map(([x, y], i) => (
        <g key={i}><line x1={x} y1={y - 22} x2={x} y2={y - 6} stroke="#fff" strokeOpacity=".5" strokeWidth=".6" /><circle cx={x} cy={y} r="14" fill="url(#g-lan)" /><rect x={x - 3.5} y={y - 6} width="7" height="10" rx="3" fill="#fff4d6" /></g>
      ))}
      {Array.from({ length: 18 }, (_, i) => <ellipse key={i} cx={(i * 53) % 400} cy={40 + ((i * 37) % 180)} rx="3" ry="1.6" fill="#f7d3ea" opacity=".8" transform={`rotate(${i * 30} ${(i * 53) % 400} ${40 + ((i * 37) % 180)})`} />)}
      <ellipse cx="200" cy="226" rx="60" ry="5" fill="#fff" opacity=".25" />
    </svg>
  );
}

export function SanctuaryArt() {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="s-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c1838" /><stop offset=".6" stopColor="#5a4a9a" /><stop offset="1" stopColor="#f3c9b8" /></linearGradient>
        <radialGradient id="s-light" cx=".5" cy=".3" r=".6"><stop offset="0" stopColor="#fff4d6" stopOpacity=".9" /><stop offset="1" stopColor="#fff4d6" stopOpacity="0" /></radialGradient>
        <linearGradient id="s-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#efe7ff" /><stop offset="1" stopColor="#9a8ad6" /></linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#s-sky)" />
      {stars(55, 40)}
      <ellipse cx="200" cy="90" rx="160" ry="110" fill="url(#s-light)" />
      {/* 사찰 지붕 */}
      <g transform="translate(18 120)">
        <path d="M0 40 Q60 18 120 40 L110 34 Q60 8 10 34 Z" fill="#3d356f" />
        <path d="M2 40 Q60 24 118 40" stroke="#f3dca2" strokeWidth="1.2" fill="none" />
        <rect x="22" y="40" width="76" height="52" fill="url(#s-b)" opacity=".85" />
        <rect x="50" y="56" width="20" height="36" fill="#ffd6a5" opacity=".8" />
        {[30, 90].map((x) => <g key={x}><line x1={x} y1="40" x2={x} y2="52" stroke="#fff" strokeOpacity=".6" /><ellipse cx={x} cy="58" rx="6" ry="7.5" fill="#ff9cb4" /></g>)}
      </g>
      {/* 교회 */}
      <g transform="translate(160 60)">
        <path d="M40 0 L52 40 H28 Z" fill="url(#s-b)" />
        <rect x="34" y="-18" width="12" height="2.4" fill="#f3dca2" /><rect x="38.8" y="-26" width="2.4" height="16" fill="#f3dca2" />
        <path d="M10 70 L40 40 L70 70 V150 H10 Z" fill="url(#s-b)" />
        <path d="M30 150 V112 Q40 100 50 112 V150 Z" fill="#ffd6a5" opacity=".85" />
        <path d="M33 82 Q40 72 47 82 V98 H33 Z" fill="#8ca8ee" opacity=".9" />
      </g>
      {/* 성당 장미창 */}
      <g transform="translate(262 72)">
        <path d="M0 140 V60 L20 24 L40 60 L60 0 L80 60 L100 24 L120 60 V140 Z" fill="url(#s-b)" />
        <circle cx="60" cy="82" r="22" fill="#2b2460" />
        {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx="60" cy="68" rx="4" ry="10" fill={['#eeb7da', '#8ca8ee', '#9eddd3', '#f3dca2'][i % 4]} transform={`rotate(${i * 45} 60 82)`} />)}
        <circle cx="60" cy="82" r="4" fill="#fff" />
        <path d="M48 140 V118 Q60 106 72 118 V140 Z" fill="#ffd6a5" opacity=".85" />
      </g>
      {/* 촛불 */}
      {[70, 120, 200, 280, 330].map((x, i) => (
        <g key={i} transform={`translate(${x} 232)`}><rect x="-3" y="0" width="6" height="16" rx="2" fill="#fff4f0" /><ellipse cx="0" cy="-4" rx="3" ry="6" fill="#ffd6a5" /><circle cx="0" cy="-4" r="12" fill="url(#s-light)" /></g>
      ))}
      <rect y="246" width="400" height="14" fill="#2a2462" opacity=".6" />
    </svg>
  );
}
