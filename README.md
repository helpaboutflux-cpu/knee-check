# 무릎 괜찮아요? (KneeCheck) v1.0

> **AI가 ‘가볍다’고 추천한 산·등산로, 실제 경사도와 내리막 무릎 충격으로 미리 체험하기**

GenRank.com API v2가 집계한 **AI 6곳의 등산 추천**과, **OpenStreetMap 실제 보행로 + SRTM 30m 고도**를 겹쳐
코스마다의 **최대 내리막 경사(500m 지속 구간)·경사각·누적 상승·추정 무릎 하중**을 계산하고,
슬라이더·스마트폰 기울기 센서로 그 경사를 직접 체험하는 웹 서비스입니다.

| 항목 | 값 |
| :--- | :--- |
| 라이브 URL | https://knee-check.helpaboutflux.workers.dev |
| GitHub | https://github.com/helpaboutflux-cpu/knee-check (MIT) |
| 데이터 측정 주 | **2026-53 주** · `2026-12-27` 에디션 · GenRank 방법론 v7.3 |
| 분석 코스 | 한국 산·등산로 **32곳** (AI 추천 엔티티 32개) |
| AI 추천 데이터 | GenRank API v2 — 산 카테고리 질문 5개 × AI 6곳 응답 원문·순위·인용 |
| 경사 데이터 | OpenStreetMap 보행로 최단 경로 + SRTM 30m (OpenTopoData) / Open-Meteo Elevation |
| 검증 | 단위·SSR 테스트 **31/31**, 라이브 Playwright QA **78/78** (데스크톱 1280×800 · 모바일 390×844, 콘솔 오류 0 · 가로 넘침 0) |

## 실제 화면 (라이브 배포 URL에서 Playwright로 촬영)

| 홈 — AI 추천 vs 실제 내리막 훅 카드 | 홈 — 내 몸 필터 칩 + 32개 코스 카드 |
| :---: | :---: |
| ![홈 데스크톱](docs/screenshots/01-home-desktop.png) | ![코스 카드](docs/screenshots/02-home-course-cards.png) |
| **코스 상세 — AI의 말 vs 실제 경사·고도 단면도** | **인터랙티브 고도·경사 단면도 (스크러버)** |
| ![코스 상세](docs/screenshots/03-course-inwangsan-top.png) | ![경사 단면도](docs/screenshots/04-course-inwangsan-profile.png) |
| **경사 체험관 — 3D 풍 경사면 + 등산객 실루엣** | **무릎 하중 계산기 (체중 45~100kg)** |
| ![경사 체험관](docs/screenshots/05-experience-hall-desktop.png) | ![무릎 하중 계산기](docs/screenshots/06-knee-calculator.png) |
| **코스 비교 `/compare` (최대 3곳)** | **데이터 출처·계산 방법 `/methodology`** |
| ![비교](docs/screenshots/07-compare-desktop.png) | ![방법론](docs/screenshots/08-methodology-desktop.png) |
| **모바일 홈 (390×844)** | **모바일 코스 상세** |
| ![모바일 홈](docs/screenshots/09-home-mobile.png) | ![모바일 상세](docs/screenshots/10-course-mobile.png) |
| **모바일 경사 체험관** | **모바일 비교** |
| ![모바일 체험관](docs/screenshots/11-experience-mobile.png) | ![모바일 비교](docs/screenshots/12-compare-mobile.png) |

디자인: 국립공원 종이 등산지도 에디토리얼 — 따뜻한 크림 종이 `#F6F1E7` + 은은한 세이지 등고선 SVG 배경, 딥 포레스트 `#1E3A2F`, 테라코타 `#C85A32`(급내리막), 세이지 그린 `#4D7C5F`(완만), Pretendard Variable, 선(SVG) 아이콘만 사용. **보라색·유리상자·이모지 0건**(라이브 QA가 HTML 전체를 검사).

## 실제 데이터가 찾아낸 반전 (2026-53 주)

