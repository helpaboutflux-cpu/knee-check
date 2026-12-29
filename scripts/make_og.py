#!/usr/bin/env python3
"""Generate 1200x630 OG cards for 무릎 괜찮아요? (home, courses, compare, methodology, saved, per-course)."""
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = json.load(open(os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "public", "og")
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
PAPER = (246, 241, 231)
CARD = (255, 253, 248)
INK = (30, 58, 47)
INK2 = (59, 83, 71)
MUTED = (108, 122, 110)
LINE = (216, 206, 190)
TERRA = (200, 90, 50)
SAGE = (77, 124, 95)

_cache = {}


def font(size):
    if size not in _cache:
        _cache[size] = ImageFont.truetype(FONT, size)
    return _cache[size]


def text_w(d, s, f):
    return d.textlength(s, font=f)


def wrap(d, text, f, max_w, max_lines=2):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur)
            cur = ""
            continue
        if d.textlength(cur + ch, font=f) > max_w and cur:
            if " " in cur and ch != " ":
                i = cur.rfind(" ")
                lines.append(cur[:i])
                cur = cur[i + 1:] + ch
            else:
                lines.append(cur)
                cur = ch
        else:
            cur += ch
        if len(lines) >= max_lines:
            break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    return lines


def bold(d, xy, text, f, fill=INK, w=2):
    d.text(xy, text, font=f, fill=fill, stroke_width=w, stroke_fill=fill)


def contour(d, seed=0):
    for i in range(9):
        pts = []
        for x in range(-20, 1241, 40):
            base = 60 + i * 68 + seed
            y = base + 26 * math.sin((x + i * 90 + seed * 40) / 150.0) + 10 * math.sin((x + i * 40) / 61.0)
            pts.append((x, y))
        d.line(pts, fill=(226, 219, 204), width=2)


def frame(week_label, right="GenRank API v2 · SRTM 30m · OpenStreetMap"):
    img = Image.new("RGB", (1200, 630), PAPER)
    d = ImageDraw.Draw(img)
    # paper contour + inner card
    contour(d, 0)
    d.rounded_rectangle([26, 26, 1174, 604], radius=26, fill=CARD, outline=LINE, width=2)
    # top accent
    d.rounded_rectangle([26, 26, 1174, 40], radius=7, fill=INK)
    # brand
    d.line([(66, 88), (84, 60), (94, 76), (101, 66), (122, 88)], fill=INK, width=4, joint="curve")
    d.line([(82, 88), (100, 74), (112, 82)], fill=TERRA, width=3)
    bold(d, (136, 54), "무릎 괜찮아요?", font(34), INK)
    d.text((138, 96), "GenRank AI 추천 등산로 · 실제 경사·무릎 하중 분석", font=font(16), fill=MUTED)
    # right chip
    chip = f"{week_label} 기준"
    cw = text_w(d, chip, font(18)) + 34
    d.rounded_rectangle([1136 - cw, 58, 1136, 94], radius=18, outline=LINE, width=2, fill=PAPER)
    d.text((1136 - cw + 17, 65), chip, font=font(18), fill=INK2)
    d.text((1136 - text_w(d, right, font(13)), 104), right, font=font(13), fill=MUTED)
    return img, d


def draw_profile(d, course, box):
    x0, y0, x1, y1 = box
    pts = course["profile"]
    eles = [p["ele"] for p in pts]
    mn, mx = min(eles), max(eles)
    span = max(mx - mn, 15)
    dist = max(course["dist_km"], 0.01)

    def X(km):
        return x0 + (km / dist) * (x1 - x0)

    def Y(e):
        return y1 - ((e - mn) / span) * (y1 - y0)

    poly = [(X(p["km"]), Y(p["ele"])) for p in pts]
    # steep window shading
    sx0, sx1 = X(course["steep_from_km"]), X(course["steep_to_km"])
    d.rectangle([sx0, y0, max(sx1, sx0 + 3), y1], fill=(244, 226, 214))
    # area
    area = [(X(pts[0]["km"]), y1)] + poly + [(X(pts[-1]["km"]), y1)]
    d.polygon(area, fill=(232, 236, 228))
    # line
    for a, b in zip(poly, poly[1:]):
        d.line([a, b], fill=INK, width=4)
    # steep stroke
    steep = [(X(p["km"]), Y(p["ele"])) for p in pts if course["steep_from_km"] - 1e-6 <= p["km"] <= course["steep_to_km"] + 1e-6]
    for a, b in zip(steep, steep[1:]):
        d.line([a, b], fill=TERRA, width=5)
    # axis labels
    d.text((x0, y1 + 8), "0km", font=font(14), fill=MUTED)
    d.text((x1 - text_w(d, f"{dist:.1f}km", font(14)), y1 + 8), f"{dist:.1f}km", font=font(14), fill=MUTED)
    d.text((x0 - 2, y0 - 22), f"{int(round(mx))}m", font=font(14), fill=MUTED)
    d.text((x0 - 2, y1 - 20), f"{int(round(mn))}m", font=font(14), fill=MUTED)


