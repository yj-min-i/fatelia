#!/usr/bin/env bash
# FATELIA 한 번에 실행하기 (macOS / Linux)
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 없습니다. https://nodejs.org 에서 LTS(22 이상)를 설치한 뒤 다시 실행하세요."; exit 1
fi
[ -d node_modules ] || npm install
node scripts/setup.mjs
npm run dev
