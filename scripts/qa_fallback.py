#!/usr/bin/env python3
"""Slope (슬로프) v1.2.2 — local fallback QA for the weather failure UI (slow + error).

Runs the real src/worker.js fetch handler through scripts/local_server.mjs (Node) with OPEN_METEO_BASE
pointed at a local stub:
  · slow  — the stub sleeps 9s, the Worker aborts at 4.5s  → "날씨 예보 응답이 느려…" fallback, /api/weather slow:true
  · fail  — the stub answers 503 immediately               → "날씨 정보를 불러오지 못했어요…" fallback
Playwright (mobile 390×844) screenshots the rendered fallback to qa-shots/.

Usage: python3 scripts/qa_fallback.py
"""
import json
import os
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "qa-shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8791
STUB_PORT = 8799
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["PATH"] = "/workspace/tools/node/bin:" + ENV.get("PATH", "")
PENV = dict(ENV)
PENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
PENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"

results = []


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:220]})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""), flush=True)


class Stub(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/slow"):
            time.sleep(9)
            body = b"{}"
            code = 200
        else:
            body = b"upstream down"
            code = 503
        try:
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception:
            pass

    def log_message(self, *a):
        pass


def wait_port(port, tries=60):
    for _ in range(tries):
        time.sleep(0.5)
        try:
            s = socket.create_connection(("127.0.0.1", port), timeout=1)
            s.close()
            return True
        except Exception:
            pass
    return False


def get(path, timeout=30):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", headers={"Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def start_local(mode):
    env = dict(ENV)
    env["PORT"] = str(PORT)
    env["OPEN_METEO_BASE"] = f"http://127.0.0.1:{STUB_PORT}/{mode}"
    log = open(os.path.join(ROOT, f"_local_server_{mode}.log"), "w")
    proc = subprocess.Popen(["node", "scripts/local_server.mjs"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
    if not wait_port(PORT):
        raise RuntimeError("local_server did not start")
    return proc, log


def stop_local(proc, log):
    try:
        os.killpg(os.getpgid(proc.pid), 15)
    except Exception:
        pass
    time.sleep(0.4)
    try:
        os.killpg(os.getpgid(proc.pid), 9)
    except Exception:
        pass
    try:
        log.close()
    except Exception:
        pass


def main():
    stub = ThreadingHTTPServer(("127.0.0.1", STUB_PORT), Stub)
    threading.Thread(target=stub.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"], env=PENV)

        # ---------------------------------------------------------- slow upstream (4.5s timeout)
        proc, log = start_local("slow")
        try:
            st, raw = get("/api/weather", timeout=30)
            j = json.loads(raw) if st == 200 else {}
            check("slow: /api/weather 200 available:false slow:true weather_source:timeout", st == 200 and j.get("ok") is True and j.get("available") is False and j.get("slow") is True and j.get("weather_source") == "timeout", {k: j.get(k) for k in ["available", "slow", "weather_source", "error"]})
            check("slow: /api/weather message explains the 4.5s timeout and 0 excluded", "응답이 느려" in str(j.get("message")) and "4.5초" in str(j.get("message")) and j.get("excluded_count") == 0, j.get("message"))
            t0 = time.time()
            st, home = get("/", timeout=30)
            elapsed = time.time() - t0
            check("slow: GET / 200 with the slow-weather fallback message in SSR HTML, no course excluded", st == 200 and "날씨 예보 응답이 느려(4.5초 초과)" in home and "아무 코스도 빼지 않았어요" in home and 'is-wx-out' not in home and 'id="wx-toggle" aria-pressed="false"' in home, (st, round(elapsed, 1)))
            check("slow: slow response is served from the short negative cache (second render < 2s)", elapsed < 2.0, round(elapsed, 2))
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", is_mobile=True, has_touch=True)
            page = ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            resp = page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            page.wait_for_timeout(300)
            note = page.inner_text("#wx-note")
            check("slow: mobile 390×844 #wx-note shows the timeout fallback text", resp.status == 200 and "응답이 느려" in note and "4.5초" in note, note)
            check("slow: mobile no horizontal overflow + no console errors", page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1") and not errs, errs[:3])
            page.evaluate("() => document.querySelector('#wx-note').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(OUT, "slope-v122-slow-weather-mobile.png"))
            ctx.close()
        finally:
            stop_local(proc, log)

        # ---------------------------------------------------------- upstream error (503)
        proc, log = start_local("fail")
        try:
            st, raw = get("/api/weather", timeout=30)
            j = json.loads(raw) if st == 200 else {}
            check("fail: /api/weather 200 available:false slow:false weather_source:unavailable", st == 200 and j.get("ok") is True and j.get("available") is False and j.get("slow") is False and j.get("weather_source") == "unavailable", {k: j.get(k) for k in ["available", "slow", "weather_source", "error"]})
            check("fail: /api/weather message explains the error and 0 excluded", "날씨 정보를 불러오지 못했어요" in str(j.get("message")) and "추천에서 제외하지 않았어요" in str(j.get("message")) and j.get("excluded_count") == 0, j.get("message"))
            st, home = get("/", timeout=30)
            check("fail: GET / 200 with the error fallback message in SSR HTML, no course excluded", st == 200 and "날씨 정보를 불러오지 못했어요 — 추천에서 제외하지 않았어요" in home and 'is-wx-out' not in home, st)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", is_mobile=True, has_touch=True)
            page = ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            resp = page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            page.wait_for_timeout(300)
            note = page.inner_text("#wx-note")
            check("fail: mobile 390×844 #wx-note shows the error fallback text", resp.status == 200 and "날씨 정보를 불러오지 못했어요" in note and "제외하지 않았어요" in note, note)
            check("fail: mobile no horizontal overflow + no console errors", page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1") and not errs, errs[:3])
            page.evaluate("() => document.querySelector('#wx-note').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(OUT, "slope-v122-error-fallback-mobile.png"))
            ctx.close()
        finally:
            stop_local(proc, log)

        browser.close()

    stub.shutdown()
    ok = sum(1 for r in results if r["ok"])
    summary = {"passed": ok, "total": len(results), "failed": [r for r in results if not r["ok"]], "at": time.strftime("%Y-%m-%d %H:%M:%S")}
    json.dump(summary, open(os.path.join(OUT, "fallback-qa.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\n{ok}/{len(results)} passed")
    if ok != len(results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
