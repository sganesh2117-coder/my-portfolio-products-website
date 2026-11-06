#!/usr/bin/env python3
"""
Check every internal link and asset on the site against the local dev server.

Each page is fetched at the address visitors use (its clean URL), every
href/src/srcset/poster in it is resolved the way a browser would resolve it
from THAT address, and each distinct target is requested once. Anything that
does not come back 200 is listed with the pages that link to it.

Usage:  python tools/devserver.py &      (or the static-site preview)
        python tools/check-links.py [base]     default http://localhost:8123
"""

import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "Website"
# 127.0.0.1, not "localhost": on Windows "localhost" tries IPv6 first and every
# request stalls for seconds before falling back.
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8123"
SPECIAL = {"index": "/", "pitch-deck": "/deck", "library": "/my-library"}

ATTR = re.compile(r'\s(?:href|src|poster|data-src)="([^"]+)"')
SRCSET = re.compile(r'\ssrcset="([^"]+)"')


def page_urls():
    for f in sorted(WEB.glob("*.html")):
        yield SPECIAL.get(f.stem, "/" + f.stem), f
    for f in sorted((WEB / "case-studies").glob("*.html")):
        yield "/work/" + f.stem, f
    for f in sorted((WEB / "posts").glob("*.html")):
        yield "/unlock/" + f.stem, f


def status(url):
    req = urllib.request.Request(url, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception as e:  # noqa: BLE001
        return str(e)


def main():
    targets = {}
    for path, f in page_urls():
        # Commented-out markup (photo slots waiting for a file) is not a link.
        html = re.sub(r"<!--.*?-->", "", f.read_text(encoding="utf-8"), flags=re.S)
        refs = ATTR.findall(html)
        for ss in SRCSET.findall(html):
            refs += [part.strip().split(" ")[0] for part in ss.split(",")]
        for ref in refs:
            if ref.startswith(("http:", "https:", "mailto:", "tel:", "#", "data:", "javascript:")) or not ref.strip():
                continue
            if any(c in ref for c in "'+ {}" + chr(10)):   # a JS string in an inline script, not a link
                continue
            abs_url = urllib.parse.urljoin(BASE + path, ref)
            abs_url = abs_url.split("#")[0]
            targets.setdefault(abs_url, set()).add(path)
    bad = 0
    for url in sorted(targets):
        st = status(url)
        if st != 200:
            bad += 1
            print(f"{st}  {url}\n      from: {', '.join(sorted(targets[url]))}")
    print(f"\n{len(targets)} distinct internal targets checked, {bad} broken.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
