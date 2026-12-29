// SVG helpers for 무릎 괜찮아요? — elevation profile, sparkline, hero contour bits.
// Pure string builders; no DOM needed (SSR).

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function fmt(n, d = 1) {
  const v = Number(n);
  if (!isFinite(v)) return "0";
  return v.toFixed(d);
}

export function int(n) {
  return Math.round(Number(n) || 0).toLocaleString("en-US");
}

export function angleOf(pct) {
  return (Math.atan(Math.abs(Number(pct) || 0) / 100) * 180) / Math.PI;
}

export function kneeRatio(d, cap = 35) {
  const x = Math.max(0, Math.min(Number(d) || 0, cap));
  return Math.round((1.2 + 0.08 * x + 0.003 * x * x) * 100) / 100;
}

function scaleFns(course, W, H, pad) {
  const pts = course.profile || [];
  const maxKm = Math.max(Number(course.dist_km) || 1, 0.01);
  const eles = pts.map((p) => p.ele);
  const minE = Math.min(...eles);
  const maxE = Math.max(...eles);
  const span = Math.max(maxE - minE, 15);
  const x = (km) => pad.l + (km / maxKm) * (W - pad.l - pad.r);
  const y = (ele) => pad.t + ((maxE - ele) / span) * (H - pad.t - pad.b);
  return { pts, x, y, minE, maxE, maxKm };
}

/** Sparkline for course cards: tiny elevation profile with terracotta steep window. */
export function sparklineSvg(course, W = 132, H = 44) {
  const pad = { l: 2, r: 2, t: 4, b: 4 };
  const { pts, x, y } = scaleFns(course, W, H, pad);
  if (!pts.length) return "";
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ");
  const area = `${line} L${x(pts[pts.length - 1].km).toFixed(1)},${H - pad.b} L${x(pts[0].km).toFixed(1)},${H - pad.b} Z`;
  const sx0 = x(course.steep_from_km);
  const sx1 = x(course.steep_to_km);
  const cls = course.max_down_pct >= 12 ? "spark-hot" : "spark-cool";
  return `<svg class="spark ${cls}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(course.name)} 고도 단면 미니 그래프">` +
    `<path d="${area}" fill="rgba(30,58,47,.10)"/>` +
    `<rect x="${sx0.toFixed(1)}" y="${pad.t}" width="${Math.max(2, sx1 - sx0).toFixed(1)}" height="${H - pad.t - pad.b}" fill="rgba(200,90,50,.18)"/>` +
    `<path d="${line}" fill="none" stroke="#1E3A2F" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>` +
    `</svg>`;
}

/**
 * Full elevation profile SVG used on course detail (interactive scrubber is wired by app.js)
 * and on the compare page (static).
 */
