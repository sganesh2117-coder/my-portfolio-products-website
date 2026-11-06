"""
The ten case studies behind /work, as data. `build-case-studies.py` turns
this into Website/case-studies/<slug>.html (served at /work/<slug>), the cards
on work.html and the search entries in js/main.js.

RULES FOR EVERY NUMBER HERE
  Every figure comes from the report itself, the product page's vetted copy, or
  (Buybacks per-year counts) the Data Edition datasets, and each chart says
  where. Do not add a number you cannot point to.
  - Buybacks: no return percentages anywhere; "63 of 63" is the only result
    figure; the study period is 2005-2026. The Grade A rule itself stays in
    the report.
  - No per-share value, share price, P/E or price target for any company.
  - Credentials: "Passed CFA Level II", "CA Final (May 2027)".

Order matters: it is the order on /work and the previous/next chain.

Chart kinds (see build-case-studies.py for the markup each produces):
  hbars     rows of (label, value, text, tone); tone key | base | neg
  toggle    rows of (label, a, b, text_a, text_b); two buttons switch a <-> b
  waterfall rows of (label, start, end, text, tone) on a signed axis
  split     one 100% bar in parts of (label, pct, text, tone)
  dots      groups of (count, tone, label)
  years     tabs of (name, {year: count}, note) over a year axis
  stats     tiles of (big, small)
  flag      a status card: (label, text)
  chain     the power value chain (Field Guide)
  phone     the scanner's morning message, drawn (sample layout)
"""

SUBSTACK_BUYBACKS = "https://sganesh17.substack.com/p/i-studied-600-buybacks-from-2004"
SUBSTACK_ORIANA = "https://sganesh17.substack.com/p/is-oriana-power-a-ponzi-scheme"

# Filter keys on /work: label shown on the chip.
FILTERS = [
    ("all", "All"),
    ("company", "Company deep dives"),
    ("sector", "Sector research"),
    ("event", "Event-driven"),
    ("tools", "Models & tools"),
    ("writing", "Writing"),
]

# Buybacks per year, from the Data Edition datasets. Tender deals counted by
# the dataset's year (public announcement), open market by board-meeting
# date, the way the report counts them: tender eras 10 / 187 / 173 and the
# 2018 peak of 51 (p.7-8); open market 51 in 2008-09, 60 in 2011-13 and 61 in
# 2020-23 (p.53). Totals: 370 tender, 235 open market.
TENDER_BY_YEAR = {2005: 1, 2008: 1, 2010: 7, 2011: 1, 2012: 1, 2013: 7, 2014: 4,
                  2015: 12, 2016: 27, 2017: 42, 2018: 51, 2019: 43, 2020: 32,
                  2021: 23, 2022: 33, 2023: 21, 2024: 35, 2025: 12, 2026: 17}
OPEN_BY_YEAR = {2007: 1, 2008: 31, 2009: 20, 2010: 8, 2011: 22, 2012: 17, 2013: 21,
                2014: 9, 2015: 4, 2016: 8, 2017: 7, 2018: 14, 2019: 12, 2020: 21,
                2021: 12, 2022: 23, 2023: 5}
assert sum(TENDER_BY_YEAR.values()) == 370 and sum(OPEN_BY_YEAR.values()) == 235


