import { useEffect, useState } from 'react';
import { PageHead, Notice } from '../components/Layout';
import { api } from '../lib/api';

export default function Status() {
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api('/api/status').then(setS).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="page narrow">
      <PageHead en="Service Status" title="서비스 상태" desc="어떤 기능이 실제로 작동하고, 어떤 기능이 추가 설정을 기다리는지 솔직하게 보여드려요." />
      {err && <Notice kind="err" icon="⚠">{err}</Notice>}
      <div className="panel solid">
        <table className="status-table">
          <tbody>
            <tr><td>운명 계산(사주·자미두수·점성술)·리포트·오늘의 별빛</td><td><span className="badge ok">브라우저에서 작동</span></td></tr>
            {s && Object.entries(s.features).map(([k, v]: any) => (
              <tr key={k}><td>{v.label}{v.detail && <div className="hint">{v.detail}</div>}</td><td>{v.ready ? <span className="badge ok">작동</span> : <span className="badge off">설정 필요</span>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
