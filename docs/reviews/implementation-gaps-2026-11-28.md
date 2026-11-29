# 구현 점검 목록 (2026-11-28)

보호자 대시보드 서버 API를 붙이면서 확인한, 이상하거나 아직 없는 부분이다. 나중에 하나씩 고친다.
각 항목은 확인한 위치를 적었다. "확인 필요"는 코드를 끝까지 따라가 보지 못한 항목이다.

## 이번에 만든 것 (2026-11-28, 커밋 안 함)

- 백엔드 `backend/src/main/java/oneuldo/guardian/`
  - 자녀: `POST /api/guardian-links/codes`, `GET /api/guardian-links/guardians`, `DELETE /api/guardian-links/guardians/{guardianId}`
  - 보호자: `GET /api/guardians/me/children`, `POST /api/guardians/me/children/link`, `DELETE /api/guardians/me/children/{childId}`, `GET /api/guardians/me/children/{childId}/reports`
  - 마이그레이션 `V40__create_guardian_links.sql` (연결 코드, 연결, 시도 기록)
  - 테스트 `backend/src/test/java/oneuldo/guardian/controller/GuardianControllerTest.java` (5개)
- 게임 앱 '가족' 화면 `frontend/src/screens/FamilyScreen.tsx`, `frontend/src/api/guardianLinks.ts`, 테스트 `frontend/__tests__/FamilyScreen.test.tsx`
- 문서 `guardian-app/docs/API.md`, `guardian-app/README.md` 갱신

## 서버에 올릴 때 (예전 서버)

1. **V40은 서버 시작 때 Flyway가 자동 적용한다** (`spring.flyway.enabled=true`). 실제 PostgreSQL에서는 아직 한 번도 돌려 보지 않았다. 테스트는 H2에서 엔티티로 만든 스키마로 돌았다.
2. **CORS**: `global/security/SecurityConfig.java`가 `http://localhost:*`, `http://127.0.0.1:*`만 허용한다. 보호자 앱을 웹으로 열면 서버 주소의 출처를 추가해야 한다. 휴대폰 앱(Expo 네이티브)은 CORS와 무관하다.
3. 보호자 앱은 `EXPO_PUBLIC_GUARDIAN_API_URL`, 게임 앱은 `EXPO_PUBLIC_API_URL`을 같은 서버로 맞춘다. 보호자 앱은 사설망 IP가 아니면 HTTPS 주소만 받는다(`guardian-app/src/api.ts`).

## 보호자 기능

| # | 내용 | 위치 |
|---|---|---|
| G1 | 회원가입이 모두 `PARENT` 역할이다. 자녀와 보호자를 계정으로 구분하지 않아, 자녀 계정으로도 보호자 앱에 로그인된다. | `member/service/MemberService.java` register |
| G2 | 보고서는 장보기(`market`)만 만든다. 버스·도서관 기록은 보호자 앱에 나오지 않는다. | `guardian/service/GuardianReportService.java` |
| G3 | 보고서 조회가 자녀의 행동 로그 전체를 한 번에 읽는다. 기록이 많아지면 느려진다. 기간·cursor가 필요하다. | 같은 파일 `reports` |
| G4 | 분석을 요청한 적 없는 플레이도 `analysisStatus: pending`으로 보인다. 계약에 '요청 안 함' 상태가 없다. | 같은 파일 `analysisFor` |
| G5 | 분석 판정 `FAILURE`를 `partial`로 보낸다. 계약 값이 achieved/partial/undetermined뿐이라서다. | 같은 파일 |
| G6 | 경로 재생은 `SHOP.MOVEMENT_SAMPLED` 표본으로 다시 만든다. 앱의 원래 궤적(`episode.trajectory`)은 서버에 올라가지 않는다. 출구는 점이라 24px 사각형으로 그린다. 매장 계획 없이 시작한 플레이는 배치가 문자열이라 경로가 없다. | 같은 파일 `route`, `frontend/src/game/marketTrajectory.ts` |
| G7 | 보호자 앱은 토큰 자동 갱신이 없어 만료되면 로그아웃된다. | `guardian-app/README.md` |
| G8 | '가족' 화면의 코드는 만료 시각만 보여 준다. 남은 시간 표시나 자동 새로고침이 없다. | `frontend/src/screens/FamilyScreen.tsx` |
| G9 | 분석 작업 표(`ai_analysis_jobs`)를 JdbcTemplate으로 읽고, 표가 없으면 오류를 삼킨다. PostgreSQL에서는 트랜잭션 안의 SQL 오류가 트랜잭션을 깨므로, V37이 없는 DB에서는 그 뒤 조회가 실패한다. 운영 DB에는 V37이 있다. | `GuardianReportService.analysisFor` |

