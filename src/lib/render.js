// SSR rendering for 무릎 괜찮아요? (KneeCheck) — every page is complete HTML without JavaScript.
import { esc, fmt, int, angleOf, kneeRatio, sparklineSvg, profileSvg, ICONS, contourDecor } from "./svg.js";

export const APP_NAME = "무릎 괜찮아요?";
export const APP_TAGLINE = "GenRank AI 추천 등산로 · 실제 경사·무릎 하중 분석";
export const VERSION = "1.0.0";

const NAV = [
  ["home", "/", "지형 분석"],
  ["courses", "/courses", "코스 탐색"],
  ["methodology", "/methodology", "무릎 가이드"],
  ["saved", "/saved", "나의 기록"],
];

export function cleanMarkdown(s) {
  let t = String(s || "")
    .replace(/\*\*/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\\~/g, "~")
    .replace(/\|/g, " · ")
    .replace(/\s*·\s*(·\s*)+/g, " · ")
    .replace(/^\s*·\s*/, "")
    .replace(/\s*·\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const parts = t.split(/\s*·\s*/).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1] === p) continue;
    out.push(p);
  }
  return out.join(" · ").trim();
}

/** Remove a leading duplicate of the course name from an AI quote (e.g. "| 인왕산 | 인왕산 | 쉬움~보통 | …"). */
export function prettyQuote(text, course) {
  let t = cleanMarkdown(text);
  const names = [course.short, course.entity, course.name].filter(Boolean);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of names) {
      if (t.startsWith(n + " · ")) { t = t.slice(n.length + 3); changed = true; }
      else if (t === n) { t = ""; changed = true; }
    }
  }
  return t || cleanMarkdown(text);
}

export function shortQuote(s, n = 76) {
  const t = cleanMarkdown(s);
  return t.length <= n ? t : t.slice(0, n - 1).trim() + "…";
}

export function aiLine(course) {
  const q = (course.ease || []).find((e) => e.source !== "GenRank AI 설명" && e.text);
  return shortQuote(q ? prettyQuote(q.text, course) : course.entity_desc || "", 84);
}

export function riskClass(key) {
  return { very_high: "hot", high: "warm", care: "amber", low: "cool" }[key] || "ambient";
}

export function etaText(min) {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h <= 0) return `약 ${r}분`;
  return r >= 5 ? `약 ${h}시간 ${r}분` : `약 ${h}시간`;
}

export function walkGuide(down) {
  if (down >= 30) return "보폭 45~50cm · 하행 스틱 필수 · 작은 보폭으로 천천히";
  if (down >= 20) return "보폭 50cm · 하행 스틱 권장 · 무릎을 살짝 굽혀 착지";
  if (down >= 12) return "보폭을 줄이고 내려올 때 무릎을 펴지 않기";
  return "편한 보폭으로 가볍게 걸어도 되는 하산";
}

export function gradeLabel(course) {
  return course.oneway ? "편도" : "왕복";
}

export function courseUrl(slug) { return `/course/${encodeURIComponent(slug)}`; }

function absUrl(base, path) { return `${String(base || "").replace(/\/$/, "")}${path}`; }

/* ------------------------------------------------------------------ layout */

