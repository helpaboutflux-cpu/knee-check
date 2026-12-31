// SSR rendering for Slope (슬로프) — every page is complete HTML without JavaScript.
import { esc, fmt, int, angleOf, kneeRatio, sparklineSvg, profileSvg, classOf, ICONS, COLORS } from "./svg.js";
import { weatherFor, unknownWeather, weatherSummaryText, WEATHER_RULES } from "./weather.js";
import { LEVEL_SYSTEM, LEVEL_RULES, FEEL_OPTS, FEEL_LABEL, courseTier, levelInfo } from "./level.js";

export const APP_NAME = "Slope";
export const APP_NAME_KO = "슬로프";
export const APP_TAGLINE = "AI 추천 산 · 실제 내리막 경사 실측";
export const VERSION = "1.2.2";

// Menu order: 내 레벨 → 코스 탐색 → 내 무릎 맞춤 → 비교 → 경사 체험관 (경사 체험관 is ALWAYS last)
export const NAV = [
  ["level", "/level", "내 레벨"],
  ["courses", "/courses", "코스 탐색"],
  ["match", "/match", "내 무릎 맞춤"],
  ["compare", "/compare", "비교"],
  ["experience", "/experience", "경사 체험관"],
];

export const KNEE_OPTS = [["ok", "괜찮음"], ["sting", "살짝 시큰"], ["protect", "보호 필요"]];
export const TIME_OPTS = [["2h", "2시간 이내"], ["3h", "3시간 이내"], ["any", "무관"]];
export const WHO_OPTS = [["solo", "혼자·숙련"], ["parents", "부모님·초보"]];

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

// Real, public GenRank.com pages (same URLs the detail page cites). Used wherever data is shown.
export const GENRANK_WEB = "https://www.genrank.com/ko-kr";
export const GENRANK_CATEGORY_URL = `${GENRANK_WEB}/c/places-travel-mountains`;
export function genrankEntityUrl(c) { return `${GENRANK_WEB}/e/${encodeURIComponent(c.entity_slug || c.entity)}`; }
export function genrankQuestionUrl(slug) { return `${GENRANK_WEB}/q/${encodeURIComponent(slug)}`; }
export function genrankQuestionLinks(meta) {
  return (meta.questions || []).map((q) => `<a href="${esc(genrankQuestionUrl(q.slug))}" target="_blank" rel="noopener">${esc(q.text)}</a>`).join(" · ");
}
export function genrankEntityLink(c, label) {
  return `<a href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener">${esc(label || `${c.entity} GenRank 원문`)}</a>`;
}

/* --------------------------------------- "AI 평가 vs 실제 경사" (v1.2.2) */

// Words that show the AI described the mountain as easy / gentle / beginner-friendly.
const EASE_WORD_RE = /(완만|쉬움|쉬운|쉽게|가볍|부담\s*없|초보|산책|편안|수월|쉽)/;

/**
 * Pick the real AI answer text that recommended/evaluated this mountain, paired with the measured slope.
 * Priority: ① AI model answer with an ease word (GenRank `ease`) ② first real AI answer snippet (`quotes`)
 * ③ GenRank AI description (ease / entity_desc). Nothing is invented: every string comes from the snapshot.
 * @returns {{kind:"answer"|"desc", source:string, text:string, tag:string, qText:string, qSlug:string}}
 */
export function aiEvidence(course, maxLen = 86) {
  const ease = (course.ease || []).filter((e) => e && e.text);
  const modelEase = ease.find((e) => e.source !== "GenRank AI 설명" && EASE_WORD_RE.test(`${prettyQuote(e.text, course)} ${(e.words || []).join(" ")}`));
  if (modelEase) {
    return { kind: "answer", source: modelEase.source, text: shortQuote(prettyQuote(modelEase.text, course), maxLen), tag: "쉬움·완만 평가", qText: "", qSlug: "" };
  }
  const q = (course.quotes || []).find((x) => x && x.snippet && cleanMarkdown(x.snippet).length > 3);
  if (q) {
    return { kind: "answer", source: q.model, text: shortQuote(cleanMarkdown(q.snippet), maxLen), tag: "AI 추천 답변", qText: q.q_text || "", qSlug: q.q || "" };
  }
  if (ease[0]) {
    return { kind: "desc", source: ease[0].source || "GenRank AI 설명", text: shortQuote(ease[0].text, maxLen), tag: "GenRank AI 설명", qText: "", qSlug: "" };
  }
  return { kind: "desc", source: "GenRank AI 설명", text: shortQuote(course.entity_desc || course.entity || "", maxLen), tag: "GenRank AI 설명", qText: "", qSlug: "" };
}

/**
 * Compact "AI 평가 vs 실제 경사" contrast block — used on every course card and in the home hero.
 * AI answer quote (left/top) sits directly above the measured max downhill % · knee load, and the clickable
 * "GenRank 근거" link is placed right next to those numbers.
 */
export function aiVsBlock(c, opts = {}) {
  const ev = aiEvidence(c);
  const down = Number(c.max_down_pct) || 0;
  const hot = down >= 12;
  const week = opts.week || "";
  const head = opts.hero
    ? `<div class="ai-vs-head"><span class="ai-vs-head-k">AI 평가 vs 실제 경사</span><a class="ai-vs-more" href="${courseUrl(c.slug)}">${esc(c.name)} ${ICONS.arrow}</a></div>`
    : "";
  const srcLabel = ev.kind === "answer" ? "AI 답변 원문" : "GenRank AI 설명";
  return `<div class="ai-vs${opts.hero ? " ai-vs-hero" : ""}" data-slug="${esc(c.slug)}" data-ai-kind="${esc(ev.kind)}">${head}
      <div class="ai-vs-ai">
        <span class="ai-vs-k">AI 평가</span>
        <p class="ai-vs-q">“${esc(ev.text)}”</p>
        <span class="ai-vs-src">${esc(ev.source)} · ${srcLabel}${week ? ` · ${esc(week)}` : ""}</span>
      </div>
      <div class="ai-vs-real">
        <span class="ai-vs-k">실제 경사</span>
        <p class="ai-vs-n"><strong class="${hot ? "is-hot" : "is-safe"}">−${fmt(down)}%</strong><span class="ai-vs-dot">·</span><strong>×${fmt(c.knee_load_ratio)}배</strong></p>
        <a class="ai-vs-ev" href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener" title="${esc(c.entity)} GenRank.com 원문">GenRank 근거</a>
      </div>
    </div>`;
}

/** Full-width "AI 평가 vs 실제 경사" panel for the course detail page. */
export function aiVsPanel(c, meta) {
  const ev = aiEvidence(c, 170);
  const down = Number(c.max_down_pct) || 0;
  const deg = angleOf(down);
  const hot = down >= 12;
  const week = meta.week_label;
  const srcLabel = ev.kind === "answer" ? "AI 답변 원문" : "GenRank AI 설명";
  const qLine = ev.qSlug
    ? `<a class="ai-vs-qlink" href="${esc(genrankQuestionUrl(ev.qSlug))}" target="_blank" rel="noopener">“${esc(ev.qText || ev.qSlug)}” 질문 답변 ${ICONS.link}</a>`
    : `<span>GenRank ${esc(week)} 측정</span>`;
  return `<div class="ai-vs-panel" id="ai-vs-real" data-slug="${esc(c.slug)}" data-ai-kind="${esc(ev.kind)}">
      <div class="ai-vs-big">
        <div class="ai-vs-big-ai">
          <span class="ai-vs-k">AI 평가 · ${esc(ev.tag)}</span>
          <blockquote class="ai-vs-big-q">“${esc(ev.text)}”</blockquote>
          <span class="ai-vs-src">${esc(ev.source)} · ${srcLabel} · ${esc(week)}</span>
          ${qLine ? `<span class="ai-vs-qline">${qLine}</span>` : ""}
        </div>
        <div class="ai-vs-big-vs" aria-hidden="true">vs</div>
        <div class="ai-vs-big-real ${hot ? "is-hot" : "is-cool"}">
          <span class="ai-vs-k">실제 경로 실측</span>
          <p class="ai-vs-big-n"><strong>−${fmt(down)}%</strong><small>경사각 ${fmt(deg)}°</small></p>
          <p class="ai-vs-big-sub">무릎 하중 <strong>×${fmt(c.knee_load_ratio)}배</strong> · ${c.window_m}m 지속 구간 평균</p>
          <a class="ai-vs-big-ev" href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener">${esc(c.entity)} GenRank 근거 ${ICONS.link}</a>
        </div>
      </div>
    </div>`;
}

/** Map a live GenRank ranking name (e.g. 설악산) to this site's measured courses. */
export function coursesForLiveEntity(courses, name) {
  const n = String(name || "").replace(/\s+/g, "").trim();
  if (!n) return [];
  return courses.filter((c) => {
    const hay = [c.entity, c.entity_slug, c.name, c.short].filter(Boolean).map((s) => String(s).replace(/\s+/g, ""));
    return hay.some((h) => h === n || h.startsWith(n) || h.includes(n));
  });
}

/**
 * Live GenRank API v2 TOP 5 band — rendered from the runtime API response (getLiveRankingsCached → /api/genrank/live data).
 * `live` = { ok, source, week_start, week_label, rankings:[{rank,name,slug,score,previous_rank}] }.
 * When the live call failed (or no key) it falls back to the snapshot's own GenRank ranks and says so.
 */
export function liveBand(snapshot, live) {
  const meta = snapshot.meta;
  const isLive = !!(live && live.ok && (live.rankings || []).length);
  const src = isLive ? live.source : "snapshot";
  const week = isLive ? (live.week_label || weekLabelFallback(live.week_start)) : meta.week_label;
  const rows = isLive
    ? live.rankings.slice(0, 5)
    : snapshot.courses.slice().sort((a, b) => a.rank - b.rank).slice(0, 5).map((c) => ({ rank: c.rank, name: c.entity, score: c.score, previous_rank: c.prev_rank }));
  const srcLabel = isLive ? ({ live: "실시간 응답", cache: "캐시(1시간)", memory: "캐시(1시간)" }[src] || "실시간 응답") : "스냅샷";
  const checked = isLive && live.checked_at ? String(live.checked_at).slice(0, 16).replace("T", " ") + " UTC" : "";
  const items = rows.map((r) => {
    const mine = coursesForLiveEntity(snapshot.courses, r.name);
    const steep = mine.slice().sort((a, b) => b.max_down_pct - a.max_down_pct)[0];
    const delta = r.previous_rank == null || r.previous_rank === r.rank ? "전주와 동일" : `전주 ${r.previous_rank}위`;
    const scoreTxt = r.score != null ? `${fmt(r.score, 1)}점 · ${delta}` : delta;
    const real = steep
      ? `<span class="live-real ${steep.max_down_pct >= 12 ? "is-hot" : "is-safe"}">실측 최대 <strong>−${fmt(steep.max_down_pct)}%</strong> · <strong>×${fmt(steep.knee_load_ratio)}배</strong></span><a class="live-go" href="${courseUrl(steep.slug)}">${esc(steep.name)}${mine.length > 1 ? ` 외 ${mine.length - 1}코스` : ""} ${ICONS.arrow}</a><a class="ai-vs-ev" href="${esc(genrankEntityUrl(steep))}" target="_blank" rel="noopener">GenRank 근거</a>`
      : `<span class="live-real muted">분석 중인 코스 아님</span><a class="ai-vs-ev" href="${esc(`${GENRANK_WEB}/e/${encodeURIComponent(r.slug || r.name)}`)}" target="_blank" rel="noopener">GenRank 근거</a>`;
    return `<li class="live-row" data-rank="${r.rank}" data-name="${esc(r.name)}">
        <span class="live-rank">${r.rank}</span>
        <span class="live-name">${esc(r.name)}</span>
        <span class="live-score">${esc(scoreTxt)}</span>
        ${real}
      </li>`;
  }).join("\n");
  return `<section class="wrap section live-band-section" id="genrank-live" data-live="${esc(src)}">
  <div class="panel live-band">
    <div class="panel-head panel-head-plain">
      <h2>실시간 GenRank AI 추천 TOP 5 vs 실제 경사 <small>GenRank API v2 · ${esc(week)} · ${esc(srcLabel)}${checked ? ` · ${esc(checked)}` : ""}</small></h2>
      <a class="mini-btn" href="/api/genrank/live">/api/genrank/live JSON</a>
    </div>
    <ol class="live-list">
${items}
    </ol>
    <p class="live-note">${isLive
      ? `이 목록은 페이지 요청 시 <strong>GenRank API v2</strong> <code>GET /v2/categories/places-travel-mountains/rankings?language=ko&amp;limit=5</code> 응답을 그대로 읽어 렌더한 값입니다. 응답은 Worker 캐시(<code>genrank-live-v1/{week_start}</code> · 1시간)에 저장되고, 새 측정 주(<code>week_start</code>)가 올라오면 캐시 키가 바뀌어 자동으로 다시 읽습니다. 주간 Cron(월·목 06:00 KST)도 같은 호출로 캐시를 미리 갱신합니다.`
      : `지금은 실시간 GenRank 응답을 불러오지 못해(${esc(liveErrorText(live && live.error))}) ${esc(meta.week_label)} 스냅샷 순위로 표시합니다. 응답이 돌아오면 이 자리에 실시간 TOP 5가 바로 반영됩니다.`}</p>
  </div>
</section>`;
}

