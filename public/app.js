/* Slope (슬로프) v1.1.0 — client interactivity (progressive enhancement; every page works without JS). */
(function () {
  "use strict";
  var dataEl = document.getElementById("slope-data");
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var courses = DATA.courses || [];
  var bySlug = {};
  courses.forEach(function (c) { bySlug[c.slug] = c; });

  var KEY_SAVED = "slope.saved.v1";
  var KEY_CMP = "slope.compare.v1";
  var OLD_SAVED = "kneecheck.saved.v1";
  var OLD_CMP = "kneecheck.compare.v1";

  function readList(key, legacy) {
    try {
      var raw = localStorage.getItem(key);
      if (raw == null && legacy) raw = localStorage.getItem(legacy);
      var v = JSON.parse(raw || "[]");
      return Array.isArray(v) ? v.filter(function (s) { return typeof s === "string" && bySlug[s]; }) : [];
    } catch (e) { return []; }
  }
  function writeList(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) { /* private mode */ }
  }
  var saved = readList(KEY_SAVED, OLD_SAVED);
  var cmpList = readList(KEY_CMP, OLD_CMP);

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fx(n, d) { var v = Number(n); if (!isFinite(v)) v = 0; return v.toFixed(d == null ? 1 : d); }
  function intf(n) { return Math.round(Number(n) || 0).toLocaleString("en-US"); }
  function angleOf(p) { return Math.atan(Math.abs(Number(p) || 0) / 100) * 180 / Math.PI; }
  function kneeRatio(d) {
    var x = Math.max(0, Math.min(Number(d) || 0, 35));
    return Math.round((1.2 + 0.08 * x + 0.003 * x * x) * 100) / 100;
  }
  function etaText(min) {
    var m = Math.round(min), h = Math.floor(m / 60), r = m % 60;
    if (h <= 0) return "약 " + r + "분";
    return r >= 5 ? "약 " + h + "시간 " + r + "분" : "약 " + h + "시간";
  }
  function walkGuide(d) {
    if (d >= 30) return "보폭 45~50cm · 하행 스틱 필수 · 작은 보폭으로 천천히";
    if (d >= 20) return "보폭 50cm · 하행 스틱 권장 · 무릎을 살짝 굽혀 착지";
    if (d >= 12) return "보폭을 줄이고 내려올 때 무릎을 펴지 않기";
    return "편한 보폭으로 가볍게 걸어도 되는 하산";
  }
  function classOf(d) { d = Number(d) || 0; return d < 12 ? "safe" : d < 25 ? "care" : "hard"; }

  /* ---------------------------------------------------------- toast */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("slope-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "slope-toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 2200);
  }
  var st = document.createElement("style");
  st.textContent = ".toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,16px);background:#0F172A;color:#fff;font-size:13.5px;font-weight:600;padding:10px 16px;border-radius:10px;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:90;max-width:calc(100vw - 32px)}.toast.is-on{opacity:1;transform:translate(-50%,0)}";
  document.head.appendChild(st);

  /* --------------------------------------------- bookmark & compare state */
  function refreshBadges() {
    document.querySelectorAll("#cmp-count").forEach(function (b) {
      b.textContent = cmpList.length; b.hidden = cmpList.length === 0;
    });
  }
  function refreshButtons() {
    document.querySelectorAll(".js-save").forEach(function (b) {
      var on = saved.indexOf(b.getAttribute("data-slug")) >= 0;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var span = b.querySelector("span");
      if (span) span.textContent = on ? "저장됨" : "북마크";
    });
    document.querySelectorAll(".js-compare").forEach(function (b) {
      var on = cmpList.indexOf(b.getAttribute("data-slug")) >= 0;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var span = b.querySelector("span");
      if (span) span.textContent = on ? "비교에 담김" : "비교";
    });
    refreshBadges();
  }
  document.addEventListener("click", function (ev) {
    var sBtn = ev.target.closest && ev.target.closest(".js-save");
    if (sBtn) {
      ev.preventDefault();
      var slug = sBtn.getAttribute("data-slug");
      var i = saved.indexOf(slug);
      if (i >= 0) { saved.splice(i, 1); toast("저장에서 뺐어요"); }
      else { saved.push(slug); toast("북마크했어요 · 저장한 코스에서 확인"); }
      writeList(KEY_SAVED, saved);
      refreshButtons();
      if (document.body.classList.contains("page-saved")) renderSavedPage();
      return;
    }
    var cBtn = ev.target.closest && ev.target.closest(".js-compare");
    if (cBtn) {
      ev.preventDefault();
      var cs = cBtn.getAttribute("data-slug");
      var j = cmpList.indexOf(cs);
      if (j >= 0) { cmpList.splice(j, 1); toast("비교 목록에서 뺐어요"); }
      else if (cmpList.length >= 3) { toast("비교는 최대 3곳까지 담을 수 있어요"); return; }
      else { cmpList.push(cs); toast("비교에 담았어요 · 비교 화면에서 나란히 보기"); }
      writeList(KEY_CMP, cmpList);
      refreshButtons();
      if (document.body.classList.contains("page-saved")) renderSavedPage();
      return;
    }
    var shBtn = ev.target.closest && ev.target.closest(".js-share");
    if (shBtn) {
      ev.preventDefault();
      var url = location.origin + "/course/" + encodeURIComponent(shBtn.getAttribute("data-slug"));
      if (navigator.share) {
        navigator.share({ title: document.title, url: url }).catch(function () {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { toast("코스 링크를 복사했어요"); }, function () { toast("복사에 실패했어요 — 주소를 길게 눌러 복사해 주세요"); });
      } else { toast("이 브라우저에서는 자동 복사를 지원하지 않아요"); }
      return;
    }
  });

  /* --------------------------------------------------------- mobile menu */
  (function initMenu() {
    var btn = document.getElementById("menu-btn");
    var nav = document.getElementById("main-nav");
    if (!btn || !nav) return;
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (ev) {
      if (ev.target.closest && ev.target.closest("a")) { nav.classList.remove("is-open"); btn.setAttribute("aria-expanded", "false"); }
    });
  })();

  /* ------------------------------------------------- home/courses filters */
  (function initFilters() {
    var grid = document.getElementById("course-grid");
    var chips = document.querySelectorAll(".chip-row .chip");
    if (!grid || !chips.length) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".ccard"));
    var initial = cards.slice();
    var status = document.getElementById("filter-status");
    var counts = { all: initial.length, safe: 0, care: 0, hard: 0 };
    initial.forEach(function (c) { counts[c.getAttribute("data-cat")] = (counts[c.getAttribute("data-cat")] || 0) + 1; });
    function apply(mode) {
      chips.forEach(function (c) {
        var on = c.getAttribute("data-filter") === mode;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      var list = mode === "all" ? initial.slice() : initial.filter(function (c) { return c.getAttribute("data-cat") === mode; });
      grid.innerHTML = "";
      list.forEach(function (c) { grid.appendChild(c); });
      if (status) {
        var label = { all: "전체 코스", safe: "무릎 안전 (최대 내리막 12% 미만)", care: "주의 필요 (12~25%)", hard: "도전 코스 (25% 이상)" }[mode] || "";
        status.textContent = list.length + "개 코스 · " + label;
      }
    }
    chips.forEach(function (c) {
      c.addEventListener("click", function () { apply(c.getAttribute("data-filter")); });
    });
  })();

  /* ------------------------------------------------------ profile scrubber */
  (function initProfile() {
    var svg = document.querySelector(".profile-svg");
    var range = document.getElementById("pf-range");
    if (!svg || !range) return;
    var article = document.querySelector(".course-detail");
    var slug = article && article.getAttribute("data-slug");
    var c = bySlug[slug];
    if (!c || !c.profile || !c.profile.length) return;
    var pts = c.profile;
    var W = 760, H = 300, pad = { l: 50, r: 22, t: 40, b: 36 };
    var maxKm = Math.max(c.dist, 0.01);
    var eles = pts.map(function (p) { return p[1]; });
    var minE = Math.min.apply(null, eles), maxE = Math.max.apply(null, eles);
    var span = Math.max(maxE - minE, 15);
    var x = function (km) { return pad.l + (km / maxKm) * (W - pad.l - pad.r); };
    var y = function (ele) { return pad.t + ((maxE - ele) / span) * (H - pad.t - pad.b); };
    var line = svg.querySelector(".scrub-line");
    var dot = svg.querySelector(".scrub-dot");
    var outKm = document.getElementById("pf-km");
    var outEle = document.getElementById("pf-ele");
    var outSlope = document.getElementById("pf-slope");
    var outRatio = document.getElementById("pf-ratio");
    function show(i) {
      i = Math.max(0, Math.min(pts.length - 1, i));
      var p = pts[i];
      var px = x(p[0]), py = y(p[1]);
      if (line) { line.setAttribute("x1", px.toFixed(1)); line.setAttribute("x2", px.toFixed(1)); line.setAttribute("opacity", "0.85"); }
      if (dot) { dot.setAttribute("cx", px.toFixed(1)); dot.setAttribute("cy", py.toFixed(1)); dot.setAttribute("opacity", "1"); }
      var slope = pts.length > 1 ? (i === 0 ? pts[1][2] : p[2]) : 0;
      outKm.textContent = fx(p[0], 2) + "km";
      outEle.textContent = Math.round(p[1]) + "m";
      outSlope.textContent = (slope > 0 ? "+" : "") + fx(slope, 1) + "%";
      outSlope.classList.toggle("is-hot", Math.abs(slope) >= 12);
      outSlope.classList.toggle("is-cool", Math.abs(slope) < 12);
      var downhill = c.oneway ? Math.max(0, -slope) : Math.max(0, slope);
      var ratio = kneeRatio(downhill);
      outRatio.textContent = fx(ratio, 1) + "배";
      range.value = i;
    }
    function idxFromClientX(clientX) {
      var rect = svg.getBoundingClientRect();
      var sx = ((clientX - rect.left) / rect.width) * W;
      var km = ((sx - pad.l) / (W - pad.l - pad.r)) * maxKm;
      var best = 0, bd = Infinity;
      for (var k = 0; k < pts.length; k++) {
        var d = Math.abs(pts[k][0] - km);
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    }
    var dragging = false;
    svg.addEventListener("pointerdown", function (ev) { dragging = true; show(idxFromClientX(ev.clientX)); try { svg.setPointerCapture(ev.pointerId); } catch (e) {} });
    svg.addEventListener("pointermove", function (ev) { if (dragging) show(idxFromClientX(ev.clientX)); });
    window.addEventListener("pointerup", function () { dragging = false; });
    svg.addEventListener("touchmove", function (ev) { if (ev.touches && ev.touches[0]) { show(idxFromClientX(ev.touches[0].clientX)); ev.preventDefault(); } }, { passive: false });
    range.addEventListener("input", function () { show(Number(range.value)); });
    show(0);
  })();

  /* ---------------------------------------- slope experience simulator */
  (function initExperience() {
    var root = document.querySelector("[data-exp]");
    if (!root) return;
    var svg = document.getElementById("exp-svg");
    if (!svg) return;
    var maxDown = Number(root.getAttribute("data-max-down")) || 0;
    var range = document.getElementById("exp-range");
    var weightRange = document.getElementById("weight-range");
    var elTop = document.getElementById("exp-top");
    var elFront = document.getElementById("exp-front");
    var elBack = document.getElementById("exp-back");
    var elHiker = document.getElementById("exp-hiker");
    var elArc = document.getElementById("exp-arc");
    var elAngleText = document.getElementById("exp-angle-text");
    var elPctBig = document.getElementById("exp-pct-big");
    var elDegBig = document.getElementById("exp-deg-big");
    var outPct = document.getElementById("exp-pct");
    var outDeg = document.getElementById("exp-deg");
    var outLoad = document.getElementById("exp-load");
    var outKgf = document.getElementById("exp-kgf");
    var sensorBtn = document.getElementById("sensor-btn");
    var sensorStatus = document.getElementById("sensor-status");
    var setMaxBtn = document.getElementById("exp-set-max");
    var weight = weightRange ? Number(weightRange.value) : 70;
    var pct = 0;

    function drawExperience(p) {
      pct = Math.max(0, Math.min(35, p));
      var th = Math.atan(pct / 100);
      var deg = th * 180 / Math.PI;
      var A = { x: 104, y: 330 };
      var L = 372;
      var rise = L * Math.tan(th);
      var C = { x: A.x + L, y: A.y - rise };
      var D = { x: A.x + L, y: A.y };
      var ox = 30, oy = -20;
      var Ao = { x: A.x + ox, y: A.y + oy };
      var Co = { x: C.x + ox, y: C.y + oy };
      var Do = { x: D.x + ox, y: D.y + oy };
      elTop.setAttribute("points", [A.x, A.y, C.x, C.y, Co.x, Co.y, Ao.x, Ao.y].map(function (v) { return v.toFixed(1); }).join(" "));
      elFront.setAttribute("points", [A.x, A.y, C.x, C.y, D.x, D.y].map(function (v) { return v.toFixed(1); }).join(" "));
      elBack.setAttribute("x1", C.x.toFixed(1)); elBack.setAttribute("y1", C.y.toFixed(1));
      elBack.setAttribute("x2", Do.x.toFixed(1)); elBack.setAttribute("y2", Do.y.toFixed(1));
      var col = pct >= 12 ? "#DC4A2D" : "#15803D";
      elTop.setAttribute("stroke", col);
      elArc.setAttribute("stroke", col);
      elAngleText.setAttribute("fill", pct >= 12 ? "#DC4A2D" : "#166534");
      var t = 0.62;
      var px = A.x + t * (C.x - A.x) + ox * 0.55;
      var py = A.y + t * (C.y - A.y) + oy * 0.55;
      elHiker.setAttribute("transform", "translate(" + px.toFixed(1) + "," + py.toFixed(1) + ") rotate(" + (-deg).toFixed(2) + ")");
      if (pct >= 0.5) {
        var r = 84;
        var ex = A.x + r * Math.cos(th), ey = A.y - r * Math.sin(th);
        elArc.setAttribute("d", "M " + (A.x + r).toFixed(1) + " " + A.y.toFixed(1) + " A " + r + " " + r + " 0 0 0 " + ex.toFixed(1) + " " + ey.toFixed(1));
        elArc.style.opacity = "1";
        elAngleText.setAttribute("x", (A.x + (r + 24) * Math.cos(th / 2)).toFixed(1));
        elAngleText.setAttribute("y", (A.y - (r + 24) * Math.sin(th / 2) + 5).toFixed(1));
        elAngleText.textContent = "θ " + deg.toFixed(1) + "°";
        elAngleText.style.opacity = "1";
      } else {
        elArc.setAttribute("d", ""); elArc.style.opacity = "0"; elAngleText.style.opacity = "0";
      }
      var ratio = kneeRatio(pct);
      var kgf = Math.round(weight * ratio);
      elPctBig.textContent = (Math.round(pct * 10) / 10) + "%";
      elDegBig.textContent = (pct < 0.5 ? "평지" : "경사 " + deg.toFixed(1) + "°") + " · 하중 " + fx(ratio, 1) + "배";
      outPct.textContent = (Math.round(pct * 10) / 10) + "%";
      outDeg.textContent = deg.toFixed(1) + "°";
      outLoad.textContent = fx(ratio, 1) + "배";
      outKgf.textContent = kgf + "kgf";
      svg.setAttribute("aria-label", "경사 " + (Math.round(pct * 10) / 10) + "퍼센트, " + deg.toFixed(1) + "도, 추정 무릎 하중 " + fx(ratio, 1) + "배");
      range.value = pct;
      var barDown = document.getElementById("bar-down");
      if (barDown) barDown.style.width = Math.max(8, Math.min(100, (ratio / Math.max(7.7, ratio)) * 100)).toFixed(1) + "%";
      var rowDown = barDown ? barDown.closest(".calc-row") : null;
      if (rowDown && !rowDown.querySelector(".calc-dyn")) {
        var sp = document.createElement("span"); sp.className = "calc-dyn"; rowDown.querySelector(".calc-k").appendChild(sp);
      }
      var dyn = rowDown ? rowDown.querySelector(".calc-dyn") : null;
      if (dyn) dyn.textContent = "";
    }
    function drawCalculator() {
      if (!weightRange) return;
      weight = Number(weightRange.value) || 70;
      var wv = document.getElementById("weight-val");
      if (wv) wv.textContent = weight + "kg";
      var ratio = kneeRatio(pct);
      var flatKgf = document.getElementById("flat-kgf");
      var downKgf = document.getElementById("down-kgf");
      var barFlat = document.getElementById("bar-flat");
      var barDown = document.getElementById("bar-down");
      var scaleMax = Math.max(ratio, 1.2);
      if (flatKgf) flatKgf.textContent = Math.round(weight * 1.2) + "kgf";
      if (downKgf) downKgf.textContent = Math.round(weight * ratio) + "kgf";
      if (barFlat) barFlat.style.width = Math.max(4, (1.2 / scaleMax) * 100).toFixed(1) + "%";
      if (barDown) barDown.style.width = Math.max(8, (ratio / scaleMax) * 100).toFixed(1) + "%";
      var tip = document.getElementById("calc-tip");
      if (tip) tip.textContent = walkGuide(pct >= 12 ? pct : maxDown);
    }
    range.addEventListener("input", function () { drawExperience(Number(range.value)); drawCalculator(); });
    document.querySelectorAll("[data-exp-preset]").forEach(function (b) {
      b.addEventListener("click", function () { drawExperience(Number(b.getAttribute("data-exp-preset"))); drawCalculator(); });
    });
    if (setMaxBtn) setMaxBtn.addEventListener("click", function () {
      drawExperience(Math.min(35, maxDown)); drawCalculator();
      if (maxDown > 35 && sensorStatus) sensorStatus.textContent = "이 코스의 최대 내리막 " + fx(maxDown, 1) + "%는 체험관 상한(35%)을 넘어 35%로 맞췄어요.";
    });
    if (weightRange) weightRange.addEventListener("input", function () { drawCalculator(); });

    var sensorOn = false, sensorGot = false, sensorTimer = null;
    function onOrient(ev) {
      var g = typeof ev.gamma === "number" ? ev.gamma : (typeof ev.beta === "number" ? ev.beta : null);
      if (g === null) return;
      sensorGot = true;
      var tilt = Math.min(35, Math.max(0, Math.abs(g)));
      drawExperience(tilt); drawCalculator();
      if (sensorStatus) sensorStatus.textContent = "기울기 센서 연결됨 — 폰을 기울여 보세요. 지금 " + (Math.round(tilt * 10) / 10) + "% (" + angleOf(tilt).toFixed(1) + "°)";
    }
    function stopSensor() { sensorOn = false; window.removeEventListener("deviceorientation", onOrient); if (sensorBtn) sensorBtn.classList.remove("is-on"); }
    if (sensorBtn) sensorBtn.addEventListener("click", function () {
      if (sensorOn) { stopSensor(); if (sensorStatus) sensorStatus.textContent = "센서 체험을 멈췄어요. 슬라이더로 계속 체험할 수 있습니다."; return; }
      if (typeof window.DeviceOrientationEvent === "undefined") { if (sensorStatus) sensorStatus.textContent = "이 기기·브라우저에서는 기울기 센서를 지원하지 않아요. 슬라이더로 체험해 주세요."; return; }
      function attach() {
        sensorOn = true; sensorGot = false;
        if (sensorBtn) sensorBtn.classList.add("is-on");
        window.addEventListener("deviceorientation", onOrient);
        if (sensorStatus) sensorStatus.textContent = "기울기 센서를 켜는 중… 폰을 기울여 보세요.";
        clearTimeout(sensorTimer);
        sensorTimer = setTimeout(function () { if (sensorOn && !sensorGot) { stopSensor(); if (sensorStatus) sensorStatus.textContent = "이 기기에서는 기울기 센서 값을 받을 수 없어요. 슬라이더로 체험해 주세요."; } }, 1800);
      }
      var DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === "function") {
        DOE.requestPermission().then(function (state) { if (state === "granted") attach(); else if (sensorStatus) sensorStatus.textContent = "기울기 센서 권한이 거부됐어요. 슬라이더로 체험해 주세요."; }).catch(function () { if (sensorStatus) sensorStatus.textContent = "기울기 센서 권한을 요청할 수 없어요. 슬라이더로 체험해 주세요."; });
      } else attach();
    });
    drawExperience(Math.min(35, maxDown));
    drawCalculator();
  })();

  /* --------------------------------------------------- match page (client) */
  (function initMatch() {
    var root = document.getElementById("match-results");
    if (!root) return;
    var state = { knee: "sting", time: "2h", who: "parents" };
    document.querySelectorAll(".seg-btn").forEach(function (b) {
      var on = b.classList.contains("is-active");
      if (on) {
        if (b.hasAttribute("data-match-knee")) state.knee = b.getAttribute("data-match-knee");
        if (b.hasAttribute("data-match-time")) state.time = b.getAttribute("data-match-time");
        if (b.hasAttribute("data-match-who")) state.who = b.getAttribute("data-match-who");
      }
    });
    var RULES = { kneeLimit: { ok: 25, sting: 15, protect: 8 }, timeLimit: { "2h": 120, "3h": 180, any: 99999 } };
    function classify() {
      var downLimit = RULES.kneeLimit[state.knee];
      var rtLimit = RULES.timeLimit[state.time];
      var good = [], avoid = [];
      courses.forEach(function (c) {
        var down = Number(c.down) || 0;
        var ok = down <= downLimit && c.rt <= rtLimit;
        if (ok && state.who === "parents") ok = down <= 15 && c.rt <= 180 && c.gain <= 800;
        var reason = "";
        if (down > downLimit) reason = "최대 내리막 " + fx(down) + "%가 기준(" + downLimit + "% 이하)을 넘어요";
        else if (c.rt > rtLimit) reason = etaText(c.rt) + "이 원하는 시간을 넘어요";
        else if (state.who === "parents" && c.rt > 180) reason = "부모님·초보 동행에는 시간이 길어요";
        else if (state.who === "parents" && c.gain > 800) reason = "누적 상승 " + intf(c.gain) + "m가 초보 동행에는 부담돼요";
        else if (state.who === "parents" && down > 15) reason = "부모님·초보 동행에는 내리막이 가팔라요";
        if (ok) good.push(c); else avoid.push({ c: c, reason: reason });
      });
      good.sort(function (a, b) { return a.down - b.down || a.rt - b.rt; });
      avoid.sort(function (a, b) { return b.c.down - a.c.down; });
      return { good: good, avoid: avoid };
    }
    function sparkSvg(c) {
      var pts = c.profile || [];
      if (!pts.length) return "";
      var W = 68, H = 34, pad = { l: 3, r: 3, t: 4, b: 4 };
      var eles = pts.map(function (p) { return p[1]; });
      var minE = Math.min.apply(null, eles), maxE = Math.max.apply(null, eles);
      var span = Math.max(maxE - minE, 10), maxKm = Math.max(c.dist, 0.01);
      var X = function (km) { return pad.l + (km / maxKm) * (W - pad.l - pad.r); };
      var Y = function (e) { return pad.t + ((maxE - e) / span) * (H - pad.t - pad.b); };
      var d = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" ");
      var hot = c.down >= 12, col = hot ? "#DC4A2D" : "#15803D";
      var last = pts[pts.length - 1];
      return '<svg class="spark' + (hot ? " is-hot" : "") + '" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + X(last[0]).toFixed(1) + '" cy="' + Y(last[1]).toFixed(1) + '" r="2.4" fill="' + col + '"/></svg>';
    }
    function cardHtml(c, good, reason) {
      var down = Number(c.down) || 0;
      var bar = good ? Math.max(18, Math.min(100, 100 - down * 2.4)) : Math.max(30, Math.min(100, down * 2.2));
      var ico = good ? '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3.5 L22 20.5 H2 Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';
      return '<article class="mcard ' + (good ? "is-good" : "is-bad") + '" data-slug="' + esc(c.slug) + '"><div class="mcard-top"><h4><a href="/course/' + encodeURIComponent(c.slug) + '">' + esc(c.short) + '</a></h4><span class="mcard-spark">' + sparkSvg(c) + '</span></div><p class="mcard-line"><span class="' + (good ? "is-safe" : "is-hot") + '">' + (down < 0.05 ? '0.0' : '−' + fx(down)) + '%</span><span class="mcard-dot">·</span><span>무릎 하중</span><span class="ratio-badge' + (good ? "" : " is-bad") + '">' + fx(c.ratio) + '배</span></p><p class="mcard-note">' + ico + (good ? " 안전한 경사도" : " 가파른 내리막 주의") + '<span class="mcard-eta">' + etaText(c.rt) + " · " + fx(c.dist) + 'km</span></p><span class="mcard-bar' + (good ? "" : " is-bad") + '"><i style="width:' + bar.toFixed(0) + '%"></i></span><p class="mcard-foot">' + (good ? "무릎 무리 없음" : esc(reason || "무릎 하중 높음")) + ' · <a href="/course/' + encodeURIComponent(c.slug) + '">자세히</a></p></article>';
    }
    function render() {
      var res = classify();
      var sum = document.getElementById("match-summary");
      if (sum) sum.textContent = "조건에 맞는 코스 " + res.good.length + "곳 · 피하는 게 좋아요 " + res.avoid.length + "곳";
      var goodEl = document.getElementById("match-good-list");
      var badEl = document.getElementById("match-bad-list");
      if (goodEl) goodEl.innerHTML = res.good.slice(0, 12).map(function (c) { return cardHtml(c, true, ""); }).join("") || '<p class="muted small">조건을 조금 넓혀 보세요.</p>';
      if (badEl) badEl.innerHTML = res.avoid.slice(0, 6).map(function (x) { return cardHtml(x.c, false, x.reason); }).join("");
      var goodCat = root.querySelector(".match-cat.is-good b"); if (goodCat) goodCat.textContent = res.good.length;
      var badCat = root.querySelector(".match-cat.is-bad b"); if (badCat) badCat.textContent = res.avoid.length;
    }
    document.querySelectorAll(".seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var attr = b.hasAttribute("data-match-knee") ? "knee" : b.hasAttribute("data-match-time") ? "time" : "who";
        state[attr] = b.getAttribute("data-match-" + attr);
        b.parentElement.querySelectorAll(".seg-btn").forEach(function (x) { x.classList.remove("is-active"); x.setAttribute("aria-pressed", "false"); });
        b.classList.add("is-active"); b.setAttribute("aria-pressed", "true");
        render();
      });
    });
    var go = document.getElementById("match-go");
    if (go) go.addEventListener("click", function () {
      render();
      if (window.matchMedia("(max-width: 760px)").matches) root.scrollIntoView({ behavior: "smooth", block: "start" });
      toast("코스를 다시 골랐어요");
    });
  })();

  /* ------------------------------------------------- compare page (live) */
  function cmpOverlay(list) {
    var W = 760, H = 300, pad = { l: 50, r: 18, t: 22, b: 34 };
    var colors = ["#15803D", "#0F172A", "#DC4A2D"];
    var maxGain = Math.max.apply(null, list.map(function (c) { return c.maxE - c.minE; }).concat([20]));
    var paths = list.map(function (c, idx) {
      var startEle = c.profile[0][1];
      var d = c.profile.map(function (p, i) {
        var x = pad.l + (p[0] / Math.max(c.dist, 0.01)) * (W - pad.l - pad.r);
        var y = pad.t + ((maxGain - (p[1] - startEle)) / maxGain) * (H - pad.t - pad.b);
        return (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");
      return '<path d="' + d + '" fill="none" stroke="' + colors[idx % 3] + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
    }).join("");
    var grid = [0, 0.25, 0.5, 0.75, 1].map(function (f) {
      var gx = pad.l + f * (W - pad.l - pad.r);
      return '<line x1="' + gx + '" x2="' + gx + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '" stroke="#F1F5F9"/><text x="' + gx + '" y="' + (H - 9) + '" text-anchor="' + (f === 0 ? "start" : f === 1 ? "end" : "middle") + '" class="ax">' + Math.round(f * 100) + "%</text>";
    }).join("");
    var legend = list.map(function (c, idx) { return '<span class="ov-lg"><i style="background:' + colors[idx % 3] + '"></i>' + esc(c.short) + "</span>"; }).join("");
    return '<div class="overlay-chart"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="선택한 코스들의 상대 고도 단면 겹쳐 보기">' + grid + paths + '</svg><div class="ov-legend">' + legend + '<span class="ov-note">가로축 = 코스 거리 비율(0~100%), 세로축 = 출발점 기준 상승 고도(최대 ' + Math.round(maxGain) + "m)</span></div></div>";
  }
  function cmpTable(list) {
    var bestDown = Math.min.apply(null, list.map(function (c) { return c.down; }));
    var rows = [
      ["최대 내리막 경사", function (c) { return "−" + fx(c.down) + "%"; }, function (c) { return c.down === bestDown; }],
      ["경사각", function (c) { return fx(angleOf(c.down)) + "°"; }],
      ["구간 위치", function (c) { return fx(c.sf) + "~" + fx(c.st) + "km (" + c.window + "m)"; }],
      ["누적 상승 고도", function (c) { return "+" + intf(c.gain) + "m"; }],
      ["거리", function (c) { return fx(c.dist) + "km (" + (c.oneway ? "편도" : "왕복") + ")"; }],
      ["평균 오르막 경사", function (c) { return fx(c.avg) + "%"; }],
      ["추정 무릎 하중", function (c) { return fx(c.ratio) + "배"; }],
      ["70kg 기준 충격", function (c) { return intf(70 * c.ratio) + "kgf"; }],
      ["예상 소요", function (c) { return etaText(c.rt); }],
      ["무릎 위험 등급", function (c) { return c.risk.label; }],
      ["AI 완만 신호", function (c) { return c.ease ? c.ease + "단계" : "없음"; }],
      ["GenRank 순위", function (c) { return c.rank + "위"; }],
      ["권장 보행", function (c) { return walkGuide(c.down); }]
    ];
    return '<div class="cmp-table-wrap"><table class="cmp-table"><thead><tr><th scope="col">항목</th>' +
      list.map(function (c) { return '<th scope="col"><a href="/course/' + encodeURIComponent(c.slug) + '">' + esc(c.name) + "</a><small>" + esc(c.region) + "</small></th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) {
        return '<tr><th scope="row">' + r[0] + "</th>" + list.map(function (c) { return '<td class="' + (r[2] && r[2](c) ? "is-best" : "") + '">' + esc(r[1](c)) + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }
  function cmpRender(list) {
    var wrap = document.getElementById("compare-live-wrap");
    if (!wrap) return;
    if (list.length < 2) {
      wrap.innerHTML = '<div class="panel cmp-empty"><p class="saved-empty">비교하려면 코스를 2곳 이상 골라 주세요. (최대 3곳)</p></div>';
      return;
    }
    var sorted = list.slice().sort(function (a, b) { return a.down - b.down; });
    var easiest = sorted[0], hardest = sorted[sorted.length - 1];
    var summary = '<p class="cmp-summary">이 중 <strong>' + esc(easiest.name) + "</strong>의 최대 내리막이 <strong>−" + fx(easiest.down) + "%</strong>로 가장 완만하고, <strong>" + esc(hardest.name) + "</strong>은 <strong>−" + fx(hardest.down) + "%</strong>(" + fx(angleOf(hardest.down)) + "°)로 가장 가파릅니다. 무릎 하중 차이는 <strong>" + fx(hardest.ratio / easiest.ratio) + "배</strong>입니다.</p>";
    var cards = '<div class="panel cmp-cards">' + list.map(function (c) {
      return '<a class="cmp-card" href="/course/' + encodeURIComponent(c.slug) + '"><span class="cmp-region">' + esc(c.region) + "</span><strong>" + esc(c.name) + '</strong><span class="cmp-num ' + (c.down >= 12 ? "is-hot" : "is-safe") + '">−' + fx(c.down) + '%</span><span class="cmp-ratio">무릎 하중 ' + fx(c.ratio) + "배 · " + etaText(c.rt) + "</span></a>";
    }).join("") + "</div>";
    var chart = '<div class="panel"><div class="panel-head panel-head-plain"><h2>고도 단면 겹쳐 보기</h2></div>' + cmpOverlay(list) + "</div>";
    wrap.innerHTML = summary + chart + cards + cmpTable(list);
  }
  (function initCompare() {
    var picker = document.getElementById("cmp-picker");
    if (!picker) return;
    var boxes = Array.prototype.slice.call(picker.querySelectorAll(".js-cmp-pick"));
    var hasParam = /[?&]c=/.test(location.search);
    var selected = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
    if (!hasParam && cmpList.length >= 2) {
      selected = cmpList.slice(0, 3);
      boxes.forEach(function (b) { b.checked = selected.indexOf(b.value) >= 0; });
      cmpRender(selected.map(function (s) { return bySlug[s]; }).filter(Boolean));
    } else if (hasParam && selected.length) {
      cmpRender(selected.map(function (s) { return bySlug[s]; }).filter(Boolean));
    }
    function sync() {
      var cnt = document.getElementById("cmp-pick-count");
      if (cnt) cnt.textContent = selected.length + "/3 선택";
      cmpRender(selected.map(function (s) { return bySlug[s]; }).filter(Boolean));
      var share = document.getElementById("cmp-share-url");
      if (share && selected.length >= 2) share.textContent = location.origin + "/compare?c=" + selected.join(",");
      try { history.replaceState(null, "", selected.length >= 2 ? "/compare?c=" + selected.join(",") : "/compare"); } catch (e) { /* ignore */ }
    }
    boxes.forEach(function (b) {
      b.addEventListener("change", function () {
        if (b.checked) {
          if (selected.length >= 3) { b.checked = false; toast("비교는 최대 3곳까지 고를 수 있어요"); return; }
          selected.push(b.value);
        } else {
          selected = selected.filter(function (s) { return s !== b.value; });
        }
        sync();
      });
    });
    var copy = document.getElementById("cmp-copy");
    if (copy) copy.addEventListener("click", function () {
      var share = document.getElementById("cmp-share-url");
      var text = share ? share.textContent : location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "복사됨"; toast("비교 링크를 복사했어요"); setTimeout(function () { copy.textContent = "링크 복사"; }, 1800); }, function () { toast("복사에 실패했어요 — 주소를 길게 눌러 복사해 주세요"); });
      } else { toast("이 브라우저에서는 자동 복사를 지원하지 않아요"); }
    });
  })();

  /* ------------------------------------------------------- saved page */
  function renderSavedPage() {
    var listEl = document.getElementById("saved-list");
    var cmpEl = document.getElementById("cmp-list");
    var countEl = document.getElementById("saved-count");
    var cmpCountEl = document.getElementById("cmp-list-count");
    if (countEl) countEl.textContent = saved.length;
    if (cmpCountEl) cmpCountEl.textContent = cmpList.length;
    if (listEl) {
      if (!saved.length) listEl.innerHTML = '<p class="saved-empty">아직 저장한 코스가 없습니다. <a href="/courses">코스 탐색</a>에서 카드의 북마크 아이콘을 눌러 담아 보세요.</p>';
      else listEl.innerHTML = saved.map(function (s) {
        var c = bySlug[s];
        return '<div class="saved-item"><a href="/course/' + encodeURIComponent(c.slug) + '"><strong>' + esc(c.name) + "</strong></a><small>" + esc(c.region) + " · " + (c.oneway ? "편도" : "왕복") + " " + fx(c.dist * (c.oneway ? 1 : 2)) + 'km</small><span class="saved-num ' + (c.down >= 12 ? "is-hot" : "is-safe") + '">최대 내리막 −' + fx(c.down) + '%</span><small>무릎 하중 ' + fx(c.ratio) + "배 · " + esc(c.risk.label) + '</small><button type="button" class="saved-x" data-unsave="' + esc(c.slug) + '" aria-label="저장 취소">×</button></div>';
      }).join("");
    }
    if (cmpEl) {
      if (!cmpList.length) cmpEl.innerHTML = '<p class="saved-empty">비교에 담은 코스가 없습니다. 카드의 비교 아이콘을 누르면 여기에 모입니다.</p>';
      else cmpEl.innerHTML = cmpList.map(function (s) {
        var c = bySlug[s];
        return '<div class="saved-item"><a href="/course/' + encodeURIComponent(c.slug) + '"><strong>' + esc(c.name) + "</strong></a><small>" + esc(c.region) + " · " + c.rank + '위</small><span class="saved-num ' + (c.down >= 12 ? "is-hot" : "is-safe") + '">최대 내리막 −' + fx(c.down) + '%</span><small>무릎 하중 ' + fx(c.ratio) + "배</small></div>";
      }).join("");
    }
  }
  document.addEventListener("click", function (ev) {
    var x = ev.target.closest && ev.target.closest("[data-unsave]");
    if (x) {
      ev.preventDefault(); ev.stopPropagation();
      var slug = x.getAttribute("data-unsave");
      saved = saved.filter(function (s) { return s !== slug; });
      writeList(KEY_SAVED, saved);
      refreshButtons(); renderSavedPage();
      toast("저장에서 뺐어요");
    }
  });
  if (document.body.classList.contains("page-saved")) renderSavedPage();

  refreshButtons();
})();
