#!/usr/bin/env python3
"""
Stamp the shared product-page sections (spec S-4) into each paid product page.

Two blocks per page, each between marker comments, so re-running replaces
them and touches nothing else:

  product-kit:fit   "Is it for you?" -- just before the pricing section, where
                    somebody deciding whether to read the prices is standing.
  product-kit:more  Questions (FAQ), the author line with the edition date,
                    "More from the library", and the sticky buy bar -- just
                    before the page's own cross-sell (or its reviews).

Everything here is static HTML, so it is in the page a crawler or a reader
without JavaScript gets. Two pieces are finished by js/main.js:
  [data-related]  the related-product cards, drawn from PRODUCTS
  [data-buy-bar]  shows the bar once the hero has scrolled away, hides it
                  while the prices are on screen, and prices it in ₹ or $

THE RULES FOR THE COPY BELOW
  Every claim is taken from the product's own page or from /policies. The
  refund answer is the policy, not a softer paraphrase of it: sales are final.
  No prices in the copy (the page's ₹/$ handling owns those), no return
  figures for the buyback study, no "Chartered Accountant".

Usage:  python tools/build-product-kit.py          write every page
        python tools/build-product-kit.py --check  exit 1 if any page is stale
"""

import html
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "Website"

# ---- shared answers ---------------------------------------------------------

DELIVERY = ("How do I get it after paying?",
            "The download link appears on screen the moment your payment goes "
            "through, and the same link is emailed to you. If you ever lose it, "
            '<a href="/my-library">your library</a> re-sends every file you '
            "bought to the email you paid with.")
PAYMENT = ("Which payment methods work?",
           "In India: UPI, debit and credit cards, and netbanking, in rupees. "
           "Outside India: international cards and PayPal, charged in US dollars.")
REFUND = ("Can I get a refund?",
          "Sales are final, because the files are delivered the moment you pay. "
          "If a download fails or a file is faulty, send me a message through the "
          '<a href="/contact">contact form</a> and you will get a '
          "working copy; if you are ever charged twice, the duplicate is refunded "
          "in full, usually within 5–7 working days. The full terms are on the "
          '<a href="/policies#refund">policies page</a>.')
ADVICE = ("Is this investment advice?",
          "No. It is educational research to help you form your own view, not a "
          "recommendation to buy or sell any security. For advice on your own "
          "situation, consult a SEBI-registered adviser.")

# ---- the pages --------------------------------------------------------------
# bar: (short name, cart id, "from" price?, CTA). A CTA of None sends the
# button to the pricing section; a (data-buy, data-buy-name) pair makes it a
# buy button for a one-tier product.

