// Slope (슬로프) v1.2.0 — weather-based recommendation safety (Open-Meteo, no API key).
// Real forecast data only: current conditions + today's daily summary + last-48h hourly precipitation sum.
// Transparent rules (also printed on every page that uses them):
//   wet_now    : current rain/snow OR today's precipitation ≥ 1.0mm OR today's max precipitation probability ≥ 60%
//   wet_recent : last 48 hours accumulated precipitation ≥ 2.0mm
//   clear      : neither  → recommended
//   unknown    : forecast unavailable → NOT excluded (safe fallback, said honestly in the UI)

export const WEATHER_RULES = {
  wetNowCurrentMm: 0.1,   // current precipitation (mm) at or above this counts as raining/snowing now
  wetNowTodayMm: 1.0,     // today's precipitation sum (mm) at or above this is a wet-now trigger
  wetNowProbPct: 60,      // today's max precipitation probability (%) at or above this is a wet-now trigger
  wetRecent48Mm: 2.0,     // last-48h accumulated precipitation (mm) at or above this is a wet-recent trigger
  cacheSeconds: 1800,     // Edge cache TTL (30 min)
  memorySeconds: 600,     // per-isolate memory cache TTL (10 min)
  timeoutMs: 4500,
};

// WMO weather codes that mean rain / snow / showers / thunderstorm.
const WET_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);

export function isWetCode(code) { return WET_CODES.has(Number(code)); }
export function isSnowCode(code) { return SNOW_CODES.has(Number(code)); }

export const WX_LABELS = {
  wet_now: "비/눈 예보 · 추천 제외",
  wet_recent: "최근 비 · 미끄럼 주의 (추천 제외)",
  clear: "맑음/건조 · 추천 가능",
  unknown: "날씨 불러오는 중/일시 불가",
};

function r1(n) { return Math.round(Number(n || 0) * 10) / 10; }
function mm(n) { return (Math.round(Number(n || 0) * 10) / 10).toFixed(1); }

/**
 * Classify one location's measured weather into a recommendation-safety status.
 * @param {{currentMm:number, code:number, snowfall:number, todayMm:number, todayProb:number, recent48:number}} m
 */
export function classifyWeather(m) {
  const currentMm = Number(m.currentMm) || 0;
  const code = Number(m.code) || 0;
  const snowfall = Number(m.snowfall) || 0;
  const todayMm = Number(m.todayMm) || 0;
  const todayProb = Number(m.todayProb) || 0;
  const recent48 = Number(m.recent48) || 0;
  const snowNow = snowfall > 0 || isSnowCode(code);

  const wetNow = currentMm >= WEATHER_RULES.wetNowCurrentMm || isWetCode(code) || snowfall > 0
    || todayMm >= WEATHER_RULES.wetNowTodayMm || todayProb >= WEATHER_RULES.wetNowProbPct;
  if (wetNow) {
    const bits = [];
    if (currentMm > 0) bits.push(`현재 강수 ${mm(currentMm)}mm`);
    if (todayMm >= WEATHER_RULES.wetNowTodayMm) bits.push(`오늘 강수 ${mm(todayMm)}mm`);
    if (todayProb >= WEATHER_RULES.wetNowProbPct) bits.push(`오늘 강수확률 ${Math.round(todayProb)}%`);
    if (!bits.length) bits.push(snowNow ? "현재 눈" : "현재 비");
    return {
      status: "wet_now", excluded: true, label: WX_LABELS.wet_now,
      short: snowNow ? "눈 예보" : "비 예보",
      reason: bits.join(" · "), recent48: r1(recent48), todayMm: r1(todayMm), todayProb: Math.round(todayProb),
      currentMm: r1(currentMm), code, snow: snowNow,
    };
  }
  if (recent48 >= WEATHER_RULES.wetRecent48Mm) {
    return {
      status: "wet_recent", excluded: true, label: WX_LABELS.wet_recent,
      short: `최근 비 ${mm(recent48)}mm`,
      reason: `최근 48시간 누적 강수 ${mm(recent48)}mm`, recent48: r1(recent48), todayMm: r1(todayMm), todayProb: Math.round(todayProb),
      currentMm: r1(currentMm), code, snow: snowNow,
    };
  }
  return {
    status: "clear", excluded: false, label: WX_LABELS.clear, short: "건조", reason: "",
    recent48: r1(recent48), todayMm: r1(todayMm), todayProb: Math.round(todayProb), currentMm: r1(currentMm), code, snow: snowNow,
  };
}