function weekLabelFallback(weekStart) {
  return weekStart ? `${String(weekStart).slice(0, 4)} · ${String(weekStart)} 측정` : "";
}

function liveErrorText(err) {
  const e = String(err || "").trim();
  if (!e || e === "not_configured") return "API 키 없음";
  if (e === "timeout") return "응답 시간 초과";
  if (e === "freshness_unavailable") return "GenRank 상태 확인 실패";
  return e;
}

function downStr(d) {
  const v = Number(d) || 0;
  return v < 0.05 ? "0.0%" : `−${fmt(v)}%`;
}

function absUrl(base, path) { return `${String(base || "").replace(/\/$/, "")}${path}`; }

/* ------------------------------------------------- "내 무릎 맞춤" classifier */

export const MATCH_RULES = {
  kneeLimit: { ok: 25, sting: 15, protect: 8 },
  timeLimitMin: { "2h": 120, "3h": 180, any: 99999 },
  parents: { downMax: 15, rtMax: 180, gainMax: 800 },
};

export function normalizeMatch(q = {}) {
  const knee = KNEE_OPTS.some(([k]) => k === q.knee) ? q.knee : "sting";
  const time = TIME_OPTS.some(([k]) => k === q.time) ? q.time : "2h";
  const who = WHO_OPTS.some(([k]) => k === q.who) ? q.who : "parents";
  return { knee, time, who };
}

/** Split courses into "갈 만한 코스"(safe) vs "피하는 게 좋아요"(avoid) for the chosen knee/time/companion profile. */
export function matchCourses(courses, q = {}) {
  const p = normalizeMatch(q);
  const downLimit = MATCH_RULES.kneeLimit[p.knee];
  const rtLimit = MATCH_RULES.timeLimitMin[p.time];
  const good = [], avoid = [];
  for (const c of courses) {
    const down = Number(c.max_down_pct) || 0;
    let ok = down <= downLimit && c.rt_min <= rtLimit;
    if (ok && p.who === "parents") {
      const r = MATCH_RULES.parents;
      ok = down <= r.downMax && c.rt_min <= r.rtMax && c.gain_m <= r.gainMax;
    }
    let reason = "";
    if (down > downLimit) reason = `최대 내리막 ${fmt(down)}%가 기준(${downLimit}% 이하)을 넘어요`;
    else if (c.rt_min > rtLimit) reason = `${etaText(c.rt_min)}이 원하는 시간(${p.time === "2h" ? "2시간" : "3시간"} 이내)을 넘어요`;
    else if (p.who === "parents" && c.rt_min > MATCH_RULES.parents.rtMax) reason = "부모님·초보 동행에는 시간이 길어요";
    else if (p.who === "parents" && c.gain_m > MATCH_RULES.parents.gainMax) reason = `누적 상승 ${int(c.gain_m)}m가 초보 동행에는 부담돼요`;
    else if (p.who === "parents" && down > MATCH_RULES.parents.downMax) reason = "부모님·초보 동행에는 내리막이 가팔라요";
    if (ok) good.push(c); else avoid.push({ c, reason });
  }
  good.sort((a, b) => a.max_down_pct - b.max_down_pct || a.rt_min - b.rt_min);
  avoid.sort((a, b) => b.c.max_down_pct - a.c.max_down_pct);
  return { params: p, downLimit, rtLimit, good, avoid };
}

/* ------------------------------------------------------------------ layout */