export function clientData(snapshot, base) {
  const data = {
    meta: {
      week: snapshot.meta.week_label, week_start: snapshot.meta.week_start, version: VERSION,
      base: base || snapshot.meta.site_base || "", formula: snapshot.meta.knee_formula,
      model_names: snapshot.meta.model_names,
    },
    courses: snapshot.courses.map((c) => ({
      slug: c.slug, name: c.name, short: c.short, region: c.region, entity: c.entity,
      rank: c.rank, total: c.total, score: c.score, desc: c.entity_desc,
      down: c.max_down_pct, avg: c.avg_grade_pct, gain: c.gain_m, loss: c.loss_m, dist: c.dist_km,
      minE: c.min_ele_m, maxE: c.max_ele_m, ratio: c.knee_load_ratio, risk: c.risk,
      rev: c.reversal_score, ease: c.ease_level, rt: c.rt_min, oneway: c.oneway,
      sf: c.steep_from_km, st: c.steep_to_km, window: c.window_m,
      start: c.start_name, end: c.end_name, alt: c.alternatives,
      profile: (c.profile || []).map((p) => [p.km, Math.round(p.ele * 10) / 10, p.slope == null ? 0 : p.slope]),
    })),
  };
  // JSON inside <script> must not contain "</script"
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function layout(opts) {
  const { title, description, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive = "", base, noindex = false, scriptData = "" } = opts;
  const meta = snapshot.meta;
  const freshLine = freshnessLine(snapshot, fresh);
  const ld = (jsonLd || []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n");
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index,follow">'}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${APP_NAME}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="theme-color" content="#F6F1E7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=1">
${ld}
</head>
<body class="page-${esc(opts.page || "home")}">
<a class="skip" href="#main">본문으로 건너뛰기</a>
${topbar(navActive, snapshot, fresh)}
${fresh && fresh.up_to_date === false ? `<div class="fresh-banner wrap" role="status">GenRank에 새 측정 주(<strong>${esc(fresh.latest_week_label || fresh.latest_week_start)}</strong>)가 올라왔어요. 이 화면은 <strong>${esc(meta.week_label)}</strong> 스냅샷 기준이며, 다음 스냅샷 갱신 때 반영됩니다.</div>` : ""}
<main id="main">
${content}
</main>
${footer(snapshot, freshLine)}
${scriptData ? `<script type="application/json" id="knee-data">${scriptData}</script>` : ""}
<script src="/app.js?v=1" defer></script>
</body>
</html>`;
}

export function freshnessLine(snapshot, fresh) {
  const meta = snapshot.meta;
  if (!fresh) return `GenRank API v2 · 측정 주 ${meta.week_label} (${meta.week_start} 에디션)`;
  if (fresh.configured && fresh.latest_week_start) {
    return `GenRank 최신 완료 주 ${fresh.latest_week_label || fresh.latest_week_start} 실시간 확인`;
  }
  return `GenRank API v2 · 측정 주 ${meta.week_label} (${meta.week_start} 에디션)`;
}

function topbar(navActive, snapshot, fresh) {
  const meta = snapshot.meta;
  const links = NAV.map(([k, href, label]) => `<a class="nav-link${navActive === k ? " is-active" : ""}" href="${href}"${navActive === k ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<header class="topbar">
  <div class="topbar-inner wrap">
    <a class="brand" href="/" aria-label="${APP_NAME} 홈">
      <span class="brand-mark">${ICONS.mountain}</span>
      <span class="brand-text"><strong>${APP_NAME}</strong><small>${APP_TAGLINE}</small></span>
    </a>
    <nav class="main-nav" aria-label="주요 메뉴">${links}<a class="nav-link${navActive === "compare" ? " is-active" : ""}" href="/compare">비교 <span class="cmp-badge" id="cmp-count" hidden>0</span></a></nav>
    <div class="topbar-tools">
      <span class="week-chip" title="GenRank 측정 주">${esc(meta.week_label)}</span>
      <form class="search" action="/courses" method="get" role="search">
        <span class="search-ic">${ICONS.search}</span>
        <input type="search" name="q" placeholder="산 이름 또는 코스 검색" aria-label="산 이름 또는 코스 검색" autocomplete="off">
      </form>
    </div>
  </div>
</header>`;
}

function footer(snapshot, freshLine) {
  const meta = snapshot.meta;
  return `<footer class="site-footer">
  <div class="wrap footer-inner">
    <div class="footer-col">
      <strong>${APP_NAME}</strong>
      <p>AI 추천 등산로의 실제 보행 경로와 고도를 겹쳐, 내리막 경사와 무릎 하중을 미리 체험하는 지형 분석 서비스입니다.</p>
    </div>
    <div class="footer-col">
      <span class="foot-k">데이터 출처</span>
      <p>출처: <a href="https://www.genrank.com/ko-kr/c/places-travel-mountains" target="_blank" rel="noopener">GenRank.com</a> API v2 (${esc(meta.week_label)} · ${esc(meta.week_start)} 에디션 · 방법론 v${esc(meta.methodology_version)}) · 지도 데이터 © OpenStreetMap contributors (ODbL) · 고도 SRTM 30m (OpenTopoData) / Open-Meteo Elevation</p>
    </div>
    <div class="footer-col">
      <span class="foot-k">측정 주 · 갱신</span>
      <p>${esc(freshLine)} · 스냅샷 ${esc(meta.week_label)} (${esc(meta.week_start)}~) · <a href="/methodology">계산 방법과 한계</a> · <a href="/sitemap.xml">사이트맵</a></p>
    </div>
  </div>
  <div class="wrap footer-base">
    <span>무릎 부하 추정식 v1.0 · 참고용 추정치이며 의학적 진단이 아닙니다.</span>
    <span>© 2026 ${APP_NAME}</span>
  </div>
</footer>`;
}

/* ------------------------------------------------------------- course card */

export function courseCard(c, opts = {}) {
  const down = Number(c.max_down_pct);
  const hot = down >= 12;
  const ai = aiLine(c);
  return `<article class="card course-card" data-slug="${esc(c.slug)}" data-down="${down}" data-rev="${c.reversal_score}" data-ease="${c.ease_level}" data-rank="${c.rank}" data-name="${esc(c.name)}" data-region="${esc(c.region)}">
    <div class="card-top">
      <span class="region">${ICONS.pin}${esc(c.region)}</span>
      <span class="rank-pill">GenRank ${c.rank}위</span>
    </div>
    <h3 class="card-title"><a href="${courseUrl(c.slug)}">${esc(c.name)}</a></h3>
    <p class="card-ai"><span class="ai-tag">AI</span><span>${esc(ai)}</span></p>
    <div class="card-metrics">
      <div class="metric"><span class="m-k">최대 내리막</span><span class="m-v ${hot ? "is-hot" : "is-cool"}">${fmt(down, 1)}%</span></div>
      <div class="metric"><span class="m-k">누적 상승</span><span class="m-v">${int(c.gain_m)}m</span></div>
      <div class="metric metric-spark">${sparklineSvg(c)}</div>
    </div>
    <div class="card-foot">
      <span class="risk-chip risk-${riskClass(c.risk.key)}">${esc(c.risk.label)}</span>
      <span class="ratio">무릎 하중 ${fmt(c.knee_load_ratio, 1)}배</span>
      <span class="card-actions">
        <button type="button" class="icon-btn js-save" data-slug="${esc(c.slug)}" aria-label="${esc(c.name)} 내 코스에 저장" title="내 코스에 저장" aria-pressed="false">${ICONS.bookmark}</button>
        <button type="button" class="icon-btn js-compare" data-slug="${esc(c.slug)}" aria-label="${esc(c.name)} 비교에 담기" title="비교에 담기" aria-pressed="false">${ICONS.compare}</button>
        <a class="card-go" href="${courseUrl(c.slug)}" aria-label="${esc(c.name)} 자세히 보기">${ICONS.arrow}</a>
      </span>
    </div>
  </article>`;
}

/* -------------------------------------------------------------------- home */

export function renderHome(snapshot, fresh, base) {
  const meta = snapshot.meta;
  const courses = snapshot.courses;
  const hook = courses.find((c) => c.slug === meta.top_reversal[0]) || courses[0];
  const parentsN = courses.filter((c) => c.max_down_pct <= 10).length;
  const kneeN = courses.filter((c) => c.max_down_pct >= 12).length;
  const beginnerN = courses.filter((c) => c.ease_level >= 1).length;
  const hookQuote = hook.ease && hook.ease.length ? shortQuote(prettyQuote(hook.ease[0].text, hook), 86) : shortQuote(hook.entity_desc, 86);
  const canonical = absUrl(base, "/");
  const ogImage = absUrl(base, "/og/home.png");
  const title = "무릎 괜찮아요? — AI가 추천한 산, 실제 내리막 경사·무릎 하중 미리 체험";
  const description = `GenRank AI 6곳이 추천한 한국 산·등산로 ${courses.length}곳을 실제 보행 경로·SRTM 30m 고도로 분석했습니다. ${meta.week_label} 기준: AI가 ‘가볍다’고 한 ${hook.name}, 실제 최대 내리막 ${fmt(hook.max_down_pct)}%·추정 무릎 하중 ${fmt(hook.knee_load_ratio)}배. 코스별 경사 단면도와 경사 체험관을 무료로 확인하세요.`;

  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "WebApplication", name: APP_NAME, url: canonical,
      description, applicationCategory: "TravelApplication", operatingSystem: "Web", browserRequirements: "HTML5",
      inLanguage: "ko", isAccessibleForFree: true, dateModified: meta.generated_at,
      offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
      creator: { "@type": "Person", name: "김민중" },
      isBasedOn: "https://www.genrank.com/ko-kr/c/places-travel-mountains",
      citation: `GenRank.com API v2 · ${meta.week_label} · ${meta.week_start} 에디션 · 방법론 v${meta.methodology_version}`,
    },
    {
      "@context": "https://schema.org", "@type": "ItemList", name: `AI 추천 산행 코스 ${courses.length}곳 — 최대 내리막 경사 분석`,
      numberOfItems: courses.length,
      itemListElement: courses.slice(0, 10).map((c, i) => ({
        "@type": "ListItem", position: i + 1, url: absUrl(base, courseUrl(c.slug)), name: `${c.name} — 최대 내리막 ${fmt(c.max_down_pct)}%`,
      })),
    },
  ];

  const cards = courses.map((c) => courseCard(c)).join("\n");

  const content = `
<section class="hero wrap">
  <div class="hero-copy">
    <p class="eyebrow"><span class="eb-dot"></span>지형 분석 리포트 · AI 추천 vs 실제 경사</p>
    <h1>AI가 ‘가볍다’고 추천한 산,<br><em>실제 내리막</em>은 어땠을까요?</h1>
    <p class="lead">GenRank가 집계한 AI 6곳의 등산 추천과, OpenStreetMap 실제 보행로를 따라 잰 SRTM 30m 고도 단면을 겹쳤습니다. AI가 ‘초보·완만’이라 말한 코스의 내리막 500m 경사도와 무릎에 걸리는 하중을, 먼저 걸어 보기 전에 숫자로 확인하세요.</p>
    <div class="hero-cta">
      <a class="btn btn-primary" href="#courses">코스 분석 시작하기 ${ICONS.arrow}</a>
      <a class="btn btn-ghost" href="${courseUrl(hook.slug)}#experience">경사 체험관 열기</a>
    </div>
    <dl class="hero-facts">
      <div><dt>분석 코스</dt><dd>${courses.length}<small>곳</small></dd></div>
      <div><dt>AI 추천 질문</dt><dd>${meta.questions.length}<small>개</small></dd></div>
      <div><dt>AI 표면</dt><dd>${meta.model_names.length}<small>곳</small></dd></div>
      <div><dt>측정 주</dt><dd>${esc(meta.week_label)}</dd></div>
    </dl>
  </div>
  <aside class="hook-card" aria-labelledby="hook-title">
    <div class="hook-head"><span class="kicker">오늘의 경사 주의 코스</span><span class="rank-pill">GenRank 산·등산로 ${hook.rank}위</span></div>
    <h2 class="hook-title" id="hook-title"><a href="${courseUrl(hook.slug)}">${esc(hook.name)}</a></h2>
    <p class="hook-region">${esc(hook.region)} · 최대 반전 지수 ${fmt(hook.reversal_score, 0)}</p>
    <div class="hook-profile">${profileSvg(hook, { width: 640, height: 236 })}</div>
    <p class="hook-quote"><span class="q-tag">AI의 말</span>“${esc(hookQuote)}”</p>
    <dl class="hook-stats">
      <div><dt>최대 내리막</dt><dd class="is-hot">−${fmt(hook.max_down_pct)}%<small>${fmt(angleOf(hook.max_down_pct))}° · 500m</small></dd></div>
      <div><dt>누적 상승</dt><dd>+${int(hook.gain_m)}m</dd></div>
      <div><dt>추정 무릎 하중</dt><dd>${fmt(hook.knee_load_ratio)}배</dd></div>
      <div><dt>${gradeLabel(hook)} 예상 시간</dt><dd>${etaText(hook.rt_min)}</dd></div>
    </dl>
    <a class="btn btn-primary btn-block" href="${courseUrl(hook.slug)}#experience">경사 체험관에서 직접 느껴보기 ${ICONS.arrow}</a>
  </aside>
</section>

<section class="wrap section" id="courses">
  <div class="section-head">
    <div><p class="eyebrow">코스 목록</p><h2>내 몸에 맞는 산행을 고르세요</h2></div>
    <p class="section-note">최대 내리막은 정상까지 올라간 길을 그대로 내려올 때 가장 가파른 <strong>${hook.window_m}m 지속 구간</strong>의 평균 경사입니다. 칩을 누르면 바로 걸러지고 정렬됩니다.</p>
  </div>
  <div class="filter-row" role="group" aria-label="내 몸 필터">
    <button type="button" class="chip is-active" data-filter="all" aria-pressed="true">전체 <b>${courses.length}</b></button>
    <button type="button" class="chip" data-filter="parents" aria-pressed="false">부모님과 (최대 10%↓) <b>${parentsN}</b></button>
    <button type="button" class="chip" data-filter="knee" aria-pressed="false">무릎 조심 (내리막 12%↑) <b>${kneeN}</b></button>
    <button type="button" class="chip" data-filter="reversal" aria-pressed="false">반전 큰 순</button>
    <button type="button" class="chip" data-filter="beginner" aria-pressed="false">초보·가벼운 언급 <b>${beginnerN}</b></button>
  </div>
  <p class="filter-status" id="filter-status" aria-live="polite">${courses.length}개 코스 · 최대 내리막 10% 이하 ${parentsN}곳 · 12% 이상 ${kneeN}곳</p>
  <div class="grid" id="course-grid">
${cards}
  </div>
</section>

<section class="wrap section section-steps">
  <div class="section-head"><div><p class="eyebrow">다음 행동 3단계</p><h2>오늘 산행 전에 이렇게 써 보세요</h2></div></div>
  <ol class="steps">
    <li class="step-card"><span class="step-n">1</span><h3>내 몸에 맞는 코스 고르기</h3><p>위 필터에서 <strong>부모님과</strong> 또는 <strong>무릎 조심</strong>을 누르면 최대 내리막 기준으로 코스가 걸러집니다. <a href="#courses">코스 목록으로</a></p></li>
    <li class="step-card"><span class="step-n">2</span><h3>경사 체험관에서 직접 느끼기</h3><p>코스 상세에서 <strong>최대 내리막</strong>을 슬라이더나 스마트폰 기울기 센서로 맞춰 보고, 각도·무릎 하중을 눈으로 확인하세요. <a href="${courseUrl(hook.slug)}#experience">${esc(hook.short)} 체험관</a></p></li>
    <li class="step-card"><span class="step-n">3</span><h3>저장하고 나란히 비교하기</h3><p>카드의 북마크·비교 버튼으로 후보를 담고, <a href="/compare">비교 화면</a>에서 고도 단면과 무릎 하중을 나란히 봅니다.</p></li>
  </ol>
</section>

<section class="wrap section section-how">
  <div class="how-card">
    <div>
      <p class="eyebrow">이 숫자는 어디서 왔나</p>
      <h2>AI 추천은 GenRank에서, 경사는 실제 지형에서</h2>
      <p>AI 추천 순위·응답 원문·인용 출처는 <a href="https://www.genrank.com/ko-kr/c/places-travel-mountains" target="_blank" rel="noopener">GenRank.com API v2</a>의 <strong>${esc(meta.week_label)}</strong> 측정 결과 그대로입니다. 경사 단면은 각 코스의 실제 들머리→정상 보행로(OpenStreetMap)를 따라 SRTM 30m 고도를 샘플링해 계산했습니다. 가짜 수치나 임의 보정은 없습니다.</p>
      <p class="how-links"><a href="/methodology">데이터 출처·공식·한계 자세히 보기 ${ICONS.arrow}</a></p>
    </div>
    <ul class="how-list">
      <li><strong>GenRank API v2</strong><span>산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳 순위 · 질문 ${meta.questions.length}개 × AI ${meta.model_names.length}곳 응답 원문 <em>(측정 주 ${esc(meta.week_label)})</em></span></li>
      <li><strong>OpenStreetMap 보행로</strong><span>들머리에서 정상까지 실제 way 연결 그래프 최단 경로 — 계단·임도를 포함한 보행 가능 경로</span></li>
      <li><strong>SRTM 30m 고도</strong><span>경로를 16~30개 지점으로 나눠 받은 실제 표고. 500m 지속 구간의 평균 기울기를 경사도(%)로 사용</span></li>
      <li><strong>무릎 하중 추정식</strong><span>평지 1.2배 기준, 내리막 경사도 d%에 0.08·d + 0.003·d² 가산 (35% 상한) — 참고용 추정치</span></li>
    </ul>
  </div>
</section>`;

  return layout({
    title, description, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive: "home", base, page: "home",
    scriptData: clientData(snapshot, base),
  });
}

/* ----------------------------------------------------------------- courses */

export function renderCourses(snapshot, fresh, base, query = "") {
  const meta = snapshot.meta;
  const q = String(query || "").trim();
  const qn = q.replace(/\s+/g, "").toLowerCase();
  const list = qn ? snapshot.courses.filter((c) => [c.name, c.short, c.region, c.entity, c.start_name, c.end_name, c.entity_desc].join(" ").replace(/\s+/g, "").toLowerCase().includes(qn)) : snapshot.courses;
  const cards = list.map((c) => courseCard(c)).join("\n");
  const canonical = absUrl(base, "/courses");
  const title = `등산 코스 ${snapshot.courses.length}곳 — 최대 내리막 경사·무릎 하중 분석 | ${APP_NAME}`;
  const description = `AI가 추천한 한국 산·등산로 ${snapshot.courses.length}곳의 실제 최대 내리막 경사, 누적 상승, 무릎 하중을 한 화면에서 비교하세요. ${meta.week_label} GenRank 측정 기준.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: `등산 코스 ${snapshot.courses.length}곳 경사 분석`, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">지형 분석</a> / 코스 탐색</p>
  <h1>등산 코스 ${snapshot.courses.length}곳, 경사부터 보세요</h1>
  <p class="lead">AI가 ‘가볍다’고 말한 순간과 실제 내리막 경사가 얼마나 다른지, 코스마다의 고도 단면·무릎 하중과 함께 비교합니다.</p>
  <form class="search search-big" action="/courses" method="get" role="search">
    <span class="search-ic">${ICONS.search}</span>
    <input type="search" name="q" value="${esc(q)}" placeholder="산 이름 또는 코스 검색 (예: 인왕산, 성판악)" aria-label="코스 검색" autocomplete="off">
    <button type="submit" class="btn btn-primary btn-sm">검색</button>
  </form>
</section>
<section class="wrap section section-courses">
  <div class="filter-row" role="group" aria-label="내 몸 필터">
    <button type="button" class="chip is-active" data-filter="all" aria-pressed="true">전체 <b>${list.length}</b></button>
    <button type="button" class="chip" data-filter="parents" aria-pressed="false">부모님과 (최대 10%↓)</button>
    <button type="button" class="chip" data-filter="knee" aria-pressed="false">무릎 조심 (내리막 12%↑)</button>
    <button type="button" class="chip" data-filter="reversal" aria-pressed="false">반전 큰 순</button>
    <button type="button" class="chip" data-filter="beginner" aria-pressed="false">초보·가벼운 언급</button>
  </div>
  <p class="filter-status" id="filter-status" aria-live="polite">${q ? `‘${esc(q)}’ 검색 결과 ${list.length}개 코스` : `${list.length}개 코스`}</p>
  ${list.length ? `<div class="grid" id="course-grid">\n${cards}\n</div>` : `<div class="empty-state"><h2>‘${esc(q)}’에 맞는 코스를 찾지 못했어요</h2><p>산 이름이나 지역으로 다시 검색하거나 <a href="/courses">전체 ${snapshot.courses.length}개 코스</a>를 둘러보세요.</p></div>`}
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/courses.png"), jsonLd, content, snapshot, fresh, navActive: "courses", base, page: "courses", scriptData: clientData(snapshot, base), noindex: !!q });
}

/* ------------------------------------------------------------------ detail */

export function renderCourse(snapshot, course, fresh, base, allCourses) {
  const meta = snapshot.meta;
  const c = course;
  const down = c.max_down_pct;
  const deg = angleOf(down);
  const hot = down >= 12;
  const canonical = absUrl(base, courseUrl(c.slug));
  const ogImage = absUrl(base, `/og/course-${c.slug}.png`);
  const title = `${c.name} — 최대 내리막 ${fmt(down)}% · 무릎 하중 ${fmt(c.knee_load_ratio)}배 | ${APP_NAME}`;
  const aiBest = (c.ease || []).find((e) => e.source !== "GenRank AI 설명" && e.text);
  const desc = `AI가 추천한 ${c.name}(${c.region}). 실제 보행로 ${fmt(c.dist_km)}km·누적 상승 ${int(c.gain_m)}m, 최대 내리막 ${fmt(down)}%(경사각 ${fmt(deg)}°, ${c.window_m}m 지속 구간), 추정 무릎 하중 ${fmt(c.knee_load_ratio)}배. ${meta.week_label} GenRank AI 추천 근거·인용 출처와 경사 체험관을 확인하세요.`;

  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "TouristAttraction", name: c.name, description: desc, url: canonical,
      touristType: ["등산", "트레킹"], isAccessibleForFree: true,
      geo: { "@type": "GeoCoordinates", latitude: c.end[0], longitude: c.end[1] },
      address: { "@type": "PostalAddress", addressCountry: "KR", addressRegion: c.region },
      image: ogImage,
      isBasedOn: `https://www.genrank.com/ko-kr/e/${encodeURIComponent(c.entity_slug || c.entity)}`,
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: APP_NAME, item: absUrl(base, "/") },
        { "@type": "ListItem", position: 2, name: "코스 탐색", item: absUrl(base, "/courses") },
        { "@type": "ListItem", position: 3, name: c.name, item: canonical },
      ],
    },
  ];

  const entityUrl = `https://www.genrank.com/ko-kr/e/${encodeURIComponent(c.entity_slug || c.entity)}`;
  const catUrl = `https://www.genrank.com/ko-kr/c/${c.cat_key || "places-travel-mountains"}`;
  const qUrl = (slug) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;

  const quoteRows = (c.quotes || []).map((q) => `<li class="quote-row">
      <div class="quote-head"><span class="model-pill">${esc(q.model)}</span><span class="quote-q">“${esc(q.q_text || q.q)}”</span>${q.rank ? `<span class="quote-rank">답변 내 ${q.rank}순위</span>` : `<span class="quote-rank">답변 본문 언급</span>`}</div>
      <p class="quote-text">${q.snippet ? esc(cleanMarkdown(q.snippet)) : `<span class="muted">GenRank가 이 모델의 답변에서 ‘${esc(c.entity)}’을 추천 엔티티로 집계했습니다. (원문 문장은 GenRank에서 확인)</span>`}</p>
      <a class="mini-link" href="${qUrl(q.q)}" target="_blank" rel="noopener">GenRank 질문 원문 ${ICONS.link}</a>
    </li>`).join("\n");

  const qstatRows = (c.qstats || []).slice(0, 4).map((q) => `<tr>
      <td><a href="${qUrl(q.slug)}" target="_blank" rel="noopener">${esc(q.text || q.slug)}</a></td>
      <td class="num">${q.inclusion != null ? Math.round(q.inclusion * 100) + "%" : "–"}</td>
      <td class="num">${q.mean_rank != null ? fmt(q.mean_rank, 1) + "위" : "–"}</td>
      <td class="num">${q.models_mentioning}/${q.models_total}</td>
    </tr>`).join("\n");

  const citRows = (c.citations || []).length
    ? `<ul class="cit-list">${c.citations.map((ci) => `<li><a href="${esc(ci.url)}" target="_blank" rel="noopener">${esc(ci.title || ci.domain || ci.url)}</a><span class="cit-domain">${esc(ci.domain || "")}</span></li>`).join("")}</ul>`
    : `<div class="cit-fallback"><p>이 코스의 이름이 직접 언급된 AI 답변 문장이 없어 개별 인용 URL은 없습니다. 대신 GenRank가 집계한 인용 출처 도메인은 아래와 같습니다.</p>${(c.sources || []).length ? `<ul class="src-chips">${c.sources.map((s) => `<li>${esc(s.domain)} <small>${s.answers || 0}회</small></li>`).join("")}</ul>` : ""}</div>`;

  const alts = (c.alternatives || []).map((s) => allCourses.find((x) => x.slug === s)).filter(Boolean);
  const altCards = alts.map((a) => `<a class="alt-card" href="${courseUrl(a.slug)}">
      <span class="alt-region">${esc(a.region)}</span>
      <strong>${esc(a.name)}</strong>
      <span class="alt-metrics"><span class="is-cool">최대 내리막 ${fmt(a.max_down_pct)}%</span><span>하중 ${fmt(a.knee_load_ratio)}배</span><span>${int(a.gain_m)}m↑</span></span>
      <span class="alt-go">${ICONS.arrow}</span>
    </a>`).join("\n");

  const content = `
<article class="course-detail" data-slug="${esc(c.slug)}">
<section class="wrap detail-head">
  <a class="back-link" href="/courses">${ICONS.back} 코스 목록</a>
  <div class="detail-head-grid">
    <div class="detail-title">
      <p class="eyebrow">${esc(c.region)} · GenRank ${esc(c.cat_name || "산 및 등산로")} ${c.rank}위 / ${c.total || "–"} · AI 추천 ${c.quotes.length}곳 응답</p>
      <h1>${esc(c.name)}</h1>
      <p class="detail-meta"><span>${c.start_name} → ${c.end_name}</span><span>${fmt(c.dist_km)}km (${gradeLabel(c)} ${fmt(c.oneway ? c.dist_km : c.dist_km * 2)}km)</span><span>누적 상승 ${int(c.gain_m)}m</span><span>${gradeLabel(c)} 예상 ${etaText(c.rt_min)}</span></p>
      <div class="verdict-grid">
        <div class="verdict verdict-ai">
          <span class="v-k">AI 추천 한 줄</span>
          <p class="v-ai">“${esc(aiBest ? shortQuote(prettyQuote(aiBest.text, c), 110) : shortQuote(c.entity_desc, 110))}”</p>
          <span class="v-src">${aiBest ? esc(aiBest.source) + " · " + esc(meta.week_label) : "GenRank AI 요약 · " + esc(meta.week_label)}</span>
        </div>
        <div class="verdict verdict-real ${hot ? "is-hot" : "is-cool"}">
          <span class="v-k">실제 경로에서 잰 값</span>
          <p class="v-real">최대 내리막 <strong>−${fmt(down)}%</strong> <small>(${fmt(deg)}°)</small></p>
          <span class="v-src">${c.window_m}m 지속 구간 평균 · ${fmt(c.steep_from_km)}~${fmt(c.steep_to_km)}km · 추정 무릎 하중 ${fmt(c.knee_load_ratio)}배</span>
        </div>
      </div>
      <div class="detail-actions">
        <button type="button" class="btn btn-ghost btn-sm js-save" data-slug="${esc(c.slug)}" aria-pressed="false">${ICONS.bookmark}<span>내 코스에 저장</span></button>
        <button type="button" class="btn btn-ghost btn-sm js-compare" data-slug="${esc(c.slug)}" aria-pressed="false">${ICONS.compare}<span>비교에 담기</span></button>
        <a class="btn btn-primary btn-sm" href="#experience">경사 체험관으로 ${ICONS.arrow}</a>
      </div>
    </div>
  </div>
</section>

<section class="wrap detail-main">
  <div class="detail-col">
    <div class="panel profile-panel" id="profile">
      <div class="panel-head"><div><p class="eyebrow">고도·경사 단면도</p><h2>어디서 가장 가파른가</h2></div><span class="legend"><i class="lg lg-hot"></i>최대 내리막 구간 <i class="lg lg-line"></i>고도</span></div>
      <div class="profile-wrap">
        ${profileSvg(c, { width: 760, height: 300 })}
        <input type="range" id="pf-range" class="pf-range" min="0" max="${(c.profile || []).length - 1}" value="0" step="1" aria-label="거리별 고도·경사 탐색">
        <div class="pf-readout" id="pf-readout" aria-live="polite">
          <div><span>거리</span><strong id="pf-km">0.00km</strong></div>
          <div><span>고도</span><strong id="pf-ele">${Math.round(c.min_ele_m)}m</strong></div>
          <div><span>구간 경사</span><strong id="pf-slope">–</strong></div>
          <div><span>하중 배수</span><strong id="pf-ratio">1.2배</strong></div>
        </div>
        <p class="pf-tip">그래프를 문지르거나 아래 슬라이더를 움직이면 거리별 고도·경사·하중 배수가 바뀝니다. 빗금 친 구간이 정상으로 가는 길을 되돌아 내려올 때 가장 가파른 곳입니다.</p>
      </div>
      <dl class="stat-table">
        <div><dt>최대 내리막 경사</dt><dd class="is-hot">−${fmt(down)}% <span class="risk-chip risk-${riskClass(c.risk.key)}">${esc(c.risk.label)}</span></dd><small>${fmt(c.steep_from_km)}~${fmt(c.steep_to_km)}km · ${c.window_m}m 평균</small></div>
        <div><dt>누적 상승 고도</dt><dd>+${int(c.gain_m)}m</dd><small>하산 시 누적 하강 ${int(c.loss_m + c.gain_m)}m</small></div>
        <div><dt>평균 오르막 경사</dt><dd>${fmt(c.avg_grade_pct)}%</dd><small>누적 상승 ÷ 거리</small></div>
        <div><dt>추정 무릎 하중</dt><dd>${fmt(c.knee_load_ratio)}배</dd><small>평지 보행 1.2배 대비 충격 계수</small></div>
        <div><dt>권장 보행 가이드</dt><dd class="guide">${esc(walkGuide(down))}</dd><small>보폭을 줄이면 무릎 충격이 줄어듭니다</small></div>
      </dl>
    </div>

    <div class="panel exp-panel" id="experience">
      <div class="panel-head"><div><p class="eyebrow">경사 체험관</p><h2>이 경사를 직접 걸어 본다면</h2></div><span class="exp-badge">체감 시뮬레이터</span></div>
      <div class="exp-grid">
        <div class="exp-stage">
          <svg id="exp-svg" class="exp-svg" viewBox="0 0 640 380" role="img" aria-label="경사면 위 등산객의 각도와 무릎 하중을 보여 주는 시뮬레이터" data-max-down="${down}" data-slug="${esc(c.slug)}">
            <defs>
              <linearGradient id="exp-slab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFE6D5"/><stop offset="1" stop-color="#D9CDB8"/></linearGradient>
              <linearGradient id="exp-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFC1A9"/><stop offset="1" stop-color="#B9AA8E"/></linearGradient>
            </defs>
            <line x1="28" y1="332" x2="612" y2="332" stroke="#D8CEBE" stroke-width="2"/>
            <g id="exp-ramp">
              <polygon id="exp-top" points="" fill="url(#exp-slab)" stroke="#1E3A2F" stroke-width="2" stroke-linejoin="round"/>
              <polygon id="exp-front" points="" fill="url(#exp-face)" stroke="#1E3A2F" stroke-width="2" stroke-linejoin="round"/>
              <line id="exp-back" x1="0" y1="0" x2="0" y2="0" stroke="#1E3A2F" stroke-width="1.4" opacity=".55"/>
            </g>
            <g id="exp-angle">
              <path id="exp-arc" d="" fill="none" stroke="#C85A32" stroke-width="2"/>
              <text id="exp-angle-text" x="0" y="0" class="exp-tag" fill="#C85A32">0.0°</text>
            </g>
            <g id="exp-hiker">
              <line id="exp-normal" x1="0" y1="0" x2="0" y2="0" stroke="#C85A32" stroke-width="1.4" stroke-dasharray="3 3"/>
              <rect x="-10" y="-78" width="16" height="34" rx="6" fill="#4D7C5F"/>
              <circle cx="0" cy="-92" r="10.5" fill="#1E3A2F"/>
              <line x1="0" y1="-82" x2="-2" y2="-44" stroke="#1E3A2F" stroke-width="9" stroke-linecap="round"/>
              <line x1="-1" y1="-74" x2="16" y2="-52" stroke="#1E3A2F" stroke-width="5.5" stroke-linecap="round"/>
              <line x1="16" y1="-52" x2="-16" y2="-24" stroke="#7A6A50" stroke-width="2.6" stroke-linecap="round"/>
              <line x1="-2" y1="-44" x2="12" y2="-24" stroke="#1E3A2F" stroke-width="6.5" stroke-linecap="round"/>
              <line x1="12" y1="-24" x2="4" y2="0" stroke="#1E3A2F" stroke-width="6" stroke-linecap="round"/>
              <line x1="-2" y1="-44" x2="-12" y2="-24" stroke="#1E3A2F" stroke-width="6.5" stroke-linecap="round"/>
              <line x1="-12" y1="-24" x2="-20" y2="0" stroke="#1E3A2F" stroke-width="6" stroke-linecap="round"/>
              <circle id="exp-knee" cx="12" cy="-24" r="6.5" fill="#C85A32" opacity=".9"/>
              <text x="22" y="-19" class="exp-tag" fill="#C85A32">무릎</text>
              <line id="exp-force" x1="0" y1="0" x2="0" y2="0" stroke="#C85A32" stroke-width="3" stroke-linecap="round"/>
            </g>
            <text id="exp-pct-big" x="318" y="64" text-anchor="middle" class="exp-big">0%</text>
            <text id="exp-deg-big" x="318" y="92" text-anchor="middle" class="exp-sub">평지 · 0.0° · 하중 1.2배</text>
          </svg>
        </div>
        <div class="exp-controls">
          <div class="exp-readouts">
            <div><span>경사도</span><strong id="exp-pct">0%</strong></div>
            <div><span>경사각</span><strong id="exp-deg">0.0°</strong></div>
            <div><span>추정 하중</span><strong id="exp-load">1.2배</strong></div>
            <div><span>70kg 기준</span><strong id="exp-kgf">84kgf</strong></div>
          </div>
          <label class="slider-label" for="exp-range"><span>경사 슬라이더</span><span>0% ~ 35%</span></label>
          <input type="range" id="exp-range" class="exp-range" min="0" max="35" step="0.5" value="${Math.min(35, Math.round(down * 10) / 10)}" aria-label="경사도 0에서 35퍼센트">
          <div class="exp-scale"><span>0% 평지</span><span>10%</span><span>20%</span><span>35% 급경사</span></div>
          <div class="exp-btns">
            <button type="button" class="btn btn-primary btn-sm" id="exp-set-max">이 코스 최대 내리막 −${fmt(down)}%로 맞추기</button>
            <button type="button" class="btn btn-ghost btn-sm" data-exp-preset="0">평지</button>
            <button type="button" class="btn btn-ghost btn-sm" data-exp-preset="10">10%</button>
            <button type="button" class="btn btn-ghost btn-sm" data-exp-preset="20">20%</button>
            <button type="button" class="btn btn-ghost btn-sm" id="sensor-btn">${ICONS.sensor}<span>스마트폰 기울기로 체험</span></button>
          </div>
          <p class="sensor-status" id="sensor-status" role="status">스마트폰을 손에 들고 이 버튼을 누르면 기기를 기울여 경사면을 직접 체험할 수 있어요. 센서가 없는 기기에서는 슬라이더로 이어서 체험합니다.</p>
          <p class="exp-note">경사도(%)는 수평 거리 100m당 높이 차이이고, 경사각은 tan⁻¹(경사도/100)입니다. <strong>${fmt(down)}%</strong>는 약 <strong>${fmt(deg)}°</strong>의 오르막·내리막입니다.</p>
        </div>
      </div>
    </div>

    <div class="panel calc-panel" id="knee-calc">
      <div class="panel-head"><div><p class="eyebrow">무릎 하중 계산기</p><h2>내 체중으로 보면 몇 배일까</h2></div><span class="exp-badge">참고 추정치</span></div>
      <div class="calc-grid">
        <div class="calc-controls">
          <label class="slider-label" for="weight-range"><span>체중</span><strong id="weight-val">70kg</strong></label>
          <input type="range" id="weight-range" class="exp-range" min="45" max="100" step="1" value="70" aria-label="체중 45에서 100킬로그램">
          <div class="exp-scale"><span>45kg</span><span>70kg</span><span>100kg</span></div>
          <p class="exp-note">평지 보행을 체중의 <strong>1.2배</strong>로 두고, 최대 내리막 <strong>−${fmt(down)}%</strong>(${fmt(deg)}°)에서의 무릎 하중 배수를 같은 공식으로 계산합니다. <em>생체역학 참고 추정치이며 의학적 진단이 아닙니다.</em></p>
        </div>
        <div class="calc-bars" aria-live="polite">
          <div class="bar-row">
            <div class="bar-head"><span>평지 보행</span><strong id="flat-kgf">84kgf</strong></div>
            <div class="bar-track"><div class="bar-fill bar-flat" id="bar-flat" style="width:16%"></div></div>
            <span class="bar-sub">체중의 1.2배</span>
          </div>
          <div class="bar-row">
            <div class="bar-head"><span>급경사 내리막 −${fmt(down)}%</span><strong class="is-hot" id="down-kgf">${Math.round(70 * c.knee_load_ratio)}kgf</strong></div>
            <div class="bar-track"><div class="bar-fill bar-down" id="bar-down" style="width:96%"></div></div>
            <span class="bar-sub">체중의 ${fmt(c.knee_load_ratio)}배 (35% 상한 기준)</span>
          </div>
          <p class="calc-tip" id="calc-tip">${esc(walkGuide(down))}</p>
        </div>
      </div>
    </div>
  </div>

  <aside class="detail-side">
    <div class="panel ai-panel" id="ai-evidence">
      <div class="panel-head"><div><p class="eyebrow">AI 6곳 추천 근거</p><h2>AI는 이 산을 어떻게 추천했나</h2></div></div>
      <div class="genrank-summary">
        <p class="gr-desc"><span class="q-tag">GenRank AI 요약</span>${esc(c.entity_desc || "설명 없음")}</p>
        <dl class="gr-facts">
          <div><dt>산 및 등산로 순위</dt><dd>${c.rank}위 <small>/ ${c.total || "–"}곳</small></dd></div>
          <div><dt>GenRank 점수</dt><dd>${fmt(c.score || 0)}</dd></div>
          <div><dt>4주 언급</dt><dd>${c.mentions_4w != null ? c.mentions_4w + "회" : "–"}</dd></div>
          <div><dt>측정 주</dt><dd>${esc(meta.week_label)}</dd></div>
        </dl>
        <p class="gr-links"><a href="${entityUrl}" target="_blank" rel="noopener">GenRank ‘${esc(c.entity)}’ 원문 ${ICONS.link}</a><a href="${catUrl}" target="_blank" rel="noopener">산 및 등산로 순위 ${ICONS.link}</a></p>
      </div>
      ${(c.qstats || []).length ? `<div class="qstat-wrap"><h3 class="sub-h">질문별 AI 합의 지표</h3><table class="qstats"><thead><tr><th>GenRank 질문</th><th>4주 언급률</th><th>평균 순위</th><th>언급 AI</th></tr></thead><tbody>${qstatRows}</tbody></table></div>` : ""}
      <h3 class="sub-h">AI 6곳이 남긴 실제 문장</h3>
      ${(c.quotes || []).length ? `<ul class="quote-list">${quoteRows}</ul>` : `<p class="muted small">GenRank의 이번 주 질문 응답 원문에서 ‘${esc(c.entity)}’이 직접 언급된 문장은 아직 확인되지 않았습니다. 위 질문별 합의 지표와 GenRank 원문을 참고하세요.</p>`}
      <h3 class="sub-h">인용 출처</h3>
      ${citRows}
      <p class="ai-foot">출처: <a href="${catUrl}" target="_blank" rel="noopener">GenRank.com</a> API v2 · ${esc(meta.week_label)} (${esc(meta.week_start)} 에디션) · 방법론 v${esc(meta.methodology_version)} · AI ${meta.model_names.length}곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing) 응답을 GenRank가 집계한 값입니다.</p>
    </div>

    <div class="panel source-panel">
      <h2>이 코스의 경사는 어떻게 쟀나</h2>
      <ul class="source-list">
        <li><span>경로</span><strong>${esc(c.start_name)} → ${esc(c.end_name)}</strong><small>OpenStreetMap 보행로 최단 경로 ${fmt(c.dist_km)}km · ${c.n_pts}개 지점</small></li>
        <li><span>고도</span><strong>${esc(c.elev_source || "SRTM 30m")}</strong><small>${int(c.min_ele_m)}m ~ ${int(c.max_ele_m)}m · ${fmt(c.raw_max_up_pct || c.max_up_pct)}% 단일 구간 최대(비표시 참고)</small></li>
        <li><span>경사 정의</span><strong>${c.window_m}m 지속 구간 평균</strong><small>지도 데이터·DEM 해상도 때문에 실제 계단 한 칸의 경사와 다를 수 있어요</small></li>
      </ul>
      <p class="source-note">※ 이 단면은 추정치입니다. 실제 계단 수·지자체 실측 표고와 다를 수 있으며, SRTM 30m 고도는 뾰족한 암봉 정상부를 실제보다 낮게 볼 수 있습니다. <a href="/methodology">계산 방법과 한계 ${ICONS.arrow}</a></p>
    </div>

    <div class="panel alt-panel">
      <div class="panel-head"><div><p class="eyebrow">대체 코스</p><h2>비슷한데 무릎은 더 편한 곳</h2></div></div>
      ${altCards || "<p class='muted'>대체 코스를 찾지 못했습니다.</p>"}
    </div>
  </aside>
</section>
</article>`;

  return layout({
    title, description: desc, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive: "courses", base, page: "detail",
    scriptData: clientData(snapshot, base),
  });
}

