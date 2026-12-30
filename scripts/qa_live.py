#!/usr/bin/env python3
"""Slope (슬로프) v1.1.0 — live QA on the deployed URL.

Covers: HTTP/SSR checks for every route + all 52 course pages, secret-leak scan, emoji scan,
Playwright desktop (1440×900) + mobile (390×844) checks: console errors, failed requests,
horizontal overflow, broken images, filters, bookmark, share, compare, profile scrubber,
experience simulator, weight calculator, match filter — and saves screenshots to qa-shots/slope-*.png.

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
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "Slope-QA/1.1", "Accept": "*/*"})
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
    check("home no fake placeholders", all(x not in home for x in ["김등산", "2024.10.12", "시작하기", "무릎 괜찮아요"]))
    check("home JSON-LD WebApplication + ItemList", '"@type":"WebApplication"' in home and '"@type":"ItemList"' in home)
    check("home meta description + canonical + og:image", 'name="description"' in home and 'rel="canonical"' in home and 'property="og:image"' in home)
    check("home no emoji", not EMOJI.search(re.sub(r"<script[\s\S]*?</script>", "", home)))

    st, courses_html, _ = fetch("/courses")
    check("GET /courses 200 (52 cards)", st == 200 and courses_html.count('class="ccard"') == 52, courses_html.count('class="ccard"'))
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
    st, meth, _ = fetch("/methodology")
    check("GET /methodology 200 + API paths", st == 200 and "/api/genrank/live" in meth and "/v2/runs?language=ko" in meth and "Cron" in meth)
    st, saved, _ = fetch("/saved")
    check("GET /saved 200", st == 200 and "저장한 코스" in saved)
    st, robots, _ = fetch("/robots.txt")
    check("GET /robots.txt 200", st == 200 and "Sitemap:" in robots)
    st, sm, _ = fetch("/sitemap.xml")
    check("GET /sitemap.xml 200 (59 urls)", st == 200 and sm.count("<loc>") == 7 + 52, sm.count("<loc>"))
    st, nf, _ = fetch("/no-such-page-xyz")
    check("GET unknown 404", st == 404)

    # API
    st, health_raw, _ = fetch("/api/health")
    h = json.loads(health_raw) if st == 200 else {}
    check("GET /api/health 200 slope 1.1.0 · 52 courses · key configured", st == 200 and h.get("app") == "slope" and h.get("version") == "1.1.0" and h.get("courses") == 52 and h.get("api_key_configured") is True, h)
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

    # secret leak scan
    secret_vals = [v for k, v in os.environ.items() if k == "GENRANK_API_KEY" and v and len(v) > 8]
    leaked = [p for p in ["/api/health", "/api/freshness", "/api/genrank/runs", "/api/genrank/live", "/api/courses", "/"] if any(v in fetch(p)[1] for v in secret_vals)]
    check("no GENRANK_API_KEY value leaked in API/HTML responses", not leaked, leaked)

    # all course pages
    all_ok, bad = True, []
    for c in api_courses:
        s, html, _ = fetch("/course/" + urllib.parse.quote(c["slug"]))
        ok = (s == 200 and c["name"] in html and "최대 내리막" in html and "genrank.com" in html and "실측 지형 데이터" in html
              and "2026-53 주" in html and '"@type":"TouristAttraction"' in html and 'rel="canonical"' in html
              and f"/og/course-{c['slug']}.png" in html and "경사 체험관" in html and "주간 실측 · API v2" in html)
        if not ok:
            all_ok = False
            bad.append((c["slug"], s))
    check("all 52 /course/:slug 200 + SSR content + JSON-LD + og:image + genrank link", all_ok, bad[:5])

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
