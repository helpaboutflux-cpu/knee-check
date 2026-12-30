// Slope (슬로프) — SVG helpers. Pure string builders (SSR safe, no DOM).
// Palette: white #FFFFFF · cool grey #F8FAFC · hairline #E5E7EB · forest green #15803D · coral #DC4A2D (steep downhill warning only)

export const COLORS = {
  ink: "#0F172A", ink2: "#334155", muted: "#64748B", line: "#E5E7EB", soft: "#F8FAFC",
  green: "#15803D", greenDark: "#166534", greenSoft: "#ECFDF3", coral: "#DC4A2D", coralSoft: "#FEF1EE", slate: "#94A3B8",
};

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

/** Course class used by the "내 무릎 맞춤" filter chips and cards. */
export function classOf(down) {
  const d = Number(down) || 0;
  if (d < 12) return { key: "safe", label: "무릎 안전" };
  if (d < 25) return { key: "care", label: "주의 필요" };
  return { key: "hard", label: "도전 코스" };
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

/** Tiny elevation profile for course cards: green when gentle, coral when the downhill is steep. */
export function sparklineSvg(course, W = 68, H = 34) {
  const pad = { l: 3, r: 3, t: 4, b: 4 };
  const pts = course.profile || [];
  if (!pts.length) return "";
  const ele = pts.map((p) => p.ele);
  const minE = Math.min(...ele), maxE = Math.max(...ele);
  const span = Math.max(maxE - minE, 10);
  const maxKm = Math.max(Number(course.dist_km) || 1, 0.01);
  const x = (km) => pad.l + (km / maxKm) * (W - pad.l - pad.r);
  const y = (e) => pad.t + ((maxE - e) / span) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ");
  const hot = Number(course.max_down_pct) >= 12;
  const color = hot ? COLORS.coral : COLORS.green;
  const sx0 = x(course.steep_from_km), sx1 = x(course.steep_to_km);
  const last = pts[pts.length - 1];
  return `<svg class="spark${hot ? " is-hot" : ""}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(course.short || course.name)} 고도 단면 미니 그래프">` +
    (hot ? `<rect x="${Math.max(pad.l, sx0).toFixed(1)}" y="${pad.t}" width="${Math.max(2, Math.min(W - pad.r, sx1) - Math.max(pad.l, sx0)).toFixed(1)}" height="${H - pad.t - pad.b}" fill="${COLORS.coralSoft}"/>` : "") +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<circle cx="${x(last.km).toFixed(1)}" cy="${y(last.ele).toFixed(1)}" r="2.4" fill="${color}"/>` +
    `</svg>`;
}

/** Full elevation & slope profile used on the course detail page (scrubber wired by app.js). */
export function profileSvg(course, opts = {}) {
  const W = opts.width || 760;
  const H = opts.height || 300;
  const pad = { l: 50, r: 22, t: 40, b: 36 };
  const { pts, x, y, minE, maxE, maxKm } = scaleFns(course, W, H, pad);
  if (!pts.length) return "";
  const uid = `p-${String(course.slug).replace(/[^a-z0-9-]/gi, "")}`;
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  const baseline = H - pad.b;
  const area = `${line} L${x(last.km).toFixed(1)},${baseline} L${x(first.km).toFixed(1)},${baseline} Z`;
  const sx0 = x(course.steep_from_km);
  const sx1 = x(course.steep_to_km);
  const sw = Math.max(6, sx1 - sx0);
  const steepPts = pts.filter((p) => p.km >= course.steep_from_km - 0.001 && p.km <= course.steep_to_km + 0.001);
  const steepLine = steepPts.length >= 2
    ? steepPts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(" ")
    : "";

  const yTicks = [minE, (minE + maxE) / 2, maxE].map((e) =>
    `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(e).toFixed(1)}" y2="${y(e).toFixed(1)}" stroke="#EEF0F3" stroke-width="1"/>` +
    `<text x="${pad.l - 10}" y="${(y(e) + 4).toFixed(1)}" text-anchor="end" class="ax">${Math.round(e)}m</text>`).join("");
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const km = maxKm * f;
    const tx = x(km);
    return `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${pad.t}" y2="${baseline}" stroke="#F1F5F9" stroke-width="1"/>` +
      `<text x="${tx.toFixed(1)}" y="${H - 10}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}" class="ax">${f === 0 ? "0km" : km.toFixed(1) + "km"}</text>`;
  }).join("");
  const down = Number(course.max_down_pct) || 0;
  const hot = down >= 12;
  const steepColor = hot ? COLORS.coral : COLORS.green;
  const label = `${down >= 12 ? "−" : ""}${fmt(down, 1)}% (${fmt(angleOf(down), 1)}°) · 최대 급경사 ${course.window_m}m`;
  const labelW = 196;
  const midX = Math.min(Math.max((sx0 + sx1) / 2, pad.l + labelW / 2), W - pad.r - labelW / 2);
  const topEle = Math.max(...steepPts.map((p) => p.ele), minE);
  const labelY = Math.max(pad.t + 2, y(topEle) - 18);
  const summit = pts.reduce((a, p) => (p.ele > a.ele ? p : a), pts[0]);

  return `<svg class="profile-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(course.name)} 고도·경사도 프로필" data-profile="${uid}" data-dist="${course.dist_km}" data-n="${pts.length}">
  <defs>
    <linearGradient id="${uid}-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0F172A" stop-opacity=".10"/>
      <stop offset="1" stop-color="#0F172A" stop-opacity=".01"/>
    </linearGradient>
    <linearGradient id="${uid}-steep" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${steepColor}" stop-opacity=".22"/>
      <stop offset="1" stop-color="${steepColor}" stop-opacity=".05"/>
    </linearGradient>
    <clipPath id="${uid}-clip"><rect x="${pad.l}" y="${pad.t - 10}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b + 10}"/></clipPath>
  </defs>
  ${yTicks}
  ${xTicks}
  <g clip-path="url(#${uid}-clip)">
    <path d="${area}" fill="url(#${uid}-fill)"/>
    <rect x="${sx0.toFixed(1)}" y="${pad.t - 10}" width="${sw.toFixed(1)}" height="${H - pad.t - pad.b + 10}" fill="url(#${uid}-steep)"/>
    <line x1="${sx0.toFixed(1)}" x2="${sx0.toFixed(1)}" y1="${pad.t - 10}" y2="${baseline}" stroke="${steepColor}" stroke-width="1" stroke-dasharray="3 3" opacity=".65"/>
    <line x1="${sx1.toFixed(1)}" x2="${sx1.toFixed(1)}" y1="${pad.t - 10}" y2="${baseline}" stroke="${steepColor}" stroke-width="1" stroke-dasharray="3 3" opacity=".65"/>
    <path d="${line}" fill="none" stroke="${COLORS.slate}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    ${steepLine ? `<path d="${steepLine}" fill="none" stroke="${steepColor}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
  </g>
  <circle cx="${x(first.km).toFixed(1)}" cy="${y(first.ele).toFixed(1)}" r="4.5" fill="#FFFFFF" stroke="${COLORS.slate}" stroke-width="2"/>
  <circle cx="${x(summit.km).toFixed(1)}" cy="${y(summit.ele).toFixed(1)}" r="4.5" fill="#FFFFFF" stroke="${COLORS.ink2}" stroke-width="2"/>
  <circle cx="${x(course.steep_from_km).toFixed(1)}" cy="${y(pts.find((p) => p.km >= course.steep_from_km)?.ele ?? summit.ele).toFixed(1)}" r="4" fill="${steepColor}"/>
  <circle cx="${x(course.steep_to_km).toFixed(1)}" cy="${y([...pts].reverse().find((p) => p.km <= course.steep_to_km)?.ele ?? first.ele).toFixed(1)}" r="4" fill="${steepColor}"/>
  <g class="steep-tag">
    <rect x="${(midX - labelW / 2).toFixed(1)}" y="${(labelY - 26).toFixed(1)}" width="${labelW}" height="24" rx="7" fill="#FFFFFF" stroke="${hot ? "#F3C4B8" : "#BBF7D0"}" stroke-width="1"/>
    <text x="${midX.toFixed(1)}" y="${(labelY - 10).toFixed(1)}" text-anchor="middle" class="tag-t" fill="${steepColor}">${esc(label)}</text>
    <line x1="${midX.toFixed(1)}" y1="${(labelY - 2).toFixed(1)}" x2="${midX.toFixed(1)}" y2="${(y(topEle) - 4).toFixed(1)}" stroke="${steepColor}" stroke-width="1" stroke-dasharray="2 2"/>
  </g>
  <line class="scrub-line" x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${baseline}" stroke="${COLORS.ink}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0"/>
  <circle class="scrub-dot" cx="${pad.l}" cy="${pad.t}" r="5" fill="#FFFFFF" stroke="${COLORS.ink}" stroke-width="2.4" opacity="0"/>
