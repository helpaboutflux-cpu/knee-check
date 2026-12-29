#!/usr/bin/env python3
"""Build src/snapshot.json for 무릎 괜찮아요? (KneeCheck).

Merges:
  * GenRank API v2 (real, cached under _build/raw/genrank):
      GET /runs?language=ko&weeks=2
      GET /categories/{key}/rankings?language=ko&limit=100&offset=...
      GET /categories/places-travel-mountains/questions?language=ko
      GET /questions/{slug}/results?language=ko   (5 mountain questions, 6 AI surfaces each)
      GET /entities/{id}/overview?language=ko     (per course entity)
  * _build/geometry.json  (OSM trail routes + SRTM 30m elevation, see build_geometry.py)

GENRANK_API_KEY is read from the environment only and never written anywhere.

Usage:
  python3 scripts/build_snapshot.py [--refresh]
"""
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_build", "raw", "genrank")
OUT = os.path.join(ROOT, "src", "snapshot.json")
BASE = "https://www.genrank.com/api/v2"
UA = "KneeCheck/1.0 (https://knee-check.helpaboutflux.workers.dev)"
KST = timezone(timedelta(hours=9))
REFRESH = "--refresh" in sys.argv

QUESTION_SLUGS = [
    "mountain-trails-beginners-ko",
    "mountains-hiking-ko",
    "travel-mountains-best-general",
    "travel-mountains-best-general-2",
    "hiking-destinations-breathtaking-ko",
]
EASE_PATTERNS = [
    r"초보자?(에게|에게는|도|용|추천|들을 위해)[^.]{0,24}(좋|적합|추천|괜찮|무난|쉬운|쉽)",
    r"초보\s*(등산객|산행|코스|입문)",
    r"가볍게|가벼운|가벼워",
    r"완만",
    r"쉬운|쉽게|쉬움",
    r"산책",
    r"가족\s*(산행|과 함께|나들이|단위)",
    r"부담\s*(없|이\s*적|적은|덜)",
    r"평지",
    r"경사가\s*(거의|완만)|거의\s*없",
    r"힘들지\s*않|편하게|편안한",
    r"무장애|유모차|휠체어",
]
EASE_NEGATIVE = ["빡셀", "빡세", "힘들", "어렵", "가파", "급경사", "험한", "위험", "체력이 필요", "만만치"]

_last_call = [0.0]


def api(path, name, force=False):
    os.makedirs(RAW, exist_ok=True)
    dest = os.path.join(RAW, name + ".json")
    if os.path.exists(dest) and not force:
        try:
            return json.load(open(dest, encoding="utf-8"))
        except Exception:  # noqa: BLE001
            pass
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY is not set")
    last = None
    for attempt in range(6):
        wait = 2.2 - (time.time() - _last_call[0])
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(BASE + path, headers={
                "Authorization": "Bearer " + key, "Accept": "application/json", "User-Agent": UA})
            _last_call[0] = time.time()
            with urllib.request.urlopen(req, timeout=40) as res:
                data = json.loads(res.read().decode("utf-8"))
                rem = res.headers.get("X-Quota-Remaining")
            with open(dest, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
            print(f"  fetched {name} (quota left {rem})", flush=True)
            return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                ra = e.headers.get("Retry-After") if e.headers else None
                try:
                    sec = int(ra) + 2
                except Exception:  # noqa: BLE001
                    sec = 25 + 10 * attempt
                print(f"  429 on {name}; waiting {sec}s", flush=True)
                time.sleep(sec)
                continue
            if e.code in (500, 502, 503):
                time.sleep(4 * (attempt + 1))
                continue
            raise
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2.5 * (attempt + 1))
    raise RuntimeError(f"GET {path} failed: {last}")


EMOJI_RE = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u2190-\u21FF]")


def clean(s, n=160):
    s = EMOJI_RE.sub("", str(s or ""))
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def norm(s):
    return "".join(ch for ch in unicodedata.normalize("NFKC", str(s or "")).lower() if ch.isalnum())