## 게임 앱

| # | 내용 | 위치 |
|---|---|---|
| A1 | 테스트 1개 실패: 추천 안내에 규격이 없을 때 시작 화면에 `흰 우유 900mL`가 보이지 않는다. 화면 변경으로 테스트가 어긋났는지, 규격이 실제로 빠졌는지 확인 필요. | `frontend/__tests__/MarketContentScreen.test.tsx:20` |
| A2 | 제작자 크레딧에 박재현이 `Backend`로 적혀 있다. 발표 자료는 `AI 개발`이다. | `frontend/src/screens/SettingsScreen.tsx` TEAM |
| A3 | 사용자 탭 메뉴는 설정·가족만 열린다. 나머지는 '준비 중'이다. | `frontend/src/screens/ProfileScreen.tsx` |
| A4 | 재생 고정값·화면 도달성 회귀 테스트 7개가 `feat/8-개인-리워드와-앱-UI-개편` 머지 뒤 실패한다(그 브랜치 단독으로도 실패). HUD·간판 위치가 바뀌어 고정 기준값이 달라졌다. | `market-simulator/test/whole-trace-anchor-feedback-baseline`, `-directional`, `-reachability-matrix`, `persona-trait-v1-regression` |
| A5 | **커밋 안 된 수정**: 첫 번째 머지 충돌 해결 때 하단 버튼 가림을 `screenState` 전체에 넣은 실수를 고친 변경이 작업 트리에만 있다. | `frontend/src/game/marketReplayPerception.ts` |

## 백엔드

| # | 내용 | 위치 |
|---|---|---|
| B1 | 백엔드 테스트 916개 중 14개 실패(7개 클래스). 이번 변경 전 커밋(HEAD)에서도 같은 14개가 실패한다. AiBehaviorAnalysisTest 7개는 `CHUNK_ANALYSIS_FAILED`로 READY가 안 된다. 나머지 일부는 로컬 `output/` 기록을 읽는 테스트다. | `backend/src/test/java/oneuldo/behaviorlog/analysis/` (AiBehaviorAnalysisTest, Actual15PostFixRegressionTest, CognitionReviewClaimsTest, LiteralEventIndexTest, PartialQuantityRepairContextTest, ReviewEvidenceUnionPatchTest), `personalization/service/EmbeddedMissionPlanProvenanceTest` |

## 보고서·발표와 실제 구현의 차이

| # | 보고서·발표 내용 | 실제 |
|---|---|---|
| R1 | Google Play 비공개 테스트 트랙 제출, 스토어 등록 정보, 배포 가이드라인 | 아직 하지 않음(14주차 예정) |
| R2 | 보호자 대시보드가 DB의 플레이 결과를 받는다 | 이번에 서버 API를 만들었다. 운영 서버 적용은 아직 |
| R3 | AI 페르소나로 플레이 데이터 생성, 로컬 LLM 파인튜닝 | 페르소나 실험(시뮬레이터, Claude Sonnet 배우)만 했다. 데이터 생성·파인튜닝은 안 함 |
| R4 | 11주차의 페르소나 MCP 학습 효과 검증 | 실제로는 11/23~24, 오프라인 시뮬레이터에서 돌렸다 |
| R5 | 마을 NPC가 난이도에 맞춰 AI가 변형한 대중교통 퀘스트를 낸다 | `frontend/src/game/useNpcTransportQuest.ts`가 있다. AI 변형까지 연결됐는지 확인 필요 |
| R6 | 13주차 '팀원 테스트에서 발견한 버그' 3건(투명 화면, 캐릭터 그림 지연, 달력 빈 칸) | 커밋 `ce607b0`에 고친 기록이 있다. 팀원 테스트에서 찾았는지는 확인하지 않음 |