</svg>`;
}

/** Flat line icons — stroke only, no emoji anywhere on the site. */
export const ICONS = {
  logo: `<svg class="logo-mark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M2.5 25.5 L11.5 8.5 L17.5 18.5 L20.5 13.5 L29.5 25.5 Z" fill="#15803D"/><path d="M11.5 8.5 L14.6 14.6 L11.5 16.6 L8.6 14.6 Z" fill="#86EFAC"/><path d="M20.5 13.5 L22.6 17.4 L20.5 18.8 L18.5 17.4 Z" fill="#4ADE80" opacity=".85"/><circle cx="24.5" cy="8.5" r="2.4" fill="#15803D"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M16 16 L21 21" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12 H19 M13 6 L19 12 L13 18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  back: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12 H5 M11 6 L5 12 L11 18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3.5 H18 V21 L12 16.5 L6 21 Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  share: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="6" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="18" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.3 10.8 L15.7 7.2 M8.3 13.2 L15.7 16.8" stroke="currentColor" stroke-width="1.8"/></svg>`,
  compare: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 6 H14 M4 12 H20 M4 18 H10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="17" cy="6" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="14" cy="18" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  checkCircle: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.2 12.4 L10.6 15.8 L16.8 8.8" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  alertCircle: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 6.8 V13.2" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.3" fill="#FFFFFF"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3.5 L22 20.5 H2 Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 9.5 V14.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.1" fill="currentColor"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 21 C12 21 5 14.5 5 9.5 A7 7 0 0 1 19 9.5 C19 14.5 12 21 12 21 Z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="9.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7 H20 M4 12 H20 M4 17 H20" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  link: `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M10 14 A4 4 0 0 0 15.6 14 L18.4 11.2 A4 4 0 0 0 12.8 5.6 L11.4 7 M14 10 A4 4 0 0 0 8.4 10 L5.6 12.8 A4 4 0 0 0 11.2 18.4 L12.6 17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  sensor: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3 9 L1.5 12 L3 15 M21 9 L22.5 12 L21 15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  verified: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#15803D"/><path d="M7.2 12.4 L10.6 15.8 L16.8 8.8" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  home: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 11 L12 4 L20 11 V20 H4 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="4" y="5.5" width="16" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 10 H20 M8 3.5 V7 M16 3.5 V7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  user: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8.5" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 20.5 C5.5 15.5 18.5 15.5 19.5 20.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};