PAGES = {
    "special-situations.html": dict(
        offers="offers",
        fit_yes=["You want to price buybacks, open offers and delistings yourself",
                 "You want brokerage, STT and tax worked in full before you act",
                 "You would like every live deal found and priced for you each morning (the Scanner tier)"],
        fit_no=["You want tips, or a list of stocks to buy",
                "You need the scanner on a Mac: it runs on Windows 10 or 11"],
        faq=[("What exactly do I get?",
              "The Playbook is twenty-two chapters and two worksheets, cost-and-tax "
              "and sizing. The Scanner is a Windows app that sweeps the NSE and the "
              "BSE every morning and sends the priced board to your Telegram, with "
              "full reports as PDF and Markdown on the ones you tick. Both is the "
              "two together."),
             ("Do I need a paid AI subscription for the scanner?",
              "No. It runs on free models through opencode by default, so the daily "
              "scan costs nothing. Claude, OpenAI and Google models also work if you "
              "have them."),
             ("What does the scanner need to run?",
              "A Windows 10 or 11 PC and about thirty minutes to set up, once. A "
              "guided installer and a setup guide written for someone who has never "
              "opened a terminal take you through it, and a self-test proves the "
              "install works before you rely on it."),
             ADVICE, DELIVERY, REFUND],
        author="Written and built by Ganesh S",
        edition="2026 Edition · released September 2026",
        related=["buybacks", "ipo-bot", "field-guide"],
        bar=("Special Situations", "sss-playbook", True, None),
    ),
    "indian-buybacks.html": dict(
        offers="offers",
        fit_yes=["You tender shares in buybacks, or want to start",
                 "You would rather see every buyback since 2005 than a handful of anecdotes",
                 "You want the data behind every chart, to test your own ideas (the Data Edition)"],
        fit_no=["You want a list of buybacks to buy into",
                'You want the other thirteen kinds of deal as well: that is <a href="/special-situations">Special Situations</a>'],
        faq=[("What is the difference between the Report and the Data Edition?",
              "The Report is the 94-page study: tender buybacks, open-market "
              "buybacks, the seven-step playbook, two one-page checklists, the "
              "glossary and the full methods. The Data Edition adds two interactive "
              "dashboards, two study workbooks of 29 sheets each, two clean datasets "
              "with one row per buyback, and every trade behind every chart."),
             ("Can I read some of it first?",
              "Yes. The free sample on this page has the full contents, the glossary "
              "and three sections of the report, including how a tender buyback "
              "actually pays you."),
             ("Does it tell me which buyback to tender in?",
              "No. It shows how acceptance and pricing have actually behaved since "
              "2005, and gives you a seven-step playbook to work through the next one "
              "yourself. It is educational research, not a recommendation to buy or "
              "sell any security."),
             DELIVERY, REFUND],
        author="Written by Ganesh S",
        edition="Edition 1 · September 2026",
        related=["checklist", "ipo-bot", "field-guide"],
        bar=("Indian Buybacks Decoded", "buybacks", True, None),
    ),
    "renewable-epc.html": dict(
        offers="offers",
        fit_yes=["You invest in or follow Indian solar, wind or battery storage",
                 "You want to know how an EPC contractor wins, builds and gets paid, from first principles",
                 "You value companies and want the DataBook and the model (Book + Data)"],
        fit_no=["You want a two-page summary: this is 495 pages",
                "You want stock tips"],
        faq=[("Book, or Book + Data?",
              "The Book is the 495-page PDF: 29 chapters in five parts, nine "
              "appendices, a 539-term glossary and a directory of 44 more companies. "
              "Book + Data adds the Excel DataBook, 50 sheets and 6,528 rows each with "
              "its source and page, and a 13-sheet Excel valuation model for an EPC "
              "company with four cases: bear, base, bull and stress."),
             ("Do I need to know the industry already?",
              "No. It starts from first principles: Chapter 1 follows one real plant "
              "from tender to tariff, every party and every rupee."),
             ("Can I read some of it first?",
              "Yes. The free sample has Chapter 1 in full, a section of Chapter 26 "
              "and what the full book holds, part by part."),
             ADVICE, DELIVERY, REFUND],
        author="Written by Ganesh S",
        edition="Book 1 of 3 · November 2026",
        related=["td", "field-guide", "power-map"],
        bar=("EPC Decoded", "epc", True, None),
    ),
    "transmission-distribution.html": dict(
        offers="offers",
        fit_yes=["You follow transformer, cable, tower, switchgear or meter companies and want to know what they really make",
                 "You have no engineering background and want it explained from the start",
                 "You want to know which part is hard to make, and which one anybody can"],
        fit_no=["You want stock tips or price targets",
                "You are an engineer who needs design standards: this is written for investors"],
        faq=[("Report, map, or both?",
              "The report is the reading: 339 pages on what every machine on the grid "
              "does, what it is made of, how it fails and who makes it. The map is the "
              "reference: 193 listed companies against 17 product categories, as a "
              "52-page PDF and a 14-sheet Excel workbook. Both together cost less than "
              "buying them one by one. If you add the two separately, the cart turns "
              "them into the Both price by itself."),
             ("Do I need to know engineering?",
              "No. Chapter 1 starts at what a volt is, and every term is explained "
              "before it is used."),
             ("Can I read some of it first?",
              "Yes. Chapter 10, “The last mile”, is free in full: 32 pages with the "
              "contents and the disclaimer. It is the part of the grid you can see "
              "from your window, so it is the easiest place to start."),
             ("How is this different from The Indian Power Sector, Mapped?",
              "That map covers the whole chain, 572 companies from coal to your "
              "meter. This one covers only the grid, 193 companies, and goes deeper: "
              "it ticks every product line each company really has."),
             ADVICE, DELIVERY, REFUND],
        author="Written by Ganesh S",
        edition="2026 Edition · December 2026",
        related=["power-map", "epc", "field-guide"],
        bar=("The T&amp;D report", "td", False, None),
    ),
    "power-sector-map.html": dict(
        offers="offers",
        fit_yes=["You want to see every listed power and energy company in one place, sorted",
                 "You start from a theme, say cables or smart meters, and want the full list of names",
                 "You like to filter and sort in Excel"],
        fit_no=["You want deep research on one company: this is one line on each of 572",
                "You want a buy list: the screens are filters, not recommendations"],
        faq=[("What do I get?",
              "Two files in one download: a 103-page PDF and a 19-sheet Excel "
              "workbook. The same 572 companies are in both."),
             ("How fresh are the numbers?",
              "They are from Screener.in on 11 December 2026. Prices and ratios move "
              "every day, so check any number you plan to use. Which segment a "
              "company sits in changes far more slowly, and that is the point of the "
              "map."),
             ("How is this different from the Field Guide?",
              "The Field Guide is a 419-page book that explains how the sector works, "
              "with a map of 194 companies. This is the wider list: 572 companies, "
              "including the suppliers one step away, with a line and the numbers on "
              "each."),
             ("Does the Excel work on a Mac or in Google Sheets?",
              "It is a plain .xlsx file with no macros, so it opens in Excel on "
              "Windows and Mac, and in Google Sheets."),
             ADVICE, DELIVERY, REFUND],
        author="Made by Ganesh S",
        edition="Data as of 11 December 2026",
        related=["td", "field-guide", "epc"],
        bar=("The Indian Power Sector, Mapped", "power-map", False, ("power-map", "The Indian Power Sector, Mapped (PDF + Excel)")),
    ),
    "checklist.html": dict(
        offers="offers",
        fit_yes=["You buy individual companies and hold them for years",
                 "You want a fixed order to work through a business, so nothing gets skipped",
                 "You would like the source-hunting done for you (the AI Skill tier)"],
        fit_no=["You want a stock screen or a list of names",
                "You want a quick score: it is 594 questions, and that is the point"],
        faq=[("What formats does it come in?",
              "The 78-page PDF, the same document as an editable DOCX, and the "
              "18-sheet Excel tracker for working through it, with three appendices: "
              "the rapid kill sequence, the red-flag registry and the sources."),
             ("What does the AI skill do?",
              "The Study Material Collector hunts down the sources needed to answer "
              "the 594 items. It maps every item to the source types that can answer "
              "it, and returns a verified research library with an honest list of "
              "what it could not find. It is written for Claude Code, where it "
              "installs as a skill folder, but the instructions are plain text and "
              "work pasted into any capable assistant. A how-to guide for "
              "non-developers is included."),
             ("Can I read some of it first?",
              "Yes. The free sample has the introduction, and Part 0 (the gate) and "
              "Part I (the industry) in full."),
             DELIVERY, REFUND],
        author="Written by Ganesh S",
        edition="2026 Edition · released August 2026",
        related=["fin-model", "field-guide", "sss"],
        bar=("The Master Investment Checklist", "checklist", True, None),
    ),
    "ipo-bot.html": dict(
        offers="offers",
        fit_yes=["You look at Indian IPOs and want the offer document read before you decide",
                 "You would like new filings found every morning without checking three websites",
                 "You want every figure traced back to a page in the filing"],
        fit_no=["You use a Mac: it runs on Windows 10 or 11",
                "You want it in the cloud: it runs on your own PC"],
        faq=[("How do I choose which IPOs to analyse?",
              "Every morning the day's new filings arrive as one Telegram message, "
              "with the price band and dates. Tick the ones you want on your phone, "
              "and each report comes back in the same chat."),
             ("What comes back for each IPO?",
              "A full research note as PDF and Markdown: a ten-point scorecard with "
              "reasons, ranked red flags, valuation multiples computed rather than "
              "guessed, and a 39-statement reconciliation of the filing."),
             ("Do I need a paid AI subscription?",
              "No. It runs on free AI by default: there is no subscription of any "
              "kind."),
             ("What does it need to run?",
              "A Windows 10 or 11 PC and about thirty minutes to set up, once, with a "
              "guided installer, a setup guide for non-technical users and twenty "
              "self-tests."),
             DELIVERY, REFUND],
        author="Built by Ganesh S",
        edition="Released September 2026",
        related=["any2md", "checklist", "transcriber"],
        bar=("Auto IPO Analyser", "ipo-bot", False, ("ipo-bot", "Auto IPO Analyser Bot")),
    ),
    "transcriber.html": dict(
        offers="offers",
        fit_yes=["You record interviews, calls, lectures or podcasts you would rather not upload",
                 "You transcribe long recordings and are tired of paying by the minute",
                 "You need subtitles (SRT, VTT) or speaker-separated text"],
        fit_no=["You use a Mac: it runs on Windows 10 or 11",
                "Your recordings are not in English: the bundled models are English"],
        faq=[("Does anything get uploaded?",
              "No. It runs entirely on your laptop's own CPU, with three English "
              "models bundled inside it, so a recording never leaves the machine."),
             ("Is there a limit on hours?",
              "No. It is a one-time purchase: unlimited hours, and no per-minute cost."),
             ("Which formats can it export?",
              "Eight: plain text, timestamps, SRT, VTT, CSV, karaoke, speaker "
              "paragraphs and JSON. Re-exporting uses the saved word timings, so you "
              "never transcribe the same file twice."),
             ("What does it need?",
              "Windows 10 or 11. Unzip it and double-click: there are no install steps."),
             DELIVERY, REFUND],
        author="Built by Ganesh S",
        edition="Released September 2026",
        related=["ipo-bot", "html-to-mp4", "fin-model"],
        bar=("Offline Transcriber", "transcriber", False, ("transcriber", "Offline Transcriber")),
    ),
    "markdown-converter.html": dict(
        offers="offers",
        fit_yes=["You feed documents to an AI and want cleaner text for fewer tokens",
                 "You need whole folders converted, with the same structure",
                 "Your documents must not leave your PC"],
        fit_no=["You use a Mac: it runs on Windows 10 or 11"],
        faq=[("Why Markdown?",
              "Because an AI reads it for far fewer tokens: a 571-page prospectus "
              "costs 3.7× fewer tokens to read as Markdown."),
             ("What can it convert?",
              "Twelve families of input, from PDF, Word, Excel and PowerPoint to EPUB, "
              "images (with OCR), CSV and JSON, source code and saved web pages, plus "
              "web links, fifty at a time."),
             ("Does anything get uploaded?",
              "No. Documents never leave the PC and the OCR runs locally too. There "
              "is no account, no telemetry and no expiry."),
             ("What does it need?",
              "Windows 10 or 11 and about 600 MB on disk. Unzip and double-click: no "
              "Python, no internet, no model to download."),
             DELIVERY, REFUND],
        author="Built by Ganesh S",
        edition="Released September 2026",
        related=["ipo-bot", "fin-model", "checklist"],
        bar=("Any2MD", "any2md", False, ("any2md", "Any2MD — Markdown Converter")),
    ),
    # The Field Guide already has its own "Frequently asked" section, so it
    # takes everything except the questions.
    "field-guide.html": dict(
        offers="pricing",
        fit_yes=["You invest in Indian power, or want to, with no energy background",
                 "You want the whole value chain mapped: all 194 listed companies",
                 "You would rather read the filings than the headlines"],
        fit_no=["You want stock tips or a ranked buy list",
                "You need figures newer than early 2026: verify before acting"],
        faq=None,
        author="Written by Ganesh S",
        edition="2026 Edition · data current to early 2026",
        related=["td", "epc", "power-map"],
        bar=("The Field Guide", "book", True, None),
    ),
}

