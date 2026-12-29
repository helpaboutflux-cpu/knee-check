#!/usr/bin/env python3
"""Build real trail geometry + elevation profile for every course in scripts/courses.json.

Sources (both free, no API key):
  1. OpenStreetMap via Overpass API  — actual walkable path graph (path/footway/steps/track + streets),
     shortest walking path from trailhead to summit/peak via Dijkstra.
  2. Open-Meteo Elevation API      — Copernicus DEM elevation for the sampled points (max 100 per call).

Raw responses are cached under _build/raw (git-ignored). Output: _build/geometry.json

Usage:
  python3 scripts/build_geometry.py [--only slug1,slug2] [--force]
"""
import heapq
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_OSM = os.path.join(ROOT, "_build", "raw", "osm")
RAW_ELEV = os.path.join(ROOT, "_build", "raw", "elev")
OUT = os.path.join(ROOT, "_build", "geometry.json")
UA = "KneeCheck/1.0 (https://knee-check.helpaboutflux.workers.dev; trail profile builder)"

HIGHWAY_RE = "^(path|footway|steps|track|pedestrian|bridleway|residential|service|unclassified|living_street|tertiary|secondary|primary|road)$"


def http_json(url, data=None, timeout=90, retries=4, label=""):
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 504):
                time.sleep(8 * (attempt + 1))
                continue
            time.sleep(3 * (attempt + 1))
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"{label} failed: {last}")


OVERPASS_MIRRORS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]


def overpass(query, label):
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    last = None
    for base in OVERPASS_MIRRORS:
        try:
            return http_json(base, data=data, timeout=70, retries=1, label=f"{label} @ {base}")
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"    mirror failed: {base.split('/')[2]} - {str(e)[:80]}", flush=True)
            time.sleep(1)
    raise RuntimeError(f"all overpass mirrors failed: {last}")


def haversine(a, b):
    R = 6371000.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp = p2 - p1
    dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def build_graph(osm):
    nodes = {}
    ways = []
    for el in osm.get("elements", []):
        if el.get("type") == "node":
            nodes[el["id"]] = (el["lat"], el["lon"])
        elif el.get("type") == "way":
            ways.append(el)
    adj = {}
    for w in ways:
        tags = w.get("tags") or {}
        if (tags.get("access") or "").lower() in ("no", "private"):
            continue
        if "비법정" in (tags.get("name") or ""):
            continue
        nds = w.get("nodes") or []
        for a, b in zip(nds, nds[1:]):
            if a in nodes and b in nodes and a != b:
                d = haversine(nodes[a], nodes[b])
                adj.setdefault(a, []).append((b, d))
                adj.setdefault(b, []).append((a, d))
    return nodes, adj


def components(adj):
    seen = set()
    comps = []
    for n in adj:
        if n in seen:
            continue
        stack = [n]
        seen.add(n)
        comp = []
        while stack:
            u = stack.pop()
            comp.append(u)
            for v, _ in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        comps.append(comp)
    return comps


def dijkstra(adj, s, e):
    dist = {s: 0.0}
    prev = {}
    pq = [(0.0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if d != dist.get(u):
            continue
        if u == e:
            break
        for v, w in adj.get(u, []):
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd, v))
    if e not in dist:
        return None, None
    path = [e]
    while path[-1] != s:
        path.append(prev[path[-1]])
    path.reverse()
    return path, dist[e]


