// AI 연결 점검: .env 설정으로 짧은 질문 하나를 보내 응답이 오는지 확인한다(키는 화면에 출력하지 않음).
// 사용: npm run ai:check
import { config, aiConfigured } from './config';
import { streamCompletion } from './ai';

const a = config.ai;
const masked = a.apiKey ? `${a.apiKey.slice(0, 8)}…(${a.apiKey.length}자)` : '(없음)';
console.log(`공급자: ${a.provider} / 주소: ${a.baseUrl || '(기본값)'} / 모델: ${a.model || '(없음)'} / 키: ${masked}`);
if (!aiConfigured()) {
  console.log('✗ 설정이 비어 있어요. .env의 AI_PROVIDER·AI_BASE_URL·AI_API_KEY·AI_MODEL을 확인하세요.');
  process.exit(1);
}
const ac = new AbortController();
const t = setTimeout(() => ac.abort(), 30000);
try {
  let out = '';
  for await (const chunk of streamCompletion('한 문장으로 짧게 답하세요.', [{ role: 'user', content: '연결 확인입니다. "연결 성공"이라고만 답해 주세요.' }], ac.signal, 600)) out += chunk;
  console.log(`✓ 응답 받음: ${out.trim().slice(0, 120)}`);
  process.exit(0);
} catch (e: any) {
  console.log(`✗ 실패: ${e?.userMessage || e?.message || e}`);
  if (e?.message) console.log(`  자세히: ${String(e.message).slice(0, 300)}`);
  process.exit(1);
} finally { clearTimeout(t); }
