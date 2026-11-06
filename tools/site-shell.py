#!/usr/bin/env python3
"""
Write the shared header and footer into every page, so the nav, the footer
and the skip link are the same everywhere and can't drift apart.

For each page this replaces, in place:
  - the skip link + <header class="nav"> ... </header>
  - <footer class="footer"> ... </footer>
  - <main>  ->  <main id="main" tabindex="-1">   (the skip link's target)
Everything else on the page is left exactly as it was. Safe to run again.

Which nav item is lit, and whether the big "Let's talk" block sits above the
footer columns, comes from SECTION and CTA_PAGES below.

Usage:  python tools/site-shell.py
"""

import re
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "Website"

# page (path under Website/, no .html) -> (nav item, aria-current value).
# "page" = this exact page; "true" = a page inside that section.
SECTION = {
    "about": ("about", "page"),
    "experience": ("about", "true"),
    "work": ("work", "page"),
    "blog": ("writing", "page"),
    "products": ("products", "page"),
    "contact": ("contact", "page"),
    "hire": ("hire", "page"),
}
PRODUCT_PAGES = {
    "checklist", "field-guide", "fin-model", "html-to-mp4", "indian-buybacks",
    "ipo-bot", "markdown-converter", "oriana-power", "pitch-deck",
    "renewable-epc", "special-situations", "transcriber", "ttl", "library",
}

# Recruiter pages that don't end in a call to action of their own. Home has
# its own "Let's talk" section; /hire and /contact are the call to action.
CTA_PAGES = {"about", "experience", "work"}

SKIP = {"cv"}   # the CV is a print page with no chrome


def section_for(rel):
    """rel: 'about', 'case-studies/oriana-power', 'posts/india-energy-final'."""
    if rel.startswith("case-studies/"):
        return ("work", "true")
    if rel.startswith("posts/"):
        return ("writing", "true")
    if rel in PRODUCT_PAGES:
        return ("products", "true")
    return SECTION.get(rel)


def wants_cta(rel):
    return rel in CTA_PAGES or rel.startswith("case-studies/")


COPY_SVG = ('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
            '<rect x="9" y="9" width="11" height="11" rx="2"/>'
            '<path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>')

SEARCH_SVG = ('<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" '
              'd="M10.5 3a7.5 7.5 0 015.916 12.096l4.744 4.744-1.06 1.06-4.744-4.744A7.5 7.5 0 1110.5 3zm0 2a5.5 '
              '5.5 0 100 11 5.5 5.5 0 000-11z"/></svg>')

NAV_ITEMS = [
    ("work", "/work", "Work"),
    ("about", "/about", "About"),
    ("writing", "/blog", "Writing"),
    ("products", "/products", "Products"),
    ("contact", "/contact", "Contact"),
]


def nav_html(current):
    key, val = current if current else (None, None)

    def cur(k):
        return f' aria-current="{val}"' if k == key else ""

    items = "".join(
        f'            <li><a href="{href}"{cur(k)}>{label}</a></li>\n'
        for k, href, label in NAV_ITEMS)
    return (
        '  <a class="skip-link" href="#main">Skip to content</a>\n'
        '  <header class="nav">\n'
        '    <div class="container nav-inner">\n'
        '      <a class="nav-brand" href="/">Ganesh S<span class="dot">.</span></a>\n'
        '      <div class="nav-right">\n'
        '        <nav aria-label="Main">\n'
        '          <ul class="nav-links" id="site-menu">\n'
        + items +
        f'            <li class="nav-links-hire"><a href="/hire"{cur("hire")}>Hire me</a></li>\n'
        '          </ul>\n'
        '        </nav>\n'
        '        <!-- CURRENCY. Hidden until js/main.js confirms this page has prices\n'
        '             to convert; the choice is remembered across the whole site. -->\n'
        '        <div class="cur-toggle cur-toggle--nav" data-cur-toggle role="group" aria-label="Choose currency" hidden>\n'
        '          <button type="button" data-cur="INR" class="is-on">₹</button>\n'
        '          <button type="button" data-cur="USD">$</button>\n'
        '        </div>\n'
        '        <button class="nav-search-btn" type="button" aria-label="Search the site (Ctrl+K or /)" '
        'aria-keyshortcuts="Control+K Meta+K /" data-search-open>\n'
        f'          {SEARCH_SVG}\n'
        '        </button>\n'
        f'        <a class="btn btn--gold nav-hire" href="/hire"{cur("hire")}>Hire me <span class="arrow" aria-hidden="true">→</span></a>\n'
        '        <button class="nav-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="site-menu">\n'
        '          <span></span><span></span>\n'
        '        </button>\n'
        '      </div>\n'
        '    </div>\n'
        '  </header>\n'
    )


