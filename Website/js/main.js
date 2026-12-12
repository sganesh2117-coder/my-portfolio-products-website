/* ============================================================
   ⭐ YOUR SITE SETTINGS — this is the ONLY block you ever edit.
   Keep each value inside its quotes, keep the commas.
   ============================================================ */
const CONFIG = {
  name:             "Ganesh S",

  // Social links (paste full URLs, starting with https://)
  substackUrl:      "https://sganesh17.substack.com",
  // The Blog page's three toggle buttons link here when each tab is active.
  // Their post lists come from the blog worker (?pub=main|ssi|listings) —
  // these URLs are only for the "Subscribe" / "Read on Substack" buttons,
  // and for the Contact page's rows.
  substackSsiUrl:      "https://specialsituationsindia.substack.com",
  substackListingsUrl: "https://listingstracker.substack.com",
  youtubeUrl:       "https://www.youtube.com/@ganesh_s",
  patreonUrl:       "https://www.patreon.com/c/ganesh_s/shop",
  twitterUrl:       "https://x.com/iam_gani21",

  // Workers (backends running free on Cloudflare)
  blogWorkerUrl:    "https://blog-feed.winxyz.workers.dev/",    // paste your blog worker URL after deploying it (see setup guide)
  paymentWorkerUrl: "https://power-guide-pay.winxyz.workers.dev",
  youtubeWorkerUrl: "https://youtube-feed.winxyz.workers.dev/",   // paste your YouTube worker URL after deploying it — blank is fine, the page falls back to a plain YouTube link
  shopWorkerUrl:    "https://shop-worker.winxyz.workers.dev/",   // paste your shop worker URL after deploying it (free-download emails + the "notify me" capture on the Products page) — blank is fine, the coming-soon form just disables itself instead of failing

  // Analytics (both optional — leave blank to skip, nothing breaks)
  gaMeasurementId:  "G-8VDMX1G1RV",   // Google Analytics 4 Measurement ID, e.g. "G-XXXXXXX" — cookie-based, only loads after a visitor accepts the cookie banner
  cfBeaconToken:    "d5d85f8a89b24add84108d59c05d01d1"    // Cloudflare Web Analytics beacon token — cookieless, loads always (no consent needed)
};

/* ============================================================
   ⭐ PAID POSTS — add one block here for each post you put
   behind the paywall. Everything else happens automatically:
   it appears in the "Unlock" section of your Blog page, and it
   is removed from the free Substack list so it isn't listed twice.

   slug      must match the file name in Website/posts/ AND the
             line you added to Website/_redirects
   feedTitle the post's title AS IT APPEARS ON SUBSTACK — this is
             what's used to hide the free preview from the list
             below. Leave it blank if the post isn't on Substack.
   ============================================================ */
const PAID_POSTS = [
  {
    slug:      "india-energy-final",
    title:     "IEX, Power Financiers and Upstream Fuel",
    kicker:    "Field Guide to India's Energy Sector · Part 7",
    subtitle:  "A Value Investor's Field Guide to India's Energy Sector · Part 7 · Power Exchanges, Power Trading, Power Financing, and Upstream Fuel",
    date:      "2026-07-29",
    feedTitle: "IEX, Power Financiers and Upstream Fuel"
  }
];
/* ============================================================ */

/* ============================================================
   ⭐ PRODUCTS — the catalog on the Products page. Display metadata
   ONLY: title, blurb, price strings, tags and images. Nothing here
   is ever used to decide what a buyer is actually charged — real
   amounts live server-side, in the payment/shop workers. Add a new
   product by adding an entry here; the Products page grid and its
   filter chips render from this list automatically.

   id            unique slug, used as the React-less "key" when
                 rendering — doesn't need to match anything server-side
   kind          "free" | "paid"
   shelf         "free" | "flagship" | "tools" — the shelf the card sits
                 on in the Products page. Free things first (each is a
                 complete study or tool, given for an email), then the
                 paid studies as large cards, then the bundles, then the
                 software. A product with no shelf is not drawn.
   rank          optional — its place on that shelf, lowest first.
                 Unranked cards follow, in the order of this list
   label         short "kind · size" line for the small cards: the free
                 and tools shelves, and "More from the library" on the
                 product pages. The large flagship cards show `badge`
   short         one sentence for the same small cards. The large
                 flagship cards show the full `blurb`
   group         "research" | "tools" — what kind of thing it is. No
                 longer drawn on the Products page (the shelves replaced
                 the category chips in the 2026-11 redesign); kept as
                 the record of what each product is
   alsoIn        optional — further kinds it also counts as (the
                 Checklist and Special Situations are both something you
                 read and something you work with)
   badge         small pill of text shown above the title (edition,
                 format, etc.)
   title/blurb   shown as-is on the card
   priceDisplay  a plain display string ("Free", "₹399", "Coming soon")
                 — never used for charging
   priceWas      optional struck-through "was" price string
   priceFrom     optional — true renders "From ₹399", for a product
                 whose page sells more than one tier
   reviewIds     optional — every shop-worker id whose reviews and owner
                 count belong to this card, for a page that sells the same
                 thing at two tiers (the checklist with and without the AI
                 skill, say). Defaults to [cartId || id]. Ratings pool across
                 the list; people are taken as the MAX of it, never the sum,
                 because one person can hold both tiers.
   cartId        optional — the CART_ITEMS id this card sells. When set,
                 the price on the card is read from CART_ITEMS and
                 repainted by the ₹/$ toggle, so a US visitor sees $
                 on every card rather than only the two the legacy
                 /pricing route happens to know about. Omit for free
                 products, which have no price to convert.
   image         path to a card image, or omit for no image
   url           the product's own page — omit only when comingSoon
   cta           link text shown on the card (defaults if omitted)
   comingSoon    true = no url yet; the card renders a small "notify
                 me" email capture (posts to the shop worker's /lead)
                 instead of a link
   anchorId      optional — an id= to put on the rendered card, for
                 old links/search-index entries that point at a
                 specific product (e.g. "#product")
   ============================================================ */
/* Order is the funnel, not the price list: the free studies come first
   (the Triveni kit ahead of the power-sector screen), then
   the paid studies, with the buyback study beside Special Situations because a
   reader of one is the likeliest buyer of the other, then the two Triveni
   cards adjacent so the preview and the full kit read as one offer.

   Two categories, not three, since 2026-09-30. "Sector" and "Single company"
   held one product each, which made a growing shop look empty; a company deep
   dive is research as much as a sector study is, and the badges already say
   which kind each one is. */
const PRODUCTS = [
  /* ---- RESEARCH ---- */
  {
    id:           "epc",
    kind:         "paid",
    shelf:        "flagship",
    rank:         5,
    label:        "Book + data · 495 pages",
    short:        "How EPC works in Indian renewables, from first principles to valuing a listed contractor.",
    group:        "research",
    badge:        "Book + data · 495 pages · Nov 2026",
    title:        "Solar, Wind & BESS EPC Decoded",
    blurb:        "How engineering, procurement and construction works in Indian renewables, from first principles to valuing a listed contractor. 29 chapters, 19 companies studied in depth, and one real plant followed from tender to tariff.",
    priceDisplay: "₹399",
    priceFrom:    true,
    reviewIds:    ["epc", "epc-data"],
    cartId:       "epc",
    image:        "/assets/covers/epc-3d.webp",
    url:          "/renewable-epc",
    cta:          "View both tiers"
  },
  {
    id:           "td",
    kind:         "paid",
    shelf:        "flagship",
    rank:         4,
    label:        "Report + map · 339 pages",
    short:        "Every machine and part of India's grid, from the science up, and the listed companies that make it.",
    group:        "research",
    badge:        "Report · map + Excel · 339 pages · Dec 2026",
    title:        "Transmission, Distribution & Transformers Explained",
    blurb:        "A big power transformer weighs as much as three hundred cars, wastes less than half a percent of what goes through it and has a waiting list of up to two years. This opens up every machine on India's grid, part by part: what it does, what it is made of, why that material, how it fails and which listed company makes it. 14 chapters, 222 pictures and charts, no engineering needed.",
    priceDisplay: "₹399",
    reviewIds:    ["td", "td-map", "td-both"],
    cartId:       "td",
    image:        "/assets/covers/td-3d.webp",
    url:          "/transmission-distribution",
    cta:          "View all three tiers"
  },
  {
    id:           "power-map",
    kind:         "paid",
    shelf:        "flagship",
    rank:         6,
    label:        "Map · PDF + Excel",
    short:        "All 572 listed companies in Indian power and energy, sorted into 58 segments, in a PDF and an Excel workbook.",
    group:        "research",
    badge:        "PDF + Excel · 572 companies · Dec 2026",
    title:        "The Indian Power Sector, Mapped",
    blurb:        "Every listed company on the chain from the coal pit to the meter, placed by what actually earns its revenue: 572 companies in 58 segments, each with its niche, how exposed it is, its business model and the main numbers. A 103-page PDF and an Excel workbook you can filter.",
    priceDisplay: "₹149",
    cartId:       "power-map",
    image:        "/assets/covers/power-map-3d.webp",
    url:          "/power-sector-map",
    cta:          "See what's inside"
  },
  /* Free since 2026-11. A company deep dive is single-company research, which
     cannot be sold without a SEBI research-analyst registration, so the whole
     kit is given away. The 10-page preview card it used to have is gone. */
  {
    id:           "ttl",
    kind:         "free",
    shelf:        "free",
    label:        "Report kit · 4 files",
    short:        "A 172-page dossier, a management report card, a working model and an answered checklist.",
    group:        "research",
    badge:        "Free deep dive · 4 files",
    title:        "Triveni Turbine — Full Report Kit",
    blurb:        "1,200+ primary sources synthesised into a 172-page dossier, a management report card, a working financial model and an answered checklist. Everything needed to form your own view, free.",
    priceDisplay: "Free",
    image:        "/assets/covers/ttl-3d.webp",
    url:          "/ttl#get",
    cta:          "Get the free kit"
  },
  {
    id:           "deck",
    kind:         "free",
    shelf:        "free",
    label:        "Screen · 160+ pages",
    short:        "Two pages on every listed name in the power chain, through one Munger–Buffett filter.",
    group:        "research",
    badge:        "Free download · 160+ pages · 70 stocks",
    /* Renamed 2026-11 from "The Indian Power Sector — A Value Investor's
       Screen": beside "The Indian Power Sector — A Value Investor's Field
       Guide" the two cards read as one product. The new name leads with the
       number and the word "stocks". */
    title:        "70 Indian Power Stocks, Screened",
    blurb:        "Two pages on every listed name in India's power chain — the business, the moat, the numbers, the red flags — put through one Munger–Buffett filter. The five that pass, and the names you missed.",
    priceDisplay: "Free",
    image:        "/assets/covers/deck-3d.webp",
    url:          "/deck",
    cta:          "Get the free deck"
  },
  {
    id:           "field-guide",
    kind:         "paid",
    shelf:        "flagship",
    rank:         3,
    label:        "Book + dataset · 419 pages",
    short:        "All 194 listed companies across India's power value chain, from first principles, built from 162 filings.",
    group:        "research",
    badge:        "Digital book + dataset · 2026 Edition",
    title:        "The Indian Power Sector — A Value Investor's Field Guide",
    blurb:        "419 pages mapping all 194 listed companies across India's power value chain — from first principles, for investors with zero energy background. Built from 162 primary filings, not headlines.",
    priceDisplay: "₹299",
    priceWas:     "₹599",
    reviewIds:    ["book", "bundle"],
    cartId:       "book",
    image:        "/assets/covers/field-guide-3d.webp",
    url:          "/field-guide",
    cta:          "View details & buy",
    anchorId:     "product"
  },
  {
    id:           "buybacks",
    kind:         "paid",
    shelf:        "flagship",
    rank:         1,
    label:        "Report + data · 606 buybacks",
    short:        "Every tender and open-market buyback since 2005, read off 2,337 SEBI filings, with a seven-step playbook.",
    group:        "research",
    badge:        "Research report + data · 606 buybacks · 2005–2026",
    title:        "Indian Buybacks Decoded",
    blurb:        "Every tender and open-market buyback in India since 2005, read off 2,337 SEBI filings and backtested trade by trade. What actually decides your acceptance, when to buy, when to stay away — and a seven-step playbook for the next one.",
    priceDisplay: "₹299",
    priceFrom:    true,
    reviewIds:    ["buybacks", "buybacks-data"],
    cartId:       "buybacks",
    image:        "/assets/covers/buybacks-3d.webp",
    url:          "/indian-buybacks",
    cta:          "View both tiers"
  },
  {
    id:           "sss",
    kind:         "paid",
    shelf:        "flagship",
    rank:         2,
    label:        "Playbook + scanner bot",
    short:        "How fourteen kinds of Indian deal actually pay, costs and tax worked in full, plus an optional scanner bot.",
    group:        "research",
    alsoIn:       ["tools"],
    badge:        "Playbook · scanner bot · both · 2026",
    title:        "Special Situations — Playbook & Scanner",
    blurb:        "Twenty-two chapters on how buybacks, open offers, delistings, demergers and ten other deal types actually pay, costs and tax worked in full. The scanner tier reads both exchanges every morning and prices every live situation to your phone.",
    priceDisplay: "₹299",
    priceFrom:    true,
    reviewIds:    ["sss-playbook", "sss-scanner", "sss-bot"],
    cartId:       "sss-playbook",
    image:        "/assets/covers/special-situations-3d.webp",
    url:          "/special-situations",
    cta:          "View all three tiers"
  },
  {
    id:           "checklist",
    kind:         "paid",
    shelf:        "tools",
    rank:         2,
    label:        "Framework · 594 questions",
    short:        "Thirteen parts in the order they have to be asked, an 18-sheet tracker and an optional AI skill.",
    group:        "research",
    alsoIn:       ["tools"],
    badge:        "Framework · 2026 Edition",
    title:        "The Master Investment Checklist",
    blurb:        "594 questions across 13 parts, in the order they actually have to be asked — the working discipline of Munger, Buffett and Li Lu, with a genuine India layer. Ships with an 18-sheet tracker, and an AI-skill tier that gathers the source material for you.",
    priceDisplay: "₹149",
    priceFrom:    true,
    reviewIds:    ["checklist", "checklist-ai"],
    cartId:       "checklist",
    image:        "/assets/covers/checklist-3d.webp",
    url:          "/checklist",
    cta:          "View both tiers"
  },

  /* ---- TOOLS & SKILLS ----
     The Checklist and Special Situations cards also show under this chip --
     see alsoIn on them above.
     The free tools lead the group on purpose. Someone who installs one of them
     has already trusted software from this site with their own machine, which
     is a far shorter step to a paid tool than a cold price tag is. */
  {
    id:           "fin-model",
    kind:         "free",
    shelf:        "free",
    label:        "AI skill · Excel",
    short:        "An eight-sheet Excel valuation with a live dashboard, built by your AI assistant.",
    group:        "tools",
    badge:        "Free AI skill · Windows + Excel",
    title:        "Interactive Excel Financial Model Generator",
    blurb:        "Hand your AI assistant the numbers and get back an eight-sheet Excel valuation with a live dashboard, scenario switch and macro buttons. Every cell is a real formula — nothing is computed inside a macro, nothing is hard-coded.",
    priceDisplay: "Free",
    image:        "/assets/covers/fin-model-3d.webp",
    url:          "/fin-model",
    cta:          "Get it free"
  },
  {
    id:           "html-to-mp4",
    kind:         "free",
    shelf:        "free",
    label:        "App · Windows",
    short:        "Renders an HTML animation to a frame-perfect MP4. No screen recording, no watermark.",
    group:        "tools",
    badge:        "Free · Windows + Chrome",
    title:        "HTML to MP4 Studio",
    blurb:        "Point it at an HTML animation and it renders a frame-perfect MP4. A virtual clock advances the animation one frame at a time, so nothing stutters however busy your machine is — no screen recording, no watermark, no upload.",
    priceDisplay: "Free",
    image:        "/assets/covers/html-to-mp4-3d.webp",
    url:          "/html-to-mp4",
    cta:          "Get it free"
  },
  {
    id:           "ipo-bot",
    kind:         "paid",
    shelf:        "tools",
    rank:         1,
    label:        "Bot · SEBI + NSE + BSE",
    short:        "Turns a new offer document into a research note: 500+ pages read, all 39 statements re-added.",
    group:        "tools",
    badge:        "Automated research · SEBI + NSE + BSE",
    title:        "Auto IPO Analyser Bot",
    blurb:        "It sweeps SEBI, the NSE and the BSE each morning for new offer documents and turns the one you tick into a real research note — 500+ pages read, all 39 statements re-added by arithmetic, every figure traced back to a page in the filing.",
    priceDisplay: "₹299",
    cartId:       "ipo-bot",
    image:        "/assets/covers/ipo-bot-3d.webp",
    url:          "/ipo-bot",
    cta:          "View details & buy"
  },
  {
    id:           "transcriber",
    kind:         "paid",
    shelf:        "tools",
    label:        "Windows app · offline",
    short:        "Audio or video to clean text, speakers told apart, on your own CPU.",
    group:        "tools",
    badge:        "Windows app · 100% offline",
    title:        "Offline Transcriber",
    blurb:        "Drag in audio or video and get clean text back, with speakers told apart and word-level subtitles — on your own CPU, with the network cable out. Eight export formats, and re-exporting an hour-long recording never costs a second run.",
    priceDisplay: "₹199",
    cartId:       "transcriber",
    image:        "/assets/covers/transcriber-3d.webp",
    url:          "/transcriber",
    cta:          "View details & buy"
  },
  {
    id:           "any2md",
    kind:         "paid",
    shelf:        "tools",
    label:        "Windows app · offline",
    short:        "A whole folder to clean Markdown in seconds, so an AI reads a prospectus for 3.7× fewer tokens.",
    group:        "tools",
    badge:        "Windows app · 100% offline",
    title:        "Any2MD — Markdown Converter",
    blurb:        "Point it at a folder and get the whole tree back as clean Markdown in seconds. Twelve families of input, OCR built in, nothing uploaded — and a 571-page prospectus costs an AI 3.7× fewer tokens to read.",
    priceDisplay: "₹199",
    cartId:       "any2md",
    image:        "/assets/covers/any2md-3d.webp",
    url:          "/markdown-converter",
    cta:          "View details & buy"
  }
];
/* ============================================================ */

/* ============================================================
   ⭐ JOURNEY — the interactive path on the About page, and the
   short teaser rail on the home page. Add, remove or reword an
   entry here and both redraw themselves; nothing in the HTML
   needs touching.

   Nodes alternate left and right down the page by POSITION, not
   by category — an era made entirely of exams would otherwise
   draw a straight line down one side instead of a path. Which
   kind of milestone it is shows in the dot and the tag instead.

   era     the heading for a block of nodes
   when    the era's date range
   blurb   one line under the era heading
   nodes[]
     year    small date label on the card
     lane    "edu" | "work" — colours the dot, sets the tag
     title   the milestone
     meta    one line of supporting fact (score, firm, scale)
     detail  optional HTML shown when the card is expanded
     href    optional — makes the whole card a link instead
     cta     link text, when href is set
     highlight  true for the eight milestones the About page shows by
             default; "Show the full record" reveals the rest
   ============================================================ */
const JOURNEY = [
  {
    era:   "Foundations",
    when:  "2019 — 2022",
    blurb: "Commerce, then the CA exams — each one cleared at the first attempt.",
    nodes: [
      {
        year: "2019", lane: "edu",
        title: "2nd PUC — KSEAB",
        meta:  "94.67% · passed with distinction"
      },
      {
        year: "2020", lane: "edu",
        title: "CA Foundation — ICAI",
        meta:  "323/400 (80.75%) · first attempt, with distinction",
        detail: "<p>The entry exam to the Chartered Accountancy course. Cleared at the " +
                "first attempt with a distinction, which is where the pattern for " +
                "everything after it starts.</p>"
      },
      {
        year: "2022", lane: "edu",
        title: "CA Intermediate — ICAI",
        meta:  "486/800 (60.75%) · first attempt",
        detail: "<p>Advanced Accounting · Corporate &amp; Other Laws · Taxation · " +
                "Cost and Management Accounting · Auditing · Financial Management " +
                "and Economics for Finance.</p>"
      },
      {
        year: "2022", lane: "edu",
        title: "B.Com — Accounting &amp; Finance",
        meta:  "Vidyavahini First Grade College, Tumakuru University · 8.74 CGPA, first class with distinction"
      }
    ]
  },
  {
    era:   "The public apprenticeship",
    when:  "2021 — 2023",
    blurb: "Three years of writing equity research in the open, before anyone was paying for it.",
    nodes: [
      {
        year: "Oct 2021 — May 2023", lane: "work",
        title: "Financial Odyssey",
        meta:  "80 write-ups · 255 subscribers",
        detail: "<p>A self-published blog on Indian listed companies, written alongside " +
                "the CA exams. Eighty pieces over eighteen months: company breakdowns, " +
                "monthly links digests and running notes on what the filings actually " +
                "said. It is where the habit of going to the primary document first " +
                "was formed.</p>" +
                "<p><a class=\"link-arrow\" href=\"https://financialodysseydotcom.wordpress.com/\" " +
                "target=\"_blank\" rel=\"noopener\">Read the archive <span class=\"arrow\">→</span></a></p>"
      },
      {
        year: "2022 — 2023", lane: "work",
        title: "Writing for Tickertape Spaces",
        meta:  "Six months · equity research for a retail investor audience",
        detail: "<p>Six months writing company and sector pieces for Tickertape's " +
                "Spaces platform — the first time the research had an editor and a " +
                "deadline attached to it.</p>"
      },
      {
        year: "2021 — 2023", lane: "work",
        title: "Quora — 700,000+ views",
        meta:  "Answers on valuation, Indian markets and the CA route",
        detail: "<p>Long-form answers on investing and the CA path, read over seven " +
                "hundred thousand times. Writing for an audience that will simply " +
                "leave if a paragraph does not earn its place is its own training.</p>"
      }
    ]
  },
  {
    era:   "Articleship",
    when:  "Mar 2023 — Mar 2026",
    blurb: "Three years inside the books of six businesses — and the automation that changed how a branch worked.",
    nodes: [
      {
        year: "Mar 2023 — Mar 2026", lane: "work",
        highlight: true,
        title: "Article Trainee — K C Mehta &amp; Co LLP",
        meta:  "Bengaluru · Incubation Support Service · six client businesses",
        href:  "/experience",
        cta:   "The full three years"
      },
      {
        year: "During articleship", lane: "work",
        title: "Grant-utilisation audit for an overseas donor",
        meta:  "A major Bengaluru university's non-profit wing",
        detail: "<p>Appointed on behalf of the foreign donor — not the recipient — to " +
                "test whether a major Bengaluru university's non-profit wing was " +
                "actually spending the grant on what the agreement said, and meeting " +
                "the legal conditions attached to it. Reporting to the party whose " +
                "money is at risk changes what the work is for.</p>" +
                "<p><a class=\"link-arrow\" href=\"/experience#donor-audit\">" +
                "How it was done <span class=\"arrow\">→</span></a></p>"
      },
      {
        year: "During articleship", lane: "work",
        highlight: true,
        title: "Automated the branch's routine work",
        meta:  "Email and invoices straight into Tally · GST reconciliation · monthly MIS",
        detail: "<p>Designed and implemented AI automation for the firm's Bengaluru " +
                "branch: email and scanned invoices and vouchers turned directly into " +
                "Tally entries, Excel systems for payment runs, inventory tracking and " +
                "GST reconciliation between books and returns, and a monthly MIS that " +
                "builds itself.</p>" +
                "<p><a class=\"link-arrow\" href=\"/experience#automation\">" +
                "What was built <span class=\"arrow\">→</span></a></p>"
      },
      {
        year: "During articleship", lane: "work",
        title: "Stock audit, single-handed",
        meta:  "Entrusted with the whole engagement · delivered to the manager's expectations",
        detail: "<p>Handed an entire stock audit alone and asked to bring it in. " +
                "Separately, and without being asked, redesigned a client's monthly " +
                "business report to carry cash-flow analysis, ratio analysis and " +
                "charts — a change senior management kept.</p>"
      }
    ]
  },
  {
    era:   "Charter track",
    when:  "2023 — 2027",
    blurb: "The CFA charter alongside the CA finals — and, briefly, a shot at the Officers Training Academy.",
    nodes: [
      {
        year: "2023 & 2024", lane: "edu",
        title: "AFCAT and CDS cleared · SSB at OTA Chennai",
        meta:  "AFCAT 2023 · CDS 2023 and 2024 · Services Selection Board interview",
        detail: "<p>Cleared the Air Force Common Admission Test in 2023 and the Combined " +
                "Defence Services examination in both 2023 and 2024, and went through " +
                "the five-day Services Selection Board interview for the Officers " +
                "Training Academy, Chennai.</p>"
      },
      {
        year: "Feb 2024", lane: "edu",
        title: "CFA Level I",
        meta:  "Passed at the first attempt · above the 90th percentile",
        detail: "<p>Ethics, quantitative methods, economics, financial reporting, " +
                "corporate issuers, equity, fixed income, derivatives, alternatives " +
                "and portfolio management.</p>"
      },
      {
        year: "May 2025", lane: "edu",
        highlight: true,
        title: "Passed CFA Level II",
        meta:  "Valuation and applied analysis",
        detail: "<p>The level where the syllabus stops describing instruments and starts " +
                "valuing them: equity valuation models, fixed-income analytics, " +
                "derivatives pricing and financial-statement quality.</p>"
      },
      {
        year: "May 2027", lane: "edu", upcoming: true,
        highlight: true,
        title: "CA Final — upcoming",
        meta:  "Both groups · ICAI",
        detail: "<p>Both groups of the CA Final, to be sat in May 2027, with the " +
                "three-year articleship already complete.</p>"
      }
    ]
  },
  {
    era:   "Independent research",
    when:  "2025 — now",
    blurb: "Long-form research, the AI tools that run it, two publications and a channel — all of it built from primary sources.",
    nodes: [
      {
        year: "2025 — 2026", lane: "work",
        highlight: true,
        title: "The Indian Power Sector — A Value Investor's Field Guide",
        meta:  "419 pages · 194 listed companies · 162 primary filings",
        href:  "/work/power-sector-field-guide",
        cta:   "See the work"
      },
      {
        year: "2026", lane: "work",
        highlight: true,
        title: "Triveni Turbine — a company deep dive",
        meta:  "172-page dossier · 1,200+ primary sources · 30 defects found in the public record",
        href:  "/work/triveni-turbine",
        cta:   "See the work"
      },
      {
        year: "2026", lane: "work",
        title: "The Master Investment Checklist",
        meta:  "594 questions · 13 parts · an 18-sheet tracker",
        href:  "/work/master-investment-checklist",
        cta:   "See the work"
      },
      {
        year: "2026", lane: "work",
        title: "Two Substack publications",
        meta:  "Business and industry breakdowns · plus a tracker for every new listing",
        href:  "/blog",
        cta:   "Read the writing"
      },
      {
        year: "May 2026", lane: "work",
        title: "The YouTube channel",
        meta:  "43 videos on India's energy sector and how to read a company",
        href:  "/youtube",
        cta:   "Watch"
      },
      {
        year: "2026", lane: "work",
        title: "Special Situations Playbook and Scanner",
        meta:  "22 chapters · 14 deal types · a bot that sweeps the NSE and BSE every morning",
        href:  "/work/special-situations-scanner",
        cta:   "See the work"
      },
      {
        year: "Sep 2026", lane: "work", highlight: true,
        title: "Indian Buybacks Decoded",
        meta:  "606 buybacks · 2,337 SEBI filings · a rule tested out of sample",
        href:  "/work/indian-buybacks",
        cta:   "See the work"
      },
      {
        year: "Nov 2026", lane: "work",
        title: "Solar, Wind &amp; BESS EPC Decoded",
        meta:  "495 pages · 29 chapters · 19 company studies",
        href:  "/work/renewable-epc",
        cta:   "See the work"
      }
    ]
  }
];

/* The home page's "path so far": eight milestones in one row on a laptop,
   a list on a phone. The short version of JOURNEY above, not a second
   source: change a fact there first, then here. */
const HOME_PATH = [
  { when: "2020",     title: "CA Foundation",               note: "80.75%, first attempt, with distinction" },
  { when: "2021",     title: "Financial Odyssey",           note: "80 write-ups, 255 subscribers" },
  { when: "Mar 2023", title: "Articleship",                 note: "K C Mehta & Co, six client businesses" },
  { when: "Feb 2024", title: "CFA Level I",                 note: "First attempt, above the 90th percentile" },
  { when: "May 2025", title: "Passed CFA Level II",         note: "Valuation and applied analysis" },
  { when: "2025–26",  title: "Field Guide · Triveni",       note: "419-page sector guide, 172-page dossier" },
  { when: "2026",     title: "Buybacks · Scanner",          note: "606 buybacks, a daily bot" },
  { when: "May 2027", title: "CA Final",                    note: "Both groups", upcoming: true }
];
/* ============================================================ */

/* The case studies, for site search. Generated, like the pages themselves,
   from tools/case_study_data.py: edit that file and run
   python tools/build-case-studies.py. */
