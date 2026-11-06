#!/usr/bin/env python3
"""
Build the case studies and the Work index from tools/case_study_data.py.

Writes:
  Website/case-studies/<slug>.html   served at /work/<slug> (_redirects)
  Website/work.html                  the filter bar and cards, between the
                                     <!-- work:cards --> markers
  Website/js/main.js                 WORK_SEARCH, between the work:data
                                     markers, so site search finds them

Usage:  python tools/build-case-studies.py
Then:   python tools/seo-head.py   (rewrites sitemap.xml with the new pages)
        python tools/build-images.py og   (link-preview images, cs-<slug>)

To change a case study, edit case_study_data.py and run this again. The
pages are generated: hand edits to them are overwritten.

Every path in a generated page is root-absolute (/css/..., /assets/...),
because the page is served one folder deep at /work/<slug>.
"""

import html
import importlib.util
import json
import math
import re
import sys
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
WEB = ROOT / "Website"
OUT = WEB / "case-studies"
SITE = "https://iamgani.com"

sys.path.insert(0, str(TOOLS))
import case_study_data as D  # noqa: E402


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, TOOLS / filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


seo = _load("seo_head", "seo-head.py")
shell = _load("site_shell", "site-shell.py")


def esc(s):
    return html.escape(str(s), quote=False)


def attr(s):
    return html.escape(str(s), quote=True)


def asset_version():
    m = re.search(rb"style\.css\?v=(\d+)", (WEB / "work.html").read_bytes())
    return m.group(1).decode() if m else "1"


def short(s):
    return s.get("short") or s["title"]


# --------------------------------------------------------------------------
# Charts. Every figure carries its source in the caption and, where it has
# data, a "Show the numbers" table for screen readers and for checking.
# --------------------------------------------------------------------------

def table(head, rows):
    th = "".join(f'<th scope="col">{esc(h)}</th>' for h in head)
    body = "".join(
        "<tr>" + "".join(
            (f'<th scope="row">{esc(c)}</th>' if i == 0 else f"<td>{esc(c)}</td>")
            for i, c in enumerate(r)) + "</tr>"
        for r in rows)
    return ('<details class="cs-table"><summary>Show the numbers</summary>'
            f'<div class="cs-table-scroll"><table><thead><tr>{th}</tr></thead>'
            f"<tbody>{body}</tbody></table></div></details>")


def figure(f, inner, tbl="", cls="", attrs=""):
    cap = ""
    if f.get("title"):
        cap = (f'<figcaption><span class="cs-fig-t">{esc(f["title"])}</span>'
               f'<span class="cs-fig-s">{esc(f.get("sub", ""))}</span></figcaption>')
    return f'<figure class="cs-fig{(" " + cls) if cls else ""}"{attrs}>{cap}{inner}{tbl}</figure>'


def fig_hbars(f):
    mx = f["max"]
    rows = []
    for label, val, text, tone in f["rows"]:
        w = max(0.6, val / mx * 100)
        rows.append(
            f'<div class="hb-row"><span class="hb-l">{esc(label)}</span>'
            f'<span class="hb-plot"><span class="hb-fill hb--{tone}" style="--w:{w:.1f}%"></span></span>'
            f'<b class="hb-v">{esc(text)}</b></div>')
    trows = [(l, t) for l, _, t, _ in f["rows"]] + list(f.get("extra", []))
    return figure(f, '<div class="hb">' + "".join(rows) + "</div>", table(f["head"], trows))


