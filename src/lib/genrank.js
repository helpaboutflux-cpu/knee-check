// GenRank API v2 freshness check — runs server-side only.
// The API key lives in env.GENRANK_API_KEY (Cloudflare Worker secret). It is never logged, rendered or returned.

const GENRANK_BASE = "https://www.genrank.com/api/v2";
const FRESH_TTL_MS = 60 * 60 * 1000; // 1 hour
const FAIL_TTL_MS = 2 * 60 * 1000;   // 2 minutes on failure
const TIMEOUT_MS = 4500;

let mem = { at: 0, value: null };

function weekLabel(weekStart) {
  const [y, m, d] = String(weekStart).split("-").map(Number);
  if (!y || !m || !d) return weekStart;
  const sat = new Date(Date.UTC(y, m - 1, d + 6));
  // ISO week number of the Saturday
  const t = new Date(Date.UTC(sat.getUTCFullYear(), sat.getUTCMonth(), sat.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-${String(week).padStart(2, "0")} 주`;
}

/**
 * Returns { configured, ok, latest_week_start, latest_week_label, snapshot_week_start, snapshot_week_label, up_to_date, source, error? }
 * Never throws. Falls back to snapshot meta when the key is missing or the API fails.
 */
export async function checkFreshness(env, snapshotMeta, ctx) {
  const snapWeek = snapshotMeta.week_start;
  const snapLabel = snapshotMeta.week_label;
  const base = {
    configured: !!(env && env.GENRANK_API_KEY),
    ok: false,
    latest_week_start: null,
    latest_week_label: null,
    snapshot_week_start: snapWeek,
    snapshot_week_label: snapLabel,
    up_to_date: null,
    source: "snapshot",
  };
  if (!base.configured) return { ...base, error: "not_configured" };

  const now = Date.now();
  if (mem.value && now - mem.at < (mem.value.ok ? FRESH_TTL_MS : FAIL_TTL_MS)) {
    if (mem.value.ok) return { ...mem.value, source: "memory" };
    return { ...base };
  }

  // Cloudflare Cache API (per-colo) so each request does not hit GenRank
  let cache = null;
  try {
    if (typeof caches !== "undefined" && caches.default) cache = caches.default;
  } catch { /* ignore */ }
  const cacheKey = "https://knee-check.internal/genrank-freshness-v1";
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

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${GENRANK_BASE}/runs?language=ko&weeks=2`, {
      headers: {
        Authorization: `Bearer ${env.GENRANK_API_KEY}`,
        Accept: "application/json",
        "User-Agent": "KneeCheck/1.0 (https://knee-check.helpaboutflux.workers.dev)",
      },
      signal: ctrl.signal,
      cf: { cacheTtl: 1800, cacheEverything: true },
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`genrank_${res.status}`);
    const data = await res.json();
    const done = (data.runs || [])
      .filter((r) => r && r.language === "ko" && r.status === "completed" && r.week_start)
      .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
    const latest = done[0] ? done[0].week_start : null;
    const value = {
      ...base,
      ok: !!latest,
      latest_week_start: latest,
      latest_week_label: latest ? weekLabel(latest) : null,
      up_to_date: latest ? String(latest) <= String(snapWeek) : null,
      source: "live",
    };
    mem = { at: now, value };
    if (cache && value.ok) {
      const put = cache.put(cacheKey, new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${FRESH_TTL_MS / 1000}` } }));
      if (ctx && ctx.waitUntil) ctx.waitUntil(put.catch(() => {}));
    }
    return value;
  } catch (e) {
    clearTimeout(timer);
    const fail = { ...base, error: e && e.name === "AbortError" ? "timeout" : String((e && e.message) || e).slice(0, 60) };
    mem = { at: now, value: { ok: false } };
    return fail;
  }
}

export { weekLabel };
