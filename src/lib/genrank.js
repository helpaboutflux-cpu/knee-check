// GenRank API v2 integration — runs server-side only (Cloudflare Worker).
// The API key lives in env.GENRANK_API_KEY (Worker secret). It is never logged, rendered or returned.

const GENRANK_BASE = "https://www.genrank.com/api/v2";
const FRESH_TTL_MS = 60 * 60 * 1000; // 1 hour
const FAIL_TTL_MS = 2 * 60 * 1000;   // 2 minutes on failure
const TIMEOUT_MS = 4500;
const UA = "Slope/1.2.1 (https://knee-check.helpaboutflux.workers.dev)";

let mem = { at: 0, value: null };

export function weekLabel(weekStart) {
  const [y, m, d] = String(weekStart).split("-").map(Number);
  if (!y || !m || !d) return weekStart;
  const sat = new Date(Date.UTC(y, m - 1, d + 6));
  const t = new Date(Date.UTC(sat.getUTCFullYear(), sat.getUTCMonth(), sat.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-${String(week).padStart(2, "0")} 주`;
}

async function genrankGet(env, path, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${GENRANK_BASE}${path}`, {
      headers: { Authorization: `Bearer ${env.GENRANK_API_KEY}`, Accept: "application/json", "User-Agent": UA },
      signal: ctrl.signal,
      cf: { cacheTtl: 900, cacheEverything: true },
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`genrank_${res.status}`);
    return { data: await res.json(), quota: res.headers.get("X-Quota-Remaining") };
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
}

/**
 * Freshness: compares the snapshot week with the latest completed Korean measurement week from GET /v2/runs.
 * Never throws. Falls back to snapshot meta when the key is missing or the API fails.
 */
export async function checkFreshness(env, snapshotMeta, ctx) {
  const snapWeek = snapshotMeta.week_start;
  const snapLabel = snapshotMeta.week_label;
  const base = {
    configured: !!(env && env.GENRANK_API_KEY), ok: false, latest_week_start: null, latest_week_label: null,
    snapshot_week_start: snapWeek, snapshot_week_label: snapLabel, up_to_date: null, source: "snapshot",
  };
  if (!base.configured) return { ...base, error: "not_configured" };

  const now = Date.now();
  if (mem.value && now - mem.at < (mem.value.ok ? FRESH_TTL_MS : FAIL_TTL_MS)) {
    if (mem.value.ok) return { ...mem.value, source: "memory" };
    return { ...base };
  }

  let cache = null;
  try { if (typeof caches !== "undefined" && caches.default) cache = caches.default; } catch { /* ignore */ }
  const cacheKey = "https://knee-check.internal/genrank-freshness-v2";
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const cached = await hit.json();
        mem = { at: now, value: cached };
        return { ...cached, source: "cache" };
      }
    } catch { /* ignore */ }
  }

  try {
    const { data } = await genrankGet(env, "/runs?language=ko&weeks=2");
    const done = (data.runs || [])
      .filter((r) => r && r.language === "ko" && r.status === "completed" && r.week_start)
      .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
    const latest = done[0] ? done[0].week_start : null;
    const value = {
      ...base, ok: !!latest, latest_week_start: latest, latest_week_label: latest ? weekLabel(latest) : null,
      up_to_date: latest ? String(latest) <= String(snapWeek) : null, source: "live",
    };
    mem = { at: now, value };
    if (cache && value.ok) {
      const put = cache.put(cacheKey, new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${FRESH_TTL_MS / 1000}` } }));
      if (ctx && ctx.waitUntil) ctx.waitUntil(put.catch(() => {}));
    }
    return value;
  } catch (e) {
    const fail = { ...base, error: e && e.name === "AbortError" ? "timeout" : String((e && e.message) || e).slice(0, 60) };
    mem = { at: now, value: { ok: false } };
    return fail;
  }
}

/** Live call: GET /v2/runs?language=ko&weeks=2 → list of runs + latest completed week. */
export async function fetchRunsLive(env) {
  if (!(env && env.GENRANK_API_KEY)) return { ok: false, configured: false, error: "not_configured", source: "none" };
  try {
    const { data, quota } = await genrankGet(env, "/runs?language=ko&weeks=2");
    const runs = (data.runs || []).map((r) => ({ week_start: r.week_start, status: r.status, language: r.language, methodology_version: r.methodology_version, started_at: r.started_at, completed_at: r.completed_at }));
    const done = runs.filter((r) => r.language === "ko" && r.status === "completed" && r.week_start).sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
    return { ok: true, configured: true, source: "live", quota_remaining: quota, latest_week_start: done[0]?.week_start || null, latest_week_label: done[0] ? weekLabel(done[0].week_start) : null, runs };
  } catch (e) {
    return { ok: false, configured: true, source: "live", error: e && e.name === "AbortError" ? "timeout" : String((e && e.message) || e).slice(0, 80) };
  }
}

/** Live call: GET /v2/categories/places-travel-mountains/rankings?limit=5 → current top of the AI ranking. */
export async function fetchLiveRankings(env, limit = 5) {
  if (!(env && env.GENRANK_API_KEY)) return { ok: false, configured: false, error: "not_configured", source: "none" };
  try {
    const { data, quota } = await genrankGet(env, `/categories/places-travel-mountains/rankings?language=ko&limit=${limit}&offset=0`);
    return {
      ok: true, configured: true, source: "live", quota_remaining: quota, category: "places-travel-mountains",
      week_start: data.week_start || null, week_label: data.week_start ? weekLabel(data.week_start) : null,
      methodology_version: data.methodology_version || null, total: data.total || null,
      rankings: (data.rankings || []).map((r) => ({ rank: r.rank, name: r.name, slug: r.slug, score: r.score, mentions_4w: r.mentions_4w, previous_rank: r.previous_rank })),
    };
  } catch (e) {
    return { ok: false, configured: true, source: "live", error: e && e.name === "AbortError" ? "timeout" : String((e && e.message) || e).slice(0, 80) };
  }
}

const CRON_KEY = "https://knee-check.internal/genrank-cron-v1";

/**
 * Weekly Cron (wrangler.toml [triggers] crons): checks GenRank API v2 /runs for a new completed week and
 * records the result in the Cache API so the next Worker build / deploy can pick it up.
 */
export async function runScheduledCheck(env, snapshotMeta) {
  const at = new Date().toISOString();
  const runs = await fetchRunsLive(env);
  const snapWeek = snapshotMeta?.week_start || null;
  const status = {
    at, ok: !!runs.ok, source: runs.source, latest_week_start: runs.latest_week_start || null,
    latest_week_label: runs.latest_week_label || null, snapshot_week_start: snapWeek,
    snapshot_week_label: snapshotMeta?.week_label || null,
    update_available: !!(runs.ok && runs.latest_week_start && snapWeek && String(runs.latest_week_start) > String(snapWeek)),
    error: runs.error || null,
  };
  try {
    if (typeof caches !== "undefined" && caches.default) {
      await caches.default.put(CRON_KEY, new Response(JSON.stringify(status), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=2592000" } }));
    }
  } catch { /* ignore cache errors */ }
  return status;
}

export async function getCronStatus() {
  try {
    if (typeof caches !== "undefined" && caches.default) {
      const hit = await caches.default.match(CRON_KEY);
      if (hit) return await hit.json();
    }
  } catch { /* ignore */ }
  return null;
}
