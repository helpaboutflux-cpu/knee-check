# Slope v1.2.2 — 화면·라우트 검수표

- 검수 대상: **https://knee-check.helpaboutflux.workers.dev** (Cloudflare Worker `knee-check`, Version ID `f3053c7d-561a-4c5e-9a8e-986277bb3a55`)
- 검수 시각: 2027-01-01 (KST) · Playwright Chromium · 데스크톱 `1440×900` / 모바일 `390×844` (DSF 2, `is_mobile`)
- 결과 요약

| 검증 | 명령 | 결과 |
| :--- | :--- | :--- |
| 단위·SSR 테스트 | `npm test` (`node scripts/test_unit.mjs`) | **44 / 44 PASS** |
| 라이브 Playwright QA | `python3 scripts/qa_live.py` | **155 / 155 PASS** — 콘솔 오류 0 · 실패 요청 0 · 깨진 이미지 0 · 가로 넘침 0 · 비밀값 누출 0 |
| 폴백 로컬 QA (느린 응답·오류) | `python3 scripts/qa_fallback.py` | **11 / 11 PASS** — 실제 `src/worker.js`를 `scripts/local_server.mjs`(Node)로 실행, Open-Meteo stub 9초 지연 / 503 |

---

## 1. 모바일 `390×844` 첫 화면(Above the Fold) 좌표 검증

`/`를 모바일 `390×844`로 열고 주요 요소의 `getBoundingClientRect()`를 측정했습니다. **스크롤 없이** h1 → 한 줄 리드 → AI 평가 vs 실제 경사 → 버튼 2개 → 재방문 칩까지 모두 844px 안에 들어옵니다.

| 요소 | y | 높이 | bottom | 판정 |
| :--- | ---: | ---: | ---: | :---: |
| `h1` ("AI가 가볍다고 한 산, 실제 내리막 각도는?") | 125.1 | 65.5 | 190.6 | ✅ |
| `.hero-lead` (한 줄 리드) | 202.6 | **23.2** (1줄) | 225.9 | ✅ |
| `.ai-vs-hero` (AI 평가 vs 실제 경사 대조 블록) | 239.9 | 162.0 | 401.9 | ✅ |
| `.hero-cta .btn-primary` ("추천 코스 보기" → `#courses`) | 415.9 | 54.8 | 470.7 | ✅ |
| `.hero-cta .btn-outline` ("내 무릎 맞춤" → `/match`) | 415.9 | 54.8 | 470.7 | ✅ |
| `#hero-revisit` (재방문 칩 3개 한 줄) | 480.7 | **27.8** (1줄) | **508.5** | ✅ |

- `document.documentElement.scrollWidth = 390` = `window.innerWidth` → 가로 넘침 0.
- 히어로 순서(코드 단언): `h1 → hero-lead → ai-vs-hero → hero-cta → hero-revisit`.
- 대조 블록 내용: AI 평가 `"쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스 · 도심 산행 선호자, 짧은 코스 선호자"` (Naver AI Briefing · AI 답변 원문 · 2026-53 주) ↔ 실제 경사 `−34.2% · ×7.4배` + `GenRank 근거` 링크(같은 행).

## 2. 페이지별 검수

