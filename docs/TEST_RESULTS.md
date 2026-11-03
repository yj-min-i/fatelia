# 테스트 실행 기록

- 실행일: 2026-11-02 첫 실행, 2026-11-03 여러 차례 재실행(마지막: 메뉴 이름 통일·사주별 오늘의 별빛·마른 체형/얼굴 3종·두 시점·할 수 있는 일 목록·자리 직접 앉기·불상·스님/찬양팀/목사님/신부님 NPC·나무 염주 반영 후) (Asia/Seoul)
- 환경: Linux 클라우드 작업 환경(CPU 2코어, GPU 없음), Node.js 22.23.4, Chromium 153(Playwright, 소프트웨어 WebGL swiftshader)
- **macOS 실제 기기·실제 GPU에서는 실행해 보지 못했습니다.** 처음 실행 시 아래 명령으로 직접 확인해 주세요.

| 단계 | 명령 | 결과 |
|---|---|---|
| 타입 검사 | `npm run typecheck` | 통과 (오류 0) |
| 단위·통합·회귀 | `npm test` | **108 / 108 통과** (8개 파일, 사주별 오늘의 별빛 개인화·포트폴리오 모드 11개·닉네임 중복 금지 포함) |
| 빌드 | `npm run build` | 성공 |
| 브라우저 E2E — 포트폴리오 모드 | `npm run test:e2e:portfolio` | **26 / 26 통과** (2026-11-03 최종. 얼굴 선택, 첫 입장 시 ‘할 수 있는 일’ 목록, 활동 표지 확인 3개 추가) |
| 브라우저 E2E — 정식 모드 (SQLite) | `npm run test:e2e` | **34 / 34 통과** (2026-11-03, 이번 변경 반영 후 재실행) |
| 브라우저 E2E (PostgreSQL 엔진) | `E2E_DB=pglite npm run test:e2e` | **34 / 34 통과** (이전 단계 기록 — 이번 변경 후에는 다시 실행하지 않음) |

## 무엇을 실제로, 무엇을 “테스트 더블”로 검증했는가

| 대상 | 검증 방식 | 실제 서비스로 검증? |
|---|---|---|
| 로그인(아이디)·세션·서재·실시간 공간·계산 엔진·화면 | 실제 코드 경로 | 해당 없음(자체 기능) |
| PostgreSQL | **PGlite** — WASM으로 빌드한 실제 PostgreSQL 엔진에서 서버·기능 테스트 전체 + E2E 34개 | 별도 PostgreSQL 서버 + `pg` 드라이버 경로는 **미검증** |
| 다중 서버(Redis) | 서버 2대를 한 프로세스에 띄우고 **ioredis-mock**(메모리 모의 Redis) 공유 → 서로 다른 서버의 사용자끼리 입장·이동·채팅·퇴장·관리자 퇴장 조치 확인 | 실제 Redis 서버는 **미검증** |
| 카카오·구글·애플 로그인 | 로컬 가짜 OAuth 서버(토큰·사용자 정보, 구글 id_token nonce, 애플 ES256 서명 검증). E2E는 브라우저 리디렉션까지 전체 흐름 | 실제 공급자 키로는 **미검증** |
| 이메일 인증·비밀번호 찾기 | 개발용 메일함(DB 보관)으로 링크 클릭까지 | 실제 SMTP 발송은 **미검증** |
| AI 상담·AI 서술형 리포트 | OpenAI 호환·OpenAI Responses·Anthropic 형식을 흉내 내는 로컬 스트리밍 서버 | 실제 모델 API 키로는 **미검증** |
| 토스페이먼츠 | 승인·조회·취소를 흉내 내는 로컬 서버(통합 테스트), E2E는 `PAYMENT_MODE=mock` | 실제 토스 키/실결제는 **미검증** |
| v0.5.2 회귀 | v0.5.2 원본 코드(pyswisseph 등)로 306사례를 계산해 저장한 값과 비교 | v0.5.2 자체를 실행해 만든 기준값 |