# ---- rendering --------------------------------------------------------------

TICK = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" '
        'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.2 4.2L19 7"/></svg>')
CROSS = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" '
         'stroke-width="2.4" stroke-linecap="round" d="M7 7l10 10M17 7L7 17"/></svg>')


def fit_block(p):
    yes = "\n".join(f"            <li>{TICK}<span>{t}</span></li>" for t in p["fit_yes"])
    no = "\n".join(f"            <li>{CROSS}<span>{t}</span></li>" for t in p["fit_no"])
    return f"""    <section class="section--tight container" aria-labelledby="pk-fit-h">
      <div class="section-head fade-up">
        <h2 id="pk-fit-h">Is it for you?</h2>
      </div>
      <div class="pk-fit fade-up">
        <div class="pk-fit-col pk-fit-col--yes">
          <h3>For you if</h3>
          <ul>
{yes}
          </ul>
        </div>
        <div class="pk-fit-col pk-fit-col--no">
          <h3>Not for you if</h3>
          <ul>
{no}
          </ul>
        </div>
      </div>
    </section>
"""


def more_block(p):
    out = []
    if p["faq"]:
        items = "\n".join(
            f'        <details class="faq-item"><summary>{q}</summary><div class="faq-a"><p>{a}</p></div></details>'
            for q, a in p["faq"])
        out.append(f"""    <section class="section--tight container" aria-labelledby="pk-faq-h">
      <div class="section-head fade-up">
        <h2 id="pk-faq-h">Questions</h2>
      </div>
      <div class="faq fade-up">
{items}
      </div>
    </section>
""")
    out.append(f"""    <section class="section--tight container">
      <div class="pk-author fade-up">
        <span class="cred-mono" aria-hidden="true">GS</span>
        <div class="pk-author-text">
          <p class="pk-author-name">{p["author"]}</p>
          <p class="pk-author-meta">Passed CFA Level II · CA Final (May 2027) · Bengaluru</p>
          <p class="pk-author-meta">{p["edition"]}</p>
        </div>
        <a class="link-arrow" href="/about">About me <span class="arrow" aria-hidden="true">→</span></a>
      </div>
    </section>
""")
    out.append(f"""    <section class="section--tight container" aria-labelledby="pk-rel-h">
      <div class="section-head fade-up">
        <h2 id="pk-rel-h">More from the library</h2>
      </div>
      <div class="pk-related fade-up" data-related="{",".join(p["related"])}"></div>
    </section>
""")
    name, cart, from_, cta = p["bar"]
    if cta:
        button = (f'<button type="button" class="btn btn--gold btn--sm" data-buy="{cta[0]}" '
                  f'data-buy-name="{html.escape(cta[1], quote=True)}">Buy now <span class="arrow" aria-hidden="true">→</span></button>')
    else:
        button = (f'<a class="btn btn--gold btn--sm" href="#{p["offers"]}">See the options '
                  f'<span class="arrow" aria-hidden="true">→</span></a>')
    out.append(f"""    <!-- The sticky buy bar: shown by initBuyBar() in js/main.js once the
         hero has scrolled away, hidden again while #{p["offers"]} is on screen. -->
    <div class="buy-bar" data-buy-bar="{cart}"{" data-from" if from_ else ""} data-offers="{p["offers"]}" hidden>
      <div class="container buy-bar-in">
        <span class="buy-bar-name">{name}</span>
        <span class="buy-bar-price">{'<span class="price-from">From </span>' if from_ else ""}<b data-bar-price></b></span>
        {button}
      </div>
    </div>
""")
    return "".join(out)


