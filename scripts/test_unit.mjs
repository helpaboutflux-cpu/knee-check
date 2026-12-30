// Unit + SSR tests for Slope (슬로프) v1.2.1 — run: node scripts/test_unit.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src/snapshot.json"), "utf8"));
const render = await import(path.join(ROOT, "src/lib/render.js"));
const genrank = await import(path.join(ROOT, "src/lib/genrank.js"));
const levelLib = await import(path.join(ROOT, "src/lib/level.js"));
const weatherLib = await import(path.join(ROOT, "src/lib/weather.js"));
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
  const all = [render.renderHome(snap, FRESH, BASE), render.renderLevel(snap, FRESH, BASE), render.renderCourses(snap, FRESH, BASE), render.renderMethodology(snap, FRESH, BASE), render.renderSaved(snap, FRESH, BASE), render.renderCompare(snap, FRESH, BASE, ["inwangsan", "achasan"]), render.renderMatch(snap, FRESH, BASE, {}), render.renderExperience(snap, FRESH, BASE, "inwangsan"), render.renderNotFound(snap, FRESH, BASE), render.renderSitemap(snap, BASE)];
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
  assert.equal((sm.match(/<loc>/g) || []).length, 8 + snap.courses.length);
  assert.ok(sm.includes("/match") && sm.includes("/experience") && sm.includes("/level"));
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
  assert.equal(d.meta.version, "1.2.1");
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
  weatherLib._resetWeatherMemory();
  const env = { SITE_BASE: BASE, GENRANK_API_KEY: "super-secret-should-not-leak", WEATHER_DISABLED: "1", ASSETS: { fetch: async () => new Response("nf", { status: 404 }) } };
  for (const p of ["/", "/level", "/courses", "/match", "/experience", "/methodology", "/saved", "/compare", "/course/inwangsan", "/course/jirisan", "/api/health", "/api/weather", "/api/courses", "/robots.txt", "/sitemap.xml"]) {
    const res = await worker.fetch(new Request(BASE + p), env, { waitUntil() {} });
    assert.equal(res.status, 200, p);
    const body = await res.text();
    assert.ok(!body.includes("super-secret-should-not-leak"), "secret leaked at " + p);
    if (p.startsWith("/api/health")) { const j = JSON.parse(body); assert.equal(j.app, "slope"); assert.equal(j.version, "1.2.1"); assert.equal(j.courses, 52); assert.equal(j.api_key_configured, true); }
    if (p.startsWith("/api/weather")) { const j = JSON.parse(body); assert.equal(j.ok, true); assert.equal(j.available, false); assert.equal(j.excluded_count, 0); }
  }
  const nf = await worker.fetch(new Request(BASE + "/course/no-such-course"), env, { waitUntil() {} });
  assert.equal(nf.status, 404);
  const post = await worker.fetch(new Request(BASE + "/", { method: "POST" }), env, { waitUntil() {} });
  assert.equal(post.status, 405);
});