## 포트폴리오 모드에서 확인한 것
- 서버: 계정·결제·서재·관리자 API가 404, `/me`는 포트폴리오 표시만, 회원 쿠키 미발급, 모의 결제 설정 무시
- 게스트 실시간 공간: 닉네임만으로 두 방문자가 입장·채팅·공개 소원(DB 저장 없음), 잘못된 닉네임은 임시 이름, 개인정보가 담긴 공개 소원 거부, 차단은 메모리만, 신고는 안내만, 같은 IP 동시 접속 4개 제한
- 게스트 AI: 대화를 서버에 저장하지 않음, 방문자 하루 한도, **서비스 전체 하루 상한**, 공급자 오류 시 사용량 환원
- 브라우저: 로그인·이용권 메뉴 없음, 계정 주소는 홈으로, 쿠키 0개, AI 리포트·상담이 브라우저 서재에 저장, 새로고침 후 상담 다시 보기, 서버 DB의 회원·서재·상담·주문 행 0건
- 실제 AI 키·실제 배포 환경(리버스 프록시 뒤의 IP 판별)으로는 검증하지 않았습니다.

## E2E 환경 조건 (중요)
이 검증 환경은 GPU가 없어 소프트웨어 렌더러를 씁니다. 상시 애니메이션(별 캔버스·오로라·3D)이 렌더러를 붙잡으면 Playwright 대기가 수십 초씩 밀려 무작위로 실패했기 때문에, E2E는 **`prefers-reduced-motion: reduce` + 가벼운(저화질) 모드**로 실행합니다. 즉 E2E는 기능 흐름을 검증하며, 고품질 3D 연출의 성능은 실제 GPU 기기에서 따로 확인해야 합니다.
이 조사 과정에서 실제 사용자에게도 도움이 되는 최적화를 넣었습니다: 첨탑 창문 수백 개를 인스턴싱으로 한 번에 그리기, 지붕 재질 공유, 가벼운 모드 30fps 제한, 배경 별 캔버스 ~24fps 제한·숨은 탭에서 정지, 배경 오로라의 전체 화면 `blur` 필터 제거.