def stamp(html_text, key, block, anchor_re):
    """Replace the block between this key's markers, or insert it before the
    first match of anchor_re (at the start of that line)."""
    start = f"    <!-- product-kit:{key}:start · written by tools/build-product-kit.py, edit the data there -->\n"
    end = f"    <!-- product-kit:{key}:end -->\n"
    whole = start + block + end
    pat = re.compile(re.escape(start.strip()) + r".*?" + re.escape(end.strip()) + r"\n", re.S)
    if pat.search(html_text):
        return pat.sub(lambda m: whole.lstrip(" "), html_text, count=1)
    m = re.search(anchor_re, html_text, re.M)
    if not m:
        raise SystemExit(f"no anchor {anchor_re!r} for {key}")
    at = html_text.rfind("\n", 0, m.start()) + 1
    return html_text[:at] + whole + html_text[at:]


def main():
    check = "--check" in sys.argv
    stale = 0
    for name, p in PAGES.items():
        path = SITE / name
        src = path.read_bytes().decode("utf-8")
        out = stamp(src, "fit", fit_block(p),
                    r"^\s*<!-- =+ (PRICING|THE TWO TIERS)|^\s*<section[^>]*id=\"" + p["offers"] + '"')
        out = stamp(out, "more", more_block(p),
                    r"^\s*<!-- =+ CROSS-SELL|^\s*<section[^>]*data-reviews=")
        if out != src:
            stale += 1
            if not check:
                path.write_bytes(out.encode("utf-8"))
            print(("stale   " if check else "wrote   ") + name)
        else:
            print("current " + name)
    if check and stale:
        sys.exit(1)


if __name__ == "__main__":
    main()
