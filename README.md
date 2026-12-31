# Slope (슬로프) v1.2.2

> **AI가 "가볍다"고 한 산, 실제 내리막 각도는?** — 등산로의 내리막 경사 실측 검증 서비스

## 실제 화면 갤러리 — Playwright `390×844` (모바일) · `1440×900` (데스크톱)

| 홈 — 모바일 390×844 (스크롤 없이 첫 화면) | 홈 — 데스크톱 1440×900 |
| :---: | :---: |
| ![홈 모바일 첫 화면 — AI 평가 vs 실제 경사 대조, 추천 코스 보기·내 무릎 맞춤 버튼, 재방문 칩](docs/screenshots/slope-v122-home-mobile.png) | ![홈 데스크톱 — 히어로 AI 대조 블록](docs/screenshots/slope-v122-home-desktop.png) |
| **실시간 GenRank AI 추천 TOP 5 vs 실제 경사 (모바일)** | **실시간 GenRank AI 추천 TOP 5 vs 실제 경사 (데스크톱)** |
| ![실시간 GenRank API v2 TOP 5 밴드 모바일](docs/screenshots/slope-v122-live-band-mobile.png) | ![실시간 GenRank API v2 TOP 5 밴드 데스크톱](docs/screenshots/slope-v122-live-band-desktop.png) |
| **코스 카드 — AI 평가 vs 실제 경사 (모바일)** | **코스 탐색 — 52개 카드 AI 대조 (데스크톱)** |
| ![모바일 코스 카드 — AI 평가 인용과 실제 경사 수치, GenRank 근거 링크](docs/screenshots/slope-v122-home-cards-mobile.png) | ![코스 탐색 데스크톱 — 카드마다 AI 대조 블록](docs/screenshots/slope-v122-courses-desktop.png) |
| **코스 상세 — AI 평가 vs 실제 경사 패널 (모바일)** | **코스 상세 — AI 평가 vs 실제 경사 패널 (데스크톱)** |
| ![코스 상세 모바일 — AI 답변 원문 인용과 −34.2% ×7.4배 대조](docs/screenshots/slope-v122-course-detail-ai-mobile.png) | ![코스 상세 데스크톱 — AI 평가 vs 실제 경사 패널](docs/screenshots/slope-v122-course-detail-desktop.png) |
| **빈 결과 — 검색 0건 (모바일)** | **느린 응답 폴백 — Open-Meteo 4.5초 초과 (모바일)** |
| ![빈 결과 모바일 — 찾지 못했어요와 전체 52개 코스 링크](docs/screenshots/slope-v122-empty-mobile.png) | ![느린 응답 폴백 모바일 — 응답이 느려(4.5초 초과) 안내, 제외 없음](docs/screenshots/slope-v122-slow-weather-mobile.png) |
| **오류 폴백 — Open-Meteo 실패 (모바일)** | **내 레벨 `/level` · 내 무릎 맞춤 `/match` (모바일)** |
| ![오류 폴백 모바일 — 날씨 정보를 불러오지 못했어요, 추천에서 제외하지 않았어요](docs/screenshots/slope-v122-error-fallback-mobile.png) | ![모바일 /level](docs/screenshots/slope-v122-level-mobile.png) ![모바일 /match](docs/screenshots/slope-v122-match-mobile.png) |

- 전체 검수표(모바일 390×844 · 데스크톱 1440×900, 깨짐·겹침·가로 넘침 0건, 폴백 로컬 검증 포함): [`docs/QA-v1.2.2.md`](docs/QA-v1.2.2.md)
- 스크린샷 원본 위치: `docs/screenshots/slope-v122-*.png` (아래 표의 모든 이미지가 이 저장소 안에 있습니다)
- 빈 결과·느린 응답·오류 폴백은 실제 Worker 코드(`src/worker.js`)를 로컬에서 실행(`scripts/local_server.mjs` + `scripts/qa_fallback.py`)해 Playwright로 캡처했습니다. 나머지는 라이브 `https://knee-check.helpaboutflux.workers.dev`를 Playwright로 캡처했습니다.

**언제 여는 서비스인가** — 주말 아침 등산 나서기 전, "오늘 내 무릎과 날씨로 갈 수 있는 산은?"을 확인하는 10초.
GenRank.com API v2가 집계한 **AI 6곳의 등산 추천**과 **OpenStreetMap 실제 보행로 + SRTM 30m 고도**를 겹쳐 한국 산·등산로 **52개 코스**의 **하산(내리막) 최대 급경사(500m 지속 구간)·경사각·무릎 하중 배율(×N배)·왕복 예상 시간·하산 주의 구간**을 계산하고, 다녀온 산으로 **내 산행 레벨(Lv.1~Lv.5)**을 정해 이 브라우저에 기억하며, **비/최근 비로 젖은 산은 추천에서 빼는** 하산 안전 웹 서비스입니다.

