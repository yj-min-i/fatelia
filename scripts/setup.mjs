// 처음 실행 준비: .env 생성(없을 때만), data 폴더 생성, Node 버전 확인
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`✗ Node.js ${process.versions.node} 감지 — 22.13 이상(권장: 22 LTS 또는 24 LTS)이 필요합니다. https://nodejs.org 에서 설치하세요.`);
  process.exit(1);
}
const env = path.join(root, '.env');
if (!fs.existsSync(env)) {
  fs.copyFileSync(path.join(root, '.env.example'), env);
  console.log('✓ .env 파일을 만들었습니다 (.env.example 복사). AI·결제 키는 이 파일에 입력하세요.');
} else console.log('✓ .env 파일이 이미 있습니다.');
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
console.log('✓ data 폴더 준비 완료 (SQLite DB가 여기에 생성됩니다).');
console.log('\n다음 명령으로 실행하세요:  npm run dev   →  브라우저에서 http://localhost:5173');
