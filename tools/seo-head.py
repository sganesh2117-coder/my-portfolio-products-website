#!/usr/bin/env python3
"""
Rewrite the <head> metadata of every page from one table, so titles,
descriptions, canonicals, link previews and icons can't drift apart.

For each page in PAGES this replaces, in place:
  <title>, meta description, canonical, og:* , twitter:*, the icon links,
  theme-color, and the one-line `html.js` script the scroll-reveal relies on.
Everything else in <head> (stylesheets, scripts, JSON-LD, robots) is left
exactly where it was.

A title/description of None keeps whatever the page already says -- the
product pages' copy was written with care and is not touched here; they only
gain an absolute og:image, og:url and the twitter tags.

Usage:  python tools/seo-head.py           (all pages in the table)
Add a page by adding a row. og images come from `build-images.py og`.
"""

import html
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "Website"
SITE = "https://iamgani.com"

# file -> (clean path, og image slug, title, description, og:title, og:description, og:type)
PAGES = {
    "index.html": ("/", "home",
        "Ganesh S | Equity Research Analyst · Passed CFA Level II · CA Final · Bengaluru",
        "Ganesh S, equity research analyst in Bengaluru. Passed CFA Level II, CA Final in May 2027, and a three-year articleship at K C Mehta & Co. Company deep dives, event-driven backtests and AI research tools, built from primary filings.",
        "Ganesh S — Equity Research, Bengaluru",
        "Company deep dives, event-driven backtests and the AI tools that run them, built from primary filings. Passed CFA Level II · CA Final (May 2027).",
        "website"),
    "about.html": ("/about", "about",
        "About Ganesh S | Equity Research Analyst, Bengaluru",
        "Passed CFA Level II, CA Final in May 2027, and three years of articleship inside six businesses' books. How I work, what I can do, and the record behind it.",
        None, None, "profile"),
    "work.html": ("/work", "work",
        "Work | Equity Research Case Studies by Ganesh S",
        "Nine research projects built from primary filings: company deep dives, sector studies, event-driven backtests, and the models and AI tools behind them.",
        None, None, "website"),
    "hire.html": ("/hire", "hire",
        "Hire Ganesh S | Equity Research Analyst, Bengaluru · Research Samples",
        "Hiring for equity research? 2-page research samples and availability in 60 seconds. Passed CFA Level II, CA Final in May 2027 (both groups). Can join now with exam leave agreed, or from June 2027.",
        "Hiring for equity research? Everything in 60 seconds.",
        "2-page research samples, and when I can join. Ganesh S · Passed CFA Level II · CA Final (May 2027) · Bengaluru.",
        "website"),
    "contact.html": ("/contact", "contact",
        "Contact | Ganesh S",
        "Hiring for an equity research role, or a question about one of my studies? Send a message and I'll reply within 24 hours.",
        None, None, "website"),
    "experience.html": ("/experience", "experience",
        "Professional Record: CA Articleship at K C Mehta & Co | Ganesh S", None, None, None, "website"),
    "products.html": ("/products", "products",
        "Research Library: Studies and Tools | Ganesh S", None, None, None, "website"),
    "blog.html": ("/blog", "blog", "Writing | Ganesh S", None, None, None, "website"),
    "youtube.html": ("/youtube", "youtube", "YouTube | Ganesh S", None, None, None, "website"),
    "policies.html": ("/policies", "policies", "Terms, Privacy & Refunds | Ganesh S", None, None, None, "website"),
    "library.html": ("/my-library", "library", "Purchase Library | Ganesh S", None, None, None, "website"),
    # Product pages: metadata kept, previews and icons added.
    "checklist.html": ("/checklist", "checklist", None, None, None, None, "website"),
    "field-guide.html": ("/field-guide", "field-guide", None, None, None, None, "website"),
    "fin-model.html": ("/fin-model", "fin-model", None, None, None, None, "website"),
    "html-to-mp4.html": ("/html-to-mp4", "html-to-mp4", None, None, None, None, "website"),
    "indian-buybacks.html": ("/indian-buybacks", "buybacks", None, None, None, None, "website"),
    "ipo-bot.html": ("/ipo-bot", "ipo-bot", None, None, None, None, "website"),
    "markdown-converter.html": ("/markdown-converter", "any2md", None, None, None, None, "website"),
    "pitch-deck.html": ("/deck", "deck", None, None, None, None, "website"),
    "renewable-epc.html": ("/renewable-epc", "epc", None, None, None, None, "website"),
    "transmission-distribution.html": ("/transmission-distribution", "td", None, None, None, None, "website"),
    "power-sector-map.html": ("/power-sector-map", "power-map", None, None, None, None, "website"),
    "special-situations.html": ("/special-situations", "special-situations", None, None, None, None, "website"),
    "transcriber.html": ("/transcriber", "transcriber", None, None, None, None, "website"),
    "ttl.html": ("/ttl", "ttl", None, None, None, None, "website"),
}

