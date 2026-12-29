// Unit + SSR tests for 무릎 괜찮아요? (KneeCheck) v1.0 — run: node scripts/test_unit.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src/snapshot.json"), "utf8"));
const svg = await import(path.join(ROOT, "src/lib/svg.js"));
const render = await import(path.join(ROOT, "src/lib/render.js"));
const genrank = await import(path.join(ROOT, "src/lib/genrank.js"));

let passed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; }
  catch (e) { failures.push({ name, error: String(e.message || e) }); console.log("FAIL " + name + " — " + (e.message || e)); }
}

const BASE = "https://knee-check.helpaboutflux.workers.dev";
const FRESH = { configured: true, ok: true, latest_week_start: "2026-12-27", latest_week_label: "2026-53 주", snapshot_week_start: "2026-12-27", snapshot_week_label: "2026-53 주", up_to_date: true, source: "live" };
const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/u;

// ---------------------------------------------------------------- snapshot data
t("snapshot: 32 courses, week 2026-53 주, methodology 7.3", () => {
  assert.equal(snap.courses.length, 32);
  assert.equal(snap.meta.week_label, "2026-53 주");
  assert.equal(snap.meta.week_start, "2026-12-27");
  assert.equal(snap.meta.methodology_version, "7.3");
  assert.equal(snap.meta.model_names.length, 6);
  assert.equal(snap.meta.questions.length, 5);
});
t("snapshot: categories totals from GenRank (mountains 224, parks 134)", () => {
  assert.equal(snap.meta.categories["places-travel-mountains"].total, 224);
  assert.equal(snap.meta.categories["places-travel-parks"].total, 134);
});
t("snapshot: every course has unique slug, GenRank rank, real geometry, profile 16~30 pts", () => {
  const slugs = new Set();
  for (const c of snap.courses) {
    assert.ok(!slugs.has(c.slug), "dup " + c.slug); slugs.add(c.slug);
    assert.ok(c.rank >= 1 && c.rank <= 224, c.slug + " rank");
    assert.ok(c.score > 0, c.slug + " score");
    assert.ok(c.dist_km > 0.5 && c.dist_km < 20, c.slug + " dist");
    assert.ok(c.gain_m >= 0, c.slug + " gain");
    assert.ok(c.profile.length >= 15 && c.profile.length <= 30, c.slug + " pts " + c.profile.length);
    for (let i = 1; i < c.profile.length; i++) assert.ok(c.profile[i].km >= c.profile[i - 1].km, c.slug + " km mono");
    assert.equal(c.profile[0].km, 0);
    assert.ok(c.max_down_pct >= 0 && c.max_down_pct < 80, c.slug + " down");
    assert.ok(c.steep_to_km > c.steep_from_km, c.slug + " steep window");
    assert.ok(c.elev_source.includes("SRTM 30m") || c.elev_source.includes("Open-Meteo"), c.slug + " elev source");
    assert.ok(c.entity_desc && c.entity_desc.length > 10, c.slug + " desc");
    assert.ok(c.rt_min >= 20, c.slug + " rt");
    assert.equal(c.alternatives.length, 2, c.slug + " alts");
    for (const a of c.alternatives) { assert.ok(snap.courses.some((x) => x.slug === a) && a !== c.slug, c.slug + " alt valid"); }
  }
});
t("snapshot: knee ratio = 1.2+0.08d+0.003d² capped at 35", () => {
  for (const c of snap.courses) {
    const d = Math.min(c.max_down_pct, 35);
    const expect = Math.round((1.2 + 0.08 * d + 0.003 * d * d) * 100) / 100;
    assert.ok(Math.abs(c.knee_load_ratio - expect) < 0.011, c.slug + " ratio " + c.knee_load_ratio + " vs " + expect);
    assert.ok(c.knee_load_ratio >= 1.2 && c.knee_load_ratio <= 7.69);
  }
});
t("snapshot: risk grades follow thresholds (12 / 20 / 30)", () => {
  for (const c of snap.courses) {
    const d = c.max_down_pct;
    const expect = d >= 30 ? "very_high" : d >= 20 ? "high" : d >= 12 ? "care" : "low";
    assert.equal(c.risk.key, expect, c.slug);
  }
});
t("snapshot: reversal score = max_down + 14×ease_level(0~3)", () => {
  for (const c of snap.courses) {
    assert.ok(c.ease_level >= 0 && c.ease_level <= 3, c.slug + " ease");
    assert.ok(Math.abs(c.reversal_score - (c.max_down_pct + 14 * c.ease_level)) < 0.11, c.slug);
  }
});
t("snapshot: exactly 3 gentle (≤10%) and 29 knee-care (≥12%) courses; ≥1 beginner mention", () => {
  const parents = snap.courses.filter((c) => c.max_down_pct <= 10).length;
  const knee = snap.courses.filter((c) => c.max_down_pct >= 12).length;
  assert.equal(parents, 3);
  assert.equal(knee, 29);
  assert.ok(snap.courses.filter((c) => c.ease_level >= 1).length >= 8);
});
t("snapshot: top reversal hook is a real course with ease signal + steep hidden descent", () => {
  const hook = snap.courses.find((c) => c.slug === snap.meta.top_reversal[0]);
  assert.ok(hook, "hook exists");
  assert.ok(hook.ease_level >= 1, "hook has AI ease signal");
  assert.ok(hook.max_down_pct >= 15, "hook has real descent");
  assert.equal(hook.slug, "inwangsan");
  assert.equal(hook.max_down_pct, 34.2);
});
t("snapshot: keyword ease never from negative phrase (북한산 백운대 '빡셀 수 있으므로' excluded)", () => {
  const c = snap.courses.find((x) => x.slug === "bukhansan-baegundae");
  assert.equal(c.ease_level, 0);
  assert.ok(c.quotes.some((q) => (q.snippet || "").includes("빡셀")));
});
t("snapshot: AI evidence — quotes/citations/GenRank urls are real", () => {
  const withQuotes = snap.courses.filter((c) => c.quotes.length >= 1).length;
  assert.ok(withQuotes >= 25, "quotes on " + withQuotes);
  const achasan = snap.courses.find((c) => c.slug === "achasan");
  assert.ok(achasan.quotes.some((q) => q.model === "Claude Haiku 5.5" && q.rank === 1));
  assert.ok(achasan.citations.length >= 1 && achasan.citations[0].url.startsWith("http"));
  assert.ok(achasan.ease.some((e) => e.source === "GenRank AI 설명"));
  assert.ok(achasan.qstats[0].inclusion > 0.9);
});
t("snapshot: no fake / placeholder values or secrets", () => {
  const raw = JSON.stringify(snap);
  assert.ok(!/GENRANK_API_KEY|Bearer |grk_|YOUR_|example\.com|lorem ipsum|가짜|\bTODO\b/i.test(raw));
  assert.equal(snap.courses.every((c) => c.window_m >= 250 && c.window_m <= 500), true);
});
t("snapshot: no emoji anywhere in snapshot", () => { assert.ok(!EMOJI.test(JSON.stringify(snap))); });