## 단위·통합·회귀 테스트 목록 (Vitest, 실제 출력)
```
✓ tests/server-postgres.test.ts > 인증·세션 > 닉네임 중복 금지: 가입·변경 모두 409와 안내 문구 139ms
✓ tests/server-postgres.test.ts > 인증·세션 > 회원가입 → 내 정보 → 로그아웃 → 로그인 128ms
✓ tests/server-postgres.test.ts > 인증·세션 > 비밀번호 원문을 저장하지 않음(scrypt 해시) 1ms
✓ tests/server-postgres.test.ts > 인증·세션 > 중복 아이디·약한 비밀번호·약관 미동의 거부 6ms
✓ tests/server-postgres.test.ts > 인증·세션 > CSRF 헤더 없는 상태 변경 요청 거부 2ms
✓ tests/server-postgres.test.ts > 나의 서재 — 소유권·공개 범위 > 다른 사용자의 기록을 조회·삭제할 수 없고, 비공개 소원은 공개 목록에 없음 92ms
✓ tests/server-postgres.test.ts > 나의 서재 — 소유권·공개 범위 > 일기는 공개할 수 없음 / 가져오기는 동의 + 중복 방지 50ms
✓ tests/server-postgres.test.ts > 나의 서재 — 소유권·공개 범위 > 출생 정보는 동의해야 저장, 내보내기·삭제 53ms
✓ tests/server-postgres.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 스트리밍 응답을 받아 저장하고, 공유한 리포트 요약만 컨텍스트로 전달 79ms
✓ tests/server-postgres.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 공급자 인증 실패를 명확한 오류로 전달하고 사용량을 되돌림 77ms
✓ tests/server-postgres.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 일일 무료 한도, 다른 사용자 대화 접근 차단, 미설정 시 503 152ms
✓ tests/server-postgres.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > Anthropic 형식 어댑터도 스트리밍을 처리 55ms
✓ tests/server-postgres.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 중지(연결 끊기) 시 부분 응답을 stopped로 저장 963ms
✓ tests/server-postgres.test.ts > 결제 — 서버 검증과 멱등성 > 모의 결제: 금액은 서버가 확정, 승인 반복해도 이용권 1회만 부여 119ms
✓ tests/server-postgres.test.ts > 결제 — 서버 검증과 멱등성 > 토스(테스트 더블): 승인 검증·금액 불일치 거부·중복 승인·거절·웹훅 환불 107ms
✓ tests/server-postgres.test.ts > 결제 — 서버 검증과 멱등성 > 관리자 환불은 관리자만, 이용권 모드에서 AI 상담 시 1회 차감 145ms
✓ tests/server-postgres.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 로그인 없이 접속 불가 4ms
✓ tests/server-postgres.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 두 사용자가 같은 공간에서 서로의 입장·이동·채팅·퇴장을 실시간 확인 3643ms
✓ tests/server-postgres.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 재접속(새로고침) 시 이전 연결을 대체 58ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > 최초 로그인 시 계정 생성, 재로그인 시 같은 계정 68ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > nonce가 다르면 거부 9ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > 사용자가 취소하면 안내와 함께 로그인 화면으로 4ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 카카오·애플 > 카카오: 회원번호로 계정 생성, 닉네임 사용 11ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 카카오·애플 > 애플: ES256 client_secret 서명·form_post 콜백·최초 이름 전달 18ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 카카오·애플 > 기존 계정에 소셜 연결 → 해제, 마지막 로그인 수단은 해제 불가 219ms
✓ tests/features-postgres.test.ts > 소셜 로그인 — 카카오·애플 > 설정되지 않은 공급자는 안내와 함께 로그인 화면으로 2ms
✓ tests/features-postgres.test.ts > 이메일 인증·비밀번호 찾기(개발용 메일함) > 이메일 등록 → 인증 링크 → 인증 완료 90ms
✓ tests/features-postgres.test.ts > 이메일 인증·비밀번호 찾기(개발용 메일함) > 비밀번호 재설정: 링크 1회용·30분, 다른 기기 세션 종료, 계정 존재 여부 비노출 136ms
✓ tests/features-postgres.test.ts > 신고 처리·이용 제한 > 신고 → 관리자 확인 → 정지(즉시 퇴장·재접속·공개 소원 차단) → 해제 321ms
✓ tests/features-postgres.test.ts > 계정 삭제 — 결제 기록 익명 보존 > 탈퇴해도 주문은 개인 연결 없이 남고 관리자 화면에 “탈퇴 회원”으로 표시 196ms
✓ tests/features-postgres.test.ts > AI — OpenAI Responses API 어댑터와 서술형 리포트 > 상담 메시지가 Responses API 형식으로 스트리밍 62ms
✓ tests/features-postgres.test.ts > AI — OpenAI Responses API 어댑터와 서술형 리포트 > 서술형 리포트: 동의 필요, 생성 후 서재 저장, 사용량 3회 차감 51ms
✓ tests/server-sqlite.test.ts > 인증·세션 > 닉네임 중복 금지: 가입·변경 모두 409와 안내 문구 133ms
✓ tests/server-sqlite.test.ts > 인증·세션 > 회원가입 → 내 정보 → 로그아웃 → 로그인 137ms
✓ tests/server-sqlite.test.ts > 인증·세션 > 비밀번호 원문을 저장하지 않음(scrypt 해시) 1ms
✓ tests/server-sqlite.test.ts > 인증·세션 > 중복 아이디·약한 비밀번호·약관 미동의 거부 10ms
✓ tests/server-sqlite.test.ts > 인증·세션 > CSRF 헤더 없는 상태 변경 요청 거부 5ms
✓ tests/server-sqlite.test.ts > 나의 서재 — 소유권·공개 범위 > 다른 사용자의 기록을 조회·삭제할 수 없고, 비공개 소원은 공개 목록에 없음 84ms
✓ tests/server-sqlite.test.ts > 나의 서재 — 소유권·공개 범위 > 일기는 공개할 수 없음 / 가져오기는 동의 + 중복 방지 43ms
✓ tests/server-sqlite.test.ts > 나의 서재 — 소유권·공개 범위 > 출생 정보는 동의해야 저장, 내보내기·삭제 43ms
✓ tests/server-sqlite.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 스트리밍 응답을 받아 저장하고, 공유한 리포트 요약만 컨텍스트로 전달 87ms
✓ tests/server-sqlite.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 공급자 인증 실패를 명확한 오류로 전달하고 사용량을 되돌림 68ms
✓ tests/server-sqlite.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 일일 무료 한도, 다른 사용자 대화 접근 차단, 미설정 시 503 133ms
✓ tests/server-sqlite.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > Anthropic 형식 어댑터도 스트리밍을 처리 60ms
✓ tests/server-sqlite.test.ts > AI 상담 — 서버 어댑터(테스트 더블 공급자) > 중지(연결 끊기) 시 부분 응답을 stopped로 저장 966ms
✓ tests/server-sqlite.test.ts > 결제 — 서버 검증과 멱등성 > 모의 결제: 금액은 서버가 확정, 승인 반복해도 이용권 1회만 부여 80ms
✓ tests/server-sqlite.test.ts > 결제 — 서버 검증과 멱등성 > 토스(테스트 더블): 승인 검증·금액 불일치 거부·중복 승인·거절·웹훅 환불 58ms
✓ tests/server-sqlite.test.ts > 결제 — 서버 검증과 멱등성 > 관리자 환불은 관리자만, 이용권 모드에서 AI 상담 시 1회 차감 116ms
✓ tests/server-sqlite.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 로그인 없이 접속 불가 6ms
✓ tests/server-sqlite.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 두 사용자가 같은 공간에서 서로의 입장·이동·채팅·퇴장을 실시간 확인 3682ms
✓ tests/server-sqlite.test.ts > 실시간 아바타 공간 — 서로 다른 두 세션 > 재접속(새로고침) 시 이전 연결을 대체 45ms
✓ tests/world-multinode.test.ts > 두 서버 노드 간 실시간 공존 (공유 메모리 브로커) > 노드1의 A와 노드2의 B가 서로의 입장·이동·채팅·공개 소원·퇴장을 확인 651ms
✓ tests/world-multinode.test.ts > 두 서버 노드 간 실시간 공존 (Redis 브로커 + ioredis-mock) > 노드1의 A와 노드2의 B가 서로의 입장·이동·채팅·공개 소원·퇴장을 확인 704ms
✓ tests/world-multinode.test.ts > 정원 인원 초과 시 다음 방(인스턴스)으로 — 노드를 넘어 집계 > 정원 1명일 때 두 번째 사용자는 다른 노드에서도 2번 방 160ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > 최초 로그인 시 계정 생성, 재로그인 시 같은 계정 56ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > nonce가 다르면 거부 6ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 구글(OIDC + PKCE) > 사용자가 취소하면 안내와 함께 로그인 화면으로 3ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 카카오·애플 > 카카오: 회원번호로 계정 생성, 닉네임 사용 6ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 카카오·애플 > 애플: ES256 client_secret 서명·form_post 콜백·최초 이름 전달 17ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 카카오·애플 > 기존 계정에 소셜 연결 → 해제, 마지막 로그인 수단은 해제 불가 194ms
✓ tests/features-sqlite.test.ts > 소셜 로그인 — 카카오·애플 > 설정되지 않은 공급자는 안내와 함께 로그인 화면으로 1ms
✓ tests/features-sqlite.test.ts > 이메일 인증·비밀번호 찾기(개발용 메일함) > 이메일 등록 → 인증 링크 → 인증 완료 83ms
✓ tests/features-sqlite.test.ts > 이메일 인증·비밀번호 찾기(개발용 메일함) > 비밀번호 재설정: 링크 1회용·30분, 다른 기기 세션 종료, 계정 존재 여부 비노출 126ms
✓ tests/features-sqlite.test.ts > 신고 처리·이용 제한 > 신고 → 관리자 확인 → 정지(즉시 퇴장·재접속·공개 소원 차단) → 해제 289ms
✓ tests/features-sqlite.test.ts > 계정 삭제 — 결제 기록 익명 보존 > 탈퇴해도 주문은 개인 연결 없이 남고 관리자 화면에 “탈퇴 회원”으로 표시 156ms
✓ tests/features-sqlite.test.ts > AI — OpenAI Responses API 어댑터와 서술형 리포트 > 상담 메시지가 Responses API 형식으로 스트리밍 53ms
✓ tests/features-sqlite.test.ts > AI — OpenAI Responses API 어댑터와 서술형 리포트 > 서술형 리포트: 동의 필요, 생성 후 서재 저장, 사용량 3회 차감 45ms
✓ tests/engine.test.ts > 입력 검증 — 직접 타이핑 > 1997-09-14 과 13:49 를 유효하게 처리 2ms
✓ tests/engine.test.ts > 입력 검증 — 직접 타이핑 > 자유 형식 날짜/시간 정규화 1ms
✓ tests/engine.test.ts > 입력 검증 — 직접 타이핑 > 존재하지 않는 날짜·윤년·시간 형식 오류 0ms
✓ tests/engine.test.ts > 입력 검증 — 직접 타이핑 > 시간 모름이면 시간 오류를 검사하지 않음 0ms
✓ tests/engine.test.ts > 시간대 처리(IANA tzdb) > 현재 한국은 UTC+9 10ms
✓ tests/engine.test.ts > 시간대 처리(IANA tzdb) > 1988년 서머타임(UTC+10) 반영 0ms
✓ tests/engine.test.ts > 시간대 처리(IANA tzdb) > 1955년 UTC+8:30 시기 반영 0ms
✓ tests/engine.test.ts > 시간대 처리(IANA tzdb) > 출생 순간 UTC 변환 1ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 2000-01-01 일주는 戊午 5ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 1997-09-14 13:49 서울: 丁丑년 己酉월 己未일 辛未시 (v0.5.2 기준값과 같음) 83ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 입춘 경계: 1984-02-04 입춘 이전/이후 년주 64ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 시간 모름: 시주를 만들지 않음, 대운 생략 10ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 시간 모름 + 절입일: 월주 불확정 경고 15ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 23시 일주 경계 옵션 58ms
✓ tests/engine.test.ts > 사주 — 알려진 값과 대조 > 대운: 계산 방식 선택 시 산출 41ms
✓ tests/engine.test.ts > 자미두수 > 시진 인덱스 0ms
✓ tests/engine.test.ts > 자미두수 > 명반 12궁 생성 28ms
✓ tests/engine.test.ts > 자미두수 > 시간 모름 / 방식 미선택 시 계산 불가 사유 18ms
✓ tests/engine.test.ts > 서양 점성술 > 2024 춘분(03-20 03:06 UTC) 태양 황경 ≈ 0° 0ms
✓ tests/engine.test.ts > 서양 점성술 > 1997-09-14 태양은 처녀자리 28ms
✓ tests/engine.test.ts > 서양 점성술 > ASC 공식: 적도에서 RAMC 0° → ASC 90°, MC 0° 0ms
✓ tests/engine.test.ts > 서양 점성술 > 시간 있으면 ASC·하우스, 시간 모르면 계산 불가 표시 34ms
✓ tests/engine.test.ts > 여섯 분야 리포트 > 6개 챕터가 서로 다른 내용과 근거를 가짐 30ms
✓ tests/engine.test.ts > 여섯 분야 리포트 > 다른 출생 정보면 리포트가 달라짐 70ms
✓ tests/engine.test.ts > 여섯 분야 리포트 > 요약에는 생년월일 원문이 들어가지 않음 29ms
✓ tests/engine.test.ts > 오늘의 별빛 > 날짜별로 결정적이며 일진은 실제 계산 1ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 계정·결제 없음 > 상태: 포트폴리오 표시, 결제 꺼짐(모의 결제 설정을 무시) 21ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 계정·결제 없음 > 계정 API는 열리지 않고 /me는 portfolio 플래그만 돌려줌 16ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 계정·결제 없음 > 결제·서재·관리자 API도 닫힘, 서버에 회원 테이블 기록 없음 7ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 실시간 공간 > 닉네임 보관: 중복이면 안내 문구, 내 이름은 다시 정할 수 있음, 대소문자·공백 차이도 같은 이름 24ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 실시간 공간 > 남의 닉네임으로 실시간 접속하면 임시 이름이 붙음 26ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 실시간 공간 > 로그인 없이 두 게스트가 서로를 보고 채팅·공개 소원을 주고받음 393ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 실시간 공간 > 같은 IP의 동시 접속은 4개까지 8ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 AI(대화는 서버에 저장하지 않음) > 상담: 브라우저가 보낸 대화로 응답, DB에 상담 기록 없음, 방문자 하루 한도 24ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 AI(대화는 서버에 저장하지 않음) > 서술형 리포트: 동의 필요, 결과는 응답으로만 돌려줌, 비용 2회 차감 후 하루 한도 초과 8ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 AI(대화는 서버에 저장하지 않음) > 서비스 전체 하루 상한(AI_GLOBAL_DAILY_LIMIT)에 도달하면 다른 방문자도 거부 11ms
✓ tests/portfolio.test.ts > 포트폴리오 모드 — 게스트 AI(대화는 서버에 저장하지 않음) > AI 공급자 오류 시 사용량을 되돌림 6ms
✓ tests/regression.test.ts > v0.5.2 회귀 비교 (306개 사례, 서울) > 년주·월주·일주 전부 일치 5ms
✓ tests/regression.test.ts > v0.5.2 회귀 비교 (306개 사례, 서울) > 시주는 23시대(야자시 규칙 차이)를 제외하고 전부 일치 2ms
✓ tests/regression.test.ts > v0.5.2 회귀 비교 (306개 사례, 서울) > 행성 황경 차이 0.01° 미만, ASC·MC·플라시두스 커스프 차이 0.01° 미만 28ms
```

