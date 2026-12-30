// Slope (슬로프) v1.2.0 — "내 산행 레벨" pure calculation (shared by SSR text and tested in scripts/test_unit.mjs).
// No invented scores: the level comes only from the real measured courses the user marks as visited
// (max downhill %, gain, knee load ratio) plus the knee reaction they pick (편했음 / 보통 / 무릎 시큰).

export const LEVEL_SYSTEM = [
  { level: 1, key: "walk", name: "산책 입문" },
  { level: 2, key: "dulle", name: "둘레길" },
  { level: 3, key: "ridge", name: "중급 능선" },
  { level: 4, key: "rock", name: "바위길 숙련" },
  { level: 5, key: "master", name: "급경사 마스터" },
];

export const LEVEL_RULES = {
  down: { 2: 12, 3: 20, 4: 30, 5: 40 },   // 최대 내리막 경사(%) 문턱
  count: { 2: 2, 3: 4, 4: 6 },            // 다녀온 코스 수 문턱
  l5SteepCount: 2,                         // 40%↑ 코스 2곳 이상 + 총 4코스 이상
  l5MinTotal: 4,
  l5FallbackTotal: 10,                     // 또는 총 10코스 이상
  stingRatioCap: 0.5,                      // 무릎 시큰 비율 50%↑ → 권장 난이도 상한 한 단계 낮춤
};

export const FEEL_OPTS = [["easy", "편했음"], ["normal", "보통"], ["sting", "무릎 시큰"]];
export const FEEL_LABEL = { easy: "편했음", normal: "보통", sting: "무릎 시큰" };

/** Course difficulty tier from its measured max downhill % — matches the level thresholds. */
export function courseTier(down) {
  const d = Number(down) || 0;
  if (d >= 40) return 5;
  if (d >= 30) return 4;
  if (d >= 20) return 3;
  if (d >= 12) return 2;
  return 1;
}

export function levelInfo(n) {
  return LEVEL_SYSTEM[Math.max(0, Math.min(LEVEL_SYSTEM.length - 1, (Number(n) || 1) - 1))];
}

/** Normalise whatever is stored in localStorage (slope.profile.v1) into a safe shape. */
export function normalizeProfile(raw) {
  const visited = {};
  if (raw && typeof raw === "object" && raw.visited && typeof raw.visited === "object") {
    for (const slug of Object.keys(raw.visited)) {
      const v = raw.visited[slug];
      if (!v) continue;
      const feel = FEEL_OPTS.some(([k]) => k === v.feel) ? v.feel : "normal";
      visited[slug] = { feel };
    }
  }
  return { visited };
}

/**
 * Compute the user's hiking level from visited courses.
 * @param {Array} courses snapshot.courses
 * @param {Object} visited { slug: { feel } }
 */
export function computeLevel(courses, visited = {}) {
  const bySlug = {};
  for (const c of courses) bySlug[c.slug] = c;
  const seen = [];
  for (const slug of Object.keys(visited || {})) {
    const c = bySlug[slug];
    if (!c) continue;
    const feel = FEEL_OPTS.some(([k]) => k === visited[slug].feel) ? visited[slug].feel : "normal";
    seen.push({ c, feel });
  }
  const count = seen.length;
  const maxDown = count ? Math.max(...seen.map((x) => Number(x.c.max_down_pct) || 0)) : 0;
  const maxRatio = count ? Math.max(...seen.map((x) => Number(x.c.knee_load_ratio) || 0)) : 0;
  const maxGain = count ? Math.max(...seen.map((x) => Number(x.c.gain_m) || 0)) : 0;
  const steep40 = seen.filter((x) => (Number(x.c.max_down_pct) || 0) >= LEVEL_RULES.down[5]).length;
  const stingCount = seen.filter((x) => x.feel === "sting").length;
  const easyCount = seen.filter((x) => x.feel === "easy").length;
  const stingRatio = count ? stingCount / count : 0;

  let level = 1;
  if (count) {
    if (maxDown >= LEVEL_RULES.down[2] || count >= LEVEL_RULES.count[2]) level = 2;
    if (maxDown >= LEVEL_RULES.down[3] || count >= LEVEL_RULES.count[3]) level = 3;
    if (maxDown >= LEVEL_RULES.down[4] || count >= LEVEL_RULES.count[4]) level = 4;
    if ((steep40 >= LEVEL_RULES.l5SteepCount && count >= LEVEL_RULES.l5MinTotal) || count >= LEVEL_RULES.l5FallbackTotal) level = 5;
  }

  const kneeCapped = stingRatio >= LEVEL_RULES.stingRatioCap && stingCount >= 1;
  const capLevel = kneeCapped ? Math.max(1, level - 1) : level;
  const info = levelInfo(level);
  const nextInfo = level < 5 ? levelInfo(level + 1) : null;

  return {
    level, key: info.key, name: info.name,
    visitedCount: count, maxDown, maxRatio, maxGain, steep40, stingCount, easyCount, stingRatio, kneeCapped, capLevel,
    next: nextInfo ? { level: nextInfo.level, name: nextInfo.name, hint: nextLevelHint(level, { count, maxDown, steep40 }) } : null,
  };
}