def course_card(c, week_label):
    img, d = frame(week_label)
    # eyebrow
    eyebrow = f"{c['region']}  ·  GenRank {c['cat_name'] or '산 및 등산로'} {c['rank']}위 / {c['total']}  ·  AI 추천 {len(c['quotes'])}곳 응답"
    d.text((72, 148), eyebrow, font=font(19), fill=SAGE)
    # title
    tf = font(64 if len(c["name"]) <= 14 else 54)
    lines = wrap(d, c["name"], tf, 640, 2)
    y = 180
    for ln in lines:
        bold(d, (70, y), ln, tf, INK, w=2)
        y += int(tf.size * 1.16)
    # big stat right
    big = f"−{c['max_down_pct']:.1f}%"
    bf = font(86)
    bx = 1128 - text_w(d, big, bf)
    bold(d, (bx, 164), big, bf, TERRA, w=2)
    d.text((bx + 4, 262), "최대 내리막 (500m 지속)", font=font(18), fill=MUTED)
    ang = math.degrees(math.atan(c["max_down_pct"] / 100.0))
    stat2 = f"경사각 {ang:.1f}°  ·  무릎 하중 {c['knee_load_ratio']:.1f}배"
    d.text((bx + 4, 290), stat2, font=font(21), fill=INK2)
    # bottom stats line above chart
    sy = max(y + 8, 300)
    ai = ""
    for e in c.get("ease", []):
        if e.get("source") != "GenRank AI 설명" and e.get("text"):
            ai = e["text"].replace("**", "")
            break
    if not ai:
        ai = c.get("entity_desc", "")
    ai = ai.replace("|", " · ").replace("  ", " ")
    aif = font(19)
    budget = 560
    ai_short = ai
    while text_w(d, ai_short + "…", aif) > budget and len(ai_short) > 4:
        ai_short = ai_short[:-1]
    if ai_short != ai:
        ai_short = ai_short.rstrip(" ,·~") + "…"
    d.text((72, sy), "AI의 말", font=font(18), fill=SAGE)
    d.text((146, sy), f"“{ai_short}”", font=aif, fill=INK2)
    stats = f"누적 상승 +{c['gain_m']}m   ·   거리 {c['dist_km']:.1f}km ({'편도' if c.get('oneway') else '왕복'})   ·   위험 등급 {c['risk']['label']}   ·   GenRank 점수 {c['score']:.1f}"
    d.text((72, sy + 36), stats, font=font(19), fill=INK2)
    # profile
    draw_profile(d, c, (80, 406, 1120, 536))
    d.text((80, 582), "실제 OpenStreetMap 보행로 최단 경로 · SRTM 30m 고도 · 500m 지속 구간 평균 경사 · 추정 단면", font=font(13), fill=MUTED)
    return img


def generic_card(kicker, title, sub, lines, week_label, extra=None):
    img, d = frame(week_label)
    d.text((72, 148), kicker, font=font(20), fill=SAGE)
    tf = font(64 if len(title) <= 18 else 52)
    y = 182
    for ln in wrap(d, title, tf, 1030, 2):
        bold(d, (70, y), ln, tf, INK, w=2)
        y += int(tf.size * 1.18)
    d.text((72, y + 8), sub, font=font(23), fill=INK2)
    yy = y + 70
    for ln in lines[:3]:
        d.text((72, yy), ln, font=font(21), fill=INK2)
        yy += 36
    if extra:
        extra(img, d)
    d.text((72, 578), "출처: GenRank.com API v2 · OpenStreetMap (ODbL) · SRTM 30m (OpenTopoData) · 무릎 하중 추정식 v1.0", font=font(13), fill=MUTED)
    return img