# Lines this tool owns; anything matching is removed before the block goes in.
OWNED = re.compile(
    r'^[ \t]*(?:<title>.*?</title>'
    r'|<meta name="description"[^>]*>'
    r'|<meta property="og:[^"]*"[^>]*>'
    r'|<meta name="twitter:[^"]*"[^>]*>'
    r'|<meta name="theme-color"[^>]*>'
    r'|<link rel="canonical"[^>]*>'
    r'|<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>'
    r'|<script>document\.documentElement\.className\+=" js"</script>'
    r'|<!-- head:seo -->)[ \t]*\n',
    re.M,
)


def attr(s):
    return html.escape(s, quote=True)


def existing(head, pattern):
    m = re.search(pattern, head)
    return html.unescape(m.group(1)) if m else None


def build(head, path, og, title, desc, og_title, og_desc, og_type):
    title = title or existing(head, r"<title>(.*?)</title>")
    desc = desc or existing(head, r'<meta name="description" content="([^"]*)"')
    og_title = og_title or existing(head, r'<meta property="og:title" content="([^"]*)"') or title
    og_desc = og_desc or existing(head, r'<meta property="og:description" content="([^"]*)"') or desc
    url = SITE + path
    img = f"{SITE}/assets/og/{og}.jpg"
    rows = [
        "<!-- head:seo -->",
        # Lets the stylesheet hide .fade-up content only when the script that
        # reveals it is going to run (no JS, or a blocked main.js, shows all).
        '<script>document.documentElement.className+=" js"</script>',
        f"<title>{attr(title)}</title>",
        f'<meta name="description" content="{attr(desc)}">',
        f'<link rel="canonical" href="{url}">',
        f'<meta property="og:site_name" content="Ganesh S">',
        f'<meta property="og:type" content="{og_type}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:title" content="{attr(og_title)}">',
        f'<meta property="og:description" content="{attr(og_desc)}">',
        f'<meta property="og:image" content="{img}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{attr(og_title)}">',
        f'<meta name="twitter:description" content="{attr(og_desc)}">',
        f'<meta name="twitter:image" content="{img}">',
        '<meta name="theme-color" content="#0B0B0C">',
        '<link rel="icon" href="/favicon.ico" sizes="32x32">',
        '<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">',
        '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
        '<link rel="manifest" href="/site.webmanifest">',
    ]
    return "".join("  " + r + "\n" for r in rows)


def process(name, row):
    f = WEB / name
    s = f.read_bytes().decode("utf-8")
    i, j = s.index("<head>") + len("<head>\n"), s.index("</head>")
    head = s[i:j]
    block = build(head, *row)
    head = OWNED.sub("", head)
    vp = re.search(r'^[ \t]*<meta name="viewport"[^>]*>\n', head, re.M)
    at = vp.end() if vp else 0
    head = head[:at] + block + head[at:]
    t = s[:i] + head + s[j:]
    if t != s:
        f.write_bytes(t.encode("utf-8"))
        return True
    return False


# Pages a search engine should not be pointed at: the purchase library is a
# utility behind an email, not content.
NOT_IN_SITEMAP = {"library.html"}


def write_sitemap():
    import datetime
    today = datetime.date.today().isoformat()
    urls = [row[0] for name, row in PAGES.items()
            if name not in NOT_IN_SITEMAP and (WEB / name).exists()]
    for f in sorted((WEB / "case-studies").glob("*.html")):
        urls.append("/work/" + f.stem)
    nl = chr(10)
    body = "".join(
        f"  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>{nl}" for u in urls)
    out = ('<?xml version="1.0" encoding="UTF-8"?>' + nl
           + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + nl
           + body + "</urlset>" + nl)
    (WEB / "sitemap.xml").write_bytes(out.encode("utf-8"))
    print("sitemap.xml:", len(urls), "urls")


if __name__ == "__main__":
    only = set(sys.argv[1:])
    n = 0
    for name, row in PAGES.items():
        if only and name not in only:
            continue
        if not (WEB / name).exists():
            print("  (missing, skipped)", name)
            continue
        n += process(name, row)
    print("pages updated:", n)
    write_sitemap()
