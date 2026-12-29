"""Adds what the page needs to trace a path to the four diagrams in how.html, and changes no word of them.

Each box and its words become a group with a number. Each line gets the number of the wiring it belongs to, and
each wiring lists the boxes it comes from and goes to, read off the drawing: a wiring is a set of lines that touch,
its targets are the boxes its arrowheads reach, and its sources are the other boxes it touches.
Run it again after changing a diagram: python3 tools/annotate_diagrams.py
"""
import json, re, sys

page = sys.argv[1] if len(sys.argv) > 1 else "how.html"
html = open(page, encoding="utf-8").read()
TAG = re.compile(r"<(rect|text|path|line)\b([^>]*)>(.*?)</\1>", re.S)

def attr(s, name):
    m = re.search(rf'(?<![\w-]){name}="([^"]*)"', s)
    return m.group(1) if m else None

def points(d):
    subs, x, y = [], 0.0, 0.0
    for cmd, args in re.findall(r"([MHVL])([^MHVLz]*)", d):
        n = [float(v) for v in re.findall(r"-?[\d.]+", args)]
        if cmd == "M": x, y = n[0], n[1]; subs.append([(x, y)])
        elif cmd == "H": x = n[0]; subs[-1].append((x, y))
        elif cmd == "V": y = n[0]; subs[-1].append((x, y))
        else: x, y = n[0], n[1]; subs[-1].append((x, y))
    return subs

def on(p, a, b, tol=1.6):
    return min(a[0], b[0]) - tol <= p[0] <= max(a[0], b[0]) + tol and min(a[1], b[1]) - tol <= p[1] <= max(a[1], b[1]) + tol

def annotate(svg):
    svg = re.sub(r"</?g\b[^>]*>", "", svg)   # a diagram that was done before is done afresh
    svg = re.sub(r' data-w="\d+"| data-links="[^"]*"', "", svg)
    head, body = svg[: svg.index("</defs>") + 7], svg[svg.index("</defs>") + 7 : svg.rindex("</svg>")]
    items = [(m.group(1), m.group(2), m.group(0)) for m in TAG.finditer(body)]
    assert re.sub(r"\s+", "", "".join(i[2] for i in items)) == re.sub(r"\s+", "", body), "something in the diagram was not read"
    boxes = [dict(x=float(attr(a, "x")), y=float(attr(a, "y")), w=float(attr(a, "width")), h=float(attr(a, "height"))) for t, a, _ in items if t == "rect"]
    inside = lambda b, x, y, t=0.0: b["x"] - t <= x <= b["x"] + b["w"] + t and b["y"] - t <= y <= b["y"] + b["h"] + t
    home = lambda x, y, t=0.0: next((i for i, b in enumerate(boxes) if inside(b, x, y, t)), None)

    wires = []   # one per path that joins boxes (short arrows inside a box are part of the box)
    for k, (t, a, _) in enumerate(items):
        if t != "path": continue
        subs = points(attr(a, "d"))
        flat = [p for s in subs for p in s]
        inner = home(*flat[0])
        if inner is not None and all(inside(boxes[inner], *p) for p in flat) and not any(p[0] in (boxes[inner]["x"], boxes[inner]["x"] + boxes[inner]["w"]) for p in flat): continue
        wires.append(dict(item=k, subs=subs, arrow="marker-end" in a))
    group = list(range(len(wires)))
    def find(i):
        while group[i] != i: i = group[i]
        return i
    for i, u in enumerate(wires):
        for j, v in enumerate(wires):
            if i >= j: continue
            ends = lambda w: [p for s in w["subs"] for p in (s[0], s[-1])]
            segs = lambda w: [(s[n], s[n + 1]) for s in w["subs"] for n in range(len(s) - 1)]
            free = lambda p: home(p[0], p[1], 2.2) is None          # touching at a box is not touching
            if any(free(p) and on(p, *s) for p in ends(u) for s in segs(v)) or any(free(p) and on(p, *s) for p in ends(v) for s in segs(u)):
                group[find(i)] = find(j)
    number, links = {}, []
    for i, w in enumerate(wires):
        r = find(i)
        if r not in number: number[r] = len(number); links.append(dict(f=set(), t=set()))
        w["n"] = number[r]
        for s in w["subs"]:
            a, z = home(*s[0], 2.2), home(*s[-1], 2.2)
            if a is not None: links[w["n"]]["f"].add(a)
            if z is not None: links[w["n"]]["t" if w["arrow"] else "f"].add(z)
    for l in links: l["f"] -= l["t"]
    of = {w["item"]: w["n"] for w in wires}

    out, open_box = [], None
    for k, (t, a, raw) in enumerate(items):
        if t == "rect":
            if open_box is not None: out.append("</g>")
            open_box = home(float(attr(a, "x")) + 2, float(attr(a, "y")) + 2)
            out.append(f'<g class="node" data-n="{open_box}">')
        elif k in of or (t == "text" and home(float(attr(a, "x")), float(attr(a, "y"))) != open_box) or (t == "line" and home(float(attr(a, "x1")), float(attr(a, "y1"))) != open_box):
            if open_box is not None: out.append("</g>"); open_box = None
        out.append(raw.replace("<path ", f'<path data-w="{of[k]}" ', 1) if k in of else raw)
    if open_box is not None: out.append("</g>")
    data = json.dumps([[sorted(l["f"]), sorted(l["t"])] for l in links], separators=(",", ":"))
    head = head.replace('<svg class="dg"', f'<svg class="dg" data-links="{data}"', 1)
    return head + "\n" + "\n".join(out) + "\n</svg>", len(boxes), links

words = lambda s: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s)).strip()
def swap(m):
    new, n, links = annotate(m.group(0))
    assert words(new) == words(m.group(0)), "the words changed"
    print(f"{n} boxes, {len(links)} wirings:", "; ".join(f"{sorted(l['f'])}>{sorted(l['t'])}" for l in links))
    return new
html = re.sub(r'<svg class="dg".*?</svg>', swap, html, flags=re.S)
open(page, "w", encoding="utf-8").write(html)