| 페이지 | 경로 | 데스크톱 1440×900 | 모바일 390×844 | 확인한 것 |
| :--- | :--- | :---: | :---: | :--- |
| 홈 | `/` | ✅ | ✅ | 첫 화면 좌표 · AI 대조 히어로 · 실시간 GenRank TOP 5 밴드(5행, `data-live=live/cache/memory`) · 카드 52개 AI 대조 블록 · `GenRank 근거` 링크 52개 · 날씨 토글 · 콘솔 오류 0 · 넘침 0 |
| 코스 탐색 | `/courses` | ✅ | ✅ | 카드 52개 전부 `ai-vs-q` 인용 + `ai-vs-ev` 링크 · 검색 입력 폭 352px · 빈 필터 안내 |
| 코스 상세 | `/course/inwangsan` | ✅ | ✅ | 상단 `#ai-vs-real` 패널(AI 원문·−34.2%·×7.4배·GenRank 근거)이 첫 화면 안(y < 500) · 프로필 스크러버 · 경사 체험 · 비교/저장 |
| 코스 상세 52개 | `/course/{slug}` ×52 | — | — | 전부 200 · 고유 `<title>` 52 · 고유 `description` 52 · 고유 `og:image` 52(`/og/course-{slug}.png`) · `ai-vs-real` 패널 포함 |
| 빈 결과 | `/courses?q=없는산이름` | — | ✅ | "찾지 못했어요" + 전체 52개 코스 링크 + GenRank 순위 링크 |
| 느린 응답 폴백 | 로컬 `/` (Open-Meteo 9초 지연) | — | ✅ | `#wx-note` = "날씨 예보 응답이 느려(4.5초 초과) … 추천에서 아무 코스도 빼지 않았어요" · `/api/weather` `slow:true, weather_source:"timeout", excluded_count:0` · `비·젖은 길 제외` 토글 OFF |
| 오류 폴백 | 로컬 `/` (Open-Meteo 503) | — | ✅ | `#wx-note` = "날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요" · `/api/weather` `available:false, slow:false, weather_source:"unavailable", excluded_count:0` |
| 내 레벨 | `/level` | ✅ | ✅ | Lv.1 기본 · 52개 선택 목록 · 날씨 토글 · 넘침 0 |
| 내 무릎 맞춤 | `/match` | ✅ | ✅ | 폼·결과(갈 만한 코스/피하는 게 좋아요/날씨 제외) · 넘침 0 |
| 비교 | `/compare?c=inwangsan,achasan` | ✅ | ✅ | 13항목 표 · GenRank 원문 링크 2개 · 고도 단면 |
| 경사 체험관 | `/experience` | ✅ | ✅ | 슬라이더·프리셋·몸무게 계산기·센서 |
| 방법론 | `/methodology` | ✅ | — | 주간 자동 갱신 절차·API 경로 표 |
| 저장 | `/saved` | ✅ | — | 빈 목록 안내 |
| 404 | `/no-such-page` | ✅ | — | 404 페이지 |
| API | `/api/health` · `/api/freshness` · `/api/genrank/runs` · `/api/genrank/live` · `/api/weather` · `/api/courses` | ✅ | — | `version 1.2.2` · `courses 52` · `api_key_configured true` · live/runs 응답 ok · weather 52곳 판정 |

## 3. v1.2.2 신규 단언 (라이브 QA 155개 중)

- 홈 히어로: `ai-vs-hero` · 실제 AI 인용("쉬움") · `−34.2%` · `×7.4배` · `GenRank 근거` · CTA `추천 코스 보기(#courses)`/`내 무릎 맞춤(/match)` · 재방문 칩 3개
- 홈 카드: `ai-vs` ≥ 52 · `ai-vs-q` ≥ 52 · `ai-vs-ev` ≥ 52 · `ai-vs-real` ≥ 52
- 실시간 밴드: `#genrank-live[data-live=live|cache|memory]` · `.live-row` 5개 · "실시간 GenRank AI 추천 TOP 5 vs 실제 경사" · `실측 최대` · `genrank-live-v1` · `주간 Cron` · 1위 설악산 ↔ `−61.4%` ↔ `/course/seoraksan-gwongeumseong` · `GenRank 근거` 5개
- 모바일: 첫 화면 6개 요소 bottom ≤ 844 · 리드 높이 ≤ 30 · 칩 높이 ≤ 34 · 카드 안 `GenRank 근거`가 카드 오른쪽 경계 안 · 밴드 5행 · 상세 AI 패널 문구 6종
- 코스 52개: 고유 title/description/og:image 집합 크기 = 52 · sitemap `<loc>` 60개에 `/course/{slug}` 52개 전부 포함
- 보안: 환경의 `GENRANK_API_KEY` 값이 `/api/health` · `/api/freshness` · `/api/genrank/runs` · `/api/genrank/live` · `/api/courses` · `/` 응답 어디에도 없음(0건)

## 4. 단위·SSR 테스트 44개 중 v1.2.2 신규