// ------------------------------------------------------------------ SVG lib
t("svg: esc / fmt / int / angleOf / kneeRatio", () => {
  assert.equal(svg.esc('<a href="x">&'), "&lt;a href=&quot;x&quot;&gt;&amp;");
  assert.equal(svg.fmt(34.24, 1), "34.2");
  assert.equal(svg.int(1157), "1,157");
  assert.ok(Math.abs(svg.angleOf(34.2) - 18.87) < 0.05);
  assert.equal(svg.kneeRatio(20), 4);
  assert.equal(svg.kneeRatio(35), 7.68);
  assert.equal(svg.kneeRatio(90), 7.68); // capped
  assert.equal(svg.kneeRatio(0), 1.2);
});
t("svg: sparkline has path + steep window", () => {
  const out = svg.sparklineSvg(snap.courses[0]);
  assert.ok(out.startsWith("<svg") && out.includes("<path") && out.includes("<rect"));
});
t("svg: profileSvg draws steep tag, scrubber elements and unique gradient ids", () => {
  const c = snap.courses.find((x) => x.slug === "inwangsan");
  const out = svg.profileSvg(c, { width: 760, height: 300 });
  assert.ok(out.includes("최대 내리막 34.2%"));
  assert.ok(out.includes("scrub-line") && out.includes("scrub-dot"));
  assert.ok(out.includes('id="p-inwangsan-fill"'));
  assert.ok(out.includes("profile-svg"));
});
t("svg: profile tag says 완만한 하산 for gentle courses", () => {
  const c = snap.courses.find((x) => x.slug === "juwangsan-yongchu");
  assert.ok(svg.profileSvg(c).includes("완만한 하산"));
});

