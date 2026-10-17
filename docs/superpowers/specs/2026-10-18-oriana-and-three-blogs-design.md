# Add "Oriana Power: The Deep Dive" (free) + swap the Blog's Notes tab for Special Situations India

## Context

Two changes to iamgani.com:

1. **A new free research product.** You have written a 108-page deep dive on Oriana Power (published 15 Oct 2026). It needs its own page, a card on the Products page and a free download that sends the PDF. The promo images and 3D cover are already made, at the same sizes as your other products.
2. **Three Substack publications instead of two plus Notes.** The Blog page tabs are now *Ganesh S · Listings Tracker · Notes*. They become **Ganesh S · Special Situations India · Listings Tracker**, and the Notes code is removed.

What you chose: visitors give an email first (like the pitch deck). The card goes **first** in Research. After the download, the page suggests the **Power Sector Field Guide**. The three publications appear on the **Blog page and the Contact page**; the CV stays as it is.

How the site works, which this plan follows: `Website/` is a static site you drag onto Netlify. `Payment System/` holds Cloudflare Workers that you paste into the dashboard. A free product needs only a file in R2 plus a `FILES` row in the shop worker, because `/lead` mints the download link, writes the D1 row (which counts in "buyers") and sends the email. The Blog tabs are driven by the `PUBLICATIONS` table in the blog worker.

---

## Part A: Oriana Power product

### A1. Assets (copy WebPs only, never the PNGs or source HTML)
From `…- secrets\Promo\Promo-oriana-power-deep-dive\out\`:
- `cover-3d.webp` → `Website/assets/covers/oriana-3d.webp` (card image, 1000×1250, same as `buybacks-3d.webp`)
- `1.webp`…`8.webp`, `cover.webp` → `Website/assets/promo-oriana/` (carousel slides, 1280×1600, plus the og:image)

### A2. Shop worker: `Payment System/shop-worker.js`
Product id **`oriana`**. Three one-line additions, no other logic:
- `FILES` (free block, beside `deck`): `oriana: "Oriana-Power-The-Deep-Dive.pdf"`. This keeps the PDF's existing name, as the buyback files did.
- `FREE_NAMES`: `oriana: "Oriana Power — The Deep Dive"`, so the library and receipts never show the raw slug.
- `REVIEW_PAGES`: `oriana: "oriana-power"`, so review links land on the right page.
- Not added to `MIXABLE`, `CART_ITEMS` or any bundle. It is free, and the append-only lists stay untouched.

### A3. Tests: `Payment System/test-shop-worker.mjs`
Add one block modelled on the `ttl-preview` lead test (~line 1520). It checks that `/lead` with `product:"oriana"` returns a `/download?t=` url (not `notify`), that the download serves the fake R2 bytes, and that `/reviews?product=oriana` is accepted. Seed the fake R2 with the key.

### A4. Product page: `Website/oriana-power.html` (new)
Clone the structure of `Website/pitch-deck.html`, which is also a free research PDF with a carousel and a lead form:
- Head: title, description, og tags (og:image `assets/promo-oriana/cover.webp`), canonical `https://iamgani.com/oriana-power`, and `?v=23` assets.
- Page head: micro-label "Free 108-page deep dive". H1 along the lines of *"Oriana Power, explained from zero."* Lede from the cover line (₹1 lakh company, West Delhi flat, ₹1,814 crore solar group in thirteen years). Buttons "Get the free PDF" (`#get`) and "See what's inside", plus the `rv-hero` rating slot.
- An 8-slide `.deck-carousel-wrap` (the existing carousel JS auto-wires it), with alt text written from FACTS.md.
- **What's inside**: a `grid-3` of cards with 74 subsidiaries, 6 years of accounts rebuilt, 186 promises tracked (99 judged, 33 kept), 34 red flags vs 18 strengths, 24 chapters · 35 charts · 84 glossary terms, and "Explained from zero". After that come the cover's five "Inside" questions and the five Parts (Meet Oriana → What it might be worth).
- **Lead form** `id="get"`: `data-lead-mount="oriana" data-lead-label="Get the PDF" data-lead-file="the PDF" data-lead-auto`.
- A disclaimer line using the buybacks-page wording: *By Ganesh S · CA Finalist · CFA Level II. Education only, not investment advice; I am not SEBI-registered. No rating, no price target.*
- Cross-sell notice → `field-guide.html` (*"Oriana sells into India's power sector. Here's the whole map →"*).
- Reviews: `<section id="reviews" … data-reviews="oriana">`.

**Copy rules (from FACTS.md):** no per-share values and no share price anywhere. Only numbers the ledger lists. Never "Chartered Accountant".

### A5. Wiring the page into the site
- `Website/js/main.js` `PRODUCTS`: a new first entry under RESEARCH with `id:"oriana"`, `kind:"free"`, `group:"research"`, badge "Free deep dive · 108 pages · Oct 2026", `priceDisplay:"Free"`, image `assets/covers/oriana-3d.webp`, url `oriana-power.html`, cta "Get the free PDF". Update the "Order is the funnel" comment.
- `main.js` search index (~line 3863, Products): add an Oriana entry with keywords such as "oriana power solar epc spv batteries deep dive free nse emerge".
- `Website/library.html` `PRODUCT_NAMES`: add `oriana`.
- `Website/_redirects`: under `# Research.`, add `/oriana-power   /oriana-power.html   200`.

