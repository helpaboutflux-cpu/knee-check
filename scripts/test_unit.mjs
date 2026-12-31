// Unit + SSR tests for Slope (슬로프) v1.2.2 — run: node scripts/test_unit.mjs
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
  for (const s of ["AI가 가볍다고 한 산,", "실제 내리막 각도는?", "내리막 경사 실측 검증 서비스", "추천 코스 보기", "내 무릎 맞춤", "경사 체험관", "추천 하산 코스", "무릎 안전", "주의 필요", "도전 코스", "주간 실측 · API v2", "50", "/assets/hero.webp"]) assert.ok(html.includes(s), s);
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
  assert.equal(d.meta.version, "1.2.2");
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
    if (p.startsWith("/api/health")) { const j = JSON.parse(body); assert.equal(j.app, "slope"); assert.equal(j.version, "1.2.2"); assert.equal(j.courses, 52); assert.equal(j.api_key_configured, true); }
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

// ---------------------------------------------------------------- v1.2.2: AI 평가 vs 실제 경사, live rankings cache, hero, detail
await t("v1.2.2 aiEvidence: real AI answer text for every course, nothing raw (no ** or |), honest source label", () => {
  let answer = 0, desc = 0;
  for (const c of snap.courses) {
    const ev = render.aiEvidence(c);
    assert.ok(ev.text && ev.text.length >= 4, c.slug + " empty");
    assert.ok(!ev.text.includes("**") && !ev.text.includes("|") && !ev.text.includes("\\~"), c.slug + " raw markdown: " + ev.text);
    assert.ok(ev.kind === "answer" || ev.kind === "desc", c.slug + " kind");
    assert.ok(ev.source && ev.source.length >= 2, c.slug + " source");
    if (ev.kind === "answer") answer++; else desc++;
  }
  assert.ok(answer >= 30, "most courses carry a real AI answer quote: " + answer);
  assert.ok(desc >= 1, "courses without a model quote fall back to the GenRank AI description");
  const inw = render.aiEvidence(snap.courses.find((c) => c.slug === "inwangsan"));
  assert.equal(inw.kind, "answer"); assert.equal(inw.source, "Naver AI Briefing"); assert.ok(inw.text.includes("쉬움"), inw.text);
  const seor = render.aiEvidence(snap.courses.find((c) => c.slug === "seoraksan-wongeumseong") || snap.courses.find((c) => c.slug === "seoraksan-gwongeumseong"));
  assert.equal(seor.kind, "desc"); assert.equal(seor.source, "GenRank AI 설명");
});
await t("v1.2.2 SSR cards: all 52 home/courses cards carry the AI 평가 vs 실제 경사 block + GenRank 근거 link next to the numbers", () => {
  for (const [name, html] of [["home", render.renderHome(snap, FRESH, BASE)], ["courses", render.renderCourses(snap, FRESH, BASE, "")]]) {
    assert.equal((html.match(/class="ai-vs(?: ai-vs-hero)?" data-slug=/g) || []).length >= 52, true, name + " ai-vs blocks");
    assert.ok((html.match(/class="ai-vs-ev"/g) || []).length >= 52, name + " GenRank 근거 links");
    assert.ok((html.match(/class="ai-vs-q"/g) || []).length >= 52, name + " AI quote lines");
    const inw = render.courseCard(snap.courses.find((c) => c.slug === "inwangsan"), null, "2026-53 주");
    assert.ok(inw.includes("AI 평가") && inw.includes("실제 경사") && inw.includes("−34.2%") && inw.includes("×7.4배"));
    assert.ok(inw.includes("쉬움"), "the AI quote is the real answer text");
    assert.ok(/class="ai-vs-real">\s*<span class="ai-vs-k">실제 경사<\/span>\s*<p class="ai-vs-n">.*−34\.2%.*×7\.4배.*<\/p>\s*<a class="ai-vs-ev" href="https:\/\/www\.genrank\.com\/ko-kr\/e\//.test(inw), "GenRank link sits in the same row as the measured numbers");
  }
});
await t("v1.2.2 SSR home hero: short lead + contrast block + immediate actions + revisit chips above the fold", () => {
  const home = render.renderHome(snap, FRESH, BASE);
  const hero = home.match(/<section class="hero">[\s\S]*?<section class="wrap level-strip"/)[0];
  for (const s of ["ai-vs-hero", "AI 평가 vs 실제 경사", "추천 코스 보기", "내 무릎 맞춤", "hero-revisit", "날씨 30분 갱신", "GenRank 주간 변동", "측정 주 2026-53 주", "−34.2%", "×7.4배", "GenRank 근거"]) assert.ok(hero.includes(s), s);
  // order inside the hero copy: h1 → lead → contrast → CTA → revisit chips
  const copy = hero.match(/<div class="hero-copy">[\s\S]*?<div class="hero-visual">/)[0];
  const idx = ["<h1>", "hero-lead", "ai-vs-hero", "hero-cta", "hero-revisit"].map((s) => copy.indexOf(s));
  assert.ok(idx.every((v, i) => v > 0 && (i === 0 || v > idx[i - 1])), "hero order " + idx.join(","));
  const lead = copy.match(/<p class="hero-lead">([^<]+)<\/p>/)[1];
  assert.ok(lead.length <= 48, "lead is one short line: " + lead.length);
});
await t("v1.2.2 SSR detail: AI 평가 vs 실제 경사 panel at top (quote + −% + ×배 + GenRank 근거), old verdict grid removed", () => {
  const c = snap.courses.find((x) => x.slug === "inwangsan");
  const html = render.renderCourse(snap, c, FRESH, BASE, snap.courses);
  assert.ok(html.includes('id="ai-vs-real"'));
  const panel = html.match(/<div class="ai-vs-panel" id="ai-vs-real"[\s\S]*?<\/section>/)[0];
  for (const s of ["AI 평가", "AI 답변 원문", "쉬움", "실제 경로 실측", "−34.2%", "경사각 18.9°", "×7.4배", "GenRank 근거", "genrank.com/ko-kr/e/"]) assert.ok(panel.includes(s), s);
  assert.ok(html.indexOf('id="ai-vs-real"') < html.indexOf('id="profile"'), "panel sits before the profile");
  assert.ok(!html.includes("verdict-grid"), "duplicate verdict grid removed");
  for (const sl of ["seoraksan-gwongeumseong", "jirisan", "achasan"]) {
    const cc = snap.courses.find((x) => x.slug === sl);
    const h = render.renderCourse(snap, cc, FRESH, BASE, snap.courses);
    assert.ok(h.includes('id="ai-vs-real"') && h.includes("GenRank 근거"), sl);
  }
});
await t("v1.2.2 liveBand: renders live GenRank API v2 TOP 5 with measured slope and falls back to snapshot honestly", () => {
  const live = {
    ok: true, source: "live", week_start: "2026-12-27", week_label: "2026-53 주", checked_at: "2026-12-31T16:46:31.127Z", total: 224,
    rankings: [
      { rank: 1, name: "설악산", slug: "설악산", score: 176.1631, previous_rank: 1 },
      { rank: 2, name: "아차산", slug: "아차산", score: 139.5509, previous_rank: 2 },
      { rank: 3, name: "북한산", slug: "북한산", score: 121.0889, previous_rank: 4 },
      { rank: 4, name: "덕유산", slug: "덕유산", score: 105.8253, previous_rank: 3 },
      { rank: 5, name: "한라산", slug: "한라산", score: 87.7907, previous_rank: 5 },
    ],
  };
  const band = render.liveBand(snap, live);
  assert.ok(band.includes('id="genrank-live"') && band.includes('data-live="live"'));
  assert.equal((band.match(/class="live-row"/g) || []).length, 5);
  for (const s of ["실시간 응답", "2026-53 주", "설악산", "−61.4%", "×7.7배", "아차산", "북한산", "한라산", "전주 4위", "genrank-live-v1", "week_start", "cron", "GenRank 근거", "/course/seoraksan-gwongeumseong", "/api/genrank/live"]) assert.ok(band.toLowerCase().includes(s.toLowerCase()), s);
  const home = render.renderHome(snap, FRESH, BASE, null, live);
  assert.ok(home.includes('data-live="live"') && home.includes("실시간 GenRank AI 추천 TOP 5"));
  const fb = render.liveBand(snap, { ok: false, error: "timeout" });
  assert.ok(fb.includes('data-live="snapshot"') && fb.includes("스냅샷 순위") && fb.includes("응답 시간 초과") && fb.includes("스냅샷"));
  assert.equal((fb.match(/class="live-row"/g) || []).length, 5);
  assert.ok(fb.includes("아차산") && fb.includes("−47.2%") && fb.includes("스냅샷"), "snapshot top 5 by GenRank rank with measured slope");
});
await t("v1.2.2 genrank cache: getLiveRankingsCached stores by week_start, reuses memory, re-reads when the week changes", async () => {
  genrank._resetLiveMemory();
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    const wk = String(url).includes("limit=5") ? (globalThis.__wk || "2026-12-27") : "2026-12-27";
    return new Response(JSON.stringify({ week_start: wk, total: 224, methodology_version: "7.3", rankings: [1, 2, 3, 4, 5].map((i) => ({ rank: i, name: ["설악산", "아차산", "북한산", "덕유산", "한라산"][i - 1], slug: "x", score: 200 - i, previous_rank: i })) }), { status: 200, headers: { "X-Quota-Remaining": "880" } });
  };
  try {
    const a = await genrank.getLiveRankingsCached({ GENRANK_API_KEY: "k" }, null, "2026-12-27", 5);
    assert.equal(a.ok, true); assert.equal(a.source, "live"); assert.equal(a.week_label, "2026-53 주"); assert.equal(a.rankings.length, 5);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings?language=ko&limit=5&offset=0");
    assert.equal(calls[0].auth, "Bearer k");
    const b = await genrank.getLiveRankingsCached({ GENRANK_API_KEY: "k" }, null, "2026-12-27", 5);
    assert.equal(b.source, "memory"); assert.equal(calls.length, 1, "memory cache hit does not refetch");
    globalThis.__wk = "2027-01-03";
    const c = await genrank.getLiveRankingsCached({ GENRANK_API_KEY: "k" }, null, "2027-01-03", 5);
    assert.equal(c.ok, true); assert.equal(c.week_start, "2027-01-03"); assert.equal(calls.length, 2, "a new week_start re-reads the live rankings");
    const d = await genrank.getLiveRankingsCached({}, null, "2027-01-03", 5);
    assert.equal(d.ok, false); assert.equal(d.error, "not_configured");
    // failure path is honest and does not throw
    genrank._resetLiveMemory();
    globalThis.fetch = async () => new Response("nope", { status: 500 });
    const e = await genrank.getLiveRankingsCached({ GENRANK_API_KEY: "k" }, null, "2027-01-10", 5);
    assert.equal(e.ok, false); assert.ok(String(e.error).includes("genrank_500"));
  } finally { globalThis.fetch = orig; delete globalThis.__wk; genrank._resetLiveMemory(); }
});
await t("v1.2.2 genrank cron: runScheduledCheck also refreshes the live rankings cache for the latest week", async () => {
  genrank._resetLiveMemory();
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    if (String(url).includes("/runs")) return new Response(JSON.stringify({ runs: [{ week_start: "2027-01-03", status: "completed", language: "ko", methodology_version: "7.3" }] }), { status: 200 });
    return new Response(JSON.stringify({ week_start: "2027-01-03", total: 224, methodology_version: "7.3", rankings: [{ rank: 1, name: "설악산", slug: "설악산", score: 170, previous_rank: 1 }] }), { status: 200 });
  };
  try {
    const cron = await genrank.runScheduledCheck({ GENRANK_API_KEY: "test-key" }, snap.meta, null);
    assert.equal(cron.ok, true);
    assert.equal(cron.update_available, true);
    assert.equal(cron.live_cache.ok, true);
    assert.equal(cron.live_cache.week_start, "2027-01-03");
    assert.equal(cron.live_cache.count, 1);
    assert.ok(calls.some((c) => c.url.includes("/categories/places-travel-mountains/rankings?language=ko&limit=5")));
    assert.ok(calls.every((c) => c.auth === "Bearer test-key"));
  } finally { globalThis.fetch = orig; genrank._resetLiveMemory(); }
});
await t("v1.2.2 SEO: 52 course pages have unique title, description and og:image; sitemap lists every /course/{slug}", () => {
  const titles = new Set(), descs = new Set(), ogs = new Set();
  const sm = render.renderSitemap(snap, BASE);
  for (const c of snap.courses) {
    const html = render.renderCourse(snap, c, FRESH, BASE, snap.courses);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
    const og = html.match(/<meta property="og:image" content="([^"]+)">/)[1];
    titles.add(title); descs.add(desc); ogs.add(og);
    assert.ok(title.includes(c.name.slice(0, 4)) && desc.includes(c.name), c.slug);
    assert.ok(og.endsWith(`/og/course-${c.slug}.png`), c.slug + " og " + og);
    assert.ok(sm.includes(`<loc>${BASE}/course/${c.slug}</loc>`), c.slug + " in sitemap");
  }
  assert.equal(titles.size, 52, "unique titles");
  assert.equal(descs.size, 52, "unique descriptions");
  assert.equal(ogs.size, 52, "unique og:image");
});
await t("v1.2.2 docs: README embeds screenshots at the top, lists real genrank.com/api/v2 paths, cron cache flow and /course/{slug} routes", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const head = readme.slice(0, 6000);
  assert.ok(head.includes("![") && head.includes("docs/screenshots/slope-v122-"), "screenshot gallery near the top");
  for (const s of ["https://www.genrank.com/api/v2/runs", "https://www.genrank.com/api/v2/categories/places-travel-mountains/rankings", "https://www.genrank.com/api/v2/questions/", "https://www.genrank.com/api/v2/entities/", "genrank-live-v1", "runScheduledCheck", "/course/{slug}", "docs/QA-v1.2.2.md"]) assert.ok(readme.includes(s), s);
});

console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length) process.exit(1);
