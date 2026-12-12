#!/usr/bin/env python3
"""
Write the schema.org structured data that does not change between deploys.

  index.html            Person (who Ganesh is, and where else he is) and
                        WebSite.
  paid product pages    Product, with one Offer per tier, priced in rupees
                        from CART_ITEMS in js/main.js -- the table the cart
                        parity test pins to the shop worker, so the prices
                        here can never drift from what is charged.

Case studies carry their own Article + BreadcrumbList, written by
build-case-studies.py. Star ratings are NOT written here: they change with
every review, so Website/tools/bake-reviews.mjs (before a deploy) and
REVIEWS.injectJsonLd() in main.js (at runtime) add them. All three use the
same "@id" (the page's canonical URL + "#product"), so a search engine reads
the offers and the rating as one product, not two.

Each block sits between two marker comments in <head>; re-running replaces it.

Usage:  python tools/structured-data.py           write
        python tools/structured-data.py --check   exit 1 if anything is stale
"""

import html as html_lib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "Website"
SITE = "https://iamgani.com"
MAIN_JS = (SITE_DIR / "js" / "main.js").read_text(encoding="utf-8")

START = "  <!-- structured-data:start · written by tools/structured-data.py -->\n"
END = "  <!-- structured-data:end -->\n"

PAID_PAGES = ["special-situations.html", "indian-buybacks.html", "field-guide.html",
              "renewable-epc.html", "transmission-distribution.html",
              "power-sector-map.html", "checklist.html", "ipo-bot.html",
              "transcriber.html", "markdown-converter.html"]


def config(key):
    m = re.search(r"\b" + key + r':\s*"([^"]*)"', MAIN_JS)
    return m.group(1) if m else ""


def cart_items():
    """id -> (name, rupees) for every live CART_ITEMS entry."""
    start = MAIN_JS.index("const CART_ITEMS = [")
    end = MAIN_JS.index("\n];", start)
    out = {}
    # One entry per "  {" ... "  }" at two-space indent. Splitting on "}, {"
    # missed entries with a comment between them.
    for block in re.findall(r"\n  \{\n(.*?)\n  \}", MAIN_JS[start:end + 1], re.S):
        id_ = re.search(r'\bid:\s*"([^"]+)"', block)
        name = re.search(r'\bname:\s*"([^"]+)"', block)
        inr = re.search(r"price:\s*\{\s*INR:\s*(\d+)", block)
        if not (id_ and name and inr) or re.search(r"\bretired:\s*true", block):
            continue
        out[id_.group(1)] = (name.group(1), int(inr.group(1)) / 100)
    return out


def meta(html, prop, attr="property"):
    m = re.search(r'<meta ' + attr + r'="' + re.escape(prop) + r'" content="([^"]*)"', html)
    return m.group(1) if m else ""


def unescape(s):
    return html_lib.unescape(s)


def person_website():
    same = [config(k) for k in ("substackUrl", "twitterUrl", "youtubeUrl",
                                "substackSsiUrl", "substackListingsUrl", "patreonUrl")]
    return [
        {"@context": "https://schema.org", "@type": "Person", "@id": SITE + "/#person",
         "name": "Ganesh S", "url": SITE + "/",
         "jobTitle": "Equity Research Analyst",
         "description": "Equity research analyst in Bengaluru. Passed CFA Level II; "
                        "CA Final, May 2027 (both groups). Writes company and "
                        "event-driven research from primary filings.",
         "address": {"@type": "PostalAddress", "addressLocality": "Bengaluru",
                     "addressRegion": "Karnataka", "addressCountry": "IN"},
         "knowsAbout": ["Equity research", "Financial statement analysis",
                        "Valuation", "Forensic accounting", "Special situations",
                        "Share buybacks", "Indian power sector", "Renewable energy EPC",
                        "Financial modelling"],
         "sameAs": [u for u in same if u]},
        {"@context": "https://schema.org", "@type": "WebSite", "@id": SITE + "/#website",
         "name": "Ganesh S", "url": SITE + "/", "inLanguage": "en-IN",
         "publisher": {"@id": SITE + "/#person"}},
    ]


def product(html, items):
    canonical = re.search(r'<link rel="canonical" href="([^"]+)"', html).group(1)
    tiers = re.search(r'data-reviews="([^"]+)"', html).group(1).split(",")
    offers = []
    for t in tiers:
        if t not in items:
            continue
        name, rupees = items[t]
        offers.append({"@type": "Offer", "name": name, "price": f"{rupees:.2f}",
                       "priceCurrency": "INR", "availability": "https://schema.org/InStock",
                       "url": canonical})
    if not offers:
        raise SystemExit("no priced tiers for " + canonical)
    title = unescape(meta(html, "og:title"))
    return [{"@context": "https://schema.org", "@type": "Product",
             "@id": canonical + "#product",
             "name": title.split(" | ")[0].strip(),
             "description": unescape(meta(html, "description", "name")),
             "image": meta(html, "og:image"),
             "url": canonical,
             "brand": {"@type": "Brand", "name": "Ganesh S"},
             "offers": offers}]


def block(data):
    body = json.dumps(data, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return (START + '  <script type="application/ld+json" data-sd>\n' + body +
            "\n  </script>\n" + END)


def stamp(html, b):
    pat = re.compile(re.escape(START) + r".*?" + re.escape(END), re.S)
    if pat.search(html):
        return pat.sub(lambda m: b, html, count=1)
    at = html.index("</head>")
    return html[:at] + b + html[at:]


def main():
    check = "--check" in sys.argv
    items = cart_items()
    jobs = [("index.html", lambda h: person_website())] + \
           [(p, lambda h: product(h, items)) for p in PAID_PAGES]
    stale = 0
    for name, make in jobs:
        path = SITE_DIR / name
        src = path.read_bytes().decode("utf-8")
        out = stamp(src, block(make(src)))
        if out != src:
            stale += 1
            if not check:
                path.write_bytes(out.encode("utf-8"))
        print(("stale   " if check and out != src else "wrote   " if out != src else "current ") + name)
    if check and stale:
        sys.exit(1)


if __name__ == "__main__":
    main()
