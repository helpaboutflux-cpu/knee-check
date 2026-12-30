# Slope (슬로프) v1.1.0

> **AI가 "가볍다"고 한 산, 실제 내리막 각도는?** — 등산로의 내리막 경사 실측 검증 서비스

GenRank.com API v2가 집계한 **AI 6곳의 등산 추천**과, **OpenStreetMap 실제 보행로 + SRTM 30m 고도**를 겹쳐
한국 산·등산로 **52개 코스**의 **하산(내리막) 최대 급경사(500m 지속 구간)·경사각·무릎 하중 배율(×N배)·왕복 예상 시간·하산 주의 구간**을 계산하고,
내 무릎·체력에 맞는 코스를 골라 주는 웹 서비스입니다.

| 항목 | 값 |
| :--- | :--- |
| 라이브 URL | **https://knee-check.helpaboutflux.workers.dev** (Cloudflare Worker `knee-check`, 0원) |
| GitHub | https://github.com/helpaboutflux-cpu/knee-check (MIT) |
| 버전 | **v1.1.0** (2026-12-30 리브랜딩 `무릎 괜찮아요?` → `Slope`, 52코스 확대, 내 무릎 맞춤 필터, 주간 Cron·라이브 배지) |
| 데이터 측정 주 | **2026-53 주** · `2026-12-27` 에디션 · GenRank 방법론 v7.3 |
| 분석 코스 | **52곳** (한국 산·등산로 52개 코스 · GenRank 엔티티와 1:1 매칭) |
| AI 추천 데이터 | GenRank API v2 — 산 카테고리 질문 5개 × AI 6곳(Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna, Google AI Overviews, Naver AI Tab, Naver AI Briefing) 응답 원문·순위·인용 |
| 경사 데이터 | OpenStreetMap 보행로 최단 경로 + SRTM 30m (OpenTopoData) |
| 검증 | 단위·SSR 테스트 **18/18**, 라이브 Playwright QA **50/50** (데스크톱 1440×900 · 모바일 390×844, 콘솔 오류 0 · 깨진 이미지 0 · 가로 넘침 0) |

## 실제 화면 (라이브 배포 URL에서 Playwright로 촬영 → `docs/screenshots/`)

| 홈 — 히어로 + 실측 배지 | 홈 — 추천 하산 코스 |
| :---: | :---: |
| ![홈 데스크톱](docs/screenshots/slope-home-desktop.png) | ![추천 코스](docs/screenshots/slope-home-cards.png) |
| **코스 상세 — 고도·경사도 프로필 · 실측 지형 데이터** | **3D 경사 체험관 (슬라이더 · 기울기 센서 · 무릎 하중 계산)** |
| ![코스 상세](docs/screenshots/slope-course-desktop.png) | ![경사 체험관](docs/screenshots/slope-course-experience.png) |
| **내 무릎 맞춤 필터 `/match`** | **코스 비교 `/compare`** |
| ![내 무릎 맞춤](docs/screenshots/slope-match-desktop.png) | ![비교](docs/screenshots/slope-compare-desktop.png) |
| **모바일 홈 (390×844)** | **모바일 내 무릎 맞춤 결과** |
| ![모바일 홈](docs/screenshots/slope-home-mobile.png) | ![모바일 맞춤](docs/screenshots/slope-match-mobile.png) |

디자인: 순백 `#FFFFFF` 바탕 · 쿨 그레이 `#F8FAFC` 카드 · 헤어라인 보더 `#E5E7EB` · 포인트 **딥 포레스트 그린 `#15803D`** · 급경사 내리막 경고만 **코랄 `#DC4A2D`** · Pretendard Variable 볼드 타이포 · 선(SVG) 아이콘 · **이모지 0건 · 팝업 0건 · 가짜 더미 데이터 0건**(가짜 프로필·날짜·로그인 버튼 없음, 모든 숫자는 실측 스냅샷에서 렌더). 매트 3D 클레이 일러스트 3종은 WebP로 최적화해 `public/assets/`에 두고 `mix-blend-mode: multiply`로 합성합니다.

## 실제 데이터가 찾아낸 반전 (2026-53 주)

| 코스 | AI가 남긴 말 | 실제 최대 내리막 (500m 지속) | 추정 무릎 하중 |
| :--- | :--- | ---: | ---: |
| **인왕산 성곽 코스** (GenRank 6위) | *"쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스"* | **−34.2%** (18.9°) | **7.4배** |
| **설악산 권금성 코스** (56위) | 신흥사→권금성 계단 구간 | **−61.4%** (31.6°) | **7.7배** |
| **관악산 연주대 코스** (13위) | *"중하 · 걷기 좋은 코스 있음 · 가벼운 트레킹"* | **−32.8%** (18.2°) | **7.0배** |
| **아차산 생태공원 코스** (2위, 초보 1순위) | *"서울 근교에서 가볍게 등산하기 좋은 곳"* | **−18.1%** (10.3°) | **3.6배** |

