// AI가 생성한 마크다운을 안전하게(HTML 삽입 없이) 렌더링하는 간단한 변환기
import { ReactNode } from 'react';

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<strong key={`${key}-b${i++}`}>{m[1]}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = () => { if (para.length) { blocks.push(<p key={`p${blocks.length}`}>{inline(para.join(' '), `p${blocks.length}`)}</p>); para = []; } };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it, `l${blocks.length}-${i}`)}</li>);
    blocks.push(list.ordered ? <ol key={`o${blocks.length}`}>{items}</ol> : <ul key={`u${blocks.length}`} className="read-list">{items}</ul>);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    const ul = /^\s*[-*]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (h) { flushPara(); flushList(); const lvl = Math.min(4, h[1].length + 1); const T = (`h${lvl}`) as 'h2'; blocks.push(<T key={`h${blocks.length}`}>{inline(h[2], `h${blocks.length}`)}</T>); continue; }
    if (ul || ol) { flushPara(); const ordered = !!ol; if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] }; } list.items.push((ul || ol)![1]); continue; }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    flushList(); para.push(line.trim());
  }
  flushPara(); flushList();
  return <div className="md">{blocks}</div>;
}

export function reportToMarkdown(rep: any) {
  const L: string[] = [`# ${rep.title} 리포트 — FATELIA`, '', rep.intro, ''];
  for (const s of rep.sections) {
    L.push(`## ${({ saju: '사주명리', ziwei: '자미두수', astro: '서양 점성술' } as any)[s.system]}`);
    if (!s.available) { L.push(`계산하지 않음: ${s.unavailableReason}`, ''); continue; }
    L.push('**계산된 사실**', ...s.facts.map((f: string) => `- ${f}`), '', '**전통적 상징 해석**', ...s.readings.map((f: string) => `- ${f}`), '');
  }
  L.push('## 세 전통이 겹치는 주제', ...(rep.commonThemes.length ? rep.commonThemes.map((c: any) => `- **${c.label}** (${c.systems.join('·')}) — ${c.lens}`) : ['- 공통으로 두드러지는 주제 없음']), '');
  if (rep.differences.length) L.push('## 서로 다른 관점', ...rep.differences.map((d: string) => `- ${d}`), '');
  L.push('## 생각해 볼 질문', ...rep.questions.map((q: string, i: number) => `${i + 1}. ${q}`), '', '## 작은 실천 아이디어', ...rep.actions.map((a: string) => `- ${a}`), '', '## 해석의 조건과 한계', ...rep.limits.map((l: string) => `- ${l}`), '', '_규칙 기반 해석 문장으로 구성된 리포트이며 AI가 작성한 글이 아닙니다. 전통적·상징적 해석이며 미래를 예측하지 않습니다._');
  return L.join('\n');
}