def fig_toggle(f, uid):
    a_name, b_name = f["states"]
    rows = []
    for label, a, b, ta, tb in f["rows"]:
        m = max(a, b)
        rows.append(
            f'<div class="hb-row"><span class="hb-l">{esc(label)}</span>'
            f'<span class="hb-plot"><span class="hb-fill" style="--wa:{a / m * 100:.1f}%;--wb:{max(0.6, b / m * 100):.1f}%"></span></span>'
            f'<b class="hb-v"><span class="hb-a">{esc(ta)}</span><span class="hb-b">{esc(tb)}</span></b></div>')
    seg = (f'<div class="cs-seg" role="group" aria-label="Choose a view">'
           f'<button type="button" data-state="a" aria-pressed="true">{esc(a_name)}</button>'
           f'<button type="button" data-state="b" aria-pressed="false">{esc(b_name)}</button></div>')
    inner = seg + f'<div class="hb hb--toggle" data-state="a" id="{uid}">' + "".join(rows) + "</div>"
    tbl = table(("Measure", a_name, b_name), [(l, ta, tb) for l, _, _, ta, tb in f["rows"]])
    return figure(f, inner, tbl, attrs=" data-cs-toggle")


def fig_waterfall(f):
    lo, hi = f["domain"]
    span = hi - lo
    zero = (0 - lo) / span * 100 if lo < 0 < hi else None
    rows = []
    for label, start, end, text, tone in f["rows"]:
        a, b = sorted((start, end))
        left = (a - lo) / span * 100
        w = max(0.6, (b - a) / span * 100)
        zattr = f' style="--z:{zero:.1f}%"' if zero is not None else ""
        rows.append(
            f'<div class="hb-row"><span class="hb-l">{esc(label)}</span>'
            f'<span class="hb-plot hb-plot--wf"{zattr}>'
            f'<span class="hb-fill hb--{tone}" style="--l:{left:.1f}%;--w:{w:.1f}%"></span></span>'
            f'<b class="hb-v">{esc(text)}</b></div>')
    cls = "hb hb--wf" + (" has-zero" if zero is not None else "")
    return figure(f, f'<div class="{cls}">' + "".join(rows) + "</div>",
                  table(("Step", "₹ crore"), [(l, t) for l, _, _, t, _ in f["rows"]]))


def fig_split(f):
    segs = "".join(
        f'<span class="sp-seg hb--{tone}" style="--w:{pct}%"></span>' for _, pct, _, tone in f["parts"])
    legend = "".join(
        f'<li><i class="hb--{tone}" aria-hidden="true"></i>{esc(label)} <b>{esc(text)}</b></li>'
        for label, _, text, tone in f["parts"])
    inner = (f'<div class="sp-bar" aria-hidden="true">{segs}</div>'
             f'<ul class="sp-legend">{legend}</ul>')
    return figure(f, inner, table(("Buyer", "Share"), [(l, t) for l, _, t, _ in f["parts"]]))