export function profileSvg(course, opts = {}) {
  const W = opts.width || 760;
  const H = opts.height || 280;
  const pad = { l: 46, r: 22, t: 30, b: 30 };
  const { pts, x, y, minE, maxE, maxKm } = scaleFns(course, W, H, pad);
  if (!pts.length) return "";
  const uid = `p-${String(course.slug).replace(/[^a-z0-9-]/gi, "")}`;
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  const area = `${line} L${x(last.km).toFixed(1)},${H - pad.b} L${x(first.km).toFixed(1)},${H - pad.b} Z`;
  const sx0 = x(course.steep_from_km);
  const sx1 = x(course.steep_to_km);
  const sw = Math.max(6, sx1 - sx0);
  // steep segment sub-path for the terracotta stroke overlay
  const steepPts = pts.filter((p) => p.km >= course.steep_from_km - 0.001 && p.km <= course.steep_to_km + 0.001);
  const steepLine = steepPts.length >= 2
    ? steepPts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ")
    : "";
  // Y ticks (min, mid, max rounded)
  const ticks = [minE, (minE + maxE) / 2, maxE];
  const yTicks = ticks.map((e) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(e).toFixed(1)}" y2="${y(e).toFixed(1)}" stroke="#E3D9C8" stroke-width="1" stroke-dasharray="2 4"/>` +
    `<text x="${pad.l - 8}" y="${(y(e) + 4).toFixed(1)}" text-anchor="end" class="ax">${Math.round(e)}m</text>`).join("");
  // X ticks: 0 + quarters + end
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const km = maxKm * f;
    const tx = x(km);
    return `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${pad.t}" y2="${H - pad.b}" stroke="#E3D9C8" stroke-width="1" stroke-dasharray="2 4"/>` +
      `<text x="${tx.toFixed(1)}" y="${H - 9}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}" class="ax">${f === 0 ? "0km" : km.toFixed(1) + "km"}</text>`;
  }).join("");
  const labelX = Math.min(Math.max((sx0 + sx1) / 2, pad.l + 80), W - pad.r - 80);
  const topEle = Math.max(...steepPts.map((p) => p.ele), minE);
  const labelY = Math.max(pad.t + 10, y(topEle) - 12);
  const down = course.max_down_pct;
  const hotColor = down >= 12 ? "#C85A32" : "#4D7C5F";

  const legend = `<g class="profile-legend">
    <rect x="${pad.l}" y="${H - pad.b - 0}" width="0" height="0"/>
  </g>`;

  return `<svg class="profile-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(course.name)} 고도·경사 단면도" data-profile="${uid}" data-dist="${course.dist_km}" data-n="${pts.length}">
  <defs>
    <linearGradient id="${uid}-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1E3A2F" stop-opacity=".16"/>
      <stop offset="1" stop-color="#1E3A2F" stop-opacity=".02"/>
    </linearGradient>
    <linearGradient id="${uid}-steep" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#C85A32" stop-opacity=".42"/>
      <stop offset=".55" stop-color="#C85A32" stop-opacity=".18"/>
      <stop offset="1" stop-color="#C85A32" stop-opacity=".02"/>
    </linearGradient>
    <clipPath id="${uid}-clip"><rect x="${pad.l}" y="${pad.t}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b}"/></clipPath>
  </defs>
  ${yTicks}
  ${xTicks}
  <g clip-path="url(#${uid}-clip)">
    <path d="${area}" fill="url(#${uid}-fill)"/>
    <rect x="${sx0.toFixed(1)}" y="${pad.t}" width="${sw.toFixed(1)}" height="${H - pad.t - pad.b}" fill="url(#${uid}-steep)"/>
    <line x1="${sx0.toFixed(1)}" x2="${sx0.toFixed(1)}" y1="${pad.t}" y2="${H - pad.b}" stroke="#C85A32" stroke-width="1" stroke-dasharray="3 3" opacity=".7"/>
    <line x1="${sx1.toFixed(1)}" x2="${sx1.toFixed(1)}" y1="${pad.t}" y2="${H - pad.b}" stroke="#C85A32" stroke-width="1" stroke-dasharray="3 3" opacity=".7"/>
    <path d="${line}" fill="none" stroke="#1E3A2F" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    ${steepLine ? `<path d="${steepLine}" fill="none" stroke="${hotColor}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
  </g>
  <g class="steep-tag">
    <rect x="${(labelX - 92).toFixed(1)}" y="${(labelY - 20).toFixed(1)}" width="184" height="24" rx="12" fill="#FFFDF8" stroke="${hotColor}" stroke-width="1"/>
    <text x="${labelX.toFixed(1)}" y="${(labelY - 4).toFixed(1)}" text-anchor="middle" class="tag-t" fill="${hotColor}">${down >= 12 ? "최대 내리막" : "완만한 하산"} ${fmt(down, 1)}% · ${fmt(angleOf(down), 1)}°</text>
    <line x1="${labelX.toFixed(1)}" y1="${(labelY + 4).toFixed(1)}" x2="${labelX.toFixed(1)}" y2="${(y(topEle) - 2).toFixed(1)}" stroke="${hotColor}" stroke-width="1" stroke-dasharray="2 2"/>
  </g>
  <line class="scrub-line" x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${H - pad.b}" stroke="#1E3A2F" stroke-width="1.2" stroke-dasharray="4 3" opacity="0"/>
  <circle class="scrub-dot" cx="${pad.l}" cy="${pad.t}" r="5" fill="#FFFDF8" stroke="#1E3A2F" stroke-width="2.4" opacity="0"/>
  ${legend}
</svg>`;
}

/** Tiny line icon set (no emoji anywhere). */
export const ICONS = {
  mountain: `<svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true"><path d="M4 31 L15 11 L21 21 L26 14 L36 31 Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M13 31 C19 25 24 26 29 20" fill="none" stroke="#C85A32" stroke-width="2.2" stroke-linecap="round"/><circle cx="29" cy="20" r="2" fill="#C85A32"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16 L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12 H19 M13 6 L19 12 L13 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3.5 H18 V21 L12 16.5 L6 21 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  bookmarkOn: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3.5 H18 V21 L12 16.5 L6 21 Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  compare: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 6 H14 M4 12 H20 M4 18 H10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="17" cy="6" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="14" cy="18" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`,
  sensor: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 9 L1.5 12 L3 15 M21 9 L22.5 12 L21 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  back: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12 H5 M11 6 L5 12 L11 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 21 C12 21 5 14.5 5 9.5 A7 7 0 0 1 19 9.5 C19 14.5 12 21 12 21 Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="9.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  link: `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M10 14 A4 4 0 0 0 15.6 14 L18.4 11.2 A4 4 0 0 0 12.8 5.6 L11.4 7 M14 10 A4 4 0 0 0 8.4 10 L5.6 12.8 A4 4 0 0 0 11.2 18.4 L12.6 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};

/** A small, purely decorative contour-line background Svg (body background is CSS data-uri; this is for hero accents). */
export function contourDecor() {
  return `<svg class="contour-decor" viewBox="0 0 520 360" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="1.2">
      <path d="M-20 210 C80 140 150 250 250 190 C330 142 400 190 540 120"/>
      <path d="M-20 250 C90 180 160 290 260 228 C340 178 410 226 540 158"/>
      <path d="M-20 290 C100 222 170 330 270 266 C350 216 420 262 540 196"/>
      <path d="M40 330 C130 280 200 350 290 300 C360 262 430 290 540 232"/>
      <path d="M-20 170 C70 100 140 210 240 150 C320 102 390 150 540 82"/>
      <path d="M-20 130 C60 60 130 170 230 110 C310 62 380 110 540 44"/>
      <circle cx="420" cy="70" r="4" fill="currentColor"/>
    </g>
  </svg>`;
}