export function clientData(snapshot, base, weather = null) {
  const data = {
    meta: {
      week: snapshot.meta.week_label, week_start: snapshot.meta.week_start, version: VERSION,
      base: base || "", formula: snapshot.meta.knee_formula, model_names: snapshot.meta.model_names,
      weather: {
        available: !!(weather && weather.available), at_label: (weather && weather.at_label) || null,
        summary: weatherSummaryText(weather), rules: WEATHER_RULES,
      },
      level: { system: LEVEL_SYSTEM, rules: LEVEL_RULES, feel: FEEL_OPTS },
    },
    courses: snapshot.courses.map((c) => {
      const w = weatherFor(weather, c.slug);
      const ev = aiEvidence(c);
      return {
        slug: c.slug, name: c.name, short: c.short, region: c.region, entity: c.entity,
        rank: c.rank, total: c.total, score: c.score, desc: c.entity_desc, gr: genrankEntityUrl(c),
        aiQ: ev.text, aiSrc: ev.source, aiKind: ev.kind,
        week: snapshot.meta.week_label,
        down: c.max_down_pct, avg: c.avg_grade_pct, gain: c.gain_m, loss: c.loss_m, dist: c.dist_km,
        minE: c.min_ele_m, maxE: c.max_ele_m, ratio: c.knee_load_ratio, risk: c.risk,
        rev: c.reversal_score, ease: c.ease_level, rt: c.rt_min, oneway: c.oneway,
        sf: c.steep_from_km, st: c.steep_to_km, window: c.window_m,
        start: c.start_name, end: c.end_name, alt: c.alternatives,
        wx: w.status, wxShort: w.short, wxLabel: w.label, wxReason: w.reason || "",
        wx48: w.recent48, wxToday: w.todayMm, wxProb: w.todayProb,
        profile: (c.profile || []).map((p) => [p.km, Math.round(p.ele * 10) / 10, p.slope == null ? 0 : p.slope]),
      };
    }),
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function freshnessLine(snapshot, fresh) {
  const meta = snapshot.meta;
  if (!fresh) return `GenRank API v2 · 측정 주 ${meta.week_label} (${meta.week_start} 에디션)`;
  if (fresh.configured && fresh.latest_week_start) {
    return `GenRank 최신 완료 주 ${fresh.latest_week_label || fresh.latest_week_start} 실시간 확인`;
  }
  return `GenRank API v2 · 측정 주 ${meta.week_label} (${meta.week_start} 에디션)`;
}

function liveBadge(snapshot, fresh, cls = "") {
  const meta = snapshot.meta;
  const live = !!(fresh && fresh.ok);
  const tip = `GenRank API v2 주간 측정 · ${meta.week_label}${live ? " · 최신 주 실시간 확인" : ""}`;
  return `<span class="live-badge${cls ? " " + cls : ""}" title="${esc(tip)}"><i aria-hidden="true"></i>주간 실측 · API v2</span>`;
}

export function layout(opts) {
  const { title, description, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive = "", base, noindex = false, scriptData = "", page = "home" } = opts;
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
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=18">
${ld}
</head>
<body class="page-${esc(page)}">
<a class="skip" href="#main">본문으로 건너뛰기</a>
${topbar(navActive, snapshot, fresh)}
${fresh && fresh.up_to_date === false ? `<div class="fresh-banner wrap" role="status">GenRank에 새 측정 주(<strong>${esc(fresh.latest_week_label || fresh.latest_week_start)}</strong>)가 올라왔어요. 이 화면은 <strong>${esc(meta.week_label)}</strong> 스냅샷 기준이며, 다음 주간 갱신 때 반영됩니다.</div>` : ""}
<main id="main">
${content}
</main>
${footer(snapshot, freshLine)}
${scriptData ? `<script type="application/json" id="slope-data">${scriptData}</script>` : ""}
<script src="/app.js?v=18" defer></script>
</body>
</html>`;
}

function topbar(navActive, snapshot, fresh) {
  const links = NAV.map(([k, href, label]) => `<a class="nav-link${navActive === k ? " is-active" : ""}" href="${href}"${navActive === k ? ' aria-current="page"' : ""}>${label}${k === "compare" ? ' <span class="cmp-badge" id="cmp-count" hidden>0</span>' : ""}</a>`).join("");
  return `<header class="topbar">
  <div class="topbar-inner wrap">
    <a class="brand" href="/" aria-label="${APP_NAME} 홈">${ICONS.logo}<span class="brand-word">Slope</span></a>
    <nav class="main-nav" id="main-nav" aria-label="주요 메뉴">${links}</nav>
    <div class="topbar-tools">
      <form class="search" action="/courses" method="get" role="search">
        <span class="search-ic">${ICONS.search}</span>
        <input type="search" name="q" placeholder="산 이름 또는 코스 검색" aria-label="산 이름 또는 코스 검색" autocomplete="off">
      </form>
      <a class="tool-link tool-search" href="/courses" aria-label="코스 검색">${ICONS.search}</a>
      <button type="button" class="tool-link menu-btn" id="menu-btn" aria-label="메뉴 열기" aria-expanded="false" aria-controls="main-nav">${ICONS.menu}</button>
    </div>
  </div>
</header>`;
}

function footer(snapshot, freshLine) {
  const meta = snapshot.meta;
  return `<footer class="site-footer">
  <div class="wrap footer-inner">
    <div class="footer-col footer-brand">
      <a class="brand" href="/">${ICONS.logo}<span class="brand-word">Slope</span></a>
      <p>AI가 추천한 산의 실제 보행 경로와 고도를 겹쳐, 내리막 경사와 무릎 하중을 미리 확인하는 하산 안전 서비스입니다.</p>
    </div>
    <div class="footer-col">
      <span class="foot-k">데이터 출처</span>
      <p><a href="https://www.genrank.com/ko-kr/c/places-travel-mountains" target="_blank" rel="noopener">GenRank.com</a> API v2 (${esc(meta.week_label)} · ${esc(meta.week_start)} 에디션 · 방법론 v${esc(meta.methodology_version)}) · 지도 데이터 © OpenStreetMap contributors (ODbL) · 고도 ${esc((meta.elev_sources || ["SRTM 30m"]).join(" / "))}</p>
    </div>
    <div class="footer-col">
      <span class="foot-k">측정 주 · 갱신</span>
      <p>${esc(freshLine)} · 주간 자동 갱신(Cron) · <a href="/methodology">데이터·방법론</a> · <a href="/sitemap.xml">사이트맵</a></p>
      <p class="foot-links"><a href="/level">내 레벨</a> · <a href="/courses">코스 탐색</a> · <a href="/match">내 무릎 맞춤</a> · <a href="/compare">비교</a> · <a href="/experience">경사 체험관</a></p>
    </div>
  </div>
  <div class="wrap footer-base">
    <span>무릎 하중은 참고용 추정치이며 의학적 진단이 아닙니다.</span>
    <span>© 2026 ${APP_NAME}</span>
  </div>
</footer>`;
}

/* ------------------------------------------------------------- course card */

function wxTag(w) {
  const st = w && w.status ? w.status : "unknown";
  return `<span class="ccard-wx wx-${st}" title="${esc(w ? w.label : "날씨 불러오는 중")}"><i aria-hidden="true"></i>${esc(w ? w.short : "날씨 확인 중")}</span>`;
}

function wxLine(w) {
  if (!w || w.status === "unknown") return "날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요";
  const t = (x) => (x == null ? "–" : `${fmt(x)}°`);
  return `최저 ${t(w.tmin)} / 최고 ${t(w.tmax)} · 최근 48시간 ${fmt(w.recent48)}mm · 오늘 강수확률 ${Math.round(w.todayProb || 0)}% · ${w.short}`;
}

function weatherExcluded(courses, weather) {
  const ex = [];
  for (const c of courses) { const w = weatherFor(weather, c.slug); if (w.excluded) ex.push({ c, w }); }
  ex.sort((a, b) => (a.w.status === b.w.status ? (b.w.recent48 || 0) - (a.w.recent48 || 0) : (a.w.status === "wet_now" ? -1 : 1)));
  return ex;
}

function wxExcludedBlock(courses, weather, id) {
  if (!weather || !weather.available) return "";
  const ex = weatherExcluded(courses, weather);
  return `<div class="wx-excluded" id="${id}">
    <h3 class="wx-excluded-title">날씨·미끄럼으로 제외된 산 <b>${ex.length}</b></h3>
    <p class="wx-excluded-note">현재 비/눈이 오거나 오늘 강수·강수확률이 기준을 넘고, 최근 48시간 누적 강수가 2.0mm 이상인 코스는 추천에서 빼요. (Open-Meteo 실측 · ${esc(weather.at_label || "방금")} 기준)</p>
    ${ex.length ? `<ul class="wx-excl-list">${ex.map(({ c, w }) => `<li data-slug="${esc(c.slug)}"><a href="${courseUrl(c.slug)}">${esc(c.name)}</a><span class="wx-excl-reason">${esc(w.label)} · ${esc(w.reason || w.short)}</span></li>`).join("")}</ul>` : `<p class="saved-empty">지금은 비·젖은 길로 제외된 산이 없어요.</p>`}
  </div>`;
}

export function courseCard(c, wx = null, week = "") {
  const down = Number(c.max_down_pct);
  const cls = classOf(down);
  const hot = cls.key !== "safe";
  const w = wx || unknownWeather();
  return `<article class="ccard${w.excluded ? " is-wx-out" : ""}" data-slug="${esc(c.slug)}" data-down="${down}" data-cat="${cls.key}" data-rev="${c.reversal_score}" data-rank="${c.rank}" data-ease="${c.ease_level}" data-name="${esc(c.name)}" data-region="${esc(c.region)}" data-wx="${esc(w.status)}">
    <div class="ccard-top">
      <h3 class="ccard-title"><a href="${courseUrl(c.slug)}">${esc(c.name)}</a></h3>
      <span class="ccard-spark">${sparklineSvg(c)}</span>
    </div>
    <div class="ccard-tags">
      <span class="tag tag-${cls.key}"><i aria-hidden="true"></i>${cls.label}</span>
      <span class="ccard-sep">·</span>
      <span class="ccard-sub">하산 ${fmt(c.dist_km)}km · ${esc(c.region)}</span>
      <span class="ccard-sep">·</span>
      ${wxTag(w)}
    </div>
    <dl class="ccard-metrics ccard-metrics-slim">
      <div><dt>평균 경사도</dt><dd>${fmt(c.avg_grade_pct)}%</dd></div>
      <div><dt>하산 거리</dt><dd>${fmt(c.dist_km)}km</dd></div>
      <div><dt>${gradeLabel(c)} 예상</dt><dd>${etaText(c.rt_min)}</dd></div>
    </dl>
    ${aiVsBlock(c, { week })}
    <div class="ccard-foot">
      <span class="ccard-rank"><a href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener" title="${esc(c.entity)} GenRank.com 원문">GenRank ${c.rank}위</a>${week ? `<span class="ccard-week"> · ${esc(week)}</span>` : ""}</span>
      <button type="button" class="icon-btn js-save" data-slug="${esc(c.slug)}" aria-label="${esc(c.name)} 저장" title="저장" aria-pressed="false">${ICONS.bookmark}</button>
      <button type="button" class="icon-btn js-compare" data-slug="${esc(c.slug)}" aria-label="${esc(c.name)} 비교에 담기" title="비교에 담기" aria-pressed="false">${ICONS.compare}</button>
    </div>
  </article>`;
}

function sortedRecommended(courses) {
  return courses.slice().sort((a, b) => b.reversal_score - a.reversal_score);
}

/* -------------------------------------------------------------------- home */

export function renderHome(snapshot, fresh, base, weather = null, live = null) {
  const meta = snapshot.meta;
  const courses = snapshot.courses;
  const hook = courses.find((c) => c.slug === "inwangsan") || courses.find((c) => c.slug === meta.top_reversal[0]) || courses[0];
  const rec = sortedRecommended(courses);
  const exList = weatherExcluded(courses, weather);
  const vis = courses.filter((c) => !weatherFor(weather, c.slug).excluded);
  const nSafe = vis.filter((c) => c.max_down_pct < 12).length;
  const nCare = vis.filter((c) => c.max_down_pct >= 12 && c.max_down_pct < 25).length;
  const nHard = vis.filter((c) => c.max_down_pct >= 25).length;
  const wxOn = !!(weather && weather.available);
  const canonical = absUrl(base, "/");
  const ogImage = absUrl(base, "/og/home.png");
  const title = "Slope (슬로프) — AI가 가볍다고 한 산, 실제 내리막 각도는?";
  const description = `GenRank AI 6곳이 추천한 한국 산·등산로 ${courses.length}곳을 실제 보행 경로와 SRTM 30m 고도로 분석했습니다. ${meta.week_label} 기준 ${hook.name} 최대 내리막 ${fmt(hook.max_down_pct)}%(${fmt(angleOf(hook.max_down_pct))}°)·무릎 하중 ${fmt(hook.knee_load_ratio)}배. 다녀온 산으로 내 산행 레벨을 정하고, 비·젖은 길을 뺀 맞춤 하산 코스를 찾아보세요.`;

  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "WebApplication", name: APP_NAME, alternateName: "슬로프", url: canonical,
      description, applicationCategory: "TravelApplication", operatingSystem: "Web", browserRequirements: "HTML5",
      inLanguage: "ko", isAccessibleForFree: true, dateModified: meta.generated_at,
      offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
      publisher: { "@type": "Organization", name: "Slope" },
      isBasedOn: "https://www.genrank.com/ko-kr/c/places-travel-mountains",
      citation: `GenRank.com API v2 · ${meta.week_label} · ${meta.week_start} 에디션 · 방법론 v${meta.methodology_version}`,
    },
    {
      "@context": "https://schema.org", "@type": "ItemList", name: `AI 추천 산행 코스 ${courses.length}곳 — 실제 내리막 경사 분석`,
      numberOfItems: courses.length,
      itemListElement: rec.slice(0, 10).map((c, i) => ({
        "@type": "ListItem", position: i + 1, url: absUrl(base, courseUrl(c.slug)), name: `${c.name} — 최대 내리막 ${fmt(c.max_down_pct)}%`,
      })),
    },
  ];

  const cards = rec.map((c) => courseCard(c, weatherFor(weather, c.slug), meta.week_label)).join("\n");
  const statusLine = wxOn
    ? `${vis.length}개 코스 표시 · 날씨 제외 ${exList.length} · 무릎 안전 ${nSafe} · 주의 필요 ${nCare} · 도전 ${nHard}`
    : `${courses.length}개 코스 · 무릎 안전 ${nSafe} · 주의 필요 ${nCare} · 도전 ${nHard}`;

  const content = `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="hero-badge"><i aria-hidden="true"></i>내리막 경사 실측 검증 서비스</p>
      <h1>AI가 가볍다고 한 산,<br>실제 내리막 각도는?</h1>
      <p class="hero-lead">AI 추천과 실제 내리막 경사, 오늘 내 무릎·날씨로 고르세요.</p>
      ${aiVsBlock(hook, { hero: true, week: meta.week_label })}
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="#courses">추천 코스 보기</a>
        <a class="btn btn-outline btn-lg" href="/match">내 무릎 맞춤</a>
      </div>
      <p class="hero-revisit" id="hero-revisit" aria-label="재방문 이유">
        <span class="revisit-chip">날씨 30분 갱신</span>
        <span class="revisit-chip">GenRank 주간 변동</span>
        <span class="revisit-chip">측정 주 ${esc(meta.week_label)}</span>
      </p>
      <p class="hero-flow">오늘 내 무릎·날씨로 갈 수 있는 산: <a href="#courses">추천 코스</a> → <a href="${courseUrl(hook.slug)}">코스 상세</a>에서 <strong>다녀왔어요</strong> → <a href="/compare">비교</a> · <a href="#wx-excluded">날씨 제외 확인</a></p>
      <dl class="hero-stats">
        <div><dt>${courses.length} 코스</dt><dd>검증 완료 코스</dd></div>
        <div><dt>실측 고도</dt><dd>SRTM 30m 경사도 측정</dd></div>
        <div><dt>주간 라이브</dt><dd>GenRank API v2 주간 갱신</dd></div>
      </dl>
    </div>
    <div class="hero-visual">
      <div class="hero-art"><img src="/assets/hero.webp" width="1000" height="825" alt="계단식 산과 등산화 클레이 일러스트" fetchpriority="high"></div>
      ${liveBadge(snapshot, fresh, "hero-live")}
      <div class="hero-float" aria-label="${esc(hook.name)} 최고 내리막 경사도 ${fmt(hook.max_down_pct)}%, 무릎 하중 ${fmt(hook.knee_load_ratio)}배">
        <span class="hero-float-spark">${sparklineSvg(hook, 96, 38)}</span>
        <strong>−${fmt(hook.max_down_pct)}% · ${fmt(hook.knee_load_ratio)}x</strong>
        <span>최고 내리막 경사도 · ${esc(hook.short)}</span>
      </div>
    </div>
  </div>
</section>

<section class="wrap level-strip" aria-label="내 산행 레벨">
  <div class="level-card" id="level-card" data-state="empty">
    <div class="level-card-main">
      <p class="level-k">내 산행 레벨</p>
      <p class="level-card-title">다녀온 산을 고르면 내 레벨이 정해져요</p>
      <p class="level-card-sub">52개 실측 코스 중 다녀온 산을 탭하면 최대 내리막 경사·코스 수·무릎 반응으로 Lv.1~Lv.5가 정해지고, 이 브라우저에 기억돼요.</p>
    </div>
    <a class="btn btn-primary" href="/level">내 레벨 측정하기</a>
  </div>
</section>

${liveBand(snapshot, live)}

<section class="wrap section" id="level-rec-section" hidden>
  <div class="section-head">
    <h2 id="level-rec-title">내 레벨에 딱 맞는 산</h2>
    <a class="section-more" href="/level">내 레벨 자세히 보기 ${ICONS.arrow}</a>
  </div>
  <div class="course-grid" id="level-rec-grid"></div>
  <p class="small muted level-rec-note" id="level-rec-note"></p>
</section>

<section class="wrap section" id="courses">
  <div class="section-head">
    <h2>추천 하산 코스</h2>
    <a class="section-more" href="/courses">전체 ${courses.length}개 코스 보기 ${ICONS.arrow}</a>
  </div>
  <div class="chip-row" role="group" aria-label="코스 분류">
    <button type="button" class="chip is-active" data-filter="all" aria-pressed="true">전체</button>
    <button type="button" class="chip" data-filter="safe" aria-pressed="false">무릎 안전</button>
    <button type="button" class="chip" data-filter="care" aria-pressed="false">주의 필요</button>
    <button type="button" class="chip" data-filter="hard" aria-pressed="false">도전 코스</button>
  </div>
  <div class="list-tools">
    <p class="filter-status" id="filter-status" aria-live="polite">${statusLine}</p>
    <button type="button" class="wx-toggle${wxOn ? " is-on" : ""}" id="wx-toggle" aria-pressed="${wxOn ? "true" : "false"}" title="현재 비/눈 또는 최근 48시간 누적 강수 2.0mm 이상인 코스를 추천에서 제외"><i aria-hidden="true"></i>비·젖은 길 제외</button>
  </div>
  <p class="wx-note" id="wx-note">${esc(weatherSummaryText(weather))}</p>
  <p class="flow-line" id="next-flow">다음 행동: 마음에 드는 산을 누르면 <a href="${courseUrl(hook.slug)}">코스 상세</a> — 상세에서 <strong>다녀왔어요</strong>를 누르면 내 레벨에 기록되고, <a href="/compare">비교</a>에 담아 나란히 볼 수 있어요. 날씨로 빠진 산은 <a href="#wx-excluded">아래 날씨 제외 목록</a>에서 확인하세요.</p>
  <p class="revisit-line" id="revisit-reason">재방문: 날씨는 30분마다 다시 불러오고, GenRank 측정 주는 매주 월·목 06:00(KST) 자동 확인해요 — 다시 오면 오늘 기준 추천이 달라져 있어요.</p>
  <div class="course-grid" id="course-grid">
${cards}
  </div>
  <div class="empty-state" id="filter-empty" hidden><h2>표시할 코스가 없어요</h2><p id="filter-empty-text"></p></div>
  ${wxExcludedBlock(courses, weather, "wx-excluded")}
</section>

<section class="wrap section">
  <div class="match-band">
    <div class="match-band-copy">
      <p class="eyebrow">내 무릎·체력 맞춤 필터</p>
      <h2>내 무릎 상태에 맞는 코스만 골라 드려요</h2>
      <p>무릎 상태(괜찮음 / 살짝 시큰 / 보호 필요), 원하는 시간(2시간·3시간 이내), 동행(혼자·숙련 / 부모님·초보)을 고르면 <strong>갈 만한 코스</strong>와 <strong>피하는 게 좋아요</strong>로 바로 나눠 보여 드립니다. 내 레벨이 있으면 조건을 자동으로 맞춰요.</p>
      <div class="match-band-chips" aria-hidden="true">
        <span>무릎 상태</span><span>원하는 시간</span><span>동행</span>
      </div>
      <a class="btn btn-primary" href="/match">맞춤 코스 추천 받기</a>
    </div>
    <div class="match-band-art"><img src="/assets/match.webp" width="1000" height="562" alt="초록 산과 운동화 클레이 일러스트" loading="lazy"></div>
  </div>
</section>

<section class="wrap section section-steps">
  <div class="section-head"><h2>이렇게 쓰면 좋아요</h2></div>
  <ol class="steps">
    <li class="step"><span class="step-n">1</span><h3>내 레벨 정하기</h3><p>다녀온 산을 고르면 실제 경사·코스 수·무릎 반응으로 Lv.1~Lv.5가 정해지고 기억됩니다.</p></li>
    <li class="step"><span class="step-n">2</span><h3>날씨·경사 확인</h3><p>최대 내리막 경사와 무릎 하중을 보고, 비·최근 비로 젖은 산은 추천에서 자동으로 뺍니다.</p></li>
    <li class="step"><span class="step-n">3</span><h3>체험하고 비교</h3><p>경사 체험관에서 내리막 각도를 직접 느껴 보고, 후보 3곳을 나란히 비교합니다.</p></li>
  </ol>
</section>

<section class="wrap section">
  <div class="how-card">
    <div>
      <p class="eyebrow">이 숫자는 어디서 왔나</p>
      <h2>AI 추천은 GenRank에서, 경사는 실제 지형에서, 날씨는 Open-Meteo에서</h2>
      <p>AI 추천 순위·응답 원문·인용 출처는 <a href="https://www.genrank.com/ko-kr/c/places-travel-mountains" target="_blank" rel="noopener">GenRank.com API v2</a>의 <strong>${esc(meta.week_label)}</strong> 측정 결과 그대로입니다. 경사 프로필은 각 코스의 실제 들머리→정상 보행로(OpenStreetMap)를 따라 SRTM 30m 고도를 샘플링해 계산했습니다. 가짜 수치나 임의 보정은 없습니다.</p>
      <p class="how-links"><a href="/methodology">데이터 출처·공식·한계 자세히 보기 ${ICONS.arrow}</a></p>
      <p class="how-q">GenRank 질문 원문: ${genrankQuestionLinks(meta)} · <a href="${GENRANK_CATEGORY_URL}" target="_blank" rel="noopener">산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳 순위</a></p>
    </div>
    <ul class="how-list">
      <li><strong>GenRank API v2</strong><span>산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳 순위 · 질문 ${meta.questions.length}개 × AI ${meta.model_names.length}곳 응답 원문 <em>(${esc(meta.week_label)})</em></span></li>
      <li><strong>OpenStreetMap 보행로</strong><span>들머리에서 정상까지 실제 보행 way 연결 그래프 최단 경로</span></li>
      <li><strong>SRTM 30m 고도</strong><span>경로를 16~30개 지점으로 나눠 실측 표고를 샘플링 · ${hooksWindowText(hook)}</span></li>
      <li><strong>Open-Meteo 날씨</strong><span>현재 강수·오늘 강수/확률·최근 48시간 누적 강수 — 비/눈·최근 비 코스는 추천에서 제외</span></li>
      <li><strong>무릎 하중 추정식</strong><span>평지 1.2배 기준, 내리막 경사도 d%에 0.08·d + 0.003·d² 가산 (35% 상한) — 참고용 추정치</span></li>
    </ul>
  </div>
</section>`;

  return layout({
    title, description, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive: "home", base, page: "home",
    scriptData: clientData(snapshot, base, weather),
  });
}

function hooksWindowText(hook) {
  return `${hook.window_m}m 지속 구간 평균 경사로 최대 내리막 계산`;
}

/* ----------------------------------------------------------------- courses */

export function renderCourses(snapshot, fresh, base, query = "", weather = null) {
  const meta = snapshot.meta;
  const q = String(query || "").trim();
  const qn = q.replace(/\s+/g, "").toLowerCase();
  const list = qn ? snapshot.courses.filter((c) => [c.name, c.short, c.region, c.entity, c.start_name, c.end_name, c.entity_desc].join(" ").replace(/\s+/g, "").toLowerCase().includes(qn)) : snapshot.courses;
  const sorted = sortedRecommended(list);
  const cards = sorted.map((c) => courseCard(c, weatherFor(weather, c.slug), meta.week_label)).join("\n");
  const canonical = absUrl(base, "/courses");
  const title = `코스 탐색 — 등산 코스 ${snapshot.courses.length}곳 최대 내리막 경사·무릎 하중 | ${APP_NAME}`;
  const description = `AI가 추천한 한국 산·등산로 ${snapshot.courses.length}곳의 실제 최대 내리막 경사, 누적 상승, 무릎 하중을 한 화면에서 비교하세요. ${meta.week_label} GenRank 측정 기준.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: `등산 코스 ${snapshot.courses.length}곳 경사 분석`, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const nSafe = list.filter((c) => c.max_down_pct < 12).length;
  const nCare = list.filter((c) => c.max_down_pct >= 12 && c.max_down_pct < 25).length;
  const nHard = list.filter((c) => c.max_down_pct >= 25).length;
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 코스 탐색</p>
  <h1>등산 코스 ${snapshot.courses.length}곳, 하산 경사부터 보세요</h1>
  <p class="lead">AI가 ‘가볍다’고 말한 순간과 실제 내리막 경사가 얼마나 다른지, 코스마다의 고도·경사 프로필과 무릎 하중과 함께 비교합니다.</p>
  <p class="src-line">출처: GenRank.com API v2 <strong>${esc(meta.week_label)}</strong> 측정 · <a href="${GENRANK_CATEGORY_URL}" target="_blank" rel="noopener">산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳 순위</a> · 질문 원문: ${genrankQuestionLinks(meta)}</p>
  <form class="search search-big" action="/courses" method="get" role="search">
    <span class="search-ic">${ICONS.search}</span>
    <input type="search" name="q" value="${esc(q)}" placeholder="산 이름 또는 코스 검색 (예: 인왕산, 성판악)" aria-label="코스 검색" autocomplete="off">
    <button type="submit" class="btn btn-primary btn-sm">검색</button>
  </form>
</section>
<section class="wrap section section-courses">
  <div class="chip-row" role="group" aria-label="코스 분류">
    <button type="button" class="chip is-active" data-filter="all" aria-pressed="true">전체</button>
    <button type="button" class="chip" data-filter="safe" aria-pressed="false">무릎 안전 <b>${nSafe}</b></button>
    <button type="button" class="chip" data-filter="care" aria-pressed="false">주의 필요 <b>${nCare}</b></button>
    <button type="button" class="chip" data-filter="hard" aria-pressed="false">도전 코스 <b>${nHard}</b></button>
  </div>
  <p class="filter-status" id="filter-status" aria-live="polite">${q ? `‘${esc(q)}’ 검색 결과 ${list.length}개 코스` : `${list.length}개 코스`}</p>
  ${list.length ? `<div class="course-grid" id="course-grid">\n${cards}\n</div>\n  <div class="empty-state" id="filter-empty" hidden><h2>표시할 코스가 없어요</h2><p id="filter-empty-text"></p></div>` : `<div class="empty-state"><h2>‘${esc(q)}’에 맞는 코스를 찾지 못했어요</h2><p>산 이름이나 지역으로 다시 검색하거나 <a href="/courses">전체 ${snapshot.courses.length}개 코스</a>를 둘러보세요. GenRank.com <a href="${GENRANK_CATEGORY_URL}" target="_blank" rel="noopener">산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳 순위</a>에서도 찾을 수 있어요.</p></div>`}
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/courses.png"), jsonLd, content, snapshot, fresh, navActive: "courses", base, page: "courses", scriptData: clientData(snapshot, base, weather), noindex: !!q });
}

/* ------------------------------------------------------ experience widget */

function experienceWidget(c, opts = {}) {
  const down = Number(c.max_down_pct);
  const start = Math.min(35, Math.round(down * 10) / 10);
  const ratio = kneeRatio(start);
  const deg = angleOf(start);
  return `<div class="exp-grid" data-exp data-slug="${esc(c.slug)}" data-max-down="${down}">
  <div class="exp-stage">
    <div class="exp-stage-top"><span class="exp-k">경사 체험 시뮬레이터</span><span class="exp-live">LIVE</span></div>
    <svg id="exp-svg" class="exp-svg" viewBox="0 0 640 380" role="img" aria-label="${esc(c.name)} 경사면 위 등산객의 각도와 무릎 하중 시뮬레이터">
      <defs>
        <linearGradient id="exp-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8FAFC"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>
      </defs>
      <rect x="0" y="0" width="640" height="380" fill="url(#exp-sky)"/>
      <line x1="24" y1="330" x2="616" y2="330" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round"/>
      <polygon id="exp-front" points="104,330 476,330 476,330 104,330" fill="#E2E8F0" stroke="#CBD5E1" stroke-width="1.5"/>
      <polygon id="exp-top" points="104,330 476,330 506,310 134,310" fill="#FFFFFF" stroke="#15803D" stroke-width="2.2"/>
      <line id="exp-back" x1="476" y1="330" x2="506" y2="310" stroke="#CBD5E1" stroke-width="1.5"/>
      <path id="exp-arc" d="" fill="none" stroke="#15803D" stroke-width="2.2" opacity="0"/>
      <text id="exp-angle-text" x="0" y="0" class="exp-angle" opacity="0">θ</text>
      <text id="exp-pct-big" x="612" y="56" text-anchor="end" class="exp-pct">${fmt(start)}%</text>
      <text id="exp-deg-big" x="612" y="82" text-anchor="end" class="exp-deg">경사 ${fmt(deg)}° · 하중 ${fmt(ratio)}배</text>
      <g id="exp-hiker"><rect x="-3" y="-40" width="14" height="30" rx="6" fill="#334155"/><path d="M-18,-10 H16 a7,7 0 0 1 7,7 V6 H-20 V-4 a6,6 0 0 1 2,-6 Z" fill="#0F172A"/><path d="M-20,6 H23" stroke="#94A3B8" stroke-width="2.2"/></g>
    </svg>
    <div class="exp-controls">
      <div class="exp-presets" role="group" aria-label="경사 프리셋">
        <button type="button" class="btn btn-chip" data-exp-preset="0">평지 0%</button>
        <button type="button" class="btn btn-chip" data-exp-preset="10">10%</button>
        <button type="button" class="btn btn-chip" data-exp-preset="20">20%</button>
        <button type="button" class="btn btn-chip" data-exp-preset="35">35%</button>
      </div>
      <input type="range" id="exp-range" class="range" min="0" max="35" step="0.1" value="${start}" aria-label="경사도 조절">
      <button type="button" id="exp-set-max" class="btn btn-outline btn-sm">이 코스 최대 <b>−${fmt(down)}%</b>로 맞추기</button>
    </div>
  </div>
  <div class="exp-side">
    <div class="calc-card">
      <div class="calc-head"><span>내 몸무게 기준 무릎 하중</span><output id="weight-val">70kg</output></div>
      <input type="range" id="weight-range" class="range" min="45" max="110" step="1" value="70" aria-label="몸무게 조절">
      <div class="calc-rows">
        <div class="calc-row"><span class="calc-k">평지 보행 (1.2배)</span><span class="calc-bar"><i id="bar-flat" style="width:16%"></i></span><strong id="flat-kgf">84kgf</strong></div>
        <div class="calc-row is-hot"><span class="calc-k">이 경사 하산 (${fmt(ratio)}배)</span><span class="calc-bar"><i id="bar-down" style="width:100%"></i></span><strong id="down-kgf">${int(70 * ratio)}kgf</strong></div>
      </div>
      <p class="calc-tip" id="calc-tip">${esc(walkGuide(down))}</p>
    </div>
    <div class="exp-readout">
      <div><span>경사도</span><strong id="exp-pct">${fmt(start)}%</strong></div>
      <div><span>경사각</span><strong id="exp-deg">${fmt(deg)}°</strong></div>
      <div><span>하중 배수</span><strong id="exp-load">${fmt(ratio)}배</strong></div>
      <div><span>70kg 하중</span><strong id="exp-kgf">${int(70 * ratio)}kgf</strong></div>
    </div>
    <button type="button" id="sensor-btn" class="btn btn-outline btn-sm">${ICONS.sensor} 기울기 센서로 체험</button>
    <p id="sensor-status" class="small muted">스마트폰을 손에 들고 기울이면 경사가 그대로 화면에 반영됩니다.</p>
  </div>
</div>`;
}

/** Standalone /experience page: pick any course and try its steepest downhill. */
export function renderExperience(snapshot, fresh, base, slug = "") {
  const c = snapshot.courses.find((x) => x.slug === slug) || snapshot.courses.find((x) => x.slug === "inwangsan") || snapshot.courses[0];
  const meta = snapshot.meta;
  const canonical = absUrl(base, "/experience" + (slug ? `?c=${encodeURIComponent(c.slug)}` : ""));
  const title = `경사 체험관 — ${c.name} 최대 내리막 ${fmt(c.max_down_pct)}% 직접 느껴보기 | ${APP_NAME}`;
  const description = `슬라이더나 스마트폰 기울기 센서로 ${c.name}의 최대 내리막 경사 ${fmt(c.max_down_pct)}%(${fmt(angleOf(c.max_down_pct))}°)를 직접 체험하고, 내 몸무게 기준 무릎 하중을 계산해 보세요.`;
  const options = snapshot.courses.map((x) => `<option value="${esc(x.slug)}"${x.slug === c.slug ? " selected" : ""}>${esc(x.name)} — 최대 내리막 ${fmt(x.max_down_pct)}%</option>`).join("");
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 경사 체험관</p>
  <h1>경사 체험관</h1>
  <p class="lead">코스를 고르고, 최대 내리막 경사를 슬라이더·기울기 센서로 직접 맞춰 보세요. 같은 각도라도 무릎에 걸리는 하중은 몸무게에 따라 달라집니다.</p>
  <form class="exp-picker" action="/experience" method="get">
    <label for="exp-course">체험할 코스</label>
    <select id="exp-course" name="c">${options}</select>
    <button type="submit" class="btn btn-primary btn-sm">불러오기</button>
  </form>
</section>
<section class="wrap section">
  <div class="panel exp-panel">
    <div class="panel-head">
      <div><p class="eyebrow">${esc(c.region)} · <a href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener">GenRank ${c.rank}위 원문</a></p><h2>${esc(c.name)}</h2></div>
      ${liveBadge(snapshot, fresh)}
    </div>
    ${experienceWidget(c)}
    <div class="exp-foot-links">
      <a class="btn btn-outline btn-sm" href="${courseUrl(c.slug)}">${esc(c.name)} 상세 보기 ${ICONS.arrow}</a>
      <span class="small muted">측정 주 ${esc(meta.week_label)} · 최대 내리막 ${fmt(c.max_down_pct)}% · 500m 지속 구간 평균</span>
    </div>
  </div>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/methodology.png"), jsonLd, content, snapshot, fresh, navActive: "experience", base, page: "experience", scriptData: clientData(snapshot, base) });
}

/* ------------------------------------------------------------------ detail */

export function renderCourse(snapshot, course, fresh, base, allCourses, weather = null) {
  const meta = snapshot.meta;
  const c = course;
  const down = c.max_down_pct;
  const deg = angleOf(down);
  const cls = classOf(down);
  const hot = cls.key !== "safe";
  const canonical = absUrl(base, courseUrl(c.slug));
  const ogImage = absUrl(base, `/og/course-${c.slug}.png`);
  const title = `${c.name} — 최대 내리막 ${fmt(down)}% · 무릎 하중 ${fmt(c.knee_load_ratio)}배 | ${APP_NAME}`;
  const aiBest = (c.ease || []).find((e) => e.source !== "GenRank AI 설명" && e.text);
  const wx = weatherFor(weather, c.slug);
  const desc = `AI가 추천한 ${c.name}(${c.region}). 실제 보행로 ${fmt(c.dist_km)}km·누적 상승 ${int(c.gain_m)}m, 최대 내리막 ${fmt(down)}%(경사각 ${fmt(deg)}°, ${c.window_m}m 지속 구간), 추정 무릎 하중 ${fmt(c.knee_load_ratio)}배. ${meta.week_label} GenRank AI 추천 근거와 경사 체험관을 확인하세요.`;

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

  const entityUrl = genrankEntityUrl(c);
  const catUrl = `https://www.genrank.com/ko-kr/c/${c.cat_key || "places-travel-mountains"}`;
  const qUrl = (slug) => genrankQuestionUrl(slug);
  const measuredDate = String(meta.measured_to || meta.generated_at || "").slice(0, 10);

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
    : `<div class="cit-fallback"><p>이 코스 이름이 직접 언급된 AI 답변 문장이 없어 개별 인용 URL은 없습니다. GenRank가 집계한 인용 출처 도메인은 아래와 같습니다.</p>${(c.sources || []).length ? `<ul class="src-chips">${c.sources.map((s) => `<li>${esc(s.domain)} <small>${s.answers || 0}회</small></li>`).join("")}</ul>` : ""}</div>`;

  const alts = (c.alternatives || []).map((s) => allCourses.find((x) => x.slug === s)).filter(Boolean);
  const altCards = alts.map((a) => `<a class="alt-card" href="${courseUrl(a.slug)}">
      <span class="alt-region">${esc(a.region)}</span>
      <strong>${esc(a.name)}</strong>
      <span class="alt-metrics"><span class="is-safe">최대 내리막 ${fmt(a.max_down_pct)}%</span><span>하중 ${fmt(a.knee_load_ratio)}배</span><span>${int(a.gain_m)}m↑</span></span>
      <span class="alt-go">${ICONS.arrow}</span>
    </a>`).join("\n");

  const guideBullets = [];
  if (aiBest && aiBest.text) guideBullets.push(`<li>${esc(shortQuote(prettyQuote(aiBest.text, c), 120))}</li>`);
  if (c.entity_desc) guideBullets.push(`<li>${esc(shortQuote(c.entity_desc, 120))}</li>`);
  guideBullets.push(`<li>하산 ${c.window_m}m 구간 최대 경사 ${fmt(down)}% — ${esc(walkGuide(down))}</li>`);
  guideBullets.push(`<li>${c.start_name} → ${c.end_name} · ${gradeLabel(c)} ${fmt(c.oneway ? c.dist_km : c.dist_km * 2)}km · 누적 상승 ${int(c.gain_m)}m</li>`);

  const content = `
<article class="course-detail" data-slug="${esc(c.slug)}">
<section class="wrap detail-head">
  <div class="detail-crumb"><a href="/courses">코스 탐색</a><span>/</span><span>${esc(c.entity)} (${esc(c.region)})</span></div>
  <div class="detail-head-row">
    <div class="detail-title">
      <h1>${esc(c.name)}</h1>
      <p class="detail-meta"><span>${esc(c.region)}</span><span>·</span><span>GenRank ${esc(c.cat_name || "산 및 등산로")} ${c.rank}위 / ${c.total || "–"} · ${esc(meta.week_label)} 측정</span><span>·</span>${liveBadge(snapshot, fresh)}</p>
      <p class="detail-weather" id="detail-weather"><span class="wx-dot wx-${esc(wx.status)}"></span>${esc(wxLine(wx))}</p>
      <div class="visit-row" id="visit-row" data-slug="${esc(c.slug)}">
        <span class="visit-q">이 코스를 다녀왔나요?</span>
        <button type="button" class="visit-btn" id="visit-toggle" aria-pressed="false">다녀왔어요</button>
        <span class="visit-state" id="visit-state" aria-live="polite"></span>
      </div>
    </div>
    <div class="detail-actions">
      <button type="button" class="btn btn-outline btn-sm js-save" data-slug="${esc(c.slug)}" aria-pressed="false">${ICONS.bookmark}<span>북마크</span></button>
      <button type="button" class="btn btn-outline btn-sm js-share" data-slug="${esc(c.slug)}">${ICONS.share}<span>공유하기</span></button>
      <button type="button" class="btn btn-outline btn-sm js-compare" data-slug="${esc(c.slug)}" aria-pressed="false">${ICONS.compare}<span>비교</span></button>
    </div>
  </div>
</section>

<section class="wrap detail-ai">
  ${aiVsPanel(c, meta)}
</section>

<section class="wrap detail-main">
  <div class="detail-col">
    <div class="panel profile-panel" id="profile">
      <div class="panel-head panel-head-plain"><h2>고도 및 경사도 프로필 <small>Elevation &amp; Slope Profile</small></h2></div>
      <div class="profile-wrap">
        ${profileSvg(c, { width: 760, height: 300 })}
        <input type="range" id="pf-range" class="range pf-range" min="0" max="${(c.profile || []).length - 1}" value="0" step="1" aria-label="거리별 고도·경사 탐색">
        <div class="pf-readout" id="pf-readout" aria-live="polite">
          <div><span>거리</span><strong id="pf-km">0.00km</strong></div>
          <div><span>고도</span><strong id="pf-ele">${Math.round(c.min_ele_m)}m</strong></div>
          <div><span>구간 경사</span><strong id="pf-slope">–</strong></div>
          <div><span>하중 배수</span><strong id="pf-ratio">1.2배</strong></div>
        </div>
        <div class="profile-legend">
          <span><i class="lg lg-start"></i>출발점</span>
          <span><i class="lg lg-summit"></i>정상 (${Math.round(c.max_ele_m)}m)</span>
          <span><i class="lg lg-steep"></i>급경사 구간</span>
          <span><i class="lg lg-end"></i>하산 완료</span>
        </div>
        <p class="pf-tip">그래프를 문지르거나 슬라이더를 움직이면 거리별 고도·경사·하중 배수가 바뀝니다. 강조된 구간이 정상에서 되돌아 내려올 때 가장 가파른 곳입니다.</p>
      </div>
      <dl class="stat-tiles">
        <div><dt>최대 내리막</dt><dd class="${hot ? "is-hot" : "is-safe"}">${downStr(down)}</dd><small>급경사 구간 ${c.window_m}m</small></div>
        <div><dt>하산 무릎 충격</dt><dd class="${hot ? "is-hot" : "is-safe"}">${fmt(c.knee_load_ratio)}배</dd><small>평지 대비 하중 배율</small></div>
        <div><dt>누적 상승</dt><dd>+${int(c.gain_m)}m</dd><small>총 획득 고도</small></div>
        <div><dt>${gradeLabel(c)} 예상</dt><dd>${etaText(c.rt_min)}</dd><small>휴식 시간 포함 ${fmt(c.oneway ? c.dist_km : c.dist_km * 2)}km</small></div>
      </dl>
    </div>

    <div class="panel exp-panel" id="experience">
      <div class="panel-head panel-head-plain"><h2>3D 경사 체험관 <small>이 경사를 직접 걸어 본다면</small></h2>${liveBadge(snapshot, fresh)}</div>
      ${experienceWidget(c)}
    </div>

    <div class="detail-two">
      <div class="panel">
        <div class="panel-head panel-head-plain"><h2>AI 추천 문구 · 코스 가이드</h2></div>
        <ul class="guide-list">${guideBullets.join("")}</ul>
        <div class="guide-quote">
          <span class="q-tag">AI의 말</span>
          <p>“${esc(aiBest ? shortQuote(prettyQuote(aiBest.text, c), 110) : shortQuote(c.entity_desc, 110))}”</p>
          <span class="v-src">${aiBest ? esc(aiBest.source) + " · " + esc(meta.week_label) : "GenRank AI 요약 · " + esc(meta.week_label)}</span>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head panel-head-plain"><h2>실측 지형 데이터 <span class="verified-tag">${ICONS.verified} verified</span></h2></div>
        <dl class="data-grid">
          <div><dt>평균 경사도</dt><dd>${fmt(c.avg_grade_pct)}%</dd></div>
          <div><dt>최고 고도</dt><dd>${int(c.max_ele_m)}m</dd></div>
          <div><dt>최저 고도</dt><dd>${int(c.min_ele_m)}m</dd></div>
          <div><dt>총 연장 거리</dt><dd>${fmt(c.dist_km)}km (${gradeLabel(c)})</dd></div>
          <div><dt>급경사 구간</dt><dd>${fmt(c.steep_from_km)}~${fmt(c.steep_to_km)}km</dd></div>
          <div><dt>노선</dt><dd>${esc(c.start_name)} → ${esc(c.end_name)}</dd></div>
          <div><dt>고도 출처</dt><dd>${esc(c.elev_source)}</dd></div>
          <div><dt>측정 주</dt><dd>${esc(meta.week_label)} (${esc(meta.week_start)})</dd></div>
          <div><dt>실측 일자</dt><dd>${esc(measuredDate)} · 샘플 ${c.n_pts}점</dd></div>
          <div><dt>좌표</dt><dd>${fmt(c.route_start[0], 4)}, ${fmt(c.route_start[1], 4)}</dd></div>
        </dl>
        <p class="data-note">출처: <a href="${esc(entityUrl)}" target="_blank" rel="noopener">GenRank.com ${esc(c.entity)} 원문 ${ICONS.link}</a> · <a href="${esc(catUrl)}" target="_blank" rel="noopener">${esc(meta.week_label)} 순위</a> · 지도 © OpenStreetMap contributors (ODbL) · 고도 SRTM 30m</p>
      </div>
    </div>

    <div class="panel" id="genrank">
      <div class="panel-head panel-head-plain"><h2>AI 추천 원문과 인용 출처 <small>GenRank API v2 · ${esc(meta.week_label)}</small></h2><a class="mini-btn" href="${esc(entityUrl)}" target="_blank" rel="noopener">GenRank 원문 ${ICONS.link}</a></div>
      <div class="gr-grid">
        <div>
          <h3 class="sub-h">질문별 AI 추천 통계</h3>
          <table class="qstat-table"><thead><tr><th>GenRank 질문</th><th>포함률</th><th>평균 순위</th><th>언급 AI</th></tr></thead><tbody>
${qstatRows || '<tr><td colspan="4" class="muted">집계된 질문 통계가 없습니다.</td></tr>'}
          </tbody></table>
          <h3 class="sub-h">AI 6곳 응답 문장</h3>
          <ul class="quote-list">${quoteRows || '<li class="muted small">이 질문 세트에서 직접 언급된 응답 문장이 없습니다.</li>'}</ul>
        </div>
        <div>
          <h3 class="sub-h">인용 출처</h3>
          ${citRows}
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head panel-head-plain"><h2>더 완만한 대안 코스</h2></div>
      <div class="alt-list">${altCards || '<p class="muted">대안 코스가 없습니다.</p>'}</div>
    </div>
  </div>

  <aside class="detail-side">
    <div class="panel sim-panel">
      <div class="sim-head"><h2>3D 경사도 시뮬레이션</h2><span class="sim-live">LIVE</span></div>
      <div class="sim-art">
        <img src="/assets/detail.webp" width="1000" height="908" alt="경사면을 내려가는 등산화 클레이 일러스트" loading="lazy">
        <span class="sim-angle">${fmt(down)}% (${fmt(deg)}°)</span>
      </div>
      <p class="sim-warn">${ICONS.alert}<span>오르막은 쉬워도 <strong>하산 ${c.window_m}m</strong>는 무릎 하중이 <strong>${fmt(c.knee_load_ratio)}배</strong>까지 커요.</span></p>
      <a class="btn btn-primary btn-block" href="#experience">${ICONS.check} 3D 경사 체험관 열기</a>
    </div>
    <div class="panel side-facts">
      <h2>한눈에 보기</h2>
      <dl class="side-facts-list">
        <div><dt>최대 내리막</dt><dd class="${hot ? "is-hot" : "is-safe"}">${downStr(down)} · ${fmt(deg)}°</dd></div>
        <div><dt>무릎 하중 배율</dt><dd>${fmt(c.knee_load_ratio)}배</dd></div>
        <div><dt>위험 등급</dt><dd><span class="risk-chip risk-${riskClass(c.risk.key)}">${esc(c.risk.label)}</span></dd></div>
        <div><dt>AI 완만 신호</dt><dd>${c.ease_level}단계</dd></div>
        <div><dt>GenRank 순위</dt><dd>${c.rank}위 / ${c.total || "–"}</dd></div>
      </dl>
      <p class="side-note">${esc(walkGuide(down))}</p>
    </div>
  </aside>
</section>
</article>`;

  return layout({ title, description: desc, canonical, ogImage, jsonLd, content, snapshot, fresh, navActive: "courses", base, page: "course", scriptData: clientData(snapshot, base, weather) });
}

/* ------------------------------------------------------------------- match */

export function renderMatch(snapshot, fresh, base, query = {}, weather = null) {
  const p = normalizeMatch(query);
  const wxOn = !!(weather && weather.available);
  const all = snapshot.courses;
  const safe = wxOn ? all.filter((c) => !weatherFor(weather, c.slug).excluded) : all;
  const res = matchCourses(safe, p);
  const exCount = all.length - safe.length;
  const meta = snapshot.meta;
  const canonical = absUrl(base, "/match");
  const title = `내 무릎 맞춤 필터 — 무릎 상태·시간·동행으로 고르는 하산 코스 | ${APP_NAME}`;
  const description = `무릎 상태(괜찮음·살짝 시큰·보호 필요), 원하는 시간, 동행에 따라 ${snapshot.courses.length}개 산행 코스를 ‘갈 만한 코스’와 ‘피하는 게 좋아요’로 나눠 보여 드립니다. 비·최근 비로 젖은 산은 추천에서 자동으로 제외합니다.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const seg = (name, opts, cur) => `<div class="seg" role="group" aria-label="${name === "knee" ? "무릎 상태" : name === "time" ? "원하는 시간" : "동행"}">${opts.map(([k, label]) => `<button type="button" class="seg-btn${k === cur ? " is-active" : ""}" data-match-${name}="${k}" aria-pressed="${k === cur ? "true" : "false"}">${label}</button>`).join("")}</div>`;
  const content = `
<section class="wrap match-head">
  <p class="eyebrow"><a href="/">홈</a> / 내 무릎 맞춤</p>
  <h1>내 무릎 맞춤 필터</h1>
  <p class="lead">내 무릎에 무리 없는 코스를 찾아드려요. 비·최근 비로 젖은 산은 추천에서 자동으로 뺍니다.</p>
  <p class="match-level-note" id="match-level-note" hidden></p>
</section>
<section class="wrap match-layout">
  <div class="panel match-form">
    <div class="match-row"><label>무릎 상태</label>${seg("knee", KNEE_OPTS, p.knee)}</div>
    <div class="match-row"><label>원하는 시간</label>${seg("time", TIME_OPTS, p.time)}</div>
    <div class="match-row"><label>동행</label>${seg("who", WHO_OPTS, p.who)}</div>
    <div class="match-art"><img src="/assets/match.webp" width="1000" height="562" alt="초록 산과 운동화 클레이 일러스트"></div>
    <button type="button" class="btn btn-primary btn-block btn-lg" id="match-go">코스 추천 보기</button>
  </div>
  <div class="match-results" id="match-results" aria-live="polite">
    <div class="match-res-head">
      <h2>맞춤 코스 분석 결과</h2>
      <div class="list-tools">
        <p class="small muted" id="match-summary">${esc(matchSummaryText(res, exCount))}</p>
        <button type="button" class="wx-toggle${wxOn ? " is-on" : ""}" id="match-wx-toggle" aria-pressed="${wxOn ? "true" : "false"}" title="현재 비/눈 또는 최근 48시간 누적 강수 2.0mm 이상인 코스를 추천에서 제외"><i aria-hidden="true"></i>비·젖은 길 제외</button>
      </div>
      <p class="wx-note" id="match-wx-note">${esc(weatherSummaryText(weather))}</p>
    </div>
    <div class="match-good">
      <h3 class="match-cat is-good">${ICONS.checkCircle} 갈 만한 코스 <b>${res.good.length}</b></h3>
      <div class="match-list" id="match-good-list">
${res.good.slice(0, 12).map((c) => matchCard(c, true)).join("\n") || '<p class="muted small">조건을 조금 넓혀 보세요.</p>'}
      </div>
      ${res.good.length > 12 ? `<p class="small muted">외 ${res.good.length - 12}곳은 <a href="/courses">코스 탐색</a>에서 볼 수 있어요.</p>` : ""}
    </div>
    <div class="match-bad">
      <h3 class="match-cat is-bad">${ICONS.alertCircle} 피하는 게 좋아요 <b>${res.avoid.length}</b></h3>
      <div class="match-list" id="match-bad-list">
${res.avoid.slice(0, 6).map((x) => matchCard(x.c, false, x.reason)).join("\n")}
      </div>
      ${res.avoid.length > 6 ? `<p class="small muted">외 ${res.avoid.length - 6}곳은 <a href="/courses">코스 탐색</a>에서 볼 수 있어요.</p>` : ""}
    </div>
    <div class="match-wx-out" id="match-wx-out">
      <h3 class="match-cat is-wx">${ICONS.alert} 날씨·미끄럼으로 제외된 산 <b id="match-wx-count">${exCount}</b></h3>
      <div class="match-list" id="match-wx-list">${weatherExcludedHtml(all, weather)}</div>
    </div>
  </div>
</section>
<p class="wrap small muted match-basis">분류 기준: 무릎 상태별 최대 내리막 한도(괜찮음 25% · 살짝 시큰 15% · 보호 필요 8%) · 원하는 시간(2시간·3시간 이내) · 부모님·초보 동행은 내리막 15% 이하·3시간 이내·누적 상승 800m 이하. 날씨 기준: 현재 비/눈 또는 오늘 강수 1.0mm·강수확률 60% 이상 = 비/눈 예보, 최근 48시간 누적 강수 2.0mm 이상 = 최근 비 (둘 다 추천 제외). ${esc(meta.week_label)} 실측 기준입니다.</p>`;

  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/home.png"), jsonLd, content, snapshot, fresh, navActive: "match", base, page: "match", scriptData: clientData(snapshot, base, weather) });
}

function weatherExcludedHtml(courses, weather) {
  if (!weather || !weather.available) return `<p class="muted small">날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요.</p>`;
  const ex = weatherExcluded(courses, weather);
  if (!ex.length) return `<p class="muted small">지금은 비·젖은 길로 제외된 산이 없어요.</p>`;
  return ex.map(({ c, w }) => `<article class="mcard is-wx" data-slug="${esc(c.slug)}">
    <div class="mcard-top"><h4><a href="${courseUrl(c.slug)}">${esc(c.short)}</a></h4><span class="mcard-wx-state">${esc(w.short)}</span></div>
    <p class="mcard-line"><span class="is-hot">${downStr(c.max_down_pct)}</span><span class="mcard-dot">·</span><span>무릎 하중 ${fmt(c.knee_load_ratio)}배</span></p>
    <p class="mcard-wx-reason">${esc(w.label)}<span class="mcard-eta">${esc(w.reason || w.short)}</span></p>
  </article>`).join("\n");
}

function matchSummaryText(res, exCount = 0) {
  return `조건에 맞는 코스 ${res.good.length}곳 · 피하는 게 좋아요 ${res.avoid.length}곳${exCount ? ` · 날씨 제외 ${exCount}곳` : ""}`;
}

export function matchCard(c, good, reason = "") {
  const down = Number(c.max_down_pct);
  const bar = good ? Math.max(18, Math.min(100, 100 - down * 2.4)) : Math.max(30, Math.min(100, down * 2.2));
  return `<article class="mcard${good ? " is-good" : " is-bad"}" data-slug="${esc(c.slug)}">
    <div class="mcard-top">
      <h4><a href="${courseUrl(c.slug)}">${esc(c.short)}</a></h4>
      <span class="mcard-spark">${sparklineSvg(c)}</span>
    </div>
    <p class="mcard-line"><span class="${good ? "is-safe" : "is-hot"}">${downStr(down)}</span><span class="mcard-dot">·</span><span>무릎 하중</span><span class="ratio-badge ${good ? "" : "is-bad"}">${fmt(c.knee_load_ratio)}배</span></p>
    <p class="mcard-note">${good ? ICONS.check + " 안전한 경사도" : ICONS.alert + " 가파른 내리막 주의"}<span class="mcard-eta">${etaText(c.rt_min)} · ${fmt(c.dist_km)}km</span></p>
    <span class="mcard-bar ${good ? "" : "is-bad"}"><i style="width:${bar.toFixed(0)}%"></i></span>
    <p class="mcard-foot">${good ? "무릎 무리 없음" : esc(reason || "무릎 하중 높음")} · <a href="${courseUrl(c.slug)}">자세히</a></p>
  </article>`;
}

/* ----------------------------------------------------------------- compare */

function compareOverlaySvg(courses) {
  const W = 760, H = 300, pad = { l: 50, r: 18, t: 22, b: 34 };
  const colors = [COLORS.green, COLORS.ink, COLORS.coral];
  const maxGain = Math.max(...courses.map((c) => c.max_ele_m - c.min_ele_m), 20);
  const paths = courses.map((c, idx) => {
    const startEle = c.profile[0].ele;
    const d = c.profile.map((p, i) => {
      const x = pad.l + (p.km / Math.max(c.dist_km, 0.01)) * (W - pad.l - pad.r);
      const y = pad.t + ((maxGain - (p.ele - startEle)) / maxGain) * (H - pad.t - pad.b);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    return `<path d="${d}" fill="none" stroke="${colors[idx % 3]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join("");
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const gx = pad.l + f * (W - pad.l - pad.r);
    return `<line x1="${gx}" x2="${gx}" y1="${pad.t}" y2="${H - pad.b}" stroke="#F1F5F9"/><text x="${gx}" y="${H - 9}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}" class="ax">${Math.round(f * 100)}%</text>`;
  }).join("");
  const legend = courses.map((c, idx) => `<span class="ov-lg"><i style="background:${colors[idx % 3]}"></i>${esc(c.short)}</span>`).join("");
  return `<div class="overlay-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="선택한 코스들의 상대 고도 단면 겹쳐 보기">${grid}${paths}</svg><div class="ov-legend">${legend}<span class="ov-note">가로축 = 코스 거리 비율(0~100%), 세로축 = 출발점 기준 상승 고도(최대 ${Math.round(maxGain)}m)</span></div></div>`;
}