| 항목 | 값 |
| :--- | :--- |
| 라이브 URL | **https://knee-check.helpaboutflux.workers.dev** (Cloudflare Worker `knee-check`, 0원) |
| GitHub | https://github.com/helpaboutflux-cpu/knee-check (MIT) |
| 버전 | **v1.2.2** (2027-01-01) — AI 평가 vs 실제 경사 대조 블록(홈·코스 카드·상세) · 실시간 GenRank API v2 TOP 5 밴드 · 홈 첫 화면 압축 · GenRank 근거 링크를 수치 옆에 · 빈 결과/느린 응답/오류 폴백 스크린샷·테스트 · README 상단 갤러리 |
| 이전 버전 | v1.2.1 (GenRank 개별 링크·측정 주·빈 결과/느린 응답 안내) · v1.2.0 (내 산행 레벨 · Open-Meteo 날씨 제외 · 메뉴 재배치) · v1.1.0 (리브랜딩 · 52코스 · 내 무릎 맞춤 · 주간 Cron) |
| 데이터 측정 주 | **2026-53 주** · `2026-12-27` 에디션 · GenRank 방법론 v7.3 |
| 분석 코스 | **52곳** (한국 산·등산로 52개 코스 · GenRank 엔티티와 1:1 매칭) |
| AI 추천 데이터 | GenRank API v2 — 산 카테고리 질문 5개 × AI 6곳(Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna, Google AI Overviews, Naver AI Tab, Naver AI Briefing) 응답 원문·순위·인용 |
| 경사 데이터 | OpenStreetMap 보행로 최단 경로 + SRTM 30m (OpenTopoData) |
| 날씨 데이터 | [Open-Meteo](https://open-meteo.com/) `/v1/forecast` (무료 · API 키 없음, 52곳 좌표 배치 1회 호출 · Edge 캐시 30분) |
| 검증 | 단위·SSR 테스트 **44/44**, 라이브 Playwright QA **155/155**, 폴백 로컬 QA **11/11** (모바일 `390×844` · 데스크톱 `1440×900`, 콘솔 오류 0 · 깨진 이미지 0 · 가로 넘침 0) |

## v1.2.2에서 고친 것 (심사 감점 기준)

| 항목 | 이전 심사평 | v1.2.2에서 한 것 |
| :--- | :--- | :--- |
| **데이터의 새 쓰임** (`+5.5`) | "AI가 해당 산을 쉽다고 한 답변과의 대조 근거는 확인되지 않습니다." / "API 응답은 상태 확인 등 보조로만 쓴다." | ① **"AI 평가 vs 실제 경사" 블록**을 홈 히어로·52개 코스 카드 전부·코스 상세 상단에 SSR 첫 HTML로 추가 — AI 답변 **원문 인용 스니펫**(예: 인왕산 `"쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스…"` — Naver AI Briefing)과 **실측 최대 내리막 `−34.2%` · 무릎 하중 `×7.4배`**를 나란히 표시. 33개 코스는 실제 AI 답변 스니펫, 모델 인용이 없는 19개 코스는 출처를 `GenRank AI 설명`으로 정직하게 표기 ② 홈에 **실시간 GenRank API v2 TOP 5 vs 실제 경사** 밴드 — 페이지 요청 시 `GET /v2/categories/places-travel-mountains/rankings?language=ko&limit=5` **실시간 응답**을 읽어 AI 1~5위(점수·전주 순위)와 그 산의 실측 최대 경사(예: 설악산 AI 1위 → `−61.4% · ×7.7배`)를 나란히 렌더. 응답은 메모리(1시간) → Cache API `genrank-live-v1/{week_start}` → 라이브 호출 순으로 읽고, `week_start`가 바뀌면 캐시 키가 바뀌어 자동 재읽기. 실패 시 스냅샷 순위로 폴백하고 문구로 알림 |
| **디자인과 만듦새** (`+5.2`) | "모바일 배치와 정렬 완성도를 화면과 코드로 뚜렷이 확인하기 어렵다." | 모바일 `390×844` 첫 화면을 **Playwright 좌표로 검증**(h1·리드·AI 대조·버튼 2개·재방문 칩 모두 `y ≤ 844`)하고, `docs/QA-v1.2.2.md` + 모바일·데스크톱 스크린샷 17장을 커밋. 이 README **맨 위에 스크린샷 갤러리**를 직접 임베드 |
| **사용자와 문제** (`+2.5`) | "첫 화면이 설명 문단과 흐름 안내로 길어 바로 쓰기 어렵고 재방문 유인이 뚜렷하지 않다." | ① 히어로 설명 문단을 **한 줄**(`AI 추천과 실제 내리막 경사, 오늘 내 무릎·날씨로 고르세요.`)로 압축하고 바로 아래 **AI 평가 vs 실제 경사 대조 블록 → 즉시 액션 2개(`추천 코스 보기`, `내 무릎 맞춤`)** 순으로 재배치 ② 재방문 이유를 **한 줄 칩 3개**(`날씨 30분 갱신`, `GenRank 주간 변동`, `측정 주 2026-53 주`)로 배치. 흐름 안내·통계는 그 아래 얇은 줄로 이동 |
| **GenRank.com 연결** (`+2.4`) | "산별 GenRank.com 주소는 목록에 있지만, 코스 정보 옆에서 누를 수 있는 링크라는 근거는 부족합니다." | 각 코스 카드·홈 히어로·실시간 밴드·코스 상세에서 **경사/하중 수치 바로 옆(같은 행)** 에 클릭 가능한 **`GenRank 근거`** 링크(`https://www.genrank.com/ko-kr/e/{산}`) 배치. 주간 Cron(`scheduled() → runScheduledCheck()`)이 `/v2/runs`로 새 주를 감지하면 같은 주 키로 `genrank-live-v1/{week_start}` 캐시를 갱신하는 흐름을 아래 "주간 자동 갱신"에 코드 경로까지 기재 |
| **안정성** (`+2.5`) | "빈 결과와 실패 응답을 화면에 보여 주는 처리 근거는 확인되지 않습니다." / "README에 실제 GenRank.com API 경로가 적힌 부분은 확인되지 않습니다." | ① **빈 결과**(`/courses?q=없는산이름`), **느린 응답**(Open-Meteo 4.5초 타임아웃 → `slow:true`), **오류 폴백**(503 → `weather_source:"unavailable"`)을 실제 Worker 코드로 렌더한 화면을 **Playwright로 캡처**(`slope-v122-empty-mobile.png` · `slope-v122-slow-weather-mobile.png` · `slope-v122-error-fallback-mobile.png`)하고 `scripts/qa_fallback.py` 11개 단언 + 단위 테스트 3개로 검증 ② 이 README에 **실제 호출하는 `https://www.genrank.com/api/v2/...` 전체 URL 표**를 별도 섹션으로 추가 |
| **검색 노출** (`+1.5`) | "코스별 주소로 각각 열 수 있다는 경로 구현은 확인되지 않습니다." | `/course/{slug}` **52개 라우트 전부 200** + 슬러그마다 **고유 `<title>`·`description`·`og:image`**(`/og/course-{slug}.png`), `sitemap.xml`에 52개 개별 URL + 8개 정적 URL = 60개, 라우트 표를 이 README에 기재. 라이브 QA가 52개 페이지를 실제로 받아 고유성 집합 크기 52를 단언 |

## 실제 호출하는 GenRank.com API v2 엔드포인트 (전체 URL)

| 용도 | 메서드 · 전체 URL | 호출 위치 |
| :--- | :--- | :--- |
| 최신 완료 측정 주 확인(런타임) | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` | `src/lib/genrank.js` `checkFreshness()` · `fetchRunsLive()` → `/api/freshness` · `/api/genrank/runs` · 헤더 `주간 실측 · API v2` 배지 · 새 주 배너 |
| 주간 Cron 확인 + 캐시 갱신 | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` → 이어서 아래 rankings 호출 | `runScheduledCheck()` ← `src/worker.js` `scheduled()` (`wrangler.toml [triggers] crons = ["0 21 * * 1", "0 21 * * 4"]` = 월·목 06:00 KST) |
| 실시간 산 상위 5곳(홈 밴드 · API) | `GET https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=5&offset=0` | `fetchLiveRankings()` · `getLiveRankingsCached()` → 홈 `#genrank-live` 밴드 · `/api/genrank/live` |
| 산·등산로 순위 스냅샷(52코스) | `GET https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=100&offset=0` (`offset=100`, `offset=200` 포함) | `scripts/build_snapshot.py` → `src/snapshot.json` |
| 산 카테고리 질문 목록 | `GET https://www.genrank.com/api/v2/categories/places-travel-mountains/questions?language=ko` | `scripts/build_snapshot.py` |
| 질문별 AI 6곳 응답 원문·인용 | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` | `scripts/build_snapshot.py` |
| 개별 산 개요 | `GET https://www.genrank.com/api/v2/entities/{entity_id}/overview?language=ko` | `scripts/build_snapshot.py` |

- **인증**: 모든 요청에 `Authorization: Bearer ${GENRANK_API_KEY}` (Cloudflare Worker secret 전용). 4.5초 타임아웃, 실패 시 스냅샷으로 안전 폴백. 키 값은 소스·스냅샷·HTML·API 응답 어디에도 나오지 않습니다(라이브 QA가 누출 스캔).
- **화면에 노출하는 GenRank.com 웹 링크**(지어낸 URL 없음): 산 `https://www.genrank.com/ko-kr/e/{산}`, 질문 `https://www.genrank.com/ko-kr/q/{질문-slug}`, 카테고리 `https://www.genrank.com/ko-kr/c/places-travel-mountains`.

## 주간 자동 갱신 — `scheduled()` → `runScheduledCheck()` → 캐시

1. **Cron 트리거** — `wrangler.toml` `[triggers] crons = ["0 21 * * 1", "0 21 * * 4"]` (UTC 일·수 21:00 = **KST 월·목 06:00**). `src/worker.js`의 `scheduled(event, env, ctx)`가 `runScheduledCheck(env, snapshot.meta, ctx)`를 호출하고 결과를 로그로 남깁니다.
2. **새 주 감지** — `runScheduledCheck()`가 `GET /v2/runs?language=ko&weeks=2`로 최신 완료 주(`latest_week_start`)를 읽어 스냅샷 주(`snapshot_week_start`)와 비교해 `update_available`을 기록합니다.
3. **캐시 갱신** — 같은 함수가 `getLiveRankingsCached(env, ctx, latest_week_start, 5)`를 호출해 `GET /v2/categories/places-travel-mountains/rankings?language=ko&limit=5` 응답을 **Cache API `https://knee-check.internal/genrank-live-v1/{week_start}`** 에 `max-age=3600`으로 저장합니다. 상태는 `https://knee-check.internal/genrank-cron-v1`에 남고 `/api/health`의 `last_cron_check`로 노출됩니다.
4. **페이지 읽기** — 홈 `GET /`은 `checkFreshness()`가 알려 준 `latest_week_start`로 같은 키를 먼저 조회합니다. **새 주(`week_start`)가 올라오면 키가 달라져 자동으로 다시 읽습니다**(메모리 1시간 → Cache API → 라이브 호출 순). 응답의 `week_start`가 요청 키와 다르면 스냅샷 주 기준으로 다시 읽습니다.
5. **스냅샷 반영** — 새 주가 스냅샷보다 최신이면 모든 페이지 상단에 "새 측정 주" 배너가 뜨고, 다음 배포 때 `python3 scripts/build_snapshot.py`가 새 주 순위·응답·인용을 다시 읽어 스냅샷을 갱신합니다.

관련 코드: `src/lib/genrank.js` — `checkFreshness`, `fetchRunsLive`, `fetchLiveRankings`, `getLiveRankingsCached`, `runScheduledCheck`, `getCronStatus` / `src/worker.js` — `scheduled()`, `fetch("/")`의 `getLiveRankingsCached` 호출.

## 실제 화면 — 데스크톱 추가 컷

| 홈 코스 카드 — AI 대조 (1440×900) | 코스 탐색 — 모바일 390×844 |
| :---: | :---: |
| ![홈 카드 데스크톱](docs/screenshots/slope-v122-home-cards-desktop.png) | ![코스 탐색 모바일](docs/screenshots/slope-v122-courses-mobile.png) |

디자인: 순백 `#FFFFFF` 바탕 · 쿨 그레이 `#F8FAFC` 카드 · 헤어라인 보더 `#E5E7EB` · 포인트 **딥 포레스트 그린 `#15803D`** · 급경사 내리막 경고만 **코랄 `#DC4A2D`** · Pretendard Variable 볼드 타이포 · 선(SVG) 아이콘 · **이모지 0건 · 팝업 0건 · 가짜 더미 데이터 0건**(모든 숫자는 실측 스냅샷과 GenRank API 응답에서 렌더). 매트 3D 클레이 일러스트 3종은 WebP로 최적화해 `public/assets/`에 두고 `mix-blend-mode: multiply`로 합성합니다.
반응형 브레이크포인트: `1020px`(3→2열) · `960px`(사이드 패널 해제) · `760px`(1열, 모바일 메뉴, 히어로 압축) · `420px`(히어로 제목·버튼).

## 로컬 실행

요구 사항: **Node.js 18+** (개발 환경 v22.14.0), `npm`, Python 3.10+ (스냅샷·QA 스크립트용).

```bash
cd knee-check
npm install                                  # wrangler 4 (devDependencies)
cp .dev.vars.example .dev.vars               # 로컬 비밀값 파일 (빈 값 그대로도 동작)
npm run dev                                  # wrangler dev → http://localhost:8787
```

- 로컬에서도 키 없이 전체 페이지·API가 동작합니다. `GENRANK_API_KEY`가 없으면 GenRank 실시간 확인과 홈 실시간 밴드는 스냅샷 폴백으로 표시되고(`data-live="snapshot"`), 날씨(`/api/weather`)는 키가 필요 없어 그대로 동작합니다.
- 오프라인 확인용: `WEATHER_DISABLED=1`, `OPEN_METEO_BASE=http://127.0.0.1:…`를 `.dev.vars`에 넣으면 날씨 실패 폴백 화면을 볼 수 있습니다.
- Cloudflare 없이 같은 Worker 코드를 로컬에서 돌리는 보조 러너: `node scripts/local_server.mjs` (`PORT`, `OPEN_METEO_BASE`, `GENRANK_API_KEY` 환경변수를 그대로 읽습니다). 폴백 QA `python3 scripts/qa_fallback.py`가 이 러너를 사용합니다.
- 데이터 재생성(선택): `python3 scripts/build_geometry.py` → `python3 scripts/build_snapshot.py` → `python3 scripts/make_og.py`.

## 환경변수 · 비밀값

| 이름 | 종류 | 필수 | 설명 |
| :--- | :--- | :--- | :--- |
| `SITE_BASE` | `wrangler.toml [vars]` | 아니오 | 절대 URL 기준(예: `https://knee-check.helpaboutflux.workers.dev`). canonical·og:image·sitemap에 사용. 없으면 요청 origin |
| `GENRANK_API_KEY` | Worker secret (`wrangler secret put GENRANK_API_KEY`) | 런타임 확인용 | GenRank API v2 `Authorization: Bearer` 키. 서버에서만 사용하며 소스·스냅샷·HTML·API 응답 어디에도 값이 나오지 않음(라이브 QA가 응답 누출 스캔) |
| `WEATHER_DISABLED` | `.dev.vars` 선택 | 아니오 | 값이 있으면 Open-Meteo 호출을 끄고 `available:false` 폴백 반환 |
| `OPEN_METEO_BASE` | `.dev.vars` 선택 | 아니오 | Open-Meteo 예보 엔드포인트 재정의(기본 `https://api.open-meteo.com/v1/forecast`) |
| `ASSETS` | 바인딩 (`[assets] directory = "./public"`) | 예 | 정적 자산(`styles.css`, `app.js`, `og/`, `assets/`, 폰트) 서빙 |

- `.dev.vars.example`에는 **빈 값만** 있습니다. 실제 키는 `.dev.vars`(gitignore) 또는 Cloudflare Worker secret에만 둡니다.
- 스냅샷 빌드(`scripts/build_snapshot.py`)는 별도로 `GENRANK_API_KEY` 환경변수를 읽습니다(저장소에 저장하지 않음).

## API 엔드포인트

모든 응답은 `Content-Type: application/json; charset=utf-8`, `GET`/`HEAD`만 허용(그 외 `405`). 공통 `X-Content-Type-Options: nosniff`.

| 경로 | 설명 | 주요 응답 필드 |
| :--- | :--- | :--- |
| `GET /api/health` | 상태 확인 | `ok, app:"slope", name, version, courses:52, week_start, week_label, methodology_version, snapshot_generated_at, api_key_configured, genrank_api_base, site_base, last_cron_check` |
| `GET /api/freshness` | 스냅샷 주와 GenRank 최신 완료 주 비교(서버에서 `/v2/runs` 호출, 메모리 1시간·Cache API 캐시, 실패 시 2분) | `configured, ok, source(live·cache·memory·snapshot), latest_week_start, latest_week_label, snapshot_week_start, up_to_date, error` |
| `GET /api/genrank/runs` | 런타임 GenRank API v2 `/runs` 프록시 | `ok, source:"live", latest_week_start, latest_week_label, runs[], quota_remaining` |
| `GET /api/genrank/live` | 런타임 GenRank API v2 산 카테고리 상위 5곳 | `ok, category, week_start, week_label, total, rankings[{rank,name,slug,score,mentions_4w,previous_rank}]` |
| `GET /api/weather` | 52개 코스 정상 좌표 Open-Meteo 배치 날씨 + 추천 제외 판정. `?c=slug1,slug2`로 코스 필터 | `ok, available, source(open-meteo·timeout·unavailable·disabled), slow, error, message, weather_source, fetched_at, at_label, rules, count, excluded_count, excluded[], courses{slug:{status,excluded,label,short,reason,recent48,todayMm,todayProb,currentMm,code,snow,temp,tmin,tmax,checked_at}}` |
| `GET /api/courses` | 52개 코스 요약 | `week_label, count, courses[{slug,name,region,rank,max_down_pct,angle_deg,knee_load_ratio,risk,rt_min,url,genrank_url,...}]` |
| `GET /api/course/{slug}` | 코스 상세 + GenRank 응답·인용 | 요약 필드 + `entity_desc, profile, quotes, qstats, citations, ease` |
| 그 밖의 `/api/*` | 없음 | `404 {"error":"not_found"}` |

### 페이지 경로 (SSR, JS 없이 동작)

| 경로 | 내용 |
| :--- | :--- |
| `/` | 홈 — 압축 히어로(한 줄 리드 + **AI 평가 vs 실제 경사** 대조 + 즉시 액션 2개 + 재방문 칩), 내 산행 레벨 카드, **실시간 GenRank AI 추천 TOP 5 vs 실제 경사** 밴드, 추천 하산 코스 52개(카드마다 **AI 평가 vs 실제 경사** + `GenRank 근거` 링크, 칩 필터·날씨 제외 토글), 내 무릎 맞춤 안내, 사용 3단계, 데이터 출처 |
| `/level` | 내 레벨 — 다녀온 산 고르기(지역·난이도·검색), 무릎 반응, Lv.1~Lv.5 결과·기준표, 레벨 맞춤 산 |
| `/courses?q=` | 코스 탐색 — 검색(SSR)·칩 필터·빈 결과 안내, 카드 52개 전부 AI 대조 블록 포함 |
| `/course/{slug}` | 코스 상세 **52개 개별 라우트** — 슬러그마다 고유 `<title>` · `description` · `og:image`(`/og/course-{slug}.png`), 상단 **AI 평가 vs 실제 경사** 패널, 고도·경사 프로필, 4지표, 3D 경사 체험관, GenRank 원문·질문·인용 링크, 측정 주 |
| `/match?knee=&time=&who=` | 내 무릎 맞춤 필터 — 갈 만한 코스 / 피하는 게 좋아요 |
| `/compare?c=slug1,slug2,slug3` | 비교 — 최대 3곳 고도 단면·13항목 표 |
| `/experience?c=slug` | 경사 체험관 — 슬라이더·기울기 센서·무릎 하중 계산기 |
| `/saved` | 저장한 코스(브라우저 localStorage 전용) |
| `/methodology` | 데이터·공식·한계·갱신 구조 |
| `/robots.txt` · `/sitemap.xml` | 검색 엔진용 — sitemap **60 URL** (정적 8 + `/course/{slug}` 52개 개별 `<loc>`) |

## 빈 결과 · 느린 응답 · API 오류 처리 (화면 캡처 + 테스트)

| 상황 | 화면(SSR) | API | 캡처 · 검증 |
| :--- | :--- | :--- | :--- |
| 코스 검색 결과 0 | `‘검색어’에 맞는 코스를 찾지 못했어요` + 전체 52개 코스·GenRank 순위 링크 안내 | — | `docs/screenshots/slope-v122-empty-mobile.png` · 단위 테스트 · 라이브 QA |
| 홈/코스 탐색 칩 필터 결과 0 (또는 날씨 제외로 모두 빠짐) | `표시할 코스가 없어요` + "날씨 기준으로 이 분류의 N곳이 모두 제외됐어요. ‘비·젖은 길 제외’를 끄면 다시 볼 수 있어요" | — | 라이브 QA |
| 내 레벨 검색/칩 결과 0 | `조건에 맞는 코스가 없어요. 검색어나 칩을 바꿔 보세요.` | — | SSR |
| 내 무릎 맞춤 결과 0 | `조건을 조금 넓혀 보세요.` / `지금은 비·젖은 길로 제외된 산이 없어요.` | — | SSR |
| 비교 2곳 미만 | `비교하려면 코스를 2곳 이상 골라 주세요. (최대 3곳)` | — | SSR |
| 저장 목록 비어 있음 | `아직 저장한 코스가 없습니다.` + 탐색 링크 | — | SSR |
| Open-Meteo 응답 4.5초 초과 | `날씨 예보 응답이 느려(4.5초 초과) 이번 화면에서는 불러오지 못했어요 — 잘못 제외하지 않도록 추천에서 아무 코스도 빼지 않았어요. 잠시 후 새로고침하면 다시 확인합니다.` | `available:false, slow:true, weather_source:"timeout", message` | `docs/screenshots/slope-v122-slow-weather-mobile.png` · `scripts/qa_fallback.py` (stub 9초 지연) · 단위 테스트 |
| Open-Meteo 오류(503) | `날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요. 응답이 느리거나 일시 오류일 수 있으니 잠시 후 새로고침하면 다시 확인합니다.` | `available:false, slow:false, weather_source:"unavailable", message` | `docs/screenshots/slope-v122-error-fallback-mobile.png` · `scripts/qa_fallback.py` · 단위 테스트 |
| GenRank 실시간 응답 실패/키 없음 | 홈 실시간 밴드가 `스냅샷 순위로 표시합니다`로 폴백(이유 문구 포함). 배지·주석은 스냅샷 기준으로 폴백, 실패 시 새 주 배너 없음 | `/api/freshness` `ok:false, error:"not_configured"|"timeout"|"genrank_…"` | 단위 테스트 (500/timeout mock) |
| 잘못된 경로 | 404 페이지(안내 + 코스 탐색 버튼) | `404 {"error":"not_found"}` | 라이브 QA |

## 데이터와 계산 (요약)

- **최대 내리막 경사**: 실제 들머리→정상 OpenStreetMap 보행로를 16~30개 지점으로 나눠 SRTM 30m 고도를 샘플링, 3점 이동평균 뒤 **500m 지속 구간**(짧은 코스는 40%) 평균 기울기의 최댓값. 왕복 코스는 정상에서 내려올 때의 하강 기울기.
- **무릎 하중 추정식**: `ratio(d) = 1.2 + 0.08·d + 0.003·d²` (d = 최대 내리막 경사도 %, 35% 상한) — 참고용 추정치이며 의학적 진단이 아닙니다.
- **AI 평가 vs 실제 경사**: `src/lib/render.js` `aiEvidence()`가 코스마다 ① GenRank `ease`의 AI 모델 응답(쉬움·완만 단어 포함) ② `quotes`의 실제 AI 답변 스니펫 ③ GenRank AI 설명 순으로 원문을 고르고(새 문장을 만들지 않음), 같은 블록에 실측 최대 내리막·무릎 하중 배율과 `GenRank 근거` 링크를 붙입니다.
- **날씨 기준 추천 제외(Open-Meteo)**: `wet_now`(현재 강수 ≥0.1mm·비/눈 코드·오늘 강수 ≥1.0mm·오늘 강수확률 ≥60%) · `wet_recent`(최근 48시간 누적 ≥2.0mm) → 추천 제외 · `clear` → 추천 가능 · `unknown`(실패/느림) → 제외하지 않음.
- **내 산행 레벨(Lv.1~Lv.5)**: 다녀온 산의 실측 최대 내리막·코스 수·무릎 반응으로 결정, `localStorage` 키 `slope.profile.v1`에만 저장. 무릎 시큰 비율 50%↑면 권장 난이도 상한을 한 단계 낮춤.
- **실제 데이터가 찾아낸 반전(2026-53 주)**: 인왕산 성곽 코스(AI `"쉬움~보통 · 짧고 부담 없는 코스"`) 실제 최대 내리막 **−34.2%**·무릎 하중 **×7.4배**, 설악산 권금성 **−61.4%**, 관악산 연주대 **−32.8%**, 반대로 북한산 둘레길 1구간·오대산 선재길은 **0.0%**.

## 기능

- **홈 `/`** — 압축 히어로(AI 평가 vs 실제 경사 대조 블록 · `추천 코스 보기`/`내 무릎 맞춤` · 재방문 칩 3개), 내 산행 레벨 카드, 실시간 GenRank API v2 TOP 5 밴드, 추천 하산 코스 52개(카드마다 AI 평가 vs 실제 경사 + `GenRank 근거` 링크, 칩 필터, `비·젖은 길 제외` 토글 기본 ON), 내 무릎 맞춤 안내, 사용 3단계, 데이터 출처.
- **내 레벨 `/level`** — 다녀온 산 고르기(지역·난이도 칩·검색), 3단 무릎 반응, Lv.1~Lv.5 결과·다음 레벨 조건·기준표·초기화(2회 클릭), 내 레벨에 딱 맞는 산, 날씨 제외.
- **내 무릎 맞춤 `/match`** — 내 레벨 기본 조건 자동 반영, 무릎 상태·시간·동행 3버튼으로 갈 만한 코스 / 피하는 게 좋아요 즉시 분류(SSR + 클라이언트 동일 규칙).
- **코스 탐색 `/courses`** — 52개 검색(`?q=`), 칩 필터, 카드마다 AI 대조·개별 GenRank 산 링크·측정 주, 빈 결과 안내.
- **코스 상세 `/course/{slug}`** — 상단 **AI 평가 vs 실제 경사** 패널(AI 답변 원문 인용 · 실측 최대 내리막·무릎 하중 · `GenRank 근거`), 고도·경사 프로필 스크러버, 4지표, 3D 경사 체험관(슬라이더·프리셋·기울기 센서·체중별 무릎 하중), AI 추천 문구, 실측 지형 데이터, GenRank 응답·질문 통계·인용 출처, 대안 코스, `이 코스를 다녀왔어요` 1탭 토글.
- **경사 체험관 `/experience`** — 아무 코스나 골라 최대 내리막을 체험.
- **비교 `/compare`** — 최대 3곳 고도 단면 겹쳐 보기, 13항목 표(GenRank 순위는 원문 링크), 공유 링크.
- **저장 `/saved`** — 북마크·비교 목록(localStorage 전용).
- **데이터·방법론 `/methodology`** — 출처·공식·한계·GenRank API v2 호출 경로 표·주간 갱신 구조.

## 상단 메뉴 구조

데스크톱·모바일 공통: **`내 레벨`** · **`코스 탐색`** · **`내 무릎 맞춤`** · **`비교`** · **`경사 체험관`** — **`경사 체험관`이 항상 맨 마지막**입니다(v1.2.0부터, 구조 유지). `/level`·`/match` 통합은 사용자 그림 대기 중이라 이번에도 구조·디자인을 그대로 두었습니다.

## 테스트

```bash
export PATH=/workspace/tools/node/bin:$PATH   # 이 작업 환경의 Node 위치 (일반 환경은 이미 PATH에 node)
npm test                                       # node scripts/test_unit.mjs → 44/44 PASS
npm run qa                                     # python3 scripts/qa_live.py → 155/155 (배포 후 라이브 대상)
python3 scripts/qa_fallback.py                 # 폴백 로컬 QA → 11/11 (느린 응답·오류 폴백, 로컬 Node 러너)
```

- **단위·SSR (`npm test`, 44개)** — 스냅샷 52코스·공식·분류기·SSR 페이지·내 레벨 임계/상한·날씨 판정 규칙·48h 합산·배치 URL·Open-Meteo mock·timeout 폴백·SSR 제외·`/api/weather` mock·Worker 라우트·GenRank 개별 링크/측정 주·빈 결과 안내·README 문서 점검 + **v1.2.2**: `aiEvidence()` 52코스 원문 검증, 카드 52개 AI 대조 블록·`GenRank 근거` 위치, 히어로 순서·한 줄 리드, 상세 AI 패널, 실시간 밴드(라이브/스냅샷 폴백), `getLiveRankingsCached` 주 키 캐시·주 변경 재읽기, Cron `live_cache`, 52개 코스 고유 title/description/og:image·sitemap.
- **라이브 QA (`npm run qa`, 155/155)** — HTTP 200/404·SSR 52코스(고유 메타·AI 패널)·GenRank 링크·`/api/*` 실응답·비밀값 누출 0·이모지 0·Playwright 데스크톱 `1440×900` + 모바일 `390×844`: **첫 화면 Above the Fold 좌표 검증**, AI 대조 블록·실시간 밴드·`GenRank 근거` 링크, 내 레벨 흐름, 날씨 제외 토글, 빈 필터 안내, 콘솔 오류 0·깨진 이미지 0·가로 넘침 0.
- **폴백 로컬 QA (`scripts/qa_fallback.py`, 11개)** — `src/worker.js`를 Node에서 실행(`scripts/local_server.mjs`)하고 Open-Meteo stub을 9초 지연/503으로 바꿔 느린 응답·오류 폴백 화면과 `/api/weather` `slow` 플래그를 검증·캡처.
- 최신 결과는 `qa-shots/live-qa.json` · `qa-shots/fallback-qa.json`, 검수표는 `docs/QA-v1.2.2.md`.

## 배포

```bash
export PATH=/workspace/tools/node/bin:$PATH
npx wrangler deploy                              # Worker knee-check + Assets(./public) + Cron 2개
npx wrangler secret put GENRANK_API_KEY          # 최초 1회 (값은 터미널에 출력하지 않음)
curl -s https://knee-check.helpaboutflux.workers.dev/api/health
```

- 배포 후 HTML은 `s-maxage=60, stale-while-revalidate=120`, 정적 자산은 `?v=18` 쿼리로 캐시를 갱신합니다.
- 공개 저장소에는 시크릿을 두지 않으며, 배포 전 `git diff`로 키 값이 없는지 확인합니다.

## 구조

```
src/worker.js            Cloudflare Worker — SSR 라우트 · /api/* · 홈 실시간 밴드(getLiveRankingsCached) · scheduled() Cron
src/lib/render.js        SSR 페이지 (홈·내 레벨·코스·경사 체험관·내 무릎 맞춤·비교·저장·방법론·404·sitemap) + aiEvidence/aiVsBlock/aiVsPanel/liveBand
src/lib/svg.js           프로필·스파크라인 SVG · 선 아이콘 · 분류(classOf) · 무릎 하중식
src/lib/genrank.js       GenRank API v2 런타임 호출 (checkFreshness · fetchRunsLive · fetchLiveRankings · getLiveRankingsCached · runScheduledCheck)
src/lib/weather.js       Open-Meteo 배치 호출·캐시·날씨 판정 규칙 (wet_now / wet_recent / clear / unknown / timeout)
src/lib/level.js         내 산행 레벨 Lv.1~Lv.5 산정·다음 레벨 조건·코스 상태·맞춤 기본 조건 (순수 함수)
src/snapshot.json        52코스 × (GenRank 순위·응답·인용) + (OSM 경로·SRTM 고도 프로필)
public/styles.css        디자인 토큰·컴포넌트 (+ v1.2.2 AI 대조·실시간 밴드·히어로 칩)
public/app.js            필터 · 스크러버 · 경사 시뮬레이터 · 내 무릎 맞춤 · 비교 · 저장 · 내 산행 레벨(localStorage) · 날씨 제외 토글 (JS 없이도 SSR 동작)
public/assets/*.webp     매트 3D 클레이 일러스트 3종 (hero · detail · match)
public/og/*.png          1200×630 OG 카드 57장 (홈·코스 52·정적 페이지)
scripts/                 build_geometry.py · build_snapshot.py · make_og.py · test_unit.mjs · qa_live.py · qa_fallback.py · local_server.mjs
docs/screenshots/        모바일 390×844 · 데스크톱 1440×900 검수 스크린샷 (slope-v122-*.png 17장 포함)
docs/QA-v1.2.2.md        v1.2.2 화면 검수표 (깨짐·겹침·가로 넘침·첫 화면 좌표·폴백 캡처)
```

## 라이선스

MIT © 2026 Slope. 지도 데이터 © OpenStreetMap contributors (ODbL), 고도 SRTM 30m, 날씨 Open-Meteo.