STUDIES = [
    # ------------------------------------------------------------------ 1
    dict(
        slug="indian-buybacks",
        title="Indian Buybacks Decoded",
        types=["event"],
        type_label="Event-driven study",
        year="2026",
        cover="buybacks-3d.webp",
        product="/indian-buybacks",
        sample="indian-buybacks-summary.pdf",
        essay=SUBSTACK_BUYBACKS,
        dek="Every tender and open-market buyback in India from 2005 to 2026, read off the SEBI filings and backtested trade by trade.",
        meta=[("Type", "Event-driven study"), ("Published", "September 2026"),
              ("Scope", "606 buybacks, 2005–2026"), ("Built from", "2,337 SEBI filings")],
        card_q="What decides how much of a tender buyback actually reaches a small shareholder?",
        card_f="Median acceptance fell from 95% in 2012–19 to 43% since 2020, and the premium is what pulls the crowd in.",
        skills=["Event-driven analysis", "Backtesting", "Data analysis",
                "Statistical testing", "Primary-source research", "Report writing"],
        keywords="buybacks buyback tender open market acceptance ratio premium coverage sebi backtest event driven special situations case study",
        tldr=[
            ("Question", "What decides how much a small shareholder actually gets out of an Indian buyback?"),
            ("Answer", "Acceptance, not the premium. Median small-shareholder acceptance fell from 95% in 2012–19 to 43% since 2020, as the crowd arrived. The number that predicts it is coverage: the quota set against the public holding."),
            ("Why it matters", "The premium everyone quotes is what pulls in the crowd that shrinks acceptance, and the shares that aren't accepted come back to you, usually at a lower price."),
        ],
        question="""<p>A company buys back its own shares and you can sell yours to it. In a tender offer it names a price, you apply, and part of what you offer is bought at that price while the rest comes back to you. On the open market it buys on the exchange over months, and you trade around it.</p>
<p>Everybody quotes the premium: the buyback price over today's close. I wanted to know what actually decides the outcome for a small shareholder, so I read every buyback in SEBI's archive rather than the handful people remember.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Read every filing", "2,337 SEBI filings, scanned pages included. Acceptance ratios, bids, tendered shares and promoter participation were read off each post-buyback announcement, with the letter of offer alongside."),
            ("Build the dataset", "One row per buyback: 370 tender offers and 236 open-market buybacks. Daily closes come from NSE and BSE bhavcopies, adjusted for the 12 deals that had a split or bonus in the window."),
            ("Backtest at ₹1 lakh", "A fixed ₹1 lakh ticket per trade, real delivery charges both ways, whole shares only: more than 8,000 backtested trades across entry days and exit rules."),
            ("Test out of sample", "Find a rule using only 2003–13 and check it on 2014–23, then the other way round. With about 18,000 rule-and-exit combinations tried, this is the check that matters."),
            ("Write the playbook", "Seven steps to run before the next buyback and a one-page pre-trade checklist for each route, tender and open market."),
        ],
        method_fig=dict(
            kind="years",
            title="606 buybacks, by year",
            sub="Number of buybacks studied. Tender offers by announcement year; open-market buybacks by board-meeting year. 2026 runs to September. Source: the Data Edition datasets; matches the report, pp.7 and 53.",
            tabs=[
                ("Tender offers", TENDER_BY_YEAR, "370 deals. Three eras: 10 in 2005–11, 187 in 2012–19 and 173 in 2020–26. The peak was 2018, with 51."),
                ("Open market", OPEN_BY_YEAR, "235 deals with price data. None after 2023: SEBI shut the route from April 2025 and brought it back on 1 August 2026."),
            ],
            years=(2005, 2026),
        ),
        findings=[
            dict(
                h="Small shareholders' acceptance halved",
                body="""<p>In a typical tender buyback, small shareholders had 95% of their shares accepted in 2012–19. Since 2020 the median is 43%, and for deals in 2023–26 it is 37%. The share of deals with full acceptance fell from 47% to 26%. The difference between the two periods is statistically clear (Mann-Whitney, p &lt; 0.001).</p>""",
                fig=dict(kind="hbars",
                         title="Median small-shareholder acceptance per tender buyback",
                         sub="Share of tendered shares accepted. Source: Indian Buybacks Decoded, pp.15 and 49.",
                         head=("Period", "Median acceptance"), max=100,
                         rows=[("2012–19", 95, "95%", "base"),
                               ("2020–26", 43, "43%", "key"),
                               ("2023–26", 37, "37%", "key")]),
            ),
            dict(
                h="The crowd found buybacks",
                body="""<p>The median number of small-shareholder bids per buyback rose from 2,724 to 12,662, and from 134 to 766 for every crore of quota. The small category was bid 106% of its quota in a typical 2012–19 deal and 231% since 2020. The median buyback also got smaller, from 3.9% of equity to 2.3%, so more bids chased a thinner quota.</p>""",
                fig=dict(kind="hbars",
                         title="Median small-shareholder bids per buyback",
                         sub="Valid bids in the reserved category. Source: Indian Buybacks Decoded, p.15.",
                         head=("Period", "Median bids"), max=12662,
                         rows=[("2012–19", 2724, "2,724", "base"),
                               ("2020–26", 12662, "12,662", "key")]),
            ),
            dict(
                h="The premium is the bait",
                body="""<p>The median premium over the board-day close rose from 13.3% to 21.6%, and from 8.4% to 16.8% at the cum date. A fatter premium sounds like good news. For acceptance it is the opposite: it is what brings the crowd.</p>
<p>The number that decides most of the acceptance is one almost nobody calculates. Coverage is the small-shareholder quota set against what the public actually holds. Under 1.5% is where the losing trades cluster; above 3% is where full acceptance lives.</p>""",
                fig=dict(kind="hbars",
                         title="Median premium over the board-day close",
                         sub="Buyback price over the close on the day the board approved it. Source: Indian Buybacks Decoded, p.16.",
                         head=("Period", "Median premium"), max=25,
                         rows=[("2012–19", 13.3, "13.3%", "base"),
                               ("2020–26", 21.6, "21.6%", "key")]),
            ),
            dict(
                h="One grade, tested on years it never saw",
                body="""<p>For open-market buybacks, a two-condition grade, known on the day you buy, made money in all 63 of its backtested deals. Found using only 2003–13, it went 26 for 26 on 2014–23. Found using only 2014–23, it went 37 for 37 on 2003–13.</p>
<p>Most rules that look perfect on one half of the data shrink when they meet the other. This one held, I think because it is really one idea rather than a stack of lucky filters. Backtested; past results aren't a promise.</p>""",
                fig=dict(kind="dots",
                         title="63 of 63 deals made money, in two out-of-sample tests",
                         sub="Each dot is one deal the grade picked. Source: Indian Buybacks Decoded, p.76.",
                         cols=21,
                         groups=[(26, "key", "Tested on 2014–23 (rule found on 2003–13)"),
                                 (37, "key2", "Tested on 2003–13 (rule found on 2014–23)")],
                         head=("Test", "Deals", "Made money"),
                         table=[("Rule found on 2003–13, tested on 2014–23", "26", "26"),
                                ("Rule found on 2014–23, tested on 2003–13", "37", "37"),
                                ("Total", "63", "63")]),
            ),
        ],
        calc=True,
        limits=[
            "Acceptance is a category aggregate. Yours depends on your own entitlement and what you tender.",
            "Coverage is a proxy, built from the shareholding pattern rather than the actual register.",
            "Survivorship: only buybacks that completed and filed a post-buyback announcement are in the data. 35 open-market buybacks never filed one.",
            "Closing prices only, and today's brokerage applied to every year: a like-for-like cost lens, not what a trader paid in 2014. No tax and no dividends.",
            "The rule scans are in-sample descriptions of history. Only the out-of-sample checks are tests.",
        ],
        also="The full study is a 94-page report with an optional data edition.",
        also_link="See the report",
    ),

    # ------------------------------------------------------------------ 2
    dict(
        slug="oriana-power",
        title="Oriana Power: The Deep Dive",
        types=["company"],
        type_label="Company deep dive",
        year="2026",
        cover="oriana-3d.webp",
        product="/oriana-power",
        sample="oriana-power-summary.pdf",
        essay=SUBSTACK_ORIANA,
        dek="A ₹1 lakh company from a West Delhi flat reported ₹1,814 crore of revenue in FY26. Where does its profit really come from?",
        meta=[("Type", "Company deep dive"), ("Published", "October 2026"),
              ("Scope", "Six years, FY21–FY26, as one group"), ("Length", "108 pages · 35 charts")],
        card_q="How much of Oriana's ₹252 crore profit was earned from outside customers?",
        card_f="Rebuilt as one group, FY26 profit after tax is about ₹7.46 crore against ₹252.34 crore reported.",
        skills=["Forensic accounting", "Financial statement analysis", "Related-party analysis",
                "Cash-flow analysis", "Corporate governance", "Report writing"],
        keywords="oriana power solar epc spv related party forensic accounting economic profit guarantees cash flow promises case study company deep dive",
        tldr=[
            ("Question", "How much of Oriana Power's reported FY26 profit was earned from outsiders?"),
            ("Answer", "Its own plant companies and promoter-family firms bought 60.6% of its standalone revenue. Drawn as one group, with the margin on plants it builds for itself held back until an outsider pays, FY26 profit after tax is about ₹7.46 crore, not ₹252.34 crore."),
            ("Why it matters", "The two readings are about 34 times apart, and almost everything rests on one question: will outsiders keep paying, in cash, for the plants Oriana builds for itself?"),
        ],
        question="""<p>A factory saves on power from a solar plant it partly owns, but only if it holds at least 26% of the plant's company and uses most of its output. So each plant gets a company of its own. Oriana holds the other 74%, builds the plant, books the bill as its own revenue and profit, and plans to sell its stake later.</p>
<p>That is a legitimate business model. It also means the customer is often Oriana itself. I wanted to know how much of the reported profit would survive if those plant companies were counted inside the group.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Read the record", "Six annual reports, the 2023 prospectus, exchange filings, regulators' orders and rating reports, with a source note on every figure that matters, naming the document and the page."),
            ("Follow one plant", "Truere Guj, from incorporation to sale: ballot notices, exchange announcements, a monitoring agency's report, two annual reports and the public charge register."),
            ("Rebuild the group", "Put every plant company Oriana controls back inside the accounts, and hold the margin on plants it builds for itself until an outsider pays. Three cases, because the margin rate is a judgement."),
            ("Check the promises", "Every forward-looking statement since the 2023 prospectus, 186 in all, set against what actually happened."),
            ("Weigh it", "34 red flags against 18 strengths, each on its evidence, then four valuation scenarios set out as arithmetic. Not a forecast, not a target."),
        ],
        findings=[
            dict(
                h="₹252 crore of profit, or about ₹7.5 crore?",
                body="""<p>Reported FY26 profit after tax was ₹252.34 crore. Rebuilt as one group, it is about ₹7.46 crore, and return on capital falls from 39.6% to 5.5%. Switch between the two views below.</p>""",
                fig=dict(kind="toggle",
                         title="FY26, reported and rebuilt as one group",
                         sub="₹ crore unless shown. Each bar is scaled to the larger of its two values. Source: Oriana Power: The Deep Dive, Chapter 18, pp.77–79 (base case).",
                         states=("Reported", "One group"),
                         rows=[("Revenue", 1813.67, 691.24, "₹1,813.67 cr", "₹691.24 cr"),
                               ("Profit after tax to owners", 252.34, 7.46, "₹252.34 cr", "₹7.46 cr"),
                               ("Borrowings", 508.55, 1531.21, "₹508.55 cr", "₹1,531.21 cr"),
                               ("Return on capital employed", 39.6, 5.5, "39.6%", "5.5%")]),
            ),
            dict(
                h="Almost all of the gap is one item",
                body="""<p>Of the ₹326.23 crore that comes off FY26 profit before tax, ₹282.88 crore is the margin on plants built for Oriana's own plant companies: its 26.07% standalone gross margin on ₹1,085.10 crore of sales to them. Deferred isn't lost. About ₹396 crore of pre-tax margin sits inside plant companies Oriana still controls, and becomes real, on this view, when an outsider pays.</p>
<p>That has started. In September 2026 an Actis platform paid about ₹501 crore of enterprise value for two of them, about 1.25 times my estimate of what Oriana charged to build them. One test, passed. On my three cases, FY26 profit after tax runs from a loss of ₹39.8 crore to a profit of ₹72.6 crore.</p>""",
                fig=dict(kind="waterfall",
                         title="FY26 profit before tax: reported to one group",
                         sub="₹ crore, base case. Source: Oriana Power: The Deep Dive, Figure 18.1, p.78.",
                         domain=(0, 360),
                         rows=[("Reported profit before tax", 0, 347, "₹347 cr", "base"),
                               ("Margin on plants for its own SPVs", 347, 64.12, "−₹282.88 cr", "neg"),
                               ("Gain on selling SPV stakes", 64.12, 41.78, "−₹22.34 cr", "neg"),
                               ("Interest from its own SPVs", 41.78, 25.67, "−₹16.11 cr", "neg"),
                               ("Truere Guj's loss", 25.67, 20.78, "−₹4.89 cr", "neg"),
                               ("One group, base case", 0, 20.78, "about ₹20 cr", "key")]),
            ),
            dict(
                h="Its biggest customer is itself",
                body="""<p>Of ₹1,789.34 crore of FY26 standalone revenue, ₹1,085.10 crore came from one column of the related-party note: its own plant companies, fourteen of which it leaves out of its group accounts because it intends to sell them, together with promoter-family firms. Outside customers paid about ₹670 crore, up 15.6%, in a year when reported standalone revenue grew 75.7%.</p>""",
                fig=dict(kind="split",
                         title="Who bought Oriana's FY26 standalone revenue",
                         sub="Share of ₹1,789.34 crore. Source: Oriana Power: The Deep Dive, pp.12 and 70–71.",
                         parts=[("Its own SPVs and promoter-family firms", 60.6, "60.6% · ₹1,085.10 cr", "key"),
                                ("Subsidiaries and associates", 2.0, "2.0%", "base2"),
                                ("Outside customers", 37.4, "37.4% · about ₹670 cr", "base")]),
            ),
            dict(
                h="The cash flow rests on one line",
                body="""<p>FY26 operating cash flow was ₹337.04 crore. One line, a ₹690.59 crore rise in other current liabilities, carries the year: mostly bank-financed supplier invoices and deposits from its own plant companies and promoter-group firms. Without it, operating cash was minus ₹353.55 crore. Counted as debt, the supplier credit lifts debt to equity from 0.67 to 1.61 times, and it has to roll over every few months.</p>""",
                fig=dict(kind="waterfall",
                         title="FY26 operating cash flow",
                         sub="₹ crore. Source: Oriana Power: The Deep Dive, Chapter 15, pp.63–66.",
                         domain=(-400, 400),
                         rows=[("Operating cash before the line", 0, -353.55, "−₹353.55 cr", "neg"),
                               ("Rise in other current liabilities", -353.55, 337.04, "+₹690.59 cr", "base"),
                               ("Reported operating cash flow", 0, 337.04, "₹337.04 cr", "key")]),
            ),
            dict(
                h="99 promises judged, 33 kept in full",
                body="""<p>Of 186 forward-looking statements since the 2023 prospectus, 99 can be judged so far. 33 were kept in full: 33.3%, or 51.0% counting partial delivery as half. The direction is usually right; the size and the date are wrong, by a median 35%. Separately, Oriana has guaranteed ₹1,640.34 crore of its plant companies' borrowings, 2.09 times its standalone net worth of ₹785.87 crore, and five-sixths of it sits in a footnote.</p>""",
                fig=dict(kind="dots",
                         title="186 promises, tracked",
                         sub="Each dot is one forward-looking statement. Source: Oriana Power: The Deep Dive, Chapter 19, pp.81–83.",
                         cols=31,
                         groups=[(33, "key", "Kept in full"),
                                 (66, "base", "Judged, not kept in full"),
                                 (87, "open", "Can't be judged yet")],
                         head=("Status", "Promises"),
                         table=[("Kept in full", "33"), ("Judged, not kept in full", "66"),
                                ("Can't be judged yet", "87"), ("Total", "186")]),
            ),
        ],
        limits=[
            "The rebuilt profit turns on one judgement, the margin rate on sales to its own plant companies. Across my three cases FY26 profit after tax runs from a loss of ₹39.8 crore to a profit of ₹72.6 crore.",
            "Built from published filings only. Where the filings give no way to check something, such as what the promoter-family supplier charges, the report says so rather than guessing.",
            "One outside sale is one test. The rest of the deferred margin, close to ₹300 crore before tax, depends on plant companies not yet sold.",
            "87 of the 186 promises can't be judged yet.",
            "It ends without a verdict, by design: no rating, no price target and no call on the shares.",
        ],
        also="The full 108-page deep dive is free.",
        also_link="Get the PDF",
    ),

    # ------------------------------------------------------------------ 3
    dict(
        slug="special-situations-scanner",
        title="Special Situations Scanner",
        types=["event", "tools"],
        type_label="AI tool + playbook",
        year="2026",
        cover="special-situations-3d.webp",
        product="/special-situations",
        dek="A playbook and a bot that find every live buyback, open offer and delisting on both exchanges, then price each one after costs and tax.",
        meta=[("Type", "AI tool + playbook"), ("Year", "2026"),
              ("Scope", "22 chapters · 14 deal types"), ("Runs", "Daily · NSE + BSE")],
        card_q="Can a bot find and price every live special situation before the market opens?",
        card_f="In the worked example a +12.4% headline spread becomes +7.1% after costs and tax. It prices what you keep.",
        skills=["Event-driven analysis", "Cost & tax modelling", "Position sizing",
                "AI agents & automation", "Primary-source research", "Report writing"],
        keywords="special situations scanner bot telegram buyback open offer delisting rights demerger merger playbook verdict engine ai agent automation case study",
        tldr=[
            ("Question", "Can an investor see every live special situation each morning and know what it actually pays?"),
            ("What I built", "A 22-chapter playbook with the arithmetic for 14 deal types, and a scanner that sweeps both exchanges daily and sends priced reports to Telegram."),
            ("Why it matters", "The headline spread is a ceiling. Costs, tax and partial acceptance decide what you keep, and most tip sheets skip all three."),
        ],
        question="""<p>A special situation is one of the few places in the market where the payoff can be worked out in advance. That is also why people quote the headline spread and stop there.</p>
<p>The spread is the offer price against today's close. Brokerage and STT come out of it, then your tax slab, and in a tender only part of what you offer is accepted at all. The rest stays in your hands at whatever the stock does next. Every one of those is arithmetic.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Sweep both exchanges", "Every morning the bot reads announcements, corporate-action calendars and board meetings on the NSE and the BSE, before the market opens."),
            ("Classify the deal", "Each filing is sorted into one of 14 deal types: tender and open-market buybacks, open offers, delistings, rights issues, demergers, mergers, capital reductions and more."),
            ("Price it after costs", "The spread is worked down to net: brokerage, STT, your tax regime and the share of a tender that is actually accepted. The downside if the deal breaks is read first, not last."),
            ("Decide", "The verdict engine maps each situation to act, pass or wait, with automatic kill criteria. Where a number can't be known honestly, it says so."),
            ("Report to Telegram", "The board arrives at a time you set. Tick a situation and the full report comes back in the same chat, as PDF and Markdown, every number sourced."),
        ],
        method_fig=dict(kind="phone"),
        findings=[
            dict(
                h="A spread is not a profit",
                body="""<p>In the scanner's worked example, a headline spread of +12.4% against today's close becomes +7.1% once brokerage, STT and the tax slab come out: 5.3 percentage points, about 43% of the return on paper, never reach the investor.</p>""",
                fig=dict(kind="hbars",
                         title="Return on paper against what you keep",
                         sub="A worked example from the scanner's report, not a backtest. Source: the Special Situations product page.",
                         head=("Measure", "Return"), max=15,
                         rows=[("On paper", 12.4, "+12.4%", "base"),
                               ("After costs and tax", 7.1, "+7.1%", "key")],
                         extra=[("Lost to costs and tax", "5.3 points")]),
            ),
            dict(
                h="Partial acceptance is the default",
                body="""<p>The same example tender clears only about 30% of what you offer, and if the stock isn't tendered in full the downside is −3.2%. That is not an edge case. Across real tender buybacks, the median small-shareholder acceptance since 2020 is 43% (see <a href="/work/indian-buybacks">Indian Buybacks Decoded</a>).</p>""",
                fig=dict(kind="hbars",
                         title="Share of a tender that is accepted",
                         sub="The scanner's worked example, and the median across real tender buybacks since 2020 (Indian Buybacks Decoded, p.15).",
                         head=("Case", "Accepted"), max=100,
                         rows=[("Worked example", 30, "about 30%", "base"),
                               ("Median since 2020", 43, "43%", "key")]),
            ),
            dict(
                h="Say so when a number can't be known",
                body="""<p>An open-market buyback with no floor, or a delisting whose price isn't discovered yet, gets a flag instead of a figure that only looks like research. The analyst protocol has a defined point at which it returns INSUFFICIENT DATA.</p>""",
                fig=dict(kind="flag", label="Insufficient data",
                         text="Open-market buyback with no floor price. The scanner flags it and lists the gates and dates to watch, but prints no expected return."),
            ),
        ],
        limits=[
            "Five deal families have no measured data yet: open-market buybacks, capital reductions and special dividends, insolvency equity, holding-company discounts, and splits, bonuses and warrants. The playbook treats them separately for that reason.",
            "The return history behind the playbook covers five years of Indian deals.",
            "Open-market buybacks and delistings before price discovery are flagged, not priced.",
            "Windows 10 or 11 only, and about 30 minutes to set up, once.",
        ],
        also="The playbook and the scanner are in the research library.",
        also_link="See the playbook",
    ),

    # ------------------------------------------------------------------ 4
    dict(
        slug="triveni-turbine",
        title="Triveni Turbine: A Deep Dive",
        types=["company"],
        type_label="Company deep dive",
        year="2026",
        cover="ttl-3d.webp",
        product="/ttl",
        sample="triveni-turbine-summary.pdf",
        dek="Months of primary research on one listed company: 1,200+ filings, transcripts, patents, rating rationales and trade records, read and reconciled against each other.",
        meta=[("Type", "Company deep dive"), ("Year", "2026"),
              ("Built from", "1,200+ primary sources"), ("Length", "172-page dossier · model")],
        card_q="What does a business earning 34.7% on capital with no borrowings look like underneath?",
        card_f="Thirty places where the primary record contradicts itself, named and logged rather than smoothed over.",
        skills=["Forensic accounting", "Financial modelling", "Moat analysis",
                "Management assessment", "Primary-source research", "Report writing"],
        keywords="triveni turbine dossier steam turbine forensic management report card financial model checklist company deep dive case study",
        tldr=[
            ("Question", "What does a business that earns 34.7% on capital and owes nothing look like underneath, and is the recent gap between its cash and its profit a warning or a timing artefact?"),
            ("What I built", "A 172-page dossier with fourteen lead findings, each with its evidence chain and its limits, plus a 21-page management report card, a working financial model and an answered checklist."),
            ("Why it matters", "Most write-ups pick whichever number suits the argument. This one names thirty places where the primary record disagrees with itself, and says which side it takes and why."),
        ],
        question="""<p>The turbine business was demerged into a listed shell in FY2011 and promptly reported a loss. Fifteen years later it earns 34.7% on capital employed and carries no borrowings at all. In the last two years, though, its cash stopped following its profit.</p>
<p>That last sentence is either the most important thing about this company or a timing artefact. The dossier is the work required to tell which. It does not tell you what to do; it puts every fact you would need on the table, sourced, so the judgement is genuinely yours.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Primary sources only", "Annual reports, prospectuses, concall transcripts, rating rationales, patent filings, regulator orders and trade data, read directly. Not a synthesis of other people's summaries."),
            ("Reconcile them", "Where the record disagrees with itself, the defect is named and logged rather than quietly dropped. Thirty of them, each verified."),
            ("First principles", "The value chain, unit economics, whether the moat was earned or granted, the competitive set, the technology clock, the forensic battery and the valuation, in the order the questions have to be asked."),
            ("Grade management", "Capital allocation, incentives, related-party behaviour and disclosure quality, graded against what management said it would do, year by year."),
            ("Model it", "A working model as .xlsx and an interactive .xlsm. Every assumption is exposed and switchable: if you disagree with a number, change it."),
        ],
        findings=[
            dict(
                h="34.7% on capital, and no borrowings",
                body="""<p>A business that reported a loss after its demerger now earns a high return on capital without debt. The dossier asks whether that moat was earned or granted, and how long the technology clock gives it.</p>""",
                fig=dict(kind="stats",
                         items=[("34.7%", "Return on capital employed, FY2026"),
                                ("Nil", "Borrowings"),
                                ("FY2011", "Demerged into a listed shell")]),
            ),
            dict(
                h="The cash stopped following the profit",
                body="""<p>Cash conversion, operating cash flow after tax over profit after tax, held at 1.00 or better in seven of the nine years FY2016–FY2024. Then it printed 0.52 and 0.32. In FY2026 that was ₹1,109.51 M of operating cash against ₹3,494.50 M of profit, with standalone receivables at 4.80 times FY2024's and the expected-credit-loss rate cut from 6.27% to 4.90%.</p>
<p>Payables belong beside that, or the deterioration is overstated: net working-capital days went 50 → 39 → 55. The dossier sets out what would make the gap a timing artefact and what would make it a warning, starting with cash conversion below 0.60 in FY2027.</p>""",
                fig=dict(kind="hbars",
                         title="Cash conversion, FY2016–FY2026",
                         sub="Operating cash flow after tax ÷ profit after tax, consolidated. Source: the Triveni Turbine dossier, Exhibit 8.1.",
                         head=("Year", "Cash conversion"), max=2,
                         rows=[("FY2016", 1.31, "1.31", "base"), ("FY2017", 0.66, "0.66", "base"),
                               ("FY2018", 0.95, "0.95", "base"), ("FY2019", 1.48, "1.48", "base"),
                               ("FY2020", 1.54, "1.54", "base"), ("FY2021", 1.83, "1.83", "base"),
                               ("FY2022", 1.60, "1.60", "base"), ("FY2023", 1.01, "1.01", "base"),
                               ("FY2024", 1.01, "1.01", "base"), ("FY2025", 0.52, "0.52", "neg"),
                               ("FY2026", 0.32, "0.32", "neg")]),
            ),
            dict(
                h="FY2026's growth is one contract line",
                body="""<p>Consolidated revenue rose ₹1,752.38 M. A new turbine extended-scope turnkey project line, absent the year before, was ₹1,761.08 M, larger than the entire increase, and ₹998.53 M of it had never been invoiced. Underneath it, standalone spares fell 11.9% and India 10.9%, while Europe grew 294%.</p>
<p>FY2026 is also the only year in the modern record where profit fell (−2.56%) while revenue rose (+8.74%).</p>""",
                fig=dict(kind="hbars",
                         title="What carried FY2026's revenue growth",
                         sub="₹ M. Source: the Triveni Turbine dossier, from the FY2026 annual report, pp.35, 105 and 108.",
                         head=("Item", "₹ M"), max=1761.08,
                         rows=[("Increase in revenue", 1752.38, "₹1,752.38 M", "base"),
                               ("New turnkey line", 1761.08, "₹1,761.08 M", "key"),
                               ("… never invoiced", 998.53, "₹998.53 M", "neg")]),
            ),
            dict(
                h="Thirty defects in the public record",
                body="""<p>Thirty places where the primary record contradicts itself are named and logged in the margin, with the side the dossier takes and why. Where the evidence is genuinely unresolved, it says so rather than manufacturing confidence.</p>""",
                fig=dict(kind="dots",
                         title="30 verified defects in the primary record",
                         sub="Each dot is one logged contradiction. Source: the Triveni Turbine dossier.",
                         cols=15,
                         groups=[(30, "key", "Defect named, logged and resolved or flagged")],
                         head=("Measure", "Count"),
                         table=[("Primary sources read", "1,200+"), ("Verified source defects", "30"),
                                ("Lead findings", "14")]),
            ),
        ],
        limits=[
            "The cash-to-profit gap covers two years, too short to say yet whether it is structural or timing. The dossier says so.",
            "One company. Nothing here is a view on the sector.",
            "No rating, no price target and no call on the shares, by design.",
        ],
        also="All four files are free.",
        also_link="Get the kit",
    ),

    # ------------------------------------------------------------------ 5
    dict(
        slug="power-sector-field-guide",
        title="The Indian Power Sector: A Value Investor's Field Guide",
        short="Power Sector Field Guide",
        types=["sector"],
        type_label="Sector research",
        year="2025–26",
        cover="field-guide-3d.webp",
        product="/field-guide",
        dek="A 419-page guide to India's whole power value chain, written from first principles for an investor with no energy background.",
        meta=[("Type", "Sector research"), ("Years", "2025–26"),
              ("Scope", "194 listed companies"), ("Length", "419 pages · 22 chapters")],
        card_q="How does each link of India's power chain make money, and how should each one be valued?",
        card_f="194 listed companies mapped across fifteen links, each explained from the physics up.",
        skills=["Sector research", "Industry analysis", "Valuation",
                "Primary-source research", "Data analysis", "Report writing"],
        keywords="power sector field guide india energy value chain coal solar wind hydro transmission distribution discoms storage exchange iex financiers pfc rec valuation sector research case study",
        tldr=[
            ("Question", "How does each link of India's power value chain make money, and how should an investor value each one?"),
            ("What I built", "A 22-chapter field guide that maps all 194 listed companies across fifteen links of the chain, each explained from the physics up, then its unit economics, moat, risks, listed players and valuation method."),
            ("Why it matters", "Regulated utilities, auction-won generators, exchanges, financiers and equipment makers are each valued differently. Most investors either miss the theme or buy the obvious names at the top of the cycle."),
        ],
        question="""<p>India is spending trillions rewiring its grid and building out renewables. The sector is also a thicket of 194 listed tickers, tangled regulation (CERC, TBCB, RoE, ALMM) and 800-page distribution-company filings.</p>
<p>I wanted one map an investor with no energy background could hold in a weekend: how each link makes money, where the moats are, which businesses compound capital and which quietly destroy it, and how to value each one.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Map the chain", "Fifteen links, from coal and gas generation through transmission, distribution, storage and the power exchanges to the equipment makers, fuel suppliers and financiers."),
            ("Classify every name", "All 194 listed companies in the sector, each placed where it sits in the chain, so you can see who competes with whom before valuing any of them."),
            ("Read the filings", "46 representative companies studied through their own documents: two annual reports, the prospectus and the latest quarterly each. 162 filings in all, and 217 curated sources."),
            ("Explain from the physics up", "Why electricity can't be stored, why transmission is a regulated monopoly, why solar tariffs collapsed, then the line items each of those produces."),
            ("Value each model", "A valuation playbook per business model, and a Munger-Buffett lens across the whole sector: where capital compounds, and where it is competed or regulated away."),
        ],
        findings=[
            dict(
                h="The chain has fifteen links",
                body="""<p>Each link behaves differently because the physics and the regulation differ: a generator sells units, a regulated transmission line earns a set return on what it built, an exchange earns on volume, a financier on its spread. The guide gives each one a chapter.</p>""",
                fig=dict(kind="chain"),
            ),
            dict(
                h="Each business model is valued differently",
                body="""<p>Regulated utilities, auction-won power producers, exchanges, financiers and equipment makers each need a different method. The valuation playbook gives the method, the key multiples and the traps for each, and the investment lens asks the same four questions of every chapter: where does capital compound, where is it competed or regulated away, where is the moat, and what is the price.</p>""",
            ),
            dict(
                h="From 194 names to the 46 worth reading in full",
                body="""<p>The dataset classifies every listed name by its link in the chain. A representative set of 46 was then read through its own filings, so a reader can go from the framework to the actual numbers.</p>""",
                fig=dict(kind="hbars",
                         title="The research funnel",
                         sub="Source: the Field Guide and its Complete Investor Bundle.",
                         head=("Stage", "Count"), max=217,
                         rows=[("Listed companies mapped", 194, "194", "base"),
                               ("Representative names studied", 46, "46", "key"),
                               ("Company filings read", 162, "162", "base"),
                               ("Curated sources", 217, "217", "base")]),
            ),
        ],
        todo="A finding with a number would make this page much stronger: for example which links earned the highest return on capital in the guide's dataset. Tell me the figure and the page and I'll chart it.",
        limits=[
            "The data is current to early 2026. Tariffs, market coupling and policy move, so every figure is marked 'verify before acting', and the guide shows where to refresh it.",
            "A map of the sector, not a list of stocks to buy.",
        ],
        also="Also available as a book, with the 194-company dataset.",
        also_link="See the field guide",
    ),

    # ------------------------------------------------------------------ 6
    dict(
        slug="renewable-epc",
        title="Solar, Wind & BESS EPC Decoded",
        types=["sector"],
        type_label="Sector research",
        year="2026",
        cover="epc-3d.webp",
        product="/renewable-epc",
        dek="How engineering, procurement and construction works in Indian solar, wind and battery storage, from first principles to valuing a listed contractor.",
        meta=[("Type", "Sector research"), ("Published", "November 2026"),
              ("Scope", "19 company studies"), ("Length", "495 pages · 29 chapters")],
        card_q="How do the contractors behind India's solar, wind and battery build-out make, and lose, money?",
        card_f="One real plant, ₹944.67 crore line by line, followed through 29 chapters and 19 company studies.",
        skills=["Sector research", "Financial modelling", "Valuation",
                "Forensic accounting", "Data analysis", "Report writing"],
        keywords="renewable epc solar wind bess battery storage contractor sterling wilson waaree suzlon inox seci rajnandgaon databook valuation sector research case study",
        tldr=[
            ("Question", "How do the engineering, procurement and construction contractors behind India's green build-out make money, and how should you value one?"),
            ("What I built", "Book 1 of 3: 495 pages in five parts, 19 companies studied in depth, 44 more profiled, and a DataBook of 6,528 rows, each with its source and page."),
            ("Why it matters", "EPC is a business of contracts and cash cycles, and that is how contractors die. Reading the order book, the cash and the contract terms is how you tell the survivors apart."),
        ],
        question="""<p>SECI's 100 MW solar plant with a 40 MW / 120 MWh battery at Rajnandgaon is the only Indian solar-and-storage plant I found whose whole EPC price is public, line by line: ₹944.67 crore all in, with the modules and the battery each about a third of it before GST. A tax rise after the auction, land that shrank and a finish 7.6 months late are all on the record.</p>
<p>The book opens on that plant and keeps coming back to it: who carried which risk, what it would cost to build in 2026, and six ways to earn from it.</p>""",
        findings=[
            dict(
                h="What's in it",
                body="""<p>Part I builds the base: what a unit of power is, project finance and LCOE, the EPC business from first principles and how to read an EPC company's accounts, with a red-flag test for each line. Parts II to IV take solar, wind and battery storage apart. Part V puts the three side by side and shows how to analyse and value a contractor.</p>""",
                fig=dict(kind="stats",
                         items=[("495", "Pages, five parts, nine appendices"),
                                ("19", "Companies studied in depth, 44 more profiled"),
                                ("6,528", "DataBook rows, each with its source and page"),
                                ("1,618", "Source notes across 384 documents")]),
            ),
        ],
        limits=[
            "Research and final editing were done with the help of Claude AI. I directed and checked the work.",
            "Data as of 4 November 2026. This is Book 1 of 3.",
            "No buy, sell or hold calls. The valuation model's four cases are worked examples, not price targets.",
        ],
        also="Also available as a book, with the DataBook and model.",
        also_link="See the book",
    ),

    # ------------------------------------------------------------------ 7
    dict(
        slug="70-power-stocks",
        title="70 Indian Power Stocks, Screened",
        types=["sector"],
        type_label="Sector screen",
        year="2026",
        cover="deck-3d.webp",
        product="/deck",
        dek="Every listed name in India's power value chain, put through one Munger-Buffett filter twice: once for the business, once for the price.",
        meta=[("Type", "Sector screen"), ("Year", "2026"),
              ("Scope", "70 listed companies"), ("Length", "160+ pages")],
        card_q="Across 70 listed power stocks, where do the durable moats actually sit?",
        card_f="With the arms dealers: the engine, cable, turbine and conductor makers, not the utilities, grids or lenders.",
        skills=["Equity screening", "Moat analysis", "Valuation", "Sector research"],
        keywords="70 power stocks screen tearsheets moat earned granted munger buffett quality investibility deck sector screen case study",
        tldr=[
            ("Question", "Across every listed company in India's power value chain, where do the durable moats sit, and what is the market already charging for them?"),
            ("What I built", "Seventy two-page tearsheets, each graded twice: business quality from A (earned) to E (impaired), and investibility on a separate five-step scale. Key numbers are flagged solid, approximate or gap."),
            ("Why it matters", "A great business at a bad price is not a good investment. Grading the two separately keeps them from blurring."),
        ],
        question="""<p>Utilities, financiers and the power exchange are genuinely high-quality businesses, but their moats are granted: a regulator sets the return and a licence grants the monopoly, and a single notification can reprice them.</p>
<p>The test I applied to all seventy is whether the moat was built by the business or gazetted by a regulator.</p>""",
        findings=[
            dict(
                h="The best moats belong to the arms dealers",
                body="""<p>The five companies that cleared every quality filter were all equipment makers selling into the same electrification wave: engines, cables, turbines and conductors. All five had earned moats, and all five sat “on the shelf”: quality worth owning, with the entry price the only question left. A sweep of the wider universe added sixteen quality names most lists miss.</p>""",
                fig=dict(kind="stats",
                         items=[("70", "Two-page tearsheets"),
                                ("2", "Grades on each: quality and price"),
                                ("5", "Cleared every quality filter"),
                                ("16", "Quality names most lists miss")]),
            ),
        ],
        limits=[
            "A screen, not advice: a map for where to dig.",
            "Each decision number is tagged solid, approximate or gap, so you can see what to re-verify before relying on it.",
        ],
        also="The full deck is free.",
        also_link="Get the deck",
    ),

    # ------------------------------------------------------------------ 8
    dict(
        slug="master-investment-checklist",
        title="The Master Investment Checklist",
        types=["tools"],
        type_label="Framework",
        year="2026",
        cover="checklist-3d.webp",
        product="/checklist",
        dek="594 questions in the order they actually have to be asked: the working discipline of Munger, Buffett and Li Lu, from their own words, with an India layer on top.",
        meta=[("Type", "Framework"), ("Year", "2026"),
              ("Scope", "594 items · 13 parts"), ("Length", "78 pages · 18-sheet tracker")],
        card_q="How do you stop ten good answers from averaging away one fatal flaw?",
        card_f="594 questions in 13 parts, run as sequential kill switches rather than a scorecard.",
        skills=["Investment process", "Forensic accounting", "Risk analysis", "AI tooling"],
        keywords="master investment checklist munger buffett li lu kill switch scorecard forensic india 594 questions tracker framework case study",
        tldr=[
            ("Question", "How do you keep one fatal flaw from being averaged away by ten good answers?"),
            ("What I built", "594 checked items in 13 parts, 91 of them India-specific, with three appendices, an 18-sheet tracker, and an optional AI skill that collects the source material each item needs."),
            ("Why it matters", "A scorecard lets a good answer cancel a bad one. A checklist run as sequential gates ends the analysis at the first failure, which makes rejection fast and honest."),
        ],
        question="""<p>Ten strong marks and one fatal flaw average out to "quite attractive", and you buy it. That is how most people talk themselves into the position that eventually costs them.</p>
<p>This runs Munger's four filters in order instead. A failure at any gate ends the analysis, so you never average a bad answer against ten good ones, because you never get to the ten.</p>""",
        findings=[
            dict(
                h="What's in it",
                body="""<p>The gate first: circle of competence, why the opportunity exists at all, a bias scan on where the idea came from. Then industry, business, the financial deep dive and full forensic battery, management, competitors, technology, risk and a written pre-mortem, valuation, decision discipline, the written thesis, monitoring and selling. Most checklists stop at "buy"; this one covers the whole holding life.</p>""",
                fig=dict(kind="stats",
                         items=[("594", "Checked items"),
                                ("13", "Parts, in order"),
                                ("91", "India-specific items"),
                                ("18", "Sheets in the tracker")]),
            ),
        ],
        limits=[
            "A final gate, not a research plan: do the work first, then run the 594 items just before the decision.",
            "Built from the investors' own words, not from commentary about them. It is still one person's synthesis.",
        ],
        also="Also available as a checklist and tracker.",
        also_link="See the checklist",
    ),

    # ------------------------------------------------------------------ 9
    dict(
        slug="ipo-analyser-bot",
        title="Auto IPO Analyser Bot",
        types=["tools"],
        type_label="AI tool",
        year="2026",
        cover="ipo-bot-3d.webp",
        product="/ipo-bot",
        dek="Every morning it finds the new draft and final offer documents on SEBI, the NSE and the BSE. Tick the ones worth a look, and a full research note comes back on your phone.",
        meta=[("Type", "AI tool"), ("Year", "2026"),
              ("Sources", "SEBI · NSE · BSE"), ("Output", "2,000–5,000-word note")],
        card_q="Can every new Indian IPO be read properly, not just skimmed?",
        card_f="A daily sweep that reads the whole prospectus, re-adds every subtotal and ranks the red flags first.",
        skills=["AI agents & automation", "Financial statement analysis", "IPO analysis", "Data validation"],
        keywords="ipo analyser bot drhp rhp prospectus sebi nse bse sme telegram research note scorecard red flags automation ai tool case study",
        tldr=[
            ("Question", "A red herring prospectus runs to 500 pages with a two-day window. Can every new IPO be read properly?"),
            ("What I built", "A bot that sweeps SEBI, the NSE and the BSE daily, sends the list to Telegram, and returns a designed research note on each filing you tick."),
            ("Why it matters", "Almost nobody reads a prospectus. Those who say they have read the summary and the risk factors and took the arithmetic on trust."),
        ],
        question="""<p>The mechanical part of reading a prospectus is also the part most people skip: restating the financials and checking that they add up. The bot does exactly that, on every filing, and leaves the judgement to you.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("It sweeps", "At the time you set, it reads SEBI for new draft prospectuses, and the NSE and BSE for mainboard and SME red herrings, price bands and dates. Finding them is plain web reading, so no AI tokens are spent."),
            ("You tick", "The day's filings arrive as one Telegram message with the band and dates. Tap the ones you want and hit Analyse selected."),
            ("It reads and checks", "All twenty-one sections, the financials restated, and every subtotal in every statement re-added. A page that won't parse as text is read as an image rather than skipped."),
            ("The note comes back", "2,000 to 5,000 words as a designed PDF and as Markdown: red flags ranked first, a ten-point scorecard with reasons, computed valuation multiples and a validation report."),
        ],
        findings=[
            dict(
                h="What comes back",
                body="""<p>Business and industry in plain words, the financial story restated with ratios, the offer terms and use of proceeds, red flags ranked by how much they matter (customer concentration, promoter pledging, profit that isn't turning into cash, related-party sales), and a scorecard with its reasons. No buy, sell or subscribe language anywhere.</p>""",
                fig=dict(kind="stats",
                         items=[("500+", "Pages read per filing"),
                                ("3", "Sources swept daily"),
                                ("10", "Scorecard dimensions, with reasons"),
                                ("20", "Self-tests in the installer")]),
            ),
        ],
        limits=[
            "Windows 10 or 11, and about 30 minutes to set up, once.",
            "It hands you the evidence; the call stays yours. It never says whether to apply.",
        ],
        also="The bot is in the research library.",
        also_link="See the bot",
    ),

    # ----------------------------------------------------------------- 10
    dict(
        slug="excel-model-generator",
        title="Interactive Excel Model Generator",
        types=["tools"],
        type_label="Model + AI skill",
        year="2026",
        cover="fin-model-3d.webp",
        product="/fin-model",
        dek="Hand an AI assistant the history and your assumptions in plain language, and get back an eight-sheet Excel valuation where every cell is a real formula you can trace.",
        meta=[("Type", "Model + AI skill"), ("Year", "2026"),
              ("Output", "8 sheets · .xlsx + .xlsm"), ("Build time", "About 2 minutes")],
        card_q="Can an AI assistant build a valuation model you can actually audit?",
        card_f="Eight sheets where every number is a live formula; the macros only move inputs and read outputs.",
        skills=["Financial modelling", "DCF valuation", "Excel & VBA", "AI tooling", "Model testing"],
        keywords="excel model generator financial model dcf wacc sensitivity scenarios dashboard vba macros ai skill valuation case study",
        tldr=[
            ("Question", "A downloaded valuation template is a black box with your numbers pasted in. Can a model be generated that you can audit cell by cell?"),
            ("What I built", "An AI skill that writes an eight-sheet workbook from your drivers: cover, assumptions, historicals, forecast, DCF, a WACC-against-terminal-growth grid, scenarios and a one-screen dashboard."),
            ("Why it matters", "Every number is a live formula that traces back to an input. Turn macros off and the plain .xlsx gives identical numbers."),
        ],
        question="""<p>Somewhere in a borrowed template a growth rate is hard-coded, or a subtotal skips a row, or a macro quietly computes something the sheets never show. You find out when the answer is wrong and you can't say why.</p>""",
        method_intro="Click a step to see what happens there.",
        method=[
            ("Generate from your drivers", "The assistant scaffolds the project, writes the driver engine and builds the workbook from the history and assumptions you give it."),
            ("Formulas, not values", "Nothing is hard-coded and nothing is computed in VBA. The macros only move inputs and read outputs."),
            ("Scan every sheet", "Every sheet is scanned for formula errors before the file is handed over, and any broken cell is named exactly."),
            ("Press every button", "A smoke test presses each dashboard button and checks that the cells it should move did move."),
            ("Tie out a restyle", "A restyle has to reproduce the previous numbers exactly before it is accepted."),
        ],
        findings=[
            dict(
                h="It checks itself before you trust it",
                body="""<p>The dashboard has Bear, Base, Bull and Live scenario pills, one-step driver nudges, a "Price implies?" solver that backs out the growth the market is assuming, Save case for side-by-side snapshots, and Reset.</p>""",
                fig=dict(kind="stats",
                         items=[("8", "Sheets"),
                                ("0", "Formula errors, checked before hand-over"),
                                ("100%", "Live formulas, no maths in any macro"),
                                ("~2 min", "From prompt to workbook")]),
            ),
        ],
        limits=[
            "Windows and Excel only, plus Python and two packages, with one Excel setting ticked for macro access.",
            "The model is only as good as the drivers you give it. It makes them visible; it doesn't choose them.",
        ],
        also="The skill is free.",
        also_link="Get the skill",
    ),
]


# Essays shown under the Writing filter on /work. Titles are as published.
ESSAYS = [
    dict(title="I studied 600+ buybacks from 2004–2026. Here's what I learned",
         date="October 2026", url=SUBSTACK_BUYBACKS,
         blurb="₹1 lakh into every Indian buyback, on paper: the short version of Indian Buybacks Decoded."),
    dict(title="Is Oriana Power a Ponzi Scheme?",
         date="October 2026", url=SUBSTACK_ORIANA,
         blurb="How one accounting policy changes what a solar builder's profit means. The short version of the deep dive."),
]
