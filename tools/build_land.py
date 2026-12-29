"""Writes land.js: the real shape of the 14 counties, their hills and their highways, in miles from the middle of the map.

  python3 tools/build_land.py <counties.json> <heights.json> <states.json> <state counties.json> <state heights.json> <roads.json> [...]

counties.json is the Census TIGERweb county layer; roads are its Transportation layers 1 and 3 (interstates, US highways);
heights are USGS 3DEP samples in metres on a grid. All three are public domain. Needs numpy, scipy and contourpy.
"""
import base64, json, math, pathlib, sys
import numpy as np, contourpy
from scipy import ndimage as nd

counties, heights, states, others, wide, *roads = [json.load(open(p)) for p in sys.argv[1:]]
W, S, E, N = heights["bbox"]
lon0, lat0 = (W + E) / 2, (S + N) / 2
KX, KY = 69.17 * math.cos(math.radians(lat0)), 69.0
mile = lambda p: ((p[0] - lon0) * KX, (lat0 - p[1]) * KY)            # y runs south, as a screen does
r2 = lambda pts: [round(v, 2) for p in pts for v in p]

def slim(pts, tol):
    """Douglas and Peucker: drop the points a line does not need."""
    if len(pts) < 3: return list(pts)
    (ax, ay), (bx, by) = pts[0], pts[-1]
    d, L = 0, math.hypot(bx - ax, by - ay)
    for i, (x, y) in enumerate(pts[1:-1], 1):
        e = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L if L else math.hypot(x - ax, y - ay)
        if e > d: d, k = e, i
    return slim(pts[:k + 1], tol)[:-1] + slim(pts[k:], tol) if d > tol else [pts[0], pts[-1]]

rings = []
for f in counties["features"]:
    g = f["geometry"]; polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    rings.append((f["properties"]["NAME"].replace(" County", ""), [mile(p) for p in max((q[0] for q in polys), key=len)]))

TW, TH = (E - W) * KX, (N - S) * KY
nx, ny = heights["nx"], heights["ny"]
z = np.array([np.nan if v is None else v for v in heights["z"]], float).reshape(ny, nx)
gap = np.isnan(z)
if gap.any(): z = z[tuple(nd.distance_transform_edt(gap, return_indices=True, return_distances=False))]
z = nd.gaussian_filter(np.maximum(z, 0), 0.8)

# the ground inside the 14 counties, and the line round all of them together
F = 5; mx, my = int(TW * F) + 21, int(TH * F) + 21                    # five cells to the mile
X, Y = (np.arange(mx) - 10) / F - TW / 2, (np.arange(my) - 10) / F - TH / 2
inside = np.zeros((my, mx), bool)
for _, ring in rings:
    for j, y in enumerate(Y):
        xs = sorted(x0 + (y - y0) * (x1 - x0) / (y1 - y0) for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]) if (y0 > y) != (y1 > y))
        for a, b in zip(xs[::2], xs[1::2]): inside[j] |= (X >= a) & (X <= b)
inside = nd.binary_fill_holes(nd.binary_closing(inside, iterations=3))
edge = max(contourpy.contour_generator(X, Y, nd.gaussian_filter(inside.astype(float), 0.7)).lines(0.5), key=len)
corners = np.array([p for _, ring in rings for p in ring])
coast = []
for p in edge[::3]:
    d = np.hypot(*(corners - p).T); k = d.argmin(); q = tuple(corners[k]) if d[k] < 0.5 else tuple(p)
    if not coast or math.hypot(q[0] - coast[-1][0], q[1] - coast[-1][1]) > 0.35: coast.append(q)

def held(x, y):
    i, j = int(round((x + TW / 2) * F)) + 10, int(round((y + TH / 2) * F)) + 10
    return 0 <= i < mx and 0 <= j < my and inside[j, i]
def kept(line):
    """The parts of a line that lie inside the counties."""
    out, run = [], []
    for p in line:
        if held(*p): run.append(tuple(p))
        else:
            if len(run) > 1: out.append(run)
            run = []
    return out + ([run] if len(run) > 1 else [])