def week_label(week_start):
    d = datetime.strptime(week_start, "%Y-%m-%d")
    sat = d + timedelta(days=6)
    iso = sat.isocalendar()
    return f"{iso.year}-{iso.week:02d} 주"


def sentences(text):
    parts = re.split(r"(?<=[.!?])\s+|\n+", str(text or ""))
    return [" ".join(p.split()) for p in parts if p.strip()]


def match_terms(c):
    ent = c["entity"]
    terms = {ent, re.sub(r"\s*\(.*?\)", "", ent).strip()}
    return sorted([t for t in terms if len(t) >= 2], key=len, reverse=True)


STOP_TERMS = {"코스", "구간", "정상", "산행", "등산", "탐방", "길", "산", "서울", "구", "동"}


def broad_terms(c):
    ent = c["entity"]
    terms = set(match_terms(c))
    for sep in [" · ", "~", "·", " "]:
        for t in ent.split(sep):
            t = t.strip()
            if len(t) >= 2 and t not in STOP_TERMS:
                terms.add(t)
    return sorted(terms, key=len, reverse=True)


def mention_snippet(text, terms, limit=150):
    for sent in sentences(text):
        ns = norm(sent)
        for t in terms:
            if norm(t) and norm(t) in ns and len(norm(t)) >= 2:
                idx = sent.find(t)
                if idx < 0:
                    # normalized match (spacing/punctuation differs) -> fall back to whole sentence
                    return clean(sent, limit), t, sent
                local = sent[max(0, idx - 30): idx + len(t) + 55]
                if len(sent) <= limit:
                    snip = sent
                else:
                    snip = ("…" if idx > 55 else "") + sent[max(0, idx - 55): idx + len(t) + 80] + ("…" if idx + len(t) + 80 < len(sent) else "")
                return clean(snip, limit), t, local
    return None, None, ""


def has_ease(text):
    t = str(text or "")
    if not t:
        return []
    if any(n in t for n in EASE_NEGATIVE) and not any(w in t for w in ("쉬운", "완만한 길", "평지")):
        return []
    found = []
    for pat in EASE_PATTERNS:
        m = re.search(pat, t)
        if m:
            found.append(m.group(0)[:16])
    return found


def knee_ratio(d, cap=35.0):
    """Reference estimate: level walking = 1.2 × body weight; downhill adds 0.08·d + 0.003·d² (d in %, capped at 35)."""
    d = max(0.0, min(float(d), cap))
    return round(1.2 + 0.08 * d + 0.003 * d * d, 2)


def risk_grade(d):
    if d >= 30:
        return {"key": "very_high", "label": "매우 높음", "short": "매우 높음"}
    if d >= 20:
        return {"key": "high", "label": "높음", "short": "높음"}
    if d >= 12:
        return {"key": "care", "label": "주의", "short": "주의"}
    return {"key": "low", "label": "낮음", "short": "편안함"}