## 브라우저 E2E 목록 (실제 출력, SQLite)
```
✅ 회원가입 → 홈 이동(두 계정)
✅ 새로고침 후 세션 유지
✅ 생년월일·시간 직접 타이핑 자동 정리
✅ 출생 지역 미선택 오류 표시
✅ 사주 4주 계산 표시(丁丑·己酉·己未·辛未) — 辛未己未己酉丁丑
✅ 시간 모름 체크 시 시간 입력 비활성화
✅ 시간 모름 → 자미두수 계산 불가 사유 표시
✅ 시간 모름 → 상승궁·하우스 계산 불가 표시
✅ 분야별 리포트 내용이 서로 다름
✅ 리포트 서재 저장
✅ 부적 이미지 저장(PNG 다운로드) — fatelia-talisman-2026-11-03.png
✅ 다른 사용자 서재에 내 기록이 보이지 않음
✅ 두 브라우저가 같은 공간에서 서로를 인식
✅ 상대 닉네임 라벨 표시
✅ A의 이동이 B 화면에 실시간 반영 — Δx=-108px
✅ 채팅 실시간 전달
✅ 공개 소원은 다른 사용자 공간에 실시간 표시
✅ 비공개 소원은 다른 사용자에게 보이지 않음
✅ A 퇴장이 B에게 실시간 반영
✅ AI 상담: 서버 경유 스트리밍 응답 표시(테스트 더블)
✅ AI 상담 기록 저장·재열람
✅ 모의 결제 → 서버 검증 후 이용권 10회 부여
✅ 리포트 관심사 탐색 단계 표시(v0.5.2 이식)
✅ AI 서술형 리포트 생성·서재 저장(테스트 더블)
✅ 이메일 인증 링크(개발용 메일함)
✅ 소셜 로그인 설정 시 로그인 화면에 카카오·구글 버튼 우선 표시
✅ 비밀번호 찾기 → 메일 링크 → 재설정 → 새 비밀번호로 로그인
✅ 카카오 로그인 → 신규 가입 → 닉네임 설정
✅ 설정에서 구글 계정 추가 연결
✅ 연결한 구글 계정으로 같은 계정에 로그인
✅ 관리자 이용 제한 → 접속 중인 사용자 즉시 퇴장
✅ 모바일: 점 구분 날짜·숫자 시간 입력 후 차트 생성
✅ 모바일 하단 내비게이션 표시
✅ 브라우저 페이지 오류 없음
```