| 코스 | AI 6곳이 남긴 말 (원문 발췌) | 실제 최대 내리막 (500m 지속) | 추정 무릎 하중 |
| :--- | :--- | ---: | ---: |
| **인왕산 성곽 코스** (GenRank 6위) | Naver AI Briefing: *“쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스”* | **−34.2%** (18.9°) | **7.4배** |
| **관악산 연주대 코스** (13위) | Naver AI Briefing: *“중하 · 서울둘레길 연계 코스, 걷기 좋은 코스 있음 · 가벼운 트레킹”* | **−32.8%** (18.2°) | **7.0배** |
| **아차산 생태공원 코스** (2위, 초보 1순위) | GenRank AI 요약: *“서울 근교에서 가볍게 등산하기 좋은 곳”* · Claude Haiku 5.5: *“초보자에게는 서울 아차산이 가장 많이 추천됩니다”* | **−18.1%** (10.3°) | **3.6배** |
| **한라산 성판악 코스** (113위) | GenRank AI 요약: *“비교적 완만한 경사를 가지고 있습니다”* | **−23.7%** · 9.24km·누적 1,157m | 4.8배 |

반대로 실제로 완만한 코스도 정직하게 초록으로 표시합니다: **북한산 둘레길 1구간 소나무숲길(0.0%)**, **오대산 선재길(0.0%)**, **주왕산 용추폭포 코스(5.6%)** — 이 3곳이 ‘부모님과 (최대 10%↓)’ 필터에 남습니다.
가장 가파른 곳은 북한산 백운대 52.1%, 설악산 울산바위 50.8%, 월악산 영봉 48.2%였습니다.

## 기능

- **홈 `/`**
  - 즉시 체감 훅 카드 — ‘오늘의 경사 주의 코스’: AI의 말, 고도·경사 단면도(테라코타 급경사 구간 강조), 최대 내리막·누적 상승·무릎 하중·예상 시간.
  - **내 몸 필터 칩**(즉시 재정렬): `전체 32` · `부모님과 (최대 10%↓) 3` · `무릎 조심 (내리막 12%↑) 29` · `반전 큰 순` · `초보·가벼운 언급 12`.
  - 32개 코스 카드: GenRank 순위, AI 한 줄, 최대 내리막 %, 누적 상승 m, 무릎 위험 등급, 미니 고도 스파크라인, 저장·비교 버튼.
  - 다음 행동 3단계, 데이터 출처 안내(`genrank.com` 원문 링크, 2026-53 주).
- **코스 탐색 `/courses`** — 검색(`?q=`) + 같은 필터. 서버 SSR 검색 결과.
- **코스 상세 `/course/:slug`**
  - **AI의 말 vs 실제 경로에서 잰 값** 나란히 비교, AI 완만 신호 0~3.
  - **인터랙티브 고도·경사 단면도**(SVG): 마우스·터치 스크러버/슬라이더로 거리별 고도·구간 경사·하중 배수 실시간 표시, 급경사 구간 테라코타 그라데이션 하이라이트.
  - **경사 체험관**: 3D 풍 경사면 + 등산객 실루엣 SVG. 슬라이더 0~35%, 프리셋(평지·10%·20%), **‘이 코스 최대 내리막으로 맞추기’**, **스마트폰 기울기 센서**(`DeviceOrientationEvent`, iOS `requestPermission` 포함, 미지원 기기는 슬라이더 폴백 + 안내). 경사도 %·경사각 °·하중 배수·70kg 기준 kgf 동시 표시.
  - **무릎 하중 계산기**: 체중 45~100kg 슬라이더 → 평지 보행(1.2배) vs 급경사 내리막 바 비교.
  - **AI 6곳 추천 근거**: GenRank AI 요약, 질문별 4주 언급률·평균 순위·언급 AI 수, AI 6곳의 실제 응답 문장(모델·질문·답변 내 순위), 인용 출처 링크, `genrank.com/ko-kr/e/…` 원문 링크.
  - **비슷한데 무릎 더 편한 대체 코스 2곳**, 저장(북마크)·비교 담기, 출처·한계 안내.