/* work:data -- generated by tools/build-case-studies.py from tools/case_study_data.py */
const WORK_SEARCH = [
  {
    "title": "Case study: Indian Buybacks Decoded",
    "type": "work",
    "url": "/work/indian-buybacks",
    "keywords": "buybacks buyback tender open market acceptance ratio premium coverage sebi backtest event driven special situations case study event-driven analysis backtesting data analysis statistical testing primary-source research report writing",
    "snippet": "Median acceptance fell from 95% in 2012–19 to 43% since 2020, and the premium is what pulls the crowd in."
  },
  {
    "title": "Case study: Special Situations Scanner",
    "type": "work",
    "url": "/work/special-situations-scanner",
    "keywords": "special situations scanner bot telegram buyback open offer delisting rights demerger merger playbook verdict engine ai agent automation case study event-driven analysis cost & tax modelling position sizing ai agents & automation primary-source research report writing",
    "snippet": "In the worked example a +12.4% headline spread becomes +7.1% after costs and tax. It prices what you keep."
  },
  {
    "title": "Case study: Triveni Turbine: A Deep Dive",
    "type": "work",
    "url": "/work/triveni-turbine",
    "keywords": "triveni turbine dossier steam turbine forensic management report card financial model checklist company deep dive case study forensic accounting financial modelling moat analysis management assessment primary-source research report writing",
    "snippet": "Thirty places where the primary record contradicts itself, named and logged rather than smoothed over."
  },
  {
    "title": "Case study: Power Sector Field Guide",
    "type": "work",
    "url": "/work/power-sector-field-guide",
    "keywords": "power sector field guide india energy value chain coal solar wind hydro transmission distribution discoms storage exchange iex financiers pfc rec valuation sector research case study sector research industry analysis valuation primary-source research data analysis report writing",
    "snippet": "194 listed companies mapped across fifteen links, each explained from the physics up."
  },
  {
    "title": "Case study: Solar, Wind & BESS EPC Decoded",
    "type": "work",
    "url": "/work/renewable-epc",
    "keywords": "renewable epc solar wind bess battery storage contractor sterling wilson waaree suzlon inox seci rajnandgaon databook valuation sector research case study sector research financial modelling valuation forensic accounting data analysis report writing",
    "snippet": "One real plant, ₹944.67 crore line by line, followed through 29 chapters and 19 company studies."
  },
  {
    "title": "Case study: 70 Indian Power Stocks, Screened",
    "type": "work",
    "url": "/work/70-power-stocks",
    "keywords": "70 power stocks screen tearsheets moat earned granted munger buffett quality investibility deck sector screen case study equity screening moat analysis valuation sector research",
    "snippet": "With the arms dealers: the engine, cable, turbine and conductor makers, not the utilities, grids or lenders."
  },
  {
    "title": "Case study: The Master Investment Checklist",
    "type": "work",
    "url": "/work/master-investment-checklist",
    "keywords": "master investment checklist munger buffett li lu kill switch scorecard forensic india 594 questions tracker framework case study investment process forensic accounting risk analysis ai tooling",
    "snippet": "594 questions in 13 parts, run as sequential kill switches rather than a scorecard."
  },
  {
    "title": "Case study: Auto IPO Analyser Bot",
    "type": "work",
    "url": "/work/ipo-analyser-bot",
    "keywords": "ipo analyser bot drhp rhp prospectus sebi nse bse sme telegram research note scorecard red flags automation ai tool case study ai agents & automation financial statement analysis ipo analysis data validation",
    "snippet": "A daily sweep that reads the whole prospectus, re-adds every subtotal and ranks the red flags first."
  },
  {
    "title": "Case study: Interactive Excel Model Generator",
    "type": "work",
    "url": "/work/excel-model-generator",
    "keywords": "excel model generator financial model dcf wacc sensitivity scenarios dashboard vba macros ai skill valuation case study financial modelling dcf valuation excel & vba ai tooling model testing",
    "snippet": "Eight sheets where every number is a live formula; the macros only move inputs and read outputs."
  }
];
/* /work:data */

/* ============================================================
   LEAD CAPTURE — shared submit/success/error wiring for any
   "email in, POST /lead out" form on the site. Both the Products
   page's "notify me" coming-soon card and pitch-deck.html's deck-
   download form configure this ONE function rather than each
   duplicating fetch/disable/re-enable logic. It's declared here,
   outside the IIFE below, specifically so a page-local inline
   <script> (pitch-deck.html) can call it directly as a global,
   the same way it already reads the global CONFIG. The upcoming
   site-wide slide-in lead magnet (a later task) should call this
   too — that's the whole point of pulling it out now rather than
   writing a third near-copy later.

   opts:
     form            the <form> element (submit listener goes here)
     emailInput      the email <input> inside it
     submitBtn       the submit <button> inside it
     statusEl        element to receive status/error text (may be
                     omitted if the page has nowhere to show one)
     product         string sent as the "product" field in the
                     POST body
     onSuccess(data, email)
                     called once the worker responds {ok:true, ...}.
                     Each page decides its own success UI from here
                     (a plain confirmation line vs. a real download
                     link + auto-download) — this function never
                     hardcodes that part.
     comingSoonMessage  shown (and the form disabled) when
                        CONFIG.shopWorkerUrl is blank. Defaults to
                        "Coming soon — check back shortly."
     sendingLabel       button text while the request is in flight.
                        Defaults to "Sending…"

   Error handling: a valid {ok:false, error:"..."} response from the
   worker has its error text shown as-is (that message IS meant for
   the visitor). A network failure or a response body that isn't
   valid JSON shows a friendly generic line instead — never a raw
   exception/parse-error string.
   ============================================================ */
function wireLeadCapture(opts) {
  var form = opts.form;
  var emailInput = opts.emailInput;
  var btn = opts.submitBtn;
  var statusEl = opts.statusEl;
  var product = opts.product;
  var onSuccess = opts.onSuccess;
  var comingSoonMessage = opts.comingSoonMessage || "Coming soon — check back shortly.";
  var sendingLabel = opts.sendingLabel || "Sending…";
  var GENERIC_ERROR = "Something went wrong — please try again in a moment.";

  var api = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");

  if (!api) {
    // Shop worker not deployed yet — disable rather than let a fetch
    // to an empty URL fail ugly.
    emailInput.disabled = true;
    btn.disabled = true;
    if (statusEl) statusEl.textContent = comingSoonMessage;
    return;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = emailInput.value.trim();
    if (!email) return;

    var label = btn.innerHTML;
    emailInput.disabled = true;
    btn.disabled = true;
    btn.textContent = sendingLabel;
    if (statusEl) statusEl.textContent = "";

    function fail(message) {
      emailInput.disabled = false;
      btn.disabled = false;
      btn.innerHTML = label;
      if (statusEl) statusEl.textContent = message;
    }

    fetch(api + "/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, product: product, consent: true })
    })
      .then(function (r) {
        return r.json().then(
          function (d) {
            if (d && d.ok) {
              track("lead_submit", { product: product });
              onSuccess(d, email);
            } else {
              // A real error response FROM the worker — this message
              // is meant for the visitor, so show it verbatim.
              fail((d && d.error) || GENERIC_ERROR);
            }
          },
          function () {
            // Response body wasn't valid JSON — not a visitor-facing
            // message, so don't surface the parse exception.
            fail(GENERIC_ERROR);
          }
        );
      })
      .catch(function () {
        // Network failure (offline, CORS, DNS, etc.) — same rule,
        // no raw exception text shown to the visitor.
        fail(GENERIC_ERROR);
      });
  });
}

/* ============================================================
   ⭐ BUNDLES — must mirror the BUNDLES table in
   Payment System/shop-worker.js. The worker is the authority on
   what is actually charged; these numbers exist only to show the
   offer before the buyer commits, so if you change a price there,
   change it here too or the popup will advertise a figure Razorpay
   then contradicts.

   `price`/`list` are in the smallest unit (paise, cents) for the
   same reason the worker uses them: no floating-point rupees.
   ============================================================ */
const BUNDLES = [
  /* Four ready-made orders. Any OTHER combination is built in the cart popup,
     which prices it at the same 10% -- these exist because "everything of one
     kind" is a decision a buyer can make in one second, and building the same
     basket by hand is seven taps.

     The worker still knows the retired ids, so orders already in the database
     continue to resolve; this list only controls what is offered. */
  /* The two -v2 ids replaced bundle-ultimate and bundle-research on
     2026-09-30, when the buyback study joined them. New ids rather than new
     parts, because a buyer's library reads a bundle's contents live -- editing
     the old ones would have given everyone who already bought them the study
     for free. The worker keeps the old ids so those orders still resolve. */
  /* The -v3 ids replaced the -v2s on 2026-11, when Triveni went free, and the
     -v4 ids replaced those on 2026-12, when the EPC book came back and the T&D
     report arrived. Same reason for new ids every time.

     freeParts are delivered with the order at ₹0. Four of them here: the free
     research, and the two maps, which cost ₹149 each everywhere else. A cart
     that holds the bundle's parts and a map as well is still this bundle, see
     cartBundleFor(). In the worker the maps are called `gifts`. */
  {
    id:    "bundle-ultimate-v4",
    name:  "The Complete Research Library",
    blurb: "Every paid study published here, with the data wherever there is any. Both company maps and the free research come with it.",
    parts: ["bundle", "checklist-ai", "sss-playbook", "buybacks-data", "epc-data", "td"],
    freeParts: ["td-map", "power-map", "deck", "ttl"],
    price: { INR: 169900, USD: 4499 },
    list:  { INR: 239400, USD: 6394 }
  },
  {
    id:    "bundle-research-v4",
    name:  "The Research Starter",
    blurb: "The reading, without the software or the datasets: three studies of Indian power, the buyback study, a discipline and a strategy.",
    parts: ["book", "checklist", "sss-playbook", "buybacks", "epc", "td"],
    freeParts: ["td-map", "power-map", "deck", "ttl"],
    price: { INR: 129900, USD: 3599 },
    list:  { INR: 184400, USD: 5094 }
  },
  {
    id:    "bundle-energy",
    name:  "The Power Sector Bundle",
    blurb: "Everything here on Indian power: the Field Guide with its dataset and filings, the EPC book with its data book and model, and the grid report.",
    parts: ["bundle", "epc-data", "td"],
    freeParts: ["td-map", "power-map", "deck", "ttl"],
    price: { INR: 99900, USD: 2499 },
    list:  { INR: 129700, USD: 3197 }
  },
  {
    id:    "bundle-tools",
    name:  "Every Tool & Skill",
    blurb: "All five paid tools and both free ones — seven downloads, one payment.",
    parts: ["sss-bot", "ipo-bot", "transcriber", "any2md", "checklist-ai"],
    /* Delivered with the bundle but worth ₹0, so they are listed separately:
       they must be visible (a buyer should know what they are getting) without
       inflating the struck-through "list" price into a claim we can't stand up. */
    freeParts: ["html-to-mp4", "fin-model"],
    price: { INR: 119900, USD: 5099 },
    list:  { INR: 149500, USD: 6395 }
  }
];

/* Display names for the bundle parts. Kept separate from PRODUCTS above
   because "book" is the worker's id for the Field Guide while the catalog
   card calls it "field-guide" — the popup has to speak the worker's ids. */
const BUNDLE_PART_NAMES = {
  bundle:          "Indian Power Sector Field Guide — Complete Bundle (with 162 filings)",
  book:            "The Power Sector Field Guide",
  ttl:             "Triveni Turbine — Full Report Kit",
  checklist:       "The Master Investment Checklist",
  "checklist-ai":  "The Master Investment Checklist + AI Skill",
  "sss-playbook":  "The Special Situations Playbook",
  "sss-scanner":   "Special Situations Scanner Bot",
  "sss-bot":       "Special Situations Playbook + Scanner Bot",
  "ipo-bot":       "Auto IPO Analyser Bot",
  transcriber:     "Offline Transcriber",
  any2md:          "Any2MD — Markdown Converter",
  buybacks:        "Indian Buybacks Decoded",
  "buybacks-data": "Indian Buybacks Decoded — Data Edition",
  epc:             "Solar, Wind & BESS EPC Decoded",
  "epc-data":      "Solar, Wind & BESS EPC Decoded — Book + Data",
  td:              "Transmission, Distribution & Transformers Explained",
  "td-map":        "India T&D Equipment Map (PDF + Excel)",
  "td-both":       "Transmission, Distribution & Transformers — Report + Map",
  "power-map":     "The Indian Power Sector, Mapped (PDF + Excel)",
  /* The free products. They never appear in a cart -- only as free parts of
     a bundle, where the popup tags them "Free". */
  "html-to-mp4":   "HTML to MP4 Studio",
  "fin-model":     "Interactive Excel Model Generator",
  deck:            "70 Indian Power Stocks, Screened"
};

/* ============================================================
   ⭐ CART — the paid products a buyer can combine in the popup.

   This MUST mirror the ITEMS table in Payment System/shop-worker.js.
   The worker is the authority on what is actually charged; these
   numbers exist only to show the offer before the buyer commits, so
   if you change a price there, change it here too or the popup will
   advertise a figure Razorpay then contradicts.

   Prices are in the smallest unit (paise, cents) for the same reason
   the worker uses them: no floating-point rupees.

   `group` sections the popup ("Research" / "Tools & skills"). It is display-only -- the worker neither sends nor
   receives it -- and exists because ten ungrouped rows in one column was
   the thing that made a growing catalog feel like a chore to shop.

   The ₹499 "bundle" SKU IS here, directly under the ₹399 "book" it
   upgrades. The two are mutually exclusive (see CART_EXCLUSIVE) so a
   cart can never contain the same book twice -- which was the only
   real reason to keep it out, and is better solved by exclusion than
   by omission. Leaving it out meant the Field Guide page was the one
   product page where clicking Buy never offered the cart at all.

   ORDER MATTERS. A cart is named by joining its parts in this list's
   order, so this list must stay in the same relative order as MIXABLE
   in the worker, or the two will disagree about what a basket is
   called. Append or insert -- never reorder what is already here.
   ============================================================ */
const CART_ITEMS = [
  {
    /* Free since 2026-11 (SEBI: single-company research). Kept, first, so
       this list stays in step with MIXABLE and carts already sold still
       parse; `retired` keeps it out of the popup, and the worker no longer
       has a price for it. */
    id:    "ttl",
    retired: true,
    group: "research",
    name:  "Triveni Turbine — Full Report Kit",
    note:  "172-page dossier, report card, model, answered checklist",
    cover: "/assets/covers/ttl-3d.webp",
    price: { INR: 29900, USD: 1199 }
  },
  {
    id:    "book",
    group: "research",
    name:  "The Power Sector Field Guide",
    note:  "419 pages · all 194 listed companies in India's power chain",
    cover: "/assets/covers/field-guide-3d.webp",
    price: { INR: 29900, USD: 799 }
  },
  {
    id:    "bundle",
    group: "research",
    name:  "Indian Power Sector Field Guide — Complete Bundle",
    note:  "The Field Guide, plus the 194-company dataset and 162 filings (~2 GB)",
    cover: "/assets/covers/field-guide-3d.webp",
    price: { INR: 39900, USD: 999 }
  },
  {
    id:    "checklist",
    group: "tools",
    name:  "The Master Investment Checklist",
    note:  "594 questions · 13 parts · 18-sheet tracker",
    cover: "/assets/covers/checklist-3d.webp",
    price: { INR: 14900, USD: 699 }
  },
  {
    id:    "checklist-ai",
    group: "tools",
    name:  "Master Investment Checklist + AI Skill",
    note:  "The checklist, plus the AI skill that gathers the source material",
    cover: "/assets/covers/checklist-3d.webp",
    price: { INR: 29900, USD: 1199 }
  },
  {
    id:    "sss-playbook",
    group: "tools",
    name:  "The Special Situations Playbook",
    note:  "22 chapters · 14 deal types · costs and tax worked in full",
    cover: "/assets/covers/special-situations-3d.webp",
    price: { INR: 29900, USD: 799 }
  },
  {
    id:    "sss-bot",
    group: "tools",
    name:  "Special Situations Playbook + Scanner Bot",
    note:  "The Playbook, plus the bot that prices both exchanges each morning",
    cover: "/assets/covers/special-situations-3d.webp",
    price: { INR: 49900, USD: 1199 }
  },
  {
    id:    "ipo-bot",
    group: "tools",
    name:  "Auto IPO Analyser Bot",
    note:  "Every new SEBI, NSE and BSE filing, read and reconciled for you",
    cover: "/assets/covers/ipo-bot-3d.webp",
    price: { INR: 29900, USD: 799 }
  },
  {
    id:    "transcriber",
    group: "tools",
    name:  "Offline Transcriber",
    note:  "Speech to text on your own CPU · speakers labelled · 8 formats out",
    cover: "/assets/covers/transcriber-3d.webp",
    price: { INR: 19900, USD: 1599 }
  },
  {
    id:    "any2md",
    group: "tools",
    name:  "Any2MD — Markdown Converter",
    note:  "Any file, any site, any folder → clean Markdown, offline",
    cover: "/assets/covers/any2md-3d.webp",
    price: { INR: 19900, USD: 1599 }
  },
  /* APPENDED, and it has to stay appended. This list and MIXABLE in the worker
     name a basket by joining its parts in list order, so the two must agree
     exactly -- test-cart-parity.mjs fails the build if they drift. Inserting
     sss-scanner next to its two sibling tiers, where it belongs on screen,
     would have renamed every cart already sold. So it sits here, and
     groupHtml() puts it back beside them for display. */
  {
    id:    "sss-scanner",
    group: "tools",
    name:  "Special Situations Scanner Bot",
    note:  "The bot on its own · both exchanges priced every morning",
    cover: "/assets/covers/special-situations-3d.webp",
    price: { INR: 39900, USD: 999 }
  },
  /* Appended for the same reason as sss-scanner above. */
  {
    id:    "buybacks",
    group: "research",
    name:  "Indian Buybacks Decoded",
    note:  "94-page report · 606 buybacks · a 7-step playbook + 2 checklists",
    cover: "/assets/covers/buybacks-3d.webp",
    price: { INR: 29900, USD: 799 }
  },
  {
    id:    "buybacks-data",
    group: "research",
    name:  "Indian Buybacks Decoded — Data Edition",
    note:  "The report, plus 2 dashboards, 2 study workbooks and 2 clean datasets",
    cover: "/assets/covers/buybacks-3d.webp",
    price: { INR: 49900, USD: 1199 }
  },
  /* Appended 2026-11, for the same reason as sss-scanner. */
  {
    id:    "epc",
    group: "research",
    name:  "Solar, Wind & BESS EPC Decoded",
    note:  "495 pages · 29 chapters · 19 company studies",
    cover: "/assets/covers/epc-3d.webp",
    price: { INR: 39900, USD: 999 }
  },
  {
    id:    "epc-data",
    group: "research",
    name:  "Solar, Wind & BESS EPC Decoded — Book + Data",
    note:  "The book, plus the 50-sheet DataBook and the valuation model template",
    cover: "/assets/covers/epc-3d.webp",
    price: { INR: 49900, USD: 1199 }
  },
  /* Appended 2026-12, for the same reason as sss-scanner. */
  {
    id:    "td",
    group: "research",
    name:  "Transmission, Distribution & Transformers Explained",
    note:  "339 pages · 14 chapters · 222 pictures, diagrams and charts",
    cover: "/assets/covers/td-3d.webp",
    price: { INR: 39900, USD: 999 }
  },
  {
    id:    "td-map",
    group: "research",
    name:  "India T&D Equipment Map",
    note:  "193 listed companies in 17 grid product categories · PDF + Excel",
    cover: "/assets/covers/td-3d.webp",
    price: { INR: 14900, USD: 699 }
  },
  {
    id:    "td-both",
    group: "research",
    name:  "Transmission, Distribution & Transformers — Report + Map",
    note:  "The report, plus the 193-company map in PDF and Excel",
    cover: "/assets/covers/td-3d.webp",
    price: { INR: 49900, USD: 1199 }
  },
  {
    id:    "power-map",
    group: "research",
    name:  "The Indian Power Sector, Mapped",
    note:  "572 listed companies in 58 segments · PDF + Excel",
    cover: "/assets/covers/power-map-3d.webp",
    price: { INR: 14900, USD: 699 }
  }
];

/* Pairs that cannot both be in one cart because one contains the other.
   Selecting either clears the other rather than showing an error — the
   buyer is choosing a tier, not making a mistake. The worker rejects the
   combination too, so this is convenience, not the safeguard. */
const CART_EXCLUSIVE = [["checklist", "checklist-ai"], ["book", "bundle"],
                        ["sss-playbook", "sss-bot"], ["sss-scanner", "sss-bot"],
                        ["buybacks", "buybacks-data"], ["epc", "epc-data"],
                        ["td", "td-both"], ["td-map", "td-both"]];

/* Two products that, ticked together, ARE a third. Mirrors MERGES in the
   worker: the T&D report and its map are the ₹499 tier, so the popup swaps
   the pair for that tier the moment both are ticked. */
const CART_MERGES = [{ of: ["td", "td-map"], into: "td-both" }];

function cartMerge(ids) {
  var out = ids.slice();
  CART_MERGES.forEach(function (m) {
    if (!m.of.every(function (id) { return out.indexOf(id) > -1; })) return;
    out = out.filter(function (id) { return m.of.indexOf(id) === -1; }).concat(m.into);
  });
  return out;
}

/* The reverse, for comparing a cart with a bundle that holds the report as a
   part and the map as a free one. */
function cartSplit(ids) {
  return ids.reduce(function (out, id) {
    var m = CART_MERGES.filter(function (x) { return x.into === id; })[0];
    return out.concat(m ? m.of : [id]);
  }, []);
}

/* The sections the cart popup draws, in order. Ten ungrouped rows in one
   column was the thing that made the popup feel like a chore; three short
   labelled blocks is the same ten products read in a glance. */
const CART_GROUPS = [
  { id: "research", label: "Research" },
  { id: "tools",    label: "Tools & skills" }
];

function cartItem(id) {
  return CART_ITEMS.filter(function (i) { return i.id === id; })[0] || null;
}

/* Given a list of ids, drop the cheaper half of every mutually exclusive pair
   it contains — so "every tool" means the AI-skill checklist and the scanner
   tier, not the base editions they upgrade. Price is the tie-break rather than
   a hand-kept list of "upgrades", because it stays right on its own the next
   time a tier is added. */
function cartTopTier(ids, cur) {
  var out = ids.slice();
  CART_EXCLUSIVE.forEach(function (pair) {
    var a = out.indexOf(pair[0]);
    var b = out.indexOf(pair[1]);
    if (a === -1 || b === -1) return;
    var itemA = cartItem(pair[0]);
    var itemB = cartItem(pair[1]);
    out.splice(out.indexOf(
      itemA.price[cur] <= itemB.price[cur] ? pair[0] : pair[1]
    ), 1);
  });
  return out;
}

/* The ids in one or more groups, best tier only. Used for the popup's
   one-tap presets. */
function cartGroupIds(groups, cur) {
  return cartTopTier(
    CART_ITEMS.filter(function (i) { return groups.indexOf(i.group) > -1 && !i.retired; })
              .map(function (i) { return i.id; }),
    cur
  );
}

function currentCurrency() {
  return document.body.getAttribute("data-currency") ||
         localStorage.getItem("preferredCurrency") ||
         "INR";
}

function formatMoney(currency, minor) {
  if (currency === "USD") return "$" + (minor / 100).toFixed(2);
  return "₹" + Math.round(minor / 100).toLocaleString("en-IN");
}

/* Undiscounted sum of a cart, in minor units. */
function cartSubtotal(parts, cur) {
  return parts.reduce(function (total, id) {
    var item = cartItem(id);
    return total + (item ? item.price[cur] : 0);
  }, 0);
}

/* The ready-made bundle a basket happens to BE, or null.

   Mirrors bundleMatching() in Payment System/shop-worker.js. Since the three
   advertised bundles started carrying hand-set prices rather than the derived
   10%, a basket assembled by hand can be worth less as a bundle — tick the
   Field Guide, the checklist and the Playbook and the formula says ₹619 while
   the bundle card beside it says ₹599. Naming the bundle instead fixes that,
   and for Every Tool & Skill it also hands over the two free tools the cart
   has no way to ask for. A bundle's freeParts are left out of the comparison,
   as the worker does: the maps are delivered with it anyway, so ticking one
   changes nothing. */
function cartBundleFor(parts) {
  var cart = cartSplit(parts);
  var hit = null;
  BUNDLES.forEach(function (b) {
    if (hit) return;
    var want = cart.filter(function (id) { return (b.freeParts || []).indexOf(id) === -1; })
                   .sort().join("+");
    if (b.parts.slice().sort().join("+") === want) hit = b;
  });
  return hit;
}

/* What a cart of two or more actually costs. This is a DUPLICATE of the
   derivation in Payment System/shop-worker.js — 10% off the sum, then floored
   to a round number so the discount can never come out below the 10% the
   popup promises. The two must stay byte-for-byte equivalent in behaviour: if
   they drift, the site advertises one price and Razorpay charges another. */
function cartTotal(parts, cur) {
  parts = cartMerge(parts);
  var sum = cartSubtotal(parts, cur);
  if (parts.length < 2) return sum;
  // Down to a whole dollar then a cent off / a whole ten rupees then a rupee
  // off, so the total reads like the rest of the price list.
  var derived = cur === "USD"
    ? Math.floor((sum * 0.9) / 100) * 100 - 1
    : Math.floor((sum * 0.9) / 1000) * 1000 - 100;
  // Never quote more than the same basket costs as a named bundle.
  var bundle = cartBundleFor(parts);
  return bundle ? Math.min(derived, bundle.price[cur]) : derived;
}

/* The id the worker is asked to charge. One item is just that item; a basket
   that matches a ready-made bundle is charged as that bundle; anything else
   becomes a synthetic "mix:" id. Parts are ordered by their position in
   CART_ITEMS, so the same basket always produces the same id no matter what
   order the buyer clicked things in — which keeps the D1 rows comparable. */
function cartOrderId(parts) {
  parts = cartMerge(parts);
  if (parts.length === 1) return parts[0];
  var bundle = cartBundleFor(parts);
  if (bundle) return bundle.id;
  return "mix:" + cartOrder(parts).join("+");
}

function cartOrder(parts) {
  return CART_ITEMS.map(function (i) { return i.id; })
                   .filter(function (id) { return parts.indexOf(id) > -1; });
}

/* The heading over the email form. Only ever displayed -- the worker is told
   what was bought by the id, never by this string.

   It names up to three products and then counts the rest. Spelling out all
   seven ran to three hundred characters in a 29rem modal, which stops being a
   confirmation and starts being a wall: nobody re-reads their own basket at
   that length, they just look for the button. */
function cartOrderName(parts) {
  var names = cartOrder(parts).map(function (id) {
    return BUNDLE_PART_NAMES[id] || id;
  });
  if (names.length === 1) return names[0];
  if (names.length <= 3) return names.length + " products — " + names.join(" + ");
  return names.length + " products — " + names.slice(0, 3).join(" + ") +
         " and " + (names.length - 3) + " more";
}

/* ============================================================
   PAID CHECKOUT — one delegated modal for every paid product on
   the site. Any element with data-buy="<product-id>" opens it;
   pages need no script of their own.

   Why a modal and not per-page forms: the shop worker REQUIRES an
   email and a phone before it will create an order, because the
   receipt email carrying the download link is the whole point —
   buyers were losing their download when the tab closed after
   payment and had to be resent the file by hand. Collecting those
   two fields up front, in one place, is what closes that loop.
   Razorpay's own modal collects contact details too, but it does
   not hand them back to us reliably, so we ask first and pass
   them in as prefill.

   Flow: POST /checkout -> Razorpay -> POST /verify -> show the
   download link. The link is ALSO emailed, and /webhook marks the
   order paid independently, so a tab that dies mid-payment no
   longer costs the buyer their purchase.
   ============================================================ */
