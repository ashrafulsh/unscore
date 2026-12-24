import html
import json
import re
import shutil
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE, OUT, APP = ROOT / "site", ROOT / "docs", ROOT / "extension"
CONFIG = json.loads((SITE / "config.json").read_text())
BASE = CONFIG["url"]
TEXT = json.loads((SITE / "text.json").read_text())
LANGUAGES = {"en": "", "bn": "bn/", "ar": "ar/"}


def messages(lang):
    found = json.loads((APP / f"_locales/{lang}/messages.json").read_text())
    return {key: value["message"].replace("$VALUE$", "{}") for key, value in found.items()}


def score_svg():
    width, height, seconds, beat = 1200, 240, 10.14, 0.6
    chords = [(57, 60, 64, 67), (53, 57, 60, 64), (48, 55, 60, 64), (55, 59, 62, 67)]
    steps = {0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6}
    line = lambda step: 176 - (step - 30) * 14
    staff = "".join(f'<path d="M0 {line(30 + 2 * i)}H{width}"/>' for i in range(5))
    notes = ""
    for pair in range(int(seconds / beat) + 1):
        chord = chords[pair // 4 % 4]
        points = []
        for half in (0, 1):
            midi = chord[(pair * 2 + half) * 3 % 4] + 12
            x = 26 + (pair + half / 2) * beat / seconds * width
            points.append((x, line(midi // 12 * 7 - 7 + steps[midi % 12])))
        (x1, y1), (x2, y2) = points
        up = y1 + y2 > 240
        side, end = (9, min(y1, y2) - 46) if up else (-9, max(y1, y2) + 46)
        for x, y in points:
            notes += f'<ellipse cx="{x:.0f}" cy="{y}" rx="11" ry="8" transform="rotate(-20 {x:.0f} {y})"/>'
        notes += f'<path d="M{x1 + side:.0f} {y1}V{end}H{x2 + side:.0f}V{y2}" fill="none" stroke="currentColor" stroke-width="3"/><path d="M{x1 + side - 1.5:.0f} {end}H{x2 + side + 1.5:.0f}" stroke="currentColor" stroke-width="8"/>'
    with wave.open(str(ROOT / "tests/media/voice.wav")) as source:
        channels, frames = source.getnchannels(), source.getnframes()
        data = memoryview(source.readframes(frames)).cast("h")[::channels]
    bars, size = 200, len(data) // 200
    peaks = [(sum(v * v for v in data[i * size : (i + 1) * size : 8]) / (size / 8)) ** 0.5 for i in range(bars)]
    loudest = max(peaks)
    voice = "".join(
        f'<path d="M{(i + 0.5) * width / bars:.1f} {120 - max(1.5, p / loudest * 92):.1f}V{120 + max(1.5, p / loudest * 92):.1f}"/>' for i, p in enumerate(peaks)
    )
    layer = f'viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true"'
    return f'<svg class="speech" {layer}>{voice}</svg><svg class="score" {layer}><g class="staff-lines">{staff}</g>{notes}</svg>'


def demo(lang):
    t = TEXT[lang]
    return f"""<section class="demo" aria-label="{t['demo_label']}">
<div class="paper" id="demo-paper" dir="ltr">{score_svg()}<div class="playhead" id="demo-playhead"></div>
<input id="demo-strength" type="range" min="0" max="100" value="46" aria-label="{t['demo_slider']}"></div>
<div class="demo-bar"><button id="demo-play" type="button" class="button" data-play="{t['demo_play']}" data-stop="{t['demo_stop']}">{t['demo_play']}</button>
<p id="demo-status" role="status" data-text="{t['demo_status']}" data-failed="{t['demo_failed']}">{t['demo_hint']}</p></div>
<audio id="demo-audio" src="{{{{root}}}}assets/demo.mp3" preload="none" loop></audio>
</section>
<script src="{{{{root}}}}app/cleaner-node.js" defer></script><script src="{{{{root}}}}demo.js" defer></script>"""


def tool(lang):
    found = messages(lang)
    body = (APP / "cleaner.html").read_text().split('<label id="drop">')[1].split("</main>")[0]
    body = re.sub(r'(data-i18n="(\w+)"[^>]*>)[^<]*', lambda m: m[1] + html.escape(found[m[2]]), body)
    used = {key: found[key] for key in ("fileTooLong", "fileWorking", "fileDone", "fileUnreadable")}
    return f"""<div id="cleaner"><label id="drop">{body}</div>
<script type="application/json" id="messages">{json.dumps(used, ensure_ascii=False)}</script>
<script src="{{{{root}}}}app/cleaner-node.js" defer></script><script type="module" src="{{{{root}}}}app/cleaner.js"></script>"""


def install(lang):
    t = TEXT[lang]
    if CONFIG["store_url"]:
        return f'<a class="button" href="{CONFIG["store_url"]}">{t["cta_store"]}</a>'
    steps = "".join(f"<li>{step}</li>" for step in t["install"])
    return f'<ol class="steps">{steps}</ol>'.replace("{zip}", f'{CONFIG["repo"]}/releases/latest/download/unscore.zip')


def cta(lang):
    t = TEXT[lang]
    if CONFIG["store_url"]:
        return f'<a class="button" href="{CONFIG["store_url"]}">{t["cta_store"]}</a>'
    return f'<a class="button" href="{{{{home}}}}#install">{t["cta"]}</a>'


def schema(page, body, url):
    graph = []
    home = LANGUAGES[page["lang"]]
    app = {
        "@type": "SoftwareApplication", "@id": f"{BASE}#app", "name": "Unscore", "url": BASE, "image": f"{BASE}assets/icon-512.png",
        "description": "Browser extension that removes background music from YouTube and other sites in real time and keeps the voice.",
        "applicationCategory": "BrowserApplication", "operatingSystem": "Windows, macOS, Linux, ChromeOS", "browserRequirements": "Chrome, Edge or Brave 116 or later",
        "softwareVersion": json.loads((APP / "manifest.json").read_text())["version"], "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "license": f"{CONFIG['repo']}/blob/trunk/LICENSE",
        "inLanguage": ["en", "bn", "ar", "ur", "id", "tr", "hi"],
    }
    if page.get("schema") == "app":
        graph.append(app)
        graph.append({"@type": "WebSite", "@id": f"{BASE}#site", "name": "Unscore", "url": BASE})
    if page.get("schema") == "tool":
        graph.append({"@type": "WebApplication", "name": page["h1"], "url": url, "applicationCategory": "MultimediaApplication", "operatingSystem": "Any",
                      "browserRequirements": "WebAssembly and AudioWorklet", "isAccessibleForFree": True, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}})
    questions = re.findall(r"<summary>(.*?)</summary>\s*(.*?)</details>", body, re.S)
    if questions:
        plain = lambda value: html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", value))).strip()
        graph.append({"@type": "FAQPage", "inLanguage": page["lang"], "mainEntity": [
            {"@type": "Question", "name": plain(q), "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in questions]})
    if page["path"] not in LANGUAGES.values() and not page.get("hidden"):
        graph.append({"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Unscore", "item": BASE + home},
            {"@type": "ListItem", "position": 2, "name": page["h1"], "item": url}]})
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def render(source):
    head, body = source.read_text().split("\n---\n", 1)
    page = json.loads(head)
    lang, path = page["lang"], page["path"]
    t = TEXT[lang]
    page["lead"] = page.get("lead", "").replace("{{cta}}", cta(lang))
    url = BASE + path
    root = "/unscore/" if page.get("hidden") else "../" * path.count("/") or "./"
    home = root + LANGUAGES[lang]
    parts = {"demo": demo, "tool": tool, "install": install, "cta": cta}
    body = re.sub(r"\{\{(demo|tool|install|cta)\}\}", lambda m: parts[m[1]](lang), body)
    pages = [("youtube", "remove-background-music-from-youtube-video/"), ("file", "remove-music-from-video/"), ("compare", "compare/"), ("faq", "faq/")]
    links = "".join(f'<a href="{root}{p}"{" aria-current=page" if p == path else ""}>{t["nav"][key]}</a>' for key, p in pages)
    names = {"en": "English", "bn": "বাংলা", "ar": "العربية"}
    languages = "".join(f'<a href="{root}{p}" lang="{code}" hreflang="{code}">{names[code]}</a>' for code, p in LANGUAGES.items() if code != lang)
    alternates = ""
    if path in LANGUAGES.values():
        alternates = "".join(f'<link rel="alternate" hreflang="{code}" href="{BASE}{p}">' for code, p in LANGUAGES.items()) + f'<link rel="alternate" hreflang="x-default" href="{BASE}">'
    verify = f'<meta name="google-site-verification" content="{CONFIG["google_verification"]}">' if CONFIG["google_verification"] else ""
    robots = '<meta name="robots" content="noindex">' if page.get("hidden") else f'<link rel="canonical" href="{url}"><meta name="robots" content="max-image-preview:large">'
    values = {
        "lang": lang, "dir": "rtl" if lang == "ar" else "ltr", "title": html.escape(page["title"]), "description": html.escape(page["description"]),
        "url": url, "robots": robots, "alternates": alternates, "verify": verify, "schema": schema(page, body, url), "links": links, "languages": languages,
        "font": {"en": "unscore-sans", "bn": "anek-bangla", "ar": "alexandria"}[lang], "h1": page["h1"], "lead": page.get("lead", ""), "body": body,
        "closing": "" if page.get("plain") else f'<section class="closing"><div><h2>{t["closing"]}</h2>{cta(lang)}</div></section>',
        "footer_note": t["footer_note"], "footer_links": "".join(f'<a href="{root}{p}">{label}</a>' for label, p in t["footer_links"]) + f'<a href="{CONFIG["repo"]}">{t["source"]}</a>',
        "cleaner_css": f'<link rel="stylesheet" href="{root}app/cleaner.css">' if 'id="cleaner"' in body else "", "kind": page.get("kind", "article"),
        "og_locale": {"en": "en_US", "bn": "bn_BD", "ar": "ar_AR"}[lang],
    }
    out = (SITE / "layout.html").read_text()
    for key, value in values.items():
        out = out.replace("{{" + key + "}}", value)
    out = out.replace("{{root}}", root).replace("{{home}}", home).replace("{{base}}", BASE).replace("{{repo}}", CONFIG["repo"])
    assert "{{" not in out, (source.name, re.findall(r"\{\{\w+", out))
    if not page.get("hidden"):
        assert len(page["title"]) <= 62 and 70 <= len(page["description"]) <= 160, (source.name, len(page["title"]), len(page["description"]))
    target = OUT / ("404.html" if page.get("hidden") else f"{path}index.html")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(out)
    return None if page.get("hidden") else url


if OUT.exists():
    shutil.rmtree(OUT)
shutil.copytree(SITE / "assets", OUT / "assets")
shutil.copytree(SITE / "fonts", OUT / "fonts")
(OUT / "app").mkdir()
for name in ("ui.css", "cleaner.css", "cleaner.js", "cleaner-node.js", "cleaner-worker.js", "worklet.js", "THIRD_PARTY.txt"):
    shutil.copy(APP / name, OUT / "app" / name)
shutil.copytree(APP / "engine", OUT / "app/engine")
for name in ("site.css", "demo.js"):
    shutil.copy(SITE / name, OUT / name)
(OUT / ".nojekyll").touch()
urls = sorted(filter(None, map(render, sorted((SITE / "pages").glob("*.html")))), key=len)
entries = "".join(f"<url><loc>{url}</loc><lastmod>{CONFIG['updated']}</lastmod></url>" for url in urls)
(OUT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{entries}</urlset>')
(OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {BASE}sitemap.xml\n")
print(len(urls), "pages")