export function unknownWeather() {
  return { status: "unknown", excluded: false, label: WX_LABELS.unknown, short: "날씨 확인 중", reason: "", recent48: null, todayMm: null, todayProb: null, currentMm: null, code: null, snow: false };
}

/** Open-Meteo forecast URL for all course summits in one batched call (comma-separated coordinates). */
export function buildForecastUrl(courses, base = "https://api.open-meteo.com/v1/forecast") {
  const lats = courses.map((c) => Number(c.end[0]).toFixed(4)).join(",");
  const lons = courses.map((c) => Number(c.end[1]).toFixed(4)).join(",");
  const params = new URLSearchParams({
    latitude: lats, longitude: lons,
    current: "precipitation,rain,showers,snowfall,weather_code,temperature_2m",
    hourly: "precipitation",
    daily: "weather_code,precipitation_sum,precipitation_probability_max,temperature_2m_min,temperature_2m_max",
    timezone: "Asia/Seoul",
    past_days: "2",
    forecast_days: "2",
  });
  return `${base}?${params.toString()}`;
}

/** Sum the hourly precipitation of the 48 hours ending at the current hour (local time). */
export function recent48FromHourly(times, values, currentTime) {
  if (!Array.isArray(times) || !Array.isArray(values) || !times.length) return 0;
  const curHour = String(currentTime || "").slice(0, 13); // "YYYY-MM-DDTHH"
  let idx = -1;
  for (let i = 0; i < times.length; i++) {
    if (String(times[i]).slice(0, 13) <= curHour) idx = i; else break;
  }
  if (idx < 0) idx = 0;
  let sum = 0;
  for (let i = Math.max(0, idx - 47); i <= idx; i++) sum += Number(values[i]) || 0;
  return Math.round(sum * 100) / 100;
}

/**
 * Turn the Open-Meteo batched response (array aligned with `courses`) into per-slug weather objects.
 */
export function parseForecast(courses, json) {
  const list = Array.isArray(json) ? json : [json];
  const out = {};
  for (let i = 0; i < courses.length; i++) {
    const c = courses[i];
    const loc = list[i];
    if (!loc || !loc.current || !loc.daily) { out[c.slug] = unknownWeather(); continue; }
    const cur = loc.current;
    const times = (loc.hourly && loc.hourly.time) || [];
    const vals = (loc.hourly && loc.hourly.precipitation) || [];
    const recent48 = recent48FromHourly(times, vals, cur.time);
    const today = String(cur.time || "").slice(0, 10);
    const dTimes = loc.daily.time || [];
    let di = dTimes.indexOf(today);
    if (di < 0) di = Math.min(2, dTimes.length - 1);
    const pick = (arr) => (Array.isArray(arr) && di >= 0 && di < arr.length ? arr[di] : null);
    const cls = classifyWeather({
      currentMm: cur.precipitation, code: cur.weather_code, snowfall: cur.snowfall,
      todayMm: pick(loc.daily.precipitation_sum) || 0,
      todayProb: pick(loc.daily.precipitation_probability_max) || 0,
      recent48,
    });
    out[c.slug] = {
      ...cls,
      temp: cur.temperature_2m == null ? null : r1(cur.temperature_2m),
      tmin: pick(loc.daily.temperature_2m_min),
      tmax: pick(loc.daily.temperature_2m_max),
      checked_at: cur.time || null,
    };
  }
  return out;
}

