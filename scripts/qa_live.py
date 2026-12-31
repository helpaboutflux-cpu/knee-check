#!/usr/bin/env python3
"""Slope (슬로프) v1.2.2 — live QA on the deployed URL.

Covers: HTTP/SSR checks for every route + all 52 course pages, secret-leak scan, emoji scan,
Playwright desktop (1440×900) + mobile (390×844) checks: console errors, failed requests,
horizontal overflow, broken images, filters, bookmark, share, compare, profile scrubber,
experience simulator, weight calculator, match filter, 내 레벨 flow (select → level → reload persists → home/course/match personalization),
weather exclusion toggle — and saves screenshots to qa-shots/slope-*.png and qa-shots/slope-v12-*.png.

Usage: python3 scripts/qa_live.py
"""
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get("QA_BASE", "https://knee-check.helpaboutflux.workers.dev").rstrip("/")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "qa-shots")
os.makedirs(OUT, exist_ok=True)
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")

results = []


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:220]})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""), flush=True)


def fetch(path, timeout=30):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "Slope-QA/1.2", "Accept": "*/*", "Cache-Control": "no-cache"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), dict(e.headers)


def main():
    # ------------------------------------------------------------- HTTP / SSR
    st, home, _ = fetch("/")
    check("GET / 200", st == 200, st)
    check("home brand + headline", "AI가 가볍다고 한 산," in home and "실제 내리막 각도는?" in home and "Slope" in home)
    check("home week + genrank link + live badge", "2026-53 주" in home and "genrank.com" in home and "주간 실측 · API v2" in home)
    n_home_ent = len(re.findall(r'href="https://www\.genrank\.com/ko-kr/e/', home))
    n_home_q = len(re.findall(r'href="https://www\.genrank\.com/ko-kr/q/', home))
    check("home exposes individual GenRank entity links (≥52) + question links (≥5) + category link in first HTML", n_home_ent >= 52 and n_home_q >= 5 and "https://www.genrank.com/ko-kr/c/places-travel-mountains" in home, (n_home_ent, n_home_q))
    check("home hero: moment line + next-action flow + revisit reason visible", all(x in home for x in ["오늘 내 무릎·날씨로 갈 수 있는 산", "다음 행동", "재방문:", "다녀왔어요", "#wx-excluded"]))
    check("home course cards show measurement week next to GenRank rank", home.count('ccard-week') >= 52 and "2026-53 주" in home)
    check("home JSON-LD WebApplication + ItemList", '"@type":"WebApplication"' in home and '"@type":"ItemList"' in home)
    # ---- v1.2.2: hero contrast block, short lead, immediate actions, revisit chips
    check("v1.2.2 home hero: AI 평가 vs 실제 경사 block in first HTML (real AI quote + −34.2% ×7.4배 + GenRank 근거)", 'class="ai-vs ai-vs-hero"' in home and "AI 평가 vs 실제 경사" in home and "쉬움" in home and "−34.2%" in home and "×7.4배" in home and 'class="ai-vs-ev"' in home, home.count('ai-vs'))
    check("v1.2.2 home hero: immediate actions 추천 코스 보기(#courses) + 내 무릎 맞춤(/match)", 'href="#courses">추천 코스 보기<' in home and 'href="/match">내 무릎 맞춤<' in home)
    check("v1.2.2 home hero: one-line revisit chips (날씨 30분 갱신 · GenRank 주간 변동 · 측정 주)", 'id="hero-revisit"' in home and "날씨 30분 갱신" in home and "GenRank 주간 변동" in home and home.count('class="revisit-chip"') == 3)
    check("v1.2.2 home cards: 52 AI 평가 vs 실제 경사 blocks with quote + measured numbers + GenRank 근거", home.count('class="ai-vs"') >= 52 and home.count('class="ai-vs-q"') >= 52 and home.count('class="ai-vs-ev"') >= 52 and home.count('class="ai-vs-real"') >= 52, home.count('class="ai-vs"'))
    m_live = re.search(r'<section[^>]+id="genrank-live"[^>]+data-live="([^"]+)"', home)
    live_src = m_live.group(1) if m_live else ""
    live_block = home[home.find('id="genrank-live"'):home.find('id="genrank-live"') + 8000] if m_live else ""
    check("v1.2.2 home live band uses the runtime GenRank API v2 response (live/cache/memory, 5 rows, measured slope next to AI rank)", live_src in ("live", "cache", "memory") and live_block.count('class="live-row"') == 5 and "실시간 GenRank AI 추천 TOP 5 vs 실제 경사" in live_block and "실측 최대" in live_block and "genrank-live-v1" in live_block and "주간 Cron" in live_block, live_src)
    check("v1.2.2 home live band row 1 matches 설악산 to its measured course with GenRank 근거 link", 'data-name="설악산"' in live_block and "−61.4%" in live_block and "/course/seoraksan-gwongeumseong" in live_block)
    check("home no fake placeholders", all(x not in home for x in ["김등산", "2024.10.12", "시작하기", "무릎 괜찮아요"]))
    check("home meta description + canonical + og:image", 'name="description"' in home and 'rel="canonical"' in home and 'property="og:image"' in home)
    check("home no emoji", not EMOJI.search(re.sub(r"<script[\s\S]*?</script>", "", home)))
    check("home 내 레벨 card + 비·젖은 길 제외 toggle + weather note", "level-card" in home and "다녀온 산을 고르면 내 레벨이 정해져요" in home and 'id="wx-toggle"' in home and "Open-Meteo" in home)
    # nav order: 내 레벨 first … 경사 체험관 LAST
    nav = re.search(r'<nav class="main-nav"[\s\S]*?</nav>', home).group(0)
    nav_labels = [m.strip() for m in re.findall(r'class="nav-link[^"]*"[^>]*>([^<]+)', nav)]
    check("nav order = 내 레벨 · 코스 탐색 · 내 무릎 맞춤 · 비교 · 경사 체험관 (경사 체험관 last)", nav_labels == ["내 레벨", "코스 탐색", "내 무릎 맞춤", "비교", "경사 체험관"], nav_labels)

    st, lvl, _ = fetch("/level")
    check("GET /level 200 (52 picker items, Lv rules, weather toggle)", st == 200 and lvl.count('class="lv-item"') == 52 and "다녀온 산 고르기" in lvl and "급경사 마스터" in lvl and 'id="level-wx-toggle"' in lvl)

    st, courses_html, _ = fetch("/courses")
    n_ccard = len(re.findall(r'<article class="ccard[^"]*"', courses_html))
    check("GET /courses 200 (52 cards)", st == 200 and n_ccard == 52, n_ccard)
    n_c_ent = len(re.findall(r'href="https://www\.genrank\.com/ko-kr/e/', courses_html))
    n_c_q = len(re.findall(r'href="https://www\.genrank\.com/ko-kr/q/', courses_html))
    check("/courses SSR exposes 52 GenRank entity links + question links + source line", n_c_ent >= 52 and n_c_q >= 5 and "src-line" in courses_html, (n_c_ent, n_c_q))
    check("v1.2.2 /courses: every card has the AI 평가 vs 실제 경사 block + GenRank 근거 link", courses_html.count('class="ai-vs"') == 52 and courses_html.count('class="ai-vs-ev"') == 52 and courses_html.count('class="ai-vs-q"') == 52, courses_html.count('class="ai-vs"'))
    check("/courses does NOT hide weather-excluded cards via CSS-only rule (no #courses wrapper)", 'id="courses"' not in courses_html)
    st, cq, _ = fetch("/courses?q=" + urllib.parse.quote("인왕산"))
    check("/courses?q=인왕산 filters SSR", st == 200 and "인왕산 성곽 코스" in cq and 'data-slug="achasan"' not in cq)
    st, cq2, _ = fetch("/courses?q=" + urllib.parse.quote("없는산이름"))
    check("/courses?q=없음 empty state", st == 200 and "찾지 못했어요" in cq2)

    st, mhtml, _ = fetch("/match")
    check("GET /match 200 (SSR filter + results)", st == 200 and "내 무릎 맞춤 필터" in mhtml and "갈 만한 코스" in mhtml and "피하는 게 좋아요" in mhtml)
    st, ehtml, _ = fetch("/experience?c=inwangsan")
    check("GET /experience 200", st == 200 and "경사 체험 시뮬레이터" in ehtml and "34.2%" in ehtml)
    st, cmp_html, _ = fetch("/compare?c=inwangsan,achasan")
    check("GET /compare 200", st == 200 and "고도 단면 겹쳐 보기" in cmp_html and "최대 내리막 경사" in cmp_html)
    check("/compare SSR exposes individual GenRank entity links + question links + measurement week", cmp_html.count("https://www.genrank.com/ko-kr/e/") >= 2 and "https://www.genrank.com/ko-kr/q/" in cmp_html and "2026-53 주" in cmp_html)
    st, meth, _ = fetch("/methodology")
    check("GET /methodology 200 + API paths", st == 200 and "/api/genrank/live" in meth and "/v2/runs?language=ko" in meth and "Cron" in meth)
    st, saved, _ = fetch("/saved")
    check("GET /saved 200", st == 200 and "저장한 코스" in saved)
    st, robots, _ = fetch("/robots.txt")
    check("GET /robots.txt 200", st == 200 and "Sitemap:" in robots)
    st, sm, _ = fetch("/sitemap.xml")
    check("GET /sitemap.xml 200 (60 urls incl. /level)", st == 200 and sm.count("<loc>") == 8 + 52 and "/level" in sm, sm.count("<loc>"))
    st, nf, _ = fetch("/no-such-page-xyz")
    check("GET unknown 404", st == 404)

    # API
    st, health_raw, _ = fetch("/api/health")
    h = json.loads(health_raw) if st == 200 else {}
    check("GET /api/health 200 slope 1.2.2 · 52 courses · key configured", st == 200 and h.get("app") == "slope" and h.get("version") == "1.2.2" and h.get("courses") == 52 and h.get("api_key_configured") is True, h)
    check("/api/health exposes last_cron_check field", "last_cron_check" in h)
    st, fr, _ = fetch("/api/freshness")
    fj = json.loads(fr) if st == 200 else {}
    check("GET /api/freshness 200 live/ok", st == 200 and fj.get("configured") is True and fj.get("ok") is True and fj.get("source") in ("live", "cache", "memory"), fj)
    st, runs_raw, _ = fetch("/api/genrank/runs")
    rj = json.loads(runs_raw) if st == 200 else {}
    check("GET /api/genrank/runs 200 live (runtime GenRank API v2 call)", st == 200 and rj.get("ok") is True and rj.get("source") == "live" and rj.get("latest_week_start") == "2026-12-27", rj)
    st, live_raw, _ = fetch("/api/genrank/live")
    lj = json.loads(live_raw) if st == 200 else {}
    check("GET /api/genrank/live 200 live top 5 rankings", st == 200 and lj.get("ok") is True and len(lj.get("rankings") or []) == 5 and lj.get("week_start") == "2026-12-27", lj)
    st, apic, _ = fetch("/api/courses")
    apij = json.loads(apic) if st == 200 else {}
    api_courses = apij.get("courses", [])
    check("GET /api/courses 200 (52)", st == 200 and len(api_courses) == 52, len(api_courses))
    st, wx_raw, _ = fetch("/api/weather")
    wxj = json.loads(wx_raw) if st == 200 else {}
    wx_courses = wxj.get("courses") or {}
    wx_ok = (st == 200 and wxj.get("ok") is True and wxj.get("available") is True and wxj.get("count") == 52
             and isinstance(wxj.get("excluded_count"), int) and 0 <= wxj["excluded_count"] <= 52
             and all(wx_courses.get(c["slug"], {}).get("status") in ("clear", "wet_now", "wet_recent") for c in api_courses)
             and wxj.get("rules", {}).get("wetRecent48Mm") == 2.0)
    check("GET /api/weather 200 — Open-Meteo live · 52 courses · statuses clear/wet_now/wet_recent", wx_ok, {k: wxj.get(k) for k in ["available", "source", "weather_source", "count", "excluded_count", "at_label"]})
    check("/api/weather exposes slow flag + message field (null when available)", "slow" in wxj and "message" in wxj and (wxj.get("available") is True or bool(wxj.get("message"))), {k: wxj.get(k) for k in ["slow", "message"]})
    wet_slugs = [c["slug"] for c in api_courses if wx_courses.get(c["slug"], {}).get("excluded")]
    for sl in wet_slugs:
        w = wx_courses[sl]
        check(f"weather excluded {sl}: real reason present", bool(w.get("reason")) and w.get("status") in ("wet_now", "wet_recent"), w.get("reason"))

    # secret leak scan
    secret_vals = [v for k, v in os.environ.items() if k == "GENRANK_API_KEY" and v and len(v) > 8]
    leaked = [p for p in ["/api/health", "/api/freshness", "/api/genrank/runs", "/api/genrank/live", "/api/courses", "/"] if any(v in fetch(p)[1] for v in secret_vals)]
    check("no GENRANK_API_KEY value leaked in API/HTML responses", not leaked, leaked)

    # all course pages (+ v1.2.2 unique title / description / og:image per slug)
    all_ok, bad = True, []
    titles, descs, ogs = {}, {}, {}
    for c in api_courses:
        s, html, _ = fetch("/course/" + urllib.parse.quote(c["slug"]))
        ok = (s == 200 and c["name"] in html and "최대 내리막" in html and "genrank.com" in html and "실측 지형 데이터" in html
              and "2026-53 주" in html and '"@type":"TouristAttraction"' in html and 'rel="canonical"' in html
              and f"/og/course-{c['slug']}.png" in html and "경사 체험관" in html and "주간 실측 · API v2" in html
              and 'id="ai-vs-real"' in html and "AI 평가" in html and "GenRank 근거" in html)
        if not ok:
            all_ok = False
            bad.append((c["slug"], s))
        tm = re.search(r"<title>([^<]+)</title>", html)
        dm = re.search(r'<meta name="description" content="([^"]+)">', html)
        om = re.search(r'<meta property="og:image" content="([^"]+)">', html)
        titles[c["slug"]] = tm.group(1) if tm else ""
        descs[c["slug"]] = dm.group(1) if dm else ""
        ogs[c["slug"]] = om.group(1) if om else ""
    check("all 52 /course/:slug 200 + SSR content + AI 대조 panel + JSON-LD + og:image + genrank link", all_ok, bad[:5])
    check("v1.2.2 all 52 /course/:slug have unique <title>, description and og:image", len(set(titles.values())) == 52 and len(set(descs.values())) == 52 and len(set(ogs.values())) == 52 and all(ogs[c["slug"]].endswith(f"/og/course-{c['slug']}.png") for c in api_courses), (len(set(titles.values())), len(set(descs.values())), len(set(ogs.values()))))
    check("v1.2.2 sitemap.xml lists all 52 individual /course/{slug} URLs", all(f"<loc>{BASE}/course/{c['slug']}</loc>" in sm for c in api_courses), sm.count("/course/"))

    # assets
    bad_assets = []
    for a in ["/styles.css", "/app.js", "/favicon.svg", "/assets/hero.webp", "/assets/detail.webp", "/assets/match.webp", "/og/home.png", "/vendor/fonts/PretendardVariable.woff2"]:
        s, body, hdr = fetch(a)
        if s != 200 or len(body) < 50:
            bad_assets.append((a, s))
    check("static assets 200 (css/js/favicon/assets/og/font)", not bad_assets, bad_assets)

    # ------------------------------------------------------------- Playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
        errors = []

        def new_ctx(viewport, dsf=1, mobile=False):
            ctx = browser.new_context(viewport=viewport, device_scale_factor=dsf, locale="ko-KR", is_mobile=mobile, has_touch=mobile)
            return ctx

        def watch(page, tag):
            page.on("console", lambda m: errors.append(f"{tag} console.{m.type}: {m.text[:160]}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(f"{tag} pageerror: {str(e)[:160]}"))
            page.on("requestfailed", lambda r: errors.append(f"{tag} reqfailed: {r.url[:120]} {r.failure}"))

        def audit(page, tag, url, shot=None, scroll_to=None, full=False):
            watch(page, tag)
            resp = page.goto(BASE + url, wait_until="networkidle")
            page.wait_for_timeout(250)
            ok_status = resp is not None and resp.status < 400
            broken = page.evaluate("() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'))")
            overflow = page.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
            has_ov = overflow["sw"] > overflow["iw"] + 1
            check(f"{tag} {url} HTTP <400 · no broken images · no horizontal overflow", ok_status and not broken and not has_ov, {"broken": broken[:3], "overflow": overflow if has_ov else None})
            if scroll_to:
                page.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({block:'start'}); }", scroll_to)
                page.wait_for_timeout(350)
            if shot:
                page.screenshot(path=os.path.join(OUT, shot), full_page=full)
            return page

        # ---------------- desktop 1440×900
        ctx = new_ctx({"width": 1440, "height": 900}, 1)
        page = ctx.new_page()
        audit(page, "D", "/", shot="slope-home-desktop.png")
        # filter chip interaction
        n_all = page.locator("#course-grid .ccard").count()
        page.click('.chip[data-filter="safe"]')
        page.wait_for_timeout(150)
        n_safe = page.locator("#course-grid .ccard").count()
        st_text = page.inner_text("#filter-status")
        check("home chip '무릎 안전' filters cards", n_all == 52 and 0 < n_safe < 52 and "무릎 안전" in st_text, (n_all, n_safe, st_text))
        page.click('.chip[data-filter="all"]')
        page.wait_for_timeout(100)
        page.evaluate("() => document.querySelector('#courses').scrollIntoView({block:'start'})")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, "slope-home-cards.png"))
        page.evaluate("() => document.querySelector('.match-band').scrollIntoView({block:'center'})")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-home-match-band.png"))

        audit(page, "D", "/courses", shot="slope-courses-desktop.png")
        # v1.2.1: client-side chip filter empty state (search narrows to 인왕산 → 무릎 안전 chip yields 0)
        page.goto(BASE + "/courses?q=" + urllib.parse.quote("인왕산"), wait_until="networkidle"); page.wait_for_timeout(250)
        page.click('.chip[data-filter="safe"]'); page.wait_for_timeout(150)
        check("v1.2.1 courses client chip filter empty → #filter-empty message visible", page.locator("#filter-empty").is_visible() and "없어요" in page.inner_text("#filter-empty"), page.inner_text("#filter-empty") if page.locator("#filter-empty").count() else "missing")
        page.screenshot(path=os.path.join(OUT, "slope-v121-filter-empty.png"))
        page.goto(BASE + "/courses", wait_until="networkidle"); page.wait_for_timeout(200)
        gr_href = page.locator("#course-grid .ccard .ccard-rank a").first.get_attribute("href")
        check("v1.2.1 courses card rank links to real genrank.com entity page", bool(gr_href) and gr_href.startswith("https://www.genrank.com/ko-kr/e/"), gr_href)
        p2 = audit(page, "D", "/course/inwangsan", shot="slope-course-desktop.png")
        # profile scrubber
        before = page.inner_text("#pf-km")
        page.evaluate("() => { const r = document.getElementById('pf-range'); r.value = 9; r.dispatchEvent(new Event('input', {bubbles:true})); }")
        page.wait_for_timeout(100)
        after = page.inner_text("#pf-km"); slope_txt = page.inner_text("#pf-slope"); ratio_txt = page.inner_text("#pf-ratio")
        check("profile scrubber updates readout", before != after and after.endswith("km") and "%" in slope_txt and "배" in ratio_txt, (before, after, slope_txt, ratio_txt))
        # bookmark + compare toggles
        page.click(".js-save")
        page.wait_for_timeout(100)
        check("bookmark button toggles aria-pressed", page.get_attribute(".js-save", "aria-pressed") == "true")
        page.click(".js-compare")
        page.wait_for_timeout(100)
        check("compare button toggles + header badge shows 1", page.get_attribute(".js-compare", "aria-pressed") == "true" and page.inner_text("#cmp-count") == "1")
        # experience simulator
        page.evaluate("() => document.querySelector('#experience').scrollIntoView({block:'start'})")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, "slope-course-experience.png"))
        page.click('[data-exp-preset="20"]')
        page.wait_for_timeout(150)
        check("experience preset 20% updates pct + readout", page.inner_text("#exp-pct") == "20%" and page.inner_text("#exp-load") != "", page.inner_text("#exp-pct"))
        page.evaluate("() => { const r = document.getElementById('weight-range'); r.value = 90; r.dispatchEvent(new Event('input', {bubbles:true})); }")
        page.wait_for_timeout(100)
        kgf90 = page.inner_text("#down-kgf")
        check("weight calculator updates 90kg load", kgf90.endswith("kgf") and kgf90 != "", kgf90)
        page.click("#exp-set-max")
        page.wait_for_timeout(100)
        check("experience set-max sets 34.2%", page.inner_text("#exp-pct") == "34.2%", page.inner_text("#exp-pct"))
        page.screenshot(path=os.path.join(OUT, "slope-course-side.png")) if False else None

        audit(page, "D", "/match", shot="slope-match-desktop.png")
        page.click('[data-match-knee="ok"]')
        page.click('[data-match-time="any"]')
        page.click('[data-match-who="solo"]')
        page.click("#match-go")
        page.wait_for_timeout(200)
        sum_ok = page.inner_text("#match-summary")
        good_cnt = page.locator("#match-good-list .mcard").count()
        bad_cnt = page.locator("#match-bad-list .mcard").count()
        check("match filter re-classifies on change", "조건에 맞는 코스" in sum_ok and good_cnt > 0 and bad_cnt > 0, (sum_ok, good_cnt, bad_cnt))
        page.screenshot(path=os.path.join(OUT, "slope-match-desktop-result.png"))

        audit(page, "D", "/experience", shot="slope-experience-desktop.png")
        audit(page, "D", "/methodology", shot="slope-methodology-desktop.png")
        ctx.close()

        # ---------------- compare with two courses from saved compare list
        ctx = new_ctx({"width": 1440, "height": 900}, 1)
        page = ctx.new_page()
        watch(page, "D-cmp")
        page.goto(BASE + "/compare?c=inwangsan,achasan", wait_until="networkidle")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-compare-desktop.png"))
        check("compare table renders 2 columns", page.locator(".cmp-table thead th").count() == 3 and page.locator(".cmp-card").count() == 2)
        page.goto(BASE + "/compare", wait_until="networkidle")
        page.click(".js-cmp-pick >> nth=0")
        page.click(".js-cmp-pick >> nth=1")
        page.wait_for_timeout(200)
        check("compare picker client re-render", page.locator(".cmp-table").count() == 1 and page.inner_text("#cmp-pick-count") == "2/3 선택", page.inner_text("#cmp-pick-count"))
        ctx.close()

        # ---------------- mobile 390×844 DSF2
        ctx = new_ctx({"width": 390, "height": 844}, 2, mobile=True)
        page = ctx.new_page()
        audit(page, "M", "/", shot="slope-home-mobile.png")
        # mobile menu
        page.click("#menu-btn")
        page.wait_for_timeout(150)
        check("mobile menu opens nav", page.locator("#main-nav.is-open").count() == 1 and page.locator("#main-nav .nav-link").first.is_visible())
        page.screenshot(path=os.path.join(OUT, "slope-home-mobile-menu.png"))
        page.click("#menu-btn")
        page.evaluate("() => document.querySelector('#courses').scrollIntoView({block:'start'})")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-home-mobile-cards.png"))
        audit(page, "M", "/courses", shot="slope-courses-mobile.png")
        audit(page, "M", "/course/inwangsan", shot="slope-course-mobile.png")
        page.evaluate("() => document.querySelector('#experience').scrollIntoView({block:'start'})")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-course-mobile-exp.png"))
        audit(page, "M", "/match", shot="slope-match-mobile.png")
        page.evaluate("() => document.querySelector('.match-good').scrollIntoView({block:'start'})")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-match-mobile-result.png"))
        audit(page, "M", "/experience", shot="slope-experience-mobile.png")
        ctx.close()

        # ---------------- v1.2.0: 내 레벨 personalization + weather exclusion (desktop, fresh profile)
        ctx = new_ctx({"width": 1440, "height": 900}, 1)
        page = ctx.new_page()
        watch(page, "V12")
        page.goto(BASE + "/level", wait_until="networkidle")
        page.wait_for_timeout(300)
        check("v12 /level starts at Lv.1 산책 입문 (empty profile)", page.inner_text("#level-n") == "Lv.1" and page.inner_text("#level-name") == "산책 입문")
        # pick three real visited courses: 인왕산(34.2%) · 관악산(32.8%) · 아차산(18.1%)
        for sl in ["inwangsan", "gwanaksan", "achasan"]:
            page.click(f'.lv-item[data-slug="{sl}"] .lv-ref')
            page.wait_for_timeout(120)
        lvl_n = page.inner_text("#level-n"); lvl_name = page.inner_text("#level-name")
        check("v12 selecting 3 visited courses raises level to Lv.4 바위길 숙련", lvl_n == "Lv.4" and lvl_name == "바위길 숙련", (lvl_n, lvl_name, page.inner_text("#level-summary")))
        check("v12 level metrics show real measured max downhill 34.2% + 3 courses", page.inner_text("#lm-count") == "3곳" and page.inner_text("#lm-down") == "−34.2%", (page.inner_text("#lm-count"), page.inner_text("#lm-down")))
        check("v12 selected items show 3-step knee reaction (보통 default)", page.locator('.lv-item[data-slug="inwangsan"] .lv-feel').is_visible() and page.locator('.lv-item[data-slug="inwangsan"] .lv-feel-btn.is-active').inner_text() == "보통")
        check("v12 level recommendation list renders for Lv.4", page.locator("#level-rec-grid .ccard").count() > 0 and "Lv.4" in page.inner_text("#level-rec-title"), page.locator("#level-rec-grid .ccard").count())
        page.screenshot(path=os.path.join(OUT, "slope-v12-level.png"))
        # persist across reload
        page.reload(wait_until="networkidle"); page.wait_for_timeout(300)
        check("v12 level + visited courses persist after reload (localStorage slope.profile.v1)", page.inner_text("#level-n") == "Lv.4" and page.locator("#lv-list .lv-item.is-selected").count() == 3 and page.evaluate("() => !!localStorage.getItem('slope.profile.v1')"))
        # knee reaction '무릎 시큰' on all three → cap lowered one step Lv.3
        for sl in ["inwangsan", "gwanaksan", "achasan"]:
            page.click(f'.lv-item[data-slug="{sl}"] .lv-feel-btn[data-feel="sting"]')
            page.wait_for_timeout(80)
        check("v12 무릎 시큰 반응 → level stays Lv.4 but cap lowered to Lv.3 with notice", page.inner_text("#level-n") == "Lv.4" and page.locator("#level-cap").is_visible() and "Lv.3" in page.inner_text("#level-cap"), page.inner_text("#level-cap"))
        for sl in ["inwangsan", "gwanaksan", "achasan"]:
            page.click(f'.lv-item[data-slug="{sl}"] .lv-feel-btn[data-feel="normal"]')
            page.wait_for_timeout(80)
        # home personalization
        page.goto(BASE + "/", wait_until="networkidle"); page.wait_for_timeout(350)
        check("v12 home level card shows 내 레벨 Lv.4", page.get_attribute("#level-card", "data-state") == "set" and "Lv.4" in page.inner_text("#level-card"))
        check("v12 home shows '내 레벨에 딱 맞는 산' section with matched cards", page.locator("#level-rec-section").is_visible() and page.locator("#level-rec-grid .ccard").count() > 0 and "Lv.4" in page.inner_text("#level-rec-title"))
        check("v12 home course cards show inline level status (다녀옴 / 딱 맞음 / 무릎 주의 / 아직 도전적)", page.locator('#course-grid .ccard[data-slug="inwangsan"] .ccard-lv').inner_text() == "다녀옴" and page.locator("#course-grid .ccard .ccard-lv").count() >= 40)
        check("v12 home cards show one inline weather status (건조 / 비 예보 / 최근 비)", page.locator('#course-grid .ccard[data-slug="inwangsan"] .ccard-wx').count() == 1)
        page.screenshot(path=os.path.join(OUT, "slope-v12-home.png"))
        # weather exclusion toggle (default ON)
        wet_now = page.locator("#course-grid .ccard.is-wx-out").count()
        shown_all = page.evaluate("() => Array.from(document.querySelectorAll('#course-grid .ccard')).filter(c => getComputedStyle(c).display !== 'none').length")
        check("v12 home weather toggle default ON → wet courses hidden from recommendations", page.get_attribute("#wx-toggle", "aria-pressed") == "true" and shown_all == 52 - wet_now, (shown_all, wet_now))
        page.click("#wx-toggle"); page.wait_for_timeout(150)
        shown_off = page.evaluate("() => Array.from(document.querySelectorAll('#course-grid .ccard')).filter(c => getComputedStyle(c).display !== 'none').length")
        check("v12 home weather toggle OFF → excluded courses come back, excluded block hidden", page.get_attribute("#wx-toggle", "aria-pressed") == "false" and shown_off == 52 and not page.locator("#wx-excluded").is_visible(), (shown_off,))
        page.click("#wx-toggle"); page.wait_for_timeout(150)
        # detail page visit toggle
        page.goto(BASE + "/course/jirisan", wait_until="networkidle"); page.wait_for_timeout(300)
        check("v12 detail shows weather line (min/max temp · 48h rain · today prob) + '이 코스를 다녀왔나요?'", page.locator("#detail-weather").count() == 1 and "최근 48시간" in page.inner_text("#detail-weather") and page.locator("#visit-toggle").count() == 1)
        page.click("#visit-toggle"); page.wait_for_timeout(200)
        check("v12 1-tap '이 코스를 다녀왔나요?' adds visited and updates level (Lv.5 via 40%↑ 2 + 5 courses? or stays Lv.4)", page.get_attribute("#visit-toggle", "aria-pressed") == "true" and "반영" in page.inner_text("#visit-state"), (page.inner_text("#visit-state"), page.evaluate("() => JSON.parse(localStorage.getItem('slope.profile.v1')).visited")))
        page.screenshot(path=os.path.join(OUT, "slope-v12-course.png"))
        # match page auto-applies level defaults + weather exclusion
        page.goto(BASE + "/match", wait_until="networkidle"); page.wait_for_timeout(350)
        check("v12 /match auto-applies 내 레벨 Lv.4 default conditions with note", page.locator("#match-level-note").is_visible() and "내 레벨 Lv.4" in page.inner_text("#match-level-note") and page.locator('[data-match-knee="ok"].is-active').count() == 1 and page.locator('[data-match-time="any"].is-active').count() == 1 and page.locator('[data-match-who="solo"].is-active').count() == 1, page.inner_text("#match-level-note"))
        wet_match = page.locator("#match-wx-list .mcard").count()
        check("v12 /match keeps wet courses out of good/avoid and lists them under 날씨·미끄럼으로 제외된 산", wet_match == int(wxj.get("excluded_count", 0)) and page.locator("#match-wx-out").is_visible(), (wet_match, wxj.get("excluded_count")))
        page.click("#match-wx-toggle"); page.wait_for_timeout(200)
        check("v12 /match weather toggle OFF puts wet courses back into classification", not page.locator("#match-wx-out").is_visible())
        page.click("#match-wx-toggle"); page.wait_for_timeout(150)
        # reset (2 clicks)
        page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(300)
        page.click("#level-reset"); page.wait_for_timeout(100)
        check("v12 reset needs 2 clicks (armed state first)", "한 번 더" in page.inner_text("#level-reset") and page.inner_text("#level-n") == "Lv.4")
        page.click("#level-reset"); page.wait_for_timeout(200)
        check("v12 second click clears visited + level back to Lv.1", page.inner_text("#level-n") == "Lv.1" and page.locator("#lv-list .lv-item.is-selected").count() == 0)
        page.goto(BASE + "/", wait_until="networkidle"); page.wait_for_timeout(300)
        check("v12 home returns to '다녀온 산을 고르면 내 레벨이 정해져요' card after reset", page.get_attribute("#level-card", "data-state") == "empty" and "다녀온 산을 고르면" in page.inner_text("#level-card") and not page.locator("#level-rec-section").is_visible())
        ctx.close()

        # ---------------- v1.2.0 mobile screenshot + nav last check
        ctx = new_ctx({"width": 390, "height": 844}, 2, mobile=True)
        page = ctx.new_page()
        watch(page, "V12M")
        page.goto(BASE + "/", wait_until="networkidle"); page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-v12-mobile.png"), full_page=True)
        page.click("#menu-btn"); page.wait_for_timeout(150)
        mlinks = page.locator("#main-nav .nav-link").all_inner_texts()
        check("v12 mobile menu order ends with 경사 체험관", [x.strip() for x in mlinks] == ["내 레벨", "코스 탐색", "내 무릎 맞춤", "비교", "경사 체험관"], mlinks)
        page.screenshot(path=os.path.join(OUT, "slope-v12-mobile-menu.png"))
        page.click("#menu-btn"); page.wait_for_timeout(100)
        resp = page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(300)
        ov = page.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        items_ok = page.evaluate("() => { const it = document.querySelector('.lv-item'); const r = it.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.width > 200; }")
        check("v12 mobile /level: single-column picker fits viewport · no horizontal overflow", resp.status == 200 and ov["sw"] <= ov["iw"] + 1 and items_ok, ov)
        page.evaluate("() => document.querySelector('.level-picker').scrollIntoView({block:'start'})"); page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "slope-v12-mobile-level.png"))
        ctx.close()

        # ---------------- v1.2.1 screenshot set (desktop 1440×900 + mobile 390×844) → docs/screenshots/
        docs_shots = os.path.join(ROOT, "docs", "screenshots")
        os.makedirs(docs_shots, exist_ok=True)

        def shoot(page, name, full=False, scroll_to=None):
            if scroll_to:
                page.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({block:'start'}); }", scroll_to)
                page.wait_for_timeout(350)
            path = os.path.join(OUT, name)
            page.screenshot(path=path, full_page=full)
            return path

        ctx = new_ctx({"width": 1440, "height": 900}, 1)
        page = ctx.new_page()
        watch(page, "V121D")
        audit(page, "V121D", "/", shot="slope-v121-home-desktop.png")
        check("v1.2.1 desktop hero shows moment + next-action flow line", page.locator(".hero-flow").is_visible() and "오늘 내 무릎·날씨로 갈 수 있는 산" in page.inner_text(".hero-flow"))
        shoot(page, "slope-v121-home-cards.png", scroll_to="#courses")
        check("v1.2.1 home cards render GenRank entity anchor + week text", page.locator("#course-grid .ccard .ccard-rank a").count() >= 52 and "2026-53 주" in page.inner_text("#course-grid .ccard .ccard-foot"))
        check("v1.2.1 home next-action flow + revisit line visible", page.locator("#next-flow").is_visible() and page.locator("#revisit-reason").is_visible())
        page.goto(BASE + "/courses", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-courses-desktop.png")
        check("v1.2.1 /courses shows all 52 cards incl. weather-excluded ones (no hidden cards without toggle)", page.locator("#course-grid .ccard").count() == 52 and page.evaluate("() => Array.from(document.querySelectorAll('#course-grid .ccard')).filter(c => getComputedStyle(c).display !== 'none').length") == 52)
        page.goto(BASE + "/course/inwangsan", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-course-desktop.png")
        check("v1.2.1 detail header shows measurement week + GenRank entity link", "2026-53 주 측정" in page.inner_text(".detail-meta") and page.locator('.data-note a[href*="genrank.com/ko-kr/e/"]').count() >= 1)
        page.goto(BASE + "/compare?c=inwangsan,achasan", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-compare-desktop.png")
        check("v1.2.1 compare table GenRank row links to entity pages", page.locator('.cmp-table a[href*="genrank.com/ko-kr/e/"]').count() == 2)
        page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(250)
        shoot(page, "slope-v121-level-desktop.png")
        page.goto(BASE + "/match", wait_until="networkidle"); page.wait_for_timeout(250)
        shoot(page, "slope-v121-match-desktop.png")
        page.goto(BASE + "/methodology", wait_until="networkidle"); page.wait_for_timeout(250)
        check("v1.2.1 methodology explains weekly auto refresh procedure", "주간 자동 갱신" in page.inner_text("main") and "스냅샷 빌드" in page.inner_text("main"))
        shoot(page, "slope-v121-methodology-desktop.png")
        ctx.close()

        ctx = new_ctx({"width": 390, "height": 844}, 2, mobile=True)
        page = ctx.new_page()
        watch(page, "V121M")
        audit(page, "V121M", "/", shot="slope-v121-home-mobile.png")
        check("v1.2.1 mobile hero flow line fits viewport, no overflow", page.locator(".hero-flow").is_visible() and page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        shoot(page, "slope-v121-home-mobile-cards.png", scroll_to="#courses")
        check("v1.2.1 mobile home card rank link visible + week", page.locator("#course-grid .ccard:not(.is-wx-out) .ccard-rank a").first.is_visible() and "2026-53 주" in page.inner_text("#course-grid .ccard:not(.is-wx-out) .ccard-foot"))
        page.goto(BASE + "/courses", wait_until="networkidle"); page.wait_for_timeout(300)
        w_in = page.evaluate("() => document.querySelector('.search-big input').getBoundingClientRect().width")
        check("v1.2.1 mobile /courses search input spans form width (>=300px)", w_in >= 300, w_in)
        shoot(page, "slope-v121-courses-mobile.png")
        page.goto(BASE + "/course/inwangsan", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-course-mobile.png")
        page.goto(BASE + "/compare?c=inwangsan,achasan", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-compare-mobile.png")
        page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-level-mobile.png")
        page.goto(BASE + "/match", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v121-match-mobile.png")
        page.goto(BASE + "/courses?q=" + urllib.parse.quote("없는산이름"), wait_until="networkidle"); page.wait_for_timeout(250)
        check("v1.2.1 mobile empty search shows empty-state with next-step links", page.locator(".empty-state").is_visible() and "찾지 못했어요" in page.inner_text(".empty-state"))
        shoot(page, "slope-v121-empty-mobile.png")
        ctx.close()

        # ---------------- v1.2.2 screenshot set + checks (AI 대조·실시간 밴드·모바일 첫 화면·빈 결과·/level·/match)
        ctx = new_ctx({"width": 1440, "height": 900}, 1)
        page = ctx.new_page()
        watch(page, "V122D")
        audit(page, "V122D", "/", shot="slope-v122-home-desktop.png")
        box = page.locator(".ai-vs-hero").bounding_box()
        check("v1.2.2 desktop hero contrast block visible in first viewport", page.locator(".ai-vs-hero").is_visible() and box is not None and box["y"] + box["height"] <= 900, box)
        check("v1.2.2 desktop hero shows real AI quote + measured −34.2% · ×7.4배 + GenRank 근거", all(x in page.inner_text(".ai-vs-hero") for x in ["AI 평가", "쉬움", "−34.2%", "×7.4배", "GenRank 근거"]) and page.locator('.ai-vs-hero .ai-vs-ev[href*="genrank.com/ko-kr/e/"]').count() == 1)
        shoot(page, "slope-v122-live-band-desktop.png", scroll_to="#genrank-live")
        check("v1.2.2 live band rendered on home: 5 rows with measured slope + GenRank 근거 links", page.locator("#genrank-live .live-row").count() == 5 and "실측 최대" in page.inner_text("#genrank-live") and page.locator("#genrank-live .ai-vs-ev[href*='genrank.com/ko-kr/e/']").count() == 5)
        page.evaluate("() => document.querySelector('#courses').scrollIntoView({block:'start'})"); page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "slope-v122-home-cards-desktop.png"))
        check("v1.2.2 home cards: 52 AI 대조 blocks with quote, GenRank 근거 link beside numbers", page.locator("#course-grid .ccard .ai-vs").count() == 52 and page.locator("#course-grid .ccard .ai-vs-ev").count() == 52)
        page.goto(BASE + "/courses", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v122-courses-desktop.png")
        check("v1.2.2 /courses cards each show AI 평가 vs 실제 경사", page.locator("#course-grid .ccard .ai-vs").count() == 52 and page.locator("#course-grid .ccard .ai-vs-q").count() == 52)
        page.goto(BASE + "/course/inwangsan", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v122-course-detail-desktop.png")
        pbox = page.locator("#ai-vs-real").bounding_box()
        check("v1.2.2 detail AI 대조 panel visible near top with quote + −34.2% + ×7.4배 + GenRank 근거", page.locator("#ai-vs-real").is_visible() and pbox["y"] < 500 and all(x in page.inner_text("#ai-vs-real") for x in ["쉬움", "−34.2%", "×7.4배", "GenRank 근거"]), pbox)
        page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(250)
        shoot(page, "slope-v122-level-desktop.png")
        page.goto(BASE + "/match", wait_until="networkidle"); page.wait_for_timeout(250)
        shoot(page, "slope-v122-match-desktop.png")
        ctx.close()

        ctx = new_ctx({"width": 390, "height": 844}, 2, mobile=True)
        page = ctx.new_page()
        watch(page, "V122M")
        audit(page, "V122M", "/", shot="slope-v122-home-mobile.png")
        fold_ok, fold_detail = True, {}
        for sel in ["h1", ".hero-lead", ".ai-vs-hero", ".hero-cta .btn-primary", ".hero-cta .btn-outline", "#hero-revisit"]:
            bb = page.locator(sel).first.bounding_box()
            fold_detail[sel] = None if bb is None else round(bb["y"] + bb["height"])
            if bb is None or bb["y"] < 0 or bb["y"] + bb["height"] > 844:
                fold_ok = False
        check("v1.2.2 mobile 390×844 above the fold: h1 + one-line lead + AI 대조 block + CTA ×2 + revisit chips all within 844px", fold_ok, fold_detail)
        check("v1.2.2 mobile hero lead is one line and revisit chips are one row", page.locator(".hero-lead").bounding_box()["height"] <= 30 and page.locator("#hero-revisit").bounding_box()["height"] <= 34, (page.locator(".hero-lead").bounding_box(), page.locator("#hero-revisit").bounding_box()))
        check("v1.2.2 mobile hero CTA labels/hrefs = 추천 코스 보기(#courses) · 내 무릎 맞춤(/match)", page.locator(".hero-cta a").nth(0).inner_text().strip() == "추천 코스 보기" and page.locator(".hero-cta a").nth(0).get_attribute("href") == "#courses" and page.locator(".hero-cta a").nth(1).inner_text().strip() == "내 무릎 맞춤" and page.locator(".hero-cta a").nth(1).get_attribute("href") == "/match")
        page.evaluate("() => document.querySelector('#genrank-live').scrollIntoView({block:'start'})"); page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "slope-v122-live-band-mobile.png"))
        check("v1.2.2 mobile live band: 5 rows, fits viewport, measured slope + GenRank 근거 visible", page.locator("#genrank-live .live-row").count() == 5 and page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1") and page.locator("#genrank-live .ai-vs-ev").first.is_visible())
        page.evaluate("() => document.querySelector('#courses').scrollIntoView({block:'start'})"); page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "slope-v122-home-cards-mobile.png"))
        vis_card = "#course-grid .ccard:not(.is-wx-out)"
        card_bb = page.locator(vis_card).first.bounding_box()
        check("v1.2.2 mobile home card: AI quote + −% · ×배 + GenRank 근거 all visible inside the card", page.locator(vis_card + " .ai-vs").first.is_visible() and page.locator(vis_card + " .ai-vs-ev").first.is_visible() and page.locator(vis_card + " .ai-vs-q").first.is_visible() and card_bb is not None and card_bb["width"] <= 354 + 1 and page.evaluate("() => { const c = document.querySelector('#course-grid .ccard:not(.is-wx-out) .ai-vs-ev'); const r = c.getBoundingClientRect(); const p = c.closest('.ccard').getBoundingClientRect(); return r.right <= p.right + 1 && r.left >= p.left - 1; }"), card_bb)
        page.goto(BASE + "/courses", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v122-courses-mobile.png")
        check("v1.2.2 mobile /courses: 52 cards with AI 대조 blocks, no overflow", page.locator("#course-grid .ccard .ai-vs").count() == 52 and page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        page.goto(BASE + "/course/inwangsan", wait_until="networkidle"); page.wait_for_timeout(300)
        page.evaluate("() => { const el = document.querySelector('#ai-vs-real'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 74); }"); page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "slope-v122-course-detail-ai-mobile.png"))
        check("v1.2.2 mobile detail AI 대조 panel visible: AI quote + −34.2% + ×7.4배 + GenRank 근거", page.locator("#ai-vs-real").is_visible() and all(x in page.inner_text("#ai-vs-real") for x in ["AI 평가", "쉬움", "실제 경로 실측", "−34.2%", "×7.4배", "GenRank 근거"]))
        page.goto(BASE + "/courses?q=" + urllib.parse.quote("없는산이름"), wait_until="networkidle"); page.wait_for_timeout(300)
        check("v1.2.2 mobile empty search: empty state visible with 전체 코스·GenRank 링크", page.locator(".empty-state").is_visible() and "찾지 못했어요" in page.inner_text(".empty-state") and "전체 52개 코스" in page.inner_text(".empty-state"))
        shoot(page, "slope-v122-empty-mobile.png")
        page.goto(BASE + "/level", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v122-level-mobile.png")
        check("v1.2.2 mobile /level renders picker (Lv.1 default), no overflow", page.locator("#level-n").inner_text() == "Lv.1" and page.locator("#lv-list .lv-item").count() == 52 and page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        page.goto(BASE + "/match", wait_until="networkidle"); page.wait_for_timeout(300)
        shoot(page, "slope-v122-match-mobile.png")
        check("v1.2.2 mobile /match renders form + results, no overflow", page.locator("#match-go").is_visible() and page.locator(".match-good").is_visible() and page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        ctx.close()

        browser.close()

    check("Playwright: console errors / page errors / failed requests = 0", len(errors) == 0, errors[:6])

    ok = sum(1 for r in results if r["ok"])
    summary = {"base": BASE, "passed": ok, "total": len(results), "failed": [r for r in results if not r["ok"]], "errors": errors[:20], "at": time.strftime("%Y-%m-%d %H:%M:%S")}
    json.dump(summary, open(os.path.join(OUT, "live-qa.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\n{ok}/{len(results)} passed")
    if ok != len(results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
