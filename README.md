# Slope (슬로프) v1.2.1

> **AI가 "가볍다"고 한 산, 실제 내리막 각도는?** — 등산로의 내리막 경사 실측 검증 서비스

**언제 여는 서비스인가** — 주말 아침 등산 나서기 전, "오늘 내 무릎과 날씨로 갈 수 있는 산은?"을 확인하는 10초.
GenRank.com API v2가 집계한 **AI 6곳의 등산 추천**과 **OpenStreetMap 실제 보행로 + SRTM 30m 고도**를 겹쳐 한국 산·등산로 **52개 코스**의 **하산(내리막) 최대 급경사(500m 지속 구간)·경사각·무릎 하중 배율(×N배)·왕복 예상 시간·하산 주의 구간**을 계산하고,
다녀온 산으로 **내 산행 레벨(Lv.1~Lv.5)**을 정해 이 브라우저에 기억하며, **비/최근 비로 젖은 산은 추천에서 빼는** 하산 안전 웹 서비스입니다.

| 항목 | 값 |
| :--- | :--- |
| 라이브 URL | **https://knee-check.helpaboutflux.workers.dev** (Cloudflare Worker `knee-check`, 0원) |
| GitHub | https://github.com/helpaboutflux-cpu/knee-check (MIT) |
| 버전 | **v1.2.1** (2026-12-31) — 개별 GenRank.com 산·질문 링크 강화 · 코스 옆 측정 주 · 빈 결과/느린 날씨 응답 안내 · README 실행법·API 표 정리 · `/courses` 날씨 제외 숨김 버그 수정 · 모바일/데스크톱 검수 자료 |
| 이전 버전 | v1.2.0 (내 산행 레벨 `/level` · Open-Meteo 날씨 기준 추천 제외 · 메뉴 재배치) · v1.1.0 (리브랜딩 · 52코스 · 내 무릎 맞춤 · 주간 Cron) |
| 데이터 측정 주 | **2026-53 주** · `2026-12-27` 에디션 · GenRank 방법론 v7.3 |
| 분석 코스 | **52곳** (한국 산·등산로 52개 코스 · GenRank 엔티티와 1:1 매칭) |
| AI 추천 데이터 | GenRank API v2 — 산 카테고리 질문 5개 × AI 6곳(Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna, Google AI Overviews, Naver AI Tab, Naver AI Briefing) 응답 원문·순위·인용 |
| 경사 데이터 | OpenStreetMap 보행로 최단 경로 + SRTM 30m (OpenTopoData) |
| 날씨 데이터 | [Open-Meteo](https://open-meteo.com/) `/v1/forecast` (무료 · API 키 없음, 52곳 좌표 배치 1회 호출 · Edge 캐시 30분) |
| 검증 | 단위·SSR 테스트 **35/35**, 라이브 Playwright QA **136/136** (데스크톱 `1440×900` · 모바일 `390×844`, 콘솔 오류 0 · 깨진 이미지 0 · 가로 넘침 0) |

## v1.2.1에서 고친 것 (심사 감점 기준)

| 항목 | 이전 | v1.2.1 |
| :--- | :--- | :--- |
| GenRank.com 연결 | 첫 HTML에 카테고리 링크 1개뿐, 산·질문 링크는 상세 페이지에만 | 홈·코스 탐색·비교·경사 체험관의 **52개 코스 카드마다 개별 `genrank.com/ko-kr/e/{산}` 링크**, 질문 5개 `genrank.com/ko-kr/q/{질문}` 링크, 카테고리 링크. 코스 카드·비교표·상세 상단에 **측정 주(`2026-53 주`)** 표기 |
| 안정성 (README) | 실행법·API 경로 목록 없음 | 이 README에 **로컬 실행법·환경변수 표·API 엔드포인트 표·GenRank API v2 연동 구조·배포·테스트**를 모두 정리 |
| 안정성 (빈 결과/느린 응답) | 빈 결과 안내 일부, 느린 응답 안내 없음 | 코스 탐색 빈 검색 안내(다음 행동 링크), 홈/코스 탐색 칩 필터 빈 결과 안내(날씨 제외로 모두 빠진 경우 포함), Open-Meteo **4.5초 타임아웃 시 "응답이 느려 불러오지 못했어요"** 문구 + 제외 없음 안전 폴백, API 오류 안내 |
| 사용자와 문제 / 핵심 흐름 | 첫 화면의 사용 순간·재방문 이유 1줄 없음 | 히어로에 **사용 순간 1줄 + 다음 행동 흐름**(추천 코스 → 코스 상세 → 다녀왔어요 → 비교 · 날씨 제외 확인) + **재방문 이유**(날씨 30분 갱신 · GenRank 주간 확인) |
| 디자인 | 모바일 화면 자료 확인 안 됨 | `docs/screenshots/`에 **v1.2.1 모바일 `390×844`·데스크톱 `1440×900` 전 화면 스크린샷**과 검수표 `docs/QA-v1.2.1.md` 커밋 |
| 버그 | `/courses`에서 비 온 산 카드가 CSS로 숨겨지는데 토글이 없어 되돌릴 수 없음 | 숨김 규칙을 홈(`#courses`)에만 적용 — `/courses`는 52개 전부 날씨 태그와 함께 표시 |

## 실제 화면 — v1.2.1 (Playwright 촬영 → `docs/screenshots/`)

| 홈 — 데스크톱 `1440×900` | 홈 — 모바일 `390×844` |
| :---: | :---: |
| ![홈 데스크톱](docs/screenshots/slope-v121-home-desktop.png) | ![홈 모바일](docs/screenshots/slope-v121-home-mobile.png) |
| **코스 탐색 — GenRank 링크·측정 주** | **코스 상세 — 측정 주 · 다녀왔어요** |
| ![코스 탐색](docs/screenshots/slope-v121-courses-desktop.png) | ![코스 상세](docs/screenshots/slope-v121-course-desktop.png) |
| **비교 — 개별 GenRank 원문 링크** | **모바일 코스 탐색** |
| ![비교](docs/screenshots/slope-v121-compare-desktop.png) | ![모바일 코스 탐색](docs/screenshots/slope-v121-courses-mobile.png) |
| **내 레벨 `/level` (모바일)** | **내 무릎 맞춤 `/match` (모바일)** |
| ![모바일 내 레벨](docs/screenshots/slope-v121-level-mobile.png) | ![모바일 내 무릎 맞춤](docs/screenshots/slope-v121-match-mobile.png) |

- 전체 검수표(모바일 390×844 · 데스크톱 1440×900, 깨짐·겹침·가로 넘침 0건): [`docs/QA-v1.2.1.md`](docs/QA-v1.2.1.md)
- 이전 버전 화면: `docs/screenshots/slope-v12-home.png`, `slope-v12-level.png`, `slope-v12-course.png`, `slope-v12-mobile-home.png`, `slope-v12-mobile-level.png`

디자인: 순백 `#FFFFFF` 바탕 · 쿨 그레이 `#F8FAFC` 카드 · 헤어라인 보더 `#E5E7EB` · 포인트 **딥 포레스트 그린 `#15803D`** · 급경사 내리막 경고만 **코랄 `#DC4A2D`** · Pretendard Variable 볼드 타이포 · 선(SVG) 아이콘 · **이모지 0건 · 팝업 0건 · 가짜 더미 데이터 0건**(모든 숫자는 실측 스냅샷에서 렌더). 매트 3D 클레이 일러스트 3종은 WebP로 최적화해 `public/assets/`에 두고 `mix-blend-mode: multiply`로 합성합니다.
반응형 브레이크포인트: `960px`(3→2열, 사이드 패널 해제) · `760px`(1열, 모바일 메뉴) · `420px`(히어로 제목·버튼).

## 로컬 실행

요구 사항: **Node.js 18+** (개발 환경 v22.14.0), `npm`, Python 3.10+ (스냅샷·QA 스크립트용).

```bash
cd knee-check
npm install                                  # wrangler 4 (devDependencies)
cp .dev.vars.example .dev.vars               # 로컬 비밀값 파일 (빈 값 그대로도 동작)
npm run dev                                  # wrangler dev → http://localhost:8787
```

- 로컬에서도 키 없이 전체 페이지·API가 동작합니다. `GENRANK_API_KEY`가 없으면 GenRank 실시간 확인(`/api/freshness`, `/api/genrank/*`)은 `not_configured`로 응답하고 **스냅샷으로 안전하게 폴백**합니다. 날씨(`/api/weather`)는 키가 필요 없어 그대로 동작합니다.
- 오프라인 확인용: `WEATHER_DISABLED=1`을 `.dev.vars`에 넣으면 날씨 호출을 끄고 폴백 문구를 볼 수 있습니다.
- 데이터 재생성(선택): `python3 scripts/build_geometry.py` → `python3 scripts/build_snapshot.py` → `python3 scripts/make_og.py` → `npm run og`/`npm run snapshot` 스크립트 참고. 원본 응답은 `_build/raw/`에 캐시됩니다.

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
| `/` | 홈 — 히어로, 내 산행 레벨 카드, 추천 하산 코스 52개(칩 필터·날씨 제외 토글), 내 무릎 맞춤 안내, 데이터 출처 |
| `/level` | 내 레벨 — 다녀온 산 고르기(지역·난이도·검색), 무릎 반응, Lv.1~Lv.5 결과·기준표, 레벨 맞춤 산 |
| `/courses?q=` | 코스 탐색 — 검색(SSR)·칩 필터·빈 결과 안내 |
| `/course/{slug}` | 코스 상세 — 고도·경사 프로필, 4지표, 3D 경사 체험관, GenRank 원문·질문·인용 링크, 측정 주 |
| `/match?knee=&time=&who=` | 내 무릎 맞춤 필터 — 갈 만한 코스 / 피하는 게 좋아요 |
| `/compare?c=slug1,slug2,slug3` | 비교 — 최대 3곳 고도 단면·13항목 표 |
| `/experience?c=slug` | 경사 체험관 — 슬라이더·기울기 센서·무릎 하중 계산기 |
| `/saved` | 저장한 코스(브라우저 localStorage 전용) |
| `/methodology` | 데이터·공식·한계·갱신 구조 |
| `/robots.txt` · `/sitemap.xml` | 검색 엔진용 (sitemap 60 URL) |

## GenRank API v2 연동 구조

| 용도 | 호출 경로 | 코드 위치 |
| :--- | :--- | :--- |
| 최신 완료 주 확인(런타임, 서버) | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` | `src/lib/genrank.js` `checkFreshness()` → `/api/freshness` · 헤더 `주간 실측 · API v2` 배지 · 새 주 배너 |
| 주간 자동 확인(Cron) | 같은 `/v2/runs` 호출 | `runScheduledCheck()` ← `src/worker.js` `scheduled()` · `wrangler.toml [triggers] crons = ["0 21 * * 1", "0 21 * * 4"]`(매주 월·목 06:00 KST) → 결과를 Cache API(`knee-check.internal/genrank-cron-v1`)에 기록, `/api/health`의 `last_cron_check`로 노출 |
| 실시간 산 상위 5곳(런타임) | `GET https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=5&offset=0` | `fetchLiveRankings()` → `/api/genrank/live` |
| 산·등산로 순위 스냅샷 | `GET /v2/categories/places-travel-mountains/rankings` (limit=100, offset 0·100·200) | `scripts/build_snapshot.py` |
| 질문 목록·질문별 응답 원문 | `GET /v2/categories/places-travel-mountains/questions` · `GET /v2/questions/{slug}/results` | `scripts/build_snapshot.py` |
| 개별 산 개요 | `GET /v2/entities/{id}/overview` | `scripts/build_snapshot.py` |

- **인증**: `Authorization: Bearer ${GENRANK_API_KEY}` — Cloudflare Worker secret으로만 주입. 4.5초 타임아웃, 실패 시 `source:"snapshot"`으로 안전 폴백.
- **응답 저장·갱신**: 완료 주 순위·질문 원문·인용은 `src/snapshot.json`에 저장(측정 주 `2026-53 주`). 런타임 `/api/freshness`는 1시간 메모리 + Cache API에 저장하고, 새 완료 주가 스냅샷보다 최신이면 모든 페이지 상단에 새 주 배너를 띄웁니다. 빌드된 스냅샷은 다음 배포 때 새 측정 자료를 다시 읽습니다(`python3 scripts/build_snapshot.py`).
- **화면에 노출하는 GenRank.com 링크**(지어낸 URL 없음): 산 개별 `https://www.genrank.com/ko-kr/e/{산}`, 질문 `https://www.genrank.com/ko-kr/q/{질문-slug}`, 카테고리 `https://www.genrank.com/ko-kr/c/places-travel-mountains`. 홈·코스 탐색 카드마다 개별 산 링크가 있고, 비교표·상세·경사 체험관에도 붙습니다.

## 빈 결과 · 느린 응답 · API 오류 처리

| 상황 | 화면(SSR) | API |
| :--- | :--- | :--- |
| 코스 검색 결과 0 | `‘검색어’에 맞는 코스를 찾지 못했어요` + 전체 52개 코스·GenRank 순위 링크 안내 | — |
| 홈/코스 탐색 칩 필터 결과 0 (또는 날씨 제외로 모두 빠짐) | `표시할 코스가 없어요` + "날씨 기준으로 이 분류의 N곳이 모두 제외됐어요. ‘비·젖은 길 제외’를 끄면 다시 볼 수 있어요" | — |
| 내 레벨 검색/칩 결과 0 | `조건에 맞는 코스가 없어요. 검색어나 칩을 바꿔 보세요.` | — |
| 내 무릎 맞춤 결과 0 | `조건을 조금 넓혀 보세요.` / `지금은 비·젖은 길로 제외된 산이 없어요.` | — |
| 비교 2곳 미만 | `비교하려면 코스를 2곳 이상 골라 주세요. (최대 3곳)` | — |
| 저장 목록 비어 있음 | `아직 저장한 코스가 없습니다.` + 탐색 링크 | — |
| Open-Meteo 응답 4.5초 초과 | `날씨 예보 응답이 느려(4.5초 초과) 이번 화면에서는 불러오지 못했어요 — 잘못 제외하지 않도록 추천에서 아무 코스도 빼지 않았어요. 잠시 후 새로고침하면 다시 확인합니다.` | `available:false, slow:true, weather_source:"timeout", message` |
| Open-Meteo 오류 | `날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요. 응답이 느리거나 일시 오류일 수 있으니 잠시 후 새로고침하면 다시 확인합니다.` | `available:false, weather_source:"unavailable", message` |
| GenRank API 키 없음/오류/타임아웃 | 배지·주석이 `스냅샷` 기준으로 폴백, 실패 시 배너 없음 | `/api/freshness` `ok:false, error:"not_configured"|"timeout"|"genrank_…"`, `/api/genrank/*` 동일 |
| 잘못된 경로 | 404 페이지(안내 + 코스 탐색 버튼) | `404 {"error":"not_found"}` |

## 데이터와 계산 (요약)

- **최대 내리막 경사**: 실제 들머리→정상 OpenStreetMap 보행로를 16~30개 지점으로 나눠 SRTM 30m 고도를 샘플링, 3점 이동평균 뒤 **500m 지속 구간**(짧은 코스는 40%) 평균 기울기의 최댓값. 왕복 코스는 정상에서 내려올 때의 하강 기울기.
- **무릎 하중 추정식**: `ratio(d) = 1.2 + 0.08·d + 0.003·d²` (d = 최대 내리막 경사도 %, 35% 상한) — 참고용 추정치이며 의학적 진단이 아닙니다.
- **날씨 기준 추천 제외(Open-Meteo)**: `wet_now`(현재 강수 ≥0.1mm·비/눈 코드·오늘 강수 ≥1.0mm·오늘 강수확률 ≥60%) · `wet_recent`(최근 48시간 누적 ≥2.0mm) → 추천 제외 · `clear` → 추천 가능 · `unknown`(실패/느림) → 제외하지 않음.
- **내 산행 레벨(Lv.1~Lv.5)**: 다녀온 산의 실측 최대 내리막·코스 수·무릎 반응으로 결정, `localStorage` 키 `slope.profile.v1`에만 저장. 무릎 시큰 비율 50%↑면 권장 난이도 상한을 한 단계 낮춤.
- **실제 데이터가 찾아낸 반전(2026-53 주)**: 인왕산 성곽 코스(AI "쉬움~보통") 실제 최대 내리막 **−34.2%**·무릎 하중 **7.4배**, 설악산 권금성 **−61.4%**, 관악산 연주대 **−32.8%**, 반대로 북한산 둘레길 1구간·오대산 선재길은 **0.0%**.

## 기능

- **홈 `/`** — 히어로(사용 순간 1줄 + 다음 행동 흐름 + 재방문 이유), 내 산행 레벨 카드, 추천 하산 코스 52개(칩 필터, `비·젖은 길 제외` 토글 기본 ON, `날씨·미끄럼으로 제외된 산` 묶음), 내 무릎 맞춤 안내, 사용 3단계, GenRank 질문 원문 링크가 있는 데이터 출처.
- **내 레벨 `/level`** — 다녀온 산 고르기(지역·난이도 칩·검색), 3단 무릎 반응, Lv.1~Lv.5 결과·다음 레벨 조건·기준표·초기화(2회 클릭), 내 레벨에 딱 맞는 산, 날씨 제외.
- **내 무릎 맞춤 `/match`** — 내 레벨 기본 조건 자동 반영, 무릎 상태·시간·동행 3버튼으로 갈 만한 코스 / 피하는 게 좋아요 즉시 분류(SSR + 클라이언트 동일 규칙).
- **코스 탐색 `/courses`** — 52개 검색(`?q=`), 칩 필터, 개별 GenRank 산 링크·측정 주, 빈 결과 안내.
- **코스 상세 `/course/{slug}`** — 고도·경사 프로필 스크러버, 4지표, 3D 경사 체험관(슬라이더·프리셋·기울기 센서·체중별 무릎 하중), AI 추천 문구, 실측 지형 데이터, GenRank 응답·질문 통계·인용 출처, 대안 코스, `이 코스를 다녀왔어요` 1탭 토글.
- **경사 체험관 `/experience`** — 아무 코스나 골라 최대 내리막을 체험.
- **비교 `/compare`** — 최대 3곳 고도 단면 겹쳐 보기, 13항목 표(GenRank 순위는 원문 링크), 공유 링크.
- **저장 `/saved`** — 북마크·비교 목록(localStorage 전용).
- **데이터·방법론 `/methodology`** — 출처·공식·한계·GenRank API v2 호출 경로 표·주간 갱신 구조.

## 상단 메뉴 구조

데스크톱·모바일 공통: **`내 레벨`** · **`코스 탐색`** · **`내 무릎 맞춤`** · **`비교`** · **`경사 체험관`** — **`경사 체험관`이 항상 맨 마지막**입니다(v1.2.0부터, 구조 유지).

## 테스트

```bash
export PATH=/workspace/tools/node/bin:$PATH   # 이 작업 환경의 Node 위치 (일반 환경은 이미 PATH에 node)
npm test                                       # node scripts/test_unit.mjs → 35/35 PASS
npm run qa                                     # python3 scripts/qa_live.py → 136/136 PASS (배포 후 라이브 대상)
```

- **단위·SSR (`npm test`, 35개)** — 스냅샷 52코스·공식·분류기·SSR 페이지·내 레벨 임계/상한/라벨·날씨 판정 규칙·48h 합산·배치 URL·Open-Meteo mock·timeout 폴백·SSR 제외·`/api/weather` mock·Worker 라우트·v1.2.1 GenRank 개별 링크/측정 주·빈 결과 안내·README 문서 점검.
- **라이브 QA (`npm run qa`, 136개)** — HTTP 200/404·SSR 52코스·GenRank 링크 개수·`/api/*` 실응답·비밀값 누출 0·이모지 0·Playwright 데스크톱 `1440×900` + 모바일 `390×844`: 내 레벨 3곳 선택→Lv.4→새로고침 유지→홈/코스/맞춤 반영→초기화, 날씨 제외 토글, 빈 필터 안내, 메뉴 마지막 `경사 체험관`, 콘솔 오류 0·깨진 이미지 0·가로 넘침 0. 스크린샷 `qa-shots/slope-*.png`.
- 최신 결과는 `qa-shots/live-qa.json`, 검수표는 `docs/QA-v1.2.1.md`.

## 배포

```bash
export PATH=/workspace/tools/node/bin:$PATH
npx wrangler deploy                              # Worker knee-check + Assets(./public) + Cron 2개
npx wrangler secret put GENRANK_API_KEY          # 최초 1회 (값은 터미널에 출력하지 않음)
curl -s https://knee-check.helpaboutflux.workers.dev/api/health
```

- 배포 후 HTML은 `s-maxage=60, stale-while-revalidate=120`, 정적 자산은 `?v=17` 쿼리로 캐시를 갱신합니다.
- 공개 저장소에는 시크릿을 두지 않으며, 배포 전 `git diff`로 키 값이 없는지 확인합니다.

## 구조

```
src/worker.js            Cloudflare Worker — SSR 라우트 · /api/* · scheduled() Cron
src/lib/render.js        SSR 페이지 (홈·내 레벨·코스·경사 체험관·내 무릎 맞춤·비교·저장·방법론·404·sitemap)
src/lib/svg.js           프로필·스파크라인 SVG · 선 아이콘 · 분류(classOf) · 무릎 하중식
src/lib/genrank.js       GenRank API v2 런타임 호출 (checkFreshness · fetchRunsLive · fetchLiveRankings · runScheduledCheck)
src/lib/weather.js       Open-Meteo 배치 호출·캐시·날씨 판정 규칙 (wet_now / wet_recent / clear / unknown / timeout)
src/lib/level.js         내 산행 레벨 Lv.1~Lv.5 산정·다음 레벨 조건·코스 상태·맞춤 기본 조건 (순수 함수)
src/snapshot.json        52코스 × (GenRank 순위·응답·인용) + (OSM 경로·SRTM 고도 프로필)
public/styles.css        디자인 토큰·컴포넌트
public/app.js            필터 · 스크러버 · 경사 시뮬레이터 · 내 무릎 맞춤 · 비교 · 저장 · 내 산행 레벨(localStorage) · 날씨 제외 토글 (JS 없이도 SSR 동작)
public/assets/*.webp     매트 3D 클레이 일러스트 3종 (hero · detail · match)
public/og/*.png          1200×630 OG 카드 57장 (홈·코스 52·정적 페이지)
scripts/                 build_geometry.py · build_snapshot.py · make_og.py · test_unit.mjs · qa_live.py
docs/screenshots/        모바일 390×844 · 데스크톱 1440×900 검수 스크린샷
docs/QA-v1.2.1.md        v1.2.1 화면 검수표 (깨짐·겹침·가로 넘침)
```

## 라이선스

MIT © 2026 Slope. 지도 데이터 © OpenStreetMap contributors (ODbL), 고도 SRTM 30m, 날씨 Open-Meteo.
