#!/usr/bin/env python3
"""Generate 1200x630 OG cards for Slope v1.1.0 (home, courses, compare, methodology, saved, per-course)."""
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = json.load(open(os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "public", "og")
os.makedirs(OUT, exist_ok=True)

PRETEND = os.path.join(ROOT, "_build", "PretendardVariable.ttf")
NOTO = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
WHITE = (255, 255, 255)
SOFT = (248, 250, 252)
INK = (15, 23, 42)
INK2 = (51, 65, 85)
MUTED = (100, 116, 139)
LINE = (229, 231, 235)
GREEN = (21, 128, 61)
GREEN_SOFT = (236, 253, 243)
GREEN_LINE = (187, 247, 208)
CORAL = (220, 74, 45)
CORAL_SOFT = (254, 241, 238)

_cache = {}
_variable = None


def font(size, weight=400):
    key = (size, weight)
    if key in _cache:
        return _cache[key]
    global _variable
    if os.path.exists(PRETEND):
        f = ImageFont.truetype(PRETEND, size)
        try:
            f.set_variation_by_axes([weight])
            _cache[key] = f
            return f
        except Exception:  # noqa: BLE001
            pass
    f = ImageFont.truetype(NOTO, size)
    _cache[key] = f
    return f


def wrap(d, text, f, max_w, max_lines=2):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur); cur = ""; continue
        if d.textlength(cur + ch, font=f) > max_w and cur:
            if " " in cur and ch != " ":
                i = cur.rfind(" ")
                lines.append(cur[:i]); cur = cur[i + 1:] + ch
            else:
                lines.append(cur); cur = ch
        else:
            cur += ch
        if len(lines) >= max_lines:
            break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    return lines


def text(d, xy, s, f, fill=INK):
    d.text(xy, s, font=f, fill=fill)


def logo(d, x, y, scale=1.0):
    # small mountain mark
    pts = [(0, 30), (12, 6), (20, 19), (24, 12), (36, 30)]
    d.polygon([(x + px * scale, y + py * scale) for px, py in pts], fill=GREEN)
    d.polygon([(x + 12 * scale, y + 6 * scale), (x + 17 * scale, y + 14 * scale), (x + 12 * scale, y + 17 * scale), (x + 8 * scale, y + 14 * scale)], fill=(134, 239, 172))
    d.ellipse([x + 30 * scale, y + 2 * scale, x + 35 * scale, y + 7 * scale], fill=GREEN)


def pill(d, x, y, label, fg, bg, border, f):
    w = d.textlength(label, font=f) + 32
    d.rounded_rectangle([x, y, x + w, y + 36], radius=18, fill=bg, outline=border, width=1)
    d.ellipse([x + 12, y + 14, x + 20, y + 22], fill=fg)
    text(d, (x + 26, y + 6), label, f, fg)
    return w


def spark(d, course, box, color, fill_alpha=None):
    x0, y0, x1, y1 = box
    pts = course.get("profile") or []
    if not pts:
        return
    eles = [p["ele"] for p in pts]
    minE, maxE = min(eles), max(eles)
    span = max(maxE - minE, 10)
    maxKm = max(course.get("dist_km") or 1, 0.01)
    xy = [(x0 + (p["km"] / maxKm) * (x1 - x0), y1 - ((p["ele"] - minE) / span) * (y1 - y0)) for p in pts]
    if fill_alpha:
        d.polygon(xy + [(x1, y1 + 30), (x0, y1 + 30)], fill=fill_alpha)
    d.line(xy, fill=color, width=5, joint="curve")
    d.ellipse([xy[-1][0] - 6, xy[-1][1] - 6, xy[-1][0] + 6, xy[-1][1] + 6], fill=color)


def base(kicker):
    img = Image.new("RGB", (1200, 630), WHITE)
    d = ImageDraw.Draw(img)
    logo(d, 58, 44, 0.9)
    text(d, (98, 42), "Slope", font(30, 800), INK)
    f = font(19, 700)
    w = d.textlength(kicker, font=f) + 32
    d.rounded_rectangle([1200 - 58 - w, 44, 1200 - 58, 80], radius=18, fill=GREEN_SOFT, outline=GREEN_LINE, width=1)
    d.ellipse([1200 - 58 - w + 12, 58, 1200 - 58 - w + 20, 66], fill=GREEN)
    text(d, (1200 - 58 - w + 26, 50), kicker, f, (22, 101, 52))
    d.line([58, 560, 1142, 560], fill=LINE, width=1)
    text(d, (58, 576), "GenRank API v2 · OpenStreetMap (ODbL) · SRTM 30m · 무릎 하중은 참고용 추정치", font(19, 500), MUTED)
    return img, d


