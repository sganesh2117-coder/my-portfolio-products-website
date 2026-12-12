#!/usr/bin/env python3
"""
Build the product 3D covers and promo panels for the website.

Everything is rendered in headless Edge against the site's own stylesheet and
self-hosted fonts, then downscaled to WebP with Pillow. Rendering in a browser
rather than compositing text in Pillow is deliberate: the site ships Anton,
Fraunces and Inter as WOFF2, which Pillow cannot read, and the browser gives us
the real kerning, the real accent colour and real CSS 3D perspective for free.

Source art lives outside the repo (the "- secrets" folder and the Substack
working directory). Only the derived WebPs under Website/assets/ are tracked.

Usage:  python tools/build-images.py [covers|panels|deck|all]
        ("deck" rebuilds only the free deck's cover and hero slide)
"""

import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image

# --------------------------------------------------------------------------
# Paths
# --------------------------------------------------------------------------

REPO = Path(__file__).resolve().parent.parent
WEB = REPO / "Website"
FONTS = WEB / "fonts"
SECRETS = REPO.parent / "My portfolio & Products website - secrets"
TTL_SRC = Path(r"F:\Substack\15. Triveni Turbine\Synthesized Study material\TTL Final")

COVERS_OUT = WEB / "assets" / "covers"
PROMO_TTL_OUT = WEB / "assets" / "promo-ttl"
PROMO_FG_OUT = WEB / "assets" / "promo-field-guide"

EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

WORK = Path(tempfile.gettempdir()) / "iamgani-images"
WORK.mkdir(parents=True, exist_ok=True)

# Brand tokens, mirrored from Website/css/style.css:10-25. Kept literal here so
# this script never has to parse the stylesheet.
BG = "#0B0B0C"
INK = "#F2EFE8"
MUTED = "#8A8A85"
ACCENT = "#BFF54A"

COVER_W, COVER_H = 1000, 1250   # 4:5, matches .shop-card-media
PANEL_W, PANEL_H = 1280, 1600   # 4:5, matches the existing assets/promo WebPs
FACE_W, FACE_H = 1000, 1414     # A4 proportions, for covers we compose ourselves


# --------------------------------------------------------------------------
# Rendering plumbing
# --------------------------------------------------------------------------

def shoot(html: str, out_png: Path, w: int, h: int, scale: int = 2) -> None:
    """Render an HTML string to a PNG at exactly w*scale by h*scale."""
    page = WORK / (out_png.stem + ".html")
    page.write_text(html, encoding="utf-8")
    out_png.unlink(missing_ok=True)   # never mistake last run's PNG for this one
    subprocess.run(
        [
            str(EDGE),
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            f"--force-device-scale-factor={scale}",
            f"--user-data-dir={WORK / 'edge-profile'}",
            f"--screenshot={out_png}",
            f"--window-size={w},{h}",
            page.as_uri(),
        ],
        capture_output=True,
        check=False,
    )
    # msedge.exe can hand the job to a child process and return before the PNG
    # is on disk (seen 2026-11), so wait for the file rather than trusting the
    # exit -- and for its size to settle, so we never read a half-written one.
    last = -1
    for _ in range(120):
        if out_png.exists() and out_png.stat().st_size == last > 0:
            break
        last = out_png.stat().st_size if out_png.exists() else -1
        time.sleep(0.5)
    if not out_png.exists():
        raise RuntimeError(f"headless render produced nothing for {out_png.name}")


def to_webp(png: Path, dest: Path, w: int, h: int, budget_kb: int) -> None:
    """Downscale to the target box and write WebP under the size budget."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(png).convert("RGB").resize((w, h), Image.LANCZOS)
    for quality in (88, 82, 76, 70, 64):
        im.save(dest, "WEBP", quality=quality, method=6)
        if dest.stat().st_size <= budget_kb * 1024:
            break
    print(f"  {dest.relative_to(WEB)}  {dest.stat().st_size / 1024:6.1f} KB  q={quality}")


def font_face(family: str, filename: str, weight: str = "400", style: str = "normal") -> str:
    src = (FONTS / filename).as_uri()
    return (
        f"@font-face{{font-family:'{family}';src:url('{src}') format('woff2');"
        f"font-weight:{weight};font-style:{style};font-display:block}}"
    )


BASE_CSS = f"""
{font_face('Anton', 'anton-latin.woff2')}
{font_face('Inter', 'inter-normal-latin.woff2')}
{font_face('Fraunces', 'fraunces-normal-latin.woff2')}
{font_face('Fraunces', 'fraunces-italic-latin.woff2', style='italic')}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{background:{BG};color:{INK};-webkit-font-smoothing:antialiased}}
.eyebrow{{font-family:Inter,sans-serif;font-size:15px;font-weight:600;
  letter-spacing:.18em;text-transform:uppercase;color:{MUTED}}}
.eyebrow b{{color:{ACCENT};font-weight:600}}
.kicker{{font-family:Fraunces,Georgia,serif;font-style:italic;font-size:30px;
  color:{MUTED};line-height:1.35}}
h1{{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;
  line-height:.92;letter-spacing:.005em;font-size:104px}}
h1 em{{font-style:normal;color:{ACCENT}}}
.rule{{width:104px;height:7px;background:{ACCENT};border-radius:2px}}
.body{{font-family:Fraunces,Georgia,serif;font-size:27px;line-height:1.5;color:{INK}}}
.body b{{color:{ACCENT};font-weight:700}}
.stats{{display:flex;gap:46px}}
.stat .n{{font-family:Anton,Impact,sans-serif;font-size:56px;color:{ACCENT};line-height:1}}
.stat .l{{font-family:Inter,sans-serif;font-size:13px;letter-spacing:.14em;
  text-transform:uppercase;color:{MUTED};margin-top:10px;max-width:190px;line-height:1.45}}
