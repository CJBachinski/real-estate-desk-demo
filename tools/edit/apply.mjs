// Puts the words typed in the editing copy into the demo.   node tools/edit/apply.mjs          shows what would change
//                                                            node tools/edit/apply.mjs --write  changes words.js and how.html
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
const root = resolve(process.env.EDIT_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), "../..")), store = resolve(process.env.EDIT_STORE ?? join(root, "edits")), write = process.argv.includes("--write");
const { edits, notes } = JSON.parse(await readFile(join(store, "wording.json"), "utf8")), box = { window: {} };
let words = await readFile(join(root, "words.js"), "utf8"), how = await readFile(join(root, "how.html"), "utf8"), desk = await readFile(join(root, "index.html"), "utf8"); vm.runInNewContext(words, box); const W = box.window.WORDS, head = words.slice(0, words.indexOf("window.WORDS"));
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), plain = (t) => t.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(), wrong = [];
for (const [key, { where, before, after }] of Object.entries(edits)) {
  console.log(`${where} (${key})\n  was  ${before.replace(/\n/g, " / ")}\n  now  ${after.replace(/\n/g, " / ") || "(nothing)"}`);
  if (key.startsWith("how.")) {
    const at = new RegExp(`(<(\\w+)\\b[^>]*\\bdata-say="${key.replace(".", "\\.")}"[^>]*>)([^<]*)(</\\2>)`), m = at.exec(how); if (!m || (plain(m[3]) !== before && plain(m[3]) !== after)) { wrong.push(key); continue; }
    how = how.replace(at, (_, a, _t, _old, z) => a + esc(after) + z);
  } else { if (W[key] !== before && W[key] !== after) { wrong.push(key); continue; } const lost = [...before.matchAll(/\{\w+\}/g)].map((m) => m[0]).filter((v) => !after.includes(v)); if (lost.length) console.log(`  note: no longer shows ${lost.join(", ")}`); W[key] = after; desk = desk.replace(new RegExp(`(data-say="${key.replace(/\./g, "\\.")}"[^>]*>)[^<]*`), (_, a) => a + esc(after)); }      // the page also holds the few words it shows before its scripts arrive
}
for (const [page, note] of Object.entries(notes)) console.log(`\nNote on ${page}: ${note}`);
if (wrong.length) { console.error(`\nThese have changed in the demo since they were edited, so they were left alone: ${wrong.join(", ")}`); process.exitCode = 1; }
if (write) { await writeFile(join(root, "words.js"), `${head}window.WORDS = ${JSON.stringify(W, null, 2)};\n`); await writeFile(join(root, "how.html"), how); await writeFile(join(root, "index.html"), desk); console.log("\nWritten. Run python3 tools/stamp.py next."); }