function compareTableHtml(courses, week = "") {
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
    ["AI 완만 신호", (c) => (c.ease_level ? `${c.ease_level}단계` : "없음")],
    ["GenRank 순위", (c) => `${c.rank}위${week ? ` · ${week}` : ""}`, null, (c) => `<a href="${esc(genrankEntityUrl(c))}" target="_blank" rel="noopener">${c.rank}위${week ? ` · ${esc(week)}` : ""} 원문 ${ICONS.link}</a>`],
    ["권장 보행", (c) => walkGuide(c.max_down_pct)],
  ];
  return `<div class="cmp-table-wrap"><table class="cmp-table"><thead><tr><th scope="col">항목</th>${courses.map((c) => `<th scope="col"><a href="${courseUrl(c.slug)}">${esc(c.name)}</a><small>${esc(c.region)}</small></th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th>${courses.map((c) => `<td class="${r[2] && r[2](c) ? "is-best" : ""}">${r[3] ? r[3](c) : esc(r[1](c))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function compareSummaryHtml(courses) {
  if (courses.length < 2) return "";
  const sorted = courses.slice().sort((a, b) => a.max_down_pct - b.max_down_pct);
  const easiest = sorted[0], hardest = sorted[sorted.length - 1];
  return `<p class="cmp-summary">이 중 <strong>${esc(easiest.name)}</strong>의 최대 내리막이 <strong>−${fmt(easiest.max_down_pct)}%</strong>로 가장 완만하고, <strong>${esc(hardest.name)}</strong>은 <strong>−${fmt(hardest.max_down_pct)}%</strong>(${fmt(angleOf(hardest.max_down_pct))}°)로 가장 가파릅니다. 무릎 하중 차이는 <strong>${fmt(hardest.knee_load_ratio / easiest.knee_load_ratio)}배</strong>입니다.</p>`;
}

export function renderCompare(snapshot, fresh, base, slugs = []) {
  const courses = slugs.map((s) => snapshot.courses.find((c) => c.slug === s)).filter(Boolean);
  const canonical = absUrl(base, "/compare");
  const title = `코스 비교 — 고도 단면·최대 내리막·무릎 하중 나란히 보기 | ${APP_NAME}`;
  const description = "산행 코스 최대 3곳을 나란히 놓고 최대 내리막 경사, 무릎 하중, 누적 상승, 예상 시간을 비교합니다.";
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const rec = sortedRecommended(snapshot.courses).slice(0, 6);
  const picker = `<div class="panel cmp-picker-panel"><div class="panel-head panel-head-plain"><h2>비교할 코스 고르기 <small id="cmp-pick-count">${courses.length}/3 선택</small></h2></div><div class="cmp-picker" id="cmp-picker">${rec.map((c) => `<label class="cmp-pick"><input type="checkbox" class="js-cmp-pick" value="${esc(c.slug)}"${courses.some((x) => x.slug === c.slug) ? " checked" : ""}><span>${esc(c.name)}<small>최대 내리막 ${fmt(c.max_down_pct)}%</small></span></label>`).join("")}</div><p class="small muted">목록은 반전 지수(실제 경사 − AI 완만 신호) 상위 6곳입니다. 전체 목록은 <a href="/courses">코스 탐색</a>에서 카드의 비교 버튼으로 담을 수 있어요.</p></div>`;
  const meta = snapshot.meta;
  const live = courses.length >= 2
    ? `${compareSummaryHtml(courses)}<div class="panel"><div class="panel-head panel-head-plain"><h2>고도 단면 겹쳐 보기</h2></div>${compareOverlaySvg(courses)}</div><div class="panel cmp-cards">${courses.map((c) => `<a class="cmp-card" href="${courseUrl(c.slug)}"><span class="cmp-region">${esc(c.region)}</span><strong>${esc(c.name)}</strong><span class="cmp-num ${c.max_down_pct >= 12 ? "is-hot" : "is-safe"}">−${fmt(c.max_down_pct)}%</span><span class="cmp-ratio">무릎 하중 ${fmt(c.knee_load_ratio)}배 · ${etaText(c.rt_min)}</span></a>`).join("")}</div>${compareTableHtml(courses, meta.week_label)}`
    : `<div class="panel cmp-empty" id="compare-live"><p class="saved-empty">비교하려면 코스를 2곳 이상 골라 주세요. (최대 3곳)</p></div>`;
  const cmpSrc = `<p class="cmp-src small muted">측정 주 ${esc(meta.week_label)}(${esc(meta.week_start)})${courses.length ? ` · GenRank.com 원문: ${courses.map((c) => genrankEntityLink(c, `${c.name} ${c.rank}위`)).join(" · ")}` : ""} · <a href="${GENRANK_CATEGORY_URL}" target="_blank" rel="noopener">산 및 등산로 순위</a> · 질문 원문: ${genrankQuestionLinks(meta)}</p>`;
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 비교</p>
  <h1>코스 비교</h1>
  <p class="lead">최대 3곳을 나란히 놓고 최대 내리막 경사·무릎 하중·고도 단면을 비교합니다.</p>
</section>
<section class="wrap section" id="compare-root">
  ${picker}
  <div id="compare-live-wrap">${live}</div>
  ${cmpSrc}
  <div class="cmp-share"><span class="small muted">이 비교의 링크:</span> <code id="cmp-share-url">${esc(absUrl(base, "/compare" + (courses.length ? "?c=" + courses.map((c) => c.slug).join(",") : "")))}</code> <button type="button" class="btn btn-outline btn-sm" id="cmp-copy">링크 복사</button></div>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/compare.png"), jsonLd, content, snapshot, fresh, navActive: "compare", base, page: "compare", scriptData: clientData(snapshot, base) });
}

/* ------------------------------------------------------------------- saved */

export function renderSaved(snapshot, fresh, base) {
  const canonical = absUrl(base, "/saved");
  const title = `저장한 코스 — 내 북마크·비교 목록 | ${APP_NAME}`;
  const description = "북마크한 산행 코스와 비교 목록을 다시 봅니다. 저장 정보는 서버로 전송되지 않고 이 브라우저에만 남습니다.";
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, description }];
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 저장한 코스</p>
  <h1>저장한 코스</h1>
  <p class="lead">북마크한 코스 <b id="saved-count">0</b>개 · 비교 목록 <b id="cmp-list-count">0</b>곳. 저장 정보는 서버로 전송되지 않고 이 브라우저에만 남습니다.</p>
</section>
<section class="wrap section saved-section">
  <div class="panel"><div class="panel-head panel-head-plain"><h2>북마크</h2><a class="mini-btn" href="/compare">비교 화면으로 ${ICONS.arrow}</a></div><div class="saved-list" id="saved-list"><p class="saved-empty">아직 저장한 코스가 없습니다. <a href="/courses">코스 탐색</a>에서 카드의 북마크 아이콘을 눌러 담아 보세요.</p></div></div>
  <div class="panel"><div class="panel-head panel-head-plain"><h2>비교 목록</h2></div><div class="saved-list" id="cmp-list"><p class="saved-empty">비교에 담은 코스가 없습니다. 카드의 비교 아이콘을 누르면 여기에 모입니다.</p></div></div>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/saved.png"), jsonLd, content, snapshot, fresh, navActive: "", base, page: "saved", scriptData: clientData(snapshot, base) });
}

/* ------------------------------------------------------------------ level */

export function regionGroup(region) {
  const w = String(region || "").split(/\s+/)[0] || "";
  if (["서울", "경기", "인천"].includes(w)) return "수도권";
  if (w === "강원") return "강원";
  if (["충북", "충남", "대전", "세종"].includes(w)) return "충청";
  if (["전북", "전남", "광주", "광주·전남"].includes(w)) return "전라";
  if (["경북", "경남", "대구", "대구·경북", "부산", "울산"].includes(w)) return "경상";
  if (w === "제주") return "제주";
  return "기타";
}

export const REGION_GROUPS = ["수도권", "강원", "충청", "전라", "경상", "제주"];

export function renderLevel(snapshot, fresh, base, weather = null) {
  const courses = snapshot.courses;
  const meta = snapshot.meta;
  const wxOn = !!(weather && weather.available);
  const canonical = absUrl(base, "/level");
  const title = `내 레벨 — 다녀온 산으로 정하는 내 산행 레벨 Lv.1~Lv.5 | ${APP_NAME}`;
  const description = `다녀온 산을 고르면 실제 최대 내리막 경사·코스 수·무릎 반응으로 내 산행 레벨(Lv.1 산책 입문~Lv.5 급경사 마스터)이 정해지고 이 브라우저에 기억됩니다. 내 레벨에 딱 맞는 산과 비·젖은 길 제외 추천을 확인하세요.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];

  const regionChips = [`<button type="button" class="chip is-active" data-lv-region="all" aria-pressed="true">전체</button>`]
    .concat(REGION_GROUPS.map((g) => `<button type="button" class="chip" data-lv-region="${esc(g)}" aria-pressed="false">${esc(g)}</button>`)).join("");
  const diffChips = [
    `<button type="button" class="chip is-active" data-lv-diff="all" aria-pressed="true">전체</button>`,
    `<button type="button" class="chip" data-lv-diff="safe" aria-pressed="false">무릎 안전</button>`,
    `<button type="button" class="chip" data-lv-diff="care" aria-pressed="false">주의 필요</button>`,
    `<button type="button" class="chip" data-lv-diff="hard" aria-pressed="false">도전 코스</button>`,
  ].join("");

  const items = courses.map((c) => {
    const cls = classOf(c.max_down_pct);
    const w = weatherFor(weather, c.slug);
    const rg = regionGroup(c.region);
    const hay = [c.name, c.short, c.region, c.entity].join(" ").toLowerCase();
    return `<div class="lv-item" data-slug="${esc(c.slug)}" data-region="${esc(rg)}" data-cat="${cls.key}" data-wx="${esc(w.status)}" data-hay="${esc(hay)}">
      <button type="button" class="lv-ref" data-slug="${esc(c.slug)}" aria-pressed="false">
        <span class="lv-ref-check" aria-hidden="true">${ICONS.check}</span>
        <span class="lv-ref-body"><strong>${esc(c.name)}</strong><small>${esc(c.region)} · 최대 내리막 ${fmt(c.max_down_pct)}% · 무릎 하중 ${fmt(c.knee_load_ratio)}배 · ${esc(w.short)}</small></span>
        <span class="lv-ref-down ${cls.key === "safe" ? "is-safe" : "is-hot"}">−${fmt(c.max_down_pct)}%</span>
      </button>
      <div class="lv-feel" data-slug="${esc(c.slug)}" role="group" aria-label="${esc(c.short)} 무릎 반응" hidden>
        <span class="lv-feel-k">이 코스가 나에게</span>
        ${FEEL_OPTS.map(([k, label]) => `<button type="button" class="lv-feel-btn${k === "normal" ? " is-active" : ""}" data-feel="${k}" aria-pressed="${k === "normal" ? "true" : "false"}">${label}</button>`).join("")}
      </div>
    </div>`;
  }).join("\n");

  const rulesHtml = LEVEL_SYSTEM.map((lv) => {
    const hint = lv.level === 1 ? "다녀온 산이 없거나 완만한(12% 미만) 코스만"
      : lv.level === 2 ? "최대 내리막 12%↑ 코스 또는 2코스 이상"
      : lv.level === 3 ? "최대 내리막 20%↑ 코스 또는 4코스 이상"
      : lv.level === 4 ? "최대 내리막 30%↑ 코스 또는 6코스 이상"
      : "최대 내리막 40%↑ 코스 2곳(총 4코스↑) 또는 10코스 이상";
    return `<li><b>${lv.level === 1 ? "Lv.1" : "Lv." + lv.level} ${esc(lv.name)}</b><span>${esc(hint)}</span></li>`;
  }).join("");

  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 내 레벨</p>
  <h1>내 레벨</h1>
  <p class="lead">다녀온 산을 고르면 실제 최대 내리막 경사·코스 수·무릎 반응으로 Lv.1~Lv.5가 정해지고, 이 브라우저에 기억됩니다.</p>
</section>
<section class="wrap level-layout">
  <aside class="panel level-result" id="level-result" aria-live="polite">
    <p class="level-k">내 산행 레벨</p>
    <div class="level-head"><span class="level-n" id="level-n">Lv.1</span><span class="level-name" id="level-name">산책 입문</span></div>
    <p class="level-summary" id="level-summary">아직 다녀온 산을 고르지 않았어요. 오른쪽에서 다녀온 산을 골라 보세요.</p>
    <dl class="level-metrics">
      <div><dt>다녀온 코스</dt><dd id="lm-count">0곳</dd></div>
      <div><dt>최대 내리막</dt><dd id="lm-down">–</dd></div>
      <div><dt>무릎 하중</dt><dd id="lm-ratio">–</dd></div>
      <div><dt>무릎 반응</dt><dd id="lm-feel">–</dd></div>
    </dl>
    <p class="level-next" id="level-next">다음 레벨 Lv.2 둘레길까지: 최대 내리막 12%↑ 코스 1곳 또는 코스 2곳 (현재 0곳)</p>
    <p class="level-cap" id="level-cap" hidden></p>
    <div class="level-reset-row"><button type="button" class="level-reset" id="level-reset">기록 초기화</button><span class="level-reset-note" id="level-reset-note" hidden>한 번 더 누르면 지워져요</span></div>
    <div class="level-legend">
      <p class="level-legend-k">레벨 기준 — 가짜 점수 없이 실측 지표 그대로</p>
      <ul class="level-rules">${rulesHtml}</ul>
      <p class="level-legend-note">무릎 시큰 반응이 절반 이상이면 권장 난이도 상한을 한 단계 낮춰 안전하게 안내해요. 날씨로 제외된 산은 '내 레벨에 딱 맞는 산' 추천에서 뺍니다.</p>
    </div>
  </aside>
  <div class="level-main">
    <div class="panel level-picker">
      <div class="level-picker-head">
        <h2>다녀온 산 고르기 <small>52개 실측 코스 · 여러 곳 선택 가능</small></h2>
        <label class="level-search"><span class="search-ic">${ICONS.search}</span><input type="search" id="level-search" placeholder="산 이름·지역 검색" aria-label="다녀온 산 검색" autocomplete="off"></label>
      </div>
      <div class="chip-row" id="level-region-chips" role="group" aria-label="지역">${regionChips}</div>
      <div class="chip-row" id="level-diff-chips" role="group" aria-label="난이도">${diffChips}</div>
      <div class="lv-list" id="lv-list">
${items}
      </div>
      <p class="small muted" id="lv-empty" hidden>조건에 맞는 코스가 없어요. 검색어나 칩을 바꿔 보세요.</p>
    </div>
    <div class="panel level-wx-panel">
      <div class="panel-head panel-head-plain">
        <h2>날씨 기준 추천</h2>
        <button type="button" class="wx-toggle${wxOn ? " is-on" : ""}" id="level-wx-toggle" aria-pressed="${wxOn ? "true" : "false"}" title="현재 비/눈 또는 최근 48시간 누적 강수 2.0mm 이상인 코스를 추천에서 제외"><i aria-hidden="true"></i>비·젖은 길 제외</button>
      </div>
      <p class="wx-note" id="level-wx-note">${esc(weatherSummaryText(weather))}</p>
      ${wxExcludedBlock(courses, weather, "wx-excluded-level")}
    </div>
    <div class="panel level-rec-panel" id="level-rec-panel">
      <div class="panel-head panel-head-plain"><h2 id="level-rec-title">내 레벨에 딱 맞는 산</h2><span class="small muted" id="level-rec-count"></span></div>
      <p class="small muted" id="level-rec-note">다녀온 산을 고르면 내 레벨에 맞는 산을 여기에 모아 드려요.</p>
      <div class="course-grid course-grid-2" id="level-rec-grid"></div>
    </div>
  </div>
</section>`;

  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/home.png"), jsonLd, content, snapshot, fresh, navActive: "level", base, page: "level", scriptData: clientData(snapshot, base, weather) });
}

/* -------------------------------------------------------------- methodology */

export function renderMethodology(snapshot, fresh, base) {
  const meta = snapshot.meta;
  const canonical = absUrl(base, "/methodology");
  const title = `데이터·방법론 — GenRank API v2 · OpenStreetMap · SRTM 30m | ${APP_NAME}`;
  const description = `Slope의 숫자가 어디서 오는지 설명합니다. GenRank API v2 ${meta.week_label} 측정, OpenStreetMap 보행 경로, SRTM 30m 고도, 무릎 하중 공식과 한계, 주간 자동 갱신 구조.`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "TechArticle", name: title, url: canonical, description, isPartOf: { "@type": "WebApplication", name: APP_NAME, url: absUrl(base, "/") } }];
  const qList = (meta.questions || []).map((q) => `<li><a href="https://www.genrank.com/ko-kr/q/${encodeURIComponent(q.slug)}" target="_blank" rel="noopener">${esc(q.text)}</a> <small>· AI ${q.models.length}곳 · ${q.weeks_measured}주 측정</small></li>`).join("");
  const content = `
<section class="wrap page-head">
  <p class="eyebrow"><a href="/">홈</a> / 데이터·방법론</p>
  <h1>데이터와 계산 방법</h1>
  <p class="lead">Slope는 AI가 추천한 산의 ‘느낌’이 아니라, 실제 보행 경로의 내리막 경사와 고도로 숫자를 만듭니다. 가짜 수치나 임의 보정은 없습니다.</p>
</section>
<section class="wrap section method-grid">
  <div class="panel">
    <h2>1. AI 추천 데이터 — GenRank API v2</h2>
    <p>GenRank.com API v2의 <strong>${esc(meta.week_label)}</strong>(${esc(meta.week_start)} 에디션 · 방법론 v${esc(meta.methodology_version)}) 측정 결과를 그대로 씁니다. 산 및 등산로 ${esc(meta.categories["places-travel-mountains"].total)}곳·국립공원 ${esc(meta.categories["places-travel-parks"].total)}곳 순위와, 질문 ${meta.questions.length}개에 대한 AI ${meta.model_names.length}곳(${esc(meta.model_names.join(", "))})의 응답 원문·인용 출처를 분석했습니다.</p>
    <ul class="method-list">${qList}</ul>
    <table class="api-table"><thead><tr><th>용도</th><th>GenRank API v2 호출 경로</th></tr></thead><tbody>
      <tr><td>최신 측정 주 확인(런타임)</td><td><code>GET /v2/runs?language=ko&amp;weeks=2</code> → <code>/api/freshness</code> · <code>/api/genrank/runs</code></td></tr>
      <tr><td>산·등산로 순위</td><td><code>GET /v2/categories/places-travel-mountains/rankings</code> (스냅샷 빌드)</td></tr>
      <tr><td>질문별 응답 원문</td><td><code>GET /v2/questions/{slug}/results</code></td></tr>
      <tr><td>개별 산 개요</td><td><code>GET /v2/entities/{id}/overview</code></td></tr>
      <tr><td>실시간 상위 5곳(런타임)</td><td><code>GET /v2/categories/places-travel-mountains/rankings?limit=5</code> → <code>/api/genrank/live</code></td></tr>
    </tbody></table>
    <p class="small muted">API 키(<code>GENRANK_API_KEY</code>)는 Cloudflare Worker secret으로만 보관하며 소스·스냅샷·응답 어디에도 노출되지 않습니다. 주간 Cron(<code>scheduled</code> 핸들러)이 새 완료 주차를 확인합니다.</p>
  </div>
  <div class="panel">
    <h2>2. 실제 경로와 고도 — OpenStreetMap · SRTM 30m</h2>
    <p>코스마다 실제 들머리 좌표에서 정상 좌표까지 OpenStreetMap 보행로(path·footway·steps·track·pedestrian 등) 그래프의 최단 보행 경로를 찾습니다. 그 경로를 거리 기준 16~30개 지점으로 나눠 표고를 받습니다(OpenTopoData SRTM 30m, 실패 시 Open-Meteo Copernicus DEM).</p>
    <h2>3. 최대 내리막 경사</h2>
    <p>경로의 표고를 3점 이동평균으로 살짝 다듬은 뒤, <strong>${meta.courses ? 500 : 500}m 지속 구간</strong>(짧은 코스는 경로의 40%)의 평균 기울기가 가장 큰 구간을 찾습니다. 왕복 코스는 정상에서 되돌아 내려올 때의 하강 기울기를, 편도 코스는 실제 진행 방향의 하강 기울기를 경사도(%)로 씁니다.</p>
    <h2>4. 무릎 하중 추정식</h2>
    <p><code>ratio(d) = 1.2 + 0.08·d + 0.003·d²</code> (d = 최대 내리막 경사도 %, 35% 상한) — 평지 보행을 체중의 1.2배로 보고, 내리막 경사가 가팔라질수록 무릎 충격이 커지는 것을 참고용으로 추정한 값입니다. 의학적 진단이 아닙니다.</p>
    <h2>5. 내 산행 레벨 (Lv.1~Lv.5) — 이 브라우저에만 저장</h2>
    <p>다녀온 산을 고르면 그 코스들의 <strong>실측 최대 내리막 경사</strong>와 <strong>다녀온 코스 수</strong>, 그리고 고른 <strong>무릎 반응</strong>(편했음·보통·무릎 시큰)으로만 레벨을 정합니다. <code>Lv.2</code> 최대 내리막 12%↑ 또는 2코스 · <code>Lv.3</code> 20%↑ 또는 4코스 · <code>Lv.4</code> 30%↑ 또는 6코스 · <code>Lv.5</code> 40%↑ 2곳(총 4코스↑) 또는 10코스. 무릎 시큰 비율이 50% 이상이면 권장 난이도 상한을 한 단계 낮춥니다. 레벨·다녀온 산 기록은 서버로 보내지 않고 이 브라우저의 <code>localStorage</code>(<code>slope.profile.v1</code>)에만 남습니다.</p>
    <h2>6. 날씨 기준 추천 제외 — Open-Meteo</h2>
    <p>각 코스 정상 좌표의 실측 예보를 <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> <code>/v1/forecast</code>(무료, API 키 없음)에서 한 번에 받아 판정합니다. <strong>비/눈 예보</strong>(현재 비·눈 또는 오늘 강수 1.0mm↑ 또는 오늘 강수확률 60%↑)와 <strong>최근 비</strong>(최근 48시간 누적 강수 2.0mm↑)는 추천에서 빼고, 실제 강수량과 함께 이유를 표시합니다. 예보를 불러오지 못하면 추천에서 잘못 제외하지 않도록 아무 코스도 빼지 않습니다. 결과는 Worker 캐시에 30분간 보관합니다.</p>
    <h2>7. 한계</h2>
    <ul class="method-list"><li>OpenTopoData SRTM 30m가 응답하지 않아 Copernicus DEM 90m로 대체된 코스는 실제 계단·바위의 짧은 변화를 완만하게 표현할 수 있습니다.</li><li>코스는 대표 들머리→정상 경로 한 개이며, 다른 등산로로 오르내리면 수치가 달라집니다.</li><li>날씨·노면 상태·개인 체력은 반영하지 않습니다.</li></ul>
    <h2>8. 갱신</h2>
    <p>스냅샷: ${esc(meta.generated_at)} · 측정 ${esc(String(meta.measured_from).slice(0, 10))} · 최신 확인: ${esc(freshnessLine(snapshot, fresh))}</p>
    <p>주간 자동 갱신: 매주 월·목 06:00(KST) Cron(<code>scheduled</code>)이 GenRank API v2 <code>GET /v2/runs?language=ko&amp;weeks=2</code>를 호출해 새 완료 주차를 확인하고 결과를 Cache API에 기록합니다. 새 주가 현재 스냅샷(${esc(meta.week_label)})보다 최신이면 모든 페이지 상단에 새 측정 주 배너를 띄우고, 다음 스냅샷 빌드(<code>python3 scripts/build_snapshot.py</code>)가 새 주 순위·응답·인용을 다시 읽어 갱신합니다. Open-Meteo 날씨는 30분마다 다시 읽고, 불러오지 못하거나 4.5초 넘게 느리면 아무 코스도 제외하지 않고 안내 문구를 띄웁니다.</p>
  </div>
</section>`;
  return layout({ title, description, canonical, ogImage: absUrl(base, "/og/methodology.png"), jsonLd, content, snapshot, fresh, navActive: "", base, page: "methodology" });
}

/* -------------------------------------------------------- misc / 404 / seo */

export function renderNotFound(snapshot, fresh, base) {
  const title = `페이지를 찾을 수 없습니다 | ${APP_NAME}`;
  const description = "요청한 페이지가 없습니다. 코스 탐색에서 산행 코스를 찾아보세요.";
  const content = `<section class="wrap page-head notfound"><p class="eyebrow">404</p><h1>찾으시는 페이지가 없어요</h1><p class="lead">주소를 다시 확인하거나 <a href="/courses">코스 탐색</a>에서 산행 코스를 찾아보세요.</p><a class="btn btn-primary" href="/courses">코스 탐색으로</a></section>`;
  return layout({ title, description, canonical: absUrl(base, "/"), ogImage: absUrl(base, "/og/home.png"), content, snapshot, fresh, base, page: "404", noindex: true });
}

export function renderRobots(base) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${absUrl(base, "/sitemap.xml")}\n`;
}

export function renderSitemap(snapshot, base) {
  const now = String(snapshot.meta.generated_at || "").slice(0, 10);
  const urls = ["/", "/level", "/courses", "/experience", "/match", "/compare", "/saved", "/methodology", ...snapshot.courses.map((c) => courseUrl(c.slug))]
    .map((u) => `  <url><loc>${esc(absUrl(base, u))}</loc><lastmod>${now}</lastmod></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
