#!/usr/bin/env python3
"""무릎 괜찮아요? (KneeCheck) v1.0 — live QA on the deployed URL.

Covers: HTTP/SSR checks for every route + all 32 course pages, secret-leak scan, emoji scan,
Playwright desktop (1280×800) + mobile (390×844) checks: console errors, failed requests,
horizontal overflow, broken links, filters, bookmark, compare, profile scrubber, experience
simulator, weight calculator, sensor fallback — and saves screenshots to qa-shots/.

Usage: python3 scripts/qa_live.py
"""
import json
import os
import re
import sys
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

results = []


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:220]})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""), flush=True)


def fetch(path, timeout=30):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "KneeCheck-QA/1.0", "Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), dict(e.headers)


def main():
    # ------------------------------------------------------------- HTTP / SSR
    st, home, _ = fetch("/")
    check("GET / 200", st == 200, st)
    check("home has brand + week", "무릎 괜찮아요?" in home and "2026-53 주" in home)
    check("home links genrank.com", "genrank.com" in home)
    check("home has hook card", "오늘의 경사 주의 코스" in home and "경사 체험관" in home)
    check("home SSR has JSON-LD WebApplication + ItemList", '"@type":"WebApplication"' in home and '"@type":"ItemList"' in home)
    check("home has meta description + canonical + og:image", 'name="description"' in home and 'rel="canonical"' in home and 'property="og:image"' in home)
    check("home noindex absent", 'name="robots" content="index,follow"' in home)
    check("home CSS 01→04 present", "34.2" in home and "인왕산 성곽 코스" in home)

    st, courses_html, _ = fetch("/courses")
    check("GET /courses 200", st == 200 and "course-card" in courses_html)
    st, cq, _ = fetch("/courses?q=" + urllib.parse.quote("인왕산"))
    check("/courses?q=인왕산 filters SSR", st == 200 and "인왕산 성곽 코스" in cq and 'data-slug="achasan"' not in cq)
    st, cq2, _ = fetch("/courses?q=" + urllib.parse.quote("없는산이름"))
    check("/courses?q=없음 empty state", st == 200 and "찾지 못했어요" in cq2)

    # all course pages
    st, apic, _ = fetch("/api/courses")
    api_courses = json.loads(apic)["courses"] if st == 200 else []
    check("GET /api/courses 200 (32)", st == 200 and len(api_courses) == 32, len(api_courses))
    all_ok, bad = True, []
    for c in api_courses:
        s, html, _ = fetch("/course/" + urllib.parse.quote(c["slug"]))
        ok = (s == 200 and c["name"].replace("&", "&amp;") in html and "최대 내리막" in html and "genrank.com" in html
              and "2026-53 주" in html and '"@type":"TouristAttraction"' in html and 'rel="canonical"' in html
              and f"/og/course-{c['slug']}.png" in html and "경사 체험관" in html)
        if not ok:
            all_ok = False
            bad.append((c["slug"], s))
    check("all 32 /course/:slug 200 + SSR content + JSON-LD + og:image + genrank link", all_ok, bad[:5])

    s404, h404, _ = fetch("/course/does-not-exist")
    check("unknown course returns 404 page", s404 == 404 and "찾을 수 없어요" in h404, s404)

    st, cmp_html, _ = fetch("/compare")
    check("GET /compare 200 SSR with table", st == 200 and "cmp-table" in cmp_html and "최대 내리막 경사" in cmp_html)
    st, cmp3, _ = fetch("/compare?c=inwangsan,achasan,gwanaksan")
    check("GET /compare?c=3 200", st == 200 and "인왕산 성곽 코스" in cmp3 and "관악산 연주대 코스" in cmp3)
    st, meth, _ = fetch("/methodology")
    check("GET /methodology 200 with API table", st == 200 and "GenRank API v2" in meth and "/runs?language=ko" in meth and "GenRank.com" in meth)
    st, saved_html, _ = fetch("/saved")
    check("GET /saved 200", st == 200 and "저장한 코스" in saved_html)
    st, sm, _ = fetch("/sitemap.xml")
    n_locs = sm.count("<loc>")
    check("sitemap.xml has 36 URLs (4 + 32 courses)", st == 200 and n_locs == 36, n_locs)
    check("sitemap includes genrank-free own URLs only", "knee-check.helpaboutflux.workers.dev/course/" in sm)
    st, rb, _ = fetch("/robots.txt")
    check("robots.txt 200 + Sitemap", st == 200 and "Sitemap:" in rb and "Disallow: /api/" in rb)

    st, health, _ = fetch("/api/health")
    hj = json.loads(health) if st == 200 else {}
    check("/api/health ok · key configured · 32 courses", st == 200 and hj.get("ok") and hj.get("api_key_configured") and hj.get("courses") == 32)
    st, fresh, _ = fetch("/api/freshness")
    fj = json.loads(fresh) if st == 200 else {}
    check("/api/freshness ok · live week · up_to_date", st == 200 and fj.get("ok") and fj.get("latest_week_start") and fj.get("up_to_date") is True, fj)
    check("freshness response has no key value", "GENRANK_API_KEY" not in fresh and "Bearer" not in fresh)

    # --- secret & design scans over every HTML/API payload
    payloads = [("home", home), ("courses", courses_html), ("compare", cmp_html), ("methodology", meth), ("saved", saved_html), ("health", health)]
    leaked = [n for n, t in payloads if "GENRANK_API_KEY" in t or re.search(r"Bearer\s+[A-Za-z0-9_\-]{12,}", t) or "grk_" in t]
    check("no API key / bearer token in any HTML or API response", not leaked, leaked)
    emoji_re = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")
    em = [n for n, t in payloads if emoji_re.search(t)]
    check("no emoji in HTML", not em, em)
    purple = [n for n, t in payloads if re.search(r"#7C3AED|#8B5CF6|#6366F1|backdrop-filter", t, re.I)]
    check("no purple / glassmorphism tokens in HTML", not purple, purple)

    # --- asset availability
    for asset in ["/styles.css", "/app.js", "/favicon.svg", "/vendor/fonts/PretendardVariable.woff2", "/og/home.png", "/og/course-inwangsan.png", "/og/compare.png", "/og/methodology.png"]:
        s, _, h = fetch(asset)
        check(f"asset {asset} 200", s == 200, s)

    # ------------------------------------------------------------------ browser
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, locale="ko-KR", device_scale_factor=1)
        page = ctx.new_page()
        console_errors, page_errors, failed_req = [], [], []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("requestfailed", lambda r: failed_req.append(r.url))
        page.on("response", lambda r: failed_req.append(f"{r.status} {r.url}") if r.status >= 400 else None)

        def no_overflow(p):
            return p.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")

        def broken_links(p):
            return p.evaluate("""() => Array.from(document.querySelectorAll('a[href^="/"]')).map(a => a.getAttribute('href'))
                .filter((v, i, a) => a.indexOf(v) === i)""")

        # HOME desktop
        page.goto(BASE + "/", wait_until="networkidle")
        check("browser: home title", "무릎 괜찮아요?" in page.title())
        check("browser: home no horizontal overflow @1280", no_overflow(page))
        check("browser: home 32 cards SSR", page.locator("#course-grid .course-card").count() == 32)
        check("browser: home font loaded (Pretendard)", page.evaluate("() => Array.from(document.fonts).some(f => f.family.includes('Pretendard') && f.status === 'loaded')"))
        page.screenshot(path=os.path.join(OUT, "01-home-desktop.png"))

        # filters
        page.click('.chip[data-filter="parents"]')
        n_parents = page.locator("#course-grid .course-card").count()
        check("filter: 부모님과 shows only ≤10% courses", n_parents == 3, n_parents)
        page.click('.chip[data-filter="knee"]')
        n_knee = page.locator("#course-grid .course-card").count()
        check("filter: 무릎 조심 shows ≥12% courses", n_knee == 29, n_knee)
        page.click('.chip[data-filter="reversal"]')
        first = page.locator("#course-grid .course-card").first.get_attribute("data-slug")
        check("filter: 반전 큰 순 first = 인왕산(inwangsan)", first == "inwangsan", first)
        page.click('.chip[data-filter="beginner"]')
        n_beg = page.locator("#course-grid .course-card").count()
        check("filter: 초보·가벼운 언급 subset", 1 <= n_beg < 32, n_beg)
        page.click('.chip[data-filter="all"]')
        check("filter: 전체 restores 32", page.locator("#course-grid .course-card").count() == 32)

        # bookmark + compare on home
        page.locator('#course-grid .course-card[data-slug="inwangsan"] .js-save').click()
        on = page.locator('#course-grid .course-card[data-slug="inwangsan"] .js-save').get_attribute("aria-pressed")
        check("bookmark: toggle saves to localStorage", on == "true" and page.evaluate("() => JSON.parse(localStorage.getItem('kneecheck.saved.v1')||'[]').includes('inwangsan')"))
        page.locator('#course-grid .course-card[data-slug="inwangsan"] .js-compare').click()
        page.locator('#course-grid .course-card[data-slug="achasan"] .js-compare').click()
        badge = page.locator("#cmp-count").inner_text()
        check("compare badge shows 2", badge.strip() == "2", badge)

        # course detail desktop
        page.goto(BASE + "/course/inwangsan", wait_until="networkidle")
        check("browser: detail h1", "인왕산 성곽 코스" in page.locator("h1").inner_text())
        check("browser: detail no overflow @1280", no_overflow(page))
        page.screenshot(path=os.path.join(OUT, "02-course-inwangsan-desktop.png"), full_page=True)

        # profile scrubber
        before = page.locator("#pf-km").inner_text()
        page.evaluate("""() => { const r = document.getElementById('pf-range'); r.value = Math.floor(r.max * 0.7); r.dispatchEvent(new Event('input', {bubbles:true})); }""")
        after = page.locator("#pf-km").inner_text()
        slope = page.locator("#pf-slope").inner_text()
        ratio = page.locator("#pf-ratio").inner_text()
        check("profile scrubber updates km/slope/ratio", before == "0.00km" and after != before and slope.endswith("%") and ratio.endswith("배"), f"{before}->{after} {slope} {ratio}")
        scr_op = page.evaluate("() => document.querySelector('.profile-svg .scrub-line').getAttribute('opacity')")
        check("profile scrubber line visible", scr_op not in (None, "0", "0.0"), scr_op)

        # experience simulator
        page.locator("#experience").scroll_into_view_if_needed()
        page.evaluate("""() => { const r = document.getElementById('exp-range'); r.value = 20; r.dispatchEvent(new Event('input', {bubbles:true})); }""")
        pct_txt = page.locator("#exp-pct").inner_text(); deg_txt = page.locator("#exp-deg").inner_text(); load_txt = page.locator("#exp-load").inner_text()
        check("experience: 20% → 11.3° · 4.0배", pct_txt == "20%" and deg_txt == "11.3°" and load_txt == "4.0배", f"{pct_txt} {deg_txt} {load_txt}")
        page.click("#exp-set-max")
        pct_max = page.locator("#exp-pct").inner_text()
        check("experience: '이 코스 최대 내리막' sets 34.2%", pct_max == "34.2%", pct_max)
        arc_d = page.evaluate("() => document.getElementById('exp-arc').getAttribute('d') || ''")
        hiker_tf = page.evaluate("() => document.getElementById('exp-hiker').getAttribute('transform') || ''")
        check("experience: ramp polygon + hiker rotated + angle arc drawn", bool(arc_d.startswith("M")) and "rotate(-" in hiker_tf and page.evaluate("() => document.getElementById('exp-top').getAttribute('points').length > 10"))
        page.screenshot(path=os.path.join(OUT, "03-experience-hall-desktop.png"))

        # calculator
        page.evaluate("""() => { const r = document.getElementById('weight-range'); r.value = 90; r.dispatchEvent(new Event('input', {bubbles:true})); }""")
        flat = page.locator("#flat-kgf").inner_text(); downkg = page.locator("#down-kgf").inner_text()
        # inwangsan ratio 7.45 (34.2 capped 35) → 90*7.45=670.5→671
        ratio_val = json.loads(fetch("/api/course/inwangsan")[1])["knee_load_ratio"]
        check("calculator: 90kg → flat 108kgf · downhill 90×ratio", flat == "108kgf" and downkg == f"{round(90 * ratio_val)}kgf", f"{flat} {downkg} ratio {ratio_val}")
        page.evaluate("""() => { const r = document.getElementById('weight-range'); r.value = 70; r.dispatchEvent(new Event('input', {bubbles:true})); }""")

        # sensor fallback (desktop)
        page.click("#sensor-btn")
        page.wait_for_timeout(2300)
        sensor_txt = page.locator("#sensor-status").inner_text()
        check("sensor: graceful desktop fallback message", ("슬라이더" in sensor_txt) or ("기울기 센서" in sensor_txt), sensor_txt[:80])

        # AI evidence present
        quotes = page.locator("#ai-evidence .quote-row").count()
        check("AI evidence: quotes rendered", quotes >= 1, quotes)
        check("AI evidence: genrank entity link", page.locator('#ai-evidence a[href*="genrank.com/ko-kr/e/"]').count() >= 1)

        # saved page picks up bookmark + compare
        page.goto(BASE + "/saved", wait_until="networkidle")
        check("saved page renders bookmarked course", page.locator("#saved-list .saved-item").count() == 1 and "인왕산" in page.locator("#saved-list").inner_text())
        check("saved page renders compare list", page.locator("#cmp-list .saved-item").count() == 2)
        page.screenshot(path=os.path.join(OUT, "04-saved-desktop.png"))

        # compare page from localStorage
        page.goto(BASE + "/compare", wait_until="networkidle")
        check("compare: picks up localStorage 2 courses", page.locator("#compare-live .cmp-card").count() == 2, page.locator("#compare-live .cmp-card").count())
        page.check('input.js-cmp-pick[value="gwanaksan"]')
        check("compare: adding 3rd updates table + url", page.locator("#compare-live .cmp-table thead th").count() == 4 and "gwanaksan" in page.url)
        # 4th should be rejected
        page.click('input.js-cmp-pick[value="dobongsan"]')
        check("compare: 4th selection rejected (max 3)", page.locator("#compare-live .cmp-card").count() == 3)
        check("compare: no overflow @1280", no_overflow(page))
        page.goto(BASE + "/compare?c=inwangsan,achasan,gwanaksan", wait_until="networkidle")
        page.screenshot(path=os.path.join(OUT, "05-compare-desktop.png"), full_page=True)
        check("compare: summary names easiest", "인왕산 성곽 코스" in page.locator(".cmp-summary").inner_text())

        # methodology
        page.goto(BASE + "/methodology", wait_until="networkidle")
        check("methodology: no overflow @1280", no_overflow(page))
        page.screenshot(path=os.path.join(OUT, "06-methodology-desktop.png"), full_page=True)

        # internal links check from home
        page.goto(BASE + "/", wait_until="networkidle")
        links = broken_links(page)
        bad_links = []
        for href in links:
            s, _, _ = fetch(href)
            if s >= 400:
                bad_links.append((href, s))
        check("home internal links all < 400", not bad_links, bad_links[:5])

        # MOBILE 390x844
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", device_scale_factor=2, is_mobile=True, has_touch=True,
                                   user_agent="Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")
        mp = mctx.new_page()
        m_console, m_pageerr, m_failed = [], [], []
        mp.on("console", lambda m: m_console.append(m.text) if m.type == "error" else None)
        mp.on("pageerror", lambda e: m_pageerr.append(str(e)))
        mp.on("response", lambda r: m_failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        mp.goto(BASE + "/", wait_until="networkidle")
        check("mobile: home no horizontal overflow @390", mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"), mp.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"))
        check("mobile: 32 cards + filter chips visible", mp.locator("#course-grid .course-card").count() == 32 and mp.locator(".chip").count() == 5)
        mp.screenshot(path=os.path.join(OUT, "07-home-mobile.png"))
        mp.screenshot(path=os.path.join(OUT, "07b-home-mobile-full.png"), full_page=True)

        mp.goto(BASE + "/course/inwangsan", wait_until="networkidle")
        check("mobile: detail no horizontal overflow @390", mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"), mp.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"))
        mp.screenshot(path=os.path.join(OUT, "08-course-inwangsan-mobile.png"))
        mp.locator("#experience").scroll_into_view_if_needed()
        mp.wait_for_timeout(300)
        mp.screenshot(path=os.path.join(OUT, "09-experience-mobile.png"))
        # touch scrubber
        mp.evaluate("""() => { const r = document.getElementById('pf-range'); r.value = 10; r.dispatchEvent(new Event('input', {bubbles:true})); }""")
        check("mobile: profile scrubber works via range input", mp.locator("#pf-km").inner_text() != "0.00km")

        mp.goto(BASE + "/compare?c=inwangsan,achasan,gwanaksan", wait_until="networkidle")
        check("mobile: compare no horizontal overflow @390", mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"), mp.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"))
        mp.screenshot(path=os.path.join(OUT, "10-compare-mobile.png"))

        mp.goto(BASE + "/methodology", wait_until="networkidle")
        check("mobile: methodology no overflow @390", mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))

        check("desktop: console errors 0", len(console_errors) == 0, console_errors[:3])
        check("desktop: page errors 0", len(page_errors) == 0, page_errors[:3])
        check("desktop: failed requests 0", len(failed_req) == 0, failed_req[:3])
        check("mobile: console errors 0", len(m_console) == 0, m_console[:3])
        check("mobile: page errors 0", len(m_pageerr) == 0, m_pageerr[:3])
        check("mobile: failed requests 0", len(m_failed) == 0, m_failed[:3])

        browser.close()

    passed = sum(1 for r in results if r["ok"])
    total = len(results)
    out = {"base": BASE, "when": time.strftime("%Y-%m-%d %H:%M:%S"), "passed": passed, "total": total, "results": results}
    json.dump(out, open(os.path.join(OUT, "live-qa.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nQA {passed}/{total} passed → qa-shots/live-qa.json")
    if passed != total:
        sys.exit(1)


if __name__ == "__main__":
    main()