def route_course(c):
    """Fetch OSM walk graph around the course bbox and find the shortest walking path."""
    (slat, slon), (elat, elon) = c["start"], c["end"]
    pad_lat = 0.02 + abs(elat - slat) * 0.06
    pad_lon = 0.02 + abs(elon - slon) * 0.06
    lat0, lat1 = min(slat, elat) - pad_lat, max(slat, elat) + pad_lat
    lon0, lon1 = min(slon, elon) - pad_lon, max(slon, elon) + pad_lon
    query = (
        f'[out:json][timeout:60];'
        f'way["highway"~"{HIGHWAY_RE}"]({lat0:.5f},{lon0:.5f},{lat1:.5f},{lon1:.5f});'
        f'(._;>;);out body;'
    )
    osm = overpass(query, f"overpass {c['slug']}")
    nodes, adj = build_graph(osm)
    if not adj:
        raise RuntimeError("empty OSM graph")
    comps = components(adj)
    start, end = tuple(c["start"]), tuple(c["end"])
    best = None
    for comp in comps:
        if len(comp) < 4:
            continue
        # nearest node in this component to start & end
        ns = min(comp, key=lambda n: haversine(nodes[n], start))
        ne = min(comp, key=lambda n: haversine(nodes[n], end))
        ds = haversine(nodes[ns], start)
        de = haversine(nodes[ne], end)
        if de > 300:
            continue
        score = ds + de * 2
        if best is None or score < best[0]:
            best = (score, ns, ne, ds, de)
    if best is None:
        raise RuntimeError("no connected trail component near start/end")
    _, ns, ne, ds, de = best
    path, total = dijkstra(adj, ns, ne)
    if path is None:
        raise RuntimeError("no path between trailhead and target")
    return osm, nodes, path, total, ds, de, (lat0, lat1, lon0, lon1)


def resample(nodes, path, n_pts):
    pts = [nodes[i] for i in path]
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + haversine(a, b))
    total = cum[-1]
    if total <= 0:
        raise RuntimeError("zero-length route")
    out = []
    j = 0
    for k in range(n_pts):
        target = total * k / (n_pts - 1)
        while j < len(cum) - 2 and cum[j + 1] < target:
            j += 1
        seg = cum[j + 1] - cum[j] if len(cum) > j + 1 else 0.0
        t = 0.0 if seg == 0 else max(0.0, min(1.0, (target - cum[j]) / seg))
        lat = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t
        lon = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
        out.append((round(lat, 5), round(lon, 5)))
    return out, total


def fetch_elevation(points, label):
    """SRTM 30 m via OpenTopoData (1 req/s, <=100 locations), fallback: Open-Meteo Copernicus DEM 90 m."""
    locs = "|".join(f"{p[0]:.5f},{p[1]:.5f}" for p in points)
    try:
        d = http_json(
            "https://api.opentopodata.org/v1/srtm30m?locations=" + urllib.parse.quote(locs),
            timeout=60, retries=2, label=label + " (opentopodata)",
        )
        res = d.get("results") or []
        if len(res) == len(points) and all(r.get("elevation") is not None for r in res):
            return [round(float(r["elevation"]), 1) for r in res], "SRTM 30m (OpenTopoData)"
    except Exception as e:  # noqa: BLE001
        print(f"    srtm failed ({str(e)[:70]}), falling back to Open-Meteo", flush=True)
    lats = ",".join(f"{p[0]:.5f}" for p in points)
    lons = ",".join(f"{p[1]:.5f}" for p in points)
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}"
    d = http_json(url, timeout=60, label=label + " (open-meteo)")
    el = d.get("elevation")
    if not isinstance(el, list) or len(el) != len(points):
        raise RuntimeError(f"bad elevation response: {str(d)[:200]}")
    return [round(float(x), 1) for x in el], "Open-Meteo Copernicus DEM 90m"