function initPaidCheckout() {
  /* Deliberately NOT gated on document.querySelectorAll("[data-buy]").length
     here. This runs at DOMContentLoaded, and on products.html the bundle
     cards -- the only [data-buy] triggers on that page -- are rendered by the
     catalog module, whose own DOMContentLoaded handler is registered further
     down this file and therefore runs LATER. Bailing early on an empty NodeList
     meant every "Buy the bundle" button on the Products page was dead. Both
     listeners below are delegated on document, so attaching them unconditionally
     costs nothing on a page with no paid products. */

  var api = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");
  var GENERIC_ERROR = "Something went wrong — please try again in a moment.";
  var SDK = "https://checkout.razorpay.com/v1/checkout.js";
  var overlay = null;
  var lastFocus = null;

  /* The Razorpay SDK is ~100 KB and most visitors never buy anything, so it
     is fetched on the first click rather than on every page load. */
  function loadSdk() {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var existing = document.querySelector('script[src="' + SDK + '"]');
      if (existing) {
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", reject);
        return;
      }
      var s = document.createElement("script");
      s.src = SDK;
      s.onload = function () { resolve(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function close() {
    if (!overlay) return;
    overlay.classList.remove("is-open");
    document.body.style.overflow = "";
    var dead = overlay;
    overlay = null;
    setTimeout(function () { if (dead.parentNode) dead.parentNode.removeChild(dead); }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function build() {
    overlay = document.createElement("div");
    overlay.className = "co-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Checkout");
    overlay.innerHTML = '<div class="co-card"></div>';

    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";
    /* Force a reflow, then add the class, so the CSS transition has a start
       frame to animate from. Deliberately NOT requestAnimationFrame: rAF is
       throttled in background and non-compositing tabs, and if it never fires
       the overlay stays at opacity:0 / pointer-events:none — an invisible
       modal that has already locked body scroll. Reading offsetHeight is
       synchronous and always works. */
    void overlay.offsetHeight;
    overlay.classList.add("is-open");

    overlay.addEventListener("mousedown", function (e) {
      if (e.target === overlay) close();
    });
    return overlay;
  }

  /* Every step of the modal re-renders .co-card wholesale, so the close
     button has to be re-bound each time rather than once at build. */
  function wireClose(card) {
    var btn = card.querySelector(".co-close");
    if (btn) btn.addEventListener("click", close);
  }

  function escape(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
                    .replace(/"/g, "&quot;");
  }

  /* ---- Step 1 (paid singles only): build the order ----------------------
     Shown BEFORE the email form, not after payment, because the point is to
     change what gets bought — one order, one receipt, one set of files.

     This replaced a list of four fixed bundles. Those asked the buyer to
     compare pre-made SKUs and find the one that happened to contain what they
     wanted; this asks the simpler question the buyer was already answering —
     "what else do you want?" — and prices whatever they pick. Continuing with
     just the one product they clicked is always a single click away. */
  function renderBuilder(card, product) {
    /* Selection lives here, not in the DOM, so the currency repaint below can
       rebuild every price without disturbing what the buyer has chosen. */
    var picked = [product];
    /* False once the buyer has moved on to the email form or closed the
       popup. The currency listener registered at the bottom outlives this
       step, and without the flag a mid-flow ₹/$ switch would repaint the
       builder straight over the form the buyer was already filling in. */
    var live = true;

    function isOn(id) { return picked.indexOf(id) > -1; }

    /* The selection change without the repaint, so a preset that adds five
       products redraws the popup once instead of five times. */
    function toggleQuiet(id) {
      if (isOn(id)) {
        // Never let them empty the cart -- there would be nothing to continue
        // to, and an empty state here is a dead end, not a choice.
        if (picked.length > 1) picked.splice(picked.indexOf(id), 1);
        return;
      }
      CART_EXCLUSIVE.forEach(function (pair) {
        if (pair.indexOf(id) === -1) return;
        pair.forEach(function (other) {
          if (other !== id && isOn(other)) picked.splice(picked.indexOf(other), 1);
        });
      });
      picked.push(id);
      picked = cartMerge(picked);
    }

    function toggle(id) { toggleQuiet(id); paint(); }

    /* Shortcuts for the two decisions people actually arrive with: "all the
       software" and "all the reading". Both are computed from CART_ITEMS at
       click time rather than hard-coded, so a new SKU joins them for free. */
    var PRESETS = [
      { id: "tools",    label: "Add every tool",
        ids: function (cur) { return cartGroupIds(["tools"], cur); } },
      { id: "research", label: "Add all research",
        ids: function (cur) { return cartGroupIds(["research"], cur); } }
    ];

    function itemHtml(item, cur) {
      var on = isOn(item.id);
      return '<button type="button" class="co-item' + (on ? " is-on" : "") + '" ' +
          'data-item="' + escape(item.id) + '" aria-pressed="' + (on ? "true" : "false") + '">' +
        '<img class="co-item-cover" src="' + escape(item.cover) + '" alt="" ' +
          'width="240" height="300" loading="lazy">' +
        '<span class="co-item-text">' +
          '<span class="co-item-name">' + escape(item.name) + '</span>' +
          '<span class="co-item-note">' + escape(item.note) + '</span>' +
          '<span class="co-item-price">' + formatMoney(cur, item.price[cur]) + '</span>' +
        '</span>' +
        '<span class="co-item-add" aria-hidden="true">' + (on ? "✓" : "+") + '</span>' +
      '</button>';
    }

    /* One labelled block of tiles. Skipped entirely when a group is empty, so
       adding a group to CART_GROUPS that nothing uses yet costs nothing. */
    function groupHtml(group, cur) {
      var items = CART_ITEMS.filter(function (i) { return i.group === group.id && !i.retired; });
      if (!items.length) return "";
      /* CART_ITEMS is in the worker's canonical order, which is append-only and
         so does not always put the tiers of one product next to each other. On
         screen they have to be adjacent: they are a choice, not three unrelated
         products, and picking one clears another, which reads as a glitch if
         the tile that changed is off at the other end of the grid.

         Tiers share a cover image, so that is the grouping key -- no second
         list to keep in sync, and the next two-tier product sorts itself. */
      var seen = [];
      items.forEach(function (i) { if (seen.indexOf(i.cover) < 0) seen.push(i.cover); });
      items = items.slice().sort(function (a, b) {
        return seen.indexOf(a.cover) - seen.indexOf(b.cover);
      });
      return '<div class="co-group">' +
          '<p class="co-group-head">' + escape(group.label) + '</p>' +
          '<div class="co-group-grid">' +
            items.map(function (i) { return itemHtml(i, cur); }).join("") +
          '</div>' +
        '</div>';
    }

    /* Presets ADD rather than replace, which is why they are labelled "Add".
       Replacing would silently throw away the product the buyer clicked to get
       here, which is the one thing they have definitely decided on. */
    function presetsHtml(cur) {
      return '<div class="co-presets">' +
          PRESETS.map(function (preset) {
            var ids = preset.ids(cur);
            var missing = ids.filter(function (id) { return !isOn(id); }).length;
            return '<button type="button" class="pill co-preset" data-preset="' +
              escape(preset.id) + '"' + (missing ? "" : " disabled") + '>' +
              escape(preset.label) +
              (missing ? ' <b>+' + missing + '</b>' : ' ✓') +
            '</button>';
          }).join("") +
        '</div>';
    }

    function footHtml(cur) {
      var subtotal = cartSubtotal(picked, cur);
      var total = cartTotal(picked, cur);
      var saving = subtotal - total;
      var bundle = picked.length > 1 ? cartBundleFor(picked) : null;
      if (picked.length < 2) {
        return '<div class="co-sum">' +
            '<div class="co-sum-row co-sum-total"><span>Total</span><span>' +
              formatMoney(cur, total) + '</span></div>' +
            '<p class="co-sum-nudge">Add any second product and <b>10% comes off ' +
              'the whole order</b>.</p>' +
          '</div>';
      }
      return '<div class="co-sum">' +
          '<div class="co-sum-row"><span>' + picked.length + ' products</span><span>' +
            formatMoney(cur, subtotal) + '</span></div>' +
          '<div class="co-sum-row co-sum-save"><span>Bundle discount</span><span>−' +
            formatMoney(cur, saving) + '</span></div>' +
          '<div class="co-sum-row co-sum-total"><span>Total</span><span>' +
            formatMoney(cur, total) + '</span></div>' +
          '<p class="co-sum-nudge co-sum-nudge--won">' + (bundle
              ? 'That is <b>' + escape(bundle.name) + '</b>, so ' + bundle.freeParts.map(function (id) {
                  return escape(BUNDLE_PART_NAMES[id] || id);
                }).join(", ").replace(/, ([^,]*)$/, " and $1") + ' come free with it.'
              : 'You save ' + formatMoney(cur, saving) + '.') + '</p>' +
        '</div>';
    }

    function paint() {
      if (!live || !card.isConnected) {
        document.removeEventListener("shop:currency", paint);
        return;
      }
      var cur = currentCurrency();
      /* Ticking a product rebuilds the whole card, and a fresh .co-items
         starts at the top -- so adding a fourth product threw the buyer back
         up to the first one, every time. Remember how far down the list they
         were, and which tile had the keyboard, and restore both after the
         rewrite. */
      var oldItems = card.querySelector(".co-items");
      var keepScroll = oldItems ? oldItems.scrollTop : 0;
      var active = document.activeElement;
      var keepFocus = "";
      if (active && card.contains(active)) {
        if (active.getAttribute("data-item")) {
          keepFocus = '[data-item="' + active.getAttribute("data-item") + '"]';
        } else if (active.getAttribute("data-preset")) {
          keepFocus = '[data-preset="' + active.getAttribute("data-preset") + '"]';
        }
      }
      /* Wide only while the builder is up. The email form that follows is four
         short fields and looks lost in a 52rem box. */
      card.classList.add("co-card--wide");
      card.innerHTML =
        '<button type="button" class="co-close" aria-label="Close">&times;</button>' +
        '<div class="co-head">' +
          '<p class="micro-label micro-label--accent">Your order</p>' +
          '<h3 class="co-title">Add a second and 10% comes off' +
            '<span class="co-count">' + picked.length + ' selected</span></h3>' +
          '<p class="co-fine">One payment, one receipt, and every file linked ' +
            'separately — nothing is zipped into a single archive you then have ' +
            'to unpack.</p>' +
          presetsHtml(cur) +
        '</div>' +
        '<div class="co-items">' +
          CART_GROUPS.map(function (g) { return groupHtml(g, cur); }).join("") +
        '</div>' +
        '<div class="co-foot">' +
          footHtml(cur) +
          '<button type="button" class="btn btn--solid co-go">Continue ' +
            '<span class="arrow">→</span></button>' +
        '</div>';

      wireClose(card);
      card.querySelectorAll(".co-item").forEach(function (el) {
        el.addEventListener("click", function () { toggle(el.getAttribute("data-item")); });
      });
      card.querySelectorAll(".co-preset").forEach(function (el) {
        el.addEventListener("click", function () {
          var preset = PRESETS.filter(function (x) {
            return x.id === el.getAttribute("data-preset");
          })[0];
          if (!preset) return;
          preset.ids(currentCurrency()).forEach(function (id) {
            if (!isOn(id)) toggleQuiet(id);
          });
          paint();
        });
      });
      card.querySelector(".co-go").addEventListener("click", function () {
        var parts = cartOrder(picked);
        live = false;
        document.removeEventListener("shop:currency", paint);
        renderForm(card, cartOrderId(parts), cartOrderName(parts));
      });

      var newItems = card.querySelector(".co-items");
      if (newItems && keepScroll) newItems.scrollTop = keepScroll;
      if (keepFocus) {
        /* preventScroll, or the browser would helpfully undo the line above by
           scrolling the restored tile into view. */
        var again = card.querySelector(keepFocus);
        if (again && !again.disabled) again.focus({ preventScroll: true });
      }
    }

    paint();
    /* The ₹/$ switch in the header repaints [data-price] nodes, but every
       figure in this popup is computed here from CART_ITEMS, so it has to
       redraw itself on the same signal or it would keep quoting the old
       currency at someone who switched mid-flow. */
    document.addEventListener("shop:currency", paint);
    card.querySelector(".co-go").focus();
  }

  function renderForm(card, product, name) {
    card.classList.remove("co-card--wide");
    card.innerHTML =
      '<button type="button" class="co-close" aria-label="Close">&times;</button>' +
      '<p class="micro-label micro-label--accent">You\'re buying</p>' +
      '<h3 class="co-title">' + escape(name) + '</h3>' +
      '<form class="co-form" novalidate>' +
        '<label class="co-label" for="coEmail">Email — your download link is sent here</label>' +
        '<input class="co-input" id="coEmail" type="email" autocomplete="email" required placeholder="you@email.com">' +
        '<label class="co-label" for="coPhone">Phone</label>' +
        '<input class="co-input" id="coPhone" type="tel" autocomplete="tel" required placeholder="10-digit mobile">' +
        '<button class="btn btn--solid co-submit" type="submit">Continue to payment →</button>' +
        '<p class="co-status" aria-live="polite"></p>' +
        '<p class="co-fine">We email the download link so you never lose it. ' +
          'No marketing without your say-so — see the ' +
          '<a href="/policies">privacy policy</a>.</p>' +
      '</form>';
    wireClose(card);
    card.querySelector("#coEmail").focus();
    wireSubmit(card, product, name);
    showBestReview(card, product);
  }

  /* One line of reassurance at the point of hesitation. This is the last screen
     before money changes hands, and it is where a buyer who is nearly convinced
     stops to wonder whether anyone else has ever done this.

     Appended after the fact rather than built into the markup above, because it
     depends on a network call: the form has to be usable the instant it opens,
     and a review that never arrives must leave no gap behind it. A cart shows
     the best review among the things in it. */
  function showBestReview(card, product) {
    if (!window.REVIEWS) return;
    var ids = String(product).indexOf("mix:") === 0
      ? product.slice(4).split("+")
      : [product];

    REVIEWS.summary().then(function (products) {
      var best = null;
      ids.forEach(function (id) {
        var row = products[id];
        if (!row || !row.best || !row.best.body) return;
        if (!best || row.best.rating > best.rating) best = row.best;
      });
      // The form may have been submitted, or the popup closed, while we waited.
      var form = card.querySelector(".co-form");
      if (!best || !form) return;

      var quote = document.createElement("p");
      quote.className = "co-quote";
      quote.innerHTML = REVIEWS.starsHtml(best.rating) +
        "<q>" + escape(best.body) + "</q>" +
        '<span class="rv-who">' + escape(best.name) + "</span>" +
        (best.verified ? '<span class="rv-tag">Verified buyer</span>' : "");
      form.insertBefore(quote, form.querySelector(".co-fine"));
    });
  }

  /* `out` is the /verify response. A bundle comes back with a `downloads`
     array — every file gets its own visible button, because a bundle buyer
     who is shown one link will assume that is all they bought. */
  /* One next step after a purchase (spec S-5): the first card in this page's
     "More from the library" row that the buyer did not just buy. Nothing on a
     page without that row (the Products page), and nothing if they bought it
     all. One suggestion, quietly, under the download -- never instead of it. */
  function nextRead(product) {
    var host = document.querySelector("[data-related]");
    if (!host || typeof PRODUCTS === "undefined") return "";
    var bought = String(product || "").replace(/^mix:/, "").split("+");
    var pick = host.getAttribute("data-related").split(",").map(function (id) {
      return PRODUCTS.filter(function (p) { return p.id === id.trim(); })[0];
    }).filter(function (p) {
      if (!p || !p.url) return false;
      var ids = (p.reviewIds || []).concat(p.cartId ? [p.cartId] : [], [p.id]);
      return !ids.some(function (id) { return bought.indexOf(id) > -1; });
    })[0];
    if (!pick) return "";
    return '<p class="co-next">You might also want ' +
      '<a href="' + pick.url + '">' + escape(pick.title) + ' <span aria-hidden="true">→</span></a></p>';
  }

  function succeed(card, out, email, product) {
    /* Read by initBundleOffer(): someone who has just paid should not be sold
       a bundle on their next visit. Wrapped because a locked-down browser
       throws on localStorage, and a storage failure must never come between a
       buyer and the download links below. */
    try { localStorage.setItem("shopLastPurchase", String(Date.now())); } catch (e) {}

    var links = (out && out.downloads && out.downloads.length)
      ? out.downloads
      : [{ name: "your file", url: out.url }];

    var buttons = links.length > 1
      ? links.map(function (l) {
          return '<a class="btn btn--solid co-download" href="' + l.url + '">Download ' +
                 escape(l.name) + ' →</a>';
        }).join("")
      : '<a class="btn btn--solid co-download" href="' + links[0].url + '">Download now →</a>';

    card.innerHTML =
      '<button type="button" class="co-close" aria-label="Close">&times;</button>' +
      '<div class="co-tick">✓</div>' +
      '<h3 class="co-title">Payment received — thank you.</h3>' +
      // A visible link, never an automatic redirect on its own: if the
      // download is blocked or the tab is slow, the buyer still has
      // something to click. Same rule as the old #okDownload modal.
      buttons +
      '<p class="co-sent">We\'ve also emailed ' + (links.length > 1 ? "these links" : "this link") +
        ' to <b>' + escape(email) + '</b> — ' +
        'and you can re-download any time from <a href="/my-library">your library</a>.</p>' +
      (document.getElementById("reviews")
        ? '<p class="co-sent">Once you have used it, <a href="#reviews" data-co-review>a short review</a> ' +
          'helps the next reader decide.</p>'
        : "") +
      nextRead(product);
    wireClose(card);
    var toReviews = card.querySelector("[data-co-review]");
    if (toReviews) toReviews.addEventListener("click", function () {
      var x = card.querySelector(".co-close");
      if (x) x.click();
    });
    card.querySelector(".co-download").focus();
  }

  function start(product, name) {
    var item = cartItem(product);
    var cur = currentCurrency();
    track("begin_checkout", item && item.price[cur] != null
      ? { currency: cur, value: item.price[cur] / 100, items: [{ item_id: product, item_name: name }] }
      : { items: [{ item_id: product, item_name: name }] });
    var card = build().querySelector(".co-card");
    /* The builder is for the products it can actually price. The Complete
       Research Library card goes straight to the form instead: offering a
       cart to someone who has just chosen the everything-in-one SKU is an
       extra click between them and paying. */
    if (cartItem(product)) renderBuilder(card, product);
    else renderForm(card, product, name);
  }

  function wireSubmit(card, product, name) {
    var form = card.querySelector(".co-form");
    var emailEl = card.querySelector("#coEmail");
    var phoneEl = card.querySelector("#coPhone");
    var btn = card.querySelector(".co-submit");
    var statusEl = card.querySelector(".co-status");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = emailEl.value.trim();
      var phone = phoneEl.value.trim();
      if (!email || !phone) {
        statusEl.textContent = "Both fields are needed before we can send your download.";
        return;
      }

      var label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Opening payment…";
      statusEl.textContent = "";

      function fail(message) {
        btn.disabled = false;
        btn.innerHTML = label;
        statusEl.textContent = message;
      }

      loadSdk()
        .then(function () {
          return fetch(api + "/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: email,
              phone: phone,
              product: product,
              currency: document.body.getAttribute("data-currency") ||
                        localStorage.getItem("preferredCurrency") || ""
            })
          });
        })
        .then(function (r) { return r.json(); })
        .then(function (order) {
          if (!order || !order.ok) return fail((order && order.error) || GENERIC_ERROR);

          var rzp = new window.Razorpay({
            key: order.keyId,
            order_id: order.orderId,
            amount: order.amount,
            currency: order.currency,
            name: "Ganesh S",
            description: name,
            prefill: { email: email, contact: phone },
            theme: { color: "#BFF54A" },
            modal: {
              ondismiss: function () {
                btn.disabled = false;
                btn.innerHTML = label;
                statusEl.textContent = "Payment cancelled — nothing was charged.";
              }
            },
            handler: function (resp) {
              btn.textContent = "Confirming…";
              fetch(api + "/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: resp.razorpay_order_id,
                  razorpay_payment_id: resp.razorpay_payment_id,
                  razorpay_signature: resp.razorpay_signature
                })
              })
                .then(function (r) { return r.json(); })
                .then(function (out) {
                  if (out && out.ok && out.url) {
                    track("purchase", {
                      transaction_id: order.orderId,
                      currency: order.currency,
                      value: order.amount / 100,
                      items: [{ item_id: product, item_name: name }]
                    });
                    return succeed(card, out, email, product);
                  }
                  /* The money is taken at this point, so never show a bare
                     failure. The webhook will still deliver by email; give
                     them the payment id so support can trace it instantly. */
                  fail(
                    "Payment went through, but confirming it here failed. Your download " +
                    "link is on its way by email. If it doesn't arrive, send this ID through the contact form at iamgani.com/contact: " +
                    resp.razorpay_payment_id
                  );
                })
                .catch(function () {
                  fail(
                    "Payment went through. Your link is on its way by email — if it " +
                    "doesn't arrive, send this ID through the contact form at iamgani.com/contact: " +
                    resp.razorpay_payment_id
                  );
                });
            }
          });
          rzp.open();
        })
        .catch(function () { fail(GENERIC_ERROR); });
    });
  }

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-buy]");
    if (!trigger) return;
    e.preventDefault();

    if (!api) {
      alert("Checkout isn't available right now — please try again shortly.");
      return;
    }
    lastFocus = trigger;
    start(trigger.getAttribute("data-buy"), trigger.getAttribute("data-buy-name") || "Your order");
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay) close();
  });
}

/* ============================================================
   PROMO CAROUSEL — shared by pitch-deck.html, ttl.html and
   checklist.html. Motion is CSS scroll-snap (which gives native
   touch swipe and momentum for free); this only syncs the dots
   and wires the buttons and arrow keys. Lifted verbatim out of
   pitch-deck.html's inline script when a second and third page
   needed it — keeping three copies in sync was not going to work.
   Auto-initialises every .deck-carousel-wrap on the page.
   ============================================================ */
function wireDeckCarousel(wrap) {
  var carousel = wrap.querySelector(".deck-carousel");
  if (!carousel) return;
  var real = Array.prototype.slice.call(carousel.querySelectorAll(".deck-slide"));
  if (!real.length) return;

  var dots = Array.prototype.slice.call(wrap.querySelectorAll(".deck-dot"));
  var prevBtn = wrap.querySelector(".deck-nav--prev");
  var nextBtn = wrap.querySelector(".deck-nav--next");
  var N = real.length;
  var loop = N > 1;          // one slide has nothing to loop through
  var cells = real;          // every slide in DOM order, clones included
  var current = 0;           // index into `real`, never into `cells`

  /* Clone the last slide before the first and the first after the last. A
     wrap-around then IS an ordinary one-slide scroll — we let it animate onto
     the clone and silently teleport to the identical real slide once it
     settles. Without the clones, going past the end means cutting backwards
     across the entire strip, which reads as a glitch rather than a loop. */
  if (loop) {
    var head = real[N - 1].cloneNode(true);
    var tail = real[0].cloneNode(true);
    [head, tail].forEach(function (clone) {
      clone.classList.add("is-clone");
      clone.setAttribute("aria-hidden", "true");
      clone.removeAttribute("id");
      // A clone must never become a second tab stop or a duplicate
      // announcement; the dots are the accessible control for this strip.
      Array.prototype.forEach.call(
        clone.querySelectorAll("a, button, input, [tabindex]"),
        function (el) { el.setAttribute("tabindex", "-1"); }
      );
    });
    carousel.insertBefore(head, real[0]);
    carousel.appendChild(tail);
    cells = [head].concat(real, [tail]);
  }

  /* real index -> index in `cells` */
  function cellOf(i) { return loop ? i + 1 : i; }

  var motionQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  function smoothOk() { return !(motionQuery && motionQuery.matches); }

  /* Measured from live rects rather than offsetLeft: offsetLeft depends on
     which ancestor happens to be the offsetParent and on how the browser
     accounts for the container's own padding in its scrollable area, and this
     strip has a large computed padding-inline. Rects have neither problem,
     and they stay correct when read mid-animation. */
  function scrollToCell(index, smooth) {
    var el = cells[index];
    if (!el) return;
    var box = carousel.getBoundingClientRect();
    var slide = el.getBoundingClientRect();
    var delta = (slide.left + slide.width / 2) - (box.left + box.width / 2);
    var left = carousel.scrollLeft + delta;

    if (smooth && smoothOk()) {
      if (Math.abs(delta) < 1) return;
      carousel.scrollTo({ left: left, behavior: "smooth" });
      return;
    }
    /* Deliberately NOT scrollTo({behavior:"auto"}): "auto" means "use whatever
       CSS scroll-behavior says", and CSS here says smooth — which would
       animate the one movement that has to be invisible, the teleport off a
       clone. Suppressing the declared behaviour for the duration of the jump
       is the only way to get a genuinely instant one. */
    var previous = carousel.style.scrollBehavior;
    carousel.style.scrollBehavior = "auto";
    carousel.scrollLeft = left;
    carousel.style.scrollBehavior = previous;
  }

  function paint(cellIndex, realIndex) {
    current = realIndex;
    cells.forEach(function (el, i) { el.classList.toggle("is-active", i === cellIndex); });
    dots.forEach(function (dot, i) {
      dot.classList.toggle("is-on", i === realIndex);
      dot.setAttribute("aria-selected", i === realIndex ? "true" : "false");
    });
  }

  function goTo(i) {
    if (!loop) {
      i = Math.max(0, Math.min(N - 1, i));
      paint(i, i);
      scrollToCell(i, true);
      return;
    }
    // Past either end: animate onto the neighbouring clone, but light up the
    // real slide it stands in for straight away, so the dots never lag.
    if (i > N - 1) { wrapOnto(cells.length - 1, 0);     return; }
    if (i < 0)     { wrapOnto(0, N - 1);                return; }
    paint(cellOf(i), i);
    scrollToCell(cellOf(i), true);
  }

  /* Slide onto `cloneCell`, then swap to the identical real slide once the
     movement stops. onSettle below normally does that swap; the timer is a
     fallback for the case where scroll events are throttled or coalesced
     away, because a missed swap here is the one failure that strands the
     strip on a dead-end clone. It re-checks position first, so if the settle
     already ran — or the visitor has scrolled somewhere else since — it does
     nothing. */
  function wrapOnto(cloneCell, landReal) {
    paint(cloneCell, landReal);
    scrollToCell(cloneCell, true);
    clearTimeout(wrapFallback);
    wrapFallback = setTimeout(function () {
      if (nearestCell() !== cloneCell) return;
      paint(cellOf(landReal), landReal);
      scrollToCell(cellOf(landReal), false);
    }, 700);
  }

  /* Whichever slide is closest to the middle of the viewport right now. */
  function nearestCell() {
    var box = carousel.getBoundingClientRect();
    var mid = box.left + box.width / 2;
    var best = 0;
    var bestDist = Infinity;
    cells.forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      var d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return best;
  }

  /* Runs once scrolling has stopped, however it was started — button, dot,
     arrow key, trackpad or thumb. This is also where the teleport off a clone
     happens, which is why a hand-swipe past the last slide loops just as
     cleanly as a button press does. */
  var settleTimer = null;
  var wrapFallback = null;

  /* Deliberately idempotent, and safe to run at any resting position: the
     teleport it performs lands on a real slide, so the scroll event that
     teleport itself provokes re-enters here, finds a real slide, and simply
     repaints the same state. No re-entrancy guard needed, and therefore no
     guard flag that could get stuck set and silence every later settle. */
  function onSettle() {
    clearTimeout(wrapFallback);
    var cell = nearestCell();
    if (loop && cell === 0) {
      paint(cellOf(N - 1), N - 1);
      scrollToCell(cellOf(N - 1), false);
      return;
    }
    if (loop && cell === cells.length - 1) {
      paint(cellOf(0), 0);
      scrollToCell(cellOf(0), false);
      return;
    }
    paint(cell, loop ? cell - 1 : cell);
  }

  carousel.addEventListener("scroll", function () {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(onSettle, 130);
  }, { passive: true });

  if (prevBtn) prevBtn.addEventListener("click", function () { goTo(current - 1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { goTo(current + 1); });
  dots.forEach(function (dot, i) {
    dot.addEventListener("click", function () { goTo(i); });
  });
  carousel.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); }
  });

  // Re-centre after a resize, otherwise the strip is left mid-slide.
  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      scrollToCell(cellOf(current), false);
    }, 150);
  });

  function home() {
    paint(cellOf(0), 0);
    scrollToCell(cellOf(0), false);
  }
  home();
  // Fonts and images can still shift layout after DOMContentLoaded; landing
  // half a slide off on first paint is the most visible way this can fail.
  window.addEventListener("load", home);
}


/* ============================================================
   BUNDLE OFFER — the two ready-made orders, offered once per
   session on whatever page the visitor happens to be reading.

   Why it exists: the 10% multi-buy discount only ever appeared
   AFTER someone had clicked Buy on a single product, so anyone
   who was still browsing never learned it was there. This says
   it once, unprompted, and then gets out of the way.

   Why it is a corner panel and not a full-screen interstitial:
   Google demotes mobile pages that cover the content with one,
   and a reader who is mid-paragraph on a blog post has not asked
   to be interrupted. It slides up beside the content instead.

   It never fires:
     - twice in a session (sessionStorage),
     - within 90 days of a purchase (localStorage, set in
       succeed() when a payment actually lands),
     - on the pages where an offer would be tactless — the
       policies page, the contact page, and the library someone
       reaches BECAUSE a download went missing,
     - while the checkout popup is open, because a second offer
       over the top of a live order is how carts get abandoned.
   ============================================================ */
/* The page's own address, normalised: "" for home, "about", "work/indian-buybacks",
   "deck". Clean URLs, .html, and a trailing slash all come out the same. */
function sitePath() {
  return location.pathname.replace(/^\/+/, "").replace(/\/+$/, "")
    .replace(/\.html$/, "").toLowerCase();
}

/* The hiring side of the site: home, about, work and its case studies, /hire,
   contact and the professional record. A recruiter reading these sees
   no prices, no bundle pop-up and no free-deck nudge -- the shop lives on
   /products and the product pages. */
function isRecruiterPage() {
  var p = sitePath();
  return p === "" || p === "index" ||
    /^(about|work|hire|contact|experience)$/.test(p) ||
    /^(work|case-studies)\//.test(p);
}

/* ============================================================
   SHELL HELPERS — toast, haptic, analytics events, copy buttons
   ============================================================ */

/* A short message at the bottom of the screen ("Email copied"). One element,
   reused; role=status so a screen reader reads it out without moving focus. */
var toastTimer = null;
function toast(msg) {
  var el = document.getElementById("site-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "site-toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 2800);
}

/* A small buzz on a phone. Vibration exists only in Android browsers (iOS
   Safari has no web haptics), so this quietly does nothing elsewhere, with a
   mouse, or when the reader has asked for less motion. Never on scroll or
   hover: only taps on primary buttons and the result of a form. */