def course_card(c, week):
    img, d = base("주간 실측 · API v2")
    cat = "무릎 안전" if c["max_down_pct"] < 12 else ("주의 필요" if c["max_down_pct"] < 25 else "도전 코스")
    catcol = GREEN if cat == "무릎 안전" else CORAL
    f = font(20, 750)
    cw = d.textlength(cat, font=f) + 30
    d.rounded_rectangle([58, 122, 58 + cw, 158], radius=18, fill=GREEN_SOFT if cat == "무릎 안전" else CORAL_SOFT, outline=GREEN_LINE if cat == "무릎 안전" else (243, 196, 184), width=1)
    text(d, (72, 128), cat, f, catcol)
    text(d, (58 + cw + 14, 128), f"{c['region']} · GenRank {c['rank']}위 / {c.get('total') or '–'}", font(20, 550), MUTED)
    title_f = font(58, 850)
    lines = wrap(d, c["name"], title_f, 1084, 2)
    y = 178
    for ln in lines:
        text(d, (58, y), ln, title_f, INK)
        y += 70
    # metrics row
    mets = [
        ("최대 내리막", f"−{c['max_down_pct']:.1f}%", CORAL if c["max_down_pct"] >= 12 else GREEN),
        ("무릎 하중", f"{c['knee_load_ratio']:.1f}배", CORAL if c["max_down_pct"] >= 12 else GREEN),
        ("누적 상승", f"+{c['gain_m']}m", INK),
        ("왕복 예상" if not c.get("oneway") else "편도 예상", f"{c['rt_min']}분", INK),
    ]
    mx = 58
    for k, v, col in mets:
        d.rounded_rectangle([mx, 330, mx + 196, 452], radius=16, fill=SOFT)
        text(d, (mx + 18, 344), k, font(19, 600), MUTED)
        text(d, (mx + 18, 378), v, font(38, 850), col)
        mx += 208
    # chart box
    d.rounded_rectangle([890, 330, 1142, 452], radius=16, fill=SOFT)
    spark(d, c, (910, 350, 1122, 420), CORAL if c["max_down_pct"] >= 12 else GREEN)
    text(d, (910, 420), f"{c['dist_km']:.1f}km · {c['avg_grade_pct']:.1f}% 평균", font(17, 600), MUTED)
    d.rounded_rectangle([58, 478, 1142, 540], radius=14, fill=WHITE, outline=LINE, width=1)
    text(d, (76, 494), f"{week} · {c['start_name']} → {c['end_name']} · 경사각 {math.degrees(math.atan(c['max_down_pct'] / 100)):.1f}° · {c['window_m']}m 지속 구간", font(21, 600), INK2)
    img.save(os.path.join(OUT, f"course-{c['slug']}.png"), optimize=True)


def generic(name, kicker, title, sub, lines, week):
    img, d = base(kicker)
    text(d, (58, 130), kicker, font(22, 750), GREEN)
    tf = font(62, 850)
    y = 176
    for ln in wrap(d, title, tf, 1084, 2):
        text(d, (58, y), ln, tf, INK); y += 76
    text(d, (58, y + 8), sub, font(25, 550), INK2)
    y2 = max(y + 78, 380)
    mx = 58
    for k, v in lines[:4]:
        w = 262
        d.rounded_rectangle([mx, y2, mx + w, y2 + 112], radius=16, fill=SOFT)
        text(d, (mx + 18, y2 + 14), k, font(19, 600), MUTED)
        text(d, (mx + 18, y2 + 48), v, font(34, 850), INK)
        mx += w + 12
    img.save(os.path.join(OUT, name), optimize=True)


def main():
    week = SNAP["meta"]["week_label"]
    for c in SNAP["courses"]:
        course_card(c, week)
    n = len(SNAP["courses"])
    generic("home.png", "주간 실측 · API v2", "AI가 가볍다고 한 산, 실제 내리막 각도는?", f"GenRank AI 6곳 추천 산·등산로 {n}곳 실제 경사 · 무릎 하중 실측",
            [("실측 코스", f"{n} 코스"), ("실측 고도", "SRTM 30m"), ("주간 라이브", "API v2"), ("측정 주", week)], week)
    generic("courses.png", "코스 탐색", f"등산 코스 {n}곳, 하산 경사부터 보세요", "최대 내리막 경사 · 무릎 하중 · 고도 프로필 비교",
            [("무릎 안전", f"{sum(1 for c in SNAP['courses'] if c['max_down_pct'] < 12)}곳"), ("주의 필요", f"{sum(1 for c in SNAP['courses'] if 12 <= c['max_down_pct'] < 25)}곳"),
             ("도전 코스", f"{sum(1 for c in SNAP['courses'] if c['max_down_pct'] >= 25)}곳"), ("측정 주", week)], week)
    generic("compare.png", "코스 비교", "코스 3곳을 나란히 비교하세요", "고도 단면 · 최대 내리막 · 무릎 하중을 한 화면에",
            [("비교", "최대 3곳"), ("고도 단면", "겹쳐 보기"), ("무릎 하중", "70kg 기준"), ("측정 주", week)], week)
    generic("methodology.png", "데이터 · 방법론", "이 숫자는 어디서 왔나", "GenRank API v2 · OpenStreetMap · SRTM 30m · 주간 Cron 갱신",
            [("AI 추천", "GenRank API v2"), ("경로", "OpenStreetMap"), ("고도", "SRTM 30m"), ("측정 주", week)], week)
    generic("saved.png", "저장한 코스", "저장한 코스와 비교 목록", "저장 정보는 서버로 전송되지 않고 이 브라우저에만 남습니다",
            [("북마크", "localStorage"), ("비교", "최대 3곳"), ("측정 주", week)], week)
    print("OG cards:", len(os.listdir(OUT)))


if __name__ == "__main__":
    main()