| 테스트 | 확인 |
| :--- | :--- |
| `aiEvidence()` 52코스 | 코스마다 원문 텍스트 존재 · `**`/`|`/`~` 잔여 마크다운 0 · 33개 실제 AI 답변(`kind:"answer"`) + 19개 `GenRank AI 설명`(`kind:"desc"`) · 인왕산 = Naver AI Briefing "쉬움" |
| 카드 SSR | 홈·코스 탐색 52개 카드 모두 `ai-vs` 블록, `GenRank 근거` 링크가 수치와 **같은 행**(`ai-vs-real`)에 있음 |
| 히어로 SSR | 요소 순서 `h1 → hero-lead → ai-vs-hero → hero-cta → hero-revisit` · 리드 ≤ 48자 |
| 상세 SSR | `#ai-vs-real`이 프로필보다 앞 · 인용·−34.2%·18.9°·×7.4배·GenRank 근거 · 중복 `verdict-grid` 제거 |
| 실시간 밴드 | 라이브 객체 → `data-live="live"` 5행·설악산 −61.4%·×7.7배·전주 4위·cron 문구 / 실패 → `data-live="snapshot"` + "응답 시간 초과" 폴백 |
| `getLiveRankingsCached` | Cache API/메모리 순서 · 2번째 호출 `memory`(재요청 0) · `week_start` 변경 시 재요청 1회 추가 · 키 없음 `not_configured` · 500 → `genrank_500`(throw 없음) |
| `runScheduledCheck` | `/runs` + rankings 호출 · `update_available:true` · `live_cache.week_start` 새 주 · Bearer 헤더 |
| SEO | 52개 코스 고유 title/description/og:image · sitemap에 52개 `/course/{slug}` |
| README | 상단 `![` 스크린샷 + `docs/screenshots/slope-v122-` · 실제 API 전체 URL 4종 · `genrank-live-v1` · `runScheduledCheck` · `/course/{slug}` · `docs/QA-v1.2.2.md` |

## 5. 스크린샷 (`docs/screenshots/slope-v122-*.png`, 17장)

| 파일 | 내용 |
| :--- | :--- |
| `slope-v122-home-mobile.png` | 홈 모바일 첫 화면 — 한 줄 리드·AI 대조·버튼 2개·재방문 칩 |
| `slope-v122-home-desktop.png` | 홈 데스크톱 히어로 |
| `slope-v122-live-band-desktop.png` / `slope-v122-live-band-mobile.png` | 실시간 GenRank API v2 TOP 5 vs 실제 경사 밴드 |
| `slope-v122-home-cards-mobile.png` / `slope-v122-home-cards-desktop.png` | 코스 카드의 AI 평가 vs 실제 경사 + `GenRank 근거` |
| `slope-v122-courses-desktop.png` / `slope-v122-courses-mobile.png` | 코스 탐색 52개 카드 |
| `slope-v122-course-detail-desktop.png` / `slope-v122-course-detail-ai-mobile.png` | 코스 상세 AI 평가 vs 실제 경사 패널 |
| `slope-v122-empty-mobile.png` | 빈 결과 — 검색 0건 안내 |
| `slope-v122-slow-weather-mobile.png` | 느린 응답 폴백 — 4.5초 초과 안내, 제외 0 |
| `slope-v122-error-fallback-mobile.png` | 오류 폴백 — Open-Meteo 실패 안내, 제외 0 |
| `slope-v122-level-mobile.png` / `slope-v122-level-desktop.png` | 내 레벨 `/level` |
| `slope-v122-match-mobile.png` / `slope-v122-match-desktop.png` | 내 무릎 맞춤 `/match` |

## 6. 깨짐·겹침·가로 넘침

- 모든 검수 페이지 `document.documentElement.scrollWidth <= window.innerWidth + 1` (넘침 0).
- 이미지 `naturalWidth === 0` 0건 · 콘솔 `error`/`pageerror`/`requestfailed` 0건.
- 모바일 카드에서 `ai-vs` 블록의 인용·수치·`GenRank 근거` 링크가 카드 경계 안에 있고 잘리지 않음(경계 좌표 단언).
- `.ai-vs-big`(상세 패널)는 760px 이하에서 1열로 접히고 `vs` 구분선만 남음.