/* ----------------------------------------------------------------- compare */

export function compareTableHtml(snapshot, courses) {
  if (!courses.length) return "";
  const bestDown = Math.min(...courses.map((c) => c.max_down_pct));
  const rows = [
    ["최대 내리막 경사", (c) => `−${fmt(c.max_down_pct)}%`, (c) => c.max_down_pct === bestDown],
    ["경사각", (c) => `${fmt(angleOf(c.max_down_pct))}°`],
    ["구간 위치", (c) => `${fmt(c.steep_from_km)}~${fmt(c.steep_to_km)}km (${c.window_m}m)`],
    ["누적 상승 고도", (c) => `+${int(c.gain_m)}m`],
    ["거리", (c) => `${fmt(c.dist_km)}km (${gradeLabel(c)})`],
    ["평균 오르막 경사", (c) => `${fmt(c.avg_grade_pct)}%`],
    ["추정 무릎 하중", (c) => `${fmt(c.knee_load_ratio)}배`],
    ["70kg 기준 충격", (c) => `${int(70 * c.knee_load_ratio)}kgf`],
    ["예상 소요", (c) => etaText(c.rt_min)],
    ["무릎 위험 등급", (c) => c.risk.label],
    ["AI 완만 신호", (c) => (c.ease_level ? `${c.ease_level}개` : "없음")],
    ["GenRank 순위", (c) => `${c.rank}위`],
    ["권장 보행", (c) => walkGuide(c.max_down_pct)],
  ];
  return `<div class="cmp-table-wrap"><table class="cmp-table">
    <thead><tr><th scope="col">항목</th>${courses.map((c) => `<th scope="col"><a href="${courseUrl(c.slug)}">${esc(c.name)}</a><small>${esc(c.region)}</small></th>`).join("")}</tr></thead>
    <tbody>${rows.map(([label, fn, best]) => `<tr><th scope="row">${label}</th>${courses.map((c) => `<td class="${best && best(c) ? "is-best" : ""}">${esc(fn(c))}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

export function compareOverlaySvg(courses) {
  const W = 760, H = 300, pad = { l: 46, r: 18, t: 22, b: 32 };
  const colors = ["#1E3A2F", "#C85A32", "#4D7C5F"];
  const maxGain = Math.max(...courses.map((c) => c.max_ele_m - c.min_ele_m), 20);
  const paths = courses.map((c, idx) => {
    const pts = c.profile;
    const x = (km) => pad.l + (km / c.dist_km) * (W - pad.l - pad.r);
    const y = (ele) => pad.t + ((maxGain - (ele - pts[0].ele)) / maxGain) * (H - pad.t - pad.b);
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ");
    return `<path d="${d}" fill="none" stroke="${colors[idx % colors.length]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join("");
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${pad.l + f * (W - pad.l - pad.r)}" x2="${pad.l + f * (W - pad.l - pad.r)}" y1="${pad.t}" y2="${H - pad.b}" stroke="#E3D9C8" stroke-dasharray="2 4"/><text x="${pad.l + f * (W - pad.l - pad.r)}" y="${H - 9}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}" class="ax">${Math.round(f * 100)}%</text>`).join("");
  const legend = courses.map((c, idx) => `<span class="ov-lg"><i style="background:${colors[idx % colors.length]}"></i>${esc(c.short)}</span>`).join("");
  return `<div class="overlay-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="선택한 코스들의 상대 고도 단면 겹쳐 보기">
    ${grid}
    <text x="${pad.l - 8}" y="${pad.t + 8}" text-anchor="end" class="ax">고도</text>
    <text x="${pad.l - 8}" y="${H - pad.b}" text-anchor="end" class="ax">출발</text>
    ${paths}
  </svg><div class="ov-legend">${legend}<span class="ov-note">가로축 = 코스 거리 비율(0~100%), 세로축 = 출발점 기준 상승 고도(최대 ${Math.round(maxGain)}m)</span></div></div>`;
}

export function compareSummary(courses) {
  if (courses.length < 2) return "";
  const sorted = [...courses].sort((a, b) => a.max_down_pct - b.max_down_pct);
  const easiest = sorted[0];
  const hardest = sorted[sorted.length - 1];
  return `<p class="cmp-summary">이 중 <strong>${esc(easiest.name)}</strong>의 최대 내리막이 <strong>−${fmt(easiest.max_down_pct)}%</strong>로 가장 완만하고, <strong>${esc(hardest.name)}</strong>은 <strong>−${fmt(hardest.max_down_pct)}%</strong>(${fmt(angleOf(hardest.max_down_pct))}°)로 가장 가파릅니다. 무릎 하중 차이는 <strong>${fmt(hardest.knee_load_ratio / easiest.knee_load_ratio)}배</strong>입니다.</p>`;
}

export function renderCompare(snapshot, fresh, base, slugs) {
  const meta = snapshot.meta;
  let selected = [];
  if (slugs && slugs.length) selected = slugs.map((s) => snapshot.courses.find((c) => c.slug === s)).filter(Boolean).slice(0, 3);
  if (selected.length < 2) selected = meta.top_reversal.map((s) => snapshot.courses.find((c) => c.slug === s)).filter(Boolean).slice(0, 3);
  const canonical = absUrl(base, "/compare");
  const title = `코스 나란히 비교 — 최대 내리막·무릎 하중 | ${APP_NAME}`;
  const description = `고른 산행 코스 2~3곳의 최대 내리막 경사, 누적 상승, 무릎 하중, 고도 단면을 나란히 비교합니다. ${meta.week_label} GenRank AI 추천·실제 경로 분석 기준.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: "코스 비교", url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const picker = snapshot.courses.map((c) => {
    const on = selected.some((s) => s.slug === c.slug);
    return `<label class="pick ${on ? "is-on" : ""}"><input type="checkbox" class="js-cmp-pick" value="${esc(c.slug)}" ${on ? "checked" : ""}><span>${esc(c.name)}<small>${esc(c.region)} · ${fmt(c.max_down_pct)}%</small></span></label>`;
  }).join("\n");
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">지형 분석</a> / 코스 비교</p>
  <h1>두세 곳을 나란히 놓고 고르세요</h1>
  <p class="lead">고도 단면·최대 내리막·무릎 하중을 같은 눈금으로 비교합니다. 저장한 코스(북마크)와 비교 담기 버튼이 여기에 그대로 이어집니다. 최대 3곳.</p>
</section>
<section class="wrap section section-compare">
  <div class="panel picker-panel">
    <div class="panel-head"><div><p class="eyebrow">코스 고르기</p><h2>비교할 코스 (최대 3곳)</h2></div><span class="pick-count" id="cmp-pick-count">${selected.length}/3 선택</span></div>
    <div class="pick-grid" id="cmp-picker">${picker}</div>
  </div>
  <div id="compare-live" class="compare-live">
    ${compareSummary(selected)}
    <div class="panel cmp-chart-panel"><div class="panel-head"><div><p class="eyebrow">고도 단면 겹쳐 보기</p><h2>출발점 기준 상승 고도</h2></div></div>${compareOverlaySvg(selected)}</div>
    <div class="panel cmp-card-panel"><div class="cmp-cards">${selected.map((c) => `<a class="cmp-card" href="${courseUrl(c.slug)}"><span class="cmp-region">${esc(c.region)}</span><strong>${esc(c.name)}</strong><span class="cmp-num ${c.max_down_pct >= 12 ? "is-hot" : "is-cool"}">−${fmt(c.max_down_pct)}%</span><span class="cmp-ratio">무릎 하중 ${fmt(c.knee_load_ratio)}배 · ${etaText(c.rt_min)}</span></a>`).join("")}</div></div>
    ${compareTableHtml(snapshot, selected)}
  </div>
  <p class="cmp-share">이 비교를 공유할 링크: <code id="cmp-share-url">${esc(canonical + "?c=" + selected.map((c) => c.slug).join(","))}</code> <button type="button" class="btn btn-ghost btn-sm" id="cmp-copy">링크 복사</button></p>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/compare.png"), jsonLd, content, snapshot, fresh, navActive: "compare", base, page: "compare", scriptData: clientData(snapshot, base) });
}

/* ------------------------------------------------------------------- saved */

export function renderSaved(snapshot, fresh, base) {
  const meta = snapshot.meta;
  const canonical = absUrl(base, "/saved");
  const title = `내가 저장한 코스 · 비교 목록 | ${APP_NAME}`;
  const description = "북마크한 산행 코스와 비교 목록을 한 곳에서 봅니다. 저장한 코스의 최대 내리막 경사와 무릎 하중을 바로 확인하세요.";
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: "나의 기록", url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">지형 분석</a> / 나의 기록</p>
  <h1>저장한 코스와 비교 목록</h1>
  <p class="lead">북마크와 ‘비교에 담기’는 이 브라우저에만 저장됩니다(localStorage). 서버로 전송되지 않아요.</p>
</section>
<section class="wrap section">
  <div class="panel saved-panel">
    <div class="panel-head"><div><p class="eyebrow">내 코스</p><h2>저장한 코스 <span id="saved-count" class="count-pill">0</span></h2></div><a class="btn btn-ghost btn-sm" href="/courses">코스 더 둘러보기</a></div>
    <div id="saved-list" class="saved-list"><p class="saved-empty">아직 저장한 코스가 없습니다. <a href="/courses">코스 목록</a>에서 카드의 북마크 아이콘을 눌러 담아 보세요.</p></div>
  </div>
  <div class="panel saved-panel">
    <div class="panel-head"><div><p class="eyebrow">비교 목록</p><h2>비교에 담은 코스 <span id="cmp-list-count" class="count-pill">0</span></h2></div><a class="btn btn-primary btn-sm" href="/compare">비교 화면 열기 ${ICONS.arrow}</a></div>
    <div id="cmp-list" class="saved-list"><p class="saved-empty">비교에 담은 코스가 없습니다. 카드의 비교 아이콘을 누르면 여기에 모입니다.</p></div>
  </div>
  <p class="saved-note">GenRank 측정 주 ${esc(meta.week_label)} 스냅샷 기준입니다. <a href="/methodology">데이터 출처와 한계</a></p>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/saved.png"), jsonLd, content, snapshot, fresh, navActive: "saved", base, page: "saved", scriptData: clientData(snapshot, base), noindex: true });
}

/* ------------------------------------------------------------- methodology */

export function renderMethodology(snapshot, fresh, base) {
  const meta = snapshot.meta;
  const canonical = absUrl(base, "/methodology");
  const ogImage = absUrl(base, "/og/methodology.png");
  const title = `데이터 출처와 계산 방법 — GenRank API v2 · OpenStreetMap · SRTM 30m | ${APP_NAME}`;
  const description = `무릎 괜찮아요?의 모든 숫자가 만들어지는 과정: GenRank API v2(${meta.week_label}, 방법론 v${meta.methodology_version}) AI 추천, OpenStreetMap 보행로, SRTM 30m 고도, 500m 지속 경사 정의, 무릎 하중 추정식과 한계를 투명하게 공개합니다.`;
  const jsonLd = [{
    "@context": "https://schema.org", "@type": "TechArticle", headline: "데이터 출처와 계산 방법", url: canonical, description,
    inLanguage: "ko", dateModified: meta.generated_at, author: { "@type": "Person", name: "김민중" },
    isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") },
  }];
  const cat = meta.categories["places-travel-mountains"];
  const qRows = meta.questions.map((q) => `<tr><td><a href="https://www.genrank.com/ko-kr/q/${encodeURIComponent(q.slug)}" target="_blank" rel="noopener">${esc(q.text)}</a><code>${esc(q.slug)}</code></td><td class="num">${q.weeks_measured || "–"}주</td><td class="num">${q.answers}개 응답</td></tr>`).join("");
  const sample = meta.questions.map((q) => q.sample ? `<blockquote class="sample"><p class="sample-head">${esc(q.text)} · <strong>${esc(q.sample.model)}</strong> 응답 예시 <small>(${esc(q.sample.measured_at || "")})</small></p><p>${esc(cleanMarkdown(q.sample.text))}</p></blockquote>` : "").join("");
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">지형 분석</a> / 무릎 건강 가이드</p>
  <h1>데이터 출처와 계산 방법</h1>
  <p class="lead">이 서비스의 모든 숫자는 세 가지 실제 공개 데이터에서 나옵니다: <strong>GenRank.com API v2</strong>의 AI 추천, <strong>OpenStreetMap</strong>의 실제 보행로, <strong>SRTM 30m</strong> 고도. 가짜 수치나 임의 보정은 없으며, 추정치는 추정치라고 표시합니다.</p>
</section>
<section class="wrap method">
  <div class="panel">
    <h2>1. AI 추천 — GenRank API v2</h2>
    <p>GenRank는 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)에 같은 질문을 던지고, 답변 속 추천 엔티티·순위·인용 출처를 매주 집계합니다. 무릎 괜찮아요?는 <strong>${esc(meta.week_label)}</strong>(${esc(meta.week_start)} 에디션, 방법론 v${esc(meta.methodology_version)})에 완료된 측정을 사전 스냅샷(<code>src/snapshot.json</code>)으로 담았고, Worker는 1시간에 한 번 <code>/runs?language=ko&amp;weeks=2</code>로 최신 완료 주만 가볍게 확인합니다. API 키는 Cloudflare Worker 시크릿에만 있으며 브라우저·소스·스냅샷 어디에도 없습니다.</p>
    <table class="method-table">
      <thead><tr><th>사용한 GenRank API v2 경로 (Base <code>https://www.genrank.com/api/v2</code>)</th><th>쓰임</th></tr></thead>
      <tbody>
        <tr><td><code>GET /runs?language=ko&amp;weeks=2</code></td><td>런타임 최신 완료 주 신선도 확인(1시간 캐시, 실패 시 스냅샷 주 표시)</td></tr>
        <tr><td><code>GET /categories/places-travel-mountains/rankings?language=ko&amp;limit=100&amp;offset=…</code></td><td>‘산 및 등산로’ ${cat.total}곳 순위·점수·전주 대비 (${esc(cat.week_start)} 주)</td></tr>
        <tr><td><code>GET /categories/places-travel-parks/rankings?language=ko&amp;limit=100&amp;offset=…</code></td><td>‘국립공원’ ${meta.categories["places-travel-parks"].total}곳 순위(월악산 국립공원 보조)</td></tr>
        <tr><td><code>GET /questions/{slug}/results?language=ko</code></td><td>산 카테고리 질문 ${meta.questions.length}개의 AI 6곳 응답 원문·추천 엔티티·순위·인용</td></tr>
        <tr><td><code>GET /entities/{id}/overview?language=ko</code></td><td>코스별 AI 설명·질문별 4주 언급률·평균 순위·인용 도메인</td></tr>
        <tr><td><code>GET /categories/places-travel-mountains/questions?language=ko</code></td><td>질문 목록·측정 주수</td></tr>
      </tbody>
    </table>
    <h3>분석한 GenRank 질문 ${meta.questions.length}개</h3>
    <table class="method-table"><thead><tr><th>질문</th><th>측정</th><th>응답</th></tr></thead><tbody>${qRows}</tbody></table>
    <p class="muted small">GenRank의 엔티티 설명(‘GenRank AI 요약’)은 GenRank가 제공한 요약문이며, ‘AI 완만 신호’는 ① 이 설명에 ‘가볍다·완만’ 같은 표현이 있는지 ② AI 응답 문장이 이 코스를 ‘쉬움·부담 없음·가볍다’로 소개하는지 ③ ‘초보자에게 가장 좋은 등산 코스는?’ 질문에서 답변 엔티티로 추천됐는지를 셉니다. 부정 표현(“초보에게 빡셀 수 있으므로” 등)은 제외합니다.</p>
  </div>

  <div class="panel">
    <h2>2. 실제 보행로 — OpenStreetMap</h2>
    <p>코스마다 <strong>들머리에서 정상(또는 종점)까지</strong>의 좌표를 OpenStreetMap(Nominatim·Overpass)에서 확인하고, 해당 지역의 보행 가능한 길(<code>highway=path·footway·steps·track·pedestrian·bridleway</code> + 연결에 필요한 도로)로 그래프를 만든 뒤, 두 지점을 잇는 최단 보행 경로를 Dijkstra로 계산했습니다. 비법정탐방로(<code>access=no</code>)는 제외했습니다.</p>
    <ul class="method-list">
      <li>경로는 지도에 그려진 실제 보행로를 따르지만, <strong>가장 짧은 경로</strong>이므로 현장 안내판의 추천 코스와 다를 수 있습니다.</li>
      <li>도심 산(아차산·인왕산·남산 등)은 지하철역에서 출발해 골목·계단을 포함합니다.</li>
      <li>‘왕복’ 코스는 정상까지 오른 길을 그대로 되돌아 내려온다고 가정합니다. ‘편도’로 표시된 길(북한산 둘레길 1구간, 오대산 선재길)은 편도 기준입니다.</li>
    </ul>
  </div>

  <div class="panel">
    <h2>3. 고도 — SRTM 30m (실패 시 Open-Meteo Copernicus 90m)</h2>
    <p>경로를 <strong>16~30개 지점</strong>으로 등거리 샘플링하고, 각 지점의 실제 표고를 <a href="https://www.opentopodata.org/" target="_blank" rel="noopener">OpenTopoData의 SRTM 30m</a>에서 받았습니다. 일부 구간은 <a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noopener">Open-Meteo Elevation API</a>(Copernicus DEM 90m)를 사용했으며, 어떤 소스를 썼는지 코스마다 표시합니다.</p>
    <ul class="method-list">
      <li>SRTM은 2000년 위성 레이더 측정 기반 30m 격자이며, 뾰족한 암봉 정상부 고도를 실제 표고보다 낮게 볼 수 있습니다.</li>
      <li>지도에 그려진 보행로와 위성 격자 사이에 오차가 있어, 실제 계단 수·경사와 정확히 같지는 않습니다. 이 서비스의 단면은 <strong>추정 단면</strong>입니다.</li>
      <li>단면은 들머리(0km)에서 정상·종점까지의 상행 고도이며, 하행 시에는 같은 경사를 반대 방향으로 내려옵니다.</li>
    </ul>
  </div>

  <div class="panel">
    <h2>4. 경사도와 무릎 하중 — 공식 그대로</h2>
    <div class="formula-box">
      <p><strong>① 구간 평균 경사(%)</strong> = (고도 변화 m ÷ 수평 이동 거리 m) × 100</p>
      <p><strong>② 최대 내리막 경사</strong> = 지도 추적 고도를 3점 평활한 뒤, <strong>${snapshot.courses[0].window_m}m 이상 지속되는 창</strong> 중 가장 가파른 평균 경사. 짧은 한 칸의 DEM 튐(수직 절벽 오차)을 완화하고 ‘이어서 내려오는 급경사’를 보기 위해서입니다. 단일 130m 구간 최대값은 방법론 표에만 참고로 남겼습니다.</p>
      <p><strong>③ 경사각</strong> = tan⁻¹(경사도 ÷ 100). 예: 34.2% → ${fmt(angleOf(34.2))}°</p>
      <p><strong>④ 무릎 하중 배수</strong> = 1.2 + 0.08·d + 0.003·d² &nbsp;(d = 최대 내리막 경사 %, <strong>35% 상한</strong>). 평지는 체중의 1.2배, 급경사 내리막일수록 커지는 참고 추정식입니다. 70kg·최대 내리막에서의 kgf = 70 × 배수.</p>
      <p><strong>⑤ 반전 지수</strong> = 최대 내리막 경사(%) + 14 × AI 완만 신호(0~3). ‘AI는 가볍다는데 실제로는 가파른’ 정도를 정렬하기 위한 자체 지표입니다.</p>
      <p><strong>⑥ 위험 등급</strong> — 낮음: 12% 미만 · 주의: 12~20% · 높음: 20~30% · 매우 높음: 30% 이상(500m 지속 기준).</p>
    </div>
    <p class="muted small">※ 무릎 하중 배수는 생체역학 문헌에서 알려진 범위(평지 보행 약 1~1.5배, 계단·급경사 내리막에서 수 배)를 바탕으로 만든 <strong>참고용 추정식</strong>이며 개인의 근력·연령·보행 습관·부상 이력에 따라 달라집니다. 의학적 진단이나 치료 지침이 아닙니다. 무릎 통증이 있다면 전문가와 상담하세요.</p>
  </div>

  <div class="panel">
    <h2>5. 한계와 정직하게 말할 것</h2>
    <ul class="method-list">
      <li>AI 추천은 <strong>${esc(meta.week_label)}</strong> 시점의 6개 AI 표면 응답 요약이며, 같은 질문에도 주마다 답이 달라질 수 있습니다. GenRank ⓘ 측정 주·방법론 버전을 함께 표기합니다.</li>
      <li>OpenStreetMap 경로·SRTM 고도는 실제 등산로 안내도와 다를 수 있고, 통제·변경된 구간을 반영하지 못할 수 있습니다. 산행 전 국립공원공단·지자체 공지를 확인하세요.</li>
      <li>‘AI의 말’ 인용문은 각 AI 응답 문장을 짧게 잘라 보여 주며, 문맥을 단순화할 수 있습니다. 원문은 GenRank의 질문 원문 링크에서 확인할 수 있습니다.</li>
      <li>일부 코스(월악산·속리산·수락산·불암산·마니산 등)는 이번 주 산 카테고리 질문 응답 원문에서 이름이 직접 언급된 문장이 아직 없어, 질문별 합의 지표·GenRank AI 요약·인용 도메인만 보여 줍니다.</li>
    </ul>
  </div>

  <div class="panel">
    <h2>6. GenRank 질문별 실제 응답 예시 (원문 일부)</h2>
    ${sample}
    <p class="muted small">원문 전체는 <a href="https://www.genrank.com/ko-kr/c/places-travel-mountains" target="_blank" rel="noopener">GenRank.com</a>에서 확인하세요. 출처: GenRank.com API v2 · 측정 주 ${esc(meta.week_label)} (${esc(meta.week_start)} 에디션) · 방법론 v${esc(meta.methodology_version)}</p>
  </div>
</section>`;
  return layout({ title, description, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive: "methodology", base, page: "methodology", scriptData: clientData(snapshot, base) });
}

/* ----------------------------------------------------------- 404 / robots */

export function renderNotFound(snapshot, fresh, base) {
  const title = `페이지를 찾을 수 없어요 | ${APP_NAME}`;
  const description = "요청하신 코스나 페이지를 찾을 수 없습니다. 코스 목록에서 다시 찾아보세요.";
  const content = `<section class="wrap page-head notfound">
    <p class="eyebrow">404</p><h1>요청하신 페이지를 찾을 수 없어요</h1>
    <p class="lead">주소가 바뀌었거나 없는 코스입니다. <a href="/courses">코스 ${snapshot.courses.length}곳</a>에서 다시 찾아보세요.</p>
    <p><a class="btn btn-primary" href="/">지형 분석 홈으로 ${ICONS.arrow}</a></p>
  </section>`;
  return layout({ title, description, canonical: absUrl(base, "/404"), ogImage: absUrl(base, "/og/home.png"), jsonLd: [], content, snapshot, fresh, navActive: "", base, page: "404", noindex: true });
}

export function renderRobots(base) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${absUrl(base, "/sitemap.xml")}\n`;
}

export function renderSitemap(snapshot, base) {
  const meta = snapshot.meta;
  const urls = [
    ["/", "weekly", "1.0"],
    ["/courses", "weekly", "0.9"],
    ["/compare", "weekly", "0.7"],
    ["/methodology", "monthly", "0.8"],
    ...snapshot.courses.map((c) => [courseUrl(c.slug), "weekly", "0.9"]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map(([p, freq, pri]) => `  <url><loc>${esc(absUrl(base, p))}</loc><lastmod>${meta.week_start}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`).join("\n") +
    `\n</urlset>\n`;
}
