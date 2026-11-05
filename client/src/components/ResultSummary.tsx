// 결과 화면 맨 위 "한눈에 보는 나" 카드.
// 어려운 용어 없이, 세 전통에서 공통으로 보이는 주제를 한 문장으로 먼저 보여 준다.
import type { Chart } from '@shared/engine/report';
import { buildChapter } from '@shared/engine/report';
import { DAY_STEM, ELEMENT_INFO, SIGN_INFO, ZIWEI_STARS, THEME_LENS, THEME_LABEL, THEMES } from '@shared/engine/content';
import type { Theme } from '@shared/engine/content';
import { palaceByName, effectiveMajorStars } from '@shared/engine/ziwei';
import type { ZiweiAvailable } from '@shared/engine/ziwei';

export function ResultSummary({ chart }: { chart: Chart }) {
  const self = buildChapter(chart, 'self');
  const all = self.sections.flatMap((s) => s.themes);
  const count = (t: Theme) => all.filter((x) => x === t).length;
  const common = self.commonThemes[0];
  const main: Theme = common?.theme ?? [...THEMES].sort((a, b) => count(b) - count(a))[0];

  const s = chart.saju;
  const stem = DAY_STEM[s.dayMaster.stem];
  const strong = s.dominantElements[0];
  const sun = chart.astro.planets.find((p) => p.id === 'Sun');

  let soulStar: { name: string; keyword: string } | null = null;
  if (chart.ziwei.available) {
    const z = chart.ziwei as ZiweiAvailable;
    const p = palaceByName(z, '명궁');
    if (p) {
      const st = effectiveMajorStars(z, p).stars.find((x) => ZIWEI_STARS[x.name]);
      if (st) soulStar = { name: st.name, keyword: ZIWEI_STARS[st.name].keyword };
    }
  }

  const items: { label: string; value: string; desc: string }[] = [];
  if (stem) items.push({ label: '나를 닮은 자연', value: stem.image, desc: stem.text });
  if (strong) items.push({ label: '가장 강한 기운', value: `${ELEMENT_INFO[strong].image} · ${ELEMENT_INFO[strong].keyword}`, desc: `타고난 여덟 글자 중 ${s.elementCounts[strong]}자가 이 기운이에요.` });
  if (sun) items.push({ label: '태어난 날의 별자리', value: sun.signName, desc: `${SIGN_INFO[sun.sign].keyword}을(를) 상징해요.` });
  if (soulStar) items.push({ label: '자미두수의 중심 별', value: soulStar.name, desc: `${soulStar.keyword}이에요.` });

  const goChapters = () => document.getElementById('chapters')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <section className="panel solid stack" aria-labelledby="summary-title" style={{ padding: '28px 24px' }}>
      <span className="eyebrow" style={{ fontSize: '.75rem' }}>✦ 한눈에 보는 나</span>
      <h2 id="summary-title" style={{ margin: 0, fontSize: '1.45rem', lineHeight: 1.5 }}>
        {THEME_LENS.self[main]}
      </h2>
      <p className="muted" style={{ margin: 0 }}>
        핵심 키워드는 <strong style={{ color: 'var(--pink-2)' }}>{THEME_LABEL[main]}</strong>이에요.
        {common ? ` ${common.systems.join('·')}에서 공통으로 보이는 모습이에요.` : ''}
      </p>

      <div className="grid grid-2" style={{ marginTop: 6 }}>
        {items.map((it) => (
          <div key={it.label} className="panel" style={{ padding: '14px 16px' }}>
            <div className="hint">{it.label}</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, margin: '2px 0 4px' }}>{it.value}</div>
            <div className="muted" style={{ fontSize: '.9rem' }}>{it.desc}</div>
          </div>
        ))}
      </div>

      {(self.questions[0] || self.actions[0]) && (
        <div className="panel" style={{ padding: '14px 16px' }}>
          {self.questions[0] && <p style={{ margin: 0 }}><span className="hint">스스로에게 물어보기 · </span>{self.questions[0]}</p>}
          {self.actions[0] && <p style={{ margin: '6px 0 0' }}><span className="hint">오늘 해 볼 일 · </span>{self.actions[0]}</p>}
        </div>
      )}

      <div className="row" style={{ gap: 10 }}>
        <button type="button" className="btn primary small" onClick={goChapters}>진로·연애·재물 등 분야별로 보기 ↓</button>
        <span className="hint">전통 상징을 바탕으로 한 해석이에요. 맞지 않는 설명은 가볍게 넘기세요.</span>
      </div>
    </section>
  );
}
