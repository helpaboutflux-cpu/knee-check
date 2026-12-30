// Unit + SSR tests for Slope (슬로프) v1.1.0 — run: node scripts/test_unit.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src/snapshot.json"), "utf8"));
const render = await import(path.join(ROOT, "src/lib/render.js"));
const genrank = await import(path.join(ROOT, "src/lib/genrank.js"));
const worker = (await import(path.join(ROOT, "src/worker.js"))).default;

let passed = 0;
const failures = [];
async function t(name, fn) {
  try { await fn(); passed++; }
  catch (e) { failures.push({ name, error: String(e.message || e) }); console.log("FAIL " + name + " — " + (e.message || e)); }
}

const BASE = "https://knee-check.helpaboutflux.workers.dev";
const FRESH = { configured: true, ok: true, latest_week_start: "2026-12-27", latest_week_label: "2026-53 주", snapshot_week_start: "2026-12-27", snapshot_week_label: "2026-53 주", up_to_date: true, source: "live" };
const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/u;
const pages = () => {
  const all = [render.renderHome(snap, FRESH, BASE), render.renderCourses(snap, FRESH, BASE), render.renderMethodology(snap, FRESH, BASE), render.renderSaved(snap, FRESH, BASE), render.renderCompare(snap, FRESH, BASE, ["inwangsan", "achasan"]), render.renderMatch(snap, FRESH, BASE, {}), render.renderExperience(snap, FRESH, BASE, "inwangsan"), render.renderNotFound(snap, FRESH, BASE), render.renderSitemap(snap, BASE)];
  for (const c of snap.courses) all.push(render.renderCourse(snap, c, FRESH, BASE, snap.courses));
  return all;
};

