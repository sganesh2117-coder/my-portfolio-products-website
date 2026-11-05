# EPC Decoded launch, Triveni free, films, contents and samples — design

Approved by Ganesh on 2026-11-05. One release, seven parts.

## 1. Solar, Wind & BESS EPC Decoded

Page `Website/renewable-epc.html`, with `/renewable-epc` as a 200 rewrite in `_redirects`.

| id | What | INR | USD | R2 key |
|---|---|---|---|---|
| `epc` | The Book | ₹349 | $8.99 | `RenW-EPC-Book1.pdf` |
| `epc-data` | Book + Data | ₹499 | $11.99 | `RenW-EPC-Book1-Data-Edition.zip` |
| `epc-sample` | Free sample, email-gated | free | free | `RenW-EPC-Book1-Teaser.pdf` |

- The source files are in `F:\Substack\Products\13. Solar, Wind, & BESS EPC Decoded\`.
- I build the Data Edition zip from three files: the book PDF, `RenW-EPC-Book1-DataBook.xlsx` and `RenW-EPC-Model-Template.xlsx`.
- `epc` and `epc-data` are appended to MIXABLE / CART_ITEMS and listed as a pair in MIX_EXCLUSIVE.
- The page follows the Buybacks skeleton, top to bottom:
  - head with the promo film and price strip
  - numbers strip: 495 pages · 29 chapters · 19 company studies · 6,528 data rows
  - the 8-slide carousel
  - the one-plant story
  - the full table of contents (5 parts, 29 chapters, 9 appendices)
  - offers: Free sample · Book · Book + Data
  - cross-sell to the Field Guide
  - reviews (`epc,epc-data`)
- Copy uses only facts in `promo-renewable-epc-book1/FACTS.md`. No share price or model value anywhere.
- The S&W-prefilled model ships as is (Ganesh's call).
- Placement: first card under Research on the products page, plus an entry in site search.

## 2. Bundles v3

The v2 bundles are retired the same way v1 was: parts are kept and the price override is removed, so past buyers' libraries don't change.

| id | Parts | List | Price |
|---|---|---|---|
| `bundle-research-v3` | book, checklist, sss-playbook, buybacks, epc | ₹1,345 | ₹999 / $29.99 |
| `bundle-ultimate-v3` | bundle, checklist-ai, buybacks-data, epc-data | ₹1,696 | ₹1,299 / $34.99 |

Both overrides are below the derived price (₹1,209 / $34.99 and ₹1,519 / $40.99), so `Math.min` keeps them.

## 3. Triveni Turbine becomes free

- `ttl` loses its ITEMS row and gains a FREE_NAMES row. Its FILES row (`TTL-Full-Report-Kit.zip`) stays, so past buyers keep their downloads.
- It is delivered through `/lead`, email-gated like `oriana`.
- `ttl` stays in MIXABLE / CART_ITEMS (order is load-bearing, and old D1 carts must still parse) but is hidden from the cart popup.
- `resolveItem()` refuses any cart that contains a part with no ITEMS row.
- Retired bundles can no longer be bought at `/checkout`; they still deliver for past orders. This covers every bundle containing `ttl` and both v2s.
- `ttl-preview` is retired. Its FILES row stays so links already emailed keep working; it disappears from the site.
- `ttl.html`: the two offer cards become one free form for the full kit. The currency toggle and price come off the page.
- Products page and search: the card moves to Research marked Free, and the preview card is removed.

## 4. Promo films on four pages

- Pages: `field-guide.html`, `checklist.html`, `special-situations.html`, `ipo-bot.html`.
- Same `promo-video` component and `wirePromoVideo()` as Buybacks.
- Assets per page: 1080p and 720p encodes plus a poster WebP, in that page's `assets/promo-*` folder.
- The Field Guide film replaces the static cover in its hero.

## 5. Table of contents on every paid research page

- Pages: Field Guide, Buybacks, Checklist, SSS Playbook (on `special-situations.html`) and EPC.
- Content comes from each PDF's own contents page or bookmarks.
- One shared `.toc` component lives in `style.css`. The Field Guide's page-local `.chapters` styles move into it.

## 6. Free sample chapters

| id | From | Pages |
|---|---|---|
| `book-sample` | Field Guide | Start Here + The Power Value Chain |
| `buybacks-sample` | Buybacks | contents + opening + first chapter of Part I |
| `checklist-sample` | Checklist | intro + one complete, self-contained section |
| `epc-sample` | EPC | Ganesh's 14-page teaser, as is |

- Each cut sample ends with one closing page pointing to the full product.
- The samples are FILES + FREE_NAMES rows, delivered via `/lead`. Each page shows a "Read a free chapter" card in its offers.
- Sample ids are left out of every page's `data-reviews`, so samples are neither counted as buyers nor reviewable on the paid book.

## 7. Delivery

- Cache bump to `?v=24`.
- `test-cart-parity.mjs` and `test-shop-worker.mjs` updated and passing.
- A step-by-step `Payment System/SETUP — EPC launch, Triveni free, samples (step by step).md` covering:
  - R2 uploads with exact names
  - the worker paste
  - Netlify
  - a click-through test of each piece