---

## Part B: Blog, three publications

### B1. `Payment System/blog-worker.js`
- `PUBLICATIONS` → `main`, `ssi: { kind:"publication", base:"https://specialsituationsindia.substack.com" }`, `listings`. Checked live: that feed's `/api/v1/archive` returns posts, the newest being "REC Ltd is merging into Power Finance Corp" (17 Oct).
- Delete the `notes` branch, `fromNotes()` and `NOTE_TITLE_CHARS`. Every tab now uses the same API-then-RSS path. Keep the stale-copy fallback, because it still guards against 429s, and reword its comments so they no longer mention Notes.

### B2. `Payment System/test-blog-worker.mjs`
Replace the four Notes test blocks with SSI equivalents. Each publication should serve its own posts, and the cache should count **6** entries (3 publications × fresh + stale). Route `specialsituationsindia.substack.com` in the fake fetch. Keep the unknown-`?pub=` fallback test.

### B3. Website
- `main.js` CONFIG: remove `substackNotesUrl` and add `substackSsiUrl: "https://specialsituationsindia.substack.com"`. Update the comment above it (`?pub=main|ssi|listings`).
- `main.js` blog block (~2924): `PUB_LINKS` and `PUB_TEXT` drop `notes` and gain `ssi` → heading "Special Situations India", with a note like "Mergers, demergers, buybacks and open offers as they are announced. Free to read on Substack." Reword the retry comment that mentions the Notes tab. Add "special situations india listings tracker" to the Blog search keywords.
- `Website/blog.html`: buttons in your order: `data-pub="main"` *Ganesh S*, `data-pub="ssi"` *Special Situations India*, `data-pub="listings"` *Listings Tracker*. Fix the comments that say "three buttons… notes".
- `Website/contact.html`: two new `contact-row` links under Substack, `data-config="substackSsiUrl"` and `data-config="substackListingsUrl"`. These are filled by the existing `[data-config]` handler (main.js ~2709).

---

## Part C: Housekeeping
- **Cache-bust** `?v=22` → `?v=23` on both `style.css` and `main.js` in every HTML file (22 files plus the new page; `cv.html` has none).
- **Your guide:** a new `Payment System/SETUP — Oriana Power and the three blogs (step by step).md` in the same style as the Reviews guide. Each step will be numbered and say exactly what to click, what you should see if it worked, and what to do if not:
  1. **Upload the PDF to R2:** Cloudflare → R2 → `iamgani-files` → Upload `Oriana-Power-The-Deep-Dive.pdf`, keeping the exact name.
  2. **Shop worker:** Edit code → Ctrl+A / Ctrl+V `shop-worker.js` → Deploy. **Check:** open `https://shop-worker.winxyz.workers.dev/reviews?product=oriana`. `"ok":true` means it's live; "Unknown product" means the paste didn't take.
  3. **Blog worker:** same paste for `blog-worker.js` into `blog-feed` → Deploy. **Check:** `https://blog-feed.winxyz.workers.dev/?pub=ssi` shows your SSI post titles.
  4. **Website:** drag `Website/` onto Netlify. This must come *after* steps 1–2, or the form says "Coming very soon".
  5. **Final check:** the Products page shows the Oriana card first; `/oriana-power` loads and the carousel swipes. Enter your own email: the PDF downloads and the email arrives. The Blog page's three tabs each show different posts, and the Contact page has three Substack rows.
- **After it ships:** update memory files `shop-catalogue-and-reviews.md` (Oriana is free, plus the three publications) and `portfolio-website-project.md` (stale `?v=17` → `?v=23`). Save this design to `docs/superpowers/specs/2026-10-18-oriana-and-three-blogs-design.md`. Commit on `master` only when you say so.

## Verification (done by me before handing over)
1. `node test-shop-worker.mjs`, `node test-blog-worker.mjs` and `node test-cart-parity.mjs` from `Payment System/` all pass.
2. A secrets scan: grep `Website/` and `Payment System/` for `rzp_live`, `BREVO_API_KEY` and `ADMIN_KEY` values. Nothing new should appear.
3. `preview_start static-site` (port 8123), then:
   - `/products.html`: the Oriana card is first under Research and the Free chip includes it.
   - `/oriana-power.html`: no console errors, all 8 slides load, and the lead form renders (it cannot fully submit locally, since that goes to the live worker).
   - `/blog.html`: three tabs in the right order. Notes is gone and the headings switch. Posts load only once the new blog worker is deployed; until then the SSI tab shows the "Read on Substack" fallback, which is expected.
   - `/contact.html`: the three Substack rows link correctly.
   - Phone width (375px): no section flush at x=0.
4. A grep for `?v=22` should return nothing.
