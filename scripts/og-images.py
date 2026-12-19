"""Makes the 1200x630 share images that link previews show (Open Graph and X cards).

    python3 scripts/og-images.py

Writes assets/img/og/site.png and one news-<slug>.png for each article in src/news/.
Run it again after adding an article or changing an article's title. Needs Python Playwright
(pip install playwright && playwright install chromium).
"""
import html, json, pathlib, re
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
theme = json.loads((root / "data/theme.json").read_text())["color"]["light"]
c = {k: theme[k]["$value"] for k in ("primary", "onSurface", "onSurfaceVariant", "surface", "primaryContainer", "onPrimaryContainer")}

def page(title, meta, size):
    return f"""<!doctype html><html><head><base href="{root.as_uri()}/"><style>
@font-face {{ font-family: Noto; src: url(assets/fonts/noto-sans-latin-wght-normal.woff2) format("woff2"); font-weight: 100 900; }}
@font-face {{ font-family: Noto; src: url(assets/fonts/noto-sans-latin-ext-wght-normal.woff2) format("woff2"); font-weight: 100 900; unicode-range: U+0100-024F, U+1E00-1EFF; }}
* {{ margin: 0; box-sizing: border-box; }}
body {{ width: 1200px; height: 630px; overflow: hidden; background: {c['surface']}; font-family: Noto, sans-serif; color: {c['onSurface']}; position: relative; }}
.brand {{ position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 16px; font-size: 30px; font-weight: 700; letter-spacing: -.01em; }}
.brand img {{ width: 52px; height: 52px; }}
h1 {{ position: absolute; left: 72px; bottom: 120px; width: 700px; font-size: {size}px; line-height: 1.0; font-weight: 700; letter-spacing: -.04em; text-wrap: balance; }}
.meta {{ position: absolute; left: 72px; bottom: 64px; font-size: 24px; color: {c['onSurfaceVariant']}; }}
.phone {{ position: absolute; right: 72px; top: 64px; width: 300px; border-radius: 36px; outline: 10px solid {c['onSurface']}; box-shadow: 0 0 0 10px {c['onSurface']}; }}
.bar {{ position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: {c['primary']}; }}
</style></head><body>
<div class="brand"><img src="assets/img/favicon.svg" alt="">Patient App</div>
<h1>{html.escape(title)}</h1><p class="meta">{html.escape(meta)}</p>
<img class="phone" src="assets/img/app-m-care.webp" alt=""><div class="bar"></div></body></html>"""

def articles():
    for f in sorted((root / "src/news").glob("*.html")):
        head = re.match(r"^---\n([\s\S]*?)\n---", f.read_text()).group(1)
        meta = dict(l.split(":", 1) for l in head.splitlines())
        yield f.stem, meta["title"].strip(), meta["date"].strip()

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1200, "height": 630})
    tmp = root / ".og-image.html"  # loaded from a file so it can use the site's fonts and images
    def shot(name, title, meta, size):
        tmp.write_text(page(title, meta, size))
        pg.goto(tmp.as_uri(), wait_until="networkidle")
        pg.evaluate("document.fonts.ready")
        pg.screenshot(path=str(root / f"assets/img/og/{name}.png"))
        print(f"assets/img/og/{name}.png")
    en = json.loads((root / "src/i18n/en.json").read_text())
    shot("site", en["home.hero.title"].replace("&nbsp;", " "), "Open source, built on HL7 FHIR", 84)
    from datetime import date
    for slug, title, d in articles():
        y, m, day = map(int, d.split("-"))
        shot(f"news-{slug}", title, f"News, {date(y, m, day).strftime('%-d %B %Y')}", 76)
    b.close()
    tmp.unlink()