## 화면 캡처
`docs/screenshots/` — 소프트웨어 렌더링(swiftshader)으로 캡처.
- 2026-11-03 추가: 20 둥근 2~3등신 아바타(왼쪽부터 여자·남자·스님·여자·남자 걷기, 별빛 여행자 옷), 21 사찰 법당(불상 3구·스님 3명·나무 염주 화면, 마우스로 끌어 28알을 굴린 상태), 22 교회 찬양 무대(찬양팀·무대 조명), 23 교회 1인칭 시점, 24 교회 입구에서 본 ‘할 수 있는 일’ 목록과 ✧ 표지. 모두 개발 서버·개발용 순간이동으로 위치를 잡아 캡처했습니다.
- 소리(목탁·염불, 찬양 반주, 염주 소리)는 이 환경에 스피커가 없어 **직접 들어 보지 못했습니다.** 자동 테스트는 소리를 끈 기본 상태로 돌기 때문에 소리 코드가 실제로 실행되는 경로는 검증하지 못했습니다.
- 2026-11-03 다시 캡처: 01 홈 히어로·02 네 관문·14 모바일 홈(가벼운 모드), 03·04 기록관(예시 출생 정보 1997-09-14 13:49 서울), 07~09 사찰·교회·성당 **내부**와 15~17 같은 공간의 **바깥**(대형으로 다시 지은 뒤, 고품질 모드, 개발 서버에서 캡처).
- 18 아바타 만들기 화면(닉네임 중복 확인·외형 선택), 19 아바타 동작(합장·염주·촛불·연등·반배 — 개발용 화면에서 캡처).
- 05·06·10~13은 이전 단계 캡처입니다(06은 예전 아바타 모습). 10~13은 로그인·결제가 켜진 정식 모드 화면이라 포트폴리오 모드에서는 보이지 않습니다.
- 고품질 히어로(블룸 후처리 포함)는 이 환경에서 1440×860 화면 기준 150초 안에 첫 화면이 나오지 않았습니다. 700×440에서는 정상 렌더링을 확인했고, 후처리를 끈 고품질(`?nofx`)은 1440×860에서도 확인했습니다. 실제 GPU 기기의 프레임 속도는 **측정하지 못했습니다.**