.stat{{border-top:2px solid rgba(242,239,232,.16);padding-top:16px}}
"""


# --------------------------------------------------------------------------
# 3D covers
# --------------------------------------------------------------------------

COVER_CSS = f"""
body{{width:{COVER_W}px;height:{COVER_H}px;overflow:hidden;position:relative}}
.glow{{position:absolute;inset:0;
  background:radial-gradient(58% 44% at 44% 30%, rgba(191,245,74,.15) 0%, rgba(191,245,74,.04) 42%, transparent 72%)}}
.stage{{position:absolute;left:0;right:0;top:86px;height:830px;
  display:grid;place-items:center;perspective:2300px}}
.book{{position:relative;transform-style:preserve-3d;
  transform:rotateY(-14deg) rotateX(1.5deg)}}
.book img{{display:block;height:790px;width:auto;
  box-shadow:-38px 44px 90px rgba(0,0,0,.72), -8px 10px 26px rgba(0,0,0,.55)}}
/* page block along the leading (right) edge — the cover is rotated so we see it */
.book::after{{content:"";position:absolute;top:5px;bottom:5px;right:-13px;width:13px;
  background:linear-gradient(90deg,#cfcabd 0%,#f4f1e9 38%,#b9b4a8 100%);
  transform:rotateY(72deg);transform-origin:left center}}
.floor{{position:absolute;left:50%;top:900px;width:660px;height:70px;
  transform:translateX(-50%);border-radius:50%;
  background:radial-gradient(ellipse at center, rgba(0,0,0,.85) 0%, transparent 70%);
  filter:blur(14px)}}
.caption{{position:absolute;left:0;right:0;bottom:82px;text-align:center}}
.caption .big{{font-family:Anton,Impact,sans-serif;font-size:38px;
  text-transform:uppercase;letter-spacing:.055em}}
.caption .big i{{font-style:normal;color:{ACCENT}}}
.caption .sub{{font-family:Inter,sans-serif;font-size:15px;letter-spacing:.24em;
  text-transform:uppercase;color:{MUTED};margin-top:18px}}
"""

# The Field Guide's own PDF cover is cream-and-gold, left over from the previous
# site design, and sits wrong beside the three dark covers. We compose a
# replacement here in the current design language — same Anton headline, lime
# accent, stat strip and author block the TTL dossier cover uses — so all four
# products read as one shelf.
FACE_CSS = f"""
body{{width:{FACE_W}px;height:{FACE_H}px;overflow:hidden;padding:64px 62px 54px;
  display:flex;flex-direction:column;
  background:
    radial-gradient(78% 46% at 82% 4%, rgba(191,245,74,.11) 0%, transparent 60%),
    radial-gradient(60% 40% at 6% 96%, rgba(191,245,74,.05) 0%, transparent 62%),
    {BG}}}
.f-top{{display:flex;justify-content:space-between;align-items:baseline}}
.f-eyebrow{{font-family:Inter,sans-serif;font-size:11px;font-weight:600;
  letter-spacing:.2em;text-transform:uppercase;color:{ACCENT}}}
.f-mark{{font-family:Inter,sans-serif;font-size:10px;font-weight:700;
  letter-spacing:.2em;text-transform:uppercase;color:{MUTED}}}
.f-mid{{flex:1;display:flex;flex-direction:column;justify-content:center}}
.f-kicker{{font-family:Fraunces,Georgia,serif;font-style:italic;font-size:22px;
  line-height:1.35;color:{MUTED};margin-bottom:26px;max-width:520px}}
.f-title{{font-family:Anton,Impact,sans-serif;font-size:86px;line-height:.9;
  text-transform:uppercase;letter-spacing:.005em}}
.f-title em{{font-style:normal;color:{ACCENT}}}
.f-rule{{width:88px;height:6px;background:{ACCENT};border-radius:2px;margin:34px 0 30px}}
.f-body{{font-family:Fraunces,Georgia,serif;font-size:21px;line-height:1.5;
  max-width:560px}}
.f-body b{{color:{ACCENT};font-weight:700}}
.f-stats{{display:flex;gap:26px;margin-top:74px}}
.f-stats .s{{flex:1;border-top:2px solid {ACCENT};padding-top:12px}}
.f-stats .n{{font-family:Anton,Impact,sans-serif;font-size:34px;line-height:1}}
.f-stats .l{{font-family:Inter,sans-serif;font-size:9px;font-weight:600;
  letter-spacing:.15em;text-transform:uppercase;color:{MUTED};margin-top:9px;
  line-height:1.5}}
.f-author{{font-family:Fraunces,Georgia,serif;font-size:26px;margin-top:90px}}
.f-cred{{font-family:Inter,sans-serif;font-size:9px;font-weight:600;
  letter-spacing:.18em;text-transform:uppercase;color:{MUTED};margin-top:8px}}
.f-foot{{display:flex;justify-content:space-between;font-family:Inter,sans-serif;
  font-size:9px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;
  color:{MUTED};border-top:1px solid rgba(242,239,232,.14);padding-top:20px}}
"""

FIELD_GUIDE_FACE = (
    f"<meta charset='utf-8'><style>{BASE_CSS}{FACE_CSS}</style>"
    "<div class='f-top'>"
    "<div class='f-eyebrow'>Sector research · 194 listed companies · 2026 edition</div>"
    "<div class='f-mark'>Ganesh S / Power</div></div>"
    "<div class='f-mid'>"
    "<div class='f-kicker'>From the coal pit to the power exchange — the whole value "
    "chain, decoded for the investor.</div>"
    "<div class='f-title'>THE INDIAN<br>POWER SECTOR<br><em>A FIELD GUIDE</em></div>"
    "<div class='f-rule'></div>"
    "<div class='f-body'>India is rewiring its grid, and the sector is a thicket of "
    "194 tickers and 800-page filings. Every link is explained here <b>from the "
    "physics up</b> — then translated into the line items it produces, and the "
    "playbook for valuing it.</div>"
    "<div class='f-stats'>"
    "<div class='s'><div class='n'>419</div><div class='l'>Pages</div></div>"
    "<div class='s'><div class='n'>194</div><div class='l'>Listed companies mapped</div></div>"
    "<div class='s'><div class='n'>22</div><div class='l'>Chapters</div></div>"
    "<div class='s'><div class='n'>162</div><div class='l'>Primary filings read</div></div>"
    "</div>"
    "<div class='f-author'>Ganesh S</div>"
    "<div class='f-cred'>CA Finalist · Passed Level II, CFA Program · iamgani.com</div>"
    "</div>"
    "<div class='f-foot'><span>The Indian Power Sector · 2026 edition</span>"
    "<span>Educational content — not investment advice</span></div>"
)


# The free deck. Until 2026-11 its face was the old hero promo panel, headed
# "THE INDIAN POWER SECTOR" -- the same three words, in the same type, as the
# Field Guide sitting beside it on the products grid, so the two read as one
# product. Renamed "70 Indian Power Stocks, Screened" and given its own face in
# the Field Guide's structure, led by the number and the word "stocks".
DECK_FACE = (
    f"<meta charset='utf-8'><style>{BASE_CSS}{FACE_CSS}"
    ".f-title{font-size:136px}</style>"
    "<div class='f-top'>"
    "<div class='f-eyebrow'>Free · 160+ pages · 2026</div>"
    "<div class='f-mark'>Ganesh S / Power</div></div>"
    "<div class='f-mid'>"
    "<div class='f-kicker'>One month of research, distilled — two pages on every "
    "listed name in India's power chain.</div>"
    "<div class='f-title'>70 INDIAN<br>POWER STOCKS<br><em>SCREENED</em></div>"
    "<div class='f-rule'></div>"
    "<div class='f-body'><b>One Munger–Buffett filter</b>, applied twice — once to "
    "the business, once to the price. The five that pass both, and the sixteen "
    "quality names you probably missed.</div>"
    "<div class='f-stats'>"
    "<div class='s'><div class='n'>70</div><div class='l'>Listed power stocks</div></div>"
    "<div class='s'><div class='n'>2</div><div class='l'>Pages on each</div></div>"
    "<div class='s'><div class='n'>5</div><div class='l'>Pass both filters</div></div>"
    "<div class='s'><div class='n'>16</div><div class='l'>Names you missed</div></div>"
    "</div>"
    "<div class='f-author'>Ganesh S</div>"
    "<div class='f-cred'>CA Finalist · Passed Level II, CFA Program · iamgani.com</div>"
    "</div>"
    "<div class='f-foot'><span>70 Indian Power Stocks, Screened · 2026</span>"
    "<span>Educational content — not investment advice</span></div>"
)

# The same title as the deck page's first carousel slide (4:5), replacing the
# old hero panel. It is also the page's og:image and the thumbnail in the
# site-wide "free deck" slide-in, so all three change together.
DECK_HERO = (
    f"<meta charset='utf-8'><style>{BASE_CSS}"
    f"body{{width:{PANEL_W}px;height:{PANEL_H}px;overflow:hidden;padding:96px 98px 80px;"
    "display:flex;flex-direction:column;"
    f"background:radial-gradient(62% 40% at 94% 0%, rgba(191,245,74,.10) 0%, transparent 62%),{BG}}}"
    ".top{display:flex;justify-content:space-between;align-items:baseline}"
    f".eb{{font-family:Inter,sans-serif;font-size:20px;font-weight:600;letter-spacing:.32em;"
    f"text-transform:uppercase;color:{ACCENT}}}"
    f".mark{{font-family:Anton,Impact,sans-serif;font-size:27px;text-transform:uppercase;color:{INK}}}"
    f".mark b{{font-weight:400;color:{ACCENT}}} .mark i{{font-style:normal;color:{MUTED}}}"
    ".mid{flex:1;display:flex;flex-direction:column;justify-content:center}"
    f".kick{{font-family:Fraunces,Georgia,serif;font-style:italic;font-size:38px;color:{MUTED};"
    "margin-bottom:26px}"
    ".t{font-family:Anton,Impact,sans-serif;font-size:168px;line-height:.9;"
    "text-transform:uppercase;letter-spacing:.005em}"
    f".t em{{font-style:normal;color:{ACCENT}}}"
    f".rule{{width:124px;height:9px;background:{ACCENT};border-radius:2px;margin:52px 0 46px}}"
    f".b{{font-family:Fraunces,Georgia,serif;font-size:40px;line-height:1.42;color:{INK};max-width:1000px}}"
    f".b b{{color:{ACCENT}}}"
    f".btn{{align-self:flex-start;margin-top:64px;background:{ACCENT};color:{BG};"
    "font-family:Inter,sans-serif;font-size:30px;font-weight:600;padding:22px 38px;border-radius:10px}"
    f".foot{{display:flex;justify-content:space-between;border-top:1px solid rgba(242,239,232,.14);"
    f"padding-top:24px;font-family:Inter,sans-serif;font-size:15px;font-weight:600;"
    f"letter-spacing:.16em;text-transform:uppercase;color:{MUTED}}}"
    "</style>"
    "<div class='top'><div class='eb'>Free · 160+ pages</div>"
    "<div class='mark'>Ganesh S <b>/</b> <i>Power</i></div></div>"
    "<div class='mid'>"
    "<div class='kick'>One month of research, distilled —</div>"
    "<div class='t'>70 Indian<br>power stocks<br><em>screened</em></div>"
    "<div class='rule'></div>"
    "<div class='b'><b>Two pages on each.</b> One Munger–Buffett filter. "
    "The five that pass — and the names you missed.</div>"
    "<div class='btn'>Free 160+ page deck ↓</div>"
    "</div>"
    "<div class='foot'><span>70 Indian Power Stocks, Screened</span>"
    "<span>Educational content — not investment advice</span></div>"
)


COVERS = [
    # slug,        face image,                                       caption,                                   sub
    ("deck",         "face_deck.png",
     "160+ PAGES · <i>70 STOCKS</i> · FREE",
     "Two pages on each · iamgani.com"),
    ("ttl",          "face_ttl.png",
     "172 PAGES · <i>1,200+ SOURCES</i> · 4 FILES",
     "Triveni Turbine · deep dive · iamgani.com"),
    ("ttl-preview",  "face_ttl-preview.png",
     "10 PAGES · <i>3 LEAD FINDINGS</i> · FREE",
     "Triveni Turbine · free preview · iamgani.com"),
    ("checklist",    "face_checklist.png",
     "78 PAGES · <i>594 ITEMS</i> · 18-SHEET TRACKER",
     "2026 edition · iamgani.com"),
    ("field-guide",  "face_field-guide.png",
     "419 PAGES · <i>194 COMPANIES</i> · 22 CHAPTERS",
     "2026 edition · iamgani.com"),
]


def prepare_faces() -> None:
    """Extract a flat cover image for each product into the work directory."""
    print("Preparing cover faces…")

    # TTL — page 1 of the full dossier, rendered at print resolution.
    doc = fitz.open(TTL_SRC / "TTL-Complete-Dossier.pdf")
    doc[0].get_pixmap(dpi=200).save(WORK / "face_ttl.png")
    doc.close()

    # TTL free preview — its own cover page. The preview is a real product with
    # its own card in the grid, so it gets a real cover rather than borrowing a
    # promo panel; a flat 16:9 panel beside four 3D books was the one card that
    # broke the shelf.
    doc = fitz.open(SECRETS / "3. TTL" / "TTL-Dossier-Preview - Free.pdf")
    doc[0].get_pixmap(dpi=200).save(WORK / "face_ttl-preview.png")
    doc.close()

    # Checklist — the flat A4 cover (NOT cover-3d.png; we re-render the 3D scene
    # ourselves so all four covers share one perspective and one background).
    shutil.copy(SECRETS / "4. The master investment checklist" / "cover.png",
                WORK / "face_checklist.png")

    # Field Guide — composed here rather than taken from the PDF, so it matches
    # the rest of the shelf. See FACE_CSS above. The flat face is also shipped
    # on its own: field-guide.html's hero shows a flat cover, not the 3D scene.
    shoot(FIELD_GUIDE_FACE, WORK / "face_field-guide.png", FACE_W, FACE_H)
    to_webp(WORK / "face_field-guide.png", WEB / "assets" / "cover-field-guide.webp",
            800, 1131, budget_kb=110)

    # Pitch deck — the source PDF is landscape and would break the grid, so its
    # face is composed here instead. See DECK_FACE above.
    shoot(DECK_FACE, WORK / "face_deck.png", FACE_W, FACE_H)

    for slug, face, _, _ in COVERS:
        print(f"  {face}  {Image.open(WORK / face).size}")


def render_cover(slug: str, face: str, caption: str, sub: str) -> None:
    html = (
        f"<meta charset='utf-8'><style>{BASE_CSS}{COVER_CSS}</style>"
        f"<div class='glow'></div><div class='floor'></div>"
        f"<div class='stage'><div class='book'>"
        f"<img src='{(WORK / face).as_uri()}'></div></div>"
        f"<div class='caption'><div class='big'>{caption}</div>"
        f"<div class='sub'>{sub}</div></div>"
    )
    png = WORK / f"cover_{slug}.png"
    shoot(html, png, COVER_W, COVER_H)
    to_webp(png, COVERS_OUT / f"{slug}-3d.webp", COVER_W, COVER_H, budget_kb=120)


def build_covers() -> None:
    prepare_faces()
    print("Rendering 3D covers…")
    for slug, face, caption, sub in COVERS:
        render_cover(slug, face, caption, sub)


def build_deck() -> None:
    """Only the free deck's art: its 3D cover and its first carousel slide.
    Needs none of the source folders, unlike build_covers()."""
    print("Rendering the deck cover and hero slide…")
    shoot(DECK_FACE, WORK / "face_deck.png", FACE_W, FACE_H)
    render_cover(*next(c for c in COVERS if c[0] == "deck"))
    shoot(DECK_HERO, WORK / "deck_hero.png", PANEL_W, PANEL_H)
    to_webp(WORK / "deck_hero.png", WEB / "assets" / "promo" / "1_hero.webp",
            PANEL_W, PANEL_H, budget_kb=120)


# --------------------------------------------------------------------------
# Promo panels
# --------------------------------------------------------------------------

PANEL_CSS = f"""
body{{width:{PANEL_W}px;height:{PANEL_H}px;overflow:hidden;position:relative;
  padding:82px 86px;display:flex;flex-direction:column;
  background:
    radial-gradient(70% 50% at 78% 8%, rgba(191,245,74,.10) 0%, transparent 62%),
    {BG}}}
.top{{display:flex;justify-content:space-between;align-items:baseline}}
.mark{{font-family:Anton,Impact,sans-serif;font-size:19px;letter-spacing:.06em;
  text-transform:uppercase}}
.mark span{{color:{MUTED}}}
.mid{{flex:1;display:flex;flex-direction:column;justify-content:center;gap:34px}}
.foot{{display:flex;justify-content:space-between;font-family:Inter,sans-serif;
  font-size:14px;letter-spacing:.2em;text-transform:uppercase;color:{MUTED};
  border-top:1px solid rgba(242,239,232,.12);padding-top:26px}}
ul{{list-style:none;display:flex;flex-direction:column;gap:24px}}
li{{display:flex;gap:24px;align-items:flex-start}}
li .num{{font-family:Anton,Impact,sans-serif;font-size:30px;color:{ACCENT};
  min-width:52px;line-height:1.15}}
li .txt{{font-family:Fraunces,Georgia,serif;font-size:26px;line-height:1.42}}
li .txt b{{font-family:Inter,sans-serif;font-weight:700;font-size:23px;
  letter-spacing:.02em;display:block;margin-bottom:7px;color:{INK}}}
li .txt i{{font-style:normal;color:{MUTED}}}
.shot{{flex:1;min-height:0;display:grid;place-items:center}}
.shot img{{max-width:100%;max-height:100%;border-radius:4px;
  box-shadow:0 30px 70px rgba(0,0,0,.7)}}
.quote{{font-family:Fraunces,Georgia,serif;font-style:italic;font-size:33px;
  line-height:1.42;border-left:5px solid {ACCENT};padding-left:32px;color:{INK}}}
"""


def panel_html(p: dict, mark: str) -> str:
    """Render one promo panel. Blocks are optional and stack in a fixed order."""
    mid = []
    if p.get("kicker"):
        mid.append(f"<div class='kicker'>{p['kicker']}</div>")
    if p.get("title"):
        mid.append(f"<h1 style=\"font-size:{p.get('size', 104)}px\">{p['title']}</h1>")
    if p.get("rule", True) and p.get("title"):
        mid.append("<div class='rule'></div>")
    if p.get("body"):
        mid.append(f"<div class='body'>{p['body']}</div>")
    if p.get("quote"):
        mid.append(f"<div class='quote'>{p['quote']}</div>")
    if p.get("items"):
        rows = "".join(
            f"<li><div class='num'>{n}</div><div class='txt'>{t}</div></li>"
            for n, t in p["items"]
        )
        mid.append(f"<ul>{rows}</ul>")
    if p.get("shot"):
        mid.append(f"<div class='shot'><img src='{Path(p['shot']).as_uri()}'></div>")
    if p.get("stats"):
        cells = "".join(
            f"<div class='stat'><div class='n'>{n}</div><div class='l'>{l}</div></div>"
            for n, l in p["stats"]
        )
        mid.append(f"<div class='stats'>{cells}</div>")

    return (
        f"<meta charset='utf-8'><style>{BASE_CSS}{PANEL_CSS}</style>"
        f"<div class='top'><div class='eyebrow'>{p['eyebrow']}</div>"
        f"<div class='mark'>GANESH S <span>/ {mark}</span></div></div>"
        f"<div class='mid'>{''.join(mid)}</div>"
        f"<div class='foot'><span>iamgani.com</span><span>{p['foot']}</span></div>"
    )


def page_shot(pdf: Path, page: int, out: Path, dpi: int = 150) -> Path:
    doc = fitz.open(pdf)
    doc[page].get_pixmap(dpi=dpi).save(out)
    doc.close()
    return out


def build_panels() -> None:
    print("Rendering promo panels…")

    ttl_pdf = TTL_SRC / "TTL-Complete-Dossier.pdf"
    rc_pdf = TTL_SRC / "TTL-Management-Report-Card.pdf"

    ttl_panels = [
        dict(eyebrow="TRIVENI TURBINE · <b>NSE: TRITURBINE</b>", foot="Deep dive · 2026",
             kicker="Everything Buffett and Munger would want to know before buying this business —",
             title="ONE COMPANY.<br>FOURTEEN<br><em>LEAD FINDINGS.</em>",
             body="Months of primary research, synthesised into one dossier you can "
                  "actually finish — and then act on.",
             stats=[("1,200+", "Primary sources read"), ("172", "Pages in the dossier"),
                    ("30", "Verified source defects"), ("4", "Files in the kit")]),
        dict(eyebrow="WHAT YOU GET", foot="Four files · one company",
             title="THE <em>FULL KIT</em>", size=110,
             items=[("01", "<b>The Complete Dossier — 172 pages</b>"
                           "<i>The business, the value chain, the unit economics, the moat, "
                           "the forensics and the valuation, in the order the questions have "
                           "to be asked.</i>"),
                    ("02", "<b>Management Report Card — 21 pages</b>"
                           "<i>Capital allocation and governance graded against what they "
                           "actually said they would do, year by year.</i>"),
                    ("03", "<b>Financial Model — .xlsx + interactive .xlsm</b>"
                           "<i>Every assumption exposed and switchable. Not a black box.</i>"),
                    ("04", "<b>Answered Checklist — 24 pages</b>"
                           "<i>The company-specific checklist, answered with the evidence "
                           "and the page it came from.</i>")]),
        dict(eyebrow="A REAL PAGE", foot="Not a sample — the actual dossier",
             title="NO HAND-<br>WAVING.", size=100,
             body="Every claim carries the document it came from. Where the primary source "
                  "was wrong, <b>the defect is named and logged</b> rather than quietly dropped.",
             shot=page_shot(ttl_pdf, 25, WORK / "ttl_page.png")),
        dict(eyebrow="MANAGEMENT REPORT CARD", foot="21 pages · graded",
             title="GRADED ON<br>WHAT THEY<br><em>ACTUALLY DID.</em>", size=94,
             body="Promises made to shareholders, tracked against outcomes. Capital "
                  "allocation, incentives, related-party behaviour and disclosure quality.",
             shot=page_shot(rc_pdf, 3, WORK / "ttl_rc.png")),
        dict(eyebrow="THE NUMBERS", foot="FY2010–FY2026",
             title="A BUSINESS THAT<br>STOPPED<br><em>CONVERTING.</em>", size=92,
             body="The turbine business was demerged into a listed shell in FY2011 and "
                  "reported a loss. Fifteen years later it earns <b>34.7% on capital and "
                  "carries no borrowings at all</b> — and in the last two years its cash "
                  "stopped following its profit.",
             stats=[("34.7%", "RoCE, FY2026 consolidated"), ("52.5×", "Trailing P/E"),
                    ("0.32", "Cash per rupee of FY2026 profit"), ("43.4%", "Export unit-value gradient")]),
        dict(eyebrow="WHO IT'S FOR", foot="₹399 · instant download",
             title="SKIP THE<br><em>SIX WEEKS.</em>", size=112,
             quote="You could read 1,200 primary documents yourself. This is what they say, "
                   "in the order that matters, with the thirty places the record contradicts "
                   "itself marked in the margin.",
             body="Start free: the 10-page preview gives away three of the fourteen lead "
                  "findings in full, and reaches no verdict."),
    ]

    fg_panels = [
        dict(eyebrow="THE INDIAN POWER SECTOR · <b>FIELD GUIDE</b>", foot="2026 edition",
             kicker="From the coal pit to the power exchange —",
             title="THE WHOLE<br>VALUE CHAIN,<br><em>DECODED.</em>",
             body="A first-principles field guide to the entire Indian electricity value "
                  "chain, written for a fundamental investor with no prior energy background.",
             # 46 deep-dive names is the figure on the book's own cover page.
             stats=[("419", "Pages"), ("194", "Listed companies mapped"),
                    ("22", "Chapters"), ("46", "Deep-dive names")]),
        dict(eyebrow="WHAT'S INSIDE", foot="22 chapters",
             title="THE <em>WHOLE</em> CHAIN", size=104,
             items=[("01", "<b>Generation, transmission, distribution</b>"
                           "<i>How electricity actually gets made, moved and sold in India — "
                           "and where the money stops along the way.</i>"),
                    ("02", "<b>Storage, trading and the exchanges</b>"
                           "<i>IEX, merchant power, and why the marginal unit sets the price.</i>"),
                    ("03", "<b>Equipment makers and financiers</b>"
                           "<i>The businesses that sell into the build-out, and the ones "
                           "that fund it.</i>"),
                    ("04", "<b>Every term defined from the physics up</b>"
                           "<i>No prior energy background assumed. Each business model "
                           "explained from what is physically happening.</i>")]),
        dict(eyebrow="THE DATASET", foot="Classified & mapped",
             title="194 COMPANIES,<br><em>PLACED.</em>", size=100,
             body="Every listed name in the sector, classified by where it sits in the "
                  "chain — so you can see <b>who competes with whom</b> before you value "
                  "any of them.",
             shot=str(WEB / "assets" / "sample_table.jpg")),
        dict(eyebrow="A REAL PAGE", foot="Not a mock-up",
             title="BUILT FROM<br>THE <em>PHYSICS</em><br>UP.", size=98,
             body="Every business model is explained from what is physically happening, "
                  "then translated into the line items it produces.",
             shot=str(WEB / "assets" / "sample_physics.jpg")),
        dict(eyebrow="WHO IT'S FOR", foot="₹399 · instant download",
             title="THE MAP<br>BEFORE THE<br><em>TERRITORY.</em>", size=104,
             quote="Every listed way to invest in it is mapped, and a clear playbook for "
                   "how to value each.",
             body="For the investor who has decided Indian power matters and does not want "
                  "to spend a year working out why."),
    ]

    for i, p in enumerate(ttl_panels, 1):
        png = WORK / f"ttl_panel_{i}.png"
        shoot(panel_html(p, "TRIVENI"), png, PANEL_W, PANEL_H)
        to_webp(png, PROMO_TTL_OUT / f"{i}.webp", PANEL_W, PANEL_H, budget_kb=180)

    for i, p in enumerate(fg_panels, 1):
        png = WORK / f"fg_panel_{i}.png"
        shoot(panel_html(p, "POWER"), png, PANEL_W, PANEL_H)
        to_webp(png, PROMO_FG_OUT / f"{i}.webp", PANEL_W, PANEL_H, budget_kb=180)


def build_checklist_promo() -> None:
    """The checklist's eight promo panels were designed by hand; these only need
    optimising, not regenerating. Same treatment the pitch deck's five got."""
    print("Optimising checklist promo panels…")
    src = SECRETS / "4. The master investment checklist" / "promo"
    for i, png in enumerate(sorted(src.glob("*.png")), 1):
        to_webp(png, WEB / "assets" / "promo-checklist" / f"{i}.webp",
                PANEL_W, PANEL_H, budget_kb=180)


# --------------------------------------------------------------------------
# Link-preview cards (og:image), 1200x630
# --------------------------------------------------------------------------
# LinkedIn, X and WhatsApp want an absolute URL to a 1200x630 JPEG or PNG
# (several of them still ignore WebP), so these are JPEGs. One template; each
# page gets an eyebrow, a title, a line under it and, for a product, its cover.

OG_OUT = WEB / "assets" / "og"
OG_W, OG_H = 1200, 630
BYLINE = "Ganesh S · Passed CFA Level II · CA Final (May 2027)"

OG_PAGES = [
    # slug          eyebrow                     title                                         line under it                                                        cover (assets/covers/…)
    ("home",        "Equity research · Bengaluru", None, "Company deep dives, event-driven backtests and the AI tools that run them, built from primary filings.", None),
    ("hire",        "Hiring for equity research?", "Everything you need, in 60 seconds.", "2-page research samples, and when I can join.", None),
    ("work",        "Work",                       "Research that goes to the source.",       "Nine projects: company deep dives, sector studies, event-driven backtests and research tools.", None),
    ("about",       "About",                      "The person behind the analysis.",          "Passed CFA Level II · CA Final, May 2027 · three years inside six businesses' books.", None),
    ("contact",     "Contact",                    "Let's talk.",                              "Hiring for research, or a question about a study? I reply within 24 hours.", None),
    ("experience",  "Professional record",        "Three years in the books.",                "CA articleship at K C Mehta & Co LLP, Bengaluru, March 2023 to March 2026.", None),
    ("products",    "Research library",           "Studies and tools for serious investors.", "Built from primary filings. Start with a free study.", "buybacks-3d.webp"),
    ("blog",        "Writing",                    "From the Substack.",                       "Value investing, India's power sector, special situations and new listings.", None),
    ("youtube",     "YouTube",                    "Video breakdowns, from the filings.",      "India's energy sector and how to read a company, on video.", None),
    ("policies",    "Policies",                   "Terms, privacy and refunds.",              "How purchases, downloads and your data are handled on iamgani.com.", None),
    ("library",     "Purchase library",           "Lost a download?",                         "Every file you bought or downloaded, sent to your inbox again.", None),
    ("buybacks",    "Research report + data",     "Indian Buybacks Decoded",                  "606 buybacks, 2005 to 2026, read off 2,337 SEBI filings and backtested trade by trade.", "buybacks-3d.webp"),
    ("special-situations", "Playbook + scanner bot", "Special Situations: Playbook & Scanner", "Fourteen deal types, priced after brokerage, STT and your tax slab.", "special-situations-3d.webp"),
    ("ttl",         "Free report kit · 4 files",  "Triveni Turbine: a company deep dive",     "1,200+ primary sources, a 172-page dossier, a working model.", "ttl-3d.webp"),
    ("field-guide", "Book + dataset · 2026",      "The Indian Power Sector: A Value Investor's Field Guide", "419 pages and 194 companies across India's power value chain.", "field-guide-3d.webp"),
    ("epc",         "Book + data · 495 pages",    "Solar, Wind & BESS EPC Decoded",           "How renewable EPC works, from first principles to valuing a listed contractor.", "epc-3d.webp"),
    ("td",          "Report + map · 339 pages",   "Transmission, Distribution & Transformers Explained", "Every machine on India's grid: what it does, what it's made of, who makes it.", "td-3d.webp"),
    ("power-map",   "Map · PDF + Excel",          "The Indian Power Sector, Mapped",          "572 listed companies in 58 segments, from the coal seam to your meter.", "power-map-3d.webp"),
    ("deck",        "Free · 160+ pages",          "70 Indian Power Stocks, Screened",         "Two pages on each, through one Munger–Buffett filter.", "deck-3d.webp"),
    ("checklist",   "Framework · 594 questions",  "The Master Investment Checklist",          "Thirteen parts, in the order they have to be asked.", "checklist-3d.webp"),
    ("ipo-bot",     "Automated research",         "Auto IPO Analyser Bot",                    "Every new Indian IPO, read and re-added before breakfast.", "ipo-bot-3d.webp"),
    ("fin-model",   "Free AI skill",              "Interactive Excel Model Generator",        "A prompt in, a live 8-sheet valuation workbook out.", "fin-model-3d.webp"),
    ("html-to-mp4", "Free · Windows",             "HTML to MP4 Studio",                       "Render HTML animations to frame-perfect video.", "html-to-mp4-3d.webp"),
    ("transcriber", "Windows app · offline",      "Offline Transcriber",                      "Speech to text on your own laptop, with speakers told apart.", "transcriber-3d.webp"),
    ("any2md",      "Windows app · offline",      "Any2MD Markdown Converter",                "Any file, site or folder to clean Markdown, offline.", "any2md-3d.webp"),
]

# One card per case study (/work/<slug>), from the same data as the pages.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import case_study_data as _cs  # noqa: E402
OG_PAGES += [("cs-" + c["slug"], "Case study · " + c["type_label"], c["title"], c["card_f"], c["cover"])
             for c in _cs.STUDIES]

OG_CSS = BASE_CSS + f"""
html,body{{width:{OG_W}px;height:{OG_H}px;overflow:hidden}}
.og{{position:relative;width:{OG_W}px;height:{OG_H}px;padding:64px 72px 56px;
  display:flex;flex-direction:column;background:{BG}}}
.og::after{{content:"";position:absolute;inset:0;border:1px solid rgba(242,239,232,.10)}}
.rings{{position:absolute;right:-140px;top:50%;width:640px;height:640px;transform:translateY(-50%);opacity:.32}}
.ey{{font-family:Inter,sans-serif;font-size:20px;font-weight:600;letter-spacing:.16em;
  text-transform:uppercase;color:#B9B5AA;display:flex;align-items:center;gap:14px}}
.ey i{{width:11px;height:11px;border-radius:50%;background:{ACCENT};display:block}}
.t{{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:66px;line-height:1.04;
  letter-spacing:-.015em;margin-top:34px;max-width:var(--tw)}}
.wm{{font-family:Anton,Impact,sans-serif;font-size:170px;line-height:.86;margin-top:30px;
  text-transform:uppercase;letter-spacing:.004em}}
.wm b{{color:{ACCENT};font-weight:400}}
.s{{font-family:Inter,sans-serif;font-size:27px;line-height:1.45;color:#B9B5AA;margin-top:26px;max-width:var(--tw)}}
.foot{{margin-top:auto;display:flex;align-items:center;gap:22px;
  font-family:Inter,sans-serif;font-size:19px;color:#B9B5AA;max-width:var(--tw)}}
.foot b{{color:{ACCENT};font-weight:600;letter-spacing:.02em}}
/* The 3D covers are whole scenes with their own backdrop, so the card shows
   one whole, full-height, against the right edge, its left side feathered
   into the background so no box edge shows. The text column never reaches it. */
.cover{{position:absolute;right:0;top:0;height:{OG_H}px;width:auto;
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 24%);
  mask-image:linear-gradient(to right,transparent 0,#000 24%)}}
.og.has-cover .foot{{flex-direction:column;align-items:flex-start;gap:6px}}
"""

RINGS_SVG = (
    '<svg class="rings" viewBox="0 0 400 400" fill="none" stroke="#BFF54A">'
    '<circle cx="200" cy="200" r="58" stroke-width="9"/>'
    '<circle cx="200" cy="200" r="103" stroke-width="9" stroke-dasharray="5 30"/>'
    '<circle cx="200" cy="200" r="148" stroke-width="9"/>'
    '<circle cx="200" cy="200" r="193" stroke-width="9" stroke-dasharray="3 40"/></svg>'
)


def og_html(eyebrow, title, sub, cover):
    tw = "600px" if cover else "900px"
    art = (f'<img class="cover" src="{(COVERS_OUT / cover).as_uri()}">' if cover else RINGS_SVG)
    head = (f'<p class="t">{title}</p>' if title else
            '<p class="wm">Ganesh S<b>.</b></p>')
    return (f"<!doctype html><html><head><meta charset='utf-8'><style>{OG_CSS}</style></head>"
            f"<body><div class='og{' has-cover' if cover else ''}' style='--tw:{tw}'>{art}"
            f"<p class='ey'><i></i>{eyebrow}</p>{head}<p class='s'>{sub}</p>"
            f"<p class='foot'><b>iamgani.com</b><span>{BYLINE}</span></p></div></body></html>")


def build_og(only=None) -> None:
    OG_OUT.mkdir(parents=True, exist_ok=True)
    for slug, eyebrow, title, sub, cover in OG_PAGES:
        if only and slug not in only:
            continue
        png = WORK / f"og-{slug}.png"
        shoot(og_html(eyebrow, title, sub, cover), png, OG_W, OG_H, scale=2)
        dest = OG_OUT / f"{slug}.jpg"
        im = Image.open(png).convert("RGB").resize((OG_W, OG_H), Image.LANCZOS)
        im.save(dest, "JPEG", quality=86, optimize=True, progressive=True)
        print(f"  {dest.relative_to(WEB)}  {dest.stat().st_size / 1024:6.1f} KB")


# --------------------------------------------------------------------------
# Icons: favicon.ico (16/32/48) and the 180px apple-touch-icon, from the SVG
# --------------------------------------------------------------------------

def build_icons() -> None:
    # Square corners for the raster copies: iOS rounds the touch icon itself,
    # and a 16px tab icon reads better filled to the edge.
    svg = (WEB / "assets" / "favicon.svg").read_text(encoding="utf-8").replace('rx="14"', 'rx="0"')
    page = (f"<!doctype html><html><head><style>html,body{{margin:0;background:{BG}}}"
            f"svg{{display:block;width:512px;height:512px}}</style></head><body>{svg}</body></html>")
    png = WORK / "icon-512.png"
    shoot(page, png, 512, 512, scale=1)
    im = Image.open(png).convert("RGBA")
    im.resize((180, 180), Image.LANCZOS).convert("RGB").save(WEB / "apple-touch-icon.png", "PNG", optimize=True)
    im.resize((192, 192), Image.LANCZOS).save(WEB / "assets" / "icon-192.png", "PNG", optimize=True)
    im.save(WEB / "assets" / "icon-512.png", "PNG", optimize=True)
    im.save(WEB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    for f in ("apple-touch-icon.png", "favicon.ico", "assets/icon-192.png", "assets/icon-512.png"):
        print(f"  {f}  {(WEB / f).stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what == "og":
        build_og(sys.argv[2:] or None)
    if what == "icons":
        build_icons()
    if what == "deck":
        build_deck()
    if what in ("checklist", "all"):
        build_checklist_promo()
    if what in ("covers", "all"):
        build_covers()
    if what in ("panels", "all"):
        build_panels()
    print("Done.")