function haptic(kind) {
  var pattern = { tap: 8, success: [12, 40, 12], error: [30, 30, 30] }[kind];
  if (!pattern || !navigator.vibrate || !window.matchMedia) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!matchMedia("(pointer: coarse)").matches) return;
  try { navigator.vibrate(pattern); } catch (e) { /* blocked: fine */ }
}

/* A Google Analytics event. gtag only exists once the visitor has accepted
   the cookie banner, so before that this sends nothing at all. */
/* Events raised before Google Analytics has loaded wait in TRACK_QUEUE.
   The page's own start-up code runs before the cookie-consent code that
   loads GA, so without the queue every page-view event (case_study_view,
   hire_page_view, product_view) was dropped, even for visitors who had
   said yes. loadGA() sends the queue once consent is given. Without
   consent it is never sent, and goes when the page does. */
var TRACK_QUEUE = [];
function track(name, params) {
  var p = params || {};
  p.page_path = "/" + sitePath();
  if (typeof window.gtag !== "function") {
    if (TRACK_QUEUE.length < 50) TRACK_QUEUE.push([name, p]);
    return;
  }
  try { window.gtag("event", name, p); } catch (e) { /* never break a click */ }
}
function flushTrackQueue() {
  TRACK_QUEUE.splice(0).forEach(function (ev) { track(ev[0], ev[1]); });
}

document.addEventListener("DOMContentLoaded", function () {
  /* Primary buttons get the tap buzz (Android only, see haptic()). */
  document.addEventListener("pointerdown", function (e) {
    if (e.target.closest(".btn--gold")) haptic("tap");
  });

  /* Downloads that matter to a recruiter, counted wherever the link sits. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href]");
    if (!a) return;
    var href = a.getAttribute("href");
    if (/\/assets\/samples\/[^/]+\.pdf$/i.test(href)) {
      track("sample_download", { sample: href.split("/").pop() });
      toast("Download started");
    } else if (a.hasAttribute("data-track")) {
      track(a.getAttribute("data-track"));
    }
  });
});

function initBundleOffer() {
  var DELAY_MS = 60000;                     // one minute of actual reading
  var QUIET_AFTER_BUY_MS = 90 * 24 * 60 * 60 * 1000;
  var SESSION_KEY = "bundleOfferSeen";
  var BOUGHT_KEY = "shopLastPurchase";
  /* Which of the BUNDLES to offer here. The Complete Research Library is
     deliberately absent: it is the most expensive thing on the site and a
     ₹1,159 ask sixty seconds into a first visit is not an offer, it is a
     wall. These two are "all of one kind", which is a decision someone can
     make without a spreadsheet. */
  var OFFERED = ["bundle-tools", "bundle-research-v4"];
  var SKIP_PAGES = ["policies", "contact", "library", "my-library"];

  function stored(store, key) {
    // Private mode and locked-down browsers throw on access rather than
    // returning null, and a promo panel must never break the page it is on.
    try { return store.getItem(key); } catch (e) { return null; }
  }
  function remember(store, key, value) {
    try { store.setItem(key, value); } catch (e) { /* nothing to do */ }
  }

  function suppressed() {
    if (isRecruiterPage()) return true;
    var page = sitePath().split("/").pop();
    if (SKIP_PAGES.indexOf(page) > -1) return true;
    if (stored(sessionStorage, SESSION_KEY)) return true;
    var bought = parseInt(stored(localStorage, BOUGHT_KEY) || "0", 10);
    if (bought && Date.now() - bought < QUIET_AFTER_BUY_MS) return true;
    return false;
  }

  var bundles = BUNDLES.filter(function (b) { return OFFERED.indexOf(b.id) > -1; });
  if (!bundles.length || suppressed()) return;

  var panel = null;

  function esc(v) {
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function cardHtml(b, cur) {
    return '<div class="bo-card">' +
        '<div class="bo-card-head">' +
          '<h4>' + esc(b.name) + '</h4>' +
          '<span class="bo-save">Save ' +
            formatMoney(cur, b.list[cur] - b.price[cur]) + '</span>' +
        '</div>' +
        (b.blurb ? '<p class="bo-blurb">' + esc(b.blurb) + '</p>' : "") +
        '<ul class="bundle-parts">' +
          b.parts.map(function (p) {
            return '<li>' + esc(BUNDLE_PART_NAMES[p] || p) + '</li>';
          }).join("") +
          (b.freeParts || []).map(function (p) {
            return '<li class="is-free">' + esc(BUNDLE_PART_NAMES[p] || p) +
                   ' <span class="free-tag">Free</span></li>';
          }).join("") +
        '</ul>' +
        '<div class="bo-card-foot">' +
          '<span class="price-tag">' +
            '<span class="strike">' + formatMoney(cur, b.list[cur]) + '</span>' +
            formatMoney(cur, b.price[cur]) +
          '</span>' +
          '<button type="button" class="btn btn--solid" data-buy="' + esc(b.id) + '" ' +
            'data-buy-name="' + esc(b.name) + '">Get it <span class="arrow">→</span></button>' +
        '</div>' +
      '</div>';
  }

  function paint() {
    if (!panel) return;
    var cur = currentCurrency();
    panel.innerHTML =
      // The close button stays outside .bo-body, the part that scrolls, so it
      // is always in the corner -- see .bo in css/style.css.
      '<button type="button" class="bo-close" aria-label="Close this offer">&times;</button>' +
      '<div class="bo-body">' +
        '<p class="micro-label micro-label--accent">Two ways to save 10%</p>' +
        '<h3 class="bo-title">Take a whole shelf at once</h3>' +
        '<div class="bo-grid">' +
          bundles.map(function (b) { return cardHtml(b, cur); }).join("") +
        '</div>' +
        '<p class="bo-fine">Or build any other combination at checkout \u2014 same 10% ' +
          'on any two products.</p>' +
      '</div>';
    panel.querySelector(".bo-close").addEventListener("click", close);
  }

  function close() {
    if (!panel) return;
    panel.classList.remove("is-open");
    document.removeEventListener("shop:currency", paint);
    document.removeEventListener("keydown", onKey);
    // Left in the DOM for the length of the slide-out, then removed so it can
    // never be tabbed into by someone who has already dismissed it.
    var dying = panel;
    panel = null;
    setTimeout(function () { if (dying.parentNode) dying.remove(); }, 300);
  }

  function onKey(e) { if (e.key === "Escape") close(); }

  function open() {
    // Re-checked at fire time, not just at setup: the visitor may have opened
    // the checkout, or bought something, during the minute we were waiting.
    if (suppressed() || document.querySelector(".co-overlay.is-open")) return;
    /* Both this and the cookie banner are anchored to the bottom of the
       screen, so on a phone they would sit on top of one another. The banner
       is a decision we are asking for; this is one we are volunteering, so it
       waits. Not rescheduled -- if they never answer the banner, they never
       wanted the offer either. */
    if (document.querySelector(".cookie-banner.is-open")) return;

    panel = document.createElement("aside");
    panel.className = "bo";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Bundle offers");
    document.body.appendChild(panel);
    paint();
    // A beat between insert and class, so the slide-up actually animates
    // rather than the panel simply existing in its final position.
    // setTimeout rather than requestAnimationFrame on purpose: rAF does not
    // run in a backgrounded tab, and a panel stuck at opacity 0 with the
    // timer already spent is a panel the visitor never sees at all.
    setTimeout(function () { if (panel) panel.classList.add("is-open"); }, 20);

    remember(sessionStorage, SESSION_KEY, "1");
    document.addEventListener("shop:currency", paint);
    document.addEventListener("keydown", onKey);
    // Buying from here hands off to the delegated [data-buy] handler in
    // initPaidCheckout; this panel's only remaining job is to get out of the
    // way of the checkout popup it just opened.
    panel.addEventListener("click", function (e) {
      if (e.target.closest("[data-buy]")) close();
    });
  }

  setTimeout(open, DELAY_MS);
}


/* ============================================================
   ⭐ REVIEWS — ratings written by people who actually own the thing.

   The shop had no social proof of any kind: a visitor could not tell
   whether anyone had ever bought anything. This draws the answer in
   four places from ONE request to /reviews/summary, plus a per-product
   /reviews call on pages that list them in full.

   Nothing here decides who may review — the worker does that by
   checking the orders table, which is why the form can sit on a public
   page without becoming a spam target. This module only draws.

   Mount points, all optional, all safe to leave out of a page:
     <div data-reviews="ttl">      the full section: average, bars,
                                   the reviews, and the write form
     <span data-rv-chip="ttl">     the compact ★★★★☆ 4.8 (12) chip
     <div data-reviews-strip>      the best reviews across the site
   ============================================================ */
var REVIEWS = (function () {
  var API = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");
  var CACHE_KEY = "reviewSummary";
  var CACHE_MS = 5 * 60 * 1000;
  var summaryPromise = null;

  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
             .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function round1(n) {
    return Math.round((Number(n) || 0) * 10) / 10;
  }

  /* One request serves the whole catalogue. Cached in sessionStorage as well
     as in memory, because the card grid appears on three different pages and
     a visitor walking between them should not re-ask on each one. */
  function summary() {
    if (summaryPromise) return summaryPromise;
    if (!API) { summaryPromise = Promise.resolve({}); return summaryPromise; }

    try {
      var hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (hit && Date.now() - hit.at < CACHE_MS) {
        summaryPromise = Promise.resolve(hit.products);
        return summaryPromise;
      }
    } catch (e) { /* private mode, or somebody put junk in there */ }

    summaryPromise = fetch(API + "/reviews/summary")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var products = (d && d.products) || {};
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), products: products }));
        } catch (e) { /* nothing here is worth failing a page render for */ }
        return products;
      })
      .catch(function () { return {}; });
    return summaryPromise;
  }

  /* Five stars with a partial fill, rather than rounding 4.6 up to five and
     overstating it. The gold layer is clipped to a percentage of the grey one,
     so the fraction is drawn exactly as it is. */
  function starsHtml(avg) {
    var pct = Math.max(0, Math.min(100, (Number(avg) || 0) / 5 * 100));
    return '<span class="rv-stars" role="img" aria-label="' + round1(avg) + ' out of 5">' +
           '<span class="rv-stars-on" style="width:' + pct.toFixed(1) + '%">★★★★★</span>' +
           "</span>";
  }

  /* How many people have this thing. ONE figure and ONE word, everywhere on
     the site: the product pages, the cards, and the running total beside the
     catalogue filters.

     `owners` is everybody who received it — paid customers and free
     downloaders together — and Ganesh's call, made on 2026-09-15 and restated
     twice, is that all of them are called buyers. The worker still returns the
     paid-only `buyers` figure alongside it and nothing here reads it; it is
     there if the two are ever wanted apart again. Do not reintroduce a second
     word without changing this one function — it is the only place the noun is
     decided, and that is what keeps the labels from disagreeing with each
     other across four different mounts. */
  function ownersLabel(row, floored) {
    var total = row.owners || 0;
    if (!total || (floored && total < MIN_OWNERS)) return "";
    return total + (total === 1 ? " buyer" : " buyers");
  }

  /* The floors for anything said about ONE product (spec S-3, 2026-11).
     "3 buyers" or "No reviews yet" under a product reads as a warning, not a
     recommendation, so below these the figure is simply not shown: no count
     under 25 people, no stars under three reviews. The review form is never
     hidden, because it is how a product gets past the floor.

     The catalogue-wide total in the Products hero has no people floor --
     summed across everything it is the honest headline -- and takes the same
     three-review floor for its stars. Change a number here and every mount
     follows; Website/tools/bake-reviews.mjs carries its own copy of
     MIN_REVIEWS for the baked structured data. */
  var MIN_OWNERS = 25;
  var MIN_REVIEWS = 3;

  /* Fold a set of ids into one row of figures.

     Two different sums, because an id list can mean two different things and
     the arithmetic is not the same for both.

     WITHIN a group — the tiers of a single product, e.g. the checklist with
     and without the AI skill — the same person can hold more than one, so
     people are taken as the MAX and never added. Somebody who bought the base
     edition and upgraded is one person in two rows.

     ACROSS groups — different products — the people are different people, so
     the counts add. Somebody who bought two products is two purchases, which
     is what a catalogue total is counting.

     Reviews add in both directions: nobody writes the same review twice. */
  function rollup(products_, groups) {
    var out = { avg: 0, count: 0, owners: 0 };
    var weighted = 0;
    groups.forEach(function (ids) {
      var groupOwners = 0;
      ids.forEach(function (id) {
        var row = products_[id];
        if (!row) return;
        groupOwners = Math.max(groupOwners, row.owners || 0);
        out.count += row.count || 0;
        weighted += (row.avg || 0) * (row.count || 0);
      });
      out.owners += groupOwners;
    });
    out.avg = out.count ? weighted / out.count : 0;
    return out;
  }

  /* The id list a card or a mount point is asking about. */
  function idsOf(el, attr) {
    return (el.getAttribute(attr) || "").split(",")
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  /* The ★★★★☆ 4.8 (12 reviews) half of every mount below. */
  function ratingHtml(row, longForm) {
    if (!row.count) return '<span class="rv-count">No reviews yet</span>';
    return starsHtml(row.avg) + "<b>" + round1(row.avg) + "</b>" +
           '<span class="rv-count">(' + row.count +
           (longForm ? (row.count === 1 ? " review" : " reviews") : "") + ")</span>";
  }

  /* The compact chip under a product card. */
  function chipHtml(row) {
    if (!row) return "";
    var bits = [];
    if (row.count >= MIN_REVIEWS) {
      bits.push(starsHtml(row.avg) + "<b>" + round1(row.avg) + "</b>" +
                '<span class="rv-count">(' + row.count + ")</span>");
    }
    var who = ownersLabel(row, true);
    if (who) bits.push('<span class="rv-owners">' + who + "</span>");
    return bits.join('<span class="rv-dot">·</span>');
  }

  /* data-rv-chip carries a comma-separated list, not a single id, so a card
     for a two-tier product shows the ratings of both tiers rather than half
     of them. One id is just a list of one. */
  function paintChips(root) {
    var chips = (root || document).querySelectorAll("[data-rv-chip]");
    if (!chips.length) return;
    summary().then(function (products) {
      chips.forEach(function (el) {
        el.innerHTML = chipHtml(rollup(products, [idsOf(el, "data-rv-chip")]));
      });
    });
  }

  /* ---- the rating block in a product page's hero ----

     A visitor decides whether to keep reading in the first screenful, and
     until now everything that would have helped them do that sat a thousand
     pixels below the fold. This puts the two figures that matter — how many
     people have the thing, and what they scored it — in the button row, and
     makes the whole block the link down to the reviews themselves.

     Deliberately carries NO product ids of its own. It reads them off the
     [data-reviews] section further down the same page, so each page states
     its id list exactly once and the two can never drift apart. It stays
     hidden until it has something true to say: an empty rating box is worse
     than no rating box, because it advertises that nobody has bought this. */
  function paintHero(el) {
    var section = document.querySelector("[data-reviews]");
    var ids = section ? idsOf(section, "data-reviews") : [];
    if (!ids.length) return;
    summary().then(function (products) {
      var row = rollup(products, [ids]);
      var who = ownersLabel(row, true);
      var rated = row.count >= MIN_REVIEWS;
      if (!rated && !who) return;
      el.innerHTML =
        (rated ? '<span class="rv-hero-line">' + ratingHtml(row, true) + "</span>" : "") +
        '<span class="rv-hero-line rv-hero-sub">' +
          (who ? '<b class="rv-hero-people">' + who + "</b>" : "") +
          (who && rated ? '<span class="rv-dot">·</span>' : "") +
          (rated ? 'Read them <span class="arrow">&rarr;</span>' : "") +
        "</span>";
      el.hidden = false;
    });
  }

  /* ---- the catalogue's running total, above the card grid ----

     Repainted on every filter click with whatever is on screen underneath it,
     so the number always describes the cards the visitor can actually see:
     pick "Sector", and it becomes the sector's total. `groups` is a list of
     id-lists, one per visible card — see rollup() for why the two levels are
     added differently.

     It can only ever be as complete as the grid it describes, which is the
     point: a reader who does not believe it can add the chips up by hand. */
  function paintStats(el, groups) {
    if (!el) return;
    summary().then(function (products) {
      var row = rollup(products, groups);
      var who = ownersLabel(row);
      var rated = row.count >= MIN_REVIEWS;
      if (!rated && !who) { el.hidden = true; return; }
      el.innerHTML =
        (rated ? ratingHtml(row, true) : "") +
        (who ? (rated ? '<span class="rv-dot">·</span>' : "") +
               '<b class="rv-stat-people">' + who + "</b>" : "");
      el.hidden = false;
    });
  }

  /* Structured data, so Google can show stars beside the search result. Only
     emitted once a product genuinely has reviews — an AggregateRating with no
     ratings behind it is useless and against Google's own guidelines. */
  function injectJsonLd(name, avg, count) {
    if (!count) return;
    // tools/bake-reviews.mjs writes the same block straight into the file
    // before a deploy, for crawlers that never run this script. Where it has,
    // it wins: two AggregateRating blocks for one product is a structured-data
    // error, and the baked one is the only version a crawler is sure to see.
    if (document.querySelector("script[data-baked-reviews]")) return;
    var tag = document.createElement("script");
    tag.type = "application/ld+json";
    var canon = document.querySelector('link[rel="canonical"]');
    tag.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      // Same @id as the offers block tools/structured-data.py writes into the
      // page head, so the two read as one product.
      "@id": (canon ? canon.href : location.origin + location.pathname) + "#product",
      name: name,
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: round1(avg),
        reviewCount: count,
        bestRating: 5,
        worstRating: 1
      }
    });
    document.head.appendChild(tag);
  }

  function reviewHtml(r) {
    return '<li class="rv-item">' +
      '<div class="rv-item-head">' +
        starsHtml(r.rating) +
        '<span class="rv-who">' + esc(r.name) + "</span>" +
        // One tag, matching the one word used for the counts above it. The
        // worker still sends `verified` (paid vs free download) and nothing
        // here reads it; splitting the tag again means splitting the count
        // again, or the page contradicts itself.
        '<span class="rv-tag">Verified buyer</span>' +
      "</div>" +
      (r.body ? '<p class="rv-body">' + esc(r.body) + "</p>" : "") +
      "</li>";
  }

  /* The 5→1 breakdown. Drawn from the first review rather than held back until
     some threshold: one honest review is worth more than a blank space, and
     hiding the early ones only delays the day anyone trusts the page.

     Each row is a button that filters the list below to that rating, which is
     what every shop trains people to expect of a breakdown -- the bars look
     clickable whether or not they are, and a reader whose first instinct is
     "show me the one-star ones" is the reader most worth answering. A row with
     nothing behind it is inert rather than hidden, so the shape of the
     distribution still reads at a glance. */
  function barsHtml(reviews, active) {
    var counts = [0, 0, 0, 0, 0];
    reviews.forEach(function (r) { counts[r.rating - 1] += 1; });
    var out = "";
    for (var star = 5; star >= 1; star--) {
      var n = counts[star - 1];
      var pct = reviews.length ? (n / reviews.length) * 100 : 0;
      var on = active === star;
      out += '<button type="button" class="rv-bar-row' + (on ? " is-on" : "") + '"' +
             ' data-rv-star="' + star + '" aria-pressed="' + (on ? "true" : "false") + '"' +
             (n ? "" : " disabled") +
             ' aria-label="' + (n ? "Show the " + n + " review" + (n === 1 ? "" : "s") +
                                    " rated " + star + " out of 5"
                                  : "No reviews rated " + star + " out of 5") + '">' +
             "<span>" + star + "★</span>" +
             '<span class="rv-bar"><span class="rv-bar-fill" style="width:' + pct.toFixed(1) + '%"></span></span>' +
             "<span>" + n + "</span></button>";
    }
    return '<div class="rv-bars">' + out + "</div>";
  }

  /* A token arrives in the URL when someone clicks the link in a review email.
     Stashing it lets the form on the page they land on post straight through,
     and it survives them wandering off to another product. */
  function storedToken() {
    try {
      var fromUrl = new URLSearchParams(location.search).get("t");
      if (fromUrl) sessionStorage.setItem("reviewToken", fromUrl);
      return sessionStorage.getItem("reviewToken") || "";
    } catch (e) {
      return "";
    }
  }

  /* What this browser last posted, so somebody who wants to change their mind
     finds their own words in the box rather than an empty form. Kept locally
     and never sent anywhere: asking the server "has this address reviewed?"
     would answer that question for anyone who typed in an address.

     It is a convenience, not the mechanism. The edit works because the server
     replaces the row for that email and product — from any browser, on any
     device, with or without this. */
  var DRAFT_KEY = "reviewMine";

  function myReview(product) {
    try {
      return (JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}") || {})[product] || null;
    } catch (e) {
      return null;
    }
  }

  function rememberReview(product, data) {
    try {
      var all = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}") || {};
      all[product] = data;
      localStorage.setItem(DRAFT_KEY, JSON.stringify(all));
    } catch (e) { /* private mode — the edit still works, the prefill does not */ }
  }

  /* `products` is the page's whole id list, not just its first tier. A page
     selling two tiers renders ONE form, and if this browser's saved review
     sits on the second tier — somebody who bought the checklist with the AI
     skill — looking only at the first would show them an empty form and
     quietly offer to create a second review instead of editing theirs. */
  function formHtml(products, token) {
    var product = products.filter(myReview)[0] || products[0];
    var mine = myReview(product);
    var stars = "";
    /* Emitted 5 first, down to 1. That looks backwards and is not: the row is
       drawn with `flex-direction: row-reverse`, so the LAST star in the source
       is the leftmost on screen and this comes out as 1..5 left to right, the
       way everybody reads it.

       Written the obvious way round -- 1..5 in the source -- the reversed row
       put 5 on the far left and 1 on the far right, so every visitor who
       tapped the rightmost star meaning five stars filed a one-star review.
       Worse, the highlight hid it: hovering the rightmost star lights every
       star to its left, which is all five of them. Two real reviews reading
       "really useful, thanks" went up as 1 star before anyone worked out why.
       The reversal is load-bearing for the :hover rule, so the source order is
       what has to move. */
    for (var n = 5; n >= 1; n--) {
      stars += '<label class="rv-rate-star"><input type="radio" name="rv-rating-' + esc(product) +
               '" value="' + n + '"' + (mine && mine.rating === n ? " checked" : "") +
               ' required><span aria-hidden="true">★</span>' +
               '<span class="sr-only">' + n + " star" + (n > 1 ? "s" : "") + "</span></label>";
    }
    return '<form class="rv-form" data-rv-form="' + esc(product) + '" novalidate>' +
      '<p class="micro-label">' +
        (mine ? "Change your review" : "Bought this? Say what you thought.") + "</p>" +
      '<fieldset class="rv-rate"><legend class="sr-only">Your rating</legend>' + stars + "</fieldset>" +
      '<input type="text" class="rv-input" name="name" maxlength="60" placeholder="Your name" ' +
        'value="' + esc(mine ? mine.name : "") + '" required aria-label="Your name">' +
      (token ? "" :
        '<input type="email" class="rv-input" name="email" placeholder="The email you bought with" ' +
        'value="' + esc(mine ? mine.email : "") + '" required aria-label="Email address">') +
      '<textarea class="rv-input rv-textarea" name="body" maxlength="1200" rows="4" ' +
        'placeholder="What was useful? What wasn&#39;t? (optional)" aria-label="Your review">' +
        esc(mine ? mine.body : "") + "</textarea>" +
      '<button type="submit" class="btn btn--solid">' +
        (mine ? "Update my review" : "Post review") + "</button>" +
      // Said plainly, because the thing people assume is that a review is
      // permanent and they had better get it right first time.
      '<p class="rv-fine">It goes up straight away, and you can change it any ' +
        'time by posting again with the same email.</p>' +
      '<p class="rv-note" aria-live="polite"></p>' +
    "</form>";
  }

  /* `products` is a list because several pages sell one product at two tiers —
     the checklist with and without the AI skill, the Playbook with and without
     the scanner. Those are the same thing to a reader, and splitting their
     reviews across two invisible ids would halve the count on a page that has
     few enough of them already.

     The form does not know which tier this visitor owns, so it offers the
     review to each id in turn and keeps the first the worker accepts. Trying
     is cheap and eligibility is the worker's business, not the browser's. */
  function wireForm(section, products, existing) {
    var form = section.querySelector("[data-rv-form]");
    if (!form) return;
    var note = form.querySelector(".rv-note");
    var btn = form.querySelector("button");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var rating = form.querySelector('input[name^="rv-rating-"]:checked');
      var nameEl = form.querySelector('input[name="name"]');
      var emailEl = form.querySelector('input[name="email"]');
      var token = storedToken();

      if (!rating) { note.textContent = "Pick a star rating first."; return; }
      if (!nameEl.value.trim()) { note.textContent = "Add the name you would like shown."; return; }
      if (emailEl && !emailEl.value.trim()) { note.textContent = "We need the email you bought with."; return; }
      /* `products` is this page's tiers, tried in turn — but a person who is
         changing an existing review should have that tier tried FIRST, or the
         server creates a second review on the other tier instead of replacing
         the one they meant. */
      var mineFirst = products.slice().sort(function (a, b) {
        return (myReview(b) ? 1 : 0) - (myReview(a) ? 1 : 0);
      });

      btn.disabled = true;
      note.textContent = "Sending…";

      var payload = {
        t: token || undefined,
        email: emailEl ? emailEl.value.trim() : undefined,
        rating: Number(rating.value),
        name: nameEl.value.trim(),
        body: form.querySelector('textarea[name="body"]').value.trim()
      };

      function attempt(i) {
        if (i >= mineFirst.length) {
          note.textContent = "No purchase found under that email address. Reviews are open to buyers only.";
          btn.disabled = false;
          return;
        }
        payload.product = mineFirst[i];
        fetch(API + "/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            // 403 here means "you don't own THIS tier" — try the next one
            // before telling anyone they didn't buy it.
            if (!res.ok) return attempt(i + 1);
            /* Kept so a return visit finds their own words in the box. Stored
               under the tier the server actually accepted, which is the one
               formHtml() will ask for. */
            rememberReview(payload.product, {
              email: payload.email || "",
              name: payload.name,
              rating: payload.rating,
              body: payload.body
            });
            var willShow = res.d.updated
              ? (existing || 0) >= MIN_REVIEWS
              : (existing || 0) + 1 >= MIN_REVIEWS;
            form.innerHTML = '<p class="rv-note">' +
              (res.d.published
                ? (willShow
                    ? (res.d.updated
                        ? "Updated — your review is live. Reload to see it."
                        : "Thanks — your review is live. Reload to see it.")
                    : (res.d.updated
                        ? "Updated — thank you."
                        : "Thank you — your review is saved. Reviews appear on this page once three buyers have written one."))
                : res.d.message || "Saved.") +
              "</p>";
            // The average has moved; don't let a stale cache hide it.
            try { sessionStorage.removeItem(CACHE_KEY); } catch (e) {}
          })
          .catch(function () {
            note.textContent = "Could not reach the server. Try again in a moment.";
            btn.disabled = false;
          });
      }
      attempt(0);
    });
  }

  function paintSection(section) {
    var products = (section.getAttribute("data-reviews") || "")
      .split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    if (!products.length || !API) return;

    Promise.all([summary()].concat(products.map(function (id) {
      return fetch(API + "/reviews?product=" + encodeURIComponent(id))
        .then(function (r) { return r.json(); })
        .then(function (d) { return (d && d.reviews) || []; })
        .catch(function () { return []; });
    }))).then(function (all) {
      var products_ = all[0];
      var reviews = [].concat.apply([], all.slice(1))
        .sort(function (a, b) { return (b.featured - a.featured) || (b.created - a.created); });

      /* People counts across tiers take the MAX rather than the sum. Someone
         who bought the base edition and later upgraded is one person in two
         rows, and adding them would count them twice. Understating is
         survivable; a number the site can be caught inflating is not. */
      var most = function (key) {
        return products.reduce(function (n, id) {
          return Math.max(n, (products_[id] && products_[id][key]) || 0);
        }, 0);
      };
      var who = ownersLabel({ owners: most("owners") }, true);
      var shown = reviews.length >= MIN_REVIEWS;

      // The visible list is the authority on the average — it is the same rows
      // the reader can count on screen, so the two can never disagree.
      var avg = reviews.length
        ? reviews.reduce(function (t, r) { return t + r.rating; }, 0) / reviews.length
        : 0;

      /* The bars and the list are repainted together when a star is picked;
         the form is drawn once and left alone, because rebuilding it would
         throw away whatever the visitor had already typed into it. */
      var filter = 0;

      function bodyHtml() {
        var shown = filter ? reviews.filter(function (r) { return r.rating === filter; }) : reviews;
        return barsHtml(reviews, filter) +
          (filter
            ? '<p class="rv-filter-note">Showing ' + shown.length +
              (shown.length === 1 ? " review" : " reviews") + " rated " + filter +
              '★ · <button type="button" class="rv-clear" data-rv-star="0">Show all ' +
              reviews.length + "</button></p>"
            : "") +
          '<ul class="rv-list">' + shown.map(reviewHtml).join("") + "</ul>";
      }

      /* Under the floor the list, the bars and the average all wait; the
         form is still drawn, because it is the only way past the floor. */
      section.innerHTML =
        '<div class="rv-head">' +
          "<h2>" + (shown ? "What buyers say" : "Reviews") + "</h2>" +
          (shown || who
            ? '<p class="rv-summary">' +
                (shown
                  ? starsHtml(avg) + "<b>" + round1(avg) + "</b> out of 5 · " +
                    reviews.length + " reviews"
                  : "") +
                (who ? (shown ? " · " : "") + '<span class="rv-owners">' + who + "</span>" : "") +
              "</p>"
            : "") +
        "</div>" +
        (shown ? '<div class="rv-body-wrap" data-rv-body>' + bodyHtml() + "</div>" : "") +
        formHtml(products, storedToken());

      var wrap = section.querySelector("[data-rv-body]");
      if (wrap) {
        wrap.addEventListener("click", function (e) {
          var hit = e.target.closest("[data-rv-star]");
          if (!hit) return;
          var star = Number(hit.getAttribute("data-rv-star"));
          // Pressing the star already showing clears it, so the same button
          // gets you out of the filter you got in with.
          filter = star === filter ? 0 : star;
          wrap.innerHTML = bodyHtml();
        });
      }

      wireForm(section, products, reviews.length);
      // Structured data only for a rating the page actually shows.
      if (shown) injectJsonLd(document.title.split("—")[0].trim(), avg, reviews.length);
    });
  }

  /* The homepage strip: the best thing anyone has said about anything. */
  function paintStrip(el) {
    summary().then(function (products) {
      var total = Object.keys(products).reduce(function (n, id) {
        return n + ((products[id] && products[id].count) || 0);
      }, 0);
      if (total < MIN_REVIEWS) { el.hidden = true; return; }
      var best = Object.keys(products)
        .map(function (id) { return products[id].best; })
        .filter(function (r) { return r && r.body; })
        .sort(function (a, b) { return (b.rating - a.rating) || (b.body.length - a.body.length); })
        .slice(0, 3);
      if (!best.length) { el.hidden = true; return; }
      // Appended, not assigned: the section carries its own heading in the
      // HTML so the page still reads correctly with JavaScript off.
      el.insertAdjacentHTML("beforeend", '<ul class="rv-strip-list">' + best.map(function (r) {
        return '<li class="rv-strip-item">' + starsHtml(r.rating) +
               '<p class="rv-body">' + esc(r.body) + "</p>" +
               '<span class="rv-who">' + esc(r.name) + "</span>" +
               '<span class="rv-tag">Verified buyer</span>' +
               "</li>";
      }).join("") + "</ul>");
      el.hidden = false;
    });
  }

  function init() {
    document.querySelectorAll("[data-reviews]").forEach(paintSection);
    var hero = document.querySelector("[data-rv-hero]");
    if (hero) paintHero(hero);
    var strip = document.querySelector("[data-reviews-strip]");
    if (strip) paintStrip(strip);
    paintChips(document);
    /* The catalog grid rebuilds its cards from scratch on every filter-chip
       click, so the chips are repainted on the same signal the prices are. */
    document.addEventListener("shop:rendered", function () { paintChips(document); });
  }

  return {
    init: init,
    summary: summary,
    starsHtml: starsHtml,
    chipHtml: chipHtml,
    paintChips: paintChips,
    paintStats: paintStats,
    rollup: rollup
  };
})();