실제로 완만한 코스도 정직하게 초록으로 표시합니다: **북한산 둘레길 1구간(0.0%)**, **오대산 선재길(0.0%)**, **주왕산 용추폭포(5.6%)**, **북한산 우이령길(9.9%)**.
분류: 무릎 안전(최대 내리막 12% 미만) 4곳 · 주의 필요(12~25%) 9곳 · 도전 코스(25% 이상) 39곳.

## 기능

- **홈 `/`**
  - 히어로: "AI가 가볍다고 한 산, 실제 내리막 각도는?" + `주간 실측 · API v2` 라이브 배지 + 대표 코스(인왕산) 실측 오버레이 카드(`−34.2% · 7.4x`).
  - **추천 하산 코스**: 반전 지수(실제 경사 − AI 완만 신호) 순 카드 52개, 칩 필터 `전체 · 무릎 안전 · 주의 필요 · 도전 코스` 즉시 분류.
  - **내 무릎 맞춤 필터** 안내 배너, 사용 3단계, 데이터 출처 안내.
- **내 무릎 맞춤 `/match`** — `무릎 상태`(괜찮음/살짝 시큰/보호 필요) · `원하는 시간`(2시간/3시간 이내/무관) · `동행`(혼자·숙련/부모님·초보)을 고르면 **"갈 만한 코스"**(초록 점)와 **"피하는 게 좋아요"**(코랄 점, 사유 문구)로 즉시 분류·정렬(SSR + 클라이언트 동일 규칙). 규칙: 무릎 한도 25%·15%·8% / 시간 120·180분 / 부모님·초보는 내리막 15% 이하·3시간 이내·누적 상승 800m 이하.
- **코스 탐색 `/courses`** — 52개 코스 검색(`?q=` SSR) + 칩 필터.
- **코스 상세 `/course/:slug`**
  - **고도 및 경사도 프로필**: 인터랙티브 스크러버/슬라이더로 거리별 고도·구간 경사·하중 배수 표시, 급경사 구간 코랄 하이라이트와 라벨(`−34.2% (18.9°) · 최대 급경사 500m`).
  - 4지표 타일: **최대 내리막 · 하산 무릎 충격(×N배) · 누적 상승 · 왕복 예상 시간**.
  - **3D 경사도 시뮬레이션** 패널(클레이 일러스트 + 각도 태그 + `오르막은 쉬워도 하산 500m는 무릎 하중이 7.4배까지 커요` 경고 + `3D 경사 체험관 열기`).
  - **3D 경사 체험관**: 경사면 SVG 시뮬레이터(0~35% 슬라이더·프리셋·이 코스 최대), 체중 45~110kg 무릎 하중 계산기(평지 84kgf vs 하산 521kgf), 스마트폰 기울기 센서(`DeviceOrientationEvent`, iOS 권한 요청 포함, 미지원 시 슬라이더 폴백).
  - **AI 추천 문구·코스 가이드**, **실측 지형 데이터 verified**(평균 경사도·최고/최저 고도·총 연장·급경사 구간·고도 출처·측정 주·실측 일자·샘플 수·좌표 — 모두 스냅샷 실값).
  - **AI 추천 원문과 인용 출처**: 질문별 포함률·평균 순위·언급 AI 수, AI 6곳 응답 문장, 인용 URL — 각각 GenRank 원문 링크(`genrank.com/ko-kr/e/...`, `/q/...`, `/c/...`)와 측정 주 표기.
  - 더 완만한 대안 코스 2곳, 북마크·공유·비교 버튼.
- **경사 체험관 `/experience?c=slug`** — 52개 코스 중 아무 코스나 골라 최대 내리막을 직접 체험.
- **비교 `/compare`** — 최대 3곳 나란히: 고도 단면 겹쳐 보기, 13항목 비교표(최대 내리막·경사각·무릎 하중·70kg 충격량·예상 시간 등), 공유 링크.
- **저장 `/saved`** — 북마크·비교 목록(localStorage 전용, 서버 전송 없음).
- **데이터·방법론 `/methodology`** — 출처·공식·한계·GenRank API v2 호출 경로 표·주간 Cron 갱신 구조.

## GenRank API v2 연동 (런타임 호출)