def main():
    cur = json.load(open(os.path.join(ROOT, "scripts", "courses.json"), encoding="utf-8"))["courses"]
    geo = json.load(open(os.path.join(ROOT, "_build", "geometry.json"), encoding="utf-8"))["courses"]

    runs = api("/runs?language=ko&weeks=2", "runs", force=REFRESH)
    done = sorted([r for r in runs.get("runs", []) if r.get("language") == "ko" and r.get("status") == "completed"],
                  key=lambda r: str(r.get("week_start")), reverse=True)
    latest = done[0]
    week_start = latest["week_start"]
    wlabel = week_label(week_start)

    # full rankings (100 per page)
    rankings = {}
    meta = {}
    for key in ("places-travel-mountains", "places-travel-parks"):
        rows = []
        page = {}
        for off in range(0, 500, 100):
            d = api(f"/categories/{key}/rankings?language=ko&limit=100&offset={off}", f"rank-{key}-{off}", force=REFRESH)
            page = d
            rows += d.get("rankings", [])
            if len(rows) >= d.get("total", 0) or not d.get("rankings"):
                break
        rankings[key] = rows
        meta[key] = {"week_start": page.get("week_start"), "previous_week": page.get("previous_week"),
                     "methodology_version": page.get("methodology_version"), "total": page.get("total"),
                     "name_ko": page.get("category", {}).get("name_ko")}

    q_meta = api("/categories/places-travel-mountains/questions?language=ko", "questions-mountains", force=REFRESH)
    q_results = {}
    for qs in QUESTION_SLUGS:
        q_results[qs] = api(f"/questions/{qs}/results?language=ko", f"q-{qs}", force=REFRESH)
    models = {m["model_id"]: m for m in q_results[QUESTION_SLUGS[0]].get("models", [])}

    # index entities from both rankings
    ent_index = {}
    for key, rows in rankings.items():
        for r in rows:
            ent_index.setdefault(r["name"], []).append((key, r))

    courses = []
    for c in cur:
        slug = c["slug"]
        g = geo.get(slug)
        if not g:
            print(f"SKIP {slug}: no geometry")
            continue
        found = ent_index.get(c["entity"])
        if not found:
            print(f"SKIP {slug}: entity {c['entity']} not in rankings")
            continue
        # prefer the declared category
        cat_key, row = next(((k, r) for k, r in found if k == c["category"]), found[0])
        ent_id = row["id"]
        ov = api(f"/entities/{ent_id}/overview?language=ko", f"overview-{ent_id}", force=REFRESH)
        ent = ov.get("entity", {})
        cats = {x["key"]: x for x in (ov.get("categories") or [])}
        mcat = cats.get("places-travel-mountains") or cats.get(cat_key) or {}
        pcat = cats.get("places-travel-parks") or {}

        # question-level AI consensus stats from overview
        qstats = []
        for q in ov.get("questions") or []:
            ms = q.get("models") or []
            mentioning = [m for m in ms if (m.get("mentions") or 0) > 0]
            qstats.append({
                "slug": q["slug"], "text": q.get("text"), "inclusion": q.get("inclusion_rate_4w"),
                "mean_rank": q.get("mean_rank"), "models_mentioning": len(mentioning),
                "models_total": len(ms),
                "models": [{"id": m["model_id"], "mentions": m.get("mentions"), "trials": m.get("trials"), "mean_rank": m.get("mean_rank")} for m in ms if (m.get("mentions") or 0) > 0],
            })
        qstats.sort(key=lambda x: (-(x["inclusion"] or 0), x["mean_rank"] or 99))

        terms = match_terms(c)
        bterms = broad_terms(c)
        quotes = []
        seen_models = set()
        citations = []
        seen_cit = set()
        for qs in QUESTION_SLUGS:
            res = q_results[qs]
            for resp in res.get("responses", []):
                mid = resp.get("model_id")
                hit = next((e for e in resp.get("entities", []) if e.get("id") == ent_id), None)
                snip, term, local = mention_snippet(resp.get("response_text", ""), bterms if hit else terms)
                matched = bool(hit) or bool(snip)
                if not matched:
                    continue
                for ct in (resp.get("citations") or [])[:8]:
                    u = ct.get("url")
                    if u and u not in seen_cit and len(citations) < 6:
                        seen_cit.add(u)
                        citations.append({"url": u, "domain": ct.get("domain"), "title": clean(ct.get("title"), 90)})
                if mid in seen_models:
                    continue
                m = models.get(mid, {})
                quotes.append({
                    "q": qs, "q_text": res.get("question", {}).get("text"),
                    "model": m.get("name", mid), "model_id": mid,
                    "rank": hit.get("rank") if hit else None, "role": hit.get("role") if hit else "mention",
                    "snippet": snip, "local": local,
                })
                seen_models.add(mid)

        desc = clean(ent.get("description"), 200)
        ease = []
        desc_ease = has_ease(desc)
        if desc_ease:
            ease.append({"source": "GenRank AI 설명", "text": desc, "words": desc_ease})
        for q in quotes:
            if q.get("snippet") and q.get("role") != "mention":
                w = has_ease(q.get("local") or q["snippet"])
                if w and len(ease) < 4:
                    ease.append({"source": q["model"], "text": q["snippet"], "words": w})
        # 초보자 코스 질문에서 "답변 엔티티"로 추천됐고, 부정 표현 없이 언급된 경우만 신호로 인정
        beg = next((q for q in qstats if q["slug"] == "mountain-trails-beginners-ko"), None)
        beg_quotes = [q for q in quotes if q["q"] == "mountain-trails-beginners-ko" and q.get("role") != "mention"]
        beg_signal = bool(beg_quotes and any((q.get("snippet") or "") and not any(n in (q.get("local") or q["snippet"]) for n in EASE_NEGATIVE) for q in beg_quotes))
        ease_level = (1 if desc_ease else 0) + (1 if any(e["source"] != "GenRank AI 설명" for e in ease) else 0) + (1 if beg_signal else 0)

        md = g["max_down_pct"]
        ratio = knee_ratio(md)
        rev = round(md + 14.0 * ease_level, 1)
        grade = risk_grade(md)

        dist_km = g["dist_km"]
        gain = g["gain_m"]
        oneway = bool(g.get("oneway"))
        one_way_h = dist_km / 4.0 + gain / 600.0
        rt_min = int(round((one_way_h if oneway else one_way_h * 2) * 60 / 5) * 5)

        courses.append({
            "slug": slug, "name": c["name"], "short": c["short"], "region": c["region"],
            "entity": ent.get("name") or c["entity"], "entity_slug": ent.get("slug") or row.get("slug"),
            "entity_id": ent_id, "entity_desc": desc,
            "rank": mcat.get("rank") or row.get("rank"), "score": mcat.get("score") or row.get("score"),
            "mentions_4w": mcat.get("mentions_4w"), "total": mcat.get("total") or meta.get(cat_key, {}).get("total"),
            "prev_rank": row.get("previous_rank"), "cat_key": mcat.get("key") or cat_key, "cat_name": mcat.get("name_ko"),
            "parks_rank": pcat.get("rank"), "parks_total": pcat.get("total"), "parks_score": pcat.get("score"),
            "qstats": qstats[:5], "quotes": quotes[:6], "citations": citations,
            "ease": ease, "ease_level": ease_level, "beg_signal": beg_signal,
            "sources": [{"domain": s["domain"], "answers": s.get("answers"), "questions": s.get("questions")} for s in (ov.get("sources") or [])[:5]],
            "co_mentions": [{"name": clean(x["name"], 60), "slug": x.get("slug"), "answers": x.get("answers")} for x in (ov.get("co_mentions") or [])[:5]],
            "trend": next((t.get("points") for t in (ov.get("trend") or []) if t.get("category", {}).get("key") == "places-travel-mountains"), None),
            # geometry
            "dist_km": dist_km, "gain_m": gain, "loss_m": g["loss_m"], "min_ele_m": g["min_ele_m"], "max_ele_m": g["max_ele_m"],
            "avg_grade_pct": g["avg_grade_pct"], "max_up_pct": g["max_up_pct"], "max_down_pct": md,
            "steep_km": g["steep_km"], "steep_from_km": g["steep_from_km"], "steep_to_km": g["steep_to_km"],
            "steep_share": g["steep_share"], "window_m": g["window_m"], "oneway": oneway,
            "raw_max_up_pct": g["raw_max_up_pct"], "raw_max_down_pct": g["raw_max_down_pct"],
            "knee_load_ratio": ratio, "risk": grade, "reversal_score": rev, "rt_min": rt_min,
            "elev_source": g["elev_source"], "n_pts": g["n_pts"],
            "start_name": c["start_name"], "end_name": c["end_name"],
            "start": g["start"], "end": g["end"], "route_start": g["route_start"], "route_end": g["route_end"],
            "profile": g["profile"],
        })

    # alternatives: 2 gentler courses, preferring the same region group
    def region_group(region):
        return str(region).split()[0] if region else ""

    for c in courses:
        cands = [x for x in courses if x["slug"] != c["slug"] and x["max_down_pct"] < c["max_down_pct"] - 2]
        if len(cands) < 2:
            cands = [x for x in courses if x["slug"] != c["slug"]]
        cands.sort(key=lambda x: (0 if region_group(x["region"]) == region_group(c["region"]) else 1,
                                  abs(x["max_down_pct"] - c["max_down_pct"]) + (0 if x["max_down_pct"] <= c["max_down_pct"] else 8),
                                  -x["max_down_pct"]))
        c["alternatives"] = [x["slug"] for x in cands[:2]]

    courses.sort(key=lambda x: (x["rank"] or 999))
    top_reversal = sorted(courses, key=lambda x: -x["reversal_score"])[:3]

    pq = [q for q in (q_meta.get("questions") or []) if q.get("slug") in QUESTION_SLUGS]
    q_out = []
    for q in pq:
        res = q_results[q["slug"]]
        q_out.append({
            "slug": q["slug"], "text": q.get("text"), "weeks_measured": q.get("weeks_measured"),
            "models": [{"name": m.get("name"), "id": m["model_id"], "weight": m.get("weight")} for m in res.get("models", [])],
            "answers": len(res.get("responses", [])),
        })
    # one response excerpt per question (for methodology / evidence context)
    for q in q_out:
        res = q_results[q["slug"]]
        resp = next((r for r in res.get("responses", []) if r.get("response_text")), None)
        if resp:
            m = models.get(resp["model_id"], {})
            q["sample"] = {"model": m.get("name"), "measured_at": resp.get("measured_at"), "text": clean(resp.get("response_text"), 320)}

    snap = {
        "meta": {
            "app": "무릎 괜찮아요? (KneeCheck)",
            "version": "1.0.0",
            "week_start": week_start, "week_label": wlabel, "edition": f"{wlabel} · {week_start} 에디션",
            "methodology_version": latest.get("methodology_version") or q_results[QUESTION_SLUGS[0]].get("methodology_version"),
            "measured_from": latest.get("started_at"), "measured_to": latest.get("completed_at"),
            "generated_at": datetime.now(KST).isoformat(timespec="seconds"),
            "genrank_base": "https://www.genrank.com/api/v2",
            "genrank_web": "https://www.genrank.com/ko-kr",
            "categories": meta,
            "questions": q_out,
            "model_names": [m.get("name") for m in q_results[QUESTION_SLUGS[0]].get("models", [])],
            "knee_formula": "ratio(d) = 1.2 + 0.08·d + 0.003·d²  (d = 최대 내리막 경사도 %, 35% 상한)",
            "elev_sources": sorted(list({c["elev_source"] for c in courses})),
            "top_reversal": [x["slug"] for x in top_reversal],
            "basis": "GenRank API v2 · OpenStreetMap(ODbL) · SRTM 30m (OpenTopoData) / Open-Meteo Elevation",
        },
        "courses": courses,
    }
    json.dump(snap, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    size = os.path.getsize(OUT)
    print(f"\nSNAPSHOT {OUT}  {size/1024:.0f}KB  courses={len(courses)}  week={wlabel} ({week_start})  m={snap['meta']['methodology_version']}")
    print("\nTop reversal:")
    for x in top_reversal:
        print(f"  {x['name']:<24} maxDown {x['max_down_pct']:>5.1f}%  ratio {x['knee_load_ratio']:>4.1f}x  ease {x['ease_level']}  rev {x['reversal_score']:<5} | AI: {clean((x['ease'][0]['text'] if x['ease'] else ''), 60)}")
    print("\nAll courses:")
    for x in courses:
        print(f"  #{x['rank']:<3} {x['slug']:<26} down {x['max_down_pct']:>5.1f}% risk {x['risk']['label']:<4} rev {x['reversal_score']:>5} ease {x['ease_level']} quotes {len(x['quotes'])} alt {x['alternatives']}")


if __name__ == "__main__":
    main()
