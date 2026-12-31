// Slope (슬로프) v1.2.2 — Cloudflare Worker: SSR pages + JSON API + GenRank API v2 live/cached rankings + Open-Meteo weather + weekly Cron.
// Worker: knee-check · https://knee-check.helpaboutflux.workers.dev
import snapshot from "./snapshot.json" with { type: "json" };
import { checkFreshness, fetchRunsLive, fetchLiveRankings, getLiveRankingsCached, runScheduledCheck, getCronStatus } from "./lib/genrank.js";
import {
  VERSION, APP_NAME, renderHome, renderCourses, renderCourse, renderCompare, renderMethodology,
  renderSaved, renderNotFound, renderRobots, renderSitemap, renderMatch, renderExperience, renderLevel, courseUrl,
} from "./lib/render.js";
import { getWeather, WEATHER_RULES, weatherSummaryText } from "./lib/weather.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=60, s-maxage=300",
  "X-Content-Type-Options": "nosniff",
};

function html(body, status = 200) {
  return new Response(body, { status, headers: HTML_HEADERS });
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function siteBase(env, request) {
  return (env && env.SITE_BASE) || new URL(request.url).origin;
}

function bySlug(slug) {
  return snapshot.courses.find((c) => c.slug === slug);
}

function pickCourses(slugsParam) {
  if (!slugsParam) return [];
  return [...new Set(String(slugsParam).split(",").map((s) => s.trim()).filter(Boolean))]
    .map((s) => bySlug(s)).filter(Boolean).slice(0, 3);
}

function slimCourse(c) {
  return {
    slug: c.slug, name: c.name, region: c.region, entity: c.entity, rank: c.rank,
    max_down_pct: c.max_down_pct, angle_deg: Math.round(Math.atan(c.max_down_pct / 100) * 180 / Math.PI * 10) / 10,
    avg_grade_pct: c.avg_grade_pct, gain_m: c.gain_m, dist_km: c.dist_km, knee_load_ratio: c.knee_load_ratio,
    risk: c.risk, reversal_score: c.reversal_score, ease_level: c.ease_level, rt_min: c.rt_min,
    steep_from_km: c.steep_from_km, steep_to_km: c.steep_to_km, window_m: c.window_m,
    url: courseUrl(c.slug), genrank_url: `https://www.genrank.com/ko-kr/e/${encodeURIComponent(c.entity_slug || c.entity)}`,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    const base = siteBase(env, request);

    if (method !== "GET" && method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    // Lightweight API surface
    if (path.startsWith("/api/")) {
      if (path === "/api/health") {
        const cron = await getCronStatus();
        return json({
          ok: true, app: "slope", name: APP_NAME, version: VERSION, courses: snapshot.courses.length,
          week_start: snapshot.meta.week_start, week_label: snapshot.meta.week_label,
          methodology_version: snapshot.meta.methodology_version,
          snapshot_generated_at: snapshot.meta.generated_at,
          api_key_configured: !!(env && env.GENRANK_API_KEY),
          genrank_api_base: snapshot.meta.genrank_base,
          site_base: base,
          last_cron_check: cron,
        });
      }
      if (path === "/api/freshness") {
        const fresh = await checkFreshness(env, snapshot.meta, ctx);
        return json({ ...fresh, checked_at: new Date().toISOString() });
      }
      if (path === "/api/genrank/runs") {
        const runs = await fetchRunsLive(env);
        return json({ ...runs, snapshot_week_start: snapshot.meta.week_start, snapshot_week_label: snapshot.meta.week_label, checked_at: new Date().toISOString() });
      }
      if (path === "/api/genrank/live") {
        const live = await fetchLiveRankings(env, 5);
        return json({ ...live, snapshot_week_start: snapshot.meta.week_start, snapshot_week_label: snapshot.meta.week_label, checked_at: new Date().toISOString() });
      }
      if (path === "/api/weather") {
        const weather = await getWeather(env, ctx, snapshot);
        const only = url.searchParams.get("c");
        let bySlug = weather.bySlug || {};
        if (only) {
          const wanted = new Set(only.split(",").map((x) => x.trim()).filter(Boolean));
          bySlug = Object.fromEntries(Object.entries(bySlug).filter(([k]) => wanted.has(k)));
        }
        const values = Object.values(bySlug);
        return json({
          ok: true, app: "slope", version: VERSION, source: "open-meteo",
          available: !!weather.available, weather_source: weather.source || (weather.available ? "open-meteo" : "unavailable"),
          slow: !!weather.slow, error: weather.available ? null : (weather.error || null),
          message: weather.available ? null : weatherSummaryText(weather),
          fetched_at: weather.fetched_at || null, at_label: weather.at_label || null,
          rules: WEATHER_RULES, count: values.length,
          excluded_count: values.filter((w) => w.excluded).length,
          excluded: Object.entries(bySlug).filter(([, w]) => w.excluded).map(([k]) => k),
          courses: bySlug, checked_at: new Date().toISOString(),
        });
      }
      if (path === "/api/courses") {
        return json({ week_label: snapshot.meta.week_label, count: snapshot.courses.length, courses: snapshot.courses.map(slimCourse) });
      }
      const m = path.match(/^\/api\/course\/([^/]+)$/);
      if (m) {
        const c = bySlug(decodeURIComponent(m[1]));
        if (!c) return json({ error: "not_found" }, 404);
        return json({ ...slimCourse(c), entity_desc: c.entity_desc, profile: c.profile, quotes: c.quotes, qstats: c.qstats, citations: c.citations, ease: c.ease });
      }
      return json({ error: "not_found" }, 404);
    }

    if (path === "/robots.txt") {
      return new Response(renderRobots(base), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    }
    if (path === "/sitemap.xml") {
      return new Response(renderSitemap(snapshot, base), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    }

    // Freshness is checked once an hour per isolate / colo (memory → Cache API → GenRank /runs)
    let fresh = null;
    try { fresh = await checkFreshness(env, snapshot.meta, ctx); } catch { fresh = null; }

    // Weather safety map (Open-Meteo, cached 30 min at the edge). Unavailable → nothing excluded.
    let weather = null;
    try { weather = await getWeather(env, ctx, snapshot); } catch { weather = null; }

    if (path === "/") {
      // Live GenRank API v2 TOP 5 rendered on the home page (memory 1h → Cache API keyed by week_start → live call).
      // Only called when the /runs freshness check succeeded, so a dead API never adds a second timeout.
      let live = null;
      try {
        live = (fresh && fresh.ok)
          ? await getLiveRankingsCached(env, ctx, fresh.latest_week_start || snapshot.meta.week_start, 5)
          : { ok: false, source: "none", error: (fresh && fresh.error) || "freshness_unavailable" };
      } catch (e) { live = { ok: false, source: "none", error: String((e && e.message) || e).slice(0, 60) }; }
      return html(renderHome(snapshot, fresh, base, weather, live));
    }
    if (path === "/level") return html(renderLevel(snapshot, fresh, base, weather));
    if (path === "/courses") {
      const q = url.searchParams.get("q") || "";
      return html(renderCourses(snapshot, fresh, base, q, weather));
    }
    if (path === "/match") {
      const q = { knee: url.searchParams.get("knee"), time: url.searchParams.get("time"), who: url.searchParams.get("who") };
      return html(renderMatch(snapshot, fresh, base, q, weather));
    }
    if (path === "/experience") {
      return html(renderExperience(snapshot, fresh, base, url.searchParams.get("c") || ""));
    }
    if (path === "/methodology") return html(renderMethodology(snapshot, fresh, base));
    if (path === "/saved") return html(renderSaved(snapshot, fresh, base));
    if (path === "/compare") {
      const slugs = pickCourses(url.searchParams.get("c"));
      return html(renderCompare(snapshot, fresh, base, slugs.map((c) => c.slug)));
    }
    const cm = path.match(/^\/course\/([^/]+)$/);
    if (cm) {
      const c = bySlug(decodeURIComponent(cm[1]));
      if (!c) return html(renderNotFound(snapshot, fresh, base), 404);
      return html(renderCourse(snapshot, c, fresh, base, snapshot.courses, weather));
    }

    // Anything else: let static assets answer when present (e.g. /og/*.png, /assets/*.webp), else 404 page
    if (env && env.ASSETS && /\.[a-z0-9]+$/i.test(path)) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) return assetRes;
    }
    return html(renderNotFound(snapshot, fresh, base), 404);
  },

  // Weekly Cron Trigger (wrangler.toml [triggers] crons): verify the latest completed GenRank week at runtime.
  async scheduled(event, env, ctx) {
    const p = runScheduledCheck(env, snapshot.meta, ctx).then((s) => {
      console.log(JSON.stringify({ cron: "genrank-weekly-check", scheduled_at: event && event.scheduledTime ? new Date(event.scheduledTime).toISOString() : null, ...s }));
      return s;
    }).catch((e) => console.log(JSON.stringify({ cron: "genrank-weekly-check", ok: false, error: String(e).slice(0, 120) })));
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
    return p;
  },
};