## 플레이 테스트 (2026-11-28, 로컬 e2e: 백엔드 localhost:8080, DB oneuldo_e2e, 게임 웹 8082, 보호자 웹 8083)

테스트 계정 e2e01(지민)으로 로그인 → 홈 '마트에서 장보기' → 하늘마트 → 바나나·흰 우유 900mL 담기 → 직원에게 1번 계산대 호출 → 구매 확정(장보기 성공, +40 XP) → 가족 코드 → e2e02(보호자)로 보호자 앱 확인까지 진행했다.

**고친 것 (커밋 안 함, 서버에는 아직 안 올림)**

| # | 내용 | 위치 |
|---|---|---|
| P1 | 홈 인사가 모든 사용자에게 "진욱님"으로 고정돼 있었다. 로그인 응답의 이름을 쓰고, 게스트는 "반가워요,"로 보인다. | `frontend/src/screens/HomeScreen.tsx`, `App.tsx`, `AppShell.tsx`, `OnboardingScreen.tsx` |
| P2 | 홈 '오늘의 연습'의 마트·카페·도움 요청 카드가 끝없이 "퀘스트 단계를 준비하고 있어요"에 멈췄다. 서버 퀘스트에 단계가 없어 세션 시작이 409였다. 마트·카페는 해당 게임으로 바로 열고, 나머지는 "아직 준비 중" 안내를 띄운다. | `frontend/src/screens/AppShell.tsx`, `QuestPracticeScreen.tsx` |
| P3 | 진열대 화면 아래 장바구니 칸이 담은 개수를 펼쳤을 때만 보여 줘서, 담기를 눌러도 반응이 없는 것처럼 보였다. 담은 게 있으면 항상 "장바구니 · N개"로 보인다. | `frontend/src/components/game/MarketShelfScene.tsx` |
| P4 | 보호자 보고서의 목표 이름에 수량이 붙어 있어("바나나 1송이") 보호자 앱에서 수량이 두 번 보일 수 있었다. 서버가 이름과 수량·단위를 나눠 보낸다. | `backend/.../guardian/service/GuardianReportService.java` |

**아직 안 고친 것**