- **비교 `/compare`** — 코스 2~3곳 선택(최대 3곳, 초과 거절), 출발점 기준 상대 고도 겹쳐 보기, 카드, 13개 항목 비교표(가장 완만한 코스 강조), 가장 완만/가파른 요약, 공유 링크 `?c=slug1,slug2,slug3` + 복사.
- **나의 기록 `/saved`** — localStorage 북마크·비교 목록(서버 전송 없음).
- **무릎 건강 가이드 `/methodology`** — 데이터 출처·GenRank API 경로 표·분석 질문 5개·공식·한계·실제 응답 예시 원문.
- **SSR·SEO** — 모든 페이지가 JavaScript 없이 완성된 HTML. 페이지별 `<title>`·`description`·`canonical`·`og:*`·`og:image`(코스별 1200×630 PNG 32장 + 페이지별 5장), JSON-LD(`WebApplication`·`ItemList`·`TouristAttraction`·`BreadcrumbList`·`TechArticle`), `/sitemap.xml`(36 URL), `/robots.txt`.
- **신선도 확인** — Worker가 1시간마다(메모리 → Cache API) `GET /runs?language=ko&weeks=2`로 GenRank 최신 완료 주를 확인하고, 스냅샷 주보다 새 주가 있으면 상단 배너로 알립니다. 실패·키 없음이면 스냅샷 주로 조용히 폴백.

## 사용하는 GenRank.com API v2 경로

Base `https://www.genrank.com/api/v2` · `GET`만 · `Authorization: Bearer <GENRANK_API_KEY>`

| 경로 | 언제 | 쓰임 |
| :--- | :--- | :--- |
| `GET /runs?language=ko&weeks=2` | 런타임(Worker, 1시간 캐시) + 스냅샷 빌드 | 최신 완료 주 신선도 확인(현재 2026-53 주, up_to_date true) |
| `GET /categories/places-travel-mountains/rankings?language=ko&limit=100&offset=…` | 스냅샷 빌드 | ‘산 및 등산로’ 224곳 순위·점수·전주 순위 |
| `GET /categories/places-travel-parks/rankings?language=ko&limit=100&offset=…` | 스냅샷 빌드 | ‘국립공원’ 134곳 순위(월악산 국립공원 보조) |
| `GET /categories/places-travel-mountains/questions?language=ko` | 스냅샷 빌드 | 산 카테고리 질문 5개 목록·측정 주수 |
| `GET /questions/{slug}/results?language=ko` | 스냅샷 빌드 | 질문 5개 × AI 6곳 응답 원문·추천 엔티티·순위·인용 URL |
| `GET /entities/{id}/overview?language=ko` | 스냅샷 빌드 | 코스 엔티티별 GenRank AI 요약·질문별 4주 언급률·평균 순위·인용 도메인 |
| `GET /entities/{id}/overview` 계열의 `questions[].models[]` | 스냅샷 빌드 | 질문별 ‘몇 곳의 AI가 언급했는지’ 계산 |

분석한 질문 5개: `mountains-hiking-ko`(등산하기 가장 좋은 산은?), `mountain-trails-beginners-ko`(초보자에게 가장 좋은 등산 코스는?), `travel-mountains-best-general`(단풍 구경하기 좋은 산), `travel-mountains-best-general-2`(겨울 눈꽃 산행하기 좋은 산), `hiking-destinations-breathtaking-ko`(경관이 가장 멋진 트레킹 명소).

AI 6곳 표면: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing.

## 경사 데이터 파이프라인 (가짜 데이터 0건)

1. **`scripts/courses.json`** — 32개 코스의 GenRank 엔티티명·지역·들머리/정상 이름과 WGS84 좌표(OSM Nominatim·Overpass에서 확인).
2. **`scripts/build_geometry.py`**
   - Overpass API에서 코스 주변의 보행 가능 도로(`path·footway·steps·track·pedestrian·bridleway` + 연결에 필요한 도로)를 받아 그래프를 만들고, 비법정탐방로(`access=no`)를 제외한 뒤 **들머리→정상 최단 보행 경로(Dijkstra)** 를 계산.
   - 경로를 **16~30개 지점**으로 등거리 샘플링 → **SRTM 30m**(OpenTopoData, 실패 시 Open-Meteo Elevation Copernicus 90m) 고도 조회.
   - 고도를 3점 평활 후, **≥500m(짧은 코스는 코스 길이의 40%) 지속 구간의 평균 경사** 중 가장 가파른 값을 `max_down_pct`로 정의. 단일 샘플 구간 최대값은 참고용으로만 저장.
   - 왕복 코스는 오른 길을 그대로 되돌아 내려온다고 가정 → 내리막 최대 경사 = 오르막의 가장 가파른 구간을 역방향으로 내려올 때의 경사. 북한산 둘레길 1구간·오대산 선재길은 ‘편도’로 표시.
