"""Puts each asset's fingerprint in its link, so a browser never pairs a new page with an old stylesheet or script.
Run it last, after any change: python3 tools/stamp.py
"""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
for page in ("index.html", "how.html"):
    text = (root / page).read_text(encoding="utf-8")
    for name in ("styles.css", "land.js", "words.js", "app.js", "diagrams.js"):
        tag = hashlib.sha256((root / name).read_bytes()).hexdigest()[:10]
        text, n = re.subn(rf"{re.escape(name)}\?v=\w+", f"{name}?v={tag}", text)
        if n: print(page, name, tag)
    (root / page).write_text(text, encoding="utf-8")