def fig_dots(f):
    cols = f["cols"]
    total = sum(n for n, _, _ in f["groups"])
    nrows = math.ceil(total / cols)
    step = 14
    circles, i = [], 0
    for n, tone, _ in f["groups"]:
        for _ in range(n):
            cx, cy = 7 + (i % cols) * step, 7 + (i // cols) * step
            circles.append(f'<circle class="dt dt--{tone}" cx="{cx}" cy="{cy}" r="5.2"/>')
            i += 1
    w, h = cols * step, nrows * step
    label = "; ".join(f"{n} {l.lower()}" for n, _, l in f["groups"])
    svg = (f'<svg class="cs-dots" viewBox="0 0 {w} {h}" style="max-width:{cols * 19}px" '
           f'role="img" aria-label="{attr(label)}">{"".join(circles)}</svg>')
    legend = "".join(
        f'<li><i class="dt-key dt--{tone}" aria-hidden="true"></i>{esc(l)} <b>{n}</b></li>'
        for n, tone, l in f["groups"])
    return figure(f, svg + f'<ul class="sp-legend">{legend}</ul>', table(f["head"], f["table"]))


def fig_years(f, uid):
    y0, y1 = f["years"]
    years = list(range(y0, y1 + 1))
    top = max(max(d.values()) for _, d, _ in f["tabs"])
    ymax = int(math.ceil(top / 20.0) * 20)
    ticks = "".join(f"<span><i>{v}</i></span>" for v in range(ymax, -1, -20))
    tabs, panels = [], []
    for k, (name, data, note) in enumerate(f["tabs"]):
        sel = k == 0
        peak = max(data.values())
        bars = []
        for y in years:
            v = data.get(y, 0)
            cls = ' class="is-peak"' if v == peak else ""
            tip = f"{y}: {v} buyback{'' if v == 1 else 's'}"
            val = f'<span class="yc-n">{v}</span>' if v == peak else ""
            bars.append(f'<li{cls} style="--v:{v}" data-tip="{attr(tip)}">{val}'
                        f'<span class="yc-bar"></span><span class="yc-x">{str(y)[2:]}</span></li>')
        tabs.append(
            f'<button type="button" role="tab" id="{uid}-t{k}" aria-controls="{uid}-p{k}" '
            f'aria-selected="{"true" if sel else "false"}" tabindex="{0 if sel else -1}">{esc(name)}</button>')
        panels.append(
            f'<div role="tabpanel" id="{uid}-p{k}" aria-labelledby="{uid}-t{k}" tabindex="0"{"" if sel else " hidden"}>'
            f'<div class="yc" style="--max:{ymax}" aria-hidden="true"><div class="yc-grid">{ticks}</div>'
            f'<ol class="yc-bars">{"".join(bars)}</ol></div>'
            f'<p class="cs-fig-note">{esc(note)}</p></div>')
    inner = (f'<div class="cs-tabs" role="tablist" aria-label="Buyback route" data-cs-tabs>{"".join(tabs)}</div>'
             + "".join(panels))
    rows = [(str(y),) + tuple(str(d.get(y, 0)) for _, d, _ in f["tabs"]) for y in years]
    head = ("Year",) + tuple(n for n, _, _ in f["tabs"])
    return figure(f, inner, table(head, rows), cls="cs-fig--years")


def fig_stats(f):
    items = "".join(f"<li><b>{esc(big)}</b><span>{esc(small)}</span></li>" for big, small in f["items"])
    return f'<ul class="cs-stats">{items}</ul>'


def fig_flag(f):
    return (f'<div class="cs-flag"><span class="cs-flag-st">{esc(f["label"])}</span>'
            f'<p>{esc(f["text"])}</p></div>')


CHAIN = [
    ("Generation", [("1", "Coal & thermal", "54"), ("2", "Gas, oil & diesel", "72"),
                    ("3", "Hydro & pumped storage", "91"), ("4", "Nuclear", "110"),
                    ("5", "Solar generation & developers", "128"), ("6", "Wind & other renewables", "148")]),
    ("Grid & markets", [("7", "Transmission & grid", "168"), ("8", "Distribution & discoms", "188"),
                        ("9", "Energy storage & batteries", "207"), ("10", "Power exchanges & trading", "227")]),
    ("Equipment", [("11", "Power equipment & EPC (BTG)", "244"), ("12", "Grid equipment", "262"),
                   ("13", "Renewable equipment manufacturing", "280")]),
    ("Fuel", [("14", "Fuel & upstream", "298")]),
    ("Finance", [("15", "Power financiers & proxies", "317")]),
]


def fig_chain(f):
    groups = []
    for name, links in CHAIN:
        lis = "".join(f'<li><span class="ch-n">{n}</span>{esc(t)}</li>' for n, t, _ in links)
        groups.append(f'<div class="ch-grp"><p class="ch-h">{esc(name)}</p><ol>{lis}</ol></div>')
    rows = [(n, t, f"p.{p}") for _, links in CHAIN for n, t, p in links]
    f = dict(title="Fifteen links, five groups",
             sub="One chapter per link. Source: the Field Guide's contents, Part II.")
    return figure(f, '<div class="ch">' + "".join(groups) + "</div>",
                  table(("Link", "Chapter", "Starts"), rows))


PHONE = """<div class="phone" role="img" aria-label="Sample of the scanner's morning message on Telegram: three live situations, each priced after costs and tax">
  <div class="phone-screen" aria-hidden="true">
    <div class="chat-head"><span class="avatar">SS</span><div>Special Situations Scanner<small>bot · 07:30</small></div></div>
    <div class="msg">Good morning. 3 live situations, priced after costs and tax.
      <div class="msg-row"><span class="msg-pill">Tender buyback</span><span>Company A</span></div>
      <div class="msg-row"><span class="msg-pill">Open offer</span><span>Company B</span></div>
      <div class="msg-row"><span class="msg-pill msg-pill--warn">Delisting</span><span>Company C · price not set</span></div>
    </div>
    <div class="msg msg--me">Analyse Company A</div>
    <div class="msg"><div class="msg-file"><span class="fi">PDF</span><div>Company-A-report.pdf<br><small>Downside card · gates and dates</small></div></div></div>
  </div>
</div>"""


def fig_phone(f):
    # TODO(owner): swap for three real Telegram screenshots when they exist.
    return ('<figure class="cs-fig cs-fig--phone"><figcaption><span class="cs-fig-t">What arrives on your phone</span>'
            '<span class="cs-fig-s">Sample layout, not a live report.</span></figcaption>'
            + PHONE + "</figure>")


def chart(f, uid):
    if not f:
        return ""
    k = f["kind"]
    if k == "hbars":
        return fig_hbars(f)
    if k == "toggle":
        return fig_toggle(f, uid)
    if k == "waterfall":
        return fig_waterfall(f)
    if k == "split":
        return fig_split(f)
    if k == "dots":
        return fig_dots(f)
    if k == "years":
        return fig_years(f, uid)
    if k == "stats":
        return fig_stats(f)
    if k == "flag":
        return fig_flag(f)
    if k == "chain":
        return fig_chain(f)
    if k == "phone":
        return fig_phone(f)
    raise ValueError("unknown chart kind " + k)


# The home page's buyback calculator, unchanged: main.js wires #buyback-calc
# wherever it appears.
CALC = """<form class="calc" id="buyback-calc" aria-labelledby="calc-h" novalidate>
  <h3 id="calc-h">Try the tender-buyback maths</h3>
  <p class="calc-hint">Example inputs, not a real deal.</p>
  <div class="calc-fields">
    <div class="calc-field"><label for="c-bp">Buyback price (₹)</label><input id="c-bp" type="number" inputmode="decimal" min="0" step="any" value="1200"></div>
    <div class="calc-field"><label for="c-mp">Market price (₹)</label><input id="c-mp" type="number" inputmode="decimal" min="1" step="any" value="1000"></div>
    <div class="calc-field"><label for="c-n">Shares tendered</label><input id="c-n" type="number" inputmode="numeric" min="0" step="1" value="100"></div>
  </div>
  <div class="calc-ranges">
    <div class="calc-field"><div class="calc-range-top"><label for="c-acc">Acceptance ratio</label><output id="c-acc-out" for="c-acc">35%</output></div><input id="c-acc" type="range" min="0" max="100" value="35"></div>
    <div class="calc-field"><div class="calc-range-top"><label for="c-ct">Costs &amp; tax, share of profit</label><output id="c-ct-out" for="c-ct">30%</output></div><input id="c-ct" type="range" min="0" max="60" value="30"></div>
  </div>
  <div class="calc-bars" role="group" aria-label="Return on the capital you put in">
    <div class="calc-bar"><span>Headline spread</span><span class="calc-track"><span class="calc-fill" data-bar="spread"></span></span><span class="calc-val" data-val="spread">0%</span></div>
    <div class="calc-bar"><span>After acceptance</span><span class="calc-track"><span class="calc-fill" data-bar="blend"></span></span><span class="calc-val" data-val="blend">0%</span></div>
    <div class="calc-bar"><span>What you keep</span><span class="calc-track"><span class="calc-fill calc-fill--key" data-bar="net"></span></span><span class="calc-val" data-val="net">0%</span></div>
  </div>
  <p class="calc-sum" id="calc-sum" aria-live="polite"></p>
  <p class="calc-foot">Ignores what the unaccepted shares do next. The study measures that.</p>
</form>"""


# --------------------------------------------------------------------------
# One case-study page
# --------------------------------------------------------------------------

def sample_link(s):
    """The 2-page summary button, only once the PDF exists (built in phase 4)."""
    name = s.get("sample")
    if not name:
        return None
    f = WEB / "assets" / "samples" / name
    if not f.exists():
        return None
    kb = max(1, round(f.stat().st_size / 1024))
    return f"/assets/samples/{name}", kb


def header_ctas(s):
    out = []
    smp = sample_link(s)
    if smp:
        href, kb = smp
        out.append(f'<a class="btn btn--gold" href="{href}" download>2-page summary '
                   f'<span class="btn-meta">PDF · {kb} KB</span></a>')
        out.append(f'<a class="btn" href="{s["product"]}">{esc(s["also_link"])} '
                   f'<span class="arrow" aria-hidden="true">→</span></a>')
    else:
        out.append(f'<a class="btn btn--gold" href="{s["product"]}">{esc(s["also_link"])} '
                   f'<span class="arrow" aria-hidden="true">→</span></a>')
    if s.get("essay"):
        out.append(f'<a class="link-arrow" href="{s["essay"]}" target="_blank" rel="noopener">'
                   'Read the essay on Substack <span class="arrow" aria-hidden="true">↗</span></a>')
    return '<div class="cs-ctas">' + "".join(out) + "</div>"


def pipeline(s):
    if not s.get("method"):
        return ""
    lis = []
    for i, (t, d) in enumerate(s["method"]):
        lis.append(f'<li><button type="button" aria-pressed="{"true" if i == 0 else "false"}">'
                   f'<small>{i + 1:02d}</small>{esc(t)}</button><p class="cs-pipe-d">{esc(d)}</p></li>')
    intro = s.get("method_intro", "")
    return (f'<p class="cs-pipe-intro">{esc(intro)}</p>'
            f'<ol class="cs-pipe" data-pipe style="--n:{len(lis)}">{"".join(lis)}</ol>'
            '<p class="cs-pipe-detail" aria-live="polite" hidden></p>')


def jsonld(s, url, img):
    data = [
        {"@context": "https://schema.org", "@type": "Article",
         "headline": s["title"], "description": s["dek"], "image": img,
         "url": url, "mainEntityOfPage": url, "inLanguage": "en-IN",
         "author": {"@type": "Person", "name": "Ganesh S", "url": SITE + "/about"},
         "publisher": {"@type": "Person", "name": "Ganesh S", "url": SITE + "/"},
         "about": s["type_label"]},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Work", "item": SITE + "/work"},
            {"@type": "ListItem", "position": 3, "name": short(s), "item": url}]},
    ]
    body = json.dumps(data, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return f'  <script type="application/ld+json">\n{body}\n  </script>\n'


def page(s, prev, nxt, v):
    slug = s["slug"]
    url = f"{SITE}/work/{slug}"
    og = f"cs-{slug}"
    img = f"{SITE}/assets/og/{og}.jpg"
    title_tag = f"{s['title']} | Case Study by Ganesh S"
    head_block = seo.build("", f"/work/{slug}", og, title_tag, s["dek"],
                           f"Case study: {s['title']}", s["card_f"], "article")

    toc = [("cs-tldr", "Summary"), ("cs-question", "The question")]
    if s.get("method"):
        toc.append(("cs-method", "What I did"))
    toc.append(("cs-findings", "What I found"))
    if s.get("calc"):
        toc.append(("cs-try", "Try the arithmetic"))
    toc += [("cs-skills", "Skills on show"), ("cs-limits", "Limits")]
    toc_html = "".join(f'<a href="#{i}">{esc(t)}</a>' for i, t in toc)

    meta = "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(val)}</dd></div>" for k, val in s["meta"])
    tldr = "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(val)}</dd></div>" for k, val in s["tldr"])

    method = ""
    if s.get("method"):
        method = (f'<h2 id="cs-method">What I did</h2>\n{pipeline(s)}\n'
                  f'{chart(s.get("method_fig"), slug + "-m")}\n')

    finds = []
    for i, fd in enumerate(s["findings"], 1):
        n = f"{i}. " if len(s["findings"]) > 1 else ""
        finds.append(f'<h3 class="cs-h3">{n}{esc(fd["h"])}</h3>\n{fd["body"]}\n'
                     f'{chart(fd.get("fig"), f"{slug}-f{i}")}')
    todo = f'\n<!-- TODO(owner): {esc(s["todo"])} -->' if s.get("todo") else ""

    calc = ""
    if s.get("calc"):
        calc = ('<h2 id="cs-try">Try the arithmetic</h2>\n'
                "<p>The headline spread is only the start. Set the acceptance ratio and the "
                "share of profit lost to costs and tax, and see what reaches you on the capital "
                "you put in.</p>\n" + CALC + "\n")

    skills = "".join(
        (f'<li class="chip chip--key"><span class="chip-dot" aria-hidden="true"></span>{esc(k)}</li>'
         if j == 0 else f'<li class="chip">{esc(k)}</li>') for j, k in enumerate(s["skills"]))
    limits = "".join(f"<li>{esc(x)}</li>" for x in s["limits"])

    pn = (f'<nav class="cs-pn" aria-label="More case studies">'
          f'<a href="/work/{prev["slug"]}" rel="prev"><small>Previous</small><b>{esc(short(prev))}</b></a>'
          f'<a href="/work/{nxt["slug"]}" rel="next"><small>Next</small><b>{esc(short(nxt))}</b></a></nav>')
    also = (f'<p class="cs-also">{esc(s["also"])} <a class="link-u" href="{s["product"]}">'
            f'{esc(s["also_link"])} <span aria-hidden="true">→</span></a></p>')

    nav = shell.nav_html(("work", "true"))
    foot = shell.footer_html(True)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
{head_block}  <link rel="stylesheet" href="/fonts/fonts.css">
  <link rel="stylesheet" href="/css/style.css?v={v}">
  <script src="/js/main.js?v={v}" defer></script>
{jsonld(s, url, img)}</head>
<body class="cs-page">
  <!-- Generated by tools/build-case-studies.py from tools/case_study_data.py.
       Edit the data file and rebuild; changes made here are overwritten. -->