def build_course(c, force=False):
    os.makedirs(RAW_OSM, exist_ok=True)
    os.makedirs(RAW_ELEV, exist_ok=True)
    slug = c["slug"]
    osm_path = os.path.join(RAW_OSM, slug + ".json")
    elev_path = os.path.join(RAW_ELEV, slug + ".json")
    meta_path = os.path.join(RAW_OSM, slug + ".route.json")

    if force or not os.path.exists(osm_path):
        osm, nodes, path, total, ds, de, bbox = route_course(c)
        json.dump(osm, open(osm_path, "w", encoding="utf-8"), ensure_ascii=False)
        json.dump(
            {"path": path, "total": total, "start_snap_m": ds, "end_snap_m": de, "bbox": bbox},
            open(meta_path, "w", encoding="utf-8"),
            ensure_ascii=False,
        )
    else:
        osm = json.load(open(osm_path, encoding="utf-8"))
        if os.path.exists(meta_path):
            meta = json.load(open(meta_path, encoding="utf-8"))
            path, total, ds, de = meta["path"], meta["total"], meta["start_snap_m"], meta["end_snap_m"]
        else:
            nodes, adj = build_graph(osm)
            comps = components(adj)
            start, end = tuple(c["start"]), tuple(c["end"])
            best = None
            for comp in comps:
                ns = min(comp, key=lambda n: haversine(nodes[n], start))
                ne = min(comp, key=lambda n: haversine(nodes[n], end))
                ds = haversine(nodes[ns], start)
                de = haversine(nodes[ne], end)
                if de > 300:
                    continue
                score = ds + de * 2
                if best is None or score < best[0]:
                    best = (score, ns, ne, ds, de)
            _, ns, ne, ds, de = best
            path, total = dijkstra(adj, ns, ne)
            json.dump({"path": path, "total": total, "start_snap_m": ds, "end_snap_m": de},
                      open(meta_path, "w", encoding="utf-8"), ensure_ascii=False)

    nodes = {el["id"]: (el["lat"], el["lon"]) for el in osm["elements"] if el.get("type") == "node"}
    dist_km = total / 1000.0
    # 16~30 sample points (~125 m apart on short trails, ~320 m on long ones)
    n_pts = int(min(30, max(16, round(total / 130.0))))
    pts, _ = resample(nodes, path, n_pts)

    if force or not os.path.exists(elev_path):
        elev, elev_src = fetch_elevation(pts, f"elevation {slug}")
        time.sleep(1.1)
        json.dump({"points": pts, "elevation": elev, "source": elev_src}, open(elev_path, "w", encoding="utf-8"))
    else:
        cache = json.load(open(elev_path, encoding="utf-8"))
        pts = [tuple(p) for p in cache["points"]]
        elev = cache["elevation"]
        elev_src = cache.get("source", "Open-Meteo Copernicus DEM 90m")

    # profile (raw DEM elevation) + light 3-point smoothing for slope statistics
    profile = []
    for i, (p, e) in enumerate(zip(pts, elev)):
        km = dist_km * i / (len(pts) - 1)
        profile.append({"km": round(km, 2), "ele": e})
    n = len(elev)
    e_s = [elev[0]] + [(elev[i - 1] + 2 * elev[i] + elev[i + 1]) / 4.0 for i in range(1, n - 1)] + [elev[-1]]
    segs = []
    for i in range(n - 1):
        d_m = haversine(pts[i], pts[i + 1])
        de = e_s[i + 1] - e_s[i]
        slope = (de / d_m * 100.0) if d_m > 0 else 0.0
        segs.append({"km0": profile[i]["km"], "km1": profile[i + 1]["km"], "d_m": d_m, "slope": slope})
        profile[i + 1]["slope"] = round(slope, 1)
    profile[0]["slope"] = profile[1]["slope"] if n > 1 else 0.0

    # sustained grade: steepest average grade over a window of >= 500 m (or 40% of a short route)
    win_m = min(500.0, total * 0.4)
    cum = [0.0]
    for i in range(n - 1):
        cum.append(cum[-1] + segs[i]["d_m"])
    best_up = (-1e9, 0, 0)
    best_dn = (-1e9, 0, 0)
    for i in range(n - 1):
        if cum[-1] - cum[i] < win_m - 1e-9:
            continue
        j = i + 1
        while j < n and (cum[j] - cum[i]) < win_m:
            j += 1
        if j >= n:
            continue
        d_m = cum[j] - cum[i]
        if d_m <= 0:
            continue
        sl = (e_s[j] - e_s[i]) / d_m * 100.0
        if sl > best_up[0]:
            best_up = (sl, i, j)
        if -sl > best_dn[0]:
            best_dn = (-sl, i, j)

    oneway = bool(c.get("oneway"))
    if oneway:
        md_sl, i_dn, j_dn = best_dn
        max_down_pct = round(max(0.0, md_sl), 1)
    else:
        md_sl, i_dn, j_dn = best_up
        max_down_pct = round(max(0.0, md_sl), 1)
    max_up_pct = round(max(best_up[0], 0.0), 1)
    gain = sum(elev[i + 1] - elev[i] for i in range(n - 1) if elev[i + 1] > elev[i])
    loss = sum(elev[i] - elev[i + 1] for i in range(n - 1) if elev[i] > elev[i + 1])
    raw_slopes = [(elev[i + 1] - elev[i]) / segs[i]["d_m"] * 100.0 for i in range(n - 1)]
    steep_from_km = profile[i_dn]["km"]
    steep_to_km = profile[j_dn]["km"]
    steep_km = round((steep_from_km + steep_to_km) / 2, 2)
    steep_share = sum(segs[k]["d_m"] for k in range(n - 1) if abs(segs[k]["slope"]) >= 15.0) / total
    # raw (unsmoothed) single-segment extremes, kept for transparency/methodology only
    raw_max_up = round(max(raw_slopes), 1) if raw_slopes else 0.0
    raw_max_down = round(max(-x for x in raw_slopes), 1) if raw_slopes else 0.0
    return {
        "slug": slug,
        "dist_km": round(dist_km, 2),
        "n_pts": len(pts),
        "min_ele_m": round(min(elev), 1),
        "max_ele_m": round(max(elev), 1),
        "gain_m": round(gain),
        "loss_m": round(loss),
        "max_up_pct": max_up_pct,
        "max_down_pct": max_down_pct,
        "avg_grade_pct": round(gain / (dist_km * 1000.0) * 100.0, 1),
        "steep_km": steep_km,
        "steep_from_km": steep_from_km,
        "steep_to_km": steep_to_km,
        "steep_share": round(steep_share, 3),
        "window_m": round(win_m),
        "oneway": oneway,
        "raw_max_up_pct": raw_max_up,
        "raw_max_down_pct": raw_max_down,
        "start": list(c["start"]),
        "end": list(c["end"]),
        "route_start": [round(nodes[path[0]][0], 5), round(nodes[path[0]][1], 5)],
        "route_end": [round(nodes[path[-1]][0], 5), round(nodes[path[-1]][1], 5)],
        "start_snap_m": round(ds),
        "end_snap_m": round(de),
        "elev_source": elev_src,
        "profile": profile,
    }