| # | 내용 | 위치·근거 |
|---|---|---|
| P5 | **AI 분석이 평범한 한 판(4분 47초, 이벤트 504개, 이동 표본 354개)에서 실패한다**: `FINAL_EVIDENCE_EXCEEDS_LIMIT: required=19492, limit=18000`. AI를 부르기 전에 근거 크기 검사에서 멈춘다. 운영 서버도 같은 한도라 실제 사용자 분석이 대부분 실패할 수 있다. | 원인: 최종 요청 바닥분(원본 15,980 + 지시문 1,111 + 출력 예약 2,400 = 19,491토큰)이 학교 게이트웨이 상한(문맥 18,432)을 넘음. 학교에 배포된 게이트웨이(9/29 jar)는 8192·18432만 허용. 현재 소스 게이트웨이는 24576·출력 3200 지원, 24K에서 GPU 18.1/24.5GB·100% GPU 확인. 시험 게이트웨이(18081)+`ollama,ollama-large`로 같은 판을 다시 분석 → 1차 크기 통과 후 검토 수정 루프 실패(아래 P14), P14 수정 뒤 2차 READY. **조치 대기**: 학교 `sudo bash ~/oneuldo-gateway-update-20261128/update-schema.sh`, 그다음 jh-server `sudo bash ~/oneuldo-deploy/ai-large.sh` |
| P6 | 상품 그림이 없는 상품: 낱개 바나나, 초록 사과, 귤, 작은 흰 우유, 큰 흰 우유, 떠먹는 요구르트 (상자 아이콘으로 보임). | 과일/채소·냉장 식품 진열대 |
| P7 | 홈 '할 일' 목록이 고정된 예시(떡볶이 먹기, 레몬즙 구매 등)다. | `frontend/src/screens/HomeScreen.tsx` todoItems |
| P8 | 첫 화면 버튼은 "아이디로 로그인"인데 입력칸은 이메일이다. | 로그인 화면 |
| P9 | 장보기 시작 화면에 "설정(디버그)" 버튼이 사용자에게 보인다(개발 빌드에서 확인, 배포 빌드 확인 필요). | 하늘마트 시작 화면 |
| P10 | 직원 이름이 "종업원 3"으로 보인다. | 직원 대화창 |
| P11 | 화면 위 시간·소지금·예산 글자가 페이지 텍스트에 9번씩 들어 있다(테두리 효과용 겹친 글자로 보임). 화면 읽기 기능이 같은 값을 여러 번 읽을 수 있다. | 게임 HUD |
| P12 | 웹에서 마을·매장 이동은 조이스틱만 되고 키보드 방향키가 안 된다. | 게임 화면 |
| P13 | 직원 대화 한 번에 보고서 도움 횟수가 2회로 센다(대화 열기와 계산원 요청이 각각 기록되는 것으로 보임). 의도인지 확인 필요. | 보호자 보고서 supportCount |
| P14 | 검토 수정 단계가 지적받은 문장을 그대로 돌려주면 통과로 처리해 같은 검토를 반복하다 `CHUNK_ANALYSIS_FAILED`. 지적 문구가 문장 전체일 때 앞뒤 고정 조건이 비어서 생김. **고침**: 그대로 돌려준 수정은 거절하고 재시도에 구체 지시를 붙임(`ReviewSemanticTextPatch`, `TimelineAnalysisPipeline`). 실제 2차 실행은 초안이 바로 통과해 이 경로를 타지 않았고, 단위 테스트로만 확인. | `ReviewSemanticTextPatchTest` |
| P15 | 실제 사람 플레이(provenance.source=human)인데 분석 요약이 "합성 배우는…"으로 시작. 프롬프트 규칙(`GroundedPracticeContract.RULE`)의 합성 기록 문구를 모델이 따라 씀. **고침**: 규칙을 synthetic 기록에만 적용하고 실제 기록의 주어는 '플레이어'로 명시, human 기록에서 합성 주어를 쓰면 `REAL_PLAYER_CALLED_SYNTHETIC`로 거절해 문장 수정 단계로 보냄. 같은 판 재분석 결과 "플레이어는…", 합성 표현 0건. | `GroundedPracticeContractTest`, `FinalRec2SourceBudgetTest`(규칙 60토큰 증가 반영) |
| P16 | 배포 사이트에서 다른 사람이 받은 테스트 **아이디**로 로그인하지 못함. 로그인 API가 이메일만 찾고(`findByEmail`) `@Email` 검사로 아이디 입력을 400으로 거절, 화면은 '아이디로 로그인' 버튼 뒤에 '이메일' 칸만 있음. **고침**: 로그인 입력을 이메일 → 아이디 순으로 찾음(가입과 같이 trim+소문자), `@Email` 제거(JSON 키 `email`은 호환 유지), 앱·보호자 앱 칸을 '아이디 또는 이메일'로 변경. 배포는 `sudo bash ~/oneuldo-deploy/login-fix.sh` 대기. | `AuthLoginIdentifierTest`, `Login.test.tsx`, guardian `App.test.tsx` |
| P17 | 배포 사이트(oneuldoweb.duckdns.org) 브라우저에서 로그인·회원가입 POST가 모두 **403**. Caddy 뒤의 백엔드는 요청을 `http://127.0.0.1:8080`으로 받아 같은 사이트의 `Origin: https://oneuldoweb.duckdns.org`도 교차 출처로 보고, `CORS_ALLOWED_ORIGINS`에는 보호자 사이트만 있었음. curl·스크립트는 Origin을 안 보내 401/200이 나와서 놓침. **고침**: `CORS_ALLOWED_ORIGINS`에 본 사이트 추가(`~/oneuldo-deploy/cors-fix.sh`, setup.sh도 수정). | 브라우저 로그인 요청 403 → 수정 후 확인 예정 |

**확인된 정상 동작**: 기록 저장(504개 이벤트), 직원 계산원 호출 뒤 계산 가능, 구매 확정·결과 화면, 가족 코드 발급·연결, 보호자 앱 대시보드·기록 목록·상세·이동 경로 재생(354개 점, 10개 행동, 9개 배치).