{nav}  <div class="cs-progress" aria-hidden="true"><span></span></div>

  <main id="main" tabindex="-1" class="paper">
    <div class="container cs-wrap">
      <header class="cs-head">
        <p class="cs-crumb"><a href="/work">Work</a> <span aria-hidden="true">/</span> <span>{esc(short(s))}</span></p>
        <h1 class="cs-title">{esc(s["title"])}</h1>
        <p class="cs-dek">{esc(s["dek"])}</p>
        <dl class="cs-meta">{meta}</dl>
        {header_ctas(s)}
      </header>

      <div class="cs-body">
        <nav class="cs-toc" aria-label="On this page"><p class="cs-toc-h">On this page</p>{toc_html}</nav>

        <article class="cs-prose">
<h2 id="cs-tldr" class="sr-only">Summary</h2>
<dl class="cs-tldr">{tldr}</dl>

<h2 id="cs-question">The question</h2>
{s["question"]}

{method}<h2 id="cs-findings">What I found</h2>
{chr(10).join(finds)}{todo}

{calc}<h2 id="cs-skills">Skills on show</h2>
<ul class="chips cs-skills">{skills}</ul>

<h2 id="cs-limits">Limits</h2>
<ul class="cs-limits">{limits}</ul>
<!-- TODO(owner): one line on what you would do differently next time. -->