// ------------------------------------------------------------------- render
t("render: cleanMarkdown + prettyQuote strip table pipes & duplicate name", () => {
  const c = { short: "인왕산", entity: "인왕산", name: "인왕산 성곽 코스" };
  const q = "| 인왕산 | 인왕산 | 쉬움\\~보통 | 도심 속 성곽길, 짧고 부담 없는 코스 | 도심 산행 선호자 |";
  assert.equal(render.cleanMarkdown(q), "인왕산 · 쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스 · 도심 산행 선호자");
  assert.equal(render.prettyQuote(q, c), "쉬움~보통 · 도심 속 성곽길, 짧고 부담 없는 코스 · 도심 산행 선호자");
  assert.equal(render.cleanMarkdown("**서울 아차산**이 가장 많이 추천"), "서울 아차산이 가장 많이 추천");
});
t("render: etaText & walkGuide", () => {
  assert.equal(render.etaText(110), "약 1시간 50분");
  assert.equal(render.etaText(40), "약 40분");
  assert.ok(render.walkGuide(34.2).includes("스틱 필수"));
  assert.ok(render.walkGuide(5.6).includes("편한 보폭"));
});
t("render: home SSR — title, description, canonical, OG, JSON-LD, genrank.com, week, 32 cards", () => {
  const html = render.renderHome(snap, FRESH, BASE);
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("<title>무릎 괜찮아요?"));
  assert.ok(html.includes('name="description"'));
  assert.ok(html.includes('rel="canonical" href="https://knee-check.helpaboutflux.workers.dev/"'));
  assert.ok(html.includes('property="og:image" content="https://knee-check.helpaboutflux.workers.dev/og/home.png"'));
  assert.ok(html.includes('"@type":"WebApplication"') && html.includes('"@type":"ItemList"'));
  assert.ok(html.includes("genrank.com/ko-kr/c/places-travel-mountains"));
  assert.ok(html.includes("2026-53 주"));
  assert.ok(html.includes("오늘의 경사 주의 코스"));
  assert.ok(html.includes("34.2%"));
  assert.equal((html.match(/class="card course-card"/g) || []).length, 32);
  assert.ok(html.includes("부모님과 (최대 10%↓)") && html.includes("무릎 조심 (내리막 12%↑)") && html.includes("반전 큰 순") && html.includes("초보·가벼운 언급"));
  assert.ok(html.includes("다음 행동 3단계"));
  assert.ok(!EMOJI.test(html), "no emoji");
  assert.ok(!/#7C3AED|#8B5CF6|backdrop-filter/i.test(html));
  assert.ok(html.includes('id="knee-data"'));
});
t("render: home with fresh banner when a newer week exists", () => {
  const stale = { ...FRESH, latest_week_start: "2027-01-03", latest_week_label: "2027-01 주", up_to_date: false };
  const html = render.renderHome(snap, stale, BASE);
  assert.ok(html.includes("fresh-banner") && html.includes("2027-01 주"));
});
t("render: course detail SSR — all 32 pages contain meta, TouristAttraction JSON-LD, genrank links, AI quotes, week", () => {
  for (const c of snap.courses) {
    const html = render.renderCourse(snap, c, FRESH, BASE, snap.courses);
    assert.ok(html.includes(svg.esc(c.name)), c.slug + " name");
    assert.ok(html.includes('"@type":"TouristAttraction"'), c.slug + " ld");
    assert.ok(html.includes('"@type":"BreadcrumbList"'), c.slug + " crumbs");
    assert.ok(html.includes(`/og/course-${c.slug}.png`), c.slug + " og");
    assert.ok(html.includes("genrank.com/ko-kr/e/"), c.slug + " entity link");
    assert.ok(html.includes("genrank.com/ko-kr/c/places-travel-"), c.slug + " cat link");
    assert.ok(html.includes("2026-53 주"), c.slug + " week");
    assert.ok(html.includes("경사 체험관") && html.includes("exp-svg"), c.slug + " simulator");
    assert.ok(html.includes("weight-range") && html.includes("knee-calc"), c.slug + " calculator");
    assert.ok(html.includes("profile-svg") && html.includes("pf-range"), c.slug + " profile");
    assert.ok(html.includes(c.start_name) && html.includes(c.end_name), c.slug + " trailhead/end");
    assert.ok(!EMOJI.test(html), c.slug + " emoji");
    assert.ok(!html.includes("GENRANK_API_KEY"), c.slug + " no key name");
  }
});
t("render: course detail includes quotes for courses with AI mentions and honest fallback otherwise", () => {
  const inw = snap.courses.find((c) => c.slug === "inwangsan");
  const h1 = render.renderCourse(snap, inw, FRESH, BASE, snap.courses);
  assert.ok(h1.includes("quote-row") && h1.includes("Naver AI Briefing"));
  assert.ok(h1.includes("쉬움~보통 · 도심 속 성곽길"));
  const wor = snap.courses.find((c) => c.slug === "woraksan-yeongbong");
  assert.equal(wor.quotes.length, 0);
  const h2 = render.renderCourse(snap, wor, FRESH, BASE, snap.courses);
  assert.ok(h2.includes("직접 언급된 문장은 아직 확인되지 않았습니다"));
  assert.ok(h2.includes("인용 출처 도메인"));
});
t("render: alternatives link to valid course URLs", () => {
  const inw = snap.courses.find((c) => c.slug === "inwangsan");
  const html = render.renderCourse(snap, inw, FRESH, BASE, snap.courses);
  for (const a of inw.alternatives) assert.ok(html.includes(`href="/course/${a}"`));
});
t("render: courses page, search query, empty state", () => {
  const all = render.renderCourses(snap, FRESH, BASE, "");
  assert.equal((all.match(/class="card course-card"/g) || []).length, 32);
  const q = render.renderCourses(snap, FRESH, BASE, "성판악");
  assert.ok(q.includes("한라산 성판악 코스") && !q.includes('data-slug="inwangsan"'));
  assert.ok(q.includes('name="robots" content="noindex"'));
  const none = render.renderCourses(snap, FRESH, BASE, "zzzz없는산");
  assert.ok(none.includes("찾지 못했어요"));
});
t("render: compare SSR default + custom + table rows", () => {
  const d = render.renderCompare(snap, FRESH, BASE, []);
  assert.ok(d.includes("cmp-table") && d.includes("최대 내리막 경사") && d.includes("70kg 기준 충격"));
  assert.ok(d.includes("이 중"));
  const c = render.renderCompare(snap, FRESH, BASE, ["inwangsan", "achasan"]);
  assert.ok(c.includes("인왕산 성곽 코스") && c.includes("아차산 생태공원 코스"));
  assert.ok(c.includes("https://knee-check.helpaboutflux.workers.dev/compare?c=inwangsan,achasan"));
});
t("render: methodology page explains every formula, source, API path and limitation", () => {
  const m = render.renderMethodology(snap, FRESH, BASE);
  for (const k of ["/runs?language=ko", "/categories/places-travel-mountains/rankings", "/questions/{slug}/results", "/entities/{id}/overview", "OpenStreetMap", "SRTM 30m", "OpenTopoData", "1.2 + 0.08", "35% 상한", "500m", "의학적 진단이 아닙니다", "2026-53 주", "GenRank.com API v2"]) {
    assert.ok(m.includes(k), "methodology missing: " + k);
  }
  assert.ok(m.includes('"@type":"TechArticle"'));
});
t("render: saved / 404 / robots / sitemap", () => {
  const s = render.renderSaved(snap, FRESH, BASE);
  assert.ok(s.includes("저장한 코스") && s.includes('name="robots" content="noindex"'));
  const n = render.renderNotFound(snap, FRESH, BASE);
  assert.ok(n.includes("찾을 수 없어요") && n.includes('name="robots" content="noindex"'));
  const r = render.renderRobots(BASE);
  assert.ok(r.includes("Sitemap: https://knee-check.helpaboutflux.workers.dev/sitemap.xml") && r.includes("Disallow: /api/"));
  const sm = render.renderSitemap(snap, BASE);
  assert.equal((sm.match(/<loc>/g) || []).length, 36);
  for (const c of snap.courses) assert.ok(sm.includes(`${BASE}/course/${c.slug}`));
});
t("render: client data JSON is valid, compact and has no secrets", () => {
  const json = render.clientData(snap, BASE);
  assert.ok(!json.includes("</script"));
  assert.ok(!/GENRANK_API_KEY|Bearer |grk_/.test(json));
  const d = JSON.parse(json);
  assert.equal(d.courses.length, 32);
  assert.equal(d.meta.week, "2026-53 주");
  assert.equal(d.courses[0].profile[0].length, 3);
});
t("render: no <script> injection via course text (escaped)", () => {
  const evil = { ...snap.courses[0], name: '"><script>alert(1)</script>', entity_desc: "<img src=x onerror=alert(1)>" };
  const html = render.renderCourse(snap, evil, FRESH, BASE, snap.courses);
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});

// ----------------------------------------------------------------- genrank
t("genrank: weekLabel ISO week (2026-12-27 → 2026-53 주, 2027-01-03 → 2027-01 주)", () => {
  assert.equal(genrank.weekLabel("2026-12-27"), "2026-53 주");
  assert.equal(genrank.weekLabel("2027-01-03"), "2027-01 주");
  assert.equal(genrank.weekLabel("2026-12-20"), "2026-52 주");
});
try {
  const r = await genrank.checkFreshness({}, snap.meta, null);
  assert.equal(r.configured, false);
  assert.equal(r.error, "not_configured");
  assert.equal(r.snapshot_week_start, "2026-12-27");
  passed++;
} catch (e) {
  failures.push({ name: "genrank: checkFreshness without key returns not_configured and never throws", error: String(e.message || e) });
  console.log("FAIL freshness fallback — " + (e.message || e));
}

const total = passed + failures.length;
console.log(`\nUNIT ${passed}/${total} passed` + (failures.length ? ` · ${failures.length} failed` : ""));
if (failures.length) { console.log(JSON.stringify(failures, null, 1)); process.exit(1); }