/* ============================================================
   FREE DOWNLOAD MOUNTS — a declarative version of the hand-built
   form on pitch-deck.html.

   Any element carrying data-lead-mount="<product-id>" gets an
   email field, a button, and the whole success/error dance, wired
   through the same wireLeadCapture() every other capture on the
   site uses. Optional attributes:

     data-lead-label   button text        (default "Get it free")
     data-lead-file    what arrives       (default "your download")
     data-lead-note    the line under the field
     data-lead-after   a line added under the success block
     data-lead-auto    present → also click the download once,
                       invisibly, the moment it is ready

   It exists because the free tools would otherwise each need a
   copy of pitch-deck.html's hundred-line page-local script. Two
   copies is a coincidence; six is a bug waiting to be fixed in
   five places. pitch-deck.html was that original copy and now
   mounts here like the rest.
   ============================================================ */
function initLeadMounts() {
  var mounts = document.querySelectorAll("[data-lead-mount]");
  if (!mounts.length) return;

  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
             .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  Array.prototype.forEach.call(mounts, function (mount, i) {
    var product = mount.getAttribute("data-lead-mount");
    var label = mount.getAttribute("data-lead-label") || "Get it free";
    var file = mount.getAttribute("data-lead-file") || "your download";
    var note = mount.getAttribute("data-lead-note") ||
      "We email the link as well, so you can't lose it. No spam.";
    var after = mount.getAttribute("data-lead-after") || "";
    var auto = mount.hasAttribute("data-lead-auto");
    var uid = "lead" + i;

    mount.innerHTML =
      '<form class="notify-form" novalidate style="justify-content: center;">' +
        '<input type="email" class="notify-input" id="' + uid + 'Email" ' +
          'placeholder="you@email.com" required aria-label="Email address">' +
        '<button type="submit" class="btn btn--gold">' + esc(label) +
          ' <span class="arrow">→</span></button>' +
      '</form>' +
      '<p class="notify-note">' + esc(note) + "</p>" +
      '<p class="notify-note" role="status" aria-live="polite"></p>' +
      '<div hidden></div>';

    var form = mount.querySelector("form");
    var emailInput = mount.querySelector("input");
    var btn = mount.querySelector("button");
    var notes = mount.querySelectorAll(".notify-note");
    var privacy = notes[0];
    var status = notes[1];
    var success = mount.querySelector("div[hidden]");

    wireLeadCapture({
      form: form,
      emailInput: emailInput,
      submitBtn: btn,
      statusEl: status,
      product: product,
      comingSoonMessage: "Coming very soon — check back shortly.",
      onSuccess: function (d, email) {
        if (!d.url) {
          // Defensive: the worker's contract always returns a url for a
          // product with a FILES row. If that ever regresses, fail visibly
          // rather than "succeeding" with nothing to download.
          emailInput.disabled = false;
          btn.disabled = false;
          status.textContent = (d && d.error) ||
            "Something went wrong — please try again in a moment.";
          return;
        }
        // A visible link, never an automatic redirect on its own: if the
        // download is blocked or the tab is slow, there is still something
        // to click. Same rule as the paid checkout's success step.
        form.hidden = true;
        privacy.hidden = true;
        status.textContent = "";
        success.hidden = false;
        success.innerHTML =
          '<a class="btn btn--solid" href="' + esc(d.url) + '">Download ' +
            esc(file) + ' <span class="arrow">→</span></a>' +
          '<p class="notify-note">Sent to <b>' + esc(email) + '</b> too — ' +
            'and you can re-download any time from ' +
            '<a href="/my-library">your library</a>.</p>' +
          (after ? '<p class="notify-note">' + esc(after) + "</p>" : "");
        try { localStorage.setItem("freeTool:" + product, "1"); } catch (e) {}

        // Belt-and-suspenders delivery: the visible link above is the one
        // that always works, and this is a single quiet attempt on top of
        // it. A blocker killing the automatic click therefore strands
        // nobody — which is why the link is rendered first, not instead.
        if (auto) {
          var shot = document.createElement("a");
          shot.href = d.url;
          shot.rel = "noopener";
          shot.style.display = "none";
          document.body.appendChild(shot);
          shot.click();
          shot.remove();
        }
      }
    });
  });
}

/* ============================================================
   PROMO FILM — a looping product film with its own Pause and Sound
   buttons. Markup: a [data-promo-video] box holding a <video> and a
   .pv-controls row (see indian-buybacks.html).

   The HTML ships with the browser's native `controls`, and no
   `autoplay`, so the film is still watchable if this never runs. This
   swaps those for the two buttons and decides whether to start it.

   Muted is not a preference: every browser refuses to autoplay a video
   with sound, so it has to start silent and let the visitor opt in.
   That is why the Sound button carries a visible "Tap for sound" hint
   until it is pressed once.

   It plays only while on screen. Off screen it pauses, which spares a
   phone's battery on a long page, and it resumes on return -- unless
   the visitor paused it, which is a decision this never overrides.
   Someone who asked the OS for reduced motion gets the poster and a
   Play button instead of a film that starts by itself.
   ============================================================ */
function wirePromoVideo(box) {
  var v = box.querySelector("video");
  var playBtn = box.querySelector("[data-pv-play]");
  var soundBtn = box.querySelector("[data-pv-sound]");
  var controls = box.querySelector(".pv-controls");
  if (!v || !playBtn || !soundBtn || !controls) return;

  v.removeAttribute("controls");
  v.muted = true;
  v.loop = true;
  controls.hidden = false;

  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var userPaused = !!reduce;   // reduced motion: start still, Play is the consent
  var inView = false;

  function paint() {
    var paused = v.paused;
    playBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    playBtn.setAttribute("aria-label", paused ? "Play the film" : "Pause the film");
    soundBtn.setAttribute("aria-pressed", v.muted ? "false" : "true");
    soundBtn.setAttribute("aria-label", v.muted ? "Turn sound on" : "Turn sound off");
    box.classList.toggle("is-paused", paused);
    box.classList.toggle("is-sound", !v.muted);
  }

  function play() {
    var p = v.play();
    // A refused play() (data saver, a locked-down browser) just leaves the
    // poster up with the Play button showing -- never an uncaught rejection.
    if (p && p.catch) p.catch(paint);
  }

  function togglePlay() {
    if (v.paused) { userPaused = false; play(); }
    else { userPaused = true; v.pause(); }
  }

  playBtn.addEventListener("click", togglePlay);
  v.addEventListener("click", togglePlay);
  soundBtn.addEventListener("click", function () {
    v.muted = !v.muted;
    box.classList.add("has-chosen-sound");      // the hint has done its job
    // Asking for sound is asking to watch.
    if (!v.muted && v.paused) { userPaused = false; play(); }
    paint();
  });
  ["play", "pause", "volumechange"].forEach(function (ev) {
    v.addEventListener(ev, paint);
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (inView && !userPaused) play();
      else if (!inView && !v.paused) v.pause();  // not userPaused: we paused it
    }, { threshold: 0.35 }).observe(v);
  } else if (!userPaused) {
    play();
  }
  paint();
}

document.addEventListener("DOMContentLoaded", function () {
  initPaidCheckout();
  initLeadMounts();
  initBundleOffer();
  REVIEWS.init();
  Array.prototype.forEach.call(
    document.querySelectorAll(".deck-carousel-wrap"),
    wireDeckCarousel
  );
  Array.prototype.forEach.call(
    document.querySelectorAll("[data-promo-video]"),
    wirePromoVideo
  );
});

