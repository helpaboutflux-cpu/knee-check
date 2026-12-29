/* 무릎 괜찮아요? (KneeCheck) — client interactivity (progressive enhancement; every page works without JS). */
(function () {
  "use strict";
  var dataEl = document.getElementById("knee-data");
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var courses = DATA.courses || [];
  var bySlug = {};
  courses.forEach(function (c) { bySlug[c.slug] = c; });

  var KEY_SAVED = "kneecheck.saved.v1";
  var KEY_CMP = "kneecheck.compare.v1";

  function readList(key) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(v) ? v.filter(function (s) { return typeof s === "string" && bySlug[s]; }) : [];
    } catch (e) { return []; }
  }
  function writeList(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) { /* private mode */ }
  }
  var saved = readList(KEY_SAVED);
  var cmpList = readList(KEY_CMP);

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
  function riskClass(k) { return { very_high: "hot", high: "warm", care: "amber", low: "cool" }[k] || "ambient"; }

  /* ---------------------------------------------------------- toast */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("kc-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "kc-toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 2200);
  }

  /* --------------------------------------------- bookmark & compare state */
  function refreshBadges() {
    var badge = document.getElementById("cmp-count");
    if (badge) {
      badge.textContent = cmpList.length;
      badge.hidden = cmpList.length === 0;
    }
  }
  function refreshButtons() {
    document.querySelectorAll(".js-save").forEach(function (b) {
      var on = saved.indexOf(b.getAttribute("data-slug")) >= 0;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var span = b.querySelector("span");
      if (span) span.textContent = on ? "내 코스에 저장됨" : "내 코스에 저장";
    });
    document.querySelectorAll(".js-compare").forEach(function (b) {
      var on = cmpList.indexOf(b.getAttribute("data-slug")) >= 0;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var span = b.querySelector("span");
      if (span) span.textContent = on ? "비교에 담김" : "비교에 담기";
    });
    refreshBadges();
  }
  document.addEventListener("click", function (ev) {
    var sBtn = ev.target.closest && ev.target.closest(".js-save");
    if (sBtn) {
      ev.preventDefault();
      var slug = sBtn.getAttribute("data-slug");
      var i = saved.indexOf(slug);
      if (i >= 0) { saved.splice(i, 1); toast("내 코스에서 뺐어요"); }
      else { saved.push(slug); toast("내 코스에 저장했어요 · 나의 기록에서 확인"); }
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
  });

  /* ------------------------------------------------- home/courses filters */
  (function initFilters() {
    var grid = document.getElementById("course-grid");
    var chips = document.querySelectorAll(".filter-row .chip");
    if (!grid || !chips.length) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".course-card"));
    var initial = cards.slice();
    var status = document.getElementById("filter-status");
    function apply(mode) {
      chips.forEach(function (c) {
        var on = c.getAttribute("data-filter") === mode;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      var list = initial.slice();
      list.sort(function (a, b) { return Number(b.getAttribute("data-rev")) - Number(a.getAttribute("data-rev")); });
      if (mode === "all") list = initial.slice();
      else if (mode === "parents") list = initial.filter(function (c) { return Number(c.getAttribute("data-down")) <= 10; });
      else if (mode === "knee") list = initial.filter(function (c) { return Number(c.getAttribute("data-down")) >= 12; });
      else if (mode === "beginner") list = initial.filter(function (c) { return Number(c.getAttribute("data-ease")) >= 1; });
      else if (mode === "reversal") list = list.slice();
      grid.innerHTML = "";
      list.forEach(function (c) { grid.appendChild(c); });
      if (status) {
        var label = { all: "전체", parents: "부모님과 (최대 내리막 10% 이하)", knee: "무릎 조심 (최대 내리막 12% 이상)", beginner: "초보·가벼운 언급 있음", reversal: "반전 큰 순 (AI 완만 신호 + 실제 경사)" }[mode] || "";
        status.textContent = mode === "reversal" ? list.length + "개 코스 · " + label : list.length + "개 코스 · " + label;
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
    var W = 760, H = 300, pad = { l: 46, r: 22, t: 30, b: 30 };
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
    function onMove(ev) {
      if (!dragging) return;
      var cx = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
      show(idxFromClientX(cx));
    }
    svg.addEventListener("pointerdown", function (ev) { dragging = true; show(idxFromClientX(ev.clientX)); try { svg.setPointerCapture(ev.pointerId); } catch (e) {} });
    svg.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", function () { dragging = false; });
    svg.addEventListener("touchmove", function (ev) { if (ev.touches && ev.touches[0]) { show(idxFromClientX(ev.touches[0].clientX)); ev.preventDefault(); } }, { passive: false });
    range.addEventListener("input", function () { show(Number(range.value)); });
    show(0);
  })();

  /* ---------------------------------------- slope experience simulator */
  (function initExperience() {
    var svg = document.getElementById("exp-svg");
    if (!svg) return;
    var maxDown = Number(svg.getAttribute("data-max-down")) || 0;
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
      // hiker on the top plane
      var t = 0.6;
      var px = A.x + t * (C.x - A.x) + ox * 0.55;
      var py = A.y + t * (C.y - A.y) + oy * 0.55;
      elHiker.setAttribute("transform", "translate(" + px.toFixed(1) + "," + py.toFixed(1) + ") rotate(" + (-deg).toFixed(2) + ")");
      // angle arc at A
      if (pct >= 0.5) {
        var r = 84;
        var ex = A.x + r * Math.cos(th), ey = A.y - r * Math.sin(th);
        elArc.setAttribute("d", "M " + (A.x + r).toFixed(1) + " " + A.y.toFixed(1) + " A " + r + " " + r + " 0 0 0 " + ex.toFixed(1) + " " + ey.toFixed(1));
        elArc.style.opacity = "1";
        elAngleText.setAttribute("x", (A.x + (r + 22) * Math.cos(th / 2)).toFixed(1));
        elAngleText.setAttribute("y", (A.y - (r + 22) * Math.sin(th / 2) + 5).toFixed(1));
        elAngleText.textContent = "θ " + deg.toFixed(1) + "°";
        elAngleText.style.opacity = "1";
      } else {
        elArc.setAttribute("d", "");
        elArc.style.opacity = "0";
        elAngleText.style.opacity = "0";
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
    }
    function drawCalculator() {
      if (!weightRange) return;
      weight = Number(weightRange.value) || 70;
      var downRatio = kneeRatio(maxDown);
      var wv = document.getElementById("weight-val");
      if (wv) wv.textContent = weight + "kg";
      var flatKgf = document.getElementById("flat-kgf");
      var downKgf = document.getElementById("down-kgf");
      var barFlat = document.getElementById("bar-flat");
      var barDown = document.getElementById("bar-down");
      if (flatKgf) flatKgf.textContent = Math.round(weight * 1.2) + "kgf";
      if (downKgf) downKgf.textContent = Math.round(weight * downRatio) + "kgf";
      var scaleMax = Math.max(downRatio, 1.2);
      if (barFlat) barFlat.style.width = Math.max(4, (1.2 / scaleMax) * 100).toFixed(1) + "%";
      if (barDown) barDown.style.width = Math.max(4, (downRatio / scaleMax) * 100).toFixed(1) + "%";
      var tip = document.getElementById("calc-tip");
      if (tip) tip.textContent = walkGuide(maxDown);
    }

    range.addEventListener("input", function () { drawExperience(Number(range.value)); });
    document.querySelectorAll("[data-exp-preset]").forEach(function (b) {
      b.addEventListener("click", function () { drawExperience(Number(b.getAttribute("data-exp-preset"))); });
    });
    if (setMaxBtn) setMaxBtn.addEventListener("click", function () {
      var target = Math.min(35, maxDown);
      drawExperience(target);
      if (maxDown > 35 && sensorStatus) {
        sensorStatus.textContent = "이 코스의 최대 내리막은 " + fx(maxDown, 1) + "%로 체험관 상한(35%)을 넘어 35%로 맞췄어요.";
        sensorStatus.classList.remove("is-live");
      }
    });
    if (weightRange) weightRange.addEventListener("input", function () { drawCalculator(); drawExperience(pct); });

    // smartphone tilt sensor (DeviceOrientationEvent) with graceful fallback
    var sensorOn = false, sensorGot = false, sensorTimer = null;
    function onOrient(ev) {
      var g = typeof ev.gamma === "number" ? ev.gamma : (typeof ev.beta === "number" ? ev.beta : null);
      if (g === null) return;
      sensorGot = true;
      var tilt = Math.min(35, Math.max(0, Math.abs(g)));
      drawExperience(tilt);
      if (sensorStatus) {
        sensorStatus.classList.add("is-live");
        sensorStatus.textContent = "기울기 센서 연결됨 — 폰을 좌우로 기울여 보세요. 지금 " + (Math.round(tilt * 10) / 10) + "% (" + angleOf(tilt).toFixed(1) + "°)";
      }
    }
    function stopSensor() {
      sensorOn = false;
      window.removeEventListener("deviceorientation", onOrient);
      if (sensorBtn) sensorBtn.classList.remove("is-on");
    }
    if (sensorBtn) sensorBtn.addEventListener("click", function () {
      if (sensorOn) { stopSensor(); if (sensorStatus) { sensorStatus.classList.remove("is-live"); sensorStatus.textContent = "센서 체험을 멈췄어요. 슬라이더로 계속 체험할 수 있습니다."; } return; }
      if (typeof window.DeviceOrientationEvent === "undefined") {
        if (sensorStatus) sensorStatus.textContent = "이 기기·브라우저에서는 기울기 센서를 지원하지 않아요. 슬라이더로 그대로 체험해 주세요.";
        return;
      }
      function attach() {
        sensorOn = true; sensorGot = false;
        if (sensorBtn) sensorBtn.classList.add("is-on");
        window.addEventListener("deviceorientation", onOrient);
        if (sensorStatus) { sensorStatus.classList.remove("is-live"); sensorStatus.textContent = "기울기 센서를 켜는 중… 폰을 좌우로 기울여 보세요."; }
        clearTimeout(sensorTimer);
        sensorTimer = setTimeout(function () {
          if (sensorOn && !sensorGot) {
            stopSensor();
            if (sensorStatus) sensorStatus.textContent = "이 기기에서는 기울기 센서 값을 받을 수 없어요. 슬라이더로 체험해 주세요.";
          }
        }, 1800);
      }
      var DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === "function") {
        DOE.requestPermission().then(function (state) {
          if (state === "granted") attach();
          else if (sensorStatus) sensorStatus.textContent = "기울기 센서 권한이 거부됐어요. 슬라이더로 체험해 주세요.";
        }).catch(function () {
          if (sensorStatus) sensorStatus.textContent = "기울기 센서 권한을 요청할 수 없어요. 슬라이더로 체험해 주세요.";
        });
      } else {
        attach();
      }
    });

    drawExperience(Math.min(35, maxDown));
    drawCalculator();
  })();

  /* ------------------------------------------------- compare page (live) */
  function cmpOverlay(list) {
    var W = 760, H = 300, pad = { l: 46, r: 18, t: 22, b: 32 };
    var colors = ["#1E3A2F", "#C85A32", "#4D7C5F"];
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
      return '<line x1="' + gx + '" x2="' + gx + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '" stroke="#E3D9C8" stroke-dasharray="2 4"/><text x="' + gx + '" y="' + (H - 9) + '" text-anchor="' + (f === 0 ? "start" : f === 1 ? "end" : "middle") + '" class="ax">' + Math.round(f * 100) + '%</text>';
    }).join("");
    var legend = list.map(function (c, idx) { return '<span class="ov-lg"><i style="background:' + colors[idx % 3] + '"></i>' + esc(c.short) + "</span>"; }).join("");
    return '<div class="overlay-chart"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="선택한 코스들의 상대 고도 단면 겹쳐 보기">' + grid +
      '<text x="' + (pad.l - 8) + '" y="' + (pad.t + 8) + '" text-anchor="end" class="ax">고도</text><text x="' + (pad.l - 8) + '" y="' + (H - pad.b) + '" text-anchor="end" class="ax">출발</text>' + paths +
      '</svg><div class="ov-legend">' + legend + '<span class="ov-note">가로축 = 코스 거리 비율(0~100%), 세로축 = 출발점 기준 상승 고도(최대 ' + Math.round(maxGain) + "m)</span></div></div>";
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
      ["AI 완만 신호", function (c) { return c.ease ? c.ease + "개" : "없음"; }],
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
    var live = document.getElementById("compare-live");
    if (!live) return;
    if (list.length < 2) {
      live.innerHTML = '<div class="panel"><p class="saved-empty">비교하려면 코스를 2곳 이상 골라 주세요. (최대 3곳)</p></div>';
      return;
    }
    var sorted = list.slice().sort(function (a, b) { return a.down - b.down; });
    var easiest = sorted[0], hardest = sorted[sorted.length - 1];
    var summary = '<p class="cmp-summary">이 중 <strong>' + esc(easiest.name) + "</strong>의 최대 내리막이 <strong>−" + fx(easiest.down) + "%</strong>로 가장 완만하고, <strong>" + esc(hardest.name) + "</strong>은 <strong>−" + fx(hardest.down) + "%</strong>(" + fx(angleOf(hardest.down)) + "°)로 가장 가파릅니다. 무릎 하중 차이는 <strong>" + fx(hardest.ratio / easiest.ratio) + "배</strong>입니다.</p>";
    var cards = '<div class="panel cmp-card-panel"><div class="cmp-cards">' + list.map(function (c) {
      return '<a class="cmp-card" href="/course/' + encodeURIComponent(c.slug) + '"><span class="cmp-region">' + esc(c.region) + "</span><strong>" + esc(c.name) + '</strong><span class="cmp-num ' + (c.down >= 12 ? "is-hot" : "is-cool") + '">−' + fx(c.down) + '%</span><span class="cmp-ratio">무릎 하중 ' + fx(c.ratio) + "배 · " + etaText(c.rt) + "</span></a>";
    }).join("") + "</div></div>";
    var chart = '<div class="panel cmp-chart-panel"><div class="panel-head"><div><p class="eyebrow">고도 단면 겹쳐 보기</p><h2>출발점 기준 상승 고도</h2></div></div>' + cmpOverlay(list) + "</div>";
    live.innerHTML = summary + chart + cards + cmpTable(list);
    var share = document.getElementById("cmp-share-url");
    if (share) share.textContent = (DATA.meta.base || location.origin) + "/compare?c=" + list.map(function (c) { return c.slug; }).join(",");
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
    }
    function sync() {
      boxes.forEach(function (b) {
        var on = b.checked;
        b.parentElement.classList.toggle("is-on", on);
      });
      var cnt = document.getElementById("cmp-pick-count");
      if (cnt) cnt.textContent = selected.length + "/3 선택";
      cmpRender(selected.map(function (s) { return bySlug[s]; }).filter(Boolean));
      var share = document.getElementById("cmp-share-url");
      if (share && selected.length >= 2) share.textContent = (DATA.meta.base || location.origin) + "/compare?c=" + selected.join(",");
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
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "복사됨"; toast("비교 링크를 복사했어요"); setTimeout(function () { copy.textContent = "링크 복사"; }, 1800); },
          function () { toast("복사에 실패했어요 — 주소를 길게 눌러 복사해 주세요"); });
      } else { toast("이 브라우저에서는 자동 복사를 지원하지 않아요"); }
    });
    if (!hasParam && cmpList.length >= 2) sync();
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
      if (!saved.length) listEl.innerHTML = '<p class="saved-empty">아직 저장한 코스가 없습니다. <a href="/courses">코스 목록</a>에서 카드의 북마크 아이콘을 눌러 담아 보세요.</p>';
      else listEl.innerHTML = saved.map(function (s) {
        var c = bySlug[s];
        return '<a class="saved-item" href="/course/' + encodeURIComponent(c.slug) + '"><strong>' + esc(c.name) + "</strong><small>" + esc(c.region) + " · " + (c.oneway ? "편도" : "왕복") + " " + fx(c.dist * (c.oneway ? 1 : 2)) + 'km</small><span class="saved-num ' + (c.down >= 12 ? "is-hot" : "is-cool") + '">최대 내리막 −' + fx(c.down) + '%</span><small>무릎 하중 ' + fx(c.ratio) + "배 · " + esc(c.risk.label) + '</small><button type="button" class="saved-x" data-unsave="' + esc(c.slug) + '" aria-label="저장 취소">×</button></a>';
      }).join("");
    }
    if (cmpEl) {
      if (!cmpList.length) cmpEl.innerHTML = '<p class="saved-empty">비교에 담은 코스가 없습니다. 카드의 비교 아이콘을 누르면 여기에 모입니다.</p>';
      else cmpEl.innerHTML = cmpList.map(function (s) {
        var c = bySlug[s];
        return '<a class="saved-item" href="/course/' + encodeURIComponent(c.slug) + '"><strong>' + esc(c.name) + "</strong><small>" + esc(c.region) + " · " + c.rank + '위</small><span class="saved-num ' + (c.down >= 12 ? "is-hot" : "is-cool") + '">최대 내리막 −' + fx(c.down) + '%</span><small>무릎 하중 ' + fx(c.ratio) + "배</small></a>";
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
      toast("내 코스에서 뺐어요");
    }
  });
  if (document.body.classList.contains("page-saved")) renderSavedPage();

  refreshButtons();
})();
