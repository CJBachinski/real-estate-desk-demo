/* Deal Center demo. Every home, address and price below is made up. The counties, hills and highways are real (land.js).

   The page opens on Pennsylvania, goes down to the 14 counties, locks on to them, finds the homes, and tests every one of
   them five ways at once, each way on its own sheet above the land. What is left standing is the list.

   Three sheets lie on one another: the ground (WebGL), the homes and lines on it, and the cones that mark the six that
   clear. One camera looks at all three, on the map, on a street, and on the price field. */
(() => {
  "use strict";

  // Every word comes from words.js. T gives one as text; put sets it on the page and leaves its name there; HT does the same inside markup.
  const WORDS = window.WORDS, T = (key, v = {}) => (WORDS[key] ?? "").replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all)), safe = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const put = (el, key, v = {}) => { el.dataset.say = key; el.dataset.fill = JSON.stringify(v); const t = T(key, v); if (el.textContent !== t) el.textContent = t; };
  const HT = (key, v = {}) => `<span data-say="${key}" data-fill="${safe(JSON.stringify(v))}">${safe(T(key, v))}</span>`;
  const TOTAL = 4212;            // sample homes
  const MAXK = 600;              // prices run from zero to 600 thousand dollars
  const STRATEGIES = ["rental", "build", "teardown", "land", "flip"];
  const LABEL = Object.fromEntries(STRATEGIES.map((s) => [s, ""])); for (const s of STRATEGIES) Object.defineProperty(LABEL, s, { get: () => T(`kind.${s}`) });
  // The six that clear. `t` is each test that applies to the home and the most the desk would pay under it, best first.
  const NAMED = [
    { rank: 1, county: "Lehigh", near: [40.602, -75.47], type: "Duplex", ask: 289, t: { rental: 322, teardown: 62 } },
    { rank: 2, county: "Northampton", near: [40.8, -75.27], type: "Bungalow", ask: 121, t: { teardown: 134, flip: 107, rental: 92 } },
    { rank: 3, county: "Monroe", near: [41.07, -75.33], type: "Empty lot", ask: 89, t: { build: 96, land: 81 } },
    { rank: 4, county: "Sussex", near: [41.13, -74.68], type: "Empty lot", ask: 54, t: { land: 58, build: 31 } },
    { rank: 5, county: "Berks", near: [40.37, -75.95], type: "4 units", ask: 412, t: { rental: 425, teardown: 88 } },
    { rank: 6, county: "Mercer", near: [40.24, -74.72], type: "Triplex", ask: 338, t: { rental: 342, teardown: 71 } },
  ];

  const money = (k) => "$" + Math.round(k) + "k";


  // ---- the rest of the market: generated, seeded, the same on every load -------------------------------------------
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(20261209);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const lognorm = (median, sigma, lo, hi) => { for (;;) { const v = median * Math.exp(sigma * gauss()); if (v >= lo && v <= hi) return v; } };
  const hump = () => (rand() + rand() + rand()) / 3;   // 0..1, bunched around the middle
  const KINDS = [
    { type: "Single family", share: 0.62, median: 345, sigma: 0.36, lo: 70 },
    { type: "Row home", share: 0.14, median: 215, sigma: 0.34, lo: 55 },
    { type: "Condo", share: 0.06, median: 205, sigma: 0.33, lo: 60 },
    { type: "Two to four units", share: 0.08, median: 365, sigma: 0.36, lo: 110 },
    { type: "Empty lot", share: 0.10, median: 72, sigma: 0.6, lo: 9 },
  ];
  function pickKind() {
    let r = rand();
    for (const k of KINDS) { if ((r -= k.share) < 0) return k; }
    return KINDS[0];
  }
  function background() {
    const k = pickKind();
    const ask = lognorm(k.median, k.sigma, k.lo, 585);
    const cap = (r) => ask * (r > 0.8 ? Math.min(0.988, 0.8 + (r - 0.8) * 0.84) : r);      // thinner and thinner towards the asking price, and never over it
    const m = {};
    if (k.type === "Empty lot") {
      m.build = cap(0.2 + 0.8 * hump());
      m.land = cap(0.6 + 0.48 * hump());
    } else {
      const lift = k.type === "Two to four units" ? 0.09 : 0;
      m.rental = cap(0.3 + lift + 0.72 * hump());
      if (k.type !== "Condo") m.teardown = cap(0.05 + 0.95 * Math.pow(rand() * rand(), 0.8));
      if (k.type !== "Two to four units") m.flip = cap(0.38 + 0.66 * hump());
    }
    return { type: k.type, ask, m, named: null };
  }

  const homes = [];
  for (let i = 0; i < TOTAL - NAMED.length; i++) homes.push(background());
  for (const n of NAMED) {
    const m = {};
    for (const s in n.t) m[s] = n.t[s];
    homes.push({ type: n.type, ask: n.ask, m, named: n });
  }
  for (const h of homes) {
    let best = -1, bestS = null;
    for (const s of STRATEGIES) {
      if (h.m[s] === undefined) continue;
      if (h.m[s] > best) { best = h.m[s]; bestS = s; }
    }
    h.m.best = best; h.bestS = bestS;
  }
  for (const n of NAMED) { n.bestS = Object.keys(n.t)[0]; n.max = n.t[n.bestS]; Object.defineProperties(n, { addr: { get: () => T(`home.${n.rank}.addr`) }, gain: { get: () => [T(`home.${n.rank}.gain`), T(n.bestS === "rental" ? "when.year" : "when.sold")] } }); }

  // ---- the land: 14 real counties, in miles from the middle of the map -------------------------------------------------
  const LAND = window.LAND, TW = LAND.w, TH = LAND.h;
  const pairs = (a) => { const out = []; for (let i = 0; i < a.length; i += 2) out.push([a[i], a[i + 1]]); return out; };
  const mile = (lat, lon) => [(lon - LAND.lon0) * LAND.kx, (LAND.lat0 - lat) * LAND.ky];
  const geo = mulberry32(714);
  const hash = (a, b = 0) => { let h = Math.imul(Math.round(a * 1e3) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(Math.round(b * 1e3) + 0x7F4A7C15, 0xC2B2AE35); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); return ((h ^ (h >>> 12)) >>> 0) / 4294967296; };
  const within = (ring, x, y) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit; } return hit; };
  /** Heights in metres. Each is kept as how far it is from what its neighbours west and north lead you to expect, which packs far smaller and loses nothing. */
  function heights(packed, cx) {
    const b = atob(packed), n = b.length / 2, h = new Uint16Array(n), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % cx, d = b.charCodeAt(n + i) + b.charCodeAt(i) * 256, off = (d >> 1) ^ -(d & 1), guess = x ? (i >= cx ? h[i - 1] + h[i - cx] - h[i - cx - 1] : h[i - 1]) : i ? h[i - cx] : 0;
      h[i] = guess + off; out[i] = h[i] / 10;
    }
    return out;
  }
  const metres = (() => { return heights(LAND.packed, LAND.cx); })();
  const STEP = 200;               // metres to one step of the drawn height
  const high = (x, y) => {
    const { cx, cy } = LAND, u = Math.max(0, Math.min(cx - 1.001, (x / TW + 0.5) * (cx - 1))), w = Math.max(0, Math.min(cy - 1.001, (y / TH + 0.5) * (cy - 1)));
    const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * cx + i;
    return ((metres[k] * (1 - a) + metres[k + 1] * a) * (1 - b) + (metres[k + cx] * (1 - a) + metres[k + cx + 1] * a) * b) / STEP;
  };
  // Where people live, so the sample homes sit where homes are: latitude, longitude, share of the county, spread in miles.
  const TOWNS = {
    Lehigh: [["Allentown", 40.602, -75.47, 6, 2.6], ["Emmaus", 40.539, -75.497, 2, 2], ["Whitehall", 40.655, -75.5, 2, 2], ["Slatington", 40.748, -75.612, 1, 1.6], ["West Bethlehem", 40.62, -75.4, 2, 1.6]],
    Northampton: [["Easton", 40.688, -75.221, 3, 2], ["Bethlehem", 40.63, -75.365, 4, 2], ["Nazareth", 40.74, -75.31, 2, 2], ["Bangor", 40.866, -75.207, 1, 2], ["Northampton", 40.69, -75.49, 1.5, 1.6]],
    Carbon: [["Lehighton", 40.834, -75.714, 3, 2], ["Jim Thorpe", 40.87, -75.735, 1, 1.6], ["Palmerton", 40.801, -75.61, 2, 1.8]],
    Monroe: [["Stroudsburg", 40.987, -75.195, 4, 2.6], ["Mount Pocono", 41.122, -75.365, 2, 2.6], ["Brodheadsville", 40.93, -75.4, 2, 2.6]],
    Berks: [["Reading", 40.336, -75.927, 7, 2.8], ["Kutztown", 40.517, -75.777, 1.5, 2], ["Boyertown", 40.334, -75.638, 2, 2], ["Hamburg", 40.556, -75.982, 1, 1.8], ["Birdsboro", 40.29, -75.82, 1, 2]],
    Bucks: [["Levittown", 40.155, -74.85, 5, 2.6], ["Bensalem", 40.11, -74.95, 3, 2], ["Doylestown", 40.31, -75.13, 2.5, 2.4], ["Quakertown", 40.442, -75.342, 1.5, 2], ["Warminster", 40.21, -75.07, 3, 2.2]],
    Montgomery: [["Norristown", 40.122, -75.34, 4, 2.6], ["Lansdale", 40.241, -75.284, 3, 2.6], ["Pottstown", 40.245, -75.64, 2, 2.2], ["Abington", 40.125, -75.13, 5, 2.4], ["Collegeville", 40.17, -75.47, 2, 2.4]],
    Schuylkill: [["Pottsville", 40.686, -76.196, 3, 2], ["Tamaqua", 40.797, -75.969, 1.5, 1.6], ["Shenandoah", 40.82, -76.201, 2, 1.5], ["Schuylkill Haven", 40.631, -76.171, 1.5, 1.6], ["Pine Grove", 40.548, -76.385, 0.6, 2]],
    Warren: [["Phillipsburg", 40.694, -75.17, 3, 1.6], ["Hackettstown", 40.854, -74.829, 2, 1.8], ["Washington", 40.758, -74.979, 1.6, 1.6], ["Belvidere", 40.83, -75.07, 1, 1.8]],
    Hunterdon: [["Flemington", 40.512, -74.859, 2, 2.4], ["Clinton", 40.637, -74.91, 2, 2.2], ["Lambertville", 40.38, -74.93, 0.8, 1.6]],
    Sussex: [["Newton", 41.058, -74.753, 2, 2.2], ["Sparta", 41.033, -74.638, 3, 2.4], ["Vernon", 41.198, -74.483, 2, 2.4], ["Franklin", 41.122, -74.58, 1.4, 1.8]],
    Morris: [["Morristown", 40.797, -74.481, 4, 2.4], ["Parsippany", 40.858, -74.426, 5, 2.4], ["Dover", 40.884, -74.562, 3, 2], ["Mount Olive", 40.87, -74.72, 1.6, 2.2]],
    Somerset: [["Somerville", 40.574, -74.61, 4, 2.2], ["Bridgewater", 40.6, -74.65, 2, 2], ["Franklin Park", 40.5, -74.53, 3, 2], ["Basking Ridge", 40.68, -74.57, 1.6, 2]],
    Mercer: [["Trenton", 40.217, -74.743, 5, 2], ["Princeton", 40.349, -74.659, 2, 1.8], ["Hamilton", 40.21, -74.67, 3, 2], ["East Windsor", 40.265, -74.53, 2, 1.8]],
  };
  const SHARE = { Lehigh: 9, Northampton: 8, Carbon: 3.6, Monroe: 7, Berks: 9.5, Bucks: 13, Montgomery: 15, Schuylkill: 5, Warren: 3.4, Hunterdon: 3.6, Sussex: 5, Morris: 9, Somerset: 7, Mercer: 7 };
  const counties = LAND.counties.map(({ name, ring }) => {
    const r = pairs(ring); let A = 0, x = 0, y = 0;
    r.forEach((v, i) => { const w = r[(i + 1) % r.length], c = v[0] * w[1] - w[0] * v[1]; A += c; x += (v[0] + w[0]) * c; y += (v[1] + w[1]) * c; });
    return { name, ring: r, at: [x / (3 * A), y / (3 * A)], towns: TOWNS[name].map(([town, lat, lon, w, spread]) => [...mile(lat, lon), w, spread, town]) };
  }).sort((a, b) => a.at[0] - b.at[0]);          // the sweep goes west to east
  const pickBy = (list, weight) => { let r = geo() * list.reduce((s, o) => s + weight(o), 0); return list.find((o) => (r -= weight(o)) < 0) || list[0]; };
  const place = (c) => {
    for (let tries = 0; tries < 40; tries++) {
      const t = pickBy(c.towns, (o) => o[2]), far = geo() < 0.4 ? 3.4 : 1, a = geo() * Math.PI * 2, r = Math.sqrt(-2 * Math.log(1 - geo())) * t[3] * far;
      const x = t[0] + Math.cos(a) * r, y = t[1] + Math.sin(a) * r;
      if (within(c.ring, x, y)) return [x, y];
    }
    return c.at;
  };
  for (const h of homes) {
    const c = h.named ? counties.find((k) => k.name === h.named.county) : pickBy(counties, (k) => SHARE[k.name]);
    [h.wx, h.wy] = h.named ? mile(...h.named.near) : place(c);
    h.county = counties.indexOf(c); h.wz = high(h.wx, h.wy);
    h.lag = geo() * 0.35;                                            // how late it sets off, for the sheets and for the price field
  }
  const RISE = 2.6;               // miles of drawn height to one step of the land, so the ridges can be seen from here
  // Where each county's name goes. All of them lie level and share one size; only a county too narrow for it gets the next one
  // down. Each takes the smoothest ground it can find near the middle of its county, clear of the six homes.
  const kept = NAMED.map((n) => { const [x, y] = mile(...n.near); return [x - 3, y - 7.5, x + 5 + n.addr.length * 1.32, y + 2.5]; });
  for (const c of counties) {
    const ys = c.ring.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), at0 = c.at, reachOf = c.name.length * 0.83 + 0.3;      // widths in ems, with the spacing
    const spans = (y) => { const xs = []; c.ring.forEach((p, i) => { const q = c.ring[(i + 1) % c.ring.length]; if (p[1] > y !== q[1] > y) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); }); xs.sort((a, b) => a - b); const l = []; for (let k = 0; k + 1 < xs.length; k += 2) l.push([xs[k], xs[k + 1]]); return l; };
    let best = null;
    for (const size of [4.3, 3.7, 3.1, 2.6, 2.15, 1.8]) {
      for (let y = y0 + size; y < y1 - size; y += 0.5) {
        let room = spans(y - size * 0.55); for (const e of [0, 0.55]) room = room.flatMap(([a, b]) => spans(y + e * size).map(([p, q]) => [Math.max(a, p), Math.min(b, q)])).filter(([a, b]) => b > a);
        for (const [a, b] of room) for (let x = a + reachOf * size / 2; x <= b - reachOf * size / 2; x += 0.7) {
          const half = reachOf * size / 2, z = []; let under = 0;
          for (let i = -4; i <= 4; i++) for (const e of [-0.4, 0.4]) { const X = x + i / 4 * half, Y = y + e * size; z.push([i / 4, high(X, Y)]); if (kept.some((k) => X > k[0] && X < k[2] && Y > k[1] && Y < k[3])) under++; }
          const m = z.reduce((k, o) => k + o[1], 0) / z.length, tilt = z.reduce((k, o) => k + o[0] * (o[1] - m), 0) / z.reduce((k, o) => k + o[0] * o[0], 0), rough = Math.sqrt(z.reduce((k, o) => k + (o[1] - m - tilt * o[0]) ** 2, 0) / z.length);
          const score = -under * 1.2 - rough * 4 - Math.abs(tilt) * 2.4 - Math.hypot(x - at0[0], (y - at0[1]) * 1.2) * 0.07; if (!best || score > best.score) best = { score, x, y, size, half, level: m, tilt };
        }
      }
      if (best && best.score > -3.4) break;                             // it fits here well enough; a smaller size would only be smaller
    }
    c.sign = best || { x: c.at[0], y: c.at[1], size: 1.5, half: 1.5 * reachOf / 2, level: high(...c.at), tilt: 0 };
  }
  const underName = (x, y, pad = 0.5) => counties.some(({ sign: o }) => Math.abs(x - o.x) < o.half + pad && Math.abs(y - o.y) < o.size * 0.42 + pad);

  for (const h of homes) h.under = !h.named && underName(h.wx, h.wy, 0.2);
  const lift = ([x, y]) => [x, y, high(x, y)];
  for (const c of counties) c.rim = c.ring.map(lift);
  const paths = LAND.roads.flatMap((r) => {
    const out = [[]], pts = pairs(r); pts.forEach((p, i) => { const q = pts[i + 1], n = q ? Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5)) : 1; for (let k = 0; k < n; k++) { const at = q ? [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n] : p; if (underName(...at)) { if (out[out.length - 1].length) out.push([]); } else out[out.length - 1].push(lift(at)); } });
    return out.filter((l) => l.length > 1);
  }), coast = pairs(LAND.coast).map(lift);
  const AROUND = LAND.around, beyond = (() => { return heights(AROUND.packed, AROUND.cx); })();
  const { x: AX, y: AY, w: AW, h: AH } = AROUND;                       // the middle and the size of the two states, in miles
  const highOut = (x, y) => {
    const { cx, cy } = AROUND, u = Math.max(0, Math.min(cx - 1.001, ((x - AX) / AW + 0.5) * (cx - 1))), w = Math.max(0, Math.min(cy - 1.001, ((y - AY) / AH + 0.5) * (cy - 1)));
    const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * cx + i;
    return ((beyond[k] * (1 - a) + beyond[k + 1] * a) * (1 - b) + (beyond[k + cx] * (1 - a) + beyond[k + cx + 1] * a) * b) / STEP;
  };
  const states = AROUND.states.map((o) => ({ name: o.name, rings: o.rings.map((r) => pairs(r).map(([x, y]) => [x, y, highOut(x, y)])) }));
  const others = AROUND.counties.map((r) => pairs(r).map(([x, y]) => [x, y, highOut(x, y)]));
  const LIFT = 3.4;               // miles the 14 counties stand above the rest, once they are locked

  // What each home would return at its asking price, in per cent. A rental's is a year's income; the others are the gain when sold.
  const HOUSE = 404, KNOCK = 34, FIX = 44, SELL = 0.12;                 // thousand dollars to build, to knock down and to fix up; and the share a sale costs
  const RETURN = {
    rental: (m, ask) => 8 * m / ask, build: (m, ask) => (1.18 * (m + HOUSE) / (ask + HOUSE) - 1) * 100, teardown: (m, ask) => (1.08 * (m + KNOCK) / (ask + KNOCK) - 1) * 100,
    land: (m, ask) => (m / 0.95 / ask - 1) * 100, flip: (m, ask) => ((m + FIX) / 0.75 * (1 - SELL) / (ask + FIX) - 1) * 100,
  };
  for (const h of homes) { h.back = {}; h.under = false; h.glow = 0; for (const t of STRATEGIES) if (h.m[t] !== undefined) h.back[t] = h.named && h.named.bestS === t ? parseFloat(h.named.gain[0]) : RETURN[t](h.m[t], h.ask); }

  const sheets = STRATEGIES.map((t) => homes.filter((h) => h.m[t] !== undefined).map((h) => ({ h, pass: !!h.named && h.bestS === t })));

  const FEET = 1 / 5280;
  const LOT = {   // the lot's frontage and depth in feet, and what stands on it: width, depth, height, set back from the street
    1: { f: 50, d: 128, b: [30, 46, 27, 16] }, 2: { f: 96, d: 118, b: [28, 34, 15, 22] }, 3: { f: 118, d: 222, b: null }, 4: { f: 160, d: 327, b: null },
    5: { f: 58, d: 132, b: [42, 58, 31, 12] }, 6: { f: 48, d: 124, b: [32, 48, 32, 14] },
  };

  // ---- state -----------------------------------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id), num = (n) => n.toLocaleString("en-US");
  const stage = $("stage"), canvas = $("things"), over = $("marks"), under = $("ground"), tip = $("tip");
  let ctx = canvas.getContext("2d");
  const flatCtx = ctx, overCtx = over.getContext("2d");
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const C = {}, shade = [];                                           // the colours, from the stylesheet; and four steps from a home far below its asking price to one close to it
  const tint = (name, a) => `rgba(${rgb(C[name]).join(",")},${a})`;
  let FONT = "";
  function restyle() {
    for (const n of ["ground", "mark", "text", "body", "line", "dust", "low", "high", "ink"]) C[n] = v(`--${n}`);
    const x = rgb(C.dust), y = rgb(C.text); [-0.12, 0.08, 0.3, 0.62].forEach((t, k) => { shade[k] = `rgb(${x.map((n, i) => Math.round(n + (y[i] - n) * t)).join(",")})`; });
    FONT = getComputedStyle(document.body).fontFamily;
  }
  restyle();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const settle = (t) => 1 - Math.pow(1 - t, 4);

  let view = "map";               // map or search
  let selected = null;            // the home that is open
  let faced = NAMED[0];           // the home whose street is drawn: the open one, or the last one while the camera leaves
  const NAMED_AT = 3.9;           // pixels to a mile: any smaller, as on a phone held upright, and the county names wait until you zoom in
  let still = false;              // true only in the copy for editing words: the opening stands at one moment
  let hover = null;
  // What the search is set to. Each kind of buy has its own range of returns, and remembers where it was left.
  const RANGE = { rental: [4, 9, 6.5], build: [0, 20, 14], teardown: [0, 17, 2], land: [0, 14, 0], flip: [0, 17, 8] };
  const ask = { x: 0, y: 0, miles: 25, kind: "rental", least: Object.fromEntries(STRATEGIES.map((t) => [t, RANGE[t][2]])) }, ring = { x: 0, y: 0, miles: 0, on: 0 };
  [ask.x, ask.y] = mile(40.602, -75.47); Object.assign(ring, { x: ask.x, y: ask.y });
  const works = (h) => h.back[ask.kind] !== undefined && h.back[ask.kind] >= ask.least[ask.kind] - 1e-9 && Math.hypot(h.wx - ask.x, h.wy - ask.y) <= ask.miles;
  let clock = 0;                  // the run, in milliseconds
  let flight = null, zoom = null;

  // ---- the opening: the state, the way down, the lock, the scan, the five tests, and back -----------------------------------
  // One test: its homes go up (CLIMB), then the line crosses (CROSS). The next test starts only once that line has reached the far edge.
  const CLIMB = 0.4, LAG = 0.33, CROSS = 0.66, FAR = TW * 1.02 + 12, EACH = Math.round(1000 * (CLIMB + CROSS * TW * 1.02 / FAR)) + 30, TEST = 10800, TESTED = TEST + 4 * EACH + 1000 * (CLIMB + CROSS) + 180;
  const RUN = { state: [0, 2700], dive: [1200, 4900], lock: [3000, 5900], scan: [5900, 9700], open: [9700, 11100], test: [TEST, TESTED], close: [TESTED, TESTED + 1600] }, END = TESTED + 2000;
  const part = (n) => clamp((clock - RUN[n][0]) / (RUN[n][1] - RUN[n][0]));
  const done = () => clock >= END;
  const glide = (t) => { const u = Math.pow(t, 0.86); return u * u * u * (u * (u * 6 - 15) + 10); };      // no jolt at either end, and longer coming to rest than setting off
  const dive = () => (done() ? 1 : glide(part("dive"))), span = (a, b) => (done() ? 1 : glide(clamp((clock - a) / (b - a))));
  const LOCKS = 105, locked = (i) => (done() ? 9 : (clock - RUN.lock[0] - i * LOCKS) / 1000);              // seconds since this county began to lock
  const lifted = () => LIFT * span(4700, 6000);
  const apart = () => (done() ? 0 : ease(part("open")) * (1 - ease(part("close"))));
  const sheetHigh = (i) => (small() ? 24 + 40 * i : 17 + 19 * i), sheetAt = (i) => sheetHigh(i) * apart();                      // miles above the land
  const scanX = () => -TW * 0.52 + part("scan") * TW * 1.06;
  const testAt = (i) => (clock - RUN.test[0] - i * EACH) / 1000;       // seconds since this test began
  const testX = (i) => -TW * 0.52 + clamp((testAt(i) - CLIMB) / CROSS) * FAR;

  // ---- the camera --------------------------------------------------------------------------------------------------
  let W = 0, H = 0, dpr = 1;
  const cam = { x: 0, y: 0, k: 8, tilt: 0.78, turn: 0 };              // k: pixels to the mile
  let up = LIFT;                                                      // miles the 14 stand above the rest just now
  let eye = {}, flat = RISE;                                          // flat: how much of the land's height is drawn; none at street level
  const small = () => W < 700;
  const homeOf = (n) => homes.find((h) => h.named === n);
  const street = (h) => hash(h.wx, h.wy) * 0.9 - 0.45;                // which way the selected home's street runs
  const SIDE = () => (small() ? 0 : Math.min(500, W * 0.42));         // the words' share of the screen
  const TILT = 0.78;
  const poses = {
    state: () => frame({ tilt: 0.36, turn: 0 }, states[0].rings[0], small() ? [14, 70, 14, 60] : [SIDE() * 0.8, 110, 70, 90]),
    land: () => frame({ tilt: TILT, turn: 0 }, coast.filter((_, i) => i % 6 === 0).map((p) => [p[0], p[1], p[2] * RISE + LIFT]), small() ? [14, 74, 14, 60] : [SIDE() + 10, 110, 70, 90]),
    apart: () => frame({ tilt: 1.2, turn: -0.3 }, [0, sheetHigh(4)].flatMap((z) => coast.filter((_, i) => i % 9 === 0).map((p) => [p[0], p[1], z])), small() ? [10, 74, 76, 30] : [SIDE() + 50, 84, 200, 50]),
  };
  function poseFor() {
    if (!selected) return poses.land();
    const h = homeOf(selected), L = LOT[selected.rank], reach = Math.max(L.f * 2.9, L.d * 1.7) * FEET;
    return aside({ x: h.wx, y: h.wy, k: Math.min((W - SIDE()) * 0.6, H * 0.95) / reach, tilt: 0.92, turn: street(h) + 0.52 });
  }
  /** The same pose, with its middle moved clear of the words. */
  function aside(pose) {
    const was = { ...cam }, eyeWas = eye; Object.assign(cam, pose); eye = lens(cam.turn, cam.tilt, cam.k);
    const a = groundAt(W / 2, H / 2), b = groundAt(W / 2 - SIDE() / 2, H / 2), out = { ...pose, x: pose.x + b[0] - a[0], y: pose.y + b[1] - a[1] };
    Object.assign(cam, was); eye = eyeWas; return out;
  }
  /** Between two poses: when one is much closer, the place between them stays still on the way in. */
  function between(a, b, e) {
    const k = a.k * Math.pow(b.k / a.k, e), f = Math.abs(Math.log(b.k / a.k)) > 0.25 ? (b.k / k - 1) / (b.k / a.k - 1) : 1 - e;
    return { x: b.x + (a.x - b.x) * f, y: b.y + (a.y - b.y) * f, k, tilt: a.tilt + (b.tilt - a.tilt) * e, turn: a.turn + (b.turn - a.turn) * e };
  }
  function direct() {                                                 // the camera, while the opening plays
    const S = poses.state(), L = poses.land(), A = poses.apart(), t = clock / 1000; S.k *= 1 + 0.012 * t; L.turn = -0.2 * (1 - ease(clamp((t - RUN.open[0] / 1000 + 6.3) / 6.3))); A.turn += 0.02 * (t - 10.4);
    const land = { ...poses.land() };
    const c = clock < RUN.open[0] ? between(S, L, dive()) : clock < RUN.close[0] ? between(land, A, ease(part("open"))) : between(A, land, ease(clamp((clock - RUN.close[0]) / (END - RUN.close[0]))));
    Object.assign(cam, c);
  }
  /** Where to stand so that these places, in miles, fill the stage inside its margins: left, top, right, bottom. */
  const framed = new Map();
  function frame(pose, places, [l, t, r, b]) {
    const id = [pose.tilt, W, H, l].join(); if (framed.has(id)) return { ...framed.get(id) };
    const was = { ...cam }, eyeWas = eye; Object.assign(cam, { x: 0, y: 0, k: W / 160, ...pose });
    for (let i = 0; i < 30; i++) {
      eye = lens(cam.turn, cam.tilt, cam.k); const p = places.map(([x, y, z]) => at(x, y, z * cam.k)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), X = ((x0 + x1) / 2 - (l - r) / 2 - W / 2) / cam.k, Y = ((y0 + y1) / 2 - (t - b) / 2 - H / 2) / (cam.k * eye.cp), f = clamp(Math.min((W - l - r) / (x1 - x0), (H - t - b) / (y1 - y0)), 0.6, 1.6);
      cam.x += (X * eye.cb + Y * eye.sb) * 0.7; cam.y += (Y * eye.cb - X * eye.sb) * 0.7; cam.k *= Math.pow(f, 0.7);
    }
    const out = { ...cam }; Object.assign(cam, was); eye = eyeWas; framed.set(id, out); return { ...out };
  }
  // The smooth zoom of van Wijk and Nuij: out as far as it needs to be to see both ends, and in again.
  function fly(quick) {
    const a = { ...cam }, b = poseFor(), base = W, w0 = base / a.k, w1 = base / b.k, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rho = 1.35, r2 = rho * rho;
    let path, S; zoom = null;
    if (d2 < 1e-10) { S = Math.log(w1 / w0) / rho; path = (s) => [a.x, a.y, w0 * Math.exp(rho * s)]; }
    else {
      const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
      const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      S = (r1 - r0) / rho;
      path = (s) => { const u = (w0 / (r2 * d1)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)); return [a.x + u * dx, a.y + u * dy, (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0)]; };
    }
    if (calm || quick) { Object.assign(cam, b); flight = null; return wake(); }
    const spin = Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn));
    flight = { t0: performance.now(), ms: Math.min(2400, 900 + Math.abs(S) * 220), step(t) {
      const e = ease(t), [x, y, w] = path(e * S);
      Object.assign(cam, t >= 1 ? b : { x, y, k: base / w, tilt: a.tilt + (b.tilt - a.tilt) * e, turn: a.turn + spin * e });
    } };
    wake();
  }
  function aim() { eye = lens(cam.turn, cam.tilt, cam.k); }
  const lens = (b, p, k) => ({ cb: Math.cos(b), sb: Math.sin(b), cp: Math.cos(p), sp: Math.sin(p), k, far: Math.max(W, H) * 1.7, ox: W / 2, oy: H / 2 });
  /** A place on the ground, in miles, with an optional height in pixels, to a place on the screen. */
  function at(x, y, z = 0) {
    const dx = (x - cam.x) * eye.k, dy = (y - cam.y) * eye.k, X = dx * eye.cb - dy * eye.sb, Y = dx * eye.sb + dy * eye.cb;
    const s = eye.far / Math.max(eye.far * 0.12, eye.far - Y * eye.sp - z * eye.cp);
    return [eye.ox + X * s, eye.oy + (Y * eye.cp - z * eye.sp) * s, s];
  }
  /** The same, for a place that stands on the land at height z. */
  const on = (x, y, z, more = 0) => at(x, y, (z * flat + up) * eye.k + more);
  const out = (x, y, z) => at(x, y, z * flat * eye.k);                 // the same, for the ground around the 14
  /** And back: the place on flat ground under a point on the screen. */
  function groundAt(sx, sy) {
    const u = sx - eye.ox, w = sy - eye.oy, Y = (w * eye.far) / (eye.far * eye.cp + w * eye.sp), s = eye.far / (eye.far - Y * eye.sp), X = u / s;
    return [cam.x + (X * eye.cb + Y * eye.sb) / eye.k, cam.y + (-X * eye.sb + Y * eye.cb) / eye.k];
  }
  const limits = () => { const b = poseFor().k; return selected ? [b * 0.06, b * 3] : [b * 0.3, b * 30]; };
  /** Zoom by a factor about a point on the screen, so what is under the pointer stays there. */
  function zoomBy(f, sx = (W + SIDE()) / 2, sy = H / 2, now = false) {
    if (!done()) return;
    const [lo, hi] = limits(), goal = clamp((zoom ? zoom.goal : cam.k) * f, lo, hi);
    flight = null; zoom = { goal, sx, sy }; if (now || calm) { zoomStep(1); zoom = null; }
    hideTip(); wake();
  }
  function zoomStep(f) {
    aim(); const p = groundAt(zoom.sx, zoom.sy); cam.k *= Math.pow(zoom.goal / cam.k, f);
    aim(); const q = groundAt(zoom.sx, zoom.sy); cam.x += p[0] - q[0]; cam.y += p[1] - q[1];
    if (Math.abs(zoom.goal / cam.k - 1) < 0.002) return false;
    return true;
  }

  // ---- the ground, lit from the north-west, on the graphics card: the two states, and the 14 counties standing out of them ----
  const gl = under.getContext("webgl2", { antialias: true, alpha: false });
  /** The county names, cut into the ground. Each letter is kept as a field of distances to its own edge, so the edge, the slope
      cut inside it and the shadow that slope throws are worked out afresh for every pixel, and stay sharp however close you come. */
  function lettering() {
    const EM = 150, PAD = 34, FAR = 30, FACE = '"Inter Tight", "Helvetica Neue", Arial, sans-serif', SPACE = 0.17;
    const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    /** How far every pixel is from the edge of the letters. It stands alone, so that a worker can run it. */
    function distances(alpha, w, h, far) {
      const INF = 1e20, out = new Float32Array(w * h), inn = new Float32Array(w * h), n = Math.max(w, h), d = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
      const spread = (f, from, step, n) => {                           // along one row or column (Felzenszwalb and Huttenlocher)
        v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < n; q++) d[q] = f[from + q * step];
        for (let q = 1, k = 0; q < n; q++) { let s; do { const r = v[k]; s = (d[q] - d[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
        for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; f[from + q * step] = d[r] + (q - r) ** 2; }
      };
      for (let i = 0; i < w * h; i++) { const a = alpha[i] / 255; if (a === 1) { out[i] = 0; inn[i] = INF; } else if (a === 0) { out[i] = INF; inn[i] = 0; } else { const e = 0.5 - a; out[i] = e > 0 ? e * e : 0; inn[i] = e < 0 ? e * e : 0; } }
      for (const f of [out, inn]) { for (let i = 0; i < w; i++) spread(f, i, w, h); for (let j = 0; j < h; j++) spread(f, j * w, 1, w); }
      const f = new Float32Array(w * h); for (let i = 0; i < f.length; i++) f[i] = Math.max(-1, Math.min(1, (Math.sqrt(inn[i]) - Math.sqrt(out[i])) / far)); return f;
    }
    const written = (words) => {                                       // a name, as a picture
      pen.font = `650 ${EM}px ${FACE}`; let x = PAD; const y = PAD + EM * 0.86, at = []; for (let i = 0; i < words.length; i++) { at.push(x); const pair = words.slice(i, i + 2); x += pen.measureText(pair).width - (pair[1] ? pen.measureText(pair[1]).width : 0) + EM * SPACE; }      // each pair keeps its own fit
      const w = Math.ceil(x - EM * SPACE + PAD), h = EM + PAD * 2; pen.canvas.width = w; pen.canvas.height = h; pen.font = `650 ${EM}px ${FACE}`; pen.textBaseline = "alphabetic"; pen.fillStyle = "#fff"; at.forEach((q, i) => pen.fillText(words[i], q, y));
      const px = pen.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h); for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3]; return { w, h, base: y, alpha };
    };
    const make = (kind, src) => { const o = gl.createShader(kind); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, q = gl.createProgram();
    gl.attachShader(q, make(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec4 a; layout(location=1) in vec2 t; uniform vec2 c; uniform vec4 r, e; uniform vec2 size; uniform float flatness, lift; out vec2 at; out vec2 w; out float hill;
      void main() { vec2 d = (a.xy - c) * e.x; float z = (a.z * flatness + lift) * e.x, X = d.x * r.x - d.y * r.y, Y = d.x * r.y + d.y * r.x, k = 1.0 - (Y * r.w + z * r.z) / e.y;
        gl_Position = vec4((e.z * k + X) / size.x * 2.0 - k, k - (e.w * k + Y * r.z - z * r.w) / size.y * 2.0, 0.0, k); at = t; w = a.xy; hill = a.w; }`));
    gl.attachShader(q, make(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; in vec2 at; in vec2 w; in float hill; out vec4 o; uniform sampler2D cut; uniform vec2 one; uniform vec3 ink, back; uniform float show; uniform vec4 area;
      const float R = ${(FAR / EM).toFixed(4)};                                                       // how far the field reaches, in ems
      float field(vec2 p) { return texture(cut, p).r * R; }
      void main() {
        float d = field(at), px = max(length(vec2(dFdx(d), dFdy(d))), 1e-5), letter = clamp(d / px + 0.5, 0.0, 1.0);
        vec2 g = vec2(field(at + vec2(one.x, 0.0)) - field(at - vec2(one.x, 0.0)), field(at + vec2(0.0, one.y)) - field(at - vec2(0.0, one.y))); g /= max(length(g), 1e-5);
        vec2 sun = vec2(-0.62, -0.785); float wide = 0.013, wall = 1.0 - smoothstep(wide * 0.75, wide, d), face = dot(g, sun);      // the cut slopes down for a hundredth of an em, then lies flat
        float shade = 1.0 - smoothstep(0.0, 0.035, field(at + sun * one * ${EM.toFixed(1)} * 0.012) );       // the shadow the near wall throws across the floor
        float fine = smoothstep(26.0, 90.0, 1.0 / px);                                                    // from far off a letter is one flat tone; its cut edges come out as you near it
        vec3 bed = ink * (0.97 + 0.16 * hill), side = ink * (0.96 + 0.42 * max(face, 0.0) - 0.62 * max(-face, 0.0)), col = mix(bed, mix(mix(bed, bed * 0.66, shade * (1.0 - wall)), side, wall), 0.3 + 0.7 * fine);
        float rim = clamp((d + 0.011) / px + 0.5, 0.0, 1.0) * (1.0 - letter) * max(-face, 0.0);          // a hairline of light on the far lip
        float hush = 0.62 * smoothstep(-R * 0.98, -0.015, d);                                             // the hills go quiet round the letters
        vec3 c = mix(back, col, letter); float a = max(hush, letter); c = mix(c, ink * 1.15, rim * 0.4 * fine);
        c *= mix(1.0, mix(0.42, 1.0, 1.0 - smoothstep(area.z - 0.35, area.z + 0.35, distance(w, area.xy))), area.w); o = vec4(c, a * show);
      }`));
    gl.linkProgram(q); const u = Object.fromEntries(["c", "r", "e", "size", "flatness", "lift", "cut", "one", "ink", "back", "show", "area"].map((n) => [n, gl.getUniformLocation(q, n)]));
    const sheets = []; let born = 0;
    const engrave = ({ sign: o }, m, f) => {
      const t = gl.createTexture(), k = o.size / EM, w = m.w * k, h = m.h * k, x0 = o.x - w / 2, y0 = o.y + o.size * 0.36 - m.base * k, NX = 60, NY = 8, data = [], idx = [];
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, m.w, m.h, 0, gl.RED, gl.FLOAT, f);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      // The bed of a name is the hill smoothed out: it leans and rolls with the land, but no ridge is steep enough to break a letter.
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const x = x0 + w * i / NX, y = y0 + h * j / NY, plane = o.level + o.tilt * 0.55 * (x - o.x) / o.half; let s = 0, n = 0; for (let a = -3; a <= 3; a++) for (let b = -1; b <= 1; b++) { s += high(x + a * 1.1, y + b * 1.1); n++; } const e = 0.4; data.push(x, y, plane + (s / n - plane) * 0.24, clamp(((high(x + e, y) - high(x - e, y)) * 0.62 + (high(x, y + e) - high(x, y - e)) * 0.78) / e / 2 * RISE * 1.6, -1, 1), i / NX, j / NY); }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k0 = j * (NX + 1) + i; idx.push(k0, k0 + 1, k0 + NX + 1, k0 + 1, k0 + NX + 2, k0 + NX + 1); }
      const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
      gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); sheets.push({ t, v, n: idx.length, w: m.w, h: m.h });
    };
    const free = () => new Promise((go) => (calm ? go() : window.requestIdleCallback ? requestIdleCallback(go, { timeout: 160 }) : setTimeout(go, 24)));
    (async () => {                                                     // a name at a time, in the gaps between frames; the sums run in a worker
      let side = null; try { side = new Worker(URL.createObjectURL(new Blob([`onmessage = (e) => { const f = (${distances})(...e.data); postMessage(f, [f.buffer]); };`], { type: "text/javascript" }))); } catch { /* the sums run here instead */ }
      const sum = (m) => (side ? new Promise((go, no) => { side.onmessage = (e) => go(e.data); side.onerror = no; side.postMessage([m.alpha, m.w, m.h, FAR]); }).catch(() => { side = null; return distances(m.alpha, m.w, m.h, FAR); }) : distances(m.alpha, m.w, m.h, FAR));
      if (document.fonts) await document.fonts.load(`600 40px ${FACE}`).catch(() => {});
      for (const c of counties) { await free(); const m = written(c.name.toUpperCase()), f = await sum(m); await free(); engrave(c, m, f); }
      if (side) side.terminate(); born = performance.now(); wake();
    })();
    let warm = false; const names = (show) => {
      if (!born) return; const come = calm ? 1 : clamp((performance.now() - born) / 400); if (come < 1) { wake(); show *= come; } warm = true;
      const c = (n) => rgb(C[n]).map((x) => x / 255);
      gl.useProgram(q); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE2); gl.uniform1i(u.cut, 2); gl.uniform2f(u.c, cam.x, cam.y); gl.uniform4f(u.r, eye.cb, eye.sb, eye.cp, eye.sp); gl.uniform4f(u.e, eye.k, eye.far, eye.ox, eye.oy); gl.uniform2f(u.size, W, H); gl.uniform1f(u.flatness, flat); gl.uniform1f(u.lift, up);
      gl.uniform3f(u.ink, ...c("ink")); gl.uniform3f(u.back, ...c("low")); gl.uniform1f(u.show, show); gl.uniform4f(u.area, ring.x, ring.y, ring.miles, ring.on);
      for (const o of sheets) { gl.bindTexture(gl.TEXTURE_2D, o.t); gl.uniform2f(u.one, 2.6 / o.w, 2.6 / o.h); gl.bindVertexArray(o.v); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_SHORT, 0); }
      gl.enable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0);
    };
    names.cold = () => born && !warm; return names;                    // drawn once unseen, so the card has it ready before it is needed
  }
  const ground = gl && (() => { try {
    const make = (kind, src) => { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec4 a; layout(location=1) in vec2 n; uniform vec2 c; uniform vec4 r; uniform vec4 e; uniform vec2 size; uniform float flatness, lift;
      out vec3 w; out vec2 slope; out float side;
      void main() {
        vec2 d = (a.xy - c) * e.x; float z = (a.z * flatness + (a.w > 1.5 ? 0.0 : lift)) * e.x, X = d.x * r.x - d.y * r.y, Y = d.x * r.y + d.y * r.x, q = 1.0 - (Y * r.w + z * r.z) / e.y;
        gl_Position = vec4((e.z * q + X) / size.x * 2.0 - q, q - (e.w * q + Y * r.z - z * r.w) / size.y * 2.0, q - 0.4, q);
        w = a.xyz; slope = n; side = a.w;
      }`));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec3 w; in vec2 slope; in float side; out vec4 o; uniform sampler2D mask, shadow; uniform vec4 sheet, land; uniform vec3 low, high, mark; uniform float show, beam, wake, under, crisp; uniform vec4 area;
      float ring(float every, float wide) { float v = w.z * 200.0 / every, f = fwidth(v), d = abs(fract(v - 0.5) - 0.5); return (1.0 - smoothstep(f * wide * 0.5, f * wide * 0.5 + f, d)) * clamp(1.0 - f * 1.6, 0.0, 1.0); }
      void main() {
        if (side > 0.5) { o = vec4(mix(high, low, 0.35 + 0.65 * clamp(side - 1.0, 0.0, 1.0)), show); return; }
        float cover = texture(mask, (w.xy - sheet.xy) / sheet.zw + 0.5).r; if (cover < 0.5) discard;
        float lit = clamp(0.3 + dot(slope, vec2(0.62, 0.78)) * 1.9, 0.0, 1.0), up = clamp(w.z / 2.6, 0.0, 1.0);
        vec3 col = mix(low, high, clamp(lit * 0.78 + up * 0.2, 0.0, 1.0));
        col = mix(col, high * 1.25, crisp * (ring(20.0, 1.0) * 0.26 + ring(100.0, 1.2) * 0.3));
        float after = beam - w.x; if (wake > 0.0 && after > 0.0 && after < 22.0) col = mix(col, mark, wake * 0.34 * pow(1.0 - after / 22.0, 2.0));
        col *= mix(1.0, mix(0.34, 1.0, 1.0 - smoothstep(area.z - 0.35, area.z + 0.35, distance(w.xy, area.xy))), area.w);
        col *= 1.0 - 0.8 * under * texture(shadow, (w.xy - vec2(1.6, 2.2) - land.xy) / land.zw + 0.5).r;
        o = vec4(col, show);
      }`));
    gl.linkProgram(p); gl.useProgram(p);
    const u = Object.fromEntries(["c", "r", "e", "size", "flatness", "lift", "sheet", "land", "low", "high", "mark", "show", "beam", "wake", "under", "crisp", "mask", "shadow", "area"].map((n) => [n, gl.getUniformLocation(p, n)]));
    /** One sheet of ground: a grid of heights over a box of land, and the cut edge round it if it has one. */
    const mesh = (m, cx, cy, x0, y0, w, h, edge) => {
      const data = [], idx = [], X = (i) => x0 + (i / (cx - 1) - 0.5) * w, Y = (j) => y0 + (j / (cy - 1) - 0.5) * h, z = (i, j) => m[clamp(j, 0, cy - 1) * cx + clamp(i, 0, cx - 1)] / STEP, sx = (cx - 1) / w / 2, sy = (cy - 1) / h / 2;
      for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) data.push(X(i), Y(j), z(i, j), 0, (z(i + 1, j) - z(i - 1, j)) * sx * RISE, (z(i, j + 1) - z(i, j - 1)) * sy * RISE);
      for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) { const k = j * cx + i; idx.push(k, k + 1, k + cx, k + 1, k + cx + 1, k + cx); }
      let base = cx * cy;
      edge.forEach((a, i) => { const b = edge[(i + 1) % edge.length]; for (const [q, f] of [[a, 1], [b, 1], [a, 2], [b, 2]]) data.push(q[0], q[1], q[2], f, 0, 0); idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); base += 4; });
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
      return { v, n: idx.length };
    };
    const picture = (rings, x0, y0, w, h, blur) => {                   // where the land is, as a picture
      const c = document.createElement("canvas"), q = c.getContext("2d"); c.width = blur ? 512 : 2048; c.height = Math.round(c.width * h / w); q.fillStyle = "#fff"; q.fillStyle = "#000"; q.fillRect(0, 0, c.width, c.height); q.fillStyle = "#fff"; if (blur) q.filter = `blur(${blur}px)`;
      for (const r of rings) { q.beginPath(); for (const a of r) q.lineTo(((a[0] - x0) / w + 0.5) * c.width, ((a[1] - y0) / h + 0.5) * c.height); q.fill(); }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      for (const [k, f] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, f);
      return t;
    };
    const wide = mesh(beyond, AROUND.cx, AROUND.cy, AX, AY, AW, AH, []), close = mesh(metres, LAND.cx, LAND.cy, 0, 0, TW, TH, coast), BIG = 1.2;
    const wideMask = picture(states.flatMap((o) => o.rings), AX, AY, AW, AH), closeMask = picture([coast], 0, 0, TW, TH), dark = picture([coast], 0, 0, TW * BIG, TH * BIG, 7);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(u.mask, 0); gl.uniform1i(u.shadow, 1); gl.uniform4f(u.land, 0, 0, TW * BIG, TH * BIG);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dark); gl.activeTexture(gl.TEXTURE0);
    const names = lettering();
    return (far, near, scan, etch) => {                                      // how much of the states and of the 14 to show, and where the scan is
      const c = (n) => rgb(C[n]).map((x) => x / 255);
      gl.viewport(0, 0, under.width, under.height); gl.clearColor(...c("ground"), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.c, cam.x, cam.y); gl.uniform4f(u.r, eye.cb, eye.sb, eye.cp, eye.sp); gl.uniform4f(u.e, eye.k, eye.far, eye.ox, eye.oy); gl.uniform2f(u.size, W, H); gl.uniform1f(u.flatness, flat);
      gl.uniform3f(u.low, ...c("low")); gl.uniform3f(u.high, ...c("high")); gl.uniform3f(u.mark, ...c("mark"));
      gl.uniform4f(u.area, ring.x, ring.y, ring.miles, ring.on);
      const lay = (m, tex, box, show, lift, wake, shade, crisp) => { if (show < 0.01) return; gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform4f(u.sheet, ...box); gl.uniform1f(u.show, show); gl.uniform1f(u.lift, lift); gl.uniform1f(u.wake, wake); gl.uniform1f(u.beam, scan === null ? 0 : scan); gl.uniform1f(u.under, shade); gl.uniform1f(u.crisp, crisp); gl.bindVertexArray(m.v); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
      lay(wide, wideMask, [AX, AY, AW, AH], far, 0, 0, clamp(up / LIFT), 0.35); gl.clear(gl.DEPTH_BUFFER_BIT);
      lay(close, closeMask, [0, 0, TW, TH], near, up, scan === null ? 0 : 1, 0, 1);
      if (etch * near > 0.01 || names.cold()) { names(etch * near); gl.useProgram(p); }
    };
  } catch (e) { console.warn("The lit ground could not be drawn, so the flat one is used.", e); return null; } })();

  // ---- drawing -----------------------------------------------------------------------------------------------------
  const line = (pts, close) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); };
  const type = (px, w = 400) => { ctx.font = `${w} ${px}px ${FONT}`; };
  const label = (words, x, y, colour, align = "left", base = "alphabetic") => { ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(words, x, y); };
  const strokes = (list, colour, a, w) => { if (!list.length) return; ctx.globalAlpha = a; ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.beginPath(); for (const [p, q] of list) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); } ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1; };

  const trace = (pts) => { ctx.beginPath(); for (let i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); } };
  function drawStates(a) {                                             // Pennsylvania is drawn first; New Jersey and the other counties follow it
    if (a < 0.01) return;
    const t = done() ? 1 : clock / 1000, quiet = dive(); ctx.lineWidth = 1; ctx.lineJoin = "round";
    ctx.globalAlpha = a * clamp((t - 0.7) / 1) * (0.42 - 0.2 * quiet); ctx.strokeStyle = C.line; ctx.beginPath();
    for (const r of others) r.forEach((p, i) => { const q = out(p[0], p[1], p[2]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    ctx.stroke();
    states.forEach((o, i) => {
      const k = done() ? 1 : ease(clamp((t - i * 0.7) / 1.5)); if (k <= 0) return;
      ctx.lineWidth = i ? 1 : 2 - quiet; const lit = i ? 0 : 1 - quiet, full = a * (i ? 0.6 : 1) * (1 - 0.55 * quiet);
      for (const r of o.rings) {
        trace(r.slice(0, Math.max(2, Math.ceil(r.length * k))).map((p) => out(p[0], p[1], p[2])));
        if (lit < 1) { ctx.globalAlpha = full * (1 - lit); ctx.strokeStyle = C.line; ctx.stroke(); } if (lit > 0) { ctx.globalAlpha = full * lit; ctx.strokeStyle = C.text; ctx.stroke(); }
      }
    });
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  function drawLand(a) {
    const shown = span(4300, 5500); ctx.lineJoin = "round";
    if (!ground && shown) { ctx.globalAlpha = a; ctx.fillStyle = C.low; line(coast.map((p) => on(p[0], p[1], p[2])), true); ctx.fill(); }
    if (shown > 0) {
      ctx.globalAlpha = a * shown; ctx.strokeStyle = tint("line", 0.5); ctx.beginPath();
      for (const r of paths) r.forEach((p, i) => { const q = on(p[0], p[1], p[2]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
      ctx.stroke();
    }
    counties.forEach((c, i) => {                                       // a line runs round each county, the land inside takes the light, and it settles
      const t = locked(i); if (t <= 0) return;
      const round = glide(clamp(t / 0.95)), glow = glide(clamp((t - 0.35) / 0.5)) * (1 - glide(clamp((t - 0.85) / 1.2))), calmed = glide(clamp((t - 0.95) / 1.2)), pts = fromWest[i].map((p) => on(p[0], p[1], p[2]));
      if (glow > 0.002) { trace(pts); ctx.closePath(); ctx.globalAlpha = a * 0.2 * glow; ctx.fillStyle = C.mark; ctx.fill(); }
      if (round < 1) trace(bothWays(pts, round)); else { trace(pts); ctx.closePath(); }
      if (calmed > 0) { ctx.globalAlpha = a * calmed; ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.stroke(); }
      if (calmed < 1) { ctx.globalAlpha = a * (1 - calmed); ctx.strokeStyle = C.mark; ctx.lineWidth = 1.7 - 0.7 * calmed; ctx.stroke(); }
    });
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
    if (!done() && clock > RUN.lock[0] - 200 && clock < 6000) {        // four corners close on the 14, hold, and let go
      const t = span(RUN.lock[0] - 200, 4900), gone = span(5300, 5950), hold = Math.sin(Math.PI * clamp((clock - 4900) / 420)), wide = 1 - t;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of edge) { const q = on(p[0], p[1], p[2]); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      const pad = 16 + 150 * wide + 14 * gone - 4 * hold, L = small() ? 16 : 26; x0 = Math.max(x0 - pad, small() ? 12 : 20); y0 = Math.max(y0 - pad, 20); x1 = Math.min(x1 + pad, W - (small() ? 12 : 20)); y1 = Math.min(y1 + pad, H - 20);
      ctx.globalAlpha = a * clamp(t * 2.2) * (1 - gone); ctx.strokeStyle = C.mark; ctx.lineWidth = 1.6 + 0.8 * hold; ctx.lineJoin = "miter";
      for (const [x, y, u, v] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { line([[x + u * L, y], [x, y], [x, y + v * L]]); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    }
  }
  const edge = coast.filter((_, i) => i % 4 === 0);
  const fromWest = counties.map((c) => { const r = c.rim, k = r.reduce((b, p, i) => (p[0] < r[b][0] ? i : b), 0); return [...r.slice(k), ...r.slice(0, k)]; });
  /** The part of a closed line that has been drawn when it sets off both ways from its first point, to meet on the far side. */
  function bothWays(pts, f) {
    const n = pts.length, d = pts.map((p, i) => { const q = pts[(i + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), each = d.reduce((a, b) => a + b, 0) * f / 2;
    const arm = (way) => { const got = []; let left = each; for (let i = 0; i < n && left > 0; i++) { const a = (way * i + n) % n, b = (way * (i + 1) + n) % n, l = d[way > 0 ? a : b] || 1e-6, u = Math.min(1, left / l); got.push([pts[a][0] + (pts[b][0] - pts[a][0]) * u, pts[a][1] + (pts[b][1] - pts[a][1]) * u]); left -= l; } return got; };
    return [...arm(-1).reverse(), pts[0], ...arm(1)];
  }
  const reachAt = Array.from({ length: 101 }, (_, i) => {             // how far north and south the land goes, from west to east
    const x = (i / 100 - 0.5) * TW * 0.996, ys = [];
    coast.forEach((p, k) => { const q = coast[(k + 1) % coast.length]; if (p[0] > x !== q[0] > x) ys.push(p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])); });
    return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
  });
  const reach = (x) => { const u = clamp((x / (TW * 0.996) + 0.5) * 100, 0, 99.999), i = Math.floor(u), a = reachAt[i] || reachAt[i + 1] || [0, 0], b = reachAt[i + 1] || a; return [a[0] + (b[0] - a[0]) * (u - i), a[1] + (b[1] - a[1]) * (u - i)]; };
  const scanning = () => !done() && clock > RUN.scan[0] && clock < RUN.scan[1];
  function drawScan(a) {                                               // a line of light crosses the land, and each home answers it
    if (!scanning()) return;
    const x = scanX(), pings = [];
    if (x < TW * 0.5) {
      const [n, s] = reach(x), ys = Array.from({ length: 61 }, (_, i) => n + (i / 60) * (s - n)), low = ys.map((y) => on(x, y, high(x, y))), top = ys.map((y) => on(x, y, high(x, y), 46));
      const g = ctx.createLinearGradient(0, low[30][1], 0, top[30][1]); g.addColorStop(0, tint("mark", 0.3)); g.addColorStop(1, tint("mark", 0));
      ctx.globalAlpha = a; ctx.fillStyle = g; line([...low, ...top.reverse()], true); ctx.fill(); ctx.strokeStyle = C.mark; ctx.lineWidth = 2; line(low); ctx.stroke(); ctx.lineWidth = 1;
    }
    ctx.strokeStyle = C.mark;
    for (const h of homes) { const d = x - h.wx; if (d > 0 && d < 9) pings.push([h, d / 9]); }
    for (let b = 0; b < 4; b++) {                                      // four strengths, so a thousand answers cost four strokes
      ctx.globalAlpha = a * (0.95 - b * 0.24); ctx.beginPath();
      for (const [h, d] of pings) if (Math.min(3, Math.floor(d * 4)) === b) { const q = on(h.wx, h.wy, h.wz), r = 2 + 7 * settle(d); ctx.moveTo(q[0] + r, q[1]); ctx.ellipse(q[0], q[1], r, r * 0.68, 0, 0, 6.2832); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const outline = coast.filter((_, i) => i % 3 === 0), found = sheets.map((list) => list.filter((o) => o.pass).length);
  /** The five tests. Each has its own sheet above the land. Every home it applies to goes up to it, a line crosses, and only the ones worth it stay. */
  function drawSheets() {
    const open = apart(); if (open < 0.01) return;
    const fold = 1 - ease(part("close")), k = eye.k, d = small() ? 1.4 : 2;
    STRATEGIES.forEach((s, i) => {
      const t = testAt(i), z = up + sheetAt(i), live = clamp(t / 0.27) * (1 - clamp((t - CLIMB - CROSS) / 0.25)), x = testX(i), rim = outline.map((p) => at(p[0], p[1], z * k)), seen = clamp(open * 2.2 - i * 0.24);
      line(rim, true); ctx.globalAlpha = seen * fold; ctx.fillStyle = tint("ground", 0.34); ctx.fill(); ctx.fillStyle = tint("mark", 0.018 + 0.05 * live); ctx.fill();
      ctx.strokeStyle = live > 0.02 ? C.mark : C.line; ctx.globalAlpha = seen * fold * (0.5 + 0.5 * live); ctx.lineWidth = 1 + 0.7 * live; ctx.stroke(); ctx.lineWidth = 1;
      if (t > 0) {
        const going = [], stay = [], falling = [], trails = [];
        for (const { h, pass } of sheets[i]) {
          const u = ease(clamp((t - h.lag * LAG) / 0.28)); if (u <= 0) continue;
          const b = clamp((x - h.wx) / 11), gone = b > 0 && !pass; if (b >= 1 && !pass) continue;
          const q = at(h.wx, h.wy, ((h.wz * flat * (1 - u) + up) + sheetAt(i) * u - (gone ? 7 * b * b : 0)) * k);
          if (u < 1) { if (h.lag < 0.09) trails.push([q, at(h.wx, h.wy, (h.wz * flat * (1 - u) + up + sheetAt(i) * Math.max(0, u - 0.22)) * k)]); going.push(q); } else if (pass && b > 0) stay.push([q, b]); else if (gone) falling.push([q, b]); else going.push(q);
        }
        strokes(trails, C.text, 0.35 * fold, 1);
        ctx.globalAlpha = 0.9 * fold; ctx.fillStyle = shade[3]; for (const q of going) ctx.fillRect(q[0] - d / 2, q[1] - d / 2, d, d);
        ctx.fillStyle = shade[1]; for (const [q, b] of falling) { ctx.globalAlpha = (1 - b) * 0.9; ctx.fillRect(q[0] - d / 2, q[1] - d / 2, d, d); }
        if (t > CLIMB && x > -TW * 0.498 && x < TW * 0.498) {                                // the line that does the sum
          const [n, e] = reach(x), a = at(x, n, z * k), b = at(x, e, z * k), x9 = Math.max(x - 9, Math.min(x, -TW * 0.497)), [n9, e9] = reach(x9), w = at(x9, n9, z * k), v = at(x9, e9, z * k), g = ctx.createLinearGradient((w[0] + v[0]) / 2, 0, (a[0] + b[0]) / 2, 0);
          g.addColorStop(0, tint("mark", 0)); g.addColorStop(1, tint("mark", 0.26)); ctx.globalAlpha = 1; ctx.fillStyle = g; line([w, a, b, v], true); ctx.fill(); ctx.strokeStyle = C.mark; ctx.lineWidth = 2; line([a, b]); ctx.stroke(); ctx.lineWidth = 1;
        }
        for (const [q, b] of stay) { const r = 3 + 13 * settle(b); ctx.globalAlpha = 1 - b * 0.75; ctx.strokeStyle = C.mark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(q[0], q[1], r, r * 0.5, 0, 0, 6.2832); ctx.stroke(); ctx.lineWidth = 1; ctx.globalAlpha = 1; ctx.fillStyle = C.mark; ctx.beginPath(); ctx.arc(q[0], q[1], small() ? 2.4 : 3.4, 0, 6.2832); ctx.fill(); }
      }
      let r = rim[0]; for (const p of rim) if (p[0] > r[0]) r = p;      // what it is, and what it found
      const told = clamp((t - CLIMB - CROSS + 0.08) / 0.2), n = Math.round(sheets[i].length * clamp((x + TW * 0.5) / TW)), px = small() ? 12 : 17, tx = r[0] + (small() ? 7 : 16);
      ctx.globalAlpha = seen * fold * (t > 0 ? 1 : 0.4); type(px, 600); label(LABEL[s], tx, r[1] - 2, C.text, "left");
      if (t > 0) { type(small() ? 10.5 : 14); ctx.globalAlpha = seen * fold; label(told > 0 ? T(found[i] ? (found[i] === 1 ? "sheet.one" : "sheet.many") : "sheet.none", { n: found[i] }) : t < CLIMB ? T("sheet.homes", { n: num(sheets[i].length) }) : num(n), tx, r[1] + px, told > 0 && found[i] ? C.mark : C.body, "left"); }
      ctx.globalAlpha = 1;
    });
  }
  function drawRing(now) {
    if (ring.on < 0.02 || ring.miles < 0.5) return;
    const n = 120, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, x = ring.x + Math.cos(a) * ring.miles, y = ring.y + Math.sin(a) * ring.miles, inside = Math.abs(x) < TW / 2 && Math.abs(y) < TH / 2; return on(x, y, inside ? high(x, y) : highOut(x, y)); });
    ctx.globalAlpha = ring.on * 0.75; ctx.strokeStyle = C.mark; ctx.lineWidth = 1.3; line(pts, true); ctx.stroke();
    if (!calm) for (let i = 0; i < 22; i++) { const k = (Math.floor(now / 34) - i + n * 1e4) % n; ctx.globalAlpha = ring.on * (1 - i / 22); ctx.lineWidth = 1.3 + 2.4 * (1 - i / 22); line([pts[k], pts[(k + n - 1) % n]]); ctx.stroke(); }
    const c = on(ring.x, ring.y, high(ring.x, ring.y)); ctx.globalAlpha = ring.on; ctx.lineWidth = 1.8; ctx.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(c[0] + x * 4, c[1] + y * 4); ctx.lineTo(c[0] + x * 11, c[1] + y * 11); } ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  const boxes = (list, r) => list.some((b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]);
  function drawNames(a) {
    if (a <= 0) return;
    const counting = scanning(), px = small() ? 11 : 13.5, taken = homes.filter((h) => h.named && h.tag).map((h) => h.tag);
    if (counting) { for (const c of counties) c.so = 0; for (const h of homes) if (h.wx < scanX()) counties[h.county].so++; }
    ctx.lineJoin = "round"; ctx.strokeStyle = tint("low", 0.9); ctx.lineWidth = 3.5;
    const write = (words, x, y, size, w, colour) => { type(size, w); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.strokeText(words, x, y); label(words, x, y, colour, "center", "middle"); };
    ctx.globalAlpha = a;
    if (ground) { if (counting) for (const c of counties) if (c.so) { const o = c.sign, x = o.x, y = o.y + o.size * 0.55, p = on(x, y, o.level); write(String(c.so), p[0], p[1] + px * 1.1, px + 1, 700, C.mark); } }
    else for (const c of counties) {
      const p = on(c.at[0], c.at[1], high(c.at[0], c.at[1])), half = c.name.length * px * 0.3;
      const spot = [[0, 0], [0, 24], [0, -24], [0, 44], [half + 34, 16], [-half - 34, 16], [0, 66], [0, -46]].map(([x, y]) => [p[0] + x, p[1] + y]).find(([x, y], i) => !boxes(taken, [x - half, y - 8, x + half, y + 8]) && (i < (small() ? 1 : 3) || within(c.ring, ...groundAt(x, y + 6))));      // it may move aside for a home, but not out of its county
      if (!spot || (done() && !small() && spot[0] < SIDE() + half)) continue;
      taken.push([spot[0] - half - 3, spot[1] - 8, spot[0] + half + 3, spot[1] + 8]);
      write(c.name, spot[0], spot[1], px, 600, C.text);
      if (counting && c.so) write(String(c.so), spot[0], spot[1] + px * 1.3, px, 400, C.mark);
    }
    if (ground) for (const { sign: o } of counties) { const l = [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]].map(([x, y]) => on(o.x + x * o.half, o.y + y * o.size, o.level)); taken.push([Math.min(...l.map((p) => p[0])), Math.min(...l.map((p) => p[1])), Math.max(...l.map((p) => p[0])), Math.max(...l.map((p) => p[1]))]); }      // a town steps aside for its county
    const near = clamp((cam.k - 17) / 10) * a;                        // closer in, the towns get their names
    if (near > 0) { ctx.globalAlpha = near; for (const c of counties) for (const t of c.towns) { const p = on(t[0], t[1], high(t[0], t[1])), half = t[4].length * 3.6; if (p[0] < (done() ? SIDE() + half : 0) || p[0] > W || boxes(taken, [p[0] - half, p[1] - 7, p[0] + half, p[1] + 7])) continue; taken.push([p[0] - half, p[1] - 7, p[0] + half, p[1] + 7]); write(t[4], p[0], p[1], 12.5, 400, C.body); } }
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }

  /** A box standing on the ground: four corners in miles, a height in pixels. */
  function block(corner, z, edge, face) {
    const low = corner.map(([x, y, g]) => at(x, y, g)), top = corner.map(([x, y, g]) => at(x, y, g + z));
    ctx.strokeStyle = edge; ctx.fillStyle = face; ctx.lineJoin = "round";
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, turnOf = (low[j][0] - low[i][0]) * (top[i][1] - low[i][1]) - (low[j][1] - low[i][1]) * (top[i][0] - low[i][0]);
      if (turnOf > 0) { line([low[i], low[j], top[j], top[i]], true); ctx.fill(); ctx.stroke(); }
    }
    line(top, true); ctx.fill(); ctx.stroke();
  }

  let named = false;
  let alive = null;                                                   // the open lot as last drawn: its corners, where a house could go, and the house that stands in front of the line
  function drawAlive(t) {
    if (!alive || alive.a < 0.02 || calm) return;
    const pts = alive.edge.map((p) => at(p[0], p[1])), n = pts.length, len = pts.map((p, i) => Math.hypot(pts[(i + 1) % n][0] - p[0], pts[(i + 1) % n][1] - p[1])), all = len.reduce((a, b) => a + b, 0);
    const spot = (f) => { let d = (((f % 1) + 1) % 1) * all, i = 0; while (d > len[i] && i < n - 1) d -= len[i++]; const q = pts[(i + 1) % n], e = d / len[i]; return [pts[i][0] + (q[0] - pts[i][0]) * e, pts[i][1] + (q[1] - pts[i][1]) * e]; };
    ctx.save();
    if (alive.house) { const h = alive.house.flatMap(([x, y, z]) => [at(x, y), at(x, y, z * eye.k)]), c = hull(h); ctx.beginPath(); ctx.rect(0, 0, W, H); c.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.clip("evenodd"); }
    if (alive.tag) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(...alive.tag); ctx.clip("evenodd"); }
    ctx.strokeStyle = C.mark; ctx.lineCap = "round";
    for (const from of [0, 0.5]) for (let i = 0; i < 30; i++) { const f = t * 0.13 + from - i * 0.0085; ctx.globalAlpha = alive.a * Math.pow(1 - i / 30, 1.6); ctx.lineWidth = 1.6 + 3.2 * (1 - i / 30); line([spot(f), spot(f - 0.0095)]); ctx.stroke(); }
    if (alive.plan) { ctx.globalAlpha = alive.a; ctx.lineCap = "butt"; ctx.lineWidth = 1.8; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 34; line(alive.plan.map((p) => at(p[0], p[1])), true); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore(); ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  function hull(list) {                                               // the outline round a handful of points
    const p = [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), side = (l) => { const o = []; for (const q of l) { while (o.length > 1 && turn(o[o.length - 2], o[o.length - 1], q) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
    return [...side(p), ...side(p.reverse())];
  }

  /** The streets and lots around the selected home, drawn as the camera gets low enough to see them. */
  function drawLots() {
    const h = homeOf(faced), L = LOT[faced.rank], a = clamp((cam.k - 320) / 500) * (selected || flight ? 1 : 0);
    if (a <= 0) return;
    const th = -street(h), c = Math.cos(th), s = Math.sin(th), F = FEET;
    const to = (x, y, z = 0) => at(h.wx + (x * c - y * s) * F, h.wy + (x * s + y * c) * F, z * F * eye.k);
    const world = (x, y) => [h.wx + (x * c - y * s) * F, h.wy + (x * s + y * c) * F, 0];
    const fit = Math.min(W * 0.62, H) / (Math.max(L.f * 2.9, L.d * 1.7) * FEET), low = cam.k / fit, near = Math.hypot(h.wx - cam.x, h.wy - cam.y) * 5280, span = Math.min(9000, (W / cam.k) * 5280 * 1.1);
    if (near > span * 2) return;
    const lw = Math.min(60, Math.max(44, L.f)), ld = L.d, sw = 52, run = 9 * lw + sw, period = 2 * ld + sw;
    ctx.globalAlpha = a; ctx.strokeStyle = tint("line", 0.75); ctx.lineWidth = 1; ctx.beginPath();
    const rows = Math.ceil(span / period), cols = Math.ceil(span / run);
    for (let r = -rows; r <= rows; r++) for (const y of [r * period + ld / 2 + 6, r * period + ld / 2 + sw - 6]) { const p = to(-span, y), q = to(span, y); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    for (let k = -cols; k <= cols; k++) for (const x of [k * run - L.f / 2 - 3 * lw - sw + 6, k * run - L.f / 2 - 3 * lw - 6]) { const p = to(x, -span), q = to(x, span); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    ctx.stroke();
    const b = clamp((low - 0.16) / 0.5);
    if (b > 0) {
      const lots = [], wide = Math.min(span, 1100);
      for (let r = -Math.ceil(wide / period); r <= Math.ceil(wide / period); r++) for (const back of [0, 1]) for (let k = -Math.ceil(wide / run); k <= Math.ceil(wide / run); k++) {
        const y0 = r * period - ld / 2 - back * ld, first = k * run - L.f / 2 - 3 * lw;
        let x = first;
        for (let i = 0; x < first + run - sw - lw * 0.5; i++) {
          const mine = r === 0 && !back && k === 0 && i === 3, w = mine ? L.f : lw, p = to(x + w / 2, y0 + ld / 2);
          if (p[0] > -200 && p[0] < W + 200 && p[1] > -200 && p[1] < H + 200) lots.push({ x, y: y0, w, back, mine, p, seed: hash(x + r * 7.7, y0 + k * 3.1) });
          x += w;
        }
      }
      lots.sort((m, n) => m.p[1] - n.p[1]);
      ctx.globalAlpha = a * b; ctx.strokeStyle = tint("line", 0.45); ctx.beginPath();
      for (const o of lots) if (!o.mine) [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + ld], [o.x, o.y + ld], [o.x, o.y]].forEach((q, i) => { const p = to(q[0], q[1]); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.stroke();
      const mine = lots.find((o) => o.mine);
      if (mine) { line([[mine.x, mine.y], [mine.x + mine.w, mine.y], [mine.x + mine.w, mine.y + ld], [mine.x, mine.y + ld]].map((q) => to(q[0], q[1])), true); ctx.fillStyle = tint("mark", 0.16); ctx.fill(); ctx.strokeStyle = calm ? C.mark : tint("mark", 0.5); ctx.lineWidth = calm ? 2 : 1.2; ctx.stroke(); ctx.lineWidth = 1;
        alive = { a: a * clamp((b - 0.55) / 0.45), edge: [world(mine.x, mine.y), world(mine.x + mine.w, mine.y), world(mine.x + mine.w, mine.y + ld), world(mine.x, mine.y + ld)] }; }
      const house = (x, y, w, d, z, edge, face) => block([world(x, y), world(x + w, y), world(x + w, y + d), world(x, y + d)], z * F * eye.k, edge, face);
      for (const o of lots) {
        if (o.mine) {
          if (L.b) { const [w, d, z, set] = L.b, x = o.x + (faced.rank === 2 ? 14 : (o.w - w) / 2), y = o.y + ld - set - d; if (alive) alive.house = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(([p, q]) => [...world(p, q).slice(0, 2), z * F]); house(o.x + (faced.rank === 2 ? 14 : (o.w - w) / 2), o.y + ld - set - d, w, d, z, C.text, C.high); }
          else { if (alive) alive.plan = [[o.x + 15, o.y + 40], [o.x + o.w - 15, o.y + 40], [o.x + o.w - 15, o.y + ld - 30], [o.x + 15, o.y + ld - 30]].map(([p, q]) => world(p, q)); if (calm) { ctx.setLineDash([5, 5]); ctx.strokeStyle = C.text; line([[o.x + 15, o.y + 40], [o.x + o.w - 15, o.y + 40], [o.x + o.w - 15, o.y + ld - 30], [o.x + 15, o.y + ld - 30]].map((q) => to(q[0], q[1])), true); ctx.stroke(); ctx.setLineDash([]); } }   // where a house could go
        } else if (o.seed > 0.12) {
          const w = o.w * (0.5 + o.seed * 0.2), d = 28 + o.seed * 22, z = 14 + ((o.seed * 7) % 1) * 15, set = 12 + ((o.seed * 13) % 1) * 12;
          house(o.x + (o.w - w) / 2, o.back ? o.y + set : o.y + ld - set - d, w, d, z, C.line, C.low);
        }
      }
      if (mine && b > 0.9) {
        ctx.globalAlpha = (b - 0.9) * 10;
        for (const [p, q, off, words] of [[[mine.x, mine.y + ld], [mine.x + mine.w, mine.y + ld], 20, `${L.f} ft`], [[mine.x + mine.w, mine.y], [mine.x + mine.w, mine.y + ld], 0, `${L.d} ft`]]) {
          const A = to(p[0], p[1] + off), B = to(q[0], q[1] + off);
          if (off) { ctx.strokeStyle = C.body; line([to(p[0], p[1]), A, B, to(q[0], q[1])]); ctx.stroke(); }
          type(13, 600); const x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, w = ctx.measureText(words).width + 14; ctx.fillStyle = C.ground; ctx.fillRect(x - w / 2, y - 11, w, 22); if (!off && alive) alive.tag = [x - w / 2, y - 11, w, 22]; label(words, x, y + 1, C.text, "center", "middle");
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawHomes() {
    const far = clamp((900 - cam.k) / 500), d = small() ? 1.5 : 2, k = eye.k, dots = [[], [], []], close = [], sticks = [], tips = [], asked = view === "search" && done();
    const big = clamp((cam.k - 34) / 30), x0 = done() || clock > RUN.scan[1] ? 1e9 : clock < RUN.scan[0] ? -1e9 : scanX(), hush = (1 - 0.55 * apart()) * (asked ? 0.62 : 1), told = done() ? 1 : part("close");
    for (const h of homes) {
      if (h.wx > x0) { h.sx = -99; continue; }
      const q = on(h.wx, h.wy, h.wz); h.sx = q[0]; h.sy = q[1];
      if (h.named && told > 0) continue;
      if (q[0] < -9 || q[0] > W + 9 || q[1] < -9 || q[1] > H + 70 || far < 0.02) continue;
      if (h.glow > 0.02) { const t = on(h.wx, h.wy, h.wz, (9 + 58 * clamp((h.back[ask.kind] - ask.least[ask.kind]) / (RANGE[ask.kind][1] - RANGE[ask.kind][0]))) * h.glow * (small() ? 0.7 : 1)); sticks.push([q, t]); tips.push([t, h.glow]); if (h.glow > 0.5) continue; }
      if (big > 0.02) { close.push(h); continue; }
      dots[x0 - h.wx < 14 ? 1 : h.under ? 2 : 0].push(q);
    }
    dots.forEach((list, i) => { ctx.fillStyle = shade[i === 1 ? 3 : 1]; ctx.globalAlpha = far * (i === 2 ? 0.3 : done() ? 0.8 : 0.92) * hush; for (const q of list) ctx.fillRect(q[0] - (d * q[2]) / 2, q[1] - (d * q[2]) / 2, d * q[2], d * q[2]); });
    strokes(sticks, C.mark, 0.6 * far, 1.1); ctx.fillStyle = C.mark; for (const [q, g] of tips) { const r = (small() ? 2.2 : 3) + 5 * Math.sin(Math.PI * g) * (g < 0.98 ? 1 : 0); ctx.globalAlpha = far * Math.min(1, g * 1.4); ctx.fillRect(q[0] - r / 2, q[1] - r / 2, r, r); }
    ctx.globalAlpha = 1;
    if (close.length) {                                               // close in, a dot becomes a small building
      ctx.globalAlpha = big * far; ctx.lineWidth = 1; const s = (small() ? 3 : 4.4) / k;
      for (const h of close.sort((a, b) => a.sy - b.sy)) { const z = (h.wz * flat + up) * k, w = s * (h.type === "Condo" ? 1.5 : 1), t = (h.type === "Empty lot" ? 0.6 : h.type === "Condo" ? 14 : h.type === "Two to four units" ? 11 : 7) * (0.7 + 0.3 * big); block([[h.wx - w, h.wy - s, z], [h.wx + w, h.wy - s, z], [h.wx + w, h.wy + s, z], [h.wx - w, h.wy + s, z]], t, shade[1], C.high); }
      ctx.globalAlpha = 1;
    }
  }

  /** A cone standing on its point: a pale beam that opens as it climbs, with rings running up it. Wider and taller means more room. */
  function cone(x, y, z, tallPx, wide, me, a, t) {
    const n = 32, R = wide / eye.k, round = (f, turn = 0, m = n) => Array.from({ length: m }, (_, i) => { const b = turn + (i / m) * Math.PI * 2; return at(x + Math.cos(b) * R * f, y + Math.sin(b) * R * f, z + tallPx * f); });
    const foot = at(x, y, z), top = round(1); let l = top[0], r = top[0]; for (const p of top) { if (p[0] < l[0]) l = p; if (p[0] > r[0]) r = p; }
    const mid = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], fill = ctx.createLinearGradient(foot[0], foot[1], mid[0], mid[1]);
    fill.addColorStop(0, tint("mark", 0.75)); fill.addColorStop(0.35, tint("mark", 0.32)); fill.addColorStop(1, tint("mark", 0.1));
    ctx.globalAlpha = a; ctx.fillStyle = fill; line([foot, l, r], true); ctx.fill(); line(top, true); ctx.fillStyle = tint("mark", me ? 0.42 : 0.26); ctx.fill();
    strokes(round(1, t * 0.5, 10).map((p) => [foot, p]), C.mark, a * 0.34, 0.8);
    for (let i = 0; i < 3; i++) { const f = (t * 0.28 + i / 3) % 1; ctx.globalAlpha = a * Math.sin(Math.PI * f) * 0.95; ctx.strokeStyle = C.mark; ctx.lineWidth = 1.2; line(round(f), true); ctx.stroke(); }
    ctx.globalAlpha = a; ctx.strokeStyle = me ? C.text : C.mark; ctx.lineWidth = me ? 2 : 1.4; line(top, true); ctx.stroke();
    const base = Array.from({ length: 24 }, (_, i) => at(x + Math.cos(i / 24 * 6.2832) * R * 0.32, y + Math.sin(i / 24 * 6.2832) * R * 0.32, z)); ctx.lineWidth = 1.2; ctx.strokeStyle = C.mark; line(base, true); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
    return { foot, mid, l, r };
  }
  function drawMarks(now) {
    ctx = overCtx; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const told = done() ? 1 : ease(clamp((clock - RUN.close[0] - 300) / 1100)), t = calm ? 0.6 : now / 1000, show = clamp((700 - cam.k) / 400);
    drawAlive(t); drawRing(now);
    if (told > 0 && show > 0.02) {
      const tags = [];
      for (const h of homes.filter((o) => o.named && (view !== "search" || o.glow > 0.02)).sort((a, b) => (a === hover) - (b === hover) || a.sy - b.sy)) {
        const n = h.named, me = n === selected || h === hover, room = n.max - n.ask, s = (small() ? 0.75 : 1) * told, near = clamp(cam.k / poseFor().k, 0.8, 1.5) * (me ? 1.25 : 1) * (view === "search" ? h.glow : 1), fall = done() ? 0 : sheetAt(STRATEGIES.indexOf(n.bestS));
        const c = cone(h.wx, h.wy, (h.wz * flat + up + fall) * eye.k, (19 + room * 0.62) * s * near, (6.5 + room * 0.17) * s * near, me, show * told, t + n.rank * 0.37);
        h.px = c.mid[0]; h.py = c.mid[1]; h.tag = [c.l[0] - 4, c.mid[1] - 9, c.r[0] + 4, c.foot[1] + 6];
        const words = c.mid[0] < (small() ? 0 : SIDE() - 20) || c.mid[0] > W ? 0 : clamp(told * 3 - 2); if (!words || (small() && !me) || (hover && hover.named && !me)) continue;
        const px = me ? 17 : 14.5; type(px, 700); const more = me ? n.gain[0] : "", gap = me ? 16 : 0, a = ctx.measureText(n.addr).width, w = a + gap + (me ? ctx.measureText(more).width : 0), flip = c.r[0] + 22 + w > W - 8, tx = flip ? c.l[0] - 10 - w : c.r[0] + 10, ty = c.mid[1] + 2, r = me ? 16 : 10;
        let y1 = ty; const box = () => [tx, y1 - r, tx + w, y1 + r]; for (const d of [0, 14, -14, 26, -26, 40, -40]) { y1 = ty + d; if (!boxes(tags, box())) break; } if (me) y1 = ty; tags.push(box());
        h.tag = [Math.min(c.l[0], tx), Math.min(c.mid[1] - 9, y1 - r), Math.max(c.r[0], tx + w), Math.max(c.foot[1] + 6, y1 + r)]; ctx.globalAlpha = show * words;
        if (me) { ctx.fillStyle = C.mark; ctx.beginPath(); ctx.roundRect(tx - 8, y1 - 16, w + 16, 32, 5); ctx.fill(); label(n.addr, tx, y1 + 1, C.ground, "left", "middle"); label(more, tx + a + gap, y1 + 1, C.ground, "left", "middle"); }      // the one pointed at turns over: dark on light
        else { ctx.lineJoin = "round"; ctx.strokeStyle = tint("ground", 0.94); ctx.lineWidth = 5; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.strokeText(n.addr, tx, y1); label(n.addr, tx, y1, C.mark, "left", "middle"); }
        ctx.globalAlpha = 1; ctx.lineWidth = 1;
      }
      if (told >= 1 && !named) { named = true; wake(); }                 // the county names make way once the homes have theirs
    } else { named = false; for (const h of homes) if (h.named) h.tag = null; }
    ctx = flatCtx;
  }

  function draw() {
    if (!done()) direct();
    aim(); flat = clamp((420 - cam.k) / 300) * RISE; up = lifted() * (flat / RISE);
    const land = clamp((900 - cam.k) / 500), t = clock / 1000, open = apart();
    const near = land * span(2900, 5000), wide = land * (done() ? 0.6 : clamp(t / 1.3) * (1 - 0.4 * dive())) * (1 - 0.6 * open);
    if (ground) ground(wide, near * (1 - 0.35 * open), scanning() ? scanX() : null, span(4700, 5900) * clamp((330 - cam.k) / 120) * clamp((cam.k - NAMED_AT) / 1.2));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    drawStates(land * (1 - 0.6 * open)); if (land > 0.01) drawLand(land * (1 - 0.35 * open));
    alive = null; drawLots();
    drawScan(land); drawHomes(); drawSheets();
    drawNames(land * clamp((230 - cam.k) / 80) * span(4900, 5900) * (1 - clamp(open * 3)));
  }

  // ---- time: the ground is redrawn only while it moves; the cones keep turning ---------------------------------------------
  let raf = 0, last = 0, dirty = true;
  function wake() { dirty = true; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0;
    const dt = clamp(now - last, 0, 48); last = now;
    let moving = dirty; dirty = false;
    if (!done() && !still) { clock = Math.min(END, clock + dt); follow(now); moving = true; dirty = true; }
    if (flight) { const f = flight, t = clamp((now - f.t0) / f.ms); f.step(t); if (t >= 1 && flight === f) flight = null; moving = true; dirty = true; }
    if (zoom) { if (!zoomStep(1 - Math.exp(-dt / 70))) zoom = null; moving = true; dirty = true; }
    if (done()) { let stir = false; for (const h of homes) { const to = view === "search" && works(h) ? 1 : 0; if (h.glow !== to) { h.glow = calm || Math.abs(to - h.glow) < 0.01 ? to : h.glow + (to - h.glow) * (1 - Math.exp(-dt / 130)); stir = true; } } if (stir) moving = dirty = true; if (view === "search") roll(homes.filter(works).length, 4);
      const f = calm ? 1 : 1 - Math.exp(-dt / 140), want = view === "search" && !selected ? 1 : 0; for (const [k, to] of [["x", ask.x], ["y", ask.y], ["miles", want ? ask.miles : 0], ["on", want]]) if (ring[k] !== to) { ring[k] += (to - ring[k]) * f; if (Math.abs(to - ring[k]) < 0.004) ring[k] = to; moving = dirty = true; } }
    if (moving) draw();
    drawMarks(now);
    if (!raf && (dirty || (!calm && !document.hidden))) raf = requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });

  // ---- the words: a title, a number that rolls, and whatever the desk is looking at this instant ----------------------------
  const head = $("headline"), tally = $("tally"), wheel = $("wheel"), unit = $("unit"), feed = $("feed"), panelEl = document.querySelector(".panel"), list = $("list"), file = $("home"), again = $("again");
  const sums = sheets.reduce((n, l) => n + l.length, 0), JERSEY = ["Warren", "Hunterdon", "Sussex", "Morris", "Somerset", "Mercer"];
  const arrive = (el, delay = 0) => { if (!calm && !still) el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 900, delay, fill: "backwards", easing: "cubic-bezier(.16,1,.3,1)" }); };
  /** New words: the old ones lift away, the new ones come up in their place, and what stands below moves over smoothly if they take more room. */
  function say(el, key, v) {
    if (el.dataset.say === key && el.textContent === T(key, v)) return;
    const move = !calm && !still && el.textContent, leaving = move && Number(getComputedStyle(el).opacity) > 0.05, below = tally.hidden ? null : tally.getBoundingClientRect().top;
    if (leaving) {
      const g = document.createElement("div"), c = getComputedStyle(el); g.textContent = el.textContent; g.setAttribute("aria-hidden", "true");
      Object.assign(g.style, { position: "absolute", left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`, fontFamily: c.fontFamily, fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight, letterSpacing: c.letterSpacing, textWrap: c.textWrap, color: c.color, whiteSpace: c.whiteSpace, pointerEvents: "none" });
      el.after(g); g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-14px)" }], { duration: 260, easing: "cubic-bezier(.4,0,.8,.5)", fill: "forwards" }).onfinish = () => g.remove();
    }
    el.style.opacity = el.style.transform = ""; el.classList.toggle("title", key === "title.state"); put(el, key, v); if (move) arrive(el, leaving ? 200 : 0);
    if (move && below !== null && !tally.hidden) { const d = below - tally.getBoundingClientRect().top; if (Math.abs(d) > 1) for (const q of [tally, feed]) q.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.16,1,.3,1)" }); }
  }
  let wheels = [], width = 0, rolled = 0;
  /** The number, on wheels: each digit turns, and carries the next one round as it passes nine. */
  function roll(value, digits) {
    if (digits !== width) {
      width = digits; rolled = 0; wheel.innerHTML = "";
      wheels = Array.from({ length: digits }, (_, i) => { const k = digits - 1 - i, d = document.createElement("span"), strip = document.createElement("i"); strip.textContent = "01234567890".split("").join("\n"); d.append(strip); wheel.append(d); if (k === 3) wheel.append(Object.assign(document.createElement("b"), { textContent: "," })); return { k, d, strip }; });
    }
    rolled += (value - rolled) * (calm || still ? 1 : 0.3); if (Math.abs(value - rolled) < 0.04) rolled = value;
    for (const { k, d, strip } of wheels) {
      const v = rolled / 10 ** k, low = v % 1, p = (Math.floor(v) % 10) + (k ? clamp((low - 0.9) * 10) : low);
      strip.style.transform = `translateY(${-p / 11 * 100}%)`; d.className = rolled < 10 ** k && k ? "off" : "";
    }
    const comma = wheel.querySelector("b"); if (comma) comma.className = rolled < 1000 ? "off" : "";
  }
  // The line under it resolves out of noise, the way a screen in a film finds its target.
  const NOISE = "ABCDEFGHKLMNPRSTUVXYZ0123456789$%"; let telling = "", told = 0;
  function tell(line, now) {                                           // line: [its name in words.js, what fills it]
    const words = line ? T(...line) : ""; if (line) { feed.dataset.say = line[0]; feed.dataset.fill = JSON.stringify(line[1] || {}); }
    if (words !== telling) { telling = words; told = now; }
    const n = still ? 1e9 : Math.floor((now - told) / 5); if (n > words.length + 6) { if (feed.textContent !== words) feed.textContent = words; return; }
    feed.textContent = [...words].map((c, i) => (i < n || c === " " || c === "\n" ? c : i < n + 7 ? NOISE[Math.floor(Math.random() * NOISE.length)] : " ")).join("");
  }
  const byWest = [...homes].sort((a, b) => a.wx - b.wx), sheetsWest = sheets.map((l) => [...l].sort((a, b) => a.h.wx - b.h.wx));
  const before = (l, x, at) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (at(l[m]) < x) lo = m + 1; else hi = m; } return lo; };
  const AS = (s) => T(`as.${s}`), typeOf = (h) => T(`type.${h.type}`) || h.type, countyOf = (h) => counties[h.county].name;
  let shown = null, beat = 0, line2 = null;
  function follow(now = performance.now()) {
    const over = done() || clock > RUN.close[0] + 600, act = clock < RUN.state[1] ? "state" : clock < RUN.scan[0] ? "lock" : clock < RUN.open[0] ? "scan" : "test";
    if (!selected && !(over && view === "search")) {
      say(head, `title.${over ? "final" : act}`);
      if (act === "state" && !still) { const o = span(1750, RUN.state[1]); head.style.opacity = String(1 - o); head.style.transform = `translate(${-70 * o}px,${-26 * o}px) scale(${1 + (small() ? 0 : 0.1) * o})`; }      // the camera goes past the name of the state
    }
    panelEl.classList.toggle("playing", !over); document.body.classList.toggle("ready", over); const early = clock < RUN.lock[0] + 380, was = tally.hidden; if (!over || view !== "search") tally.hidden = over || early; feed.hidden = over || early; if (was && !tally.hidden && !over) arrive(tally);
    if (!over && act !== "state") {
      const next = now - beat > 640;
      if (act === "lock") {
        const n = counties.filter((_, i) => locked(i) > 0.45).length; roll(n, 2); put(unit, "unit.lock");
        if (n) { const c = counties[n - 1].name; tell(n === 14 && clock > 5250 ? ["read.locked"] : ["read.county", { county: c, state: T(JERSEY.includes(c) ? "read.nj" : "read.pa") }], now); } else feed.textContent = "";
      } else if (act === "scan") {
        const n = before(byWest, scanX(), (h) => h.wx); roll(n, 4); put(unit, "unit.scan");
        if (next && n) { beat = now; const h = byWest[n - 1]; line2 = ["read.scan", { type: typeOf(h), county: countyOf(h), price: money(h.ask) }]; } tell(line2, now);
      } else {
        const part = sheetsWest.map((l, i) => l.length * clamp((testX(i) + TW * 0.5) / TW)), i = sheets.reduce((k, _, j) => (testAt(j) > CLIMB ? j : k), 0), x = testX(i); roll(part.reduce((a, b) => a + b, 0), 5); put(unit, "unit.test");
        const win = homes.reduce((w, h) => (h.named && h.named.bestS === STRATEGIES[i] && x > h.wx && (!w || h.wx > w.wx) ? h : w), null);      // one that clears holds the screen until the next
        if (win) { line2 = ["read.win", { address: win.named.addr, as: AS(STRATEGIES[i]) }]; beat = now; } else if (next) { const k = before(sheetsWest[i], x, (o) => o.h.wx); if (k) { beat = now; const h = sheetsWest[i][k - 1].h; line2 = ["read.test", { type: typeOf(h), county: countyOf(h), price: money(h.ask), worth: money(h.m[STRATEGIES[i]]), as: AS(STRATEGIES[i]) }]; } else line2 = ["read.start"]; }
        feed.classList.toggle("win", !!win); tell(line2, now);
      }
    }
    if (shown !== over) { shown = over; put(again, over ? "nav.again" : "nav.skip"); panel(); }
  }
  const finish = () => { if (done()) return; clock = END; Object.assign(cam, poseFor()); follow(); wake(); };
  function start() { for (const h of homes) h.tag = null; clock = 0; shown = null; width = 0; telling = ""; line2 = null; view = "map"; selected = null; $("search").hidden = true; ring.on = ring.miles = 0; for (const h of homes) h.glow = 0; flight = zoom = null; for (const b of document.querySelectorAll("[data-v]")) b.setAttribute("aria-pressed", String(b.dataset.v === "map")); head.hidden = false; follow(); wake(); }

  const listed = () => { list.innerHTML = `<table><thead><tr><th scope="col">${HT("list.home")}</th><th scope="col">${HT("list.pay")}</th><th scope="col">${HT("list.return")}</th></tr></thead><tbody>${NAMED.map((n, i) => `<tr data-i="${i}" style="--i:${i}"><th scope="row"><button type="button">${HT(`home.${n.rank}.addr`)}</button><small>${HT(`kind.${n.bestS}`)}</small></th><td>${money(n.max)}<small>${HT("list.asks", { price: money(n.ask) })}</small></td><td>${HT(`home.${n.rank}.gain`)}<small>${HT(n.bestS === "rental" ? "when.year" : "when.sold")}</small></td></tr>`).join("")}</tbody></table>`; };
  listed();
  list.addEventListener("click", (e) => { const r = e.target.closest("[data-i]"); if (r) go(view, NAMED[r.dataset.i]); });
  for (const r of list.querySelectorAll("[data-i]")) { r.addEventListener("pointerenter", () => { hover = homeOf(NAMED[r.dataset.i]); wake(); }); r.addEventListener("pointerleave", () => { hover = null; }); }
  const searchEl = $("search"), milesEl = $("miles"), leastEl = $("least"), kindsEl = $("kinds");
  const towns = counties.flatMap((c) => c.towns.map((t) => ({ name: t[4], x: t[0], y: t[1] }))), nearTown = () => towns.reduce((a, b) => (Math.hypot(b.x - ask.x, b.y - ask.y) < Math.hypot(a.x - ask.x, a.y - ask.y) ? b : a)).name;
  const back = (h) => `${h.back[ask.kind].toFixed(1)}%`, when = () => T(ask.kind === "rental" ? "when.year" : "when.sold");
  function find() {
    const k = ask.kind, [lo, hi] = RANGE[k], l = homes.filter(works).sort((a, b) => b.back[k] - a.back[k]);
    leastEl.min = lo; leastEl.max = hi; leastEl.value = ask.least[k]; milesEl.value = ask.miles; for (const e of [milesEl, leastEl]) e.style.setProperty("--at", (e.value - e.min) / (e.max - e.min));
    for (const b of kindsEl.children) b.setAttribute("aria-pressed", String(b.dataset.k === k));
    put($("miles-is"), "find.miles", { n: ask.miles, town: nearTown() }); put($("least-is"), "find.least", { n: Number(ask.least[k]).toFixed(1), when: when() }); put(unit, `${l.length === 1 ? "one" : "many"}.${k}`);
    $("best").innerHTML = l.slice(0, 3).map((h) => `<li><b>${back(h)}</b>${h.named ? HT(`home.${h.named.rank}.addr`) : HT("find.line", { type: typeOf(h), county: countyOf(h) })}<em>${HT("list.asks", { price: money(h.ask) })}</em></li>`).join("") || `<li>${HT("find.none")}</li>`; wake();
  }
  kindsEl.innerHTML = STRATEGIES.map((t) => `<button type="button" data-k="${t}">${HT(`kind.${t}`)}</button>`).join("");
  kindsEl.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) { ask.kind = b.dataset.k; find(); } });
  milesEl.addEventListener("input", () => { ask.miles = Number(milesEl.value); find(); }); leastEl.addEventListener("input", () => { ask.least[ask.kind] = Number(leastEl.value); find(); });
  function panel() {
    const over = done() || clock > RUN.close[0] + 600, asking = over && view === "search" && !selected;
    list.hidden = !over || !!selected || asking; file.hidden = !selected; searchEl.hidden = !asking; stage.classList.toggle("open", !!selected);
    if (over) { tally.hidden = !asking; if (asking) find(); }
    if (!selected) return;
    const n = selected, most = Math.max(n.ask, n.max);
    file.innerHTML = `<button type="button" class="back" aria-label="Back to all six homes"><svg viewBox="0 0 14 24" aria-hidden="true"><path d="M12 2 2 12l10 10"/></svg></button>` +
      `<h2>${HT(`home.${n.rank}.addr`)}</h2><p class="where">${HT("home.where", { kind: LABEL[n.bestS], county: n.county })}</p>` +
      `<dl class="sum"><div><dt>${HT("home.pay")}</dt><dd>${money(n.max)}<small>${HT("list.asks", { price: money(n.ask) })}</small></dd></div><div><dt>${HT("home.return")}</dt><dd>${HT(`home.${n.rank}.gain`)}<small>${HT(n.bestS === "rental" ? "when.year" : "when.sold")}</small></dd></div></dl>` +
      `<h3>${HT("home.description")}</h3><p>${HT(`home.${n.rank}.text`)}</p>` +
      `<h3>${HT("home.tests")}</h3><div class="tests">${[...Object.entries(n.t).map(([k, m]) => [`kind.${k}`, m, k === n.bestS ? "ok" : ""]), ["home.asking", n.ask, "ask"]].sort((a, b) => b[1] - a[1]).map(([name, m, kind]) => `<div class="${kind}"><b>${HT(name)}</b><span><i style="width:${(m / most) * 100}%"></i></span><em>${money(m)}</em></div>`).join("")}</div>`;
  }
  file.addEventListener("click", (e) => { if (!e.target.closest(".back")) return; const was = NAMED.indexOf(selected); go("map", null); if (e.detail === 0) list.querySelectorAll("button")[was].focus(); });

  // ---- what a visitor can do ----------------------------------------------------------------------------------------------
  function go(to, n) {
    if (n || to === "search") finish(); if (n) to = "map";
    view = to; selected = n; if (n) faced = n; hideTip(); zoom = null;
    for (const b of document.querySelectorAll("[data-v]")) b.setAttribute("aria-pressed", String(b.dataset.v === to));
    panel(); if (done()) put(head, to === "search" ? "title.search" : "title.final"); head.hidden = !!n; panelEl.scrollTop = 0;
    fly();
  }
  function nearest(mx, my) {
    let hit = null, best = Infinity;
    if (!done() || cam.k > 700) return null;
    for (const h of homes) {
      if (view === "search" && h.glow < 0.5) continue;
      const pick = !!h.named, x = pick && h.px !== undefined ? h.px : h.sx, y = pick && h.py !== undefined ? h.py : h.sy, d = (x - mx) ** 2 + (y - my) ** 2, r = pick ? 26 : 7;
      if (pick && h.tag && mx > h.tag[0] && mx < h.tag[2] && my > h.tag[1] && my < h.tag[3]) return h;
      if (d < r * r && d - (pick ? 500 : 0) < best) { best = d - (pick ? 500 : 0); hit = h; }
    }
    return hit;
  }
  function showTip(h, mx, my) {
    if (h.named) { tip.hidden = true; return; }
    tip.innerHTML = `<b>${safe(typeOf(h))}</b>, ${counties[h.county].name} County<br>${safe(T("tip.asks", { price: money(h.ask) }))} ${safe(view === "search" && h.back[ask.kind] !== undefined ? T("tip.return", { n: back(h), when: when() }) : T("tip.pay", { price: money(h.m.best), as: AS(h.bestS) }))}`; tip.hidden = false;
    tip.style.left = `${clamp(mx + 16, 8, W - tip.offsetWidth - 8)}px`; tip.style.top = `${my - tip.offsetHeight - 14 < 8 ? my + 18 : my - tip.offsetHeight - 14}px`;
  }
  function hideTip() { tip.hidden = true; hover = null; over.style.cursor = ""; }
  const spot = (e) => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };

  // One finger or the mouse turns the land as if it were held. Two fingers, the wheel or a trackpad pinch zoom it. Shift slides it.
  const held = new Map(); let drag = null, over2 = false;
  const slide = (dx, dy) => { aim(); const a = groundAt(W / 2, H / 2), b = groundAt(W / 2 - dx, H / 2 - dy); cam.x += b[0] - a[0]; cam.y += b[1] - a[1]; };
  over.addEventListener("pointerdown", (e) => {
    if (e.button > 1 && e.button !== 2) return;
    over.setPointerCapture(e.pointerId); held.set(e.pointerId, spot(e)); over2 = held.size > 1 || (held.size === 1 && over2 && held.size > 1);
    drag = { x: e.clientX, y: e.clientY, far: held.size > 1, slide: e.shiftKey || e.button > 0 };
  });
  over.addEventListener("pointermove", (e) => {
    const p = spot(e);
    if (held.has(e.pointerId)) {
      if (!done()) return;
      const was = held.get(e.pointerId);
      if (held.size === 2) {
        const other = [...held].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(p[0] - other[0], p[1] - other[1]);
        slide((p[0] - was[0]) / 2, (p[1] - was[1]) / 2); if (a > 8) zoomBy(b / a, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2, true);
        held.set(e.pointerId, p); return;
      }
      if (!drag.far && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 5) return;
      if (!drag.far) { drag.far = true; flight = null; hideTip(); stage.classList.add("turning"); }
      const dx = p[0] - was[0], dy = p[1] - was[1]; held.set(e.pointerId, p);
      if (drag.slide) slide(dx, dy); else { cam.turn -= dx * 0.005; cam.tilt = clamp(cam.tilt - dy * 0.004, 0.15, 1.3); }
      wake(); return;
    }
    if (e.pointerType === "touch") return;
    const h = nearest(...p); if (!h) { hideTip(); return; }
    hover = h; over.style.cursor = h.named ? "pointer" : ""; showTip(h, ...p);
  });
  const letGo = (e) => {
    if (!held.has(e.pointerId)) return;
    held.delete(e.pointerId); stage.classList.remove("turning"); const d = drag; if (held.size) return; drag = null;
    if (!done()) return finish();
    if (!d || d.far || e.type === "pointercancel") return;
    const p = spot(e), h = nearest(...p); if (view === "search" && !(h && h.glow > 0.5)) { const g = groundAt(p[0], p[1] + 12), c = counties.find((o) => within(o.ring, ...g)); if (c) { [ask.x, ask.y] = g; find(); hideTip(); } return; }
    if (h && h.named) go(view, h.named); else if (h) showTip(h, ...p); else hideTip();
  };
  over.addEventListener("pointerup", letGo); over.addEventListener("pointercancel", letGo);
  over.addEventListener("pointerleave", () => { if (!held.size) hideTip(); }); over.addEventListener("contextmenu", (e) => e.preventDefault());
  stage.addEventListener("wheel", (e) => { e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1; zoomBy(Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? 0.011 : 0.0032)), ...spot(e)); }, { passive: false });
  let pinch = 1;                                                      // Safari reports a trackpad pinch its own way
  stage.addEventListener("gesturestart", (e) => { e.preventDefault(); pinch = 1; }); stage.addEventListener("gesturechange", (e) => { e.preventDefault(); if (held.size) return; zoomBy(e.scale / pinch, ...spot(e), true); pinch = e.scale; }); stage.addEventListener("gestureend", (e) => e.preventDefault());
  over.addEventListener("dblclick", (e) => { if (!nearest(...spot(e))) zoomBy(2, ...spot(e)); });
  for (const b of document.querySelectorAll("[data-z]")) b.addEventListener("click", () => zoomBy(b.dataset.z === "in" ? 1.8 : 1 / 1.8));
  window.addEventListener("keydown", (e) => { if (still || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === "+" || e.key === "=") zoomBy(1.5); else if (e.key === "-") zoomBy(1 / 1.5); else if (e.key === "Escape" && selected) go("map", null); else if (selected && /^Arrow(Left|Right)$/.test(e.key)) go("map", NAMED[(NAMED.indexOf(selected) + (e.key === "ArrowRight" ? 1 : 5)) % 6]); });
  for (const b of document.querySelectorAll("[data-v]")) b.addEventListener("click", () => go(b.dataset.v, null));
  document.querySelector(".name").addEventListener("click", (e) => { e.preventDefault(); finish(); go("map", null); });
  again.addEventListener("click", () => { if (!done()) return finish(); if (calm) return go("map", null); start(); });

  for (const el of document.querySelectorAll("[data-say]")) if (el.dataset.fill === undefined) put(el, el.dataset.say);
  if (window.EDIT) window.DESK = {                                     // what the copy for editing needs: any moment of the page, held still
    words: WORDS, fill: T, home: (i) => NAMED[i].addr,
    show(where) {
      still = true; over.style.pointerEvents = "none"; flight = zoom = null; selected = null; view = "map"; for (const h of homes) h.glow = 0; ring.on = ring.miles = 0; shown = null; width = 0; telling = ""; line2 = null; beat = 0; head.hidden = false;
      const at = { state: 1700, lock: 4500, scan: 8000, test: RUN.test[0] + 2 * EACH + 1000 * (CLIMB + CROSS * 0.55) }[where]; clock = at || END; if (at) { list.hidden = file.hidden = $("search").hidden = true; follow(performance.now()); } else { follow(); go(where === "search" ? "search" : "map", where.startsWith("home") ? NAMED[Number(where[4]) - 1] : null); }
      wake();
    },
    redraw() { wake(); },
  };

  // ---- start -----------------------------------------------------------------------------------------------------
  function resize() {
    const b = stage.getBoundingClientRect();
    if (!b.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = b.width; H = b.height;
    for (const c of [under, canvas, over]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    framed.clear(); if (done()) fly(true); draw(); drawMarks(performance.now());
  }
  if (calm) clock = END;
  follow(); panel();
  new ResizeObserver(resize).observe(stage);
  if (document.fonts) document.fonts.addEventListener("loadingdone", () => { restyle(); wake(); });
  window.addEventListener("restyle", () => { restyle(); wake(); });
  resize(); wake();
})();