(function () {
  "use strict";

  /* Page fade-in */
  document.addEventListener("DOMContentLoaded", function () {
    document.body.classList.add("is-loaded");
  });

  /* Fill in links & text marked with data-config attributes */
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-config]").forEach(function (el) {
      var key = el.getAttribute("data-config");
      var val = CONFIG[key];
      if (!val) return;
      if (el.tagName === "A") { el.href = val; el.target = "_blank"; el.rel = "noopener"; }
    });
    document.querySelectorAll("[data-config-text]").forEach(function (el) {
      var key = el.getAttribute("data-config-text");
      if (CONFIG[key]) el.textContent = CONFIG[key];
    });
    document.querySelectorAll(".js-year").forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  });

  /* Mobile menu — right-side drawer with a scrim behind it */
  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.querySelector(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (!toggle || !links) return;

    var scrim = document.createElement("div");
    scrim.className = "nav-scrim";
    document.body.appendChild(scrim);

    function setOpen(open) {
      links.classList.toggle("is-open", open);
      scrim.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.style.overflow = open ? "hidden" : "";
      if (open) {
        var firstLink = links.querySelector("a");
        if (firstLink) firstLink.focus();
      } else if (links.contains(document.activeElement)) {
        toggle.focus();   // the drawer is about to be hidden; don't strand focus in it
      }
    }

    toggle.addEventListener("click", function () {
      setOpen(!links.classList.contains("is-open"));
    });
    scrim.addEventListener("click", function () { setOpen(false); });
    links.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { setOpen(false); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && links.classList.contains("is-open")) setOpen(false);
    });
  });

  /* Scroll-reveal animations.

     revealIn() is exported to the rest of this file because the observer is
     set up at DOMContentLoaded, and anything that BUILDS .fade-up elements in
     its own DOMContentLoaded handler further down (the journey, for one) does
     so after this has already taken its snapshot of the page. Those elements
     would then sit at opacity 0 for ever — present, laid out and clickable,
     but invisible. Any module that injects .fade-up markup must call
     revealIn() on its container afterwards. */
  var fadeObserver = null;
  var fadePending = [];

  /* Anything whose top is already above the bottom of the screen -- on it, or
     scrolled past -- is shown now. The observer only ever reports elements
     that cross the viewport, so one a fast scroll jumped clean over would
     otherwise stay invisible when the reader scrolls back to it. */
  function revealPassed() {
    var limit = window.innerHeight;
    fadePending = fadePending.filter(function (el) {
      if (el.getBoundingClientRect().top < limit) {
        el.classList.add("is-visible");
        if (fadeObserver) fadeObserver.unobserve(el);
        return false;
      }
      return true;
    });
  }

  function revealIn(root) {
    var els = (root || document).querySelectorAll(".fade-up");
    if (!fadeObserver) {
      els.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    els.forEach(function (el) {
      if (el.classList.contains("is-visible")) return;
      fadePending.push(el);
      fadeObserver.observe(el);
    });
    revealPassed();
  }

  var fadeTick = false;
  window.addEventListener("scroll", function () {
    if (fadeTick || !fadePending.length) return;
    fadeTick = true;
    requestAnimationFrame(function () { fadeTick = false; revealPassed(); });
    // rAF never fires in a hidden tab; a timer makes sure it still happens.
    setTimeout(function () { if (fadeTick) { fadeTick = false; revealPassed(); } }, 120);
  }, { passive: true });

  document.addEventListener("DOMContentLoaded", function () {
    if ("IntersectionObserver" in window) {
      fadeObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            fadeObserver.unobserve(entry.target);
            fadePending = fadePending.filter(function (el) { return el !== entry.target; });
          }
        });
        /* threshold must stay 0. A percentage threshold asks for N% of the
           element to be on screen AT ONCE, which an element taller than the
           viewport can never satisfy: the products section is ~6000px on a
           phone, so the old 0.12 needed 720px visible inside a 600px window
           and the section stayed at opacity 0 forever -- cards present and
           clickable, but invisible. A 0 threshold with a percentage bottom
           margin reveals on first contact and cannot fail at any height. */
      }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
    }
    revealIn(document);
  });

  /* Ticker: duplicate the track content once for a seamless loop */
  document.addEventListener("DOMContentLoaded", function () {
    var track = document.querySelector(".ticker-track");
    if (track) track.innerHTML += track.innerHTML;
  });

  /* ---------- Blog: load posts from the blog worker ---------- */

  function formatDate(str) {
    var d = new Date(str);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function postCard(post) {
    var a = document.createElement("a");
    a.className = "post-card";
    a.href = safeHttps(post.link) || CONFIG.substackUrl;
    a.target = "_blank";
    a.rel = "noopener";

    var date = document.createElement("div");
    date.className = "date";
    date.textContent = formatDate(post.date);

    var h3 = document.createElement("h3");
    h3.textContent = post.title;

    var p = document.createElement("p");
    p.textContent = post.subtitle || "";

    a.appendChild(date);
    a.appendChild(h3);
    a.appendChild(p);
    return a;
  }

  /* A home-page post: the cover image Substack returns, or a plain brand
     panel when a post has none (or the image fails to load). Only https
     links and images are used, whatever the feed sends. */
  function safeHttps(u) {
    return /^https:\/\//i.test(String(u || "")) ? String(u) : "";
  }
  function homePostCard(post) {
    var a = document.createElement("a");
    a.className = "hp-post";
    a.href = safeHttps(post.link) || CONFIG.substackUrl;
    a.target = "_blank";
    a.rel = "noopener";

    var media = document.createElement("span");
    media.className = "hp-post-media";
    var src = safeHttps(post.image);
    if (src) {
      var img = document.createElement("img");
      img.src = src;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.width = 640;
      img.height = 360;
      img.addEventListener("error", function () { img.remove(); });
      media.appendChild(img);
    }

    var date = document.createElement("span");
    date.className = "hp-post-date";
    date.textContent = formatDate(post.date);

    var h3 = document.createElement("h3");
    h3.textContent = post.title || "";

    var p = document.createElement("p");
    p.textContent = post.subtitle || "";

    a.appendChild(media);
    a.appendChild(date);
    a.appendChild(h3);
    a.appendChild(p);
    return a;
  }

  function substackFallback(container) {
    container.innerHTML = "";
    var p = document.createElement("p");
    p.className = "text-muted";
    p.textContent = "All essays live on Substack — analyses, findings, and a bit more.";
    var link = document.createElement("p");
    link.style.marginTop = "1.25rem";
    var a = document.createElement("a");
    a.className = "link-arrow";
    a.href = CONFIG.substackUrl;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = 'Read on Substack <span class="arrow">→</span>';
    link.appendChild(a);
    container.appendChild(p);
    container.appendChild(link);
  }

  /* A paid post, as it appears in the "Unlock" section of the Blog page.
     These come from the PAID_POSTS list at the top of this file, not from
     Substack, because the full text never lives on Substack. */
  function paidCard(post, prefix) {
    var a = document.createElement("a");
    a.className = "post-card post-card--paid";
    a.href = (prefix || "") + "unlock/" + post.slug;

    var date = document.createElement("div");
    date.className = "date";
    date.textContent = formatDate(post.date) + (post.kicker ? " · " + post.kicker : "");

    var h3 = document.createElement("h3");
    h3.textContent = post.title;
    var lock = document.createElement("span");
    lock.className = "lock";
    lock.textContent = "Paid";
    h3.appendChild(lock);

    var p = document.createElement("p");
    p.textContent = post.subtitle || "";

    a.appendChild(date);
    a.appendChild(h3);
    a.appendChild(p);
    return a;
  }

  /* The free preview of a paid post is still published on Substack, so it
     comes back in the feed. Drop it from the free list — it already has its
     own card in the Unlock section, and listing it twice is confusing. */
  function isPaid(post) {
    var title = String(post.title || "").toLowerCase();
    return PAID_POSTS.some(function (p) {
      var ft = String(p.feedTitle || "").toLowerCase();
      return ft && (title.indexOf(ft) === 0 || ft.indexOf(title) === 0);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var blogList = document.getElementById("blog-list");   // blog page: free posts
    var paidList = document.getElementById("paid-list");   // blog page: paid posts
    var homePosts = document.getElementById("home-posts"); // home page: latest 3

    // Paid posts are a local list, so they render instantly — no worker needed.
    if (paidList) {
      if (PAID_POSTS.length) {
        paidList.innerHTML = "";
        PAID_POSTS.forEach(function (p) { paidList.appendChild(paidCard(p, "")); });
      } else {
        paidList.closest(".blog-group").hidden = true;
      }
    }

    if (!blogList && !homePosts) return;

    var workerUrl = (CONFIG.blogWorkerUrl || "").replace(/\/+$/, "");
    if (!workerUrl) {
      // Blog worker not connected yet — show the Substack link instead.
      if (blogList) substackFallback(blogList);
      return; // home page keeps its built-in Substack link
    }

    /* Which Substack each toggle button reads from, and where its own
       "Subscribe" button should point. Keys match data-pub in blog.html and
       the PUBLICATIONS table in Payment System/blog-worker.js. */
    var PUB_LINKS = {
      main:     CONFIG.substackUrl,
      ssi:      CONFIG.substackSsiUrl,
      listings: CONFIG.substackListingsUrl
    };
    /* What the free-posts block calls itself per publication. Without this the
       heading says "Writing." over another publication's posts, which reads
       like a bug. */
    var PUB_TEXT = {
      main:     { heading: "Writing", note: "Free to read, always. Published on Substack." },
      ssi:      { heading: "Special Situations India", note: "Mergers, demergers, buybacks and open offers, as they are announced. Free to read on Substack." },
      listings: { heading: "Listings Tracker", note: "Every new listing, tracked as it happens. Free to read on Substack." }
    };
    var toggle = document.querySelector(".pub-toggle");
    var subscribeBtn = document.querySelector("[data-pub-subscribe]");
    var unlockGroup = document.getElementById("unlock-group");
    var writingHeading = document.getElementById("writing-heading");
    var writingNote = document.getElementById("writing-note");
    var cache = {};          // pub -> posts, so re-toggling costs no request
    var activePub = "main";
    var requestId = 0;       // guards against a slow tab landing after a fast one

    function render(pub, posts) {
      // The paid-post filter only makes sense for the publication those
      // previews are actually published on.
      var list = pub === "main" ? posts.filter(function (p) { return !isPaid(p); }) : posts;
      if (blogList) {
        blogList.innerHTML = "";
        if (!list.length) { substackFallback(blogList); return; }
        list.forEach(function (post) { blogList.appendChild(postCard(post)); });
      }
      if (homePosts) {
        homePosts.innerHTML = "";
        list.slice(0, 3).forEach(function (post) { homePosts.appendChild(homePostCard(post)); });
      }
    }

    /* Everything that depends on WHICH publication is selected rather than on
       whether its posts have arrived yet. Runs immediately on toggle so the
       page re-labels itself while the fetch is still in flight. */
    function applyPubChrome(pub) {
      if (subscribeBtn && PUB_LINKS[pub]) subscribeBtn.href = PUB_LINKS[pub];
      // Paid posts exist only on the main publication.
      if (unlockGroup) unlockGroup.hidden = pub !== "main";
      var text = PUB_TEXT[pub] || PUB_TEXT.main;
      if (writingHeading) {
        writingHeading.innerHTML = "";
        writingHeading.appendChild(document.createTextNode(text.heading));
        var dot = document.createElement("span");
        dot.style.color = "var(--accent)";
        dot.textContent = ".";
        writingHeading.appendChild(dot);
      }
      if (writingNote) writingNote.textContent = text.note;
    }

    function load(pub, isRetry) {
      activePub = pub;
      applyPubChrome(pub);
      if (cache[pub]) { render(pub, cache[pub]); return; }

      if (blogList) blogList.innerHTML = '<p class="text-muted">Loading posts…</p>';
      var ticket = ++requestId;

      fetch(workerUrl + (pub === "main" ? "" : "?pub=" + encodeURIComponent(pub)))
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (ticket !== requestId) return;   // a newer toggle already won
          if (!data || !data.ok || !data.posts || !data.posts.length) throw new Error("empty");
          cache[pub] = data.posts;
          render(pub, data.posts);
        })
        .catch(function () {
          if (ticket !== requestId) return;
          /* One retry before giving up. Substack rate-limits Cloudflare's
             shared servers, and a single 429 is enough to drop the visitor
             onto the generic "Read on Substack" text even though the feed is
             fine a second later. The worker does not cache failures, so a
             retry genuinely re-asks upstream. */
          if (!isRetry) {
            setTimeout(function () {
              if (ticket !== requestId) return;   // they toggled away meanwhile
              load(pub, true);
            }, 1500);
            return;
          }
          if (blogList) substackFallback(blogList);
          // home page keeps its built-in Substack link on failure
        });
    }

    if (toggle) {
      toggle.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-pub]");
        if (!btn) return;
        var pub = btn.getAttribute("data-pub");
        if (pub === activePub) return;
        toggle.querySelectorAll("[data-pub]").forEach(function (b) {
          b.classList.toggle("is-on", b === btn);
        });
        load(pub);
      });
    }

    load("main");
  });

  /* ============================================================
     PRICING — one call to the payment worker tells us which country
     the visitor is in, and therefore whether they should see ₹ or $.
     Every element marked data-price="book" (or "bundle") gets its
     text swapped. The rupee price is left in the HTML as the default,
     so Indian visitors — most visitors — see the right number with no
     flicker, and the page stays correct even if the worker is down.
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    var priced = document.querySelectorAll("[data-price]");
    var toggles = document.querySelectorAll("[data-cur-toggle]");
    // On products.html the shelves ([data-shelf]) start EMPTY -- its
    // [data-price] cards only exist after the catalog module's render()
    // runs, which is AFTER this DOMContentLoaded handler (registered
    // later in this file). So priced.length is 0 here even though pricing
    // absolutely applies to that page. Don't bail in that case -- only
    // bail when there's neither a priced element now NOR a shop grid that
    // could add one later.
    if (!priced.length && !document.querySelector("[data-shelf]")) return;

    /* The SHOP worker, not the payment worker. /pricing used to be answered by
       the older worker.js, whose price table only ever listed "book" and
       "bundle" -- so the loop below found no row for the other ten products
       and silently left them at the rupee figure baked into the HTML. An
       Indian visitor never noticed; everyone else saw two dollar prices and
       ten rupee ones on the same page. The shop worker builds this response
       from the same ITEMS table it charges from, so it cannot fall behind the
       catalogue again. worker.js keeps its own /pricing for the paid post. */
    var API = (CONFIG.shopWorkerUrl || CONFIG.paymentWorkerUrl || "").replace(/\/+$/, "");
    if (!API) return;

    var table = null;
    var currency = localStorage.getItem("preferredCurrency") || "INR";
    var chosen = !!localStorage.getItem("preferredCurrency");

    function paint() {
      if (!table) return;
      // Re-query fresh every call rather than reusing the `priced` NodeList
      // captured above -- the catalog module rebuilds the shelves'
      // [data-price] nodes from scratch (innerHTML = "") both on first
      // render and on every filter-chip click, and it dispatches
      // "shop:rendered" (listened for below) each time it does. A stale
      // NodeList captured once at DOMContentLoaded would miss every one of
      // those nodes.
      document.querySelectorAll("[data-price]").forEach(function (el) {
        var row = table[el.getAttribute("data-price")];
        if (row && row[currency]) el.textContent = row[currency];
      });
      // The struck-through "was" price is a rupee figure. Showing ₹799 next
      // to $9.99 would be nonsense, so it hides outside India.
      document.querySelectorAll("[data-price-was]").forEach(function (el) {
        el.style.display = currency === "INR" ? "" : "none";
      });
      toggles.forEach(function (t) {
        t.querySelectorAll("button[data-cur]").forEach(function (b) {
          b.classList.toggle("is-on", b.getAttribute("data-cur") === currency);
        });
        t.hidden = false;
      });
      // Let the checkout know which currency the buyer is looking at.
      document.body.setAttribute("data-currency", currency);
      // Bundle prices are local constants (see BUNDLES near the top), not
      // [data-price] nodes the loop above can reach, so they are repainted by
      // their own listener on this event.
      document.dispatchEvent(new Event("shop:currency"));
    }

    toggles.forEach(function (t) {
      t.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-cur]");
        if (!b) return;
        currency = b.getAttribute("data-cur");
        localStorage.setItem("preferredCurrency", currency);
        paint();
      });
    });

    // The catalog module (further down this file) dispatches this after
    // every render() -- both the first one and every filter-chip click --
    // so freshly-built [data-price] cards on products.html get painted
    // in the visitor's currency instead of staying stuck on the ₹ default
    // baked into the HTML/PRODUCTS data.
    document.addEventListener("shop:rendered", paint);

    fetch(API + "/pricing")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.products) return;
        table = d.products;
        if (!chosen) currency = d.currency;   // detected country wins until they choose
        paint();
      })
      .catch(function () { /* keep the ₹ prices already written in the HTML */ });
  });

  /* ============================================================
     YOUTUBE — the video page. One fetch to the YouTube worker
     fills both grids and the hero counters. The promise is kept
     so site search can reuse the same answer without asking twice.
     ============================================================ */
  var ytPromise = null;
  function getYouTubeData() {
    if (ytPromise) return ytPromise;
    var url = (CONFIG.youtubeWorkerUrl || "").replace(/\/+$/, "");
    if (!url) { ytPromise = Promise.resolve(null); return ytPromise; }
    ytPromise = fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && d.ok && d.long && d.shorts) ? d : null; })
      .catch(function () { return null; });
    return ytPromise;
  }

  function videoUrl(v, isShort) {
    var id = encodeURIComponent(String(v.id || ""));
    return "https://www.youtube.com/" + (isShort ? "shorts/" + id : "watch?v=" + id);
  }

  function videoCard(v, isShort) {
    var a = document.createElement("a");
    a.className = "yt-card" + (isShort ? " yt-card--short" : "");
    a.href = videoUrl(v, isShort);
    a.target = "_blank";
    a.rel = "noopener";

    var thumb = document.createElement("div");
    thumb.className = "yt-thumb";

    var img = document.createElement("img");
    img.src = v.thumb;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.width = isShort ? 270 : 480;
    img.height = isShort ? 480 : 270;
    // A Short's vertical thumbnail occasionally doesn't exist. Fall back once
    // to the ordinary 16:9 one rather than showing a broken image.
    if (v.thumbFallback) {
      img.addEventListener("error", function onError() {
        img.removeEventListener("error", onError);
        img.src = v.thumbFallback;
      });
    }
    thumb.appendChild(img);

    var h3 = document.createElement("h3");
    h3.className = "yt-title";
    h3.textContent = v.title;

    var meta = document.createElement("p");
    meta.className = "yt-meta";
    meta.textContent = [v.views, v.ago].filter(Boolean).join(" · ");

    a.appendChild(thumb);
    a.appendChild(h3);
    a.appendChild(meta);
    return a;
  }

  /* Worker missing or unreachable — show the channel link, not an error. */
  function youtubeFallback(split) {
    if (!split) return;
    split.innerHTML = "";
    split.className = "yt-split yt-split--empty";
    var p = document.createElement("p");
    p.className = "text-muted";
    p.textContent = "The video list is taking a moment. Everything is on the channel itself.";
    var wrap = document.createElement("p");
    wrap.style.marginTop = "1.25rem";
    var a = document.createElement("a");
    a.className = "link-arrow";
    a.href = CONFIG.youtubeUrl;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = 'Watch on YouTube <span class="arrow">→</span>';
    wrap.appendChild(a);
    split.appendChild(p);
    split.appendChild(wrap);
    var tabs = document.querySelector(".yt-tabs");
    if (tabs) tabs.hidden = true;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var longEl = document.getElementById("yt-long");
    if (!longEl) return;                       // every other page pays nothing
    var shortsEl = document.getElementById("yt-shorts");
    var split = document.querySelector(".yt-split");

    // Tabs. Present in the markup on every width; CSS shows them under 900px.
    var tabs = document.querySelector(".yt-tabs");
    if (tabs && split) {
      tabs.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-yt-tab]");
        if (!b) return;
        split.setAttribute("data-yt-tab-state", b.getAttribute("data-yt-tab"));
        tabs.querySelectorAll("button[data-yt-tab]").forEach(function (x) {
          var on = x === b;
          x.classList.toggle("is-on", on);
          x.setAttribute("aria-selected", on ? "true" : "false");
        });
      });
    }

    getYouTubeData().then(function (d) {
      if (!d) { youtubeFallback(split); return; }

      longEl.innerHTML = "";
      d.long.forEach(function (v) { longEl.appendChild(videoCard(v, false)); });
      if (!d.long.length) longEl.innerHTML = '<p class="text-muted">No long-form videos yet.</p>';

      if (shortsEl) {
        shortsEl.innerHTML = "";
        d.shorts.forEach(function (v) { shortsEl.appendChild(videoCard(v, true)); });
        if (!d.shorts.length) shortsEl.innerHTML = '<p class="text-muted">No shorts yet.</p>';
      }

      var stats = document.querySelector(".yt-stats");
      if (!stats || !d.channel) return;
      var subs = stats.querySelector('[data-yt-stat="subs"]');
      var vids = stats.querySelector('[data-yt-stat="videos"]');
      if (subs && d.channel.subs && !d.channel.subsHidden) {
        subs.querySelector("b").textContent = d.channel.subs;
        subs.hidden = false;
      }
      if (vids && d.channel.videoCount) {
        vids.querySelector("b").textContent = d.channel.videoCount;
        vids.hidden = false;
      }
      if ((subs && !subs.hidden) || (vids && !vids.hidden)) stats.hidden = false;
    });
  });

  /* ============================================================
     PRODUCTS CATALOG — the Products page, as shelves (spec S-1, S-2).

     Every element carrying data-shelf="<id>" is filled with the
     PRODUCTS whose `shelf` matches, in `rank` order: free things
     first, then the paid studies as large cards, then the bundles,
     then the software. All client-side: the data is static, so there
     is nothing to load.

     Above the shelves, the "Not sure where to start?" picker lights
     two cards for the kind of investor who pressed it, dims the rest
     and scrolls to the first. Pressing it again puts everything back.

     Deliberately does NOT use .card or .feature on the cards — those
     classes wire up the site-wide 3D tilt effect (see "Tilt panels"
     below), which on a multi-card grid fights the layout instead of
     helping it. Same call the YouTube page's .yt-card already made.
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    var shelves = document.querySelectorAll("[data-shelf]");
    if (!shelves.length) return;                // every other page pays nothing
    var main = document.getElementById("main") || document.body;
    var statsEl = document.querySelector("[data-shop-stats]");

    function productById(id) {
      return PRODUCTS.filter(function (p) { return p.id === id; })[0] || null;
    }

    /* Which shop-worker ids this card's rating covers. Most cards are one id;
       a page selling the same thing at two tiers names both, so the card and
       the running total above the shelves both count the pair once. */
    function reviewIdsFor(p) {
      return p.reviewIds || [p.cartId || p.id];
    }

    /* The price INSIDE the .price-tag span, so a currency switch can rewrite
       just this much without rebuilding the card (and without re-firing the
       "shop:rendered" event that would bounce straight back here).

       Paid cards read their figure from CART_ITEMS rather than from a
       [data-price] node. The [data-price] route only works for ids the LEGACY
       payment worker's /pricing route happens to know, which is two of them --
       so before this change a US visitor saw $ on the Field Guide and ₹ on
       everything else. CART_ITEMS already holds both currencies for every paid
       SKU, and it is the table the parity test pins to the shop worker. */
    function priceInner(p) {
      var item = p.cartId ? cartItem(p.cartId) : null;
      if (!item) return p.priceDisplay;
      var cur = currentCurrency();
      // The struck-through "was" figure is a rupee price. Showing ₹799 beside
      // $9.99 would be nonsense, so it only appears in INR.
      return ((p.priceWas && cur === "INR")
                ? '<span class="strike">' + p.priceWas + '</span>' : "") +
             (p.priceFrom ? '<span class="price-from">From </span>' : "") +
             formatMoney(cur, item.price[cur]);
    }

    function priceMarkup(p) {
      return '<span class="price-tag" data-card-price="' + p.id + '">' +
             priceInner(p) + '</span>';
    }

    function repaintPrices() {
      main.querySelectorAll("[data-card-price]").forEach(function (el) {
        var p = productById(el.getAttribute("data-card-price"));
        if (p) el.innerHTML = priceInner(p);
      });
    }

    function wireNotifyForm(card) {
      var form = card.querySelector(".notify-form");
      var note = card.querySelector(".notify-note");
      // Thin config wrapper around the shared wireLeadCapture (declared
      // above, outside this IIFE).
      wireLeadCapture({
        form: form,
        emailInput: form.querySelector(".notify-input"),
        submitBtn: form.querySelector("button"),
        statusEl: note,
        product: "notify-single-company",
        comingSoonMessage: "Coming soon — check back shortly.",
        onSuccess: function () {
          form.hidden = true;
          note.textContent = "Thanks — we'll email you the moment it is live.";
        }
      });
    }

    /* Two sizes. A flagship is a large card with the cover beside the full
       blurb; everything else is a small card with the cover above (or beside,
       on a phone) a one-line summary. Same parts in the same order either way,
       so the picker and the review chips treat them alike. */
    function productCard(p, big) {
      var cover = p.image
        ? '<div class="pcard-cover"><img src="' + p.image + '" alt="" width="1000" height="1250" loading="lazy" decoding="async"></div>'
        : "";
      var body =
        '<span class="pcard-kind">' + (big ? p.badge : (p.label || p.badge)) + '</span>' +
        '<h3 class="pcard-title">' + p.title + '</h3>' +
        '<p class="pcard-text">' + (big ? p.blurb : (p.short || p.blurb)) + '</p>';

      if (p.comingSoon) {
        var div = document.createElement("div");
        div.className = "pcard pcard--soon" + (big ? " pcard--flag" : "");
        div.setAttribute("data-pid", p.id);
        if (p.anchorId) div.id = p.anchorId;
        div.innerHTML = cover +
          '<div class="pcard-body">' + body +
            '<form class="notify-form" novalidate>' +
              '<input type="email" class="notify-input" placeholder="you@email.com" required aria-label="Email address">' +
              '<button type="submit" class="btn btn--solid">Notify me</button>' +
            '</form>' +
            '<p class="notify-note" aria-live="polite"></p>' +
          '</div>';
        wireNotifyForm(div);
        return div;
      }

      var a = document.createElement("a");
      a.className = "pcard" + (big ? " pcard--flag" : "");
      a.href = p.url;
      a.setAttribute("data-pid", p.id);
      if (p.anchorId) a.id = p.anchorId;
      a.innerHTML =
        '<span class="pcard-rec" aria-hidden="true">Start here</span>' +
        cover +
        '<div class="pcard-body">' + body +
          /* Empty until REVIEWS fills it, and it stays empty below the floors
             in REVIEWS (3 reviews, 25 buyers): the card is drawn at once and
             the figures arrive with the one summary request. */
          '<span class="rv-chip" data-rv-chip="' + reviewIdsFor(p).join(",") + '"></span>' +
          '<div class="pcard-foot">' +
            priceMarkup(p) +
            '<span class="link-arrow">' + (p.cta || "View details") + ' <span class="arrow" aria-hidden="true">→</span></span>' +
          '</div>' +
        '</div>';
      return a;
    }

    function onShelf(id) {
      return PRODUCTS
        .map(function (p, i) { return { p: p, i: i }; })
        .filter(function (x) { return x.p.shelf === id; })
        .sort(function (a, b) {
          var ra = a.p.rank == null ? 1e6 : a.p.rank;
          var rb = b.p.rank == null ? 1e6 : b.p.rank;
          return (ra - rb) || (a.i - b.i);
        })
        .map(function (x) { return x.p; });
    }

    function renderShelves() {
      shelves.forEach(function (host) {
        var id = host.getAttribute("data-shelf");
        host.innerHTML = "";
        onShelf(id).forEach(function (p) {
          host.appendChild(productCard(p, id === "flagship"));
        });
      });
      /* The proof line in the hero: every product's figures added up. It has
         no floor, unlike the per-product chips, because summed across the
         whole catalogue it is the honest headline. */
      REVIEWS.paintStats(statsEl, PRODUCTS.filter(function (p) {
        return p.shelf && !p.comingSoon;
      }).map(reviewIdsFor));
      // Tell the PRICING module (earlier in this file) that fresh nodes just
      // landed, so it can repaint them in the visitor's chosen currency.
      document.dispatchEvent(new Event("shop:rendered"));
    }

    function bundlePartsHtml(b) {
      return '<ul class="bundle-parts">' +
        b.parts.map(function (p) {
          return '<li>' + (BUNDLE_PART_NAMES[p] || p) + '</li>';
        }).join("") +
        // Free components are listed, not hidden: a buyer who does not know
        // the free research is in the box values the order at less than it is.
        (b.freeParts || []).map(function (p) {
          return '<li class="is-free">' + (BUNDLE_PART_NAMES[p] || p) +
                 ' <span class="free-tag">Free</span></li>';
        }).join("") +
      '</ul>';
    }

    /* The bundles. The FIRST entry in BUNDLES is drawn as the highlighted
       banner straight after the flagships (spec S-1: the best-value order sits
       where somebody weighing two studies is standing); the rest are ordinary
       cards under it. None of them is a link: the button is the buy trigger,
       and goes straight into the checkout modal. Re-rendered on a currency
       switch, which is why it writes its own prices rather than using
       [data-card-price]. */
    function renderBundles() {
      var banner = document.querySelector("[data-bundle-banner]");
      var host = document.getElementById("bundle-grid");
      var cur = currentCurrency();
      var top = BUNDLES[0];

      if (banner && top) {
        banner.innerHTML =
          '<div class="bb-copy">' +
            '<p class="bb-eyebrow">Best value · one order</p>' +
            '<h3>' + top.name + '</h3>' +
            (top.blurb ? '<p>' + top.blurb + '</p>' : "") +
          '</div>' +
          bundlePartsHtml(top) +
          '<div class="bb-buy">' +
            '<span class="price-tag">' +
              '<span class="strike">' + formatMoney(cur, top.list[cur]) + '</span>' +
              formatMoney(cur, top.price[cur]) +
            '</span>' +
            '<span class="bb-save">Save ' + formatMoney(cur, top.list[cur] - top.price[cur]) + '</span>' +
            '<button type="button" class="btn btn--gold" data-buy="' + top.id + '" ' +
              'data-buy-name="' + top.name + '">Get the library <span class="arrow" aria-hidden="true">→</span></button>' +
          '</div>';
      }

      if (!host) return;
      host.innerHTML = "";
      BUNDLES.slice(banner ? 1 : 0).forEach(function (b) {
        var card = document.createElement("div");
        card.className = "shop-card shop-card--bundle";
        card.innerHTML =
          '<div class="shop-card-body">' +
            '<span class="badge">Save ' + formatMoney(cur, b.list[cur] - b.price[cur]) + '</span>' +
            '<h3>' + b.name + '</h3>' +
            (b.blurb ? '<p>' + b.blurb + '</p>' : "") +
            bundlePartsHtml(b) +
            '<div class="shop-card-foot">' +
              '<span class="price-tag">' +
                '<span class="strike">' + formatMoney(cur, b.list[cur]) + '</span>' +
                formatMoney(cur, b.price[cur]) +
              '</span>' +
              '<button type="button" class="btn btn--solid" data-buy="' + b.id + '" ' +
                'data-buy-name="' + b.name + '">Buy the bundle <span class="arrow" aria-hidden="true">→</span></button>' +
            '</div>' +
          '</div>';
        host.appendChild(card);
      });
    }

    /* "Not sure where to start? I invest in…" Each answer names two products
       and says why, in one line. The ids are PRODUCTS ids; a product that is
       not on a shelf simply is not lit. */
    var PICKS = {
      event: {
        ids: ["buybacks", "sss"],
        say: "Indian Buybacks Decoded for the one deal most investors meet, then Special Situations for the other thirteen kinds."
      },
      sector: {
        ids: ["field-guide", "td", "epc", "power-map"],
        say: "The Field Guide explains the whole power chain and the Map places all 572 listed companies on it; the grid report and EPC Decoded each go deep on one part."
      },
      tools: {
        ids: ["ipo-bot", "fin-model"],
        say: "The IPO Analyser reads each new offer document for you; the free Model Generator builds the Excel valuation."
      }
    };

    function wirePicker() {
      var picker = document.querySelector("[data-picker]");
      if (!picker) return;
      var out = picker.querySelector(".pick-out");
      var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

      picker.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-pick]");
        if (!b) return;
        var key = b.getAttribute("data-pick");
        var on = b.getAttribute("aria-pressed") !== "true";
        picker.querySelectorAll("button[data-pick]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b && on ? "true" : "false");
        });
        var pick = on ? PICKS[key] : null;
        var first = null;
        main.querySelectorAll(".pcard[data-pid]").forEach(function (card) {
          var hit = !!pick && pick.ids.indexOf(card.getAttribute("data-pid")) > -1;
          card.classList.toggle("is-rec", hit);
          card.classList.toggle("is-dim", !!pick && !hit);
          if (hit && !first) first = card;
        });
        out.textContent = pick ? pick.say : "";
        haptic("tap");
        if (first) {
          first.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
          track("product_picker", { pick: key });
        }
      });
    }

    renderShelves();
    renderBundles();
    wirePicker();
    // Both the shelf prices and the bundle prices are local constants rather
    // than worker-priced [data-price] nodes, so they need their own repaint on
    // this signal. repaintPrices() rewrites spans in place instead of
    // re-rendering: a full re-render would dispatch "shop:rendered", which the
    // PRICING module answers with paint(), which dispatches "shop:currency"
    // again -- an infinite loop.
    document.addEventListener("shop:currency", repaintPrices);
    document.addEventListener("shop:currency", renderBundles);
  });

  /* ============================================================
     THE JOURNEY — the scroll-drawn path on the About page.

     Everything is rendered from the JOURNEY array at the top of this
     file, and the connecting path is built from where the cards
     ACTUALLY land rather than from any assumed geometry. That is the
     whole trick: the same code draws a wide two-sided snake on a
     desktop and a narrow one down the left edge of a phone, because
     it measures instead of guessing. Re-measured on resize.

     Positions come from offsetTop/offsetLeft, never from
     getBoundingClientRect, because the era blocks are .fade-up
     elements: until they reveal they are translated 28px down the
     page, and a rect-based measurement would bake that offset into
     the path permanently.
     ============================================================ */
  function offsetWithin(el, root) {
    var x = 0, y = 0, node = el;
    while (node && node !== root) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    return { x: x, y: y };
  }

  /* A smooth S between each pair of anchors: leave one card heading
     vertically, arrive at the next the same way, and let the curve do
     the sideways travel in between. */
  function journeyPathData(points) {
    if (points.length < 2) return "";
    var d = "M " + points[0].x + " " + points[0].y;
    for (var i = 1; i < points.length; i++) {
      var p = points[i];
      var q = points[i - 1];
      var mid = (q.y + p.y) / 2;
      d += " C " + q.x + " " + mid + ", " + p.x + " " + mid + ", " + p.x + " " + p.y;
    }
    return d;
  }

  function journeyNodeHtml(node, index) {
    var side = index % 2 === 0 ? "left" : "right";
    var tag = node.lane === "edu" ? "Education" : "Experience";
    var inner =
      '<span class="j-year">' + node.year + '</span>' +
      '<span class="j-tag j-tag--' + node.lane + '">' + tag + '</span>' +
      '<span class="j-title">' + node.title + '</span>' +
      '<span class="j-meta">' + node.meta + '</span>';

    if (node.href) {
      return '<div class="j-node j-node--' + side + '" data-lane="' + node.lane + '">' +
          '<a class="j-card j-card--link" href="' + node.href + '">' +
            '<span class="j-dot" aria-hidden="true"></span>' + inner +
            '<span class="j-go">' + (node.cta || "Read more") +
              ' <span class="arrow">→</span></span>' +
          '</a>' +
        '</div>';
    }
    if (node.detail) {
      return '<div class="j-node j-node--' + side + '" data-lane="' + node.lane + '">' +
          '<button type="button" class="j-card j-card--open" aria-expanded="false" aria-controls="j-detail-' + index + '">' +
            '<span class="j-dot" aria-hidden="true"></span>' + inner +
            '<span class="j-go">More <span class="j-chev" aria-hidden="true">▾</span></span>' +
          '</button>' +
          '<div class="j-detail" id="j-detail-' + index + '" hidden>' + node.detail + '</div>' +
        '</div>';
    }
    return '<div class="j-node j-node--' + side + '" data-lane="' + node.lane + '">' +
        '<div class="j-card">' +
          '<span class="j-dot" aria-hidden="true"></span>' + inner +
        '</div>' +
      '</div>';
  }

  function initJourney() {
    var host = document.getElementById("journey");
    if (!host) return;

    /* The About page shows the highlighted milestones first; the button under
       the path swaps in the full record. Without the button (or without JS
       at all, where nothing renders) there is no short view to fall back to,
       so everything shows. */
    var toggle = document.querySelector("[data-journey-toggle]");
    var full = !toggle;
    var total = 0;
    JOURNEY.forEach(function (era) { total += era.nodes.length; });

    var svg, track, live, nodeEls = [];
    var anchors = [];      // y position of each node, for the "reached" test
    var length = 0;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function render() {
      // Continuous index across eras, so the left/right alternation never
      // resets and produces two cards side by side at an era boundary. It is
      // counted over the cards actually shown, so the short view alternates
      // properly too.
      var n = 0;
      host.innerHTML = JOURNEY.map(function (era) {
        var shown = era.nodes.filter(function (node) { return full || node.highlight; });
        if (!shown.length) return "";
        var nodes = shown.map(function (node) { return journeyNodeHtml(node, n++); }).join("");
        return '<section class="j-era fade-up">' +
            '<header class="j-era-head">' +
              '<span class="j-era-when">' + era.when + '</span>' +
              '<h3 class="j-era-name">' + era.era + '</h3>' +
              '<p class="j-era-blurb">' + era.blurb + '</p>' +
            '</header>' +
            nodes +
          '</section>';
      }).join("") +
        '<svg class="j-path" aria-hidden="true" focusable="false">' +
          '<path class="j-path-track" fill="none"></path>' +
          '<path class="j-path-live" fill="none"></path>' +
        '</svg>';

      /* The reveal observer took its snapshot of the page before these era
         blocks existed, so hand them to it explicitly. Without this every card
         stays at opacity 0 for ever while the path draws over an empty page. */
      revealIn(host);

      svg = host.querySelector(".j-path");
      track = host.querySelector(".j-path-track");
      live = host.querySelector(".j-path-live");
      nodeEls = Array.prototype.slice.call(host.querySelectorAll(".j-node"));
      if (toggle) {
        toggle.setAttribute("aria-expanded", full ? "true" : "false");
        toggle.textContent = full ? "Show the highlights only" : "Show the full record (" + total + ")";
      }
      measure();
    }

    function measure() {
      var width = host.offsetWidth;
      var height = host.offsetHeight;
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      svg.setAttribute("width", width);
      svg.setAttribute("height", height);

      var points = nodeEls.map(function (el) {
        /* Anchor on the DOT, not on a computed card edge. The dot is already
           placed by CSS at exactly the point the path should pass through, so
           taking the position from it means the two agree at every breakpoint
           for free — including the phone layout, where the columns collapse
           and every dot moves to a single spine down the left margin. An
           earlier version derived x from "left card, so use its right edge",
           which was right on desktop and drew the line straight through the
           middle of the cards on a phone. */
        var dot = el.querySelector(".j-dot");
        var pos = offsetWithin(dot, host);
        /* offsetTop is the pre-transform position. The dot sits at top:50% of
           the card and is then pulled up by half its own height, so its
           painted centre lands back on offsetTop exactly. */
        return { x: pos.x + dot.offsetWidth / 2, y: pos.y };
      });

      anchors = points.map(function (p) { return p.y; });
      var d = journeyPathData(points);
      track.setAttribute("d", d);
      live.setAttribute("d", d);
      length = live.getTotalLength ? live.getTotalLength() : 0;
      live.style.strokeDasharray = length;
      draw();
    }

    function draw() {
      if (still) {
        // Reduced motion: the path is information, the drawing of it is not.
        live.style.strokeDashoffset = 0;
        nodeEls.forEach(function (el) { el.classList.add("is-reached"); });
        return;
      }
      var top = host.getBoundingClientRect().top;
      var height = host.offsetHeight || 1;
      // The path keeps pace with a line three-quarters of the way down the
      // screen, so it draws just ahead of what is being read.
      var passed = window.innerHeight * 0.75 - top;
      var progress = Math.max(0, Math.min(1, passed / height));
      live.style.strokeDashoffset = length * (1 - progress);
      var reachedTo = progress * height;
      nodeEls.forEach(function (el, i) {
        el.classList.toggle("is-reached", anchors[i] <= reachedTo);
      });
    }

    /* One rAF per frame at most, however many scroll events fire. */
    var queued = false;
    function onScroll() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; draw(); });
    }

    /* Expandable cards. The detail panel changes the page height, which moves
       every anchor below it, so measure() runs again after each toggle. */
    host.addEventListener("click", function (e) {
      var btn = e.target.closest(".j-card--open");
      if (!btn) return;
      var node = btn.closest(".j-node");
      var panel = node.querySelector(".j-detail");
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", open ? "false" : "true");
      node.classList.toggle("is-open", !open);
      panel.hidden = open;
      measure();
    });

    if (toggle) {
      toggle.addEventListener("click", function () {
        full = !full;
        render();
        // Collapsing can pull the page up from under the reader; keep the
        // button where they last saw it.
        if (!full) toggle.scrollIntoView({ block: "nearest" });
        haptic("tap");
      });
    }

    render();
    window.addEventListener("scroll", onScroll, { passive: true });
    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(measure, 150);
    });
    // Web fonts and lazy images land after DOMContentLoaded and change every
    // card's height; without this the path is drawn against a stale layout.
    window.addEventListener("load", measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  /* The home page's eight milestones (HOME_PATH). Built with text nodes, so
     an "&" in a note can never turn into markup. The lime line draws itself
     when the block scrolls into view: .home-path is a .fade-up, and the
     stylesheet scales the line in once it gets .is-visible. */
  function initHomePath() {
    var list = document.getElementById("home-path");
    if (!list) return;
    HOME_PATH.forEach(function (m) {
      var li = document.createElement("li");
      if (m.upcoming) li.className = "is-next";
      var dot = document.createElement("span");
      dot.className = "hp-dot";
      dot.setAttribute("aria-hidden", "true");
      var when = document.createElement("span");
      when.className = "hp-when";
      when.textContent = m.when;
      var title = document.createElement("strong");
      title.textContent = m.title;
      if (m.upcoming) {
        var tag = document.createElement("span");
        tag.className = "hp-tag";
        tag.textContent = "Upcoming";
        title.appendChild(tag);
      }
      var note = document.createElement("span");
      note.className = "hp-note";
      note.textContent = m.note;
      li.appendChild(dot);
      li.appendChild(when);
      li.appendChild(title);
      li.appendChild(note);
      list.appendChild(li);
    });
  }

  /* ============================================================
     CASE STUDIES (/work/<slug>): reading progress, the contents
     highlight, the method steps, the reported/one-group toggle and
     the chart tabs. Every piece starts from markup that already reads
     well without JS; this only adds the interaction.
     ============================================================ */
  function initCaseStudy() {
    if (!document.body.classList.contains("cs-page")) return;

    var bar = document.querySelector(".cs-progress span");
    var links = Array.prototype.slice.call(document.querySelectorAll(".cs-toc a"));
    var heads = links.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    });
    var ticking = false;
    function paint() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.setProperty("--p", max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)).toFixed(4) : "0");
      // The current section is the last heading that has passed a line just
      // under the nav; at the very bottom it is the last one.
      var cur = 0;
      heads.forEach(function (h, i) {
        if (h && h.getBoundingClientRect().top <= 150) cur = i;
      });
      if (max > 0 && window.scrollY >= max - 2) cur = heads.length - 1;
      links.forEach(function (a, i) {
        if (i === cur) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(paint); }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    paint();

    // Method steps: a row of buttons sharing one detail panel.
    document.querySelectorAll("[data-pipe]").forEach(function (ol) {
      var panel = ol.nextElementSibling;
      if (!panel || !panel.classList.contains("cs-pipe-detail")) return;
      var btns = Array.prototype.slice.call(ol.querySelectorAll("button"));
      function show(btn) {
        btns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        var d = btn.parentNode.querySelector(".cs-pipe-d");
        panel.textContent = d ? d.textContent : "";
      }
      btns.forEach(function (b) {
        b.addEventListener("click", function () { show(b); haptic("tap"); });
      });
      ol.classList.add("is-live");
      panel.hidden = false;
      if (btns[0]) show(btns[0]);
    });

    // Reported / one group.
    document.querySelectorAll("[data-cs-toggle]").forEach(function (fig) {
      var bars = fig.querySelector(".hb--toggle");
      var btns = Array.prototype.slice.call(fig.querySelectorAll(".cs-seg button"));
      if (!bars) return;
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          bars.setAttribute("data-state", b.getAttribute("data-state"));
          btns.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
          haptic("tap");
        });
      });
      fig.classList.add("is-live");
    });

    // Chart tabs (Tender / Open market): arrow keys move between them.
    document.querySelectorAll("[data-cs-tabs]").forEach(function (list) {
      var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
      function select(t, focus) {
        tabs.forEach(function (x) {
          var on = x === t;
          x.setAttribute("aria-selected", on ? "true" : "false");
          x.tabIndex = on ? 0 : -1;
          var p = document.getElementById(x.getAttribute("aria-controls"));
          if (p) p.hidden = !on;
        });
        if (focus) t.focus();
      }
      tabs.forEach(function (t, i) {
        t.addEventListener("click", function () { select(t); });
        t.addEventListener("keydown", function (e) {
          var j = null;
          if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
          else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
          else if (e.key === "Home") j = 0;
          else if (e.key === "End") j = tabs.length - 1;
          if (j !== null) { e.preventDefault(); select(tabs[j], true); }
        });
      });
    });

    track("case_study_view", { study: sitePath().replace(/^(work|case-studies)\//, "") });
  }

  /* ============================================================
     /work: filter chips (state in the URL hash, e.g. /work#event),
     a Grid / List switch that is remembered, and in List view a
     cover that follows the cursor (fine pointers, motion allowed).
     ============================================================ */
  function initWorkIndex() {
    var list = document.getElementById("work-list");
    if (!list) return;
    var cards = Array.prototype.slice.call(list.querySelectorAll(".wk-card"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".wk-chip"));
    var keys = chips.map(function (c) { return c.getAttribute("data-filter"); });
    var count = document.querySelector(".wk-count");

    function apply(key, fromUser) {
      if (keys.indexOf(key) < 0) key = "all";
      var shown = 0;
      cards.forEach(function (c) {
        var on = key === "all" || (" " + c.getAttribute("data-types") + " ").indexOf(" " + key + " ") > -1;
        c.hidden = !on;
        if (on) shown++;
      });
      chips.forEach(function (c) {
        c.setAttribute("aria-pressed", c.getAttribute("data-filter") === key ? "true" : "false");
      });
      if (count) count.textContent = key === "all" ? "" : "Showing " + shown + " of " + cards.length;
      if (fromUser) {
        try {
          history.replaceState(null, "", location.pathname + location.search + (key === "all" ? "" : "#" + key));
        } catch (e) {}
      }
    }
    chips.forEach(function (c) {
      c.addEventListener("click", function () { apply(c.getAttribute("data-filter"), true); haptic("tap"); });
    });
    window.addEventListener("hashchange", function () { apply(location.hash.slice(1)); });
    apply(location.hash.slice(1) || "all");

    var viewBtns = Array.prototype.slice.call(document.querySelectorAll(".wk-view [data-view]"));
    function setView(v, save) {
      list.classList.toggle("is-list", v === "list");
      viewBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-view") === v ? "true" : "false");
      });
      if (save) { try { localStorage.setItem("work-view", v); } catch (e) {} }
    }
    viewBtns.forEach(function (b) {
      b.addEventListener("click", function () { setView(b.getAttribute("data-view"), true); haptic("tap"); });
    });
    var saved = null;
    try { saved = localStorage.getItem("work-view"); } catch (e) {}
    setView(saved === "list" ? "list" : "grid", false);

    var mq = window.matchMedia;
    if (!mq || !mq("(pointer: fine)").matches || mq("(prefers-reduced-motion: reduce)").matches) return;
    var prev = document.createElement("div");
    prev.className = "wk-preview";
    prev.setAttribute("aria-hidden", "true");
    var img = document.createElement("img");
    img.alt = "";
    prev.appendChild(img);
    document.body.appendChild(prev);
    var x = 0, y = 0, raf = 0;
    function place() {
      raf = 0;
      var w = prev.offsetWidth || 240, h = prev.offsetHeight || 300;
      prev.style.setProperty("--x", Math.min(window.innerWidth - w - 16, x + 28) + "px");
      prev.style.setProperty("--y", Math.max(76, Math.min(window.innerHeight - h - 16, y - h / 2)) + "px");
    }
    list.addEventListener("pointermove", function (e) {
      if (!list.classList.contains("is-list")) return;
      x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(place);
    });
    cards.forEach(function (c) {
      var src = c.querySelector(".wk-cover img");
      if (!src) return;
      c.addEventListener("pointerenter", function () {
        if (!list.classList.contains("is-list")) return;
        img.src = src.getAttribute("src");
        prev.classList.add("is-on");
      });
      c.addEventListener("pointerleave", function () { prev.classList.remove("is-on"); });
    });
    list.addEventListener("pointerleave", function () { prev.classList.remove("is-on"); });
  }

  /* ============================================================
     The contact form on /contact and /hire. Posts to the shop
     worker's /contact route, which mails Ganesh (see handleContact
     in Payment System/shop-worker.js). The rules below match the
     worker's, so a message that passes here passes there; the
     worker's answer still wins, field by field.
     Without a worker URL, or when sending fails, the form says so
     and offers the plain email address instead: a message is never
     lost silently.
     ============================================================ */
  function initContactForm() {
    var REASONS = ["Hiring, full-time", "Research collaboration", "Product support", "Other"];
    document.querySelectorAll("[data-contact-form]").forEach(function (form) {
      var api = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");
      var f = form.elements;
      var send = form.querySelector(".cf-send");
      var sendLabel = form.querySelector(".cf-send-label");
      var status = form.querySelector(".cf-status");
      var hint = form.querySelector("[data-cf-support]");
      var done = form.querySelector(".cf-done");

      // ?reason=… in the URL, else the page's default, preselects the reason.
      var want = "";
      try { want = new URLSearchParams(location.search).get("reason") || ""; } catch (e) {}
      want = REASONS.indexOf(want) > -1 ? want : (form.getAttribute("data-reason") || "");
      if (want && REASONS.indexOf(want) > -1) f.reason.value = want;

      function syncHint() {
        if (hint) hint.hidden = f.reason.value !== "Product support";
      }
      f.reason.addEventListener("change", syncHint);
      syncHint();

      function setError(name, msg) {
        var el = f[name];
        var err = document.getElementById("cf-" + name + "-err");
        if (!el || !err) return;
        if (msg) {
          el.setAttribute("aria-invalid", "true");
          err.textContent = msg;
          err.hidden = false;
        } else {
          el.removeAttribute("aria-invalid");
          err.textContent = "";
          err.hidden = true;
        }
      }

      function check(name) {
        var v = (f[name].value || "").trim();
        if (name === "name") return !v ? "Please add your name." : v.length > 80 ? "That name is too long." : "";
        if (name === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "Please check the email address.";
        if (name === "company") return v.length > 120 ? "That company name is too long." : "";
        if (name === "reason") return REASONS.indexOf(v) > -1 ? "" : "Please choose a reason.";
        if (name === "message") return v.length < 10 ? "A line or two more, please." : v.length > 4000 ? "Please keep it under 4,000 characters." : "";
        return "";
      }
      var FIELDS = ["name", "email", "company", "reason", "message"];

      // Errors appear when you leave a field, and clear as soon as it is fixed.
      FIELDS.forEach(function (name) {
        f[name].addEventListener("blur", function () {
          if (f[name].value.trim() || f[name].hasAttribute("aria-invalid")) setError(name, check(name));
        });
        f[name].addEventListener("input", function () {
          if (f[name].hasAttribute("aria-invalid") && !check(name)) setError(name, "");
        });
      });

      function fallback(msg) {
        status.className = "cf-status is-error";
        // No address on the site to fall back to (Nov 2026), so an older
        // worker's "Please email me instead." becomes "try again".
        msg = String(msg).replace(/\s*Please email me instead\.?\s*$/, "");
        status.textContent = /try again/i.test(msg) ? msg : msg + " Please try again in a few minutes.";
      }

      function busy(on) {
        send.disabled = on;
        if (on) send.setAttribute("aria-busy", "true"); else send.removeAttribute("aria-busy");
        sendLabel.textContent = on ? "Sending" : "Send message";
      }

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        status.className = "cf-status";
        status.textContent = "";
        var first = null;
        FIELDS.forEach(function (name) {
          var msg = check(name);
          setError(name, msg);
          if (msg && !first) first = f[name];
        });
        if (first) {
          first.focus();
          haptic("error");
          return;
        }
        if (!api) {
          fallback("The form isn't connected yet.");
          return;
        }
        var payload = {
          name: f.name.value.trim(),
          email: f.email.value.trim(),
          company: f.company.value.trim(),
          reason: f.reason.value,
          message: f.message.value.trim(),
          website: f.website.value,
          page: "/" + sitePath()
        };
        busy(true);
        fetch(api + "/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (body) {
              return { status: res.status, body: body };
            });
          })
          .then(function (r) {
            busy(false);
            if (r.status === 200 && r.body.ok) {
              form.classList.add("is-sent");
              done.querySelector(".cf-done-p").textContent =
                "Thanks, " + payload.name.split(" ")[0] + ". I'll reply to " + payload.email + " within 24 hours.";
              done.hidden = false;
              done.focus();
              haptic("success");
              track("contact_submit", { reason: payload.reason });
              return;
            }
            if (r.status === 400 && r.body.field && f[r.body.field]) {
              setError(r.body.field, r.body.error || "Please check this.");
              f[r.body.field].focus();
              return;
            }
            fallback(r.body.error || "That didn't send.");
          })
          .catch(function () {
            busy(false);
            fallback("That didn't send. Check your connection and try again.");
          });
      });
    });

    if (document.body.classList.contains("hire-page")) track("hire_page_view");
  }

  /* ============================================================
     PRODUCT PAGES (spec S-4). The static parts are stamped into each
     paid page by tools/build-product-kit.py; these two finish them.

     initRelated()  [data-related="id,id,id"] becomes small cards for
                    those PRODUCTS ids: cover, kind, title, one line.
                    No prices, so nothing here needs the ₹/$ repaint.
     initBuyBar()   [data-buy-bar="<cart id>"] is the sticky bar at the
                    foot of the screen. It shows once the hero has
                    scrolled away, and hides while the prices it points
                    to are on screen (they already say everything it
                    does), while a pop-up or the cookie banner is using
                    the same strip of screen, and at the very bottom of
                    the page, where it would sit over the footer.
     ============================================================ */
  function initRelated() {
    document.querySelectorAll("[data-related]").forEach(function (host) {
      var ids = host.getAttribute("data-related").split(",");
      host.innerHTML = ids.map(function (id) {
        var p = PRODUCTS.filter(function (x) { return x.id === id.trim(); })[0];
        if (!p || !p.url) return "";
        return '<a class="pcard pcard--row" href="' + p.url + '">' +
            (p.image ? '<div class="pcard-cover"><img src="' + p.image + '" alt="" width="1000" height="1250" loading="lazy" decoding="async"></div>' : "") +
            '<div class="pcard-body">' +
              '<span class="pcard-kind">' + (p.label || p.badge) + '</span>' +
              '<h3 class="pcard-title">' + p.title + '</h3>' +
              '<p class="pcard-text">' + (p.short || p.blurb) + '</p>' +
              '<span class="link-arrow">' + (p.kind === "free" ? "Free · " : "") + 'See it <span class="arrow" aria-hidden="true">→</span></span>' +
            '</div>' +
          '</a>';
      }).join("");
    });
  }

  /* product_view: this page is a product's own page (its url in PRODUCTS). */
  function initProductView() {
    if (typeof PRODUCTS === "undefined") return;
    var here = sitePath();
    var p = PRODUCTS.filter(function (x) {
      return x.url && x.url.split("#")[0].replace(/^\/+/, "").toLowerCase() === here;
    })[0];
    if (p) track("product_view", { product: p.id, kind: p.kind || "" });
  }

  function initBuyBar() {
    var bar = document.querySelector("[data-buy-bar]");
    if (!bar) return;
    var priceEl = bar.querySelector("[data-bar-price]");
    var hero = document.querySelector("#main .page-head");
    var offers = document.getElementById(bar.getAttribute("data-offers") || "offers");
    var footer = document.querySelector(".footer");
    var BUSY = ".cookie-banner.is-open, .bo.is-open, .deck-slidein.is-open, .co-overlay.is-open";

    function paintPrice() {
      var item = cartItem(bar.getAttribute("data-buy-bar"));
      if (!item || !priceEl) return;
      var cur = currentCurrency();
      priceEl.textContent = formatMoney(cur, item.price[cur]);
    }
    paintPrice();
    document.addEventListener("shop:currency", paintPrice);

    function onScreen(el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight;
    }

    var shown = false;
    function update() {
      var heroGone = !hero || hero.getBoundingClientRect().bottom < 0;
      var want = heroGone && !onScreen(offers) && !onScreen(footer) && !document.querySelector(BUSY);
      if (want === shown) return;
      shown = want;
      if (want) {
        bar.hidden = false;
        void bar.offsetWidth;   // paint the off-screen state first, so it slides in
      }
      bar.classList.toggle("is-on", want);
      document.body.classList.toggle("has-buy-bar", want);
      if (!want) {
        setTimeout(function () { if (!shown) bar.hidden = true; }, 340);
      }
    }

    /* A timer, not requestAnimationFrame: frames are paused in a background
       tab, and a frame queued there would leave `queued` stuck until the tab
       came back. Sixty milliseconds is quick enough for a bar. */
    var queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      setTimeout(function () { queued = false; update(); }, 60);
    }
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    // The pop-ups open and close without a scroll; check again when they do.
    new MutationObserver(queue).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true });
    bar.addEventListener("click", function (e) {
      if (e.target.closest("a, button")) track("buy_bar_click", { product: bar.getAttribute("data-buy-bar") });
    });
    update();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initJourney();
    initHomePath();
    initCaseStudy();
    initWorkIndex();
    initContactForm();
    initRelated();
    initBuyBar();
    initProductView();
  });

  /* Home: the tender-buyback calculator. Return on the capital put in:
       headline   buyback price over market price
       blended    only the accepted shares earn it; the rest are left at
                  market price (what they do next is the study's subject)
       keep       blended, less the share that goes on costs and tax */
  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("buyback-calc");
    if (!form) return;
    var pct = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    var inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
    function num(id) {
      var v = parseFloat(document.getElementById(id).value);
      return isFinite(v) ? v : 0;
    }
    function run() {
      var bp = num("c-bp"), mp = num("c-mp"), n = Math.max(0, Math.floor(num("c-n")));
      var acc = num("c-acc"), ct = num("c-ct");
      document.getElementById("c-acc-out").textContent = acc + "%";
      document.getElementById("c-ct-out").textContent = ct + "%";
      var spread = mp > 0 ? (bp / mp - 1) * 100 : 0;
      var accepted = Math.floor(n * acc / 100);
      var gross = accepted * (bp - mp);
      var blend = n * mp > 0 ? gross / (n * mp) * 100 : 0;
      var keep = blend * (1 - ct / 100);
      var vals = { spread: spread, blend: blend, net: keep };
      var max = Math.max(0.1, spread, blend, keep);
      Object.keys(vals).forEach(function (k) {
        var v = vals[k];
        form.querySelector('[data-bar="' + k + '"]').style.width = (Math.max(v, 0) / max * 100) + "%";
        form.querySelector('[data-val="' + k + '"]').textContent = (v > 0 ? "+" : "") + pct.format(v) + "%";
      });
      document.getElementById("calc-sum").textContent = spread <= 0
        ? "No spread: the buyback price is at or below the market price."
        : inr.format(accepted) + " of " + inr.format(n) + " shares accepted · ₹" +
          inr.format(gross) + " gross · ₹" + inr.format(gross * (1 - ct / 100)) + " after costs & tax";
    }
    form.addEventListener("input", run);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    run();
  });

  /* Subscribe buttons go to the publication in CONFIG. */
  document.addEventListener("DOMContentLoaded", function () {
    if (!CONFIG.substackUrl) return;
    document.querySelectorAll("[data-substack-subscribe]").forEach(function (a) {
      a.href = CONFIG.substackUrl.replace(/\/+$/, "") + "/subscribe";
    });
  });

  /* ============================================================
     Site-wide search — indexes pages, sections and products (below),
     merges in live blog posts fetched from the blog worker, and shows
     results in a keyboard-navigable overlay. Not user-edited content,
     so it lives here rather than in the CONFIG block above.
     ============================================================ */
  var SEARCH_INDEX = [
    // ---- Pages ----
    { title: "Home", type: "page", url: "/",
      keywords: "ganesh s home equity research analyst bengaluru value investing financial modelling valuation event-driven special situations buybacks india power sector",
      snippet: "Equity research built from primary filings: company deep dives, event-driven backtests and the AI tools that run them." },
    { title: "About", type: "page", url: "/about",
      keywords: "about bio ca final may 2027 cfa level 2 education experience toolkit",
      snippet: "Passed CFA Level II, CA Final in May 2027. Education, experience, skills and the person behind the analysis." },
    { title: "Work", type: "page", url: "/work",
      keywords: "work projects selected work case studies portfolio research deep dives",
      snippet: "Nine case studies: company deep dives, sector research, event-driven backtests and the models and AI tools behind them." },
    { title: "Blog", type: "page", url: "/blog",
      keywords: "blog writing essays substack special situations india listings tracker mergers demergers ipo listings",
      snippet: "Value investing, India's energy sector, and a financial journey documented in public." },
    { title: "YouTube", type: "page", url: "/youtube",
      keywords: "youtube video videos shorts channel watch explainer breakdown",
      snippet: "Every video from the channel — long-form breakdowns and Shorts." },
    { title: "Products", type: "page", url: "/products",
      keywords: "products research products tools skills software bots ai sector company frameworks",
      snippet: "Everything for sale here, in two kinds: the research, and the tools that do the work." },
    { title: "Professional record", type: "page", url: "/experience",
      keywords: "experience articleship k c mehta bengaluru tally automation gst audit donor grant non-profit stock audit compliance",
      snippet: "The full three-year articleship: six client businesses, a donor-side grant audit, and the automation of a branch's routine work." },
    { title: "Contact", type: "page", url: "/contact",
      keywords: "contact message form substack special situations india listings tracker x youtube patreon",
      snippet: "A contact form, plus Substack, X, YouTube and Patreon." },
    { title: "70 Indian Power Stocks, Screened (Free)", type: "page", url: "/deck",
      keywords: "free pitch deck screen screened 70 stocks companies primers tearsheets power sector value investor's screen download no strings",
      snippet: "Free, 160+ pages: two pages on each of 70 listed power stocks, graded on business quality and on price." },
    { title: "The Indian Power Sector — Field Guide", type: "page", url: "/field-guide",
      keywords: "field guide power sector book chapters",
      snippet: "A 419-page field guide mapping all 194 listed companies across India's power value chain." },
    { title: "Purchase Library", type: "page", url: "/my-library",
      keywords: "library purchase download lost link re-download my purchases access",
      snippet: "Lost your download link? Enter your email and we'll send you a fresh one to your purchase library." },
    { title: "Policies", type: "page", url: "/policies",
      keywords: "terms privacy refund policy legal",
      snippet: "Terms and conditions, privacy policy and refund policy." },

    // ---- Sections ----
    { title: "The path so far", type: "section", url: "/about#education",
      keywords: "journey timeline cfa ca final ca foundation ca intermediate bcom puc education afcat cds ssb articleship substack youtube milestones",
      snippet: "Every milestone from 2019 to now — exams, articleship and published research, as one scrollable path." },
    { title: "Experience", type: "section", url: "/about#experience",
      keywords: "articleship k c mehta audit experience equity research",
      snippet: "Articled Assistant at K C Mehta & Co · Independent equity research on India's power sector." },
    { title: "The six client businesses", type: "section", url: "/experience#clients",
      keywords: "clients automotive parts battery water solutions enterprise security hvac precision machinery turnover",
      snippet: "Six businesses reported to a foreign parent — manufacturing, trading and services." },
    { title: "Grant-utilisation audit", type: "section", url: "/experience#donor-audit",
      keywords: "donor audit non-profit university grant utilisation foreign funding compliance overseas",
      snippet: "A grant audit run on behalf of the overseas donor rather than the recipient." },
    { title: "Automating the branch", type: "section", url: "/experience#automation",
      keywords: "automation ai tally invoice voucher email excel gst reconciliation mis payment inventory",
      snippet: "Email and invoices straight into Tally, GST reconciliation, and an MIS that builds itself." },
    { title: "Toolkit", type: "section", url: "/about#toolkit",
      keywords: "skills financial modelling valuation dcf comparables ind as ifrs audit taxation excel power query dax statistics",
      snippet: "Financial modelling, valuation, IND AS/IFRS, audit, taxation, Excel — the toolkit." },
    { title: "Beyond the numbers", type: "section", url: "/about#beyond",
      keywords: "running cycling marathon ironman hiking western ghats chess sudoku audiobooks football cricket captain hobbies",
      snippet: "Ultrarunning and cycling, hiking the Western Ghats, chess and captaincy — beyond the numbers." },
    { title: "Field Guide product", type: "section", url: "/products#product",
      keywords: "field guide product buy price 299",
      snippet: "The Indian Power Sector Field Guide — from ₹299." },
    { title: "Send a message", type: "section", url: "/contact",
      keywords: "contact form message email hiring recruiter collaboration support reply",
      snippet: "The contact form: hiring, research collaboration or product support. I reply within 24 hours." },
    { title: "Elsewhere: Substack, X, YouTube, Patreon", type: "section", url: "/contact#else-h",
      keywords: "substack special situations listings tracker x twitter youtube patreon handles",
      snippet: "Every other place to find the work." },
    { title: "Hire me", type: "page", url: "/hire",
      keywords: "hire hiring recruiter cv resume availability join notice ca final may 2027 roles samples equity research analyst",
      snippet: "2-page research samples, availability and roles, in 60 seconds. CV on request." },
    { title: "22 chapters — what's inside", type: "section", url: "/field-guide#inside",
      keywords: "chapters coal solar wind hydro transmission distribution storage exchanges financiers valuation playbook",
      snippet: "22 chapters that map the entire power value chain." },
    { title: "Pricing — Field Guide & Bundle", type: "section", url: "/field-guide#pricing",
      keywords: "pricing price book bundle 299 399 tiers",
      snippet: "Choose your edition — the Field Guide or the Complete Investor Bundle." },
    { title: "Terms & Conditions", type: "section", url: "/policies#terms",
      keywords: "terms conditions license",
      snippet: "Terms and conditions for products sold on this site." },
    { title: "Privacy Policy", type: "section", url: "/policies#privacy",
      keywords: "privacy data cookies analytics razorpay",
      snippet: "What we collect, how payments are processed, and your data rights." },
    { title: "Refund & Cancellation Policy", type: "section", url: "/policies#refund",
      keywords: "refund cancellation policy digital sales final",
      snippet: "Digital products are delivered instantly — all sales are final." },

    // ---- Products ----
    { title: "Transmission, Distribution & Transformers Explained", type: "product", url: "/transmission-distribution#offers",
      keywords: "transmission distribution transformer transformers t&d td grid substation switchgear conductor cable insulator bushing crgo hvdc gis smart meter equipment map excel free sample 399 149 499",
      snippet: "Every machine and part on India's grid, from the science up, and who makes it — the report ₹399, the company map ₹149, both ₹499." },
    { title: "The Indian Power Sector, Mapped", type: "product", url: "/power-sector-map#offers",
      keywords: "power energy value chain map list of listed companies stocks sub-sector segment excel pdf coal gas generation transmission distribution storage financiers 572 149",
      snippet: "572 listed companies in 58 segments of India's power and energy chain, as a PDF and an Excel workbook — ₹149." },
    { title: "Solar, Wind & BESS EPC Decoded", type: "product", url: "/renewable-epc#offers",
      keywords: "solar wind battery bess epc renewable contractor engineering procurement construction sterling wilson waaree kpi green tender lcoe valuation databook model free sample 399 499",
      snippet: "495 pages on renewable EPC, from first principles to valuing a listed contractor — from ₹399, with a free sample." },
    { title: "Triveni Turbine — The Deep Dive (Free)", type: "product", url: "/ttl#get",
      keywords: "triveni turbine triturbine deep dive dossier company report model checklist free",
      snippet: "172-page dossier, management report card, financial model and answered checklist — free." },
    { title: "The Master Investment Checklist", type: "product", url: "/checklist#offers",
      keywords: "checklist 594 questions munger buffett li lu framework tracker india 149 299 ai skill free sample chapter",
      snippet: "594 questions across 13 parts, plus an 18-sheet tracker — from ₹149, with a free sample." },
    { title: "The Field Guide", type: "product", url: "/field-guide#pricing",
      keywords: "field guide book 299 419 pages free sample chapter",
      snippet: "The complete 419-page master book — ₹299, with two chapters free." },
    { title: "Indian Power Sector Field Guide — Complete Bundle", type: "product", url: "/field-guide#pricing",
      keywords: "bundle complete investor bundle indian power sector 399 dataset filings excel",
      snippet: "The Field Guide plus the 194-company dataset and 162 filings — ₹399." },

    { title: "Indian Buybacks Decoded", type: "product", url: "/indian-buybacks#offers",
      keywords: "buyback buybacks tender offer open market acceptance ratio premium sebi backtest dataset data edition dashboard 299 499 free sample chapter",
      snippet: "606 Indian buybacks since 2005, backtested trade by trade — the report from ₹299, the Data Edition ₹499." },

    // ---- Tools & skills ----
    { title: "Special Situations — Playbook & Scanner", type: "product", url: "/special-situations#offers",
      keywords: "special situations playbook scanner bot buyback tender open offer delisting rights issue demerger merger arbitrage corporate action telegram 399 599",
      snippet: "22 chapters on 14 kinds of deal, priced after costs and tax — with an optional bot that scans both exchanges daily. From ₹399." },
    { title: "Auto IPO Analyser Bot", type: "product", url: "/ipo-bot#offers",
      keywords: "ipo analyser bot drhp rhp sebi nse bse prospectus offer document research note scorecard valuation telegram 399",
      snippet: "Every new SEBI, NSE and BSE filing found each morning and turned into a full research note — ₹399." },
    { title: "Offline Transcriber", type: "product", url: "/transcriber#offers",
      keywords: "transcriber transcription speech to text subtitles srt vtt karaoke diarisation speakers offline private interview meeting audio video 299",
      snippet: "Speech to text on your own CPU, speakers told apart, eight formats out — nothing uploaded. ₹299." },
    { title: "Any2MD — Markdown Converter", type: "product", url: "/markdown-converter#offers",
      keywords: "any2md markdown converter pdf docx xlsx pptx ocr web scrape tokens ai offline batch folder 299",
      snippet: "Any file, any site, any folder to clean Markdown — offline, and 3.7× fewer AI tokens. ₹299." },
    { title: "HTML to MP4 Studio", type: "product", url: "/html-to-mp4#get",
      keywords: "html to mp4 studio animation render video ffmpeg chrome headless frame capture screen recording free",
      snippet: "Render an HTML animation to a frame-perfect MP4 — no dropped frames, no watermark. Free." },
    { title: "Interactive Excel Financial Model Generator", type: "product", url: "/fin-model#get",
      keywords: "financial model generator excel xlsx xlsm dcf valuation scenario dashboard macro ai skill claude opencode free",
      snippet: "A prompt in, an eight-sheet Excel valuation out — every cell a live formula. Free." },

    { title: "Bundle & save", type: "product", url: "/products#bundles",
      keywords: "bundle bundles save discount 10% deal combo multi buy together complete research library every tool skill research starter deep dive checklist field guide",
      snippet: "Buy more than one product together and save at least 10% — or take all the tools, all the reading, or the whole library in one order." },

    // ---- Paid posts ----
    { title: "IEX, Power Financiers and Upstream Fuel — Part 7", type: "post", url: "/unlock/india-energy-final",
      keywords: "iex indian energy exchange power trading ptc financiers pfc rec ireda coal india gas petronet gspl adani mdo upstream fuel part 7 paid unlock market coupling mbed igx",
      snippet: "The last three links in India's power chain — the exchange, the lender and the fuel. Preview free, full post ₹149." }
  ];
  SEARCH_INDEX = SEARCH_INDEX.concat(WORK_SEARCH);

  document.addEventListener("DOMContentLoaded", function () {
    var openBtns = document.querySelectorAll("[data-search-open]");
    if (!openBtns.length) return;

    var overlay = document.createElement("div");
    overlay.className = "search-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Search");
    overlay.innerHTML =
      '<div class="search-panel">' +
        '<div class="search-input-row">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.5 3a7.5 7.5 0 015.916 12.096l4.744 4.744-1.06 1.06-4.744-4.744A7.5 7.5 0 1110.5 3zm0 2a5.5 5.5 0 100 11 5.5 5.5 0 000-11z"/></svg>' +
          '<input type="text" class="search-input" placeholder="Search posts, products, sections…" aria-label="Search">' +
          '<button type="button" class="search-close">ESC</button>' +
        '</div>' +
        '<div class="search-results"><p class="search-hint">Start typing to search the site.</p></div>' +
      '</div>';
    document.body.appendChild(overlay);

    var input = overlay.querySelector(".search-input");
    var resultsEl = overlay.querySelector(".search-results");
    var closeBtn = overlay.querySelector(".search-close");

    var blogEntriesPromise = null;
    function getBlogEntries() {
      if (blogEntriesPromise) return blogEntriesPromise;
      var workerUrl = (CONFIG.blogWorkerUrl || "").replace(/\/+$/, "");
      if (!workerUrl) { blogEntriesPromise = Promise.resolve([]); return blogEntriesPromise; }
      blogEntriesPromise = fetch(workerUrl)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data || !data.ok || !data.posts) return [];
          // https links only, whatever the feed sends: a search result is
          // opened with window.open, and a "javascript:" link would run.
          return data.posts.filter(function (post) { return safeHttps(post.link); }).map(function (post) {
            return {
              title: post.title,
              type: "blog",
              url: post.link,
              external: true,
              keywords: (post.title || "") + " " + (post.subtitle || ""),
              snippet: post.subtitle || ""
            };
          });
        })
        .catch(function () { return []; });
      return blogEntriesPromise;
    }

    var videoEntriesPromise = null;
    function getVideoEntries() {
      if (videoEntriesPromise) return videoEntriesPromise;
      videoEntriesPromise = getYouTubeData()
        .then(function (d) {
          if (!d) return [];
          function entry(v, isShort) {
            return {
              title: v.title,
              type: "video",
              url: videoUrl(v, isShort),
              external: true,
              keywords: v.title + " " + (isShort ? "short shorts video youtube" : "video youtube watch"),
              snippet: [v.views, v.ago].filter(Boolean).join(" · ")
            };
          }
          return d.long.map(function (v) { return entry(v, false); })
            .concat(d.shorts.map(function (v) { return entry(v, true); }));
        })
        .catch(function () { return []; });
      return videoEntriesPromise;
    }

    var groupLabels = { page: "Pages & sections", section: "Pages & sections", work: "Case studies", product: "Products", post: "Unlock", blog: "Writing", video: "Videos" };
    var groupOrder = ["page", "section", "work", "product", "post", "blog", "video"];

    function escapeHtml(s) {
      return (s || "").replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }

    function highlight(text, q) {
      var safe = escapeHtml(text);
      if (!q) return safe;
      var idx = safe.toLowerCase().indexOf(q.toLowerCase());
      if (idx === -1) return safe;
      return safe.slice(0, idx) + "<mark>" + safe.slice(idx, idx + q.length) + "</mark>" + safe.slice(idx + q.length);
    }

    var activeIndex = -1;
    var currentResults = [];
    var renderSeq = 0;

    function renderResults(q) {
      if (!currentResults.length) {
        resultsEl.innerHTML = '<p class="search-empty">No results for “' + escapeHtml(q) + '”.</p>';
        return;
      }
      var byGroup = {}, order = [];
      currentResults.forEach(function (entry, i) {
        var g = entry.type;
        if (!byGroup[g]) { byGroup[g] = []; order.push(g); }
        byGroup[g].push(i);
      });
      var html = "";
      groupOrder.forEach(function (g) {
        if (!byGroup[g] || !byGroup[g].length) return;
        html += '<p class="micro-label search-group-label">' + groupLabels[g] + '</p>';
        byGroup[g].forEach(function (i) {
          var entry = currentResults[i];
          html +=
            '<button type="button" class="search-row' + (i === activeIndex ? " is-active" : "") + '" data-index="' + i + '">' +
              '<span class="search-row-title">' + highlight(entry.title, q) + '</span>' +
              '<span class="search-row-snippet">' + highlight(entry.snippet || "", q) + '</span>' +
            '</button>';
        });
      });
      resultsEl.innerHTML = html;
    }

    /* Scores `all` against `q` and paints the results. Shared by the
       immediate local-index paint and the later merged-remote-entries
       repaint so the scoring/grouping logic exists in exactly one place.
       When preserveActiveIndex is true (the merged repaint), the user's
       current keyboard selection is kept if it still points at a valid
       row in the new list, instead of being reset out from under them. */
    function scoreAndPaint(q, all, preserveActiveIndex) {
      var scored = [];
      all.forEach(function (entry) {
        var title = (entry.title || "").toLowerCase();
        var keywords = (entry.keywords || "").toLowerCase();
        var snippet = (entry.snippet || "").toLowerCase();
        var score = 0;
        if (title.indexOf(q) !== -1) score = 3;
        else if (keywords.indexOf(q) !== -1) score = 2;
        else if (snippet.indexOf(q) !== -1) score = 1;
        if (score > 0) scored.push({ entry: entry, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      currentResults = scored.map(function (s) { return s.entry; });
      if (!preserveActiveIndex || activeIndex < 0 || activeIndex >= currentResults.length) {
        activeIndex = currentResults.length ? 0 : -1;
      }
      renderResults(q);
    }

    function render(query) {
      var q = query.trim().toLowerCase();
      if (!q) {
        resultsEl.innerHTML = '<p class="search-hint">Start typing to search the site.</p>';
        currentResults = [];
        activeIndex = -1;
        return;
      }
      var seq = ++renderSeq;
      // Paint the local, synchronous index immediately so the overlay is
      // never blank while the blog/YouTube workers are still answering —
      // those fetches can take seconds (or hang forever on a stalled
      // worker, since neither has a timeout).
      scoreAndPaint(q, SEARCH_INDEX, false);
      Promise.all([getBlogEntries(), getVideoEntries()]).then(function (extra) {
        // Stale-response guard: if a newer render() call has started since
        // this one (the user kept typing), drop this result instead of
        // clobbering the newer query's results.
        if (seq !== renderSeq) return;
        var all = SEARCH_INDEX.concat(extra[0], extra[1]);
        scoreAndPaint(q, all, true);
      });
    }

    function updateActiveClass() {
      resultsEl.querySelectorAll(".search-row").forEach(function (row) {
        var isActive = parseInt(row.getAttribute("data-index"), 10) === activeIndex;
        row.classList.toggle("is-active", isActive);
        if (isActive) row.scrollIntoView({ block: "nearest" });
      });
    }

    function go(entry) {
      if (!entry) return;
      if (entry.external) {
        window.open(entry.url, "_blank", "noopener");
        close();
        return;
      }
      sessionStorage.setItem("searchLanding", "1");
      // The index stores plain names like "/about". From a nested page such
      // as /unlock/india-energy-final those would resolve to /unlock/about.html,
      // so send every internal result from the site root instead.
      window.location.href = "/" + entry.url.replace(/^\/+/, "");
    }

    var opener = null;
    function open() {
      opener = document.activeElement;
      overlay.classList.add("is-open");
      document.body.style.overflow = "hidden";
      setTimeout(function () { input.focus(); }, 50);
    }
    function close() {
      overlay.classList.remove("is-open");
      document.body.style.overflow = "";
      input.value = "";
      render("");
      // Back to whatever opened it, so a keyboard user isn't dropped at the
      // top of the page.
      if (opener && opener.focus && document.contains(opener)) opener.focus();
      opener = null;
    }
    function typingIn(el) {
      if (!el) return false;
      var t = el.tagName;
      return t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || el.isContentEditable;
    }

    openBtns.forEach(function (btn) { btn.addEventListener("click", open); });
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    input.addEventListener("input", function () { render(input.value); });
    resultsEl.addEventListener("click", function (e) {
      var row = e.target.closest(".search-row");
      if (!row) return;
      go(currentResults[parseInt(row.getAttribute("data-index"), 10)]);
    });

    document.addEventListener("keydown", function (e) {
      var isMeta = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      if (isMeta) {
        e.preventDefault();
        if (overlay.classList.contains("is-open")) close(); else open();
        return;
      }
      // "/" opens search too, as on GitHub and most docs sites, unless the
      // reader is typing in a field.
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey &&
          !overlay.classList.contains("is-open") && !typingIn(e.target)) {
        e.preventDefault();
        open();
        return;
      }
      if (!overlay.classList.contains("is-open")) return;
      if (e.key === "Escape") { close(); return; }
      // Keep Tab inside the dialog: the field and the close button.
      if (e.key === "Tab") {
        e.preventDefault();
        (document.activeElement === input ? closeBtn : input).focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (currentResults.length) { activeIndex = (activeIndex + 1) % currentResults.length; updateActiveClass(); }
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (currentResults.length) { activeIndex = (activeIndex - 1 + currentResults.length) % currentResults.length; updateActiveClass(); }
        return;
      }
      if (e.key === "Enter" && document.activeElement === input) {
        e.preventDefault();
        go(currentResults[activeIndex]);
      }
    });
  });

  /* Land on + briefly highlight the section a search result pointed to. */
  document.addEventListener("DOMContentLoaded", function () {
    if (!sessionStorage.getItem("searchLanding")) return;
    sessionStorage.removeItem("searchLanding");
    if (!location.hash) return;
    var target;
    try { target = document.querySelector(location.hash); } catch (e) { return; }
    if (!target) return;
    setTimeout(function () {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.add("search-hit");
      setTimeout(function () { target.classList.remove("search-hit"); }, 1900);
    }, 80);
  });

  /* ============================================================
     Editorial interactions
       1. WebGL hero heading — warps toward the cursor + RGB-split glitch
       2. Magnetic buttons
       3. Tilt panels (feature + cards)
       4. Count-up stat numbers
     Everything degrades gracefully: touch, reduced-motion, or no-WebGL
     keep the plain accessible headline and skip the effects entirely.
     ============================================================ */

  var finePointer =
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var reduceMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var GL_INK = "#F2EFE8", GL_ACCENT = "#BFF54A";

  /* ---------- 1. WebGL hero heading (reusable across all pages) ----------
     Reads the plain <h1 class="gl-head"> text (line by line, honouring any
     <span class="accent"> emphasis), paints it into an offscreen canvas, and
     runs a mouse-reactive warp + chromatic-aberration shader over it. The
     widest line is scaled to fill the hero's width. */
  function initGlHead(stage) {
    var head   = stage.querySelector(".gl-head");
    var canvas = stage.querySelector(".hero-gl");
    if (!head || !canvas) return;

    var glOpts = { premultipliedAlpha: false, antialias: true, alpha: true };
    var gl = canvas.getContext("webgl", glOpts) ||
             canvas.getContext("experimental-webgl", glOpts);
    if (!gl) return;                                        // no WebGL → CSS headline stays

    /* read the heading into lines of {text, accent} segments */
    var lines = [];
    var lineEls = head.querySelectorAll(".gl-line");
    var srcEls = lineEls.length ? lineEls : [head];
    Array.prototype.forEach.call(srcEls, function (le) {
      var segs = [];
      Array.prototype.forEach.call(le.childNodes, function (n) {
        var txt = (n.textContent || "").replace(/\s+/g, " ");
        if (!txt || (!txt.trim() && txt !== " ")) return;
        var accent = n.nodeType === 1 && n.classList &&
                     n.classList.contains("accent");
        segs.push({ text: txt.toUpperCase(), accent: accent });
      });
      if (segs.length) lines.push(segs);
    });
    if (!lines.length) return;

    /* ---- shaders ---- */
    var VERT =
      "attribute vec2 aPos;varying vec2 vUv;" +
      "void main(){vUv=vec2(aPos.x*0.5+0.5,0.5-aPos.y*0.5);" +
      "gl_Position=vec4(aPos,0.0,1.0);}";

    var FRAG =
      "precision mediump float;varying vec2 vUv;" +
      "uniform sampler2D uTex;uniform vec2 uMouse;uniform float uAspect;" +
      "uniform float uStrength;uniform float uAberr;uniform float uTime;uniform float uActive;" +
      "void main(){vec2 uv=vUv;" +
      "vec2 d=vec2((uv.x-uMouse.x)*uAspect,uv.y-uMouse.y);" +
      "float dist=length(d);" +
      "float infl=exp(-dist*dist/0.085);" +
      "float wave=sin(uv.x*13.0+uTime*1.2)*cos(uv.y*9.0-uTime*1.0)*0.0022;" +
      "vec2 push=vec2(d.x/uAspect,d.y)*infl*uStrength*(0.55+uActive);" +
      "vec2 base=uv-push+wave;" +
      "float ab=uAberr*infl*(0.35+uActive);" +
      "vec2 off=dist>0.0001?(vec2(d.x/uAspect,d.y)/dist)*ab:vec2(0.0);" +
      "vec4 cr=texture2D(uTex,base+off);" +
      "vec4 cg=texture2D(uTex,base);" +
      "vec4 cb=texture2D(uTex,base-off);" +
      "vec3 col=vec3(cr.r,cg.g,cb.b);" +
      "float a=max(cr.a,max(cg.a,cb.a));" +
      "gl_FragColor=vec4(col,a);}";

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, VERT);
    var fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    /* ---- full-screen quad ---- */
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    var aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    var uTex      = gl.getUniformLocation(prog, "uTex");
    var uMouse    = gl.getUniformLocation(prog, "uMouse");
    var uAspect   = gl.getUniformLocation(prog, "uAspect");
    var uStrength = gl.getUniformLocation(prog, "uStrength");
    var uAberr    = gl.getUniformLocation(prog, "uAberr");
    var uTime     = gl.getUniformLocation(prog, "uTime");
    var uActive   = gl.getUniformLocation(prog, "uActive");

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    var W = 0, H = 0, aspect = 1;

    /* Paint the heading into an offscreen 2D canvas → upload as texture.
       Font size is chosen so the widest line fills the hero width, and the
       stage height is set to the painted block so the canvas never letterboxes. */
    function buildTexture() {
      W = Math.max(1, Math.round(stage.clientWidth));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      var oc = document.createElement("canvas");
      var c = oc.getContext("2d");
      function setFont(px) { c.font = "400 " + px + "px Anton, 'Arial Narrow', sans-serif"; }

      function lineWidth(segs) {
        var w = 0;
        for (var i = 0; i < segs.length; i++) w += c.measureText(segs[i].text).width;
        return w;
      }

      var ref = 100; setFont(ref);
      var maxLineW = 1;
      for (var i = 0; i < lines.length; i++) maxLineW = Math.max(maxLineW, lineWidth(lines[i]));

      var fontPx = ref * (W * 0.985) / maxLineW;
      fontPx = Math.min(fontPx, W * 0.62);                 // safety cap for very short headings
      // Inner-page headings ("SAY HELLO.") stop at the size the stylesheet
      // gives the real <h1>, so the hero no longer fills the whole first
      // screen. Only the homepage wordmark still spans the width.
      if (!head.classList.contains("gl-head--mega")) {
        var cssPx = parseFloat(getComputedStyle(head).fontSize);
        if (cssPx > 0) fontPx = Math.min(fontPx, cssPx);
      }
      setFont(fontPx);
      var pm = c.measureText("GANESH");
      var asc = pm.actualBoundingBoxAscent || fontPx * 0.72;
      var desc = pm.actualBoundingBoxDescent || fontPx * 0.04;
      var lineStep = fontPx * 0.92;
      var padY = fontPx * 0.05;
      var padX = fontPx * 0.012;
      H = Math.max(1, Math.round(padY * 2 + asc + (lines.length - 1) * lineStep + desc));

      stage.style.height = H + "px";                       // canvas + layout share this box

      var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
      canvas.width = pw; canvas.height = ph;
      aspect = W / H;
      gl.viewport(0, 0, pw, ph);

      oc.width = pw; oc.height = ph;
      c.scale(dpr, dpr);
      setFont(fontPx);
      c.textBaseline = "alphabetic";
      c.textAlign = "left";

      for (var li = 0; li < lines.length; li++) {
        var segs = lines[li];
        var x = padX;
        var y = padY + asc + li * lineStep;
        for (var si = 0; si < segs.length; si++) {
          var t = segs[si].text;
          c.fillStyle = segs[si].accent ? GL_ACCENT : GL_INK;
          c.fillText(t, x, y);
          x += c.measureText(t).width;
        }
      }

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, oc);
    }

    /* ---- pointer state ---- */
    var tX = 0.5, tY = 0.5;       // target mouse (uv, y-down)
    var mX = 0.5, mY = 0.5;       // smoothed mouse
    var active = 0;               // ramps with cursor speed
    var lastT = 0, lastMoveT = 0;

    window.addEventListener("mousemove", function (e) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tX = (e.clientX - r.left) / r.width;
      tY = (e.clientY - r.top) / r.height;
      lastMoveT = performance.now();
    }, { passive: true });

    /* touch devices drive the warp with the finger… */
    function onTouch(e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tX = (t.clientX - r.left) / r.width;
      tY = (t.clientY - r.top) / r.height;
      lastMoveT = performance.now();
    }
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });

    /* ---- render loop (runs only while the hero is on screen & tab visible) ---- */
    var running = false, inView = true, visible = true, t0 = performance.now();

    function frame(now) {
      if (!running) return;
      lastT = now;

      /* …and with no fine pointer (mobile/tablet) the warp wanders on its own
         between touches, so the glitch is alive without a cursor. */
      var ambientDrive = !finePointer && (now - lastMoveT) > 1600;
      if (ambientDrive) {
        var at = now / 1000;
        tX = 0.5 + 0.40 * Math.sin(at * 0.42);
        tY = 0.46 + 0.30 * Math.sin(at * 0.71 + 1.3);
      }

      mX += (tX - mX) * 0.12;
      mY += (tY - mY) * 0.12;
      var speed = Math.min(Math.hypot(tX - mX, tY - mY) * 22, 1);
      if (ambientDrive) speed = Math.max(speed, 0.35);     // keep the glitch visible
      var recent = ((now - lastMoveT) < 220 || ambientDrive) ? 1 : 0;
      active += ((speed * recent) - active) * 0.1;

      gl.uniform1f(uTime, (now - t0) / 1000);
      gl.uniform2f(uMouse, mX, mY);
      gl.uniform1f(uAspect, aspect);
      gl.uniform1f(uStrength, 0.10);
      gl.uniform1f(uAberr, 0.020);
      gl.uniform1f(uActive, Math.max(0, Math.min(active, 1)));
      gl.uniform1i(uTex, 0);

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(frame);
    }
    function start() {
      if (running || !inView || !visible) return;
      running = true; lastT = performance.now();
      requestAnimationFrame(frame);
    }
    function stop() { running = false; }

    /* pause when the hero scrolls out of view or the tab is hidden */
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (ents) {
        inView = ents[0].isIntersecting;
        inView ? start() : stop();
      }, { threshold: 0 }).observe(stage);
    }
    document.addEventListener("visibilitychange", function () {
      visible = !document.hidden;
      visible ? start() : stop();
    });

    /* debounced resize → rebuild the text texture at the new size */
    var rz;
    window.addEventListener("resize", function () {
      clearTimeout(rz);
      rz = setTimeout(function () { buildTexture(); }, 150);
    });

    /* Activate only once the font is ready AND the stage has a real size.
       Keep the visible <h1> until a valid texture is built, so the headline
       never blanks out or flashes a stretched 1px canvas. */
    function tryActivate(attempt) {
      buildTexture();
      if (W < 10 && attempt < 12) {
        return setTimeout(function () { tryActivate(attempt + 1); }, 120);
      }
      if (!document.body.classList.contains("gl-active")) {
        document.body.classList.add("gl-active");
      }
      start();
    }
    var kicked = false;
    function activate() {
      if (kicked) return;
      kicked = true;
      /* setTimeout, not rAF: rAF is suspended in hidden/background tabs and some
         embedded webviews, which would leave the hero stuck on the CSS headline */
      setTimeout(function () { tryActivate(0); }, 0);
    }

    if (document.fonts && document.fonts.load) {
      document.fonts.load("400 100px Anton").then(function () {
        (document.fonts.ready || Promise.resolve()).then(activate);
      }).catch(activate);
      /* never let a stalled Font Loading API keep the hero from activating;
         if we started on the fallback font, repaint once the real one lands */
      setTimeout(activate, 900);
      if (document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(function () { if (kicked) buildTexture(); });
      }
    } else {
      setTimeout(activate, 300);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (reduceMotion) return;                              // keep the CSS headline
    var stage = document.querySelector(".gl-stage");
    if (stage) initGlHead(stage);
  });

  /* ---------- 2. Magnetic buttons ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    if (!finePointer || reduceMotion) return;
    document.querySelectorAll(".btn").forEach(function (btn) {
      btn.addEventListener("mouseenter", function () {
        btn.style.transition = "transform 0.12s ease-out, background 0.3s ease, border-color 0.3s ease, color 0.3s ease";
      });
      btn.addEventListener("mousemove", function (e) {
        var r = btn.getBoundingClientRect();
        var mx = e.clientX - (r.left + r.width / 2);
        var my = e.clientY - (r.top + r.height / 2);
        btn.style.transform = "translate(" + (mx * 0.22).toFixed(1) + "px," + (my * 0.3).toFixed(1) + "px)";
      });
      btn.addEventListener("mouseleave", function () {
        btn.style.transition = "";
        btn.style.transform = "";
      });
    });
  });

  /* ---------- 3. (Tilt panels removed 2026-11: a 3D tilt on hover reads as a
     gimmick to a finance audience. Cards now just lift, in CSS.) ---------- */

  /* ---------- 4. Count-up stat numbers ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    var nums = document.querySelectorAll(".stat .num, [data-count]");
    if (!nums.length) return;
    // en-IN grouping, so 1362 counts up as 1,362 rather than losing its comma.
    var fmt = new Intl.NumberFormat("en-IN");

    function run(el) {
      var target = parseInt((el.textContent || "").replace(/\D/g, ""), 10);
      if (isNaN(target)) return;
      if (reduceMotion) { el.textContent = fmt.format(target); return; }
      var dur = 1100, t0 = performance.now();
      (function step(now) {
        var p = Math.min((now - t0) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt.format(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = fmt.format(target);
      })(performance.now());
    }

    if (!("IntersectionObserver" in window)) {
      nums.forEach(function (el) { el.textContent = fmt.format(parseInt(el.textContent.replace(/\D/g, ''), 10) || 0); });
      return;
    }
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (en.isIntersecting) { run(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.5 });
    nums.forEach(function (el) { io.observe(el); });
  });

  /* ============================================================
     Analytics + cookie consent
       - Cloudflare Web Analytics is cookieless — loads unconditionally.
       - Google Analytics 4 sets cookies, so it only loads after the
         visitor accepts the consent banner (choice remembered in
         localStorage). Leave both CONFIG values blank to skip entirely
         — nothing loads and nothing errors.
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    if (CONFIG.cfBeaconToken) {
      var cf = document.createElement("script");
      cf.defer = true;
      cf.src = "https://static.cloudflareinsights.com/beacon.min.js";
      cf.setAttribute("data-cf-beacon", JSON.stringify({ token: CONFIG.cfBeaconToken }));
      document.head.appendChild(cf);
    }

    if (!CONFIG.gaMeasurementId) return; // GA4 not connected yet

    function loadGA() {
      if (window.__gaLoaded) return;
      window.__gaLoaded = true;
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { dataLayer.push(arguments); };
      gtag("js", new Date());
      gtag("config", CONFIG.gaMeasurementId);
      flushTrackQueue();
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://www.googletagmanager.com/gtag/js?id=" + CONFIG.gaMeasurementId;
      document.head.appendChild(s);
    }

    var banner = document.createElement("div");
    banner.className = "cookie-banner";
    // A region, not a dialog: it never takes focus on its own, and the page
    // behind it stays usable.
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Cookie preferences");
    banner.innerHTML =
      '<p class="micro-label micro-label--accent">Privacy</p>' +
      '<p>This site uses cookies for analytics (Google Analytics) to understand how visitors ' +
      'find and use it. Accept or decline — declining keeps your visit cookie-free.</p>' +
      '<div class="cookie-actions">' +
        '<button type="button" class="btn btn--solid" data-cookie-accept>Accept</button>' +
        '<button type="button" class="btn" data-cookie-decline>Decline</button>' +
      '</div>';
    document.body.appendChild(banner);

    /* On a first visit the banner just appears; it does not pull focus away
       from whatever the visitor is reading. Opened from the footer's
       "Cookie preferences" button, it is what they asked for, so focus goes
       to it, and comes back to that button once they have chosen. */
    var returnFocus = null;
    function showBanner(e) {
      banner.classList.add("is-open");
      if (e && e.type === "click") {
        returnFocus = e.currentTarget;
        banner.querySelector("[data-cookie-accept]").focus();
      }
    }
    function hideBanner() {
      banner.classList.remove("is-open");
      if (returnFocus) { returnFocus.focus(); returnFocus = null; }
    }

    banner.querySelector("[data-cookie-accept]").addEventListener("click", function () {
      localStorage.setItem("cookieConsent", "granted");
      loadGA();
      hideBanner();
    });
    banner.querySelector("[data-cookie-decline]").addEventListener("click", function () {
      localStorage.setItem("cookieConsent", "denied");
      hideBanner();
    });

    var consent = localStorage.getItem("cookieConsent");
    if (consent === "granted") loadGA();
    else if (consent !== "denied") setTimeout(showBanner, 500); // first visit — ask

    // Footer "Cookie preferences" control, so a visitor can change their choice later.
    document.querySelectorAll(".footer-meta").forEach(function (meta) {
      if (meta.querySelector(".cookie-settings-link")) return;
      var link = document.createElement("button");
      link.type = "button";
      link.className = "cookie-settings-link";
      link.textContent = "Cookie preferences";
      link.addEventListener("click", showBanner);
      // Beside "Policies" and "Lost a download?" rather than on a row of its own.
      (meta.querySelector("nav") || meta).appendChild(link);
    });
  });

  /* ============================================================
     CORNER SLIDE-IN — site-wide, JS-injected lead magnet for the
     free deck (pitch-deck.html). A soft nudge, not a modal: shown
     bottom-left, dismissible, structurally a sibling of the cookie
     banner above (fixed position, translateY slide via .is-open)
     rather than the full-screen .search-overlay treatment.

     Its own email field is wired through wireLeadCapture — the same
     shared helper products.html's "notify me" card and pitch-deck.html's
     own lead form already use — so this is a third caller proving the
     helper generalizes, not a third near-copy of the fetch/disable/
     error-handling logic.

     Suppression, checked before anything else runs (including the
     20-second timer, which never even starts if the worker is blank):
       - CONFIG.shopWorkerUrl blank → nothing to deliver, skip entirely.
       - pitch-deck.html / policies.html → the deck's own page already
         has this exact form; policies has no business showing it.
       - localStorage["freeTool:deck"] === "1" → the flag
         initLeadMounts() sets when the deck's own page delivers it,
         or localStorage.deckDownloaded === "1", the key that page
         wrote before it was moved onto the shared mount.
       - localStorage.deckSlideinDismissedUntil → a future timestamp
         set when the visitor explicitly closes the panel (30 days).

     Triggers (both gated on a 20-second-since-page-load flag):
       - Exit intent (finePointer devices only — the existing flag
         from the WebGL-heading section above): mouseleave on
         document with clientY <= 0, the standard "cursor left toward
         the browser chrome" heuristic.
       - 45% scroll depth (non-finePointer devices — exit-intent has
         no touch equivalent): a timeout-throttled scroll listener so
         the ratio isn't recomputed on every unthrottled scroll event.
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    var api = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");
    if (!api) return;                          // no delivery mechanism live yet

    // Website/_redirects rewrites /deck -> pitch-deck.html with a 200 (not a
    // 301), which KEEPS the pretty URL in the address bar -- and /deck is
    // also this page's own canonical/og:url, so it's the URL most real
    // traffic actually arrives on. Strip a trailing slash and ".html" so
    // "/deck", "/deck/", and "/pitch-deck.html" all normalize the same way
    // (policies.html has no pretty alias in _redirects, so it only needs
    // its own name here).
    var path = location.pathname.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.html$/, "").toLowerCase();
    if (path === "pitch-deck" || path === "deck" || path === "policies") return;
    if (isRecruiterPage()) return;             // no shop nudges on the hiring pages

    // Two keys for one fact. "freeTool:deck" is what initLeadMounts() writes
    // now that pitch-deck.html mounts through it like every other free tool;
    // "deckDownloaded" is what its own page-local script wrote before that,
    // and is still sitting in the browser of everyone who took the deck
    // earlier. Dropping the old key would re-pester exactly the people who
    // already said yes, so both are honoured.
    if (localStorage.getItem("freeTool:deck") === "1") return;
    if (localStorage.getItem("deckDownloaded") === "1") return;

    var dismissedUntil = parseInt(localStorage.getItem("deckSlideinDismissedUntil"), 10);
    if (dismissedUntil && Date.now() < dismissedUntil) return;

    var ready = false;
    setTimeout(function () { ready = true; }, 20000);

    var shown = false;
    var panel;

    function escapeHtml(s) {
      return String(s || "").replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }

    function close() {
      panel.classList.remove("is-open");
      localStorage.setItem("deckSlideinDismissedUntil", String(Date.now() + 30 * 24 * 60 * 60 * 1000));
    }

    function build() {
      panel = document.createElement("div");
      panel.className = "deck-slidein";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "Get the free deck: 70 Indian Power Stocks, Screened");
      panel.innerHTML =
        '<button type="button" class="deck-slidein-close" aria-label="Close">✕</button>' +
        '<div class="deck-slidein-top">' +
          '<div class="deck-slidein-thumb"><img src="/assets/promo/1_hero.webp" alt="" loading="lazy"></div>' +
          '<div class="deck-slidein-copy">' +
            '<p class="micro-label micro-label--accent">Free · 70 Indian Power Stocks, Screened</p>' +
            '<p>Two pages on each, one Munger–Buffett filter — free, no strings.</p>' +
          '</div>' +
        '</div>' +
        '<form class="notify-form" novalidate>' +
          '<input type="email" class="notify-input" placeholder="you@email.com" required aria-label="Email address">' +
          '<button type="submit" class="btn btn--gold">Get it <span class="arrow">→</span></button>' +
        '</form>' +
        '<p class="notify-note" role="status" aria-live="polite"></p>' +
        '<div class="deck-slidein-success" hidden></div>';
      document.body.appendChild(panel);

      var form = panel.querySelector("form");
      var emailInput = panel.querySelector(".notify-input");
      var btn = panel.querySelector("button[type=submit]");
      var status = panel.querySelector(".notify-note");
      var success = panel.querySelector(".deck-slidein-success");

      wireLeadCapture({
        form: form,
        emailInput: emailInput,
        submitBtn: btn,
        statusEl: status,
        product: "deck",
        comingSoonMessage: "Coming very soon — check back shortly.",
        onSuccess: function (d) {
          // The same flag initLeadMounts() sets on the deck's own page —
          // sharing it is what keeps this slide-in from re-pestering
          // someone who already has the deck via the other flow. The old
          // key goes on being written so a browser that has one has both.
          localStorage.setItem("freeTool:deck", "1");
          localStorage.setItem("deckDownloaded", "1");
          form.hidden = true;
          status.textContent = "";
          success.hidden = false;
          success.innerHTML =
            '<p class="notify-note">Check your email — the link is on its way' +
            (d && d.url ? ', or <a href="' + escapeHtml(d.url) + '" target="_blank" rel="noopener">download it now</a>' : '') +
            '.</p>';
        }
      });

      panel.querySelector(".deck-slidein-close").addEventListener("click", close);
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && panel.classList.contains("is-open")) close();
      });
    }

    function show() {
      if (shown || !ready) return;
      // The cookie banner (built above, appended to <body> before this
      // panel ever is) can still be open/unresolved when a trigger fires —
      // first-time mobile visitor mid-decision, both fixed near the same
      // bottom offset. Check live DOM state (not just a load-time flag,
      // since the banner opens ~500ms after load and the exit-intent/
      // scroll triggers can fire well after that) and silently skip this
      // one trigger if so — `shown` stays false, so a later trigger (next
      // scroll tick, another mouseleave) can still show it once the
      // visitor resolves the cookie banner. No permanent suppression.
      var cookieBanner = document.querySelector(".cookie-banner");
      if (cookieBanner && cookieBanner.classList.contains("is-open")) return;
      shown = true;
      if (!panel) build();
      // A macrotask gap between appending the panel (transform:
      // translateY(140%), set in CSS) and adding .is-open, same idiom
      // the cookie banner above uses (setTimeout before showBanner) —
      // guarantees the browser paints the initial off-screen state
      // first, so the slide transition actually runs instead of the
      // two style states getting coalesced into one frame.
      setTimeout(function () { panel.classList.add("is-open"); }, 20);
    }

    if (finePointer) {
      document.addEventListener("mouseleave", function (e) {
        if (e.clientY <= 0) show();
      });
    } else {
      var scrollTicking = false;
      window.addEventListener("scroll", function () {
        if (shown || scrollTicking) return;
        scrollTicking = true;
        setTimeout(function () {
          scrollTicking = false;
          var ratio = (window.scrollY + window.innerHeight) / document.body.scrollHeight;
          if (ratio >= 0.45) show();
        }, 200);
      }, { passive: true });
    }
  });
})();