{pn}
{also}
        </article>
      </div>
    </div>
  </main>

{foot}
</body>
</html>
"""


# --------------------------------------------------------------------------
# The Work index: filter bar + cards, written between markers in work.html
# --------------------------------------------------------------------------

def work_cards():
    chips = "".join(
        f'<button type="button" class="chip wk-chip" data-filter="{k}" aria-pressed="{"true" if k == "all" else "false"}">{esc(label)}</button>'
        for k, label in D.FILTERS)
    bar = (
        '<div class="wk-bar">\n'
        f'  <div class="wk-filters" role="group" aria-label="Show work of one kind">{chips}</div>\n'
        '  <div class="wk-view" role="group" aria-label="Layout">'
        '<button type="button" data-view="grid" aria-pressed="true">Grid</button>'
        '<button type="button" data-view="list" aria-pressed="false">List</button></div>\n'
        '</div>\n'
        '<p class="wk-count" aria-live="polite"></p>\n')
    items = []
    for s in D.STUDIES:
        skills = " · ".join(s["skills"][:3])
        items.append(
            f'  <li class="wk-card" data-types="{" ".join(s["types"])}">\n'
            f'    <a class="wk-link" href="/work/{s["slug"]}">\n'
            f'      <span class="wk-cover"><img src="/assets/covers/{s["cover"]}" alt="" width="1000" height="1250" loading="lazy" decoding="async"></span>\n'
            f'      <span class="wk-body">\n'
            f'        <span class="wk-tag">{esc(s["type_label"])} · {esc(s["year"])}</span>\n'
            f'        <h2 class="wk-title">{esc(short(s))}</h2>\n'
            f'        <span class="wk-q">{esc(s["card_q"])}</span>\n'
            f'        <span class="wk-f">{esc(s["card_f"])}</span>\n'
            f'        <span class="wk-skills">{esc(skills)}</span>\n'
            f'        <span class="wk-more">Case study <span class="arrow" aria-hidden="true">→</span></span>\n'
            f'      </span>\n'
            f'    </a>\n'
            f'  </li>')
    for e in D.ESSAYS:
        items.append(
            f'  <li class="wk-card wk-card--essay" data-types="writing">\n'
            f'    <a class="wk-link" href="{e["url"]}" target="_blank" rel="noopener">\n'
            f'      <span class="wk-body">\n'
            f'        <span class="wk-tag">Essay · Substack · {esc(e["date"])}</span>\n'
            f'        <h2 class="wk-title">{esc(e["title"])}</h2>\n'
            f'        <span class="wk-q">{esc(e["blurb"])}</span>\n'
            f'        <span class="wk-more">Read on Substack <span class="arrow" aria-hidden="true">↗</span></span>\n'
            f'      </span>\n'
            f'    </a>\n'
            f'  </li>')
    grid = '<ul class="wk-grid" id="work-list">\n' + "\n".join(items) + "\n</ul>\n"
    return bar + grid


def replace_between(text, start, end, body):
    i = text.index(start) + len(start)
    j = text.index(end, i)
    return text[:i] + "\n" + body + text[j:]


def write_work():
    f = WEB / "work.html"
    s = f.read_bytes().decode("utf-8")
    t = replace_between(s, "<!-- work:cards (generated by tools/build-case-studies.py; edit tools/case_study_data.py) -->",
                        "<!-- /work:cards -->", work_cards())
    if t != s:
        f.write_bytes(t.encode("utf-8"))
    return t != s


def write_search():
    entries = []
    for s in D.STUDIES:
        entries.append({"title": "Case study: " + short(s), "type": "work",
                        "url": "/work/" + s["slug"],
                        "keywords": s["keywords"] + " " + " ".join(s["skills"]).lower(),
                        "snippet": s["card_f"]})
    body = ("const WORK_SEARCH = " + json.dumps(entries, ensure_ascii=False, indent=2) + ";\n")
    f = WEB / "js" / "main.js"
    s = f.read_bytes().decode("utf-8")
    t = replace_between(s, "/* work:data -- generated by tools/build-case-studies.py from tools/case_study_data.py */",
                        "/* /work:data */", body)
    if t != s:
        f.write_bytes(t.encode("utf-8"))
    return t != s


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    v = asset_version()
    n = len(D.STUDIES)
    for i, s in enumerate(D.STUDIES):
        prev, nxt = D.STUDIES[(i - 1) % n], D.STUDIES[(i + 1) % n]
        out = OUT / f"{s['slug']}.html"
        text = page(s, prev, nxt, v)
        old = out.read_bytes().decode("utf-8") if out.exists() else None
        if text != old:
            out.write_bytes(text.encode("utf-8"))
            print("  wrote", out.relative_to(WEB))
    print("work.html:", "updated" if write_work() else "unchanged")
    print("main.js:", "updated" if write_search() else "unchanged")
