// Typing over the demo's words. Served only by serve.mjs beside this file; never part of the demo.
(() => {
  "use strict";
  const HOW = location.pathname.endsWith("how.html"), desk = window.DESK, squash = (t) => t.replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
  document.documentElement.classList.add("ed-on");
  const MOMENTS = [["state", "Pennsylvania"], ["lock", "Locking on"], ["scan", "Finding the homes"], ["test", "Testing them"], ["results", "The six homes"], ...[1, 2, 3, 4, 5, 6].map((i) => [`home${i}`, desk ? desk.home(i - 1) : `Home ${i}`]), ["search", "Search"], ["how", "How it works"]];
  const ONMAP = [["The five sheets", ["kind.rental", "kind.build", "kind.teardown", "kind.land", "kind.flip", "sheet.homes", "sheet.one", "sheet.many", "sheet.none"]], ["What the readout says", ["read.county", "read.pa", "read.nj", "read.locked", "read.scan", "read.start", "read.test", "read.win", "as.rental", "as.build", "as.teardown", "as.land", "as.flip"]], ["Kinds of home", ["type.Single family", "type.Row home", "type.Condo", "type.Two to four units", "type.Empty lot"]], ["Search results", ["many.rental", "many.build", "many.teardown", "many.land", "many.flip", "one.rental", "one.build", "one.teardown", "one.land", "one.flip", "find.none"]], ["When you point at a dot", ["tip.asks", "tip.return", "tip.pay"]]];

  const bar = document.createElement("div"), panel = document.createElement("div"), small = document.createElement("textarea");
  bar.className = "ed-bar"; panel.className = "ed-panel"; panel.hidden = true; small.className = "ed-small"; small.hidden = true; small.setAttribute("aria-label", "Words in the drawing");
  bar.innerHTML = `<select aria-label="Go to a moment"></select><span class="ed-count"></span><button type="button" class="ed-undo" disabled>Put this one back</button>${HOW ? "" : '<button type="button" class="ed-more">All other words</button>'}<button type="button" class="ed-note">Notes</button><span class="ed-said" role="status">Click any words and type</span>`;
  document.body.append(bar, panel, small);
  const $ = (q) => bar.querySelector(q), go = $("select"), undo = $(".ed-undo"), said = $(".ed-said");
  let saved = { edits: {}, notes: {} }, changed = 0, moment = HOW ? "how" : "state", current = null;
  const first = {};                                                   // the words as they are in the demo, by name
  if (HOW) for (const el of document.querySelectorAll("[data-say]")) first[el.dataset.say] = squash(el.textContent); else Object.assign(first, desk.words);
  const now = (key) => (HOW ? saved.edits[key]?.after ?? first[key] : desk.words[key]);

  // ---- saving: as it is typed, one place at a time, and again until it has worked
  const waiting = new Map(), timers = new Map(); let busy = false;
  const tell = (t, bad) => { said.textContent = t; said.classList.toggle("ed-bad", !!bad); }, number = () => ($(".ed-count").textContent = `${changed} change${changed === 1 ? "" : "s"}`);
  async function send() {
    if (busy || !waiting.size) return; busy = true; const [key, change] = waiting.entries().next().value; let wait = 0;
    try { const r = await fetch("/__edit/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change), keepalive: true }); if (!r.ok) throw new Error(String(r.status)); changed = (await r.json()).edits; number(); if (waiting.get(key) === change) waiting.delete(key); if (!waiting.size) tell("Saved"); }
    catch { tell("Not saved yet. Keep this page open: it will keep trying.", true); wait = 2500; }
    busy = false; if (waiting.size) setTimeout(send, wait);
  }
  const later = (key, change, soon) => { clearTimeout(timers.get(key)); waiting.set(key, change); if (!said.classList.contains("ed-bad")) tell("Saving\u2026"); timers.set(key, setTimeout(send, soon ? 0 : 350)); };
  addEventListener("beforeunload", (e) => { if (!waiting.size) return; send(); if (said.classList.contains("ed-bad")) e.preventDefault(); });

  // ---- one set of words, wherever it stands
  const fills = (el) => { try { return JSON.parse(el.dataset.fill || "{}"); } catch { return {}; } };
  /** What was typed, with the parts the page fills in turned back into their {names}. */
  const template = (typed, v) => { let t = typed; for (const [k, x] of Object.entries(v).filter(([, x]) => String(x).length).sort((a, b) => String(b[1]).length - String(a[1]).length)) t = t.split(String(x)).join(`{${k}}`); return t; };
  const fill = (words, v) => words.replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all));
  function mark() { for (const el of document.querySelectorAll("[data-say]")) { const k = el.dataset.say; el.classList.toggle("ed-changed", now(k) !== first[k]); el.classList.toggle("ed-empty", !now(k)); } }
  function set(key, words, from, soon) {
    if (HOW) { if (words === first[key]) delete saved.edits[key]; else saved.edits[key] = { after: words }; } else desk.words[key] = words;
    for (const el of document.querySelectorAll(`[data-say="${CSS.escape(key)}"]`)) if (el !== from) { el.textContent = HOW ? words : fill(words, fills(el)); }
    mark(); undo.disabled = words === first[key]; if (!HOW) desk.redraw();
    later(key, { kind: "edit", key, where: MOMENTS.find((m) => m[0] === moment)?.[1] ?? "", before: first[key], after: words }, soon);
  }
  const SVG = "http://www.w3.org/2000/svg";
  function ready() {                                                  // every word on this screen can be typed over
    for (const el of document.querySelectorAll("[data-say]")) { el.classList.add("ed"); if (el.namespaceURI === SVG || el.hasAttribute("contenteditable")) continue; el.setAttribute("contenteditable", "plaintext-only"); el.spellcheck = true; }
    mark();
  }
  document.addEventListener("focusin", (e) => { const el = e.target.closest?.("[data-say]"); if (!el) return; current = el.dataset.say; undo.disabled = now(current) === first[current]; const n = new Set([...document.querySelectorAll(`[data-say="${CSS.escape(current)}"]`)]).size, wide = /^(home\.(where|pay|return|description|tests|asking)|list\.asks|when\.|kind\.)/.test(current); if (!waiting.size) tell(wide || n > 1 ? "This changes everywhere it is used" : "Type away"); });
  document.addEventListener("input", (e) => { const el = e.target.closest?.("[data-say][contenteditable]"); if (el) set(el.dataset.say, template(squash(el.innerText), fills(el)), el); });
  // words inside a drawing cannot be typed over where they are, so a small box opens under them
  let inside = null;
  small.addEventListener("input", () => { if (inside) { const t = squash(small.value.replace(/\n/g, " ")); inside.textContent = t; set(inside.dataset.say, t, inside); } });
  small.addEventListener("blur", () => { small.hidden = true; inside = null; }); small.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === "Escape") && (e.preventDefault(), small.blur()));
  addEventListener("click", (e) => {
    const at = e.target instanceof Element ? e.target : null; if (!at || at.closest(".ed-bar, .ed-panel, .ed-small")) return;
    if (at.closest("input[type=range]")) return;
    e.preventDefault(); e.stopPropagation();                           // links and buttons are words here; the menu at the foot goes from place to place
    const near = at.closest("[data-say]") || (at.namespaceURI === SVG ? null : at.closest("button, a, tr, p, h1, h2, h3, label")?.querySelector("[data-say]"));
    if (near && near.namespaceURI === SVG) { const r = near.getBoundingClientRect(), w = Math.max(240, Math.min(440, r.width + 80)); inside = near; current = near.dataset.say; undo.disabled = now(current) === first[current]; small.value = near.textContent; small.hidden = false; Object.assign(small.style, { width: `${w}px`, left: `${Math.max(8, Math.min(innerWidth - w - 8, r.left - 8)) + scrollX}px`, top: `${r.bottom + 6 + scrollY}px` }); small.focus(); small.select(); }
    else if (near && !near.contains(document.activeElement)) near.focus();
  }, true);
  document.addEventListener("keydown", (e) => { if (document.activeElement?.matches?.("[data-say]")) { if (e.key === "Escape") document.activeElement.blur(); if (e.key === "Enter" && document.activeElement.id !== "feed") { e.preventDefault(); document.activeElement.blur(); } e.stopPropagation(); } }, true);
  document.addEventListener("keyup", (e) => e.key === " " && document.activeElement?.closest?.("button") && e.preventDefault(), true);
  undo.addEventListener("mousedown", (e) => e.preventDefault());
  undo.addEventListener("click", () => { if (!current) return; set(current, first[current], null, true); if (inside) small.value = inside.textContent; const box = panel.querySelector(`[data-key="${CSS.escape(current)}"]`); if (box) box.value = first[current]; });

  // ---- words that only pass by while it plays, and notes
  const open = (what) => {
    if (!panel.hidden && panel.dataset.what === what) return void (panel.hidden = true); panel.dataset.what = what; panel.hidden = false; panel.replaceChildren();
    if (what === "note") { const l = document.createElement("label"), t = document.createElement("textarea"); l.textContent = "Anything you can\u2019t change by typing, like \u201cmake this bigger\u201d"; t.rows = 6; t.value = saved.notes[HOW ? "how" : "desk"] ?? ""; t.addEventListener("input", () => { const page = HOW ? "how" : "desk"; saved.notes[page] = t.value; $(".ed-note").classList.toggle("ed-has", !!t.value.trim()); later(`note.${page}`, { kind: "note", page, note: t.value }); }); l.append(t); panel.append(l); t.focus(); return; }
    const p = document.createElement("p"); p.textContent = "Words that flick past while it plays. Leave anything in {braces}: the page fills those in."; panel.append(p);
    for (const [title, keys] of ONMAP) { const h = document.createElement("h4"); h.textContent = title; panel.append(h); for (const k of keys) { const t = document.createElement("textarea"); t.rows = first[k].includes("\n") ? 2 : 1; t.value = now(k); t.dataset.key = k; t.setAttribute("aria-label", first[k]); t.addEventListener("focus", () => { current = k; undo.disabled = now(k) === first[k]; }); t.addEventListener("input", () => { set(k, squash(t.value), null); t.classList.toggle("ed-was", now(k) !== first[k]); }); t.classList.toggle("ed-was", now(k) !== first[k]); panel.append(t); } }
  };
  $(".ed-more")?.addEventListener("click", () => open("more")); $(".ed-note").addEventListener("click", () => open("note"));

  // ---- going from moment to moment
  go.append(...MOMENTS.map(([v, name]) => new Option(name, v, false, v === moment)));
  const flush = async () => { for (let i = 0; waiting.size && i < 60; i++) { send(); await new Promise((r) => setTimeout(r, 50)); } return !waiting.size; };
  const show = (m) => { moment = m; go.value = m; document.activeElement?.blur?.(); desk.show(m); setTimeout(ready, 60); setTimeout(ready, 700); };
  go.addEventListener("change", async () => { const to = go.value; if (!(await flush())) return void (go.value = moment); if (to === "how") location.href = "/how.html"; else if (HOW) location.href = `/#${to}`; else { history.replaceState(null, "", `#${to}`); show(to); } });

  fetch("/__edit/data", { cache: "no-store" }).then((r) => r.json()).then((d) => {
    saved = d; changed = Object.keys(d.edits).length; number(); $(".ed-note").classList.toggle("ed-has", !!d.notes[HOW ? "how" : "desk"]);
    if (HOW) { for (const [k, o] of Object.entries(d.edits)) for (const el of document.querySelectorAll(`[data-say="${CSS.escape(k)}"]`)) el.textContent = o.after; ready(); }
    else { for (const [k, o] of Object.entries(d.edits)) if (k in desk.words) desk.words[k] = o.after; const at = location.hash.slice(1); show(MOMENTS.some((m) => m[0] === at && at !== "how") ? at : "state"); }
    document.documentElement.dataset.editor = "ready";
  }).catch(() => tell("The saved changes could not be read. Reload the page.", true));
})();
