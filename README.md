# Deal Center: demo

By [Chris Bachinski](https://github.com/CJBachinski).

A one-page demo (https://cjbachinski.github.io/real-estate-desk-demo/) of an AI investment desk that tests every home for sale against five strategies and emails a ranked brief of the ones that clear.

Every property, address and number on the page is made up. The real desk runs on private data and is not in this repository.

`index.html` is the desk. It opens on Pennsylvania, goes down to the 14 real counties the desk covers, scans them for homes, and tests every home five ways on five sheets above the land. The six that ask less than the desk would pay come back down to the map and are listed beside it. Drag to turn the map, use the wheel or a pinch to zoom, and pick a home to fly down to its lot. Search finds homes by distance, kind of investment and least return.

`how.html` explains it in five diagrams down one page: one run, then the data pipeline inside it, one listing inside that, the agentic system around it, and how one number gets in. Everything is there from the start, and pointing at any box traces it.

The page shows the desk as it is meant to work when finished. Today homes are tied to county lots in two of the 14 counties.

Open `index.html` in a browser; there is no build step. After a change, run `python3 tools/annotate_diagrams.py` if a diagram changed, then `python3 tools/stamp.py`. The font is Red Hat Mono, under the SIL Open Font License (see `fonts/`). `land.js` holds the state and county lines and the highways (US Census TIGERweb) and the hills (USGS elevations), made by `tools/build_land.py`.

Every word on the desk page lives in `words.js`; the words of How it works are in `how.html`. To change them by typing on the page itself, run `node tools/edit/serve.mjs` and open http://localhost:4291. Edits are kept in `edits/`, apart from the demo, until `node tools/edit/apply.mjs --write` puts them in; then run `tools/stamp.py`.