// ---------------------------------------------------------------- v1.2.0: level system
const L = (slugs, feels = {}) => Object.fromEntries(slugs.map((s) => [s, { feel: feels[s] || "normal" }]));
const byDown = (min) => snap.courses.find((c) => c.max_down_pct >= min && c.max_down_pct < min + 6) || snap.courses.find((c) => c.max_down_pct >= min);
await t("level: empty profile → Lv.1 산책 입문, cap 1, next hint present", () => {
  const c = levelLib.computeLevel(snap.courses, {});
  assert.equal(c.level, 1); assert.equal(c.name, "산책 입문"); assert.equal(c.visitedCount, 0); assert.equal(c.capLevel, 1);
  assert.ok(c.next && c.next.level === 2 && c.next.hint.includes("12%"));
});
await t("level: thresholds follow measured downhill % and course count (Lv.2~Lv.5)", () => {
  const gentle = snap.courses.filter((c) => c.max_down_pct < 12);
  const c2 = levelLib.computeLevel(snap.courses, L([byDown(12).slug]));
  assert.equal(c2.level, 2, "one 12%+ course → Lv.2");
  const c2b = levelLib.computeLevel(snap.courses, L(gentle.slice(0, 2).map((c) => c.slug)));
  assert.equal(c2b.level, 2, "two gentle courses → Lv.2");
  const c3 = levelLib.computeLevel(snap.courses, L([byDown(20).slug]));
  assert.equal(c3.level, 3);
  const c4 = levelLib.computeLevel(snap.courses, L([byDown(30).slug]));
  assert.equal(c4.level, 4);
  const steep40 = snap.courses.filter((c) => c.max_down_pct >= 40).slice(0, 2);
  const c5 = levelLib.computeLevel(snap.courses, L([...steep40.map((c) => c.slug), gentle[0].slug, gentle[1].slug]));
  assert.equal(c5.level, 5, "two 40%+ courses + total 4 → Lv.5");
  const c4count = levelLib.computeLevel(snap.courses, L(gentle.slice(0, 4).map((c) => c.slug)));
  assert.equal(c4count.level, 3, "4 gentle courses → Lv.3 by count, not Lv.4");
  assert.equal(c4count.next.level, 4);
});
await t("level: high 무릎 시큰 ratio lowers recommended difficulty cap by one step", () => {
  const steep = byDown(30);
  const withSting = levelLib.computeLevel(snap.courses, L([steep.slug], { [steep.slug]: "sting" }));
  assert.equal(withSting.level, 4); assert.equal(withSting.kneeCapped, true); assert.equal(withSting.capLevel, 3);
  const easy = levelLib.computeLevel(snap.courses, L([steep.slug], { [steep.slug]: "easy" }));
  assert.equal(easy.kneeCapped, false); assert.equal(easy.capLevel, 4);
});
await t("level: course status labels — 다녀옴 / 딱 맞음 / 무릎 주의 / 아직 도전적", () => {
  const calc = { capLevel: 2, level: 2 };
  const gentle = snap.courses.find((c) => c.max_down_pct < 12);
  const mid = snap.courses.find((c) => c.max_down_pct >= 20 && c.max_down_pct < 30);
  const hard = snap.courses.find((c) => c.max_down_pct >= 40);
  const visited = { [gentle.slug]: { feel: "normal" } };
  assert.equal(levelLib.courseStatus(gentle, calc, visited).label, "다녀옴");
  const safe = snap.courses.find((c) => c.max_down_pct >= 12 && c.max_down_pct < 20 && !visited[c.slug]);
  assert.equal(levelLib.courseStatus(safe, calc, visited).label, "딱 맞음");
  assert.equal(levelLib.courseStatus(mid, calc, visited).label, "무릎 주의");
  assert.equal(levelLib.courseStatus(hard, calc, visited).label, "아직 도전적");
});
await t("level: /level SSR renders picker (52 items), rules, toggle and no fake data", () => {
  const html = render.renderLevel(snap, FRESH, BASE);
  assert.equal((html.match(/class="lv-item"/g) || []).length, 52);
  for (const s of ["내 레벨", "다녀온 산 고르기", "산책 입문", "급경사 마스터", "비·젖은 길 제외", "무릎 시큰", "편했음", "기록 초기화", "내 레벨에 딱 맞는 산"]) assert.ok(html.includes(s), s);
  assert.equal((html.match(/class="lv-feel-btn/g) || []).length, 52 * 3);
});
await t("nav: every page lists 내 레벨 first and 경사 체험관 LAST (desktop + mobile share the same nav)", () => {
  for (const html of pages().filter((x) => x.includes('class="main-nav"'))) {
    const nav = html.match(/<nav class="main-nav"[\s\S]*?<\/nav>/)[0];
    const labels = [...nav.matchAll(/class="nav-link[^"]*"[^>]*>([^<]+?)(?: <span|<\/a>)/g)].map((m) => m[1].trim());
    assert.deepEqual(labels, ["내 레벨", "코스 탐색", "내 무릎 맞춤", "비교", "경사 체험관"], "nav order");
    assert.equal(labels[labels.length - 1], "경사 체험관");
    const hrefs = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(hrefs[0], "/level"); assert.equal(hrefs[hrefs.length - 1], "/experience");
  }
});

// ---------------------------------------------------------------- v1.2.0: weather rules
await t("weather: classify rules — wet_now (current / today 1.0mm / prob 60%)", () => {
  const now1 = weatherLib.classifyWeather({ currentMm: 0.1, code: 1, todayMm: 0, todayProb: 0, recent48: 0 });
  assert.equal(now1.status, "wet_now"); assert.equal(now1.excluded, true);
  const now2 = weatherLib.classifyWeather({ currentMm: 0, code: 1, todayMm: 1.0, todayProb: 0, recent48: 0 });
  assert.equal(now2.status, "wet_now");
  const now3 = weatherLib.classifyWeather({ currentMm: 0, code: 3, todayMm: 0.2, todayProb: 60, recent48: 0 });
  assert.equal(now3.status, "wet_now");
  const now4 = weatherLib.classifyWeather({ currentMm: 0, code: 71, snowfall: 0.5, todayMm: 0, todayProb: 0, recent48: 0 });
  assert.equal(now4.status, "wet_now"); assert.equal(now4.short, "눈 예보");
});
await t("weather: classify rules — wet_recent at 2.0mm 48h, clear below, unknown never excluded", () => {
  const rec = weatherLib.classifyWeather({ currentMm: 0, code: 2, todayMm: 0, todayProb: 10, recent48: 2.0 });
  assert.equal(rec.status, "wet_recent"); assert.equal(rec.excluded, true); assert.ok(rec.short.includes("2.0mm")); assert.ok(rec.reason.includes("48시간"));
  const clear = weatherLib.classifyWeather({ currentMm: 0, code: 2, todayMm: 0.5, todayProb: 59, recent48: 1.9 });
  assert.equal(clear.status, "clear"); assert.equal(clear.excluded, false); assert.equal(clear.short, "건조");
  const unk = weatherLib.unknownWeather();
  assert.equal(unk.status, "unknown"); assert.equal(unk.excluded, false);
});
await t("weather: recent48FromHourly sums only the 48 hours ending at the current hour", () => {
  const times = [], vals = [];
  for (let d = 28; d <= 31; d++) for (let h = 0; h < 24; h++) { times.push(`2026-12-${d}T${String(h).padStart(2, "0")}:00`); vals.push(d === 28 && h < 21 ? 10 : 0); }
  vals[48 + 10] = 1.5; // 12-30 10:00
  assert.equal(weatherLib.recent48FromHourly(times, vals, "2026-12-30T21:15"), 1.5, "hour 22:00.. previous day excluded");
  const vals2 = vals.slice(); vals2[48 - 3] = 2.5; // 12-29 21:00 → inside last 48h (22:00 on 28th .. 21:00 on 30th)
  assert.equal(weatherLib.recent48FromHourly(times, vals2, "2026-12-30T21:15"), 4.0);
});
await t("weather: batched Open-Meteo URL carries all 52 coordinates + required params", () => {
  const u = new URL(weatherLib.buildForecastUrl(snap.courses));
  assert.equal(u.host, "api.open-meteo.com");
  assert.equal(u.searchParams.get("latitude").split(",").length, 52);
  assert.equal(u.searchParams.get("longitude").split(",").length, 52);
  for (const k of ["current", "hourly", "daily", "timezone", "past_days", "forecast_days"]) assert.ok(u.searchParams.get(k), k);
  assert.equal(u.searchParams.get("past_days"), "2"); assert.equal(u.searchParams.get("forecast_days"), "2");
  assert.ok(u.searchParams.get("current").includes("precipitation") && u.searchParams.get("current").includes("weather_code"));
  assert.ok(u.searchParams.get("daily").includes("precipitation_probability_max") && u.searchParams.get("daily").includes("temperature_2m_max"));
});
const mockOpenMeteo = (currentMm = 0, todayMm = 0, prob = 5, recentSum = 0) => snap.courses.map((c) => ({
  current: { time: "2026-12-30T21:15", precipitation: currentMm, rain: currentMm, showers: 0, snowfall: 0, weather_code: currentMm > 0 ? 61 : 1, temperature_2m: 1.2 },
  hourly: { time: Array.from({ length: 96 }, (_, i) => `2026-12-${28 + Math.floor(i / 24)}T${String(i % 24).padStart(2, "0")}:00`), precipitation: Array.from({ length: 96 }, (_, i) => (i >= 48 + 21 - 3 ? recentSum / 4 : 0)) },
  daily: { time: ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"], weather_code: [1, 1, 61, 1], precipitation_sum: [0, 0, todayMm, 0], precipitation_probability_max: [0, 0, prob, 0], temperature_2m_min: [-5, -6, -7, -8], temperature_2m_max: [2, 3, 4, 5] },
}));
await t("weather: getWeather parses mocked Open-Meteo response and excludes wet courses (nothing when forecast fails)", async () => {
  weatherLib._resetWeatherMemory();
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(JSON.stringify(mockOpenMeteo(0, 0, 5, 3.0)), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const w = await weatherLib.getWeather({}, null, snap);
    assert.equal(w.available, true); assert.equal(w.source, "open-meteo");
    assert.equal(w.bySlug[snap.courses[0].slug].status, "wet_recent");
    assert.equal(w.bySlug[snap.courses[0].slug].recent48, 3);
  } finally { globalThis.fetch = orig; }
  weatherLib._resetWeatherMemory();
  const orig2 = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("network down"); };
  try {
    const w = await weatherLib.getWeather({}, null, snap);
    assert.equal(w.available, false); assert.equal(Object.keys(w.bySlug).length, 0);
    // SSR with failed weather → no course excluded, honest note shown
    const html = render.renderHome(snap, FRESH, BASE, w);
    assert.ok(html.includes("날씨 정보를 불러오지 못했어요"));
    assert.equal((html.match(/class="ccard is-wx-out"/g) || []).length, 0);
  } finally { globalThis.fetch = orig2; }
});
await t("SSR weather: home/match exclude wet courses, show real precipitation reason, toggle default ON", () => {
  const bySlug = weatherLib.parseForecast(snap.courses, mockOpenMeteo(0, 2.4, 70, 6.2));
  const w = { available: true, source: "open-meteo", fetched_at: "2026-12-30T12:15:00Z", at_label: "21:15", bySlug };
  const home = render.renderHome(snap, FRESH, BASE, w);
  assert.equal((home.match(/class="ccard is-wx-out"/g) || []).length, 52, "all wet → all cards excluded from default view");
  assert.ok(home.includes("날씨·미끄럼으로 제외된 산"));
  assert.ok(home.includes("오늘 강수 2.4mm") && home.includes("오늘 강수확률 70%"));
  assert.ok(home.includes('id="wx-toggle" aria-pressed="true"'));
  const m = render.renderMatch(snap, FRESH, BASE, {}, w);
  assert.ok(m.includes("날씨·미끄럼으로 제외된 산") && m.includes('id="match-wx-toggle" aria-pressed="true"'));
  assert.equal((m.match(/class="mcard is-wx"/g) || []).length, 52);
  const lvl = render.renderLevel(snap, FRESH, BASE, w);
  assert.ok(lvl.includes('id="level-wx-toggle" aria-pressed="true"') && lvl.includes("2.4mm"));
  const detail = render.renderCourse(snap, snap.courses[0], FRESH, BASE, snap.courses, w);
  assert.ok(detail.includes("최근 48시간 6.2mm") && detail.includes("이 코스를 다녀왔나요?"));
});
await t("worker /api/weather: real Open-Meteo batch call mocked → available true + excluded list", async () => {
  weatherLib._resetWeatherMemory();
  const orig = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(String(url)); const j = mockOpenMeteo(0, 0, 5, 0); j[0].hourly.precipitation = j[0].hourly.precipitation.map(() => 0.1); return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } }); };
  try {
    const env = { SITE_BASE: BASE, ASSETS: { fetch: async () => new Response("nf", { status: 404 }) } };
    const res = await worker.fetch(new Request(BASE + "/api/weather"), env, { waitUntil() {} });
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true); assert.equal(j.available, true); assert.equal(j.count, 52); assert.equal(j.excluded_count, 1);
    assert.equal(j.courses[snap.courses[0].slug].status, "wet_recent");
    assert.ok(calls.some((u) => u.startsWith("https://api.open-meteo.com/v1/forecast?") && u.includes("latitude=")));
    const one = await worker.fetch(new Request(BASE + "/api/weather?c=" + snap.courses[1].slug), env, { waitUntil() {} });
    const oj = await one.json();
    assert.equal(oj.count, 1); assert.ok(oj.courses[snap.courses[1].slug]);
  } finally { globalThis.fetch = orig; weatherLib._resetWeatherMemory(); }
});

