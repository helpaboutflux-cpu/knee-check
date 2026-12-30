# Slope v1.2.1 화면 검수표 (모바일 390×844 · 데스크톱 1440×900)

- 검수 시각: **2026-12-31 07:56 KST** (라이브 `https://knee-check.helpaboutflux.workers.dev`, Worker Version `1fdc8524-38df-40d3-b006-c4166615182d`)
- 방법: `python3 scripts/qa_live.py` — Playwright Chromium 실측(데스크톱 `1440×900` DPR 1 · 모바일 `390×844` DPR 2, `is_mobile` 터치). 결과 `qa-shots/live-qa.json` → **136/136 PASS**, 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 깨진 이미지 0 · 가로 넘침 0.
- 단위·SSR 테스트: `node scripts/test_unit.mjs` → **35/35 PASS**.

## 모바일 390×844

| 화면 | 확인한 것 | 가로 넘침 | 깨진 이미지 | 스크린샷 |
| :--- | :--- | :---: | :---: | :--- |
| 홈 `/` (첫 화면) | 히어로 사용 순간 1줄 + 다음 행동 흐름 1줄, 2열 버튼, 52 코스 통계, 히어로 일러스트 | 0 | 0 | [slope-v121-home-mobile.png](screenshots/slope-v121-home-mobile.png) |
| 홈 — 추천 하산 코스 | 칩 필터 1줄, `비·젖은 길 제외` 토글, 다음 행동·재방문 안내 2줄, 코스 카드의 `GenRank N위 · 2026-53 주` 링크 1줄 | 0 | 0 | [slope-v121-home-mobile-cards.png](screenshots/slope-v121-home-mobile-cards.png) |
| 코스 탐색 `/courses` | 출처 1줄(카테고리 + 질문 5개 링크), 검색 입력칸 폭 352px(폼 전체 폭), 52개 카드(날씨 제외 카드도 태그와 함께 표시) | 0 | 0 | [slope-v121-courses-mobile.png](screenshots/slope-v121-courses-mobile.png) |
| 코스 상세 `/course/inwangsan` | 제목·지역·`GenRank 6위 / 224 · 2026-53 주 측정` 배지 한 줄, 날씨 한 줄, `다녀왔어요` 버튼, 프로필·4지표·체험관 | 0 | 0 | [slope-v121-course-mobile.png](screenshots/slope-v121-course-mobile.png) |
| 비교 `/compare?c=inwangsan,achasan` | 고르기 목록 1열, 요약, 겹쳐 보기, 비교표(가로 스크롤 래퍼 내부) | 0 | 0 | [slope-v121-compare-mobile.png](screenshots/slope-v121-compare-mobile.png) |
| 내 레벨 `/level` | 구조 무변경 — 다녀온 산 고르기 1열, 레벨 결과 카드, 날씨 패널 | 0 | 0 | [slope-v121-level-mobile.png](screenshots/slope-v121-level-mobile.png) |
| 내 무릎 맞춤 `/match` | 구조 무변경 — 조건 3버튼, 갈 만한 코스·피하는 게 좋아요·날씨 제외 목록 | 0 | 0 | [slope-v121-match-mobile.png](screenshots/slope-v121-match-mobile.png) |
| 코스 탐색 빈 결과 `/courses?q=없는산이름` | `찾지 못했어요` + 전체 52개 코스·GenRank 순위 링크 안내, 가로 넘침 0 | 0 | 0 | [slope-v121-empty-mobile.png](screenshots/slope-v121-empty-mobile.png) |

## 데스크톱 1440×900

| 화면 | 확인한 것 | 가로 넘침 | 깨진 이미지 | 스크린샷 |
| :--- | :--- | :---: | :---: | :--- |
| 홈 `/` | 히어로 흐름 1줄이 통계 위에 자연스럽게 들어가고, 히어로 높이·여백 유지 | 0 | 0 | [slope-v121-home-desktop.png](screenshots/slope-v121-home-desktop.png) |
| 홈 — 추천 하산 코스 | 3열 카드, 카드 하단 `GenRank N위 · 2026-53 주` 링크, 다음 행동·재방문 1줄씩, 날씨 제외 목록 | 0 | 0 | [slope-v121-home-cards.png](screenshots/slope-v121-home-cards.png) |
| 코스 탐색 `/courses` | 출처·질문 링크 1줄, 3열 카드 52개, 칩 필터 클릭 시 빈 결과 안내(`표시할 코스가 없어요`) | 0 | 0 | [slope-v121-courses-desktop.png](screenshots/slope-v121-courses-desktop.png) |
| 코스 상세 `/course/inwangsan` | 상단 메타에 측정 주, GenRank 산·질문·인용 링크, 프로필·4지표·경사 체험관 | 0 | 0 | [slope-v121-course-desktop.png](screenshots/slope-v121-course-desktop.png) |
| 비교 `/compare?c=inwangsan,achasan` | 13항목 표의 `GenRank 순위` 행이 산별 원문 링크, 표 아래 출처·질문 링크 | 0 | 0 | [slope-v121-compare-desktop.png](screenshots/slope-v121-compare-desktop.png) |
| 내 레벨 `/level` · 내 무릎 맞춤 `/match` | 구조 무변경 확인(스크린샷만 갱신) | 0 | 0 | [level](screenshots/slope-v121-level-desktop.png) · [match](screenshots/slope-v121-match-desktop.png) |
| 데이터·방법론 `/methodology` | 주간 자동 갱신 절차(월·목 06:00 KST Cron → 새 주 배너 → 스냅샷 빌드) 문장 표시 | 0 | 0 | [slope-v121-methodology-desktop.png](screenshots/slope-v121-methodology-desktop.png) |

## 기능 흐름 검수 (Playwright, 전부 PASS)

- 홈: 칩 `무릎 안전` 필터 → 카드 수 감소, `비·젖은 길 제외` 토글 ON→OFF→ON 시 제외 카드 37곳 복귀/재숨김, 제외 목록 숨김·복원.
- 코스 탐색: `?q=인왕산` → 1장, 이어서 `무릎 안전` 칩 → 0장 → `#filter-empty` 안내 노출. 카드의 `GenRank N위` 링크 `href`가 `https://www.genrank.com/ko-kr/e/...`인지 확인.
- 코스 상세: 프로필 스크러버, 북마크/비교 토글 + 헤더 배지, 경사 프리셋 20%·체중 90kg·최대 34.2% 버튼, `다녀왔어요` 1탭 토글 → 레벨 반영.
- 내 레벨: 3곳 선택 → Lv.4 바위길 숙련 → 새로고침 유지 → 무릎 시큰 3곳 시 상한 Lv.3 → 홈/코스/맞춤 반영 → 초기화 2클릭.
- 내 무릎 맞춤: 조건 버튼 클릭 시 재분류, 날씨 제외 토글 OFF 시 제외 코스 복귀.
- 비교: 2곳 비교표 렌더, picker 클릭 재렌더, GenRank 행 링크 2개.
- 공통: 모든 라우트 HTTP 200(없는 경로 404, POST 405), API 비밀값 누출 0, 이모지 0, 옛 브랜드 0, 콘솔·요청 오류 0.
