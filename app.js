/* Deal Center demo. Every home, address, price and threshold below is made up for this page.
   Nothing here comes from the real desk's data. */
(() => {
  "use strict";

  const TOTAL = 4212;            // sample homes on the chart
  const MAXK = 600;              // both axes run from zero to 600 (thousand dollars)
  const STRATEGIES = ["rental", "build", "teardown", "land", "flip"];
  const LABEL = { rental: "Rental", build: "Build", teardown: "Teardown", land: "Land", flip: "Flip" };
  const AS = { rental: "a rental", build: "a build", teardown: "a teardown", land: "land", flip: "a flip" };
  const VERDICT = { clears: "Clears", maybe: "Maybe", fails: "Fails", na: "n/a" };
  const WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];

  const RULES = {
    best: "Each home sits at the best of its five results.",
    rental: "<b>Rental.</b> Would the rent return at least 8.0% on the asking price?",
    build: "<b>Build.</b> On an empty lot, would a new house sell for at least 18% more than the lot plus the build?",
    teardown: "<b>Teardown.</b> Is the lot worth more than the asking price plus the cost of knocking the house down?",
    land: "<b>Land.</b> Is the lot asking at least 5% less than similar lots sold for nearby?",
    flip: "<b>Flip.</b> Does the price plus the rehab stay under 75% of what nearby sales say it resells for? This test says no or maybe. It never says yes on its own.",
  };

  const NOT_LOT = "Not an empty lot.";
  const NOTHING_BUILT = "Nothing is built on it.";
  const MULTI = "Not run on buildings with more than one unit.";
  const HOUSE_OVER_LOT = "The house is worth more than the lot under it.";

  // The homes with names: six that clear and one flip that comes back as a maybe.
  const NAMED = [
    { rank: 1, addr: "418 Alder St, Harlow", type: "Duplex", event: "price cut", days: 12, ask: 289,
      facts: "Duplex, 2,140 sf, built 1924. Price cut 12 days ago.",
      t: {
        rental: { v: "clears", max: 322, why: "Two rents, est. $3,580 a month together, return 8.9% at the ask. The bar is 8.0%." },
        build: { v: "na", why: NOT_LOT },
        teardown: { v: "fails", max: 62, why: HOUSE_OVER_LOT },
        land: { v: "na", why: NOT_LOT },
        flip: { v: "na", why: MULTI },
      } },
    { rank: 2, addr: "27 Foundry St, Easthope", type: "Bungalow", event: "", days: 44, ask: 121,
      facts: "Bungalow on a double lot, 980 sf, built 1938. Listed 44 days.",
      t: {
        rental: { v: "fails", max: 92, why: "Est. rent of $1,025 a month returns 6.1%. The bar is 8.0%." },
        build: { v: "na", why: NOT_LOT },
        teardown: { v: "clears", max: 134, why: "The lot carries $168k for a new build and demolition is est. $34k. That leaves $13k of room." },
        land: { v: "na", why: NOT_LOT },
        flip: { v: "fails", max: 107, why: "Price plus a $44k rehab is 82% of a $201k resale est. The cap is 75%." },
      } },
    { rank: 3, addr: "Lot 7, Quarry Rd, Wexford Twp", type: "Empty lot", event: "new", days: 2, ask: 89,
      facts: "Empty lot, 0.6 acres. New this week.",
      t: {
        rental: { v: "na", why: NOTHING_BUILT },
        build: { v: "clears", max: 96, why: "A $404k build sells for an est. $590k. That is 19.7% on cost at this lot price. The hurdle is 18%." },
        teardown: { v: "na", why: NOTHING_BUILT },
        land: { v: "fails", max: 81, why: "Asks 4% more than similar lots sold for nearby. It needs to ask 5% less." },
        flip: { v: "na", why: NOTHING_BUILT },
      } },
    { rank: 4, addr: "9 Cinder Hill Rd, Brannock", type: "Empty lot", event: "back on the market", days: 5, ask: 54,
      facts: "Empty lot, 1.2 acres. Back on the market 5 days ago.",
      t: {
        rental: { v: "na", why: NOTHING_BUILT },
        build: { v: "fails", max: 31, why: "A new build makes 11% on cost here. The hurdle is 18%." },
        teardown: { v: "na", why: NOTHING_BUILT },
        land: { v: "clears", max: 58, why: "Asks 12% less than similar lots sold for nearby. The pass line is 5% less." },
        flip: { v: "na", why: NOTHING_BUILT },
      } },
    { rank: 5, addr: "1190 Mill Race Ln, Easthope", type: "4 units", event: "", days: 31, ask: 412,
      facts: "4 units, 3,900 sf, built 1910. Listed 31 days.",
      t: {
        rental: { v: "clears", max: 425, why: "Four rents, est. $4,720 a month together, return 8.3% at the ask. The bar is 8.0%." },
        build: { v: "na", why: NOT_LOT },
        teardown: { v: "fails", max: 88, why: HOUSE_OVER_LOT },
        land: { v: "na", why: NOT_LOT },
        flip: { v: "na", why: MULTI },
      } },
    { rank: 6, addr: "233 Larch Ave, Harlow", type: "Triplex", event: "new", days: 3, ask: 338,
      facts: "Triplex, 2,760 sf, built 1931. New this week.",
      t: {
        rental: { v: "clears", max: 342, why: "Three rents, est. $3,800 a month together, return 8.1% at the ask. The bar is 8.0%." },
        build: { v: "na", why: NOT_LOT },
        teardown: { v: "fails", max: 71, why: HOUSE_OVER_LOT },
        land: { v: "na", why: NOT_LOT },
        flip: { v: "na", why: MULTI },
      } },
    { rank: 0, addr: "62 Tannery Row, Harlow", type: "Row home", event: "", days: 9, ask: 168,
      facts: "Row home, 1,280 sf, built 1905. Listed 9 days.",
      t: {
        rental: { v: "fails", max: 124, why: "Est. rent of $1,380 a month returns 5.9%. The bar is 8.0%." },
        build: { v: "na", why: NOT_LOT },
        teardown: { v: "fails", max: 35, why: HOUSE_OVER_LOT },
        land: { v: "na", why: NOT_LOT },
        flip: { v: "maybe", max: 181, why: "Price plus a $31k rehab is 70% of a $283k resale est. The cap is 75%. It needs a contractor's number before it is a yes." },
      } },
  ];

  const money = (k) => "$" + Math.round(k) + "k";
  const pct = (x) => Math.round(x * 100) + "%";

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
    const cap = (r) => ask * (r > 0.86 ? Math.min(0.985, 0.86 + (r - 0.86) * 0.3) : r);   // few homes sit right under the line
    const m = {};
    if (k.type === "Empty lot") {
      m.build = cap(0.2 + 0.8 * hump());
      m.land = cap(0.4 + 0.62 * hump());
    } else {
      const lift = k.type === "Two to four units" ? 0.09 : 0;
      m.rental = cap(0.3 + lift + 0.72 * hump());
      if (k.type !== "Condo") m.teardown = cap(0.05 + 0.5 * rand() * rand());
      if (k.type !== "Two to four units") m.flip = cap(0.38 + 0.66 * hump());
    }
    return { type: k.type, ask, m, named: null };
  }

  const homes = [];
  for (let i = 0; i < TOTAL - NAMED.length; i++) homes.push(background());
  for (const n of NAMED) {
    const m = {};
    for (const s of STRATEGIES) if (n.t[s].v !== "na") m[s] = n.t[s].max;
    homes.push({ type: n.type, ask: n.ask, m, named: n });
  }
  for (const h of homes) {
    // A flip never counts as a yes, so a named home's best result leaves its "maybe" out.
    let best = -1, bestS = null;
    for (const s of STRATEGIES) {
      if (h.m[s] === undefined) continue;
      if (h.named && h.named.t[s].v === "maybe") continue;
      if (h.m[s] > best) { best = h.m[s]; bestS = s; }
    }
    h.m.best = best; h.bestS = bestS;
    h.y = 0; h.alpha = 1;       // drawn state; the intro starts every home on the floor
  }
  for (const n of NAMED) {
    n.bestS = STRATEGIES.find((s) => n.t[s].v === "clears") || STRATEGIES.find((s) => n.t[s].v === "maybe");
    n.max = n.t[n.bestS].max;
  }
  const CLEAR = NAMED.filter((n) => n.rank > 0);

  // ---- state -----------------------------------------------------------------------------------------------------
  let view = "best";
  let selected = NAMED[0];
  let lit = 0;                  // 0..1, how far the markers have turned green
  let lineT = 0;                // 0..1, how much of the line is drawn
  let anim = null;
  let hover = null;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const canvas = $("plot"), ctx = canvas.getContext("2d"), tip = $("tip");
  const css = getComputedStyle(document.documentElement);
  const C = { clear: css.getPropertyValue("--clear").trim(), dust: css.getPropertyValue("--dust").trim(),
              text: css.getPropertyValue("--text").trim(), body: css.getPropertyValue("--body").trim(),
              muted: css.getPropertyValue("--muted").trim(), hair: css.getPropertyValue("--hair").trim(),
              edge: "#3A3F3B", ground: css.getPropertyValue("--ground").trim() };
  const FONT = getComputedStyle(document.body).fontFamily;

  const status = (h, v) => (h.named && v !== "best" ? h.named.t[v].v : h.named && h.named.rank > 0 ? "clears" : "fails");
  const target = (h, v) => h.m[v];
  const isMarker = (h, v) => !!h.named && (status(h, v) === "clears" || status(h, v) === "maybe") && target(h, v) !== undefined;

  // ---- drawing ---------------------------------------------------------------------------------------------------
  let W = 0, H = 0, pad = { l: 46, r: 24, t: 10, b: 40 };
  const px = (k) => pad.l + (k / MAXK) * (W - pad.l - pad.r);
  const py = (k) => H - pad.b - (k / MAXK) * (H - pad.t - pad.b);

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = box.width; H = box.height;
    pad.l = W < 420 ? 40 : 46;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    const x0 = px(0), x1 = px(MAXK), y0 = py(0), y1 = py(MAXK);
    const small = W < 420;

    // the side of the line where a home asks less than the desk would pay
    ctx.fillStyle = "rgba(61,220,132,0.06)";
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.lineTo(x1, y1); ctx.closePath(); ctx.fill();

    ctx.font = `${small ? 11 : 12}px ${FONT}`;
    ctx.lineWidth = 1;
    for (let k = 100; k <= MAXK; k += 100) {
      ctx.strokeStyle = C.hair;
      ctx.beginPath(); ctx.moveTo(x0, Math.round(py(k)) + 0.5); ctx.lineTo(x1, Math.round(py(k)) + 0.5); ctx.stroke();
      if (small && k % 200) continue;
      ctx.fillStyle = C.muted;
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(money(k), x0 - 8, py(k));
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(money(k), px(k), y0 + 8);
    }
    ctx.strokeStyle = C.edge;
    ctx.beginPath(); ctx.moveTo(x0 + 0.5, y1); ctx.lineTo(x0 + 0.5, y0 + 0.5); ctx.lineTo(x1, y0 + 0.5); ctx.stroke();
    ctx.fillStyle = C.body; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText("Asking price", (x0 + x1) / 2, H - 2);

    // every home that is not a marker
    const d = small ? 1.6 : 2.2;
    ctx.fillStyle = C.dust;
    for (const h of homes) {
      if (h.alpha <= 0.02 || (isMarker(h, view) && lit > 0)) continue;
      ctx.globalAlpha = 0.85 * h.alpha;
      ctx.fillRect(px(h.ask) - d / 2, py(h.y) - d / 2, d, d);
    }
    ctx.globalAlpha = 1;

    // the line: asking price equals the most the desk would pay
    if (lineT > 0) {
      ctx.strokeStyle = C.clear; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * lineT, y0 + (y1 - y0) * lineT); ctx.stroke();
      if (lineT === 1) {
        ctx.font = `600 ${small ? 11.5 : 13}px ${FONT}`;
        ctx.textBaseline = "top"; ctx.textAlign = "left"; ctx.fillStyle = C.clear;
        ctx.fillText(small ? "Asks less than the max" : "Asks less than the desk would pay", x0 + 12, y1 + 10);
        ctx.font = `${small ? 11.5 : 13}px ${FONT}`;
        ctx.textBaseline = "bottom"; ctx.textAlign = "right"; ctx.fillStyle = C.muted;
        ctx.fillText("Asks more", x1 - 10, y0 - 10);
      }
    }

    // a ring on the selected home so it can be followed from test to test
    const sel = homes.find((h) => h.named === selected);
    if (sel && sel.alpha > 0.02) {
      ctx.strokeStyle = isMarker(sel, view) ? "rgba(61,220,132,0.35)" : C.body; ctx.lineWidth = isMarker(sel, view) ? 5 : 1;
      const r = isMarker(sel, view) ? 12.5 : 7;
      ctx.globalAlpha = sel.alpha;
      ctx.strokeRect(px(sel.ask) - r, py(sel.y) - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }

    // markers: solid for a home that clears, hollow for a maybe
    if (lit > 0) {
      for (const h of homes) {
        if (!isMarker(h, view) || h.alpha <= 0.02) continue;
        const s = (h.named === selected ? 15 : 11) * (small ? 0.85 : 1);
        const x = px(h.ask), y = py(h.y);
        ctx.globalAlpha = lit * h.alpha;
        if (status(h, view) === "maybe") {
          ctx.fillStyle = C.ground; ctx.fillRect(x - s / 2, y - s / 2, s, s);
          ctx.strokeStyle = C.clear; ctx.lineWidth = 1.75; ctx.strokeRect(x - s / 2, y - s / 2, s, s);
        } else {
          ctx.fillStyle = C.clear; ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
        if (h.named.rank) {
          ctx.font = `700 ${small ? 12 : 13}px ${FONT}`; ctx.fillStyle = C.clear;
          ctx.textAlign = "right"; ctx.textBaseline = "bottom";
          ctx.fillText(String(h.named.rank), x - s / 2 - 5, y - s / 2 + 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---- motion: homes rise from the floor to what each test says they are worth ---------------------------------------
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function go(nextView, intro) {
    view = nextView;
    for (const h of homes) {
      const to = target(h, view);
      h.y0 = h.y; h.a0 = h.alpha;
      h.y1 = to === undefined ? h.y : to;
      h.a1 = to === undefined ? 0 : 1;
      h.delay = intro ? (h.ask / MAXK) * 0.45 : 0;
    }
    if (reduce) {
      for (const h of homes) { h.y = h.y1; h.alpha = h.a1; }
      lit = 1; lineT = 1; draw(); return;
    }
    const dur = intro ? 1900 : 650, start = performance.now();
    if (intro) { lit = 0; lineT = 0; }
    cancelAnimationFrame(anim);
    const frame = (now) => {
      const t = Math.min(1, (now - start) / dur);
      for (const h of homes) {
        const u = intro ? Math.min(1, Math.max(0, (t - h.delay) / 0.5)) : t;
        const e = ease(u);
        h.y = h.y0 + (h.y1 - h.y0) * e;
        h.alpha = h.a0 + (h.a1 - h.a0) * e;
      }
      if (intro) {
        lineT = Math.min(1, t / 0.7);
        lit = Math.min(1, Math.max(0, (t - 0.82) / 0.18));
      }
      draw();
      if (t < 1) anim = requestAnimationFrame(frame);
    };
    anim = requestAnimationFrame(frame);
  }

  // ---- words that follow the chart -----------------------------------------------------------------------------------
  function count(v) {
    if (v === "best") return CLEAR.length;
    return NAMED.filter((n) => n.t[v].v === (v === "flip" ? "maybe" : "clears")).length;
  }
  function phrase(v) {
    const n = count(v), w = WORDS[n];
    if (v === "best") return `${w} above the line.`;
    if (v === "flip") return n === 1 ? "One maybe as a flip." : `${w} maybes as flips.`;
    const plural = { rental: "as rentals", build: "as builds", teardown: "as teardowns", land: "as land" }[v];
    return n === 1 ? `One clears as ${AS[v]}.` : `${w} clear ${plural}.`;
  }
  function ruleText(v) {
    if (v === "best") return RULES.best;
    const tested = homes.filter((h) => h.m[v] !== undefined).length;
    return `${RULES[v]} Run on ${tested.toLocaleString("en-US")} of the ${TOTAL.toLocaleString("en-US")} homes.`;
  }

  function renderCard() {
    const n = selected, best = n.t[n.bestS];
    const clears = best.v === "clears";
    const rows = STRATEGIES.map((s) => {
      const r = n.t[s];
      return `<tr class="${r.v}"><th scope="row">${LABEL[s]}</th><td class="v">${VERDICT[r.v]}</td><td class="why">${r.why}</td></tr>`;
    }).join("");
    $("card").innerHTML =
      `<div class="card-head"><div class="card-name"><span class="badge${clears ? "" : " maybe"}">${n.rank || "?"}</span>${n.addr}</div>` +
      `<div class="verdict">${clears ? "Clears" : "Maybe"} as ${AS[n.bestS]}</div></div>` +
      `<p class="card-facts">${n.facts}</p>` +
      `<div class="figs"><div class="fig"><b>${money(n.ask)}</b><span>asking</span></div>` +
      `<div class="fig hi"><b>${money(n.max)}</b><span>most the desk would pay</span></div>` +
      `<div class="fig"><b>${money(n.max - n.ask)}</b><span>of room</span></div></div>` +
      `<table class="tests-table"><tbody>${rows}</tbody></table>`;
    for (const b of document.querySelectorAll("#picks button")) b.setAttribute("aria-current", String(b.dataset.addr === n.addr));
  }

  function renderPicks() {
    $("picks").innerHTML = CLEAR.map((n) =>
      `<li><button type="button" data-addr="${n.addr}"><span class="n">${n.rank}</span><span class="a">${n.addr}</span>` +
      `<span class="s">${LABEL[n.bestS]}</span><span class="p">${money(n.ask)} of <b>${money(n.max)}</b></span></button></li>`).join("");
    $("picks").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      select(NAMED.find((n) => n.addr === b.dataset.addr));
    });
  }

  function renderBrief() {
    $("brief-rows").innerHTML = CLEAR.map((n) => {
      const town = n.addr.split(", ").pop();
      const sub = [town, n.event, `${n.days} days listed`].filter(Boolean).join(", ");
      const street = n.addr.slice(0, n.addr.length - town.length - 2);
      return `<tr><td>${n.rank}</td><td>${street}<small>${sub}</small></td><td>${LABEL[n.bestS]}</td>` +
        `<td class="r">${money(n.ask)}</td><td class="r max">${money(n.max)}</td><td class="r">${pct(n.ask / n.max)}</td></tr>`;
    }).join("");
    const maybe = NAMED.find((n) => n.rank === 0);
    $("brief-maybe").textContent = `One maybe: ${maybe.addr}, as a flip, if the rehab holds at $31k.`;
  }

  function select(n) { selected = n; renderCard(); draw(); }

  function setView(v) {
    for (const b of document.querySelectorAll(".tests button")) b.setAttribute("aria-pressed", String(b.dataset.s === v));
    $("count-phrase").textContent = phrase(v);
    $("rule").innerHTML = ruleText(v);
    hideTip();
    // keep the card on a home this test has something to say about
    const hits = NAMED.filter((n) => (v === "best" ? n.rank > 0 : n.t[v].v === "clears" || n.t[v].v === "maybe"));
    if (hits.length && !hits.includes(selected)) { selected = hits[0]; renderCard(); }
    go(v, false);
  }

  // ---- pointing at a home ------------------------------------------------------------------------------------------
  function nearest(mx, my) {
    let bestH = null, bestD = Infinity;
    for (const h of homes) {
      if (h.alpha < 0.5) continue;
      const dx = px(h.ask) - mx, dy = py(h.y) - my;
      const reach = isMarker(h, view) ? 16 : h.named ? 10 : 7;
      const dd = dx * dx + dy * dy;
      if (dd > reach * reach) continue;
      const score = dd - (h.named ? 400 : 0);     // a named home wins a tie with its neighbours
      if (score < bestD) { bestD = score; bestH = h; }
    }
    return bestH;
  }
  function tipText(h) {
    if (h.named) {
      const s = view === "best" ? h.bestS : view;
      const r = h.named.t[s];
      return `<b>${h.named.addr}</b><br>${VERDICT[r.v]} as ${AS[s]}. Asks ${money(h.ask)}, max ${money(r.max)}.`;
    }
    const s = view === "best" ? h.bestS : view;
    const max = h.m[view];
    const lead = view === "best" ? `Best case is ${AS[s]} at ${money(max)}` : `As ${AS[s]} the max is ${money(max)}`;
    return `${h.type}, asks ${money(h.ask)}.<br>${lead}: ${money(h.ask - max)} short.`;
  }
  function showTip(h, mx, my) {
    tip.innerHTML = tipText(h); tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(4, Math.min(W - tw - 4, mx + 14)) + "px";
    tip.style.top = Math.max(4, my - th - 12 < 4 ? my + 16 : my - th - 12) + "px";
  }
  function hideTip() { tip.hidden = true; hover = null; canvas.style.cursor = "default"; }
  function at(e) { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const [mx, my] = at(e), h = nearest(mx, my);
    if (!h) { if (hover) hideTip(); return; }
    hover = h; canvas.style.cursor = h.named ? "pointer" : "default"; showTip(h, mx, my);
  });
  canvas.addEventListener("pointerleave", hideTip);
  canvas.addEventListener("click", (e) => {
    const [mx, my] = at(e), h = nearest(mx, my);
    if (!h) { hideTip(); return; }
    if (h.named) select(h.named);
    showTip(h, mx, my);
  });

  for (const b of document.querySelectorAll(".tests button")) b.addEventListener("click", () => setView(b.dataset.s));

  // ---- start -----------------------------------------------------------------------------------------------------
  $("count-phrase").textContent = phrase("best");
  $("rule").innerHTML = ruleText("best");
  renderPicks(); renderCard(); renderBrief();
  new ResizeObserver(resize).observe(canvas);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);   // redraw the chart's labels in the page font
  resize();
  go("best", true);
})();