export function nextLevelHint(level, s) {
  const R = LEVEL_RULES;
  if (level === 1) return `최대 내리막 12%↑ 코스 1곳 또는 코스 2곳 (현재 ${s.count}곳 · 최고 ${fmt1(s.maxDown)}%)`;
  if (level === 2) return `최대 내리막 20%↑ 코스 1곳 또는 코스 4곳 (현재 ${s.count}곳 · 최고 ${fmt1(s.maxDown)}%)`;
  if (level === 3) return `최대 내리막 30%↑ 코스 1곳 또는 코스 6곳 (현재 ${s.count}곳 · 최고 ${fmt1(s.maxDown)}%)`;
  if (level === 4) return `최대 내리막 40%↑ 코스 2곳(총 4코스 이상) 또는 코스 10곳 (현재 40%↑ ${s.steep40}곳 · 총 ${s.count}곳)`;
  return "";
}

function fmt1(n) { const v = Number(n) || 0; return v < 0.05 ? "0.0" : v.toFixed(1); }

/** Inline status of one course relative to the user's level (cap lowered when knee reaction is high). */
export function courseStatus(course, calc, visited = {}) {
  if (visited && visited[course.slug]) return { key: "visited", label: "다녀옴" };
  const tier = courseTier(course.max_down_pct);
  const cap = calc ? calc.capLevel : 1;
  if (tier <= cap) return { key: "match", label: "딱 맞음" };
  if (tier === cap + 1) return { key: "caution", label: "무릎 주의" };
  return { key: "hard", label: "아직 도전적" };
}

/** Default "내 무릎 맞춤" conditions derived from the saved level. */
export function matchDefaultsFor(calc) {
  if (!calc || !calc.visitedCount) return null;
  let knee;
  if (calc.stingCount >= 2 && calc.stingRatio >= 0.75) knee = "protect";
  else if (calc.stingRatio >= 0.5) knee = "sting";
  else if (calc.level >= 3) knee = "ok";
  else knee = "sting";
  const time = calc.level <= 2 ? "2h" : calc.level === 3 ? "3h" : "any";
  const who = calc.level >= 3 ? "solo" : "parents";
  return { knee, time, who };
}

export const MATCH_LABEL = {
  knee: { ok: "무릎 괜찮음", sting: "살짝 시큰", protect: "보호 필요" },
  time: { "2h": "2시간 이내", "3h": "3시간 이내", any: "시간 무관" },
  who: { solo: "혼자·숙련", parents: "부모님·초보" },
};

export function matchDefaultsText(calc) {
  const d = matchDefaultsFor(calc);
  if (!d) return "";
  return `무릎 ${MATCH_LABEL.knee[d.knee]} · ${MATCH_LABEL.time[d.time]} · ${MATCH_LABEL.who[d.who]}`;
}

/** Order courses for "내 레벨에 딱 맞는 산": unvisited, within the (knee-adjusted) cap, most impactful first. */
export function levelRecommendations(courses, calc, visited = {}, weather = null) {
  const cap = calc ? calc.capLevel : 1;
  const out = [];
  for (const c of courses) {
    if (visited && visited[c.slug]) continue;
    const w = weather && weather.bySlug && weather.bySlug[c.slug];
    if (w && w.excluded) continue;
    if (courseTier(c.max_down_pct) <= cap) out.push(c);
  }
  out.sort((a, b) => b.reversal_score - a.reversal_score || b.max_down_pct - a.max_down_pct);
  return out;
}