3. **`scripts/build_snapshot.py`** — GenRank API v2의 실제 응답을 `_build/raw/genrank/`에 캐시하며 수집 → `src/snapshot.json`(198KB) 생성.
   - AI 완만 신호(0~3): ① GenRank AI 요약에 ‘가볍다·완만·산책’ 등 표현 ② AI 응답 문장이 이 코스를 쉬움·부담 없음·가볍다로 소개(부정 표현 “초보에게 빡셀 수 있으므로” 등은 제외) ③ ‘초보자에게 가장 좋은 등산 코스는?’ 질문에서 답변 엔티티로 추천.
   - 반전 지수 = `max_down_pct + 14 × AI 완만 신호`.
4. **`scripts/make_og.py`** — 1200×630 OG PNG 37장(홈·코스 32·안내 4).

### 공식

- 구간 평균 경사(%) = (고도 변화 m ÷ 수평 이동 거리 m) × 100
- 경사각 = tan⁻¹(경사도 ÷ 100) — 예: 34.2% → 18.9°
- **무릎 하중 배수** = `1.2 + 0.08·d + 0.003·d²` (d = 최대 내리막 %, **35% 상한**) — 평지 보행을 체중의 1.2배로 두고, 70kg·최대 내리막에서의 kgf = 70 × 배수. **생체역학 문헌 범위를 참고한 추정식이며 의학적 진단이 아닙니다.**
- 위험 등급: 낮음 <12% · 주의 12~20% · 높음 20~30% · 매우 높음 ≥30% (500m 지속 기준)

### 정직하게 밝히는 한계

- OpenStreetMap 최단 경로·SRTM 30m 격자는 **추정 단면**입니다. 실제 계단 수·지자체 실측 표고와 다를 수 있고, SRTM은 뾰족한 암봉 정상부를 실제 표고보다 낮게 볼 수 있습니다(예: 인왕산 정상부 320m, 실제 표고 338m).
- 경로는 ‘가장 짧은 보행로’이므로 현장 안내판의 추천 코스와 다를 수 있고, 통제·변경 구간을 반영하지 못할 수 있습니다.
- AI 추천은 **2026-53 주** 시점의 6개 AI 표면 응답 요약이며 주마다 달라질 수 있습니다.
- 일부 코스(월악산·속리산·수락산·불암산·마니산)는 이번 주 산 카테고리 질문 응답 원문에 이름이 직접 언급된 문장이 없어, 질문별 합의 지표·GenRank AI 요약·인용 도메인만 보여 줍니다.
- 무릎 하중은 참고 추정치이며, 산행 전 국립공원공단·지자체 공지와 날씨를 확인하세요.

## 빠른 시작 · 테스트 · 배포

```bash
# 1) 데이터 재생성 (선택 — 저장소에는 이미 빌드된 src/snapshot.json 포함)
export GENRANK_API_KEY=...               # 환경변수로만. 파일·코드·로그에 기록하지 않음
python3 scripts/build_geometry.py        # OSM Overpass + SRTM 30m (캐시 _build/raw/)
python3 scripts/build_snapshot.py        # GenRank API v2 + geometry → src/snapshot.json
python3 scripts/make_og.py               # public/og/*.png

# 2) 로컬 실행
npm install
npx wrangler dev                         # http://localhost:8787 (로컬은 .dev.vars 또는 키 없이 스냅샷 폴백)

# 3) 검증
node scripts/test_unit.mjs               # UNIT 31/31
python3 scripts/qa_live.py               # 라이브 QA 78/78 + qa-shots/ 스크린샷

# 4) 배포
npx wrangler deploy
wrangler secret put GENRANK_API_KEY      # Worker 시크릿(stdin). 값은 저장소·응답에 없음
```

환경변수/바인딩 **이름만**: `GENRANK_API_KEY`(Worker 시크릿·빌드 환경변수), `CLOUDFLARE_API_TOKEN`(배포 시), `SITE_BASE`, `ASSETS`. `.dev.vars.example`에는 빈 값만 있습니다.

## 프로젝트 구조