lines = []
for layer in roads:
    for f in layer["features"]:
        g = f["geometry"]
        for part in ([g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]):
            pts = [mile(p) for p in part]; fine = [pts[0]]
            for a, b in zip(pts, pts[1:]):                             # short steps, so a road stops at the border
                n = max(1, int(math.dist(a, b) / 0.4)); fine += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
            for k in kept(fine):
                if sum(math.dist(a, b) for a, b in zip(k, k[1:])) > 1.2: lines.append(r2(slim(k, 0.1)))

cx, cy = 220, 164                                                       # the heights the page draws, in tenths of a metre
low = nd.map_coordinates(nd.gaussian_filter(z, 0.5), np.meshgrid(np.linspace(0, ny - 1, cy), np.linspace(0, nx - 1, cx), indexing="ij"), order=1)
def pack(z, cx):
    """Each height as its distance from what the neighbours west and north lead you to expect: high bytes, then low bytes. app.js undoes it."""
    h = [int(v) for v in (np.clip(z, 0, 6000) * 10).round().astype("<u2").ravel()]
    lo, hi = bytearray(), bytearray()
    for i, v in enumerate(h):
        guess = (h[i - 1] + h[i - cx] - h[i - cx - 1] if i >= cx else h[i - 1]) if i % cx else (h[i - cx] if i else 0)
        d = (v - guess) & 65535
        d = d - 65536 if d > 32767 else d
        d = ((d << 1) ^ (d >> 15)) & 65535
        lo.append(d & 255)
        hi.append(d >> 8)
    return base64.b64encode(bytes(hi + lo)).decode()
packed = pack(low, low.shape[1])
land = {"w": round(TW, 2), "h": round(TH, 2), "lon0": round(lon0, 5), "lat0": round(lat0, 5), "kx": round(KX, 4), "ky": KY,
        "counties": [{"name": n, "ring": r2(slim(ring, 0.06))} for n, ring in rings], "coast": r2(coast), "roads": lines,
        "cx": cx, "cy": cy, "packed": packed}
# Pennsylvania and New Jersey, for the opening and for what lies around the 14
outer = lambda g: [r[0] for r in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"])]
w0, s0, e0, n0 = wide["bbox"]; ours = {f["properties"]["GEOID"] for f in counties["features"]}
zw = np.array([np.nan if v is None else v for v in wide["z"]], float).reshape(wide["ny"], wide["nx"]); hole = np.isnan(zw)
zw = zw[tuple(nd.distance_transform_edt(hole, return_indices=True, return_distances=False))]; zw = nd.gaussian_filter(np.clip(zw, 0, 6000), 0.45)
fx, fy = wide["nx"] * 2 - 1, wide["ny"] * 2 - 1
zw = nd.map_coordinates(zw, np.meshgrid(np.linspace(0, wide["ny"] - 1, fy), np.linspace(0, wide["nx"] - 1, fx), indexing="ij"), order=3)
(ax, ay), (bx, by) = mile((w0, n0)), mile((e0, s0))
land["around"] = {"x": round((ax + bx) / 2, 2), "y": round((ay + by) / 2, 2), "w": round(bx - ax, 2), "h": round(by - ay, 2), "cx": fx, "cy": fy,
    "states": [{"name": f["properties"]["NAME"], "rings": [r2([mile(p) for p in r]) for r in outer(f["geometry"]) if len(r) > 8]} for f in sorted(states["features"], key=lambda f: f["properties"]["NAME"] != "Pennsylvania")],
    "counties": [r2(slim([mile(p) for p in r], 0.35)) for f in others["features"] if f["properties"]["GEOID"] not in ours for r in outer(f["geometry"])],
    "packed": pack(zw, zw.shape[1])}
out = pathlib.Path(__file__).resolve().parent.parent / "land.js"
out.write_text("/* The real ground: county lines and highways from the Census, heights from the USGS. Made by tools/build_land.py. */\nwindow.LAND = " + json.dumps(land, separators=(",", ":")) + ";\n")
print(f"{out.stat().st_size / 1024:.0f} KB, {TW:.0f} by {TH:.0f} miles, {len(lines)} roads ({sum(len(c) // 2 for c in lines)}), coast {len(coast)}, rings {sum(len(c['ring']) // 2 for c in land['counties'])}, highest {z.max():.0f} m")