def main():
    meta = SNAP["meta"]
    week = meta["week_label"]
    courses = SNAP["courses"]
    hook = next(c for c in courses if c["slug"] == meta["top_reversal"][0])

    # per-course
    for c in courses:
        course_card(c, week).save(os.path.join(OUT, f"course-{c['slug']}.png"), optimize=True)

    # home
    img, d = frame(week)
    d.text((72, 146), "지형 분석 리포트 · AI 추천 vs 실제 경사", font=font(20), fill=SAGE)
    tlines = ["AI가 ‘가볍다’고 추천한 산,", "실제 내리막은 어땠을까요?"]
    yy = 178
    for ln in tlines:
        bold(d, (70, yy), ln, font(58), INK, w=2)
        yy += 70
    d.text((72, yy + 4), f"GenRank AI {len(meta['model_names'])}곳 추천 × 실제 보행로 × SRTM 30m 고도 — 한국 산·등산로 {len(courses)}곳", font=font(20), fill=INK2)
    d.text((72, yy + 40), f"‘부모님과’ 최대 내리막 10% 이하 {sum(1 for c in courses if c['max_down_pct'] <= 10)}곳 · ‘무릎 조심’ 12% 이상 {sum(1 for c in courses if c['max_down_pct'] >= 12)}곳 · 경사 체험관 무료", font=font(19), fill=INK2)
    bold(d, (72, yy + 78), f"오늘의 경사 주의 코스: {hook['name']}  −{hook['max_down_pct']:.1f}% · 무릎 하중 {hook['knee_load_ratio']:.1f}배 · {hook['ease_level']}개 AI 완만 신호", font(24), TERRA, w=1)
    draw_profile(d, hook, (80, 420, 1120, 540))
    d.text((72, 582), "출처: GenRank.com API v2 · OpenStreetMap (ODbL) · SRTM 30m (OpenTopoData) · 무릎 하중 추정식 v1.0", font=font(13), fill=MUTED)
    img.save(os.path.join(OUT, "home.png"), optimize=True)

    generic_card("코스 탐색", f"등산 코스 {len(courses)}곳,\n경사부터 보세요",
                 "최대 내리막 경사 · 누적 상승 · 무릎 하중 · AI 추천 근거를 한 화면에서",
                 ["필터: 전체 · 부모님과 (최대 10%↓) · 무릎 조심 (내리막 12%↑) · 반전 큰 순 · 초보·가벼운 언급",
                  "코스마다 고도·경사 단면도와 경사 체험관, 무릎 하중 계산기 제공"], week).save(os.path.join(OUT, "courses.png"), optimize=True)

    generic_card("코스 비교", "두세 곳을 나란히 놓고\n고르세요",
                 "고도 단면 · 최대 내리막 · 무릎 하중을 같은 눈금으로",
                 ["최대 3곳까지 골라 겹쳐 보는 고도 단면, 항목별 비교표, 가장 완만한 코스 요약",
                  "북마크·비교 목록은 브라우저 localStorage에만 저장됩니다"], week).save(os.path.join(OUT, "compare.png"), optimize=True)

    generic_card("무릎 건강 가이드", "데이터 출처와\n계산 방법",
                 "GenRank API v2 · OpenStreetMap · SRTM 30m — 모든 숫자의 근거와 한계",
                 [f"측정 주 {week} ({meta['week_start']} 에디션) · 방법론 v{meta['methodology_version']} · AI {len(meta['model_names'])}곳",
                  "최대 내리막 = 500m 지속 구간 평균 · 무릎 하중 = 1.2 + 0.08d + 0.003d² (35% 상한, 참고 추정)"], week).save(os.path.join(OUT, "methodology.png"), optimize=True)

    generic_card("나의 기록", "저장한 코스와\n비교 목록",
                 "북마크한 산행 코스와 비교 목록을 한 곳에서",
                 ["카드의 북마크·비교 아이콘으로 담고, 최대 내리막과 무릎 하중을 바로 확인",
                  "저장 정보는 서버로 전송되지 않고 이 브라우저에만 남습니다"], week).save(os.path.join(OUT, "saved.png"), optimize=True)

    print("OG images:", len(os.listdir(OUT)), "files in", OUT)


if __name__ == "__main__":
    main()