| 용도 | 호출 경로 | 코드 위치 |
| :--- | :--- | :--- |
| 최신 완료 주 확인(런타임, 서버) | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` | `src/lib/genrank.js` `checkFreshness()` → `/api/freshness` · 헤더 `주간 실측 · API v2` 배지 |
| 새 주차 목록(런타임 API) | 같은 `/v2/runs` 호출 | `fetchRunsLive()` → **`GET /api/genrank/runs`** |
| 실시간 산 상위 5곳(런타임 API) | `GET https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=5&offset=0` | `fetchLiveRankings()` → **`GET /api/genrank/live`** |
| 주간 자동 갱신(Cron) | `scheduled()` → `runScheduledCheck()` → `GET /v2/runs` → 결과를 Cache API(`knee-check.internal/genrank-cron-v1`)에 기록, `/api/health`의 `last_cron_check`로 노출 | `src/worker.js` `scheduled()` · `wrangler.toml [triggers] crons = ["0 21 * * 1", "0 21 * * 4"]` (매주 월·목 06:00 KST) |
| 순위·질문·엔티티 스냅샷 빌드 | `GET /v2/categories/places-travel-mountains/rankings` (limit=100, offset 0·100·200) · `GET /v2/categories/places-travel-mountains/questions` · `GET /v2/questions/{slug}/results` · `GET /v2/entities/{id}/overview` | `scripts/build_snapshot.py` (raw 응답은 `_build/raw/genrank/` 캐시) |

- API 키는 **Cloudflare Worker secret `GENRANK_API_KEY`** 로만 주입합니다(`wrangler secret put GENRANK_API_KEY`). 소스·스냅샷·브라우저 번들·응답 어디에도 키 값이 들어가지 않으며, 라이브 QA가 응답 본문 누출 스캔을 매번 수행합니다.
- 키가 없거나 API가 실패·타임아웃(4.5s)하면 스냅샷으로 안전하게 폴백하고 배지·응답에 `source: snapshot`으로 정직하게 표시합니다.
- 라이브 엔드포인트: `/api/health` · `/api/freshness` · `/api/genrank/runs` · `/api/genrank/live` · `/api/courses` · `/api/course/{slug}`.
- 라이브 확인(2026-12-30): `/api/genrank/runs` → `ok:true, source:live, latest_week_start:2026-12-27` · `/api/genrank/live` → `source:live, week_start:2026-12-27, total:224, 상위 5곳` · `/api/health` → `app:slope, version:1.1.0, courses:52, api_key_configured:true`.

## 데이터 파이프라인 (52코스)

1. `scripts/courses.json` — 코스 카탈로그(52개). 각 코스의 들머리·정상 좌표는 OpenStreetMap(Nominatim·Overpass)에서 확인한 실측 좌표입니다.
2. `python3 scripts/build_geometry.py` — 코스마다 Overpass API로 OSM 보행로 그래프를 받아 들머리→정상 최단 보행 경로를 찾고, 16~30개 지점의 **SRTM 30m 고도**(OpenTopoData)를 샘플링. 3점 이동평균 후 **500m 지속 구간**(짧은 코스는 40%) 평균 기울기의 최댓값을 최대 내리막 경사로 사용. `_build/geometry.json`.
3. `python3 scripts/build_snapshot.py` — GenRank API v2의 2026-53 주 순위·질문 응답·인용·엔티티 개요와 형상을 합쳐 `src/snapshot.json` 생성(52코스).
4. 무릎 하중 추정식 `ratio(d) = 1.2 + 0.08·d + 0.003·d²` (d = 최대 내리막 경사도 %, 35% 상한). 참고용 추정치이며 의학적 진단이 아닙니다.

## 테스트

```
npm test        # node scripts/test_unit.mjs  → 18/18 PASS (스냅샷 52코스·공식·분류기·SSR·에모지 0·구 옛 브랜드 0·GenRank mock 호출·Worker 라우트)
npm run qa      # python3 scripts/qa_live.py   → 50/50 PASS (HTTP·SSR 52코스·API live 호출·비밀값 누출 0·Playwright D/M 상호작용·스크린샷 qa-shots/slope-*.png)
```

## 배포

```
wrangler deploy        # Worker knee-check + Assets(./public) + Cron 2개
wrangler secret put GENRANK_API_KEY
```

## 구조

```
src/worker.js            Cloudflare Worker — SSR 라우트 · /api/* · scheduled() Cron
src/lib/render.js        SSR 페이지 (홈·코스·경사 체험관·내 무릎 맞춤·비교·저장·방법론·404·sitemap)
src/lib/svg.js           프로필·스파크라인 SVG · 선 아이콘 · 분류(classOf) · 무릎 하중식
src/lib/genrank.js       GenRank API v2 런타임 호출 (checkFreshness · fetchRunsLive · fetchLiveRankings · runScheduledCheck)
src/snapshot.json        52코스 × (GenRank 순위·응답·인용) + (OSM 경로·SRTM 고도 프로필)
public/styles.css        디자인 토큰·컴포넌트
public/app.js            필터 · 스크러버 · 경사 시뮬레이터 · 내 무릎 맞춤 · 비교 · 저장 (JS 없이도 SSR 동작)
public/assets/*.webp     매트 3D 클레이 일러스트 3종 (hero · detail · match)
public/og/*.png          1200×630 OG 카드 57장 (홈·코스 52·정적 페이지)
scripts/                 build_geometry.py · build_snapshot.py · make_og.py · test_unit.mjs · qa_live.py
```

## 라이선스

MIT © 2026 Slope. 지도 데이터 © OpenStreetMap contributors (ODbL), 고도 SRTM 30m.
