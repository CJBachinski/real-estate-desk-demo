/* How it works: five diagrams down one page, each the inside of a box in the one before. The diagrams are
   there from the start and never play. Only the arrows between them move, and only as you scroll. Point at a box, or tab to it, to see what feeds it and what it feeds. Without
   scripts the same drawings and words are there. */
(() => {
  "use strict";
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, root = document.documentElement;
  const clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));
  const parts = [...document.querySelectorAll(".part")].map((el, i) => {
    const svg = el.querySelector(".dg"), links = JSON.parse(svg.dataset.links);                                              // [[from boxes], [to boxes]] for each wiring
    const nodes = [...svg.querySelectorAll(".node")].map((g) => { const r = g.querySelector(".bx"), v = (a) => Number(r.getAttribute(a)); return { n: Number(g.dataset.n), g, x: v("x"), y: v("y"), w: v("width"), h: v("height") }; });
    const beats = [...el.querySelectorAll(".beat")].map((p) => ({ p, on: p.dataset.on ? p.dataset.on.split(" ").map(Number) : [] })), said = beats.map((b, k) => { let j = k; while (j > 0 && !beats[j].p.textContent) j--; return beats[j].p.textContent ? j : beats.findIndex((q) => q.p.textContent); });
    const wires = links.map((_, k) => [...svg.querySelectorAll(`.ln[data-w="${k}"]`)]);
    return { i, el, svg, w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height, links, nodes, beats, said, wires, plane: el.querySelector(".plane"), title: el.querySelector("h2"), into: el.nextElementSibling && el.nextElementSibling.matches(".into") ? el.nextElementSibling : null, door: el.dataset.door ? Number(el.dataset.door) : null };
  });
  const tell = (s, b) => { if (calm) return; const j = s.said[clamp(b, 0, s.beats.length - 1)]; s.beats.forEach((q, i) => q.p.classList.toggle("now", i === j)); };

  // ---- pointing at a box -----------------------------------------------------------------------------------------------
  for (const s of parts) {
    const byId = (n) => s.nodes.filter((b) => b.n === n).map((b) => b.g);
    const clear = () => { s.svg.classList.remove("trace"); for (const el of s.svg.querySelectorAll(".on,.from")) el.classList.remove("on", "from"); tell(s, 0); };
    const reach = (n, way) => {                                        // everything on the way to a box, or on the way from it
      const seen = new Set([n]), used = new Set(), queue = [n];
      while (queue.length) { const at = queue.shift(); s.links.forEach(([from, to], w) => { const [near, next] = way > 0 ? [from, to] : [to, from]; if (!near.includes(at)) return; used.add(w); for (const m of next) if (!seen.has(m)) { seen.add(m); queue.push(m); } }); }
      return { seen, used };
    };
    const trace = (n) => {
      clear(); s.svg.classList.add("trace"); const up = reach(n, -1), down = reach(n, 1);
      for (const m of new Set([...up.seen, ...down.seen])) byId(m).forEach((b) => b.classList.add("on"));
      for (const w of new Set([...up.used, ...down.used])) s.wires[w].forEach((p) => p.classList.add("on"));
      byId(n).forEach((b) => b.classList.add("from")); tell(s, s.beats.findIndex((q) => q.on.includes(n)));
    };
    for (const { n, g } of s.nodes) {
      const t = g.querySelector(".t"), next = parts[s.i + 1], opens = s.door === n && next;
      g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", opens ? `${t.textContent}: go to ${next.title.textContent}` : `Trace ${t ? t.textContent : "this box"}`);
      g.addEventListener("focus", () => { if (g.matches(":focus-visible")) trace(n); }); g.addEventListener("blur", clear);
      const go = () => { if (opens) next.el.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); else trace(n); };
      g.addEventListener("click", go); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      if (opens) g.classList.add("door");
    }
    // A box keeps hold of the pointer across the gap to the next box above or below, and lets go when the pointer leaves the column.
    let held = null; const EDGE = 12, FAR = 150;
    const drop = () => { if (held) { held = null; clear(); } };
    s.svg.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const m = s.svg.getScreenCTM().inverse(), x = e.clientX * m.a + m.e, y = e.clientY * m.d + m.f, over = s.nodes.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (over) { if (over !== held) { held = over; trace(over.n); } return; }
      if (!held) return;
      const inColumn = x > held.x - EDGE && x < held.x + held.w + EDGE, up = y < held.y, gap = up ? held.y - y : y - held.y - held.h;
      const next = s.nodes.some((b) => b !== held && b.x < held.x + held.w && b.x + b.w > held.x && (up ? b.y + b.h <= y + 1 && held.y - b.y - b.h < FAR : b.y >= y - 1 && b.y - held.y - held.h < FAR));
      if (!inColumn || (!next && gap > EDGE)) drop();
    });
    s.svg.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") drop(); });
    s.svg.setAttribute("role", "group");
  }
  /** A wider font than the boxes were drawn for is drawn in to fit them. */
  function fit() { for (const s of parts) for (const b of s.nodes) for (const t of b.g.querySelectorAll("text")) { t.removeAttribute("textLength"); if (t.getAttribute("text-anchor")) continue; const room = b.x + b.w - Number(t.getAttribute("x")) - 8; if (t.getComputedTextLength() > room) { t.setAttribute("textLength", room); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); } } }
  if (document.fonts) document.fonts.ready.then(fit); window.addEventListener("restyle", () => setTimeout(fit, 60));

  // ---- the arrow from one part to the next -----------------------------------------------------------------------------
  function lines() {                                                    // each arrow leaves from under the box that opens
    for (const s of parts) if (s.into) {
      const slim = innerWidth < 900, b = s.nodes.find((q) => q.n === (s.door ?? parts[s.i + 1].door)) || s.nodes[0], box = s.svg.getBoundingClientRect(), k = box.width / s.w, x = b.x + b.w / 2;
      const under = s.door === null || slim || s.nodes.some((q) => q !== b && q.y > b.y && q.x < x + 8 && q.x + q.w > x - 8) ? 0 : (s.h - b.y - b.h) * k;
      s.into.style.setProperty("--x", `${slim ? 0 : s.door === null ? box.width / 2 : x * k}px`); s.into.style.setProperty("--up", `${under}px`); s.into.classList.toggle("left", !slim && s.door !== null && s.into.getBoundingClientRect().left + x * k + 70 + s.into.querySelector("span").offsetWidth > innerWidth - 20);      // near the edge, the words go on the other side of the arrow
    }
  }
  if (calm) { lines(); addEventListener("resize", lines); return; }

  // ---- the words change with the box you point at, in the space the longest of them needs -------------------------------
  root.classList.add("live"); for (const s of parts) tell(s, 0);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("set")));      // the first words are simply there; only a change of words moves
  // ---- the arrows are drawn by scrolling ---------------------------------------------------------------------------------
  // The point of the arrow keeps to one height on the screen, so it leads the way down. As it lands, the next title comes up.
  root.classList.add("flow"); const TIP = 0.64, arrows = parts.filter((s) => s.into).map((s) => ({ el: s.into, line: s.into.querySelector("i"), words: s.into.querySelector("span"), next: parts[s.i + 1].el.querySelector(".words"), f: -1, want: 0 }));
  let raf = 0, last = 0;
  function measure() {
    const end = scrollY + innerHeight >= root.scrollHeight - 2;
    for (const a of arrows) { const r = a.line.getBoundingClientRect(); a.len = r.height; a.want = end ? 1 : clamp((innerHeight * TIP - r.top) / r.height); }
  }
  function paint(a) {
    const at = a.words.offsetTop - a.line.offsetTop, said = clamp((a.f * a.len - at + 6) / 70), t = clamp((a.f - 0.74) / 0.26), soft = (x) => x * x * (3 - 2 * x);
    a.el.style.setProperty("--f", a.f.toFixed(4)); a.el.style.setProperty("--len", `${a.len}px`); a.el.style.setProperty("--said", soft(said).toFixed(3)); a.next.style.setProperty("--t", soft(t).toFixed(3));
  }
  function flow(now) {
    raf = 0; const k = 1 - Math.exp(-Math.min(48, Math.max(0, now - last)) / 80); last = now; let more = false; measure();
    for (const a of arrows) { if (a.f === a.want) continue; const to = a.f < 0 ? a.want : a.f + (a.want - a.f) * k; a.f = Math.abs(a.want - to) < 0.0008 ? a.want : to; if (a.f !== a.want) more = true; paint(a); }
    if (more) raf = requestAnimationFrame(flow);
  }
  const stir = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(flow); } };
  const settle = () => { measure(); for (const a of arrows) { a.f = a.want; paint(a); } };
  addEventListener("scroll", stir, { passive: true });

  function room() { for (const s of parts) { const say = s.el.querySelector(".say"); say.style.height = `${Math.max(...s.beats.map((b) => b.p.offsetHeight))}px`; } lines(); settle(); }
  room(); addEventListener("resize", room); if (document.fonts) document.fonts.ready.then(room);
})();