// ---------------------------------------------------------------- snapshot data
await t("snapshot: 52 courses ≥ 50, week 2026-53 주, methodology 7.3", () => {
  assert.equal(snap.courses.length, 52);
  assert.ok(snap.courses.length >= 50);
  assert.equal(snap.meta.week_label, "2026-53 주");
  assert.equal(snap.meta.week_start, "2026-12-27");
  assert.equal(snap.meta.methodology_version, "7.3");
  assert.equal(snap.meta.model_names.length, 6);
  assert.equal(snap.meta.questions.length, 5);
});
await t("snapshot: categories totals from GenRank (mountains 224, parks 134)", () => {
  assert.equal(snap.meta.categories["places-travel-mountains"].total, 224);
  assert.equal(snap.meta.categories["places-travel-parks"].total, 134);
});
await t("snapshot: every course has unique slug, GenRank rank, real geometry, profile 16~30 pts", () => {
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
await t("snapshot: knee ratio = 1.2+0.08d+0.003d² capped at 35", () => {
  for (const c of snap.courses) {
    const d = Math.min(c.max_down_pct, 35);
    const expect = Math.round((1.2 + 0.08 * d + 0.003 * d * d) * 100) / 100;
    assert.ok(Math.abs(c.knee_load_ratio - expect) < 0.011, `${c.slug} ratio ${c.knee_load_ratio} vs ${expect}`);
  }
});
await t("snapshot: new 18+ courses are present with real downhill windows", () => {
  for (const s of ["jirisan", "nogodan", "sapasan", "gwanggyosan", "wolchulsan", "baegyangsan", "jangsan", "seonginbong", "uiryeonggil", "deoksungsan", "bisulsan", "yeongchwisan", "goryeosan", "gyeyangsan", "geumjeongsan", "hallasan-gwaneumsa", "seoraksan-gwongeumseong", "gyeryongsan-donghaksa", "yongmasan", "deogyusan-gucheon"]) {
    const c = snap.courses.find((x) => x.slug === s);
    assert.ok(c, "missing " + s);
    assert.ok(c.max_down_pct > 0, s + " down");
  }
});

// ---------------------------------------------------------------- match classifier
await t("match: every course lands in exactly one of good/avoid", () => {
  for (const q of [{ knee: "ok", time: "any", who: "solo" }, { knee: "sting", time: "2h", who: "parents" }, { knee: "protect", time: "3h", who: "parents" }, {}]) {
    const r = render.matchCourses(snap.courses, q);
    assert.equal(r.good.length + r.avoid.length, snap.courses.length, JSON.stringify(q));
    const goodSlugs = new Set(r.good.map((c) => c.slug));
    assert.ok(r.avoid.every((x) => !goodSlugs.has(x.c.slug) && x.reason.length > 0));
  }
});
await t("match: thresholds follow knee / time / companion rules", () => {
  const strict = render.matchCourses(snap.courses, { knee: "protect", time: "2h", who: "parents" });
  for (const c of strict.good) { assert.ok(c.max_down_pct <= 8, c.slug); assert.ok(c.rt_min <= 120, c.slug); assert.ok(c.gain_m <= 800, c.slug); }
  const okAny = render.matchCourses(snap.courses, { knee: "ok", time: "any", who: "solo" });
  for (const c of okAny.good) assert.ok(c.max_down_pct <= 25, c.slug);
  assert.ok(strict.good.length < okAny.good.length, "stricter profile has fewer good courses");
  assert.ok(okAny.good.length >= 3, "default-ish profile still recommends some courses");
});
await t("match: SSR page renders both section headings and segmented controls", () => {
  const html = render.renderMatch(snap, FRESH, BASE, {});
  for (const s of ["내 무릎 맞춤 필터", "갈 만한 코스", "피하는 게 좋아요", "data-match-knee=\"sting\"", "data-match-time=\"2h\"", "data-match-who=\"parents\"", "코스 추천 보기"]) assert.ok(html.includes(s), s);
});

// ---------------------------------------------------------------- SSR pages
await t("render: home hero, stats, filter chips, no fake placeholder elements", () => {
  const html = render.renderHome(snap, FRESH, BASE);
  for (const s of ["AI가 가볍다고 한 산,", "실제 내리막 각도는?", "내리막 경사 실측 검증 서비스", "코스 찾기", "경사 체험관", "추천 하산 코스", "무릎 안전", "주의 필요", "도전 코스", "주간 실측 · API v2", "50", "/assets/hero.webp"]) assert.ok(html.includes(s), s);
  assert.ok(html.includes(`${snap.courses.length - 1 >= 50 ? "52" : snap.courses.length} 코스`) || html.includes("52 코스"));
  assert.ok(!html.includes("김등산"), "no fake profile");
  assert.ok(!html.includes("2024.10.12"), "no fake date");
  assert.ok(!html.includes("시작하기"), "no fake login button");
});
await t("render: detail page shows profile, 4 tiles, live badge, simulator warning, real data only", () => {
  const c = snap.courses.find((x) => x.slug === "inwangsan");
  const html = render.renderCourse(snap, c, FRESH, BASE, snap.courses);
  for (const s of ["고도 및 경사도 프로필", "최대 내리막", "하산 무릎 충격", "누적 상승", "3D 경사 체험관", "3D 경사도 시뮬레이션", "실측 지형 데이터", "verified", "주간 실측 · API v2", "AI 추천 원문과 인용 출처", "오르막은 쉬워도", "−34.2%", "7.4배", "/assets/detail.webp", "genrank.com/ko-kr/e/"]) assert.ok(html.includes(s), s);
  assert.ok(!html.includes("김등산"));
  assert.ok(!html.includes("2024.10.12"));
  assert.ok(!html.includes("로그인"));
});
await t("render: courses page lists 52 cards and search narrows results", () => {
  const all = render.renderCourses(snap, FRESH, BASE, "");
  assert.equal((all.match(/class="ccard"/g) || []).length, 52);
  const q = render.renderCourses(snap, FRESH, BASE, "인왕산");
  assert.ok((q.match(/class="ccard"/g) || []).length >= 1 && (q.match(/class="ccard"/g) || []).length < 52);
  assert.ok(q.includes("noindex"));
});
await t("render: experience page, compare page, methodology API table, sitemap", () => {
  const exp = render.renderExperience(snap, FRESH, BASE, "inwangsan");
  for (const s of ["경사 체험관", "경사 체험 시뮬레이터", "이 코스 최대", "기울기 센서로 체험", "체험할 코스"]) assert.ok(exp.includes(s), s);
  const cmp = render.renderCompare(snap, FRESH, BASE, ["inwangsan", "achasan"]);
  for (const s of ["코스 비교", "고도 단면 겹쳐 보기", "최대 3곳"]) assert.ok(cmp.includes(s), s);
  const m = render.renderMethodology(snap, FRESH, BASE);
  for (const s of ["/api/freshness", "/api/genrank/live", "/v2/runs?language=ko", "OpenStreetMap", "SRTM 30m", "1.2 + 0.08·d + 0.003·d²", "Cron"]) assert.ok(m.includes(s), s);
  const sm = render.renderSitemap(snap, BASE);
  assert.equal((sm.match(/<loc>/g) || []).length, 7 + snap.courses.length);
  assert.ok(sm.includes("/match") && sm.includes("/experience"));
});
await t("render: no emoji and no old brand anywhere in rendered HTML", () => {
  for (const html of pages().filter((x) => !x.startsWith("<?xml"))) {
    assert.ok(!EMOJI.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "emoji found");
    assert.ok(!html.includes("무릎 괜찮아요"), "old brand leaked");
    assert.ok(!html.includes("KneeCheck"), "old name leaked");
    assert.ok(html.includes("Slope"), "brand missing");
    assert.ok(html.includes("og:image"), "og:image missing");
  }
});
await t("render: client data JSON is safe (no raw </script) and has 52 courses", () => {
  const j = render.clientData(snap, BASE);
  assert.ok(!j.includes("</script"));
  const d = JSON.parse(j);
  assert.equal(d.courses.length, 52);
  assert.equal(d.meta.version, "1.1.0");
});

// ---------------------------------------------------------------- genrank / worker
await t("genrank: weekLabel computes ISO week label", () => {
  assert.equal(genrank.weekLabel("2026-12-27"), "2026-53 주");
  assert.equal(genrank.weekLabel("2026-12-20"), "2026-52 주");
});
await t("genrank: checkFreshness returns not_configured without key", async () => {
  const r = await genrank.checkFreshness({}, snap.meta, null);
  assert.equal(r.configured, false);
  assert.equal(r.error, "not_configured");
  assert.equal(r.source, "snapshot");
});
await t("genrank: fetchRunsLive / fetchLiveRankings / runScheduledCheck call the real v2 URLs with Bearer key", async () => {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    if (String(url).includes("/runs")) return new Response(JSON.stringify({ runs: [{ week_start: "2026-12-27", status: "completed", language: "ko", methodology_version: "7.3" }] }), { status: 200, headers: { "X-Quota-Remaining": "900" } });
    return new Response(JSON.stringify({ week_start: "2026-12-27", total: 224, methodology_version: "7.3", rankings: [{ rank: 1, name: "설악산", slug: "설악산", score: 100 }] }), { status: 200 });
  };
  try {
    const runs = await genrank.fetchRunsLive({ GENRANK_API_KEY: "test-key" });
    assert.equal(runs.ok, true);
    assert.equal(runs.latest_week_label, "2026-53 주");
    const live = await genrank.fetchLiveRankings({ GENRANK_API_KEY: "test-key" }, 5);
    assert.equal(live.ok, true);
    assert.equal(live.rankings[0].name, "설악산");
    assert.equal(live.total, 224);
    const cron = await genrank.runScheduledCheck({ GENRANK_API_KEY: "test-key" }, snap.meta);
    assert.equal(cron.ok, true);
    assert.equal(cron.update_available, false);
    assert.ok(calls.some((c) => c.url === "https://www.genrank.com/api/v2/runs?language=ko&weeks=2"));
    assert.ok(calls.some((c) => c.url.startsWith("https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=5")));
    assert.ok(calls.every((c) => c.auth === "Bearer test-key"));
  } finally { globalThis.fetch = orig; }
});
await t("worker: exports fetch + scheduled, routes render and key values never appear", async () => {
  assert.equal(typeof worker.fetch, "function");
  assert.equal(typeof worker.scheduled, "function");
  const env = { SITE_BASE: BASE, GENRANK_API_KEY: "super-secret-should-not-leak", ASSETS: { fetch: async () => new Response("nf", { status: 404 }) } };
  for (const p of ["/", "/courses", "/match", "/experience", "/methodology", "/saved", "/compare", "/course/inwangsan", "/course/jirisan", "/api/health", "/api/courses", "/robots.txt", "/sitemap.xml"]) {
    const res = await worker.fetch(new Request(BASE + p), env, { waitUntil() {} });
    assert.equal(res.status, 200, p);
    const body = await res.text();
    assert.ok(!body.includes("super-secret-should-not-leak"), "secret leaked at " + p);
    if (p.startsWith("/api/health")) { const j = JSON.parse(body); assert.equal(j.app, "slope"); assert.equal(j.version, "1.1.0"); assert.equal(j.courses, 52); assert.equal(j.api_key_configured, true); }
  }
  const nf = await worker.fetch(new Request(BASE + "/course/no-such-course"), env, { waitUntil() {} });
  assert.equal(nf.status, 404);
  const post = await worker.fetch(new Request(BASE + "/", { method: "POST" }), env, { waitUntil() {} });
  assert.equal(post.status, 405);
});

console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length) process.exit(1);
