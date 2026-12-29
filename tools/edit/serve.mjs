// A copy of the demo whose words can be typed over in the browser.   node tools/edit/serve.mjs   then http://localhost:4291
//
// It serves the real pages with an editor laid over them (editor.js, editor.css). Nothing here changes the demo: every edit is
// kept in edits/wording.json, with what the words were and what they are now, and tools/edit/apply.mjs then puts them in.
// edits/history.jsonl keeps every save, so nothing typed can be lost.
import { createServer } from "node:http";
import { appendFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../.."), store = resolve(process.env.EDIT_STORE ?? join(root, "edits")), port = Number(process.env.PORT ?? 4291), FILE = join(store, "wording.json");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);
await mkdir(store, { recursive: true });
let data = { edits: {}, notes: {} };
if (await isFile(FILE)) data = JSON.parse(await readFile(FILE, "utf8"));      // a damaged file stops it here, rather than being written over

// One save after another, each written whole beside the old file and then put in its place.
let line = Promise.resolve();
const save = (change) => (line = line.catch(() => {}).then(async () => { await appendFile(join(store, "history.jsonl"), `${JSON.stringify(change)}\n`); await writeFile(`${FILE}.new`, `${JSON.stringify(data, null, 2)}\n`); await rename(`${FILE}.new`, FILE); }));
const text = (v, most) => typeof v === "string" && v.length <= most;
function take(c) {
  const at = new Date().toISOString();
  if (c.kind === "note" && text(c.page, 60) && text(c.note, 20000)) { if (c.note.trim()) data.notes[c.page] = c.note; else delete data.notes[c.page]; return { at, ...c }; }
  if (c.kind === "edit" && /^[\w. -]{1,60}$/.test(c.key ?? "") && text(c.where, 80) && text(c.before, 4000) && text(c.after, 4000)) { const { key, where, before, after } = c; if (before === after) delete data.edits[key]; else data.edits[key] = { where, before, after, at }; return { at, ...c }; }
  return null;
}
createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost"), json = (status, body) => res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
  try {
    if (url.pathname === "/__edit/data") {
      if (req.method === "GET") return json(200, data);
      const from = req.headers.origin;                                 // only this page may write, not some other site open in the same browser
      if (req.method !== "POST" || !from || new URL(from).host !== req.headers.host) return json(403, { error: "not from here" });
      let body = ""; for await (const part of req) if ((body += part).length > 100_000) return json(413, { error: "too long" });
      const change = take(JSON.parse(body)); if (!change) return json(400, { error: "not understood" });
      await save(change); return json(200, { saved: true, edits: Object.keys(data.edits).length });
    }
    const own = /^\/__edit\/(editor\.(?:js|css))$/.exec(url.pathname);
    if (own) return res.writeHead(200, { "Content-Type": TYPES[extname(own[1])], "Cache-Control": "no-store" }).end(await readFile(join(here, own[1])));
    let path = normalize(decodeURIComponent(url.pathname)); if (path.endsWith("/")) path += "index.html";
    const file = join(root, path);
    if (!file.startsWith(`${root}/`) || /\/(\.|edits\/|tools\/)/.test(path) || !(await isFile(file))) return res.writeHead(404).end("Not found");
    let body = await readFile(file);
    if (extname(file) === ".html") {
      const how = path.endsWith("how.html"); body = body.toString("utf8");
      if (how) body = body.replace(/<script\b[\s\S]*?<\/script>/g, "");      // its drawings stand still here
      body = body.replace("</head>", `<link rel="stylesheet" href="/__edit/editor.css"><script>window.EDIT = true</script></head>`).replace("</body>", '<script src="/__edit/editor.js"></script></body>');
    }
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch (error) { console.error(error); if (!res.headersSent) json(500, { error: "it did not work" }); }
}).listen(port, "127.0.0.1", () => console.log(`Edit the words at http://localhost:${port}, kept in ${FILE}`));