```
knee-check/
├─ src/
│  ├─ worker.js            # Cloudflare Worker: SSR 라우팅 + JSON API + 신선도
│  ├─ snapshot.json        # 32코스 · GenRank 증거 · 지형 (198KB)
│  └─ lib/
│     ├─ render.js         # SSR HTML 렌더러 (홈·목록·상세·비교·기록·방법론·404·sitemap)
│     ├─ svg.js            # 고도 단면도·스파크라인·선 아이콘
│     └─ genrank.js        # 런타임 신선도 확인 (1시간 캐시, 4.5초 타임아웃, 폴백)
├─ public/
│  ├─ styles.css · app.js  # 종이 지도 디자인 · 스크러버·경사 체험관·계산기·비교·저장
│  ├─ vendor/fonts/PretendardVariable.woff2
│  ├─ og/*.png             # OG 카드 37장
│  └─ favicon.svg · _headers
├─ scripts/
│  ├─ courses.json         # 32개 코스 큐레이션 (엔티티·좌표·이름)
│  ├─ build_geometry.py    # OSM 경로 + SRTM 30m 고도 + 경사 통계
│  ├─ build_snapshot.py    # GenRank API v2 수집 + AI 근거 + 반전 점수
│  ├─ make_og.py · test_unit.mjs · qa_live.py
├─ docs/screenshots/       # 실제 라이브 스크린샷 12장
├─ _upload/genrank_desc.txt   # GenRank 제출용 문구 초안 (1,742자 ≤ 2,000자, 로컬 전용 · git 제외)
├─ wrangler.toml · package.json · LICENSE (MIT)
```

## 검증 결과 (2026-12-29, 라이브)

- **단위·SSR 테스트**: `node scripts/test_unit.mjs` → **UNIT 31/31 passed** (스냅샷 무결성 32코스·공식·위험 등급·반전 지수·AI 근거, SVG, 32개 상세 페이지 SSR, 마크다운 정제, XSS 이스케이프, 신선도 주 라벨).
- **라이브 Playwright QA**: `python3 scripts/qa_live.py` → **QA 78/78 passed** (`qa-shots/live-qa.json`)
  - HTTP/SSR: `/`·`/courses`·검색·32개 `/course/:slug` 전부 200 + SSR 본문·JSON-LD·og:image·genrank.com 링크·측정 주, `/compare`·`/compare?c=`·`/methodology`·`/saved`·`/sitemap.xml`(36 URL)·`/robots.txt`·`/api/*`, 404.
  - 보안·디자인 스캔: 응답 전체에서 API 키·Bearer 토큰 0건, **이모지 0건**, 보라색·유리(backdrop-filter) 토큰 0건.
  - 데스크톱 1280×800 / 모바일 390×844: 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 가로 넘침 0 · 내부 링크 전부 200.
  - 동작: 필터 5종(3/29/반전 1위 인왕산/초보 12/전체 32), 북마크 localStorage, 비교 배지, 스크러버, 경사 체험관(20%→11.3°·4.0배, 최대 버튼 34.2%, 각도 호·등산객 회전), 체중 계산기(90kg→평지 108kgf·내리막 90×배수), 기울기 센서 데스크톱 폴백, 비교 3곳 추가·4번째 거절·공유 URL.
- **배포**: Cloudflare Worker `knee-check` · Version ID `a5bfc917-95bb-4f7d-b2b2-b3505eed08cc` · TTFB 약 0.04~0.09s · `GENRANK_API_KEY` 시크릿 설정 완료(`/api/health` → `api_key_configured: true`, `/api/freshness` → `ok: true, up_to_date: true`).

## 라이선스 · 출처

- 코드: MIT (`LICENSE`)
- AI 추천 데이터: **GenRank.com API v2** — 측정 주 2026-53 주 (`2026-12-27` 에디션), 방법론 v7.3. 모든 코스에 `genrank.com/ko-kr/e/…` 원문 링크.
- 지도 데이터: © OpenStreetMap contributors, ODbL 1.0
- 고도: SRTM 30m via [OpenTopoData](https://www.opentopodata.org/) · 대체: [Open-Meteo Elevation API](https://open-meteo.com/en/docs/elevation-api) (Copernicus DEM 90m)
- 폰트: Pretendard (SIL Open Font License 1.1)