let mem = { at: 0, data: null };

/** Test hook: clear the per-isolate memory cache. */
export function _resetWeatherMemory() { mem = { at: 0, data: null }; }

export function weatherSummaryText(w) {
  if (!w || !w.available) {
    if (w && w.source === "timeout") return "날씨 예보 응답이 느려(4.5초 초과) 이번 화면에서는 불러오지 못했어요 — 잘못 제외하지 않도록 추천에서 아무 코스도 빼지 않았어요. 잠시 후 새로고침하면 다시 확인합니다.";
    if (w && w.source === "disabled") return "날씨 제외 기능이 꺼져 있어 모든 코스를 추천에 그대로 표시합니다.";
    return "날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요. 응답이 느리거나 일시 오류일 수 있으니 잠시 후 새로고침하면 다시 확인합니다.";
  }
  const ex = Object.values(w.bySlug || {}).filter((x) => x.excluded).length;
  const when = w.at_label ? ` · ${w.at_label} 기준` : "";
  return ex ? `Open-Meteo 실측${when} · 비/최근 비 ${ex}곳 제외` : `Open-Meteo 실측${when} · 비·최근 비 없음`;
}

/**
 * Fetch (with memory → Cache API → Open-Meteo) the weather safety map for every course.
 * Never throws: on any failure returns { available: false, bySlug: {} } so nothing is wrongly excluded.
 */
export async function getWeather(env, ctx, snapshot) {
  const courses = snapshot.courses;
  if (env && env.WEATHER_DISABLED) {
    return { available: false, source: "disabled", fetched_at: new Date().toISOString(), at_label: null, bySlug: {} };
  }
  const now = Date.now();
  if (mem.data && now - mem.at < WEATHER_RULES.memorySeconds * 1000) return mem.data;

  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cacheKey = "https://slope.internal/weather-v1";
  if (cache && ctx && ctx.waitUntil) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const data = await hit.json();
        mem = { at: now, data };
        return data;
      }
    } catch { /* ignore cache errors */ }
  }

  try {
    const base = (env && env.OPEN_METEO_BASE) || "https://api.open-meteo.com/v1/forecast";
    const url = buildForecastUrl(courses, base);
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "SlopeWeather/1.2 (https://knee-check.helpaboutflux.workers.dev)" },
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(WEATHER_RULES.timeoutMs) : undefined,
    });
    if (!res.ok) throw new Error("open-meteo " + res.status);
    const json = await res.json();
    const bySlug = parseForecast(courses, json);
    const checked = Object.values(bySlug).map((x) => x.checked_at).filter(Boolean).sort();
    const at = checked.length ? checked[checked.length - 1] : null;
    const data = {
      available: true, source: "open-meteo", fetched_at: new Date().toISOString(),
      at_label: at ? String(at).slice(11, 16) : null, bySlug,
    };
    mem = { at: now, data };
    if (cache && ctx && ctx.waitUntil) {
      const resp = new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${WEATHER_RULES.cacheSeconds}` } });
      try { ctx.waitUntil(cache.put(cacheKey, resp)); } catch { /* ignore */ }
    }
    return data;
  } catch (e) {
    const isTimeout = !!e && (e.name === "TimeoutError" || e.name === "AbortError");
    const data = {
      available: false, source: isTimeout ? "timeout" : "unavailable", slow: isTimeout,
      error: String(e && e.message || e).slice(0, 80), fetched_at: new Date().toISOString(), at_label: null, bySlug: {},
    };
    // Short negative cache so a dead upstream does not add 4.5s to every request.
    mem = { at: now - (WEATHER_RULES.memorySeconds - 60) * 1000, data };
    return data;
  }
}

/** Weather object for one course from a weather result. */
export function weatherFor(weather, slug) {
  if (!weather || !weather.available) return unknownWeather();
  return (weather.bySlug && weather.bySlug[slug]) || unknownWeather();
}