def main():
    cur = json.load(open(os.path.join(ROOT, "scripts", "courses.json"), encoding="utf-8"))
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    force = "--force" in sys.argv
    geo = {}
    if os.path.exists(OUT) and not only:
        geo = json.load(open(OUT, encoding="utf-8")).get("courses", {})
    elif os.path.exists(OUT):
        geo = json.load(open(OUT, encoding="utf-8")).get("courses", {})
    for c in cur["courses"]:
        if only and c["slug"] not in only:
            continue
        t0 = time.time()
        try:
            g = build_course(c, force=force)
        except Exception as e:  # noqa: BLE001
            print(f"FAIL {c['slug']}: {e}", flush=True)
            continue
        geo[c["slug"]] = g
        print(
            f"OK {c['slug']:<26} {g['dist_km']:>5.2f}km pts={g['n_pts']:>2} "
            f"↑{g['gain_m']:>4}m ↓{g['loss_m']:>4}m avg={g['avg_grade_pct']:>4.1f}% "
            f"maxDown={g['max_down_pct']:>5.1f}% @{g['steep_from_km']}-{g['steep_to_km']}km "
            f"ele {g['min_ele_m']:.0f}~{g['max_ele_m']:.0f}m snap={g['start_snap_m']}m/{g['end_snap_m']}m ({time.time()-t0:.1f}s)",
            flush=True,
        )
        json.dump({"courses": geo}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"\nTOTAL {len(geo)} courses -> {OUT}")


if __name__ == "__main__":
    main()