CTA = (
    '      <div class="footer-cta fade-up">\n'
    '        <p class="micro-label" style="margin-bottom: 1rem;">Next move</p>\n'
    '        <h2>Let\'s talk<span class="accent-dot">.</span></h2>\n'
    '        <div class="footer-cta-actions">\n'
    '          <a class="btn btn--gold" data-config="email" href="/contact">Email me <span class="arrow" aria-hidden="true">→</span></a>\n'
    f'          <button class="icon-btn" type="button" data-copy="email" aria-label="Copy email address">{COPY_SVG}</button>\n'
    '          <a class="btn" href="/assets/Ganesh-S-CV.pdf" download>Download CV <span class="btn-meta">PDF · 74 KB</span></a>\n'
    '          <a class="link-arrow" href="/hire">Hiring? Start here <span class="arrow" aria-hidden="true">→</span></a>\n'
    '        </div>\n'
    '      </div>\n'
)


def footer_html(cta):
    return (
        '  <footer class="footer">\n'
        '    <div class="container">\n'
        + (CTA if cta else "") +
        '      <div class="footer-grid">\n'
        '        <div class="footer-col footer-brand">\n'
        '          <a class="nav-brand" href="/">Ganesh S<span class="dot">.</span></a>\n'
        '          <p>Equity research built from primary filings. Bengaluru, India.</p>\n'
        '          <p class="footer-email">\n'
        '            <a class="link-u" data-config="email" data-config-text="email" href="/contact">Email me</a>\n'
        f'            <button class="icon-btn icon-btn--sm" type="button" data-copy="email" aria-label="Copy email address">{COPY_SVG}</button>\n'
        '          </p>\n'
        '        </div>\n'
        '        <nav class="footer-col" aria-label="Hiring">\n'
        '          <p class="footer-h">Hiring</p>\n'
        '          <a href="/hire">Hire me</a>\n'
        '          <a href="/assets/Ganesh-S-CV.pdf" download>Download CV (PDF)</a>\n'
        '          <a href="/experience">Professional record</a>\n'
        '          <a href="/contact">Contact</a>\n'
        '        </nav>\n'
        '        <nav class="footer-col" aria-label="Site">\n'
        '          <p class="footer-h">Site</p>\n'
        '          <a href="/work">Work</a>\n'
        '          <a href="/about">About</a>\n'
        '          <a href="/blog">Writing</a>\n'
        '          <a href="/youtube">Videos</a>\n'
        '          <a href="/products">Products</a>\n'
        '        </nav>\n'
        '        <nav class="footer-col" aria-label="Elsewhere">\n'
        '          <p class="footer-h">Elsewhere</p>\n'
        '          <a data-config="linkedinUrl" href="#">LinkedIn</a>\n'
        '          <a data-config="substackUrl" href="#">Substack</a>\n'
        '          <a data-config="twitterUrl" href="#">X</a>\n'
        '          <a data-config="youtubeUrl" href="#">YouTube</a>\n'
        '          <a data-config="patreonUrl" href="#">Patreon</a>\n'
        '        </nav>\n'
        '      </div>\n'
        '      <div class="footer-meta">\n'
        '        <span>© <span class="js-year">2026</span> Ganesh S · Educational content, not investment advice.</span>\n'
        '        <nav aria-label="Help">\n'
        '          <a href="/policies">Policies &amp; refunds</a>\n'
        '          <a href="/my-library">Lost a download?</a>\n'
        '        </nav>\n'
        '      </div>\n'
        '    </div>\n'
        '  </footer>\n'
    )


HEADER_RE = re.compile(
    r'(?:[ \t]*<a class="skip-link"[^\n]*\n)?[ \t]*<header class="nav">.*?</header>[ \t]*\n', re.S)
FOOTER_RE = re.compile(r'[ \t]*<footer class="footer">.*?</footer>[ \t]*\n', re.S)
MAIN_RE = re.compile(r'<main(?![^>]*\bid=)([^>]*)>')


def pages():
    for f in sorted(WEB.glob("*.html")):
        yield f.stem, f
    for sub in ("case-studies", "posts"):
        for f in sorted((WEB / sub).glob("*.html")):
            yield f"{sub}/{f.stem}", f


def process(rel, f):
    s = f.read_bytes().decode("utf-8")
    t = s
    if not HEADER_RE.search(t):
        print("  no <header class=\"nav\">:", rel)
    else:
        t = HEADER_RE.sub(lambda m: nav_html(section_for(rel)), t, count=1)
    if not FOOTER_RE.search(t):
        print("  no <footer class=\"footer\">:", rel)
    else:
        t = FOOTER_RE.sub(lambda m: footer_html(wants_cta(rel)), t, count=1)
    t = MAIN_RE.sub(r'<main id="main" tabindex="-1"\1>', t, count=1)
    if t != s:
        f.write_bytes(t.encode("utf-8"))
        return True
    return False


if __name__ == "__main__":
    n = 0
    for rel, f in pages():
        if rel in SKIP:
            continue
        n += process(rel, f)
    print("pages updated:", n)