// ---------------------------------------------------------------- v1.2.1: GenRank links, empty states, slow-weather fallback, docs
await t("v1.2.1 SSR: home/courses/compare/cards expose individual GenRank entity + question links and measurement week", () => {
  const home = render.renderHome(snap, FRESH, BASE);
  const entRx = /https:\/\/www\.genrank\.com\/ko-kr\/e\//g;
  assert.ok((home.match(entRx) || []).length >= 52, "home entity links");
  assert.ok((home.match(/https:\/\/www\.genrank\.com\/ko-kr\/q\//g) || []).length >= 5, "home question links");
  assert.ok(home.includes("https://www.genrank.com/ko-kr/c/places-travel-mountains"));
  for (const c of snap.courses) {
    const url = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(c.entity_slug || c.entity);
    assert.ok(home.includes(`href="${url}"`), "home link " + c.slug);
  }
  const courses = render.renderCourses(snap, FRESH, BASE, "");
  assert.ok((courses.match(entRx) || []).length >= 52, "courses entity links");
  assert.ok((courses.match(/https:\/\/www\.genrank\.com\/ko-kr\/q\//g) || []).length >= 5, "courses question links");
  const cmp = render.renderCompare(snap, FRESH, BASE, ["inwangsan", "achasan"]);
  const inw = snap.courses.find((c) => c.slug === "inwangsan");
  assert.ok(cmp.includes("ko-kr/e/" + encodeURIComponent(inw.entity_slug || inw.entity)), "compare entity link");
  assert.ok(cmp.includes("ko-kr/q/"), "compare question link");
  for (const html of [home, courses, cmp]) assert.ok(html.includes("2026-53 주"), "week label next to data");
  const card = render.courseCard(inw, null, "2026-53 주");
  assert.ok(card.includes(`href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(inw.entity_slug || inw.entity)}"`) && card.includes("2026-53 주"));
});
await t("v1.2.1 SSR: empty search result guides next step + filter empty container exists for client filters", () => {
  const empty = render.renderCourses(snap, FRESH, BASE, "없는산이름");
  for (const s of ["찾지 못했어요", "전체 52개 코스", "genrank.com/ko-kr/c/places-travel-mountains"]) assert.ok(empty.includes(s), s);
  assert.ok(render.renderHome(snap, FRESH, BASE).includes('id="filter-empty"'));
  assert.ok(render.renderCourses(snap, FRESH, BASE, "").includes('id="filter-empty"'));
  const home = render.renderHome(snap, FRESH, BASE);
  for (const s of ["오늘 내 무릎·날씨로 갈 수 있는 산", "다음 행동", "재방문", "다녀왔어요", "#wx-excluded"]) assert.ok(home.includes(s), s);
});
await t("v1.2.1 weather: slow upstream (timeout) → safe fallback message, nothing excluded, /api/weather slow flag", async () => {
  weatherLib._resetWeatherMemory();
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { const e = new Error("The operation was aborted due to timeout"); e.name = "TimeoutError"; throw e; };
  try {
    const w = await weatherLib.getWeather({}, null, snap);
    assert.equal(w.available, false); assert.equal(w.source, "timeout"); assert.equal(w.slow, true);
    assert.ok(weatherLib.weatherSummaryText(w).includes("응답이 느려"));
    const html = render.renderHome(snap, FRESH, BASE, w);
    assert.ok(html.includes("응답이 느려"));
    assert.equal((html.match(/class="ccard is-wx-out"/g) || []).length, 0);
    weatherLib._resetWeatherMemory();
    const res = await worker.fetch(new Request(BASE + "/api/weather"), { SITE_BASE: BASE, ASSETS: { fetch: async () => new Response("nf", { status: 404 }) } }, { waitUntil() {} });
    const j = await res.json();
    assert.equal(j.available, false); assert.equal(j.slow, true); assert.ok(String(j.message).includes("응답이 느려"));
    assert.equal(j.excluded_count, 0);
  } finally { globalThis.fetch = orig; weatherLib._resetWeatherMemory(); }
});
await t("v1.2.1 docs: README covers local run, env vars, API endpoint table, GenRank API v2, deploy, tests, QA screenshots", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const s of ["로컬 실행", "npm install", "npm run dev", "cp .dev.vars.example .dev.vars", "환경변수", "GENRANK_API_KEY", "SITE_BASE", "/api/health", "/api/weather", "/api/freshness", "/api/genrank/runs", "/api/genrank/live", "/api/courses", "/api/course/{slug}", "/v2/runs?language=ko&weeks=2", "wrangler deploy", "npm test", "npm run qa", "docs/screenshots/", "390×844", "1440×900"]) assert.ok(readme.includes(s), s);
});

console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length) process.exit(1);
