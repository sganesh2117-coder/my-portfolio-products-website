# EPC launch, Triveni free, films, contents and samples — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Solar, Wind & BESS EPC Decoded (free sample, ₹349, ₹499). Make Triveni Turbine free. Put promo films on four pages. Show a table of contents on every paid research page, and add free sample chapters to three of them.

**Architecture:** This is a static site in `Website/` (no build step) plus one Cloudflare Worker, `Payment System/shop-worker.js`. The worker is the price authority. `main.js` only advertises prices, and `test-cart-parity.mjs` proves the two agree. Free files go out through `/lead`, which needs only a `FILES` row (plus a `FREE_NAMES` row). Paid items need `ITEMS` + `FILES` + `MIXABLE` + `CART_ITEMS`.

**Tech Stack:** Vanilla HTML/CSS/JS, Cloudflare Workers + D1 + R2, Node test scripts, Python (pypdf, PIL) for PDFs, ffmpeg for video.

## Global Constraints

- The browser never sends a price. Every price is in `ITEMS` / `BUNDLES` in `shop-worker.js` and mirrored in `CART_ITEMS` / `BUNDLES` in `main.js`.
- `MIXABLE` and `CART_ITEMS` are append-only and stay in the same order. `ttl` stays in both and is never removed.
- Retired bundles keep their parts and lose their price override.
- No secrets (`BREVO_API_KEY`, `RAZORPAY_KEY_SECRET`, `ADMIN_KEY`, `rzp_live`) anywhere in `Website/` or `Payment System/`.
- Source art and product files stay out of git. Only derived WebP/MP4 under `Website/assets/` are tracked.
- Never touch `worker.js` (the live ₹149 post worker).
- Never write "Chartered Accountant". Use "CA Finalist · CFA Level II".
- EPC copy uses only facts in `FACTS.md`. No share price or model value on the site.
- No `padding: X 0` on an element that also has `.container`.
- Cache version goes from `?v=23` to `?v=24` in every HTML file that has it.
- EPC prices: `epc` ₹349 / $8.99; `epc-data` ₹499 / $11.99.
- Bundle prices: `bundle-research-v3` ₹999 / $29.99; `bundle-ultimate-v3` ₹1,299 / $34.99.
- R2 keys:
  - `RenW-EPC-Book1.pdf`
  - `RenW-EPC-Book1-Data-Edition.zip`
  - `RenW-EPC-Book1-Teaser.pdf`
  - `IES-Power-Field-Guide-Sample.pdf`
  - `Indian_Buybacks_Decoded_Sample.pdf`
  - `Master-Investment-Checklist-Sample.pdf`

Source paths:
- EPC: `F:\Substack\Products\13. Solar, Wind, & BESS EPC Decoded\` (book, teaser, DataBook, model, `promo-renewable-epc-book1\`)
- Films: `F:\Claude Projects\My portfolio & Products website - secrets\Promo\Video Promos\`
- Field Guide PDF: `...- secrets\IES-Power-Field-Guide.pdf`
- Buybacks PDF: `...- secrets\AI Products\_R2 upload\Indian_Buybacks_Decoded.pdf`
- SSS Playbook PDF: `...- secrets\AI Products\_R2 upload\SSI-Playbook-India.pdf`
- Checklist PDF: `...- secrets\4. The master investment checklist\The Master Investment Checklist — 2026 Edition.pdf`
- R2 staging folder (output): `...- secrets\AI Products\_R2 upload\`

---

### Task 1: Worker catalogue — EPC, samples, v3 bundles, Triveni free, retired guard

**Files:**
- Modify: `Payment System/shop-worker.js` (ITEMS ~64-104, FILES ~110-133, BUNDLES ~165-219, MIXABLE 267, MIX_EXCLUSIVE 277, resolveItem 359, FREE_NAMES 394, handleCheckout 625, isReviewable 967, REVIEW_PAGES 1142)
- Test: `Payment System/test-shop-worker.mjs`

**Interfaces:**
- Produces: product ids `epc`, `epc-data`, `epc-sample`, `book-sample`, `buybacks-sample`, `checklist-sample`, `bundle-research-v3`, `bundle-ultimate-v3`.
- Produces: `RETIRED` (Set of bundle ids refused at `/checkout`) and `SAMPLES` (Set of ids that are never reviewable).
- `ttl` becomes free: no ITEMS row, has a FREE_NAMES row.

- [ ] **Step 1: Write failing tests.** Append before the final summary line of `test-shop-worker.mjs`:

```js
console.log("\n-- 2026-11: EPC on sale, Triveni free, samples, v3 bundles --");
{
  resetFakes();
  const env = envWithProducts();
  const pricing = await call(env, { path: "/pricing" }).then((r) => r.json());
  eq("epc is ₹349", pricing.products.epc && pricing.products.epc.INR, "₹349");
  eq("epc-data is ₹499", pricing.products["epc-data"] && pricing.products["epc-data"].INR, "₹499");
  eq("research v3 is ₹999", pricing.products["bundle-research-v3"] && pricing.products["bundle-research-v3"].INR, "₹999");
  eq("ultimate v3 is ₹1,299", pricing.products["bundle-ultimate-v3"] && pricing.products["bundle-ultimate-v3"].INR, "₹1,299");
  check("ttl has no price any more", !pricing.products.ttl);

  const ttlCheckout = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "ttl" } });
  eq("ttl cannot be bought", ttlCheckout.status, 400);
  const mixTtl = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "mix:ttl+book" } });
  eq("nor can a cart holding it", mixTtl.status, 400);
  for (const retired of ["bundle-ultimate-v2", "bundle-research-v2", "bundle-ultimate",
                         "bundle-complete", "bundle-ttl-checklist", "bundle-book-ttl", "bundle-research"]) {
    const r = await call(env, { method: "POST", path: "/checkout",
      body: { email: "t@example.com", phone: "9999999999", product: retired } });
    eq(retired + " is no longer sold", r.status, 400);
  }

  const lead = await call(env, { method: "POST", path: "/lead",
    body: { email: "free-ttl@example.com", product: "ttl" } }).then((r) => r.json());
  check("ttl is a free download now", !!lead.url, JSON.stringify(lead));

  for (const s of ["epc-sample", "book-sample", "buybacks-sample", "checklist-sample"]) {
    const r = await call(env, { method: "POST", path: "/lead",
      body: { email: "s@example.com", product: s } }).then((x) => x.json());
    check(s + " is a free download", !!r.url, JSON.stringify(r));
  }

  const v3 = await buyItem(env, "bundle-ultimate-v3", "v3@example.com", "pay_v3");
  eq("ultimate v3 delivers four parts",
     v3.verified.downloads.map((d) => d.id).sort().join(","),
     "buybacks-data,bundle,checklist-ai,epc-data");

  const both = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "mix:epc+epc-data" } });
  eq("the two EPC tiers cannot share a cart", both.status, 400);
}

console.log("\n-- 2026-11: samples are not reviewable, so the cron never asks --");
{
  resetFakes();
  const env = envWithProducts();
  await call(env, { method: "POST", path: "/lead", body: { email: "sample@example.com", product: "book-sample" } });
  env.DB._orders[0].paid_at = Date.now() - 7.5 * 86400000;
  emailCalls.length = 0;
  await worker.scheduled({}, env, ctx);
  await Promise.all(waited.splice(0));
  eq("no review invite for a sample", emailCalls.length, 0);
}
```

Add the new R2 objects to `envWithProducts()`'s `makeFakeR2` map:

```js
      "RenW-EPC-Book1.pdf": { body: "EPC-PDF-BYTES" },
      "RenW-EPC-Book1-Data-Edition.zip": { body: "EPC-DATA-ZIP-BYTES" },
      "RenW-EPC-Book1-Teaser.pdf": { body: "EPC-TEASER-BYTES" },
      "IES-Power-Field-Guide-Sample.pdf": { body: "FG-SAMPLE-BYTES" },
      "Indian_Buybacks_Decoded_Sample.pdf": { body: "BB-SAMPLE-BYTES" },
      "Master-Investment-Checklist-Sample.pdf": { body: "CL-SAMPLE-BYTES" },
```

- [ ] **Step 2: Run and confirm the new checks fail.** `node "Payment System/test-shop-worker.mjs"` should fail on epc pricing, ttl and the samples.

- [ ] **Step 3: Implement in `shop-worker.js`.**
  - **ITEMS:** delete the `ttl:` row. Append under Research:

```js
  /* ---- Research, added 2026-11. Book 1 of Renewable EPC Decoded. Two TIERS
     of one book: Book + Data is the same PDF plus the DataBook and the model
     template, so the pair is mutually exclusive in a cart. ---- */
  epc:        { name: "Solar, Wind & BESS EPC Decoded",              INR: 34900, USD:  899 }, // ₹349 / $8.99
  "epc-data": { name: "Solar, Wind & BESS EPC Decoded — Book + Data", INR: 49900, USD: 1199 }, // ₹499 / $11.99
```

  - **FILES:** add the free entries (after `oriana`) and the paid ones (after `buybacks-data`). Keep `ttl` and `ttl-preview`.

```js
  "epc-sample":              "RenW-EPC-Book1-Teaser.pdf",
  "book-sample":             "IES-Power-Field-Guide-Sample.pdf",
  "buybacks-sample":         "Indian_Buybacks_Decoded_Sample.pdf",
  "checklist-sample":        "Master-Investment-Checklist-Sample.pdf",
  /* ^ Free sample chapters, email-gated through /lead (2026-11). Never
     reviewable -- see SAMPLES -- so a sample can't rate the paid book. */
```

```js
  epc:                       "RenW-EPC-Book1.pdf",
  "epc-data":                "RenW-EPC-Book1-Data-Edition.zip",
```

  - **BUNDLES:**
    - Remove the `INR:`/`USD:` overrides from `bundle-ultimate-v2` and `bundle-research-v2`, and add a RETIRED comment to each.
    - Append:

```js
  "bundle-ultimate-v3":    { name: "The Complete Research Library",
                             parts: ["bundle", "checklist-ai", "buybacks-data", "epc-data"],
                             INR: 129900, USD: 3499 },
  /* ^ 2026-11. Top tier of every paid study. Triveni left the shop (now free,
     SEBI), EPC Book + Data joined. ₹399 + ₹299 + ₹499 + ₹499 = ₹1,696 list. */
  "bundle-research-v3":    { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook", "buybacks", "epc"],
                             INR: 99900, USD: 2999 },
  /* ^ 2026-11. ₹299 + ₹99 + ₹299 + ₹299 + ₹349 = ₹1,345 list. */
```

  - **After BUNDLES:**

```js
/* Bundles still delivered for past orders but no longer sold. /checkout
   refuses them; /verify, /webhook and /library still resolve them. Every
   bundle holding ttl is here: Triveni is free now, and a paid bundle with it
   inside would still be selling single-company research. */
const RETIRED = new Set(["bundle-ttl-checklist", "bundle-book-ttl", "bundle-complete",
                         "bundle-ultimate", "bundle-research",
                         "bundle-ultimate-v2", "bundle-research-v2"]);
```

  - **MIXABLE:** append `"epc", "epc-data"`. **MIX_EXCLUSIVE:** append `["epc", "epc-data"]`.
  - **resolveItem:** after `if (!parts) return null;` add:

```js
  // ttl stays in MIXABLE so old carts still parse, but it has no ITEMS row
  // since it went free -- a cart naming it can be delivered, never sold.
  if (!parts.every((part) => ITEMS[part])) return null;
```

  - **handleCheckout:** after `const product = canonicalProductId(rawProduct);` add:

```js
  if (RETIRED.has(product)) return json({ ok: false, error: "No longer sold" }, 400, cors);
```

  - **FREE_NAMES:** add

```js
  ttl:                "Triveni Turbine — Full Report Kit",
  "epc-sample":       "Solar, Wind & BESS EPC Decoded — Free Sample",
  "book-sample":      "The Indian Power Sector Field Guide — Free Sample",
  "buybacks-sample":  "Indian Buybacks Decoded — Free Sample",
  "checklist-sample": "The Master Investment Checklist — Free Sample",
```

  - **isReviewable:** before the final return, add `if (SAMPLES.has(id)) return false;`. Define, next to FREE_NAMES:

```js
const SAMPLES = new Set(["epc-sample", "book-sample", "buybacks-sample", "checklist-sample"]);
```

  - **REVIEW_PAGES:** add `epc: "renewable-epc", "epc-data": "renewable-epc",`.

- [ ] **Step 4: Repoint the old tests that used ttl as "a paid product".**
  - In the review, cron, receipt and summary blocks (lines ~1789-2030), replace the product `"ttl"` with `"buybacks"`. That covers `buyItem(env, "ttl", …)`, `product: "ttl"`, `/reviews?product=ttl` and `sum.products.ttl`.
  - In the summary block, the lead for `"ttl"` (line ~2008) becomes a lead for `"oriana"`. Its owners/buyers assertions then read `sum2.products.oriana`.
  - The ttl-preview owners assertions stay as they are (ttl-preview is still a FILES row).
  - Bundle and mix tests (lines ~1191-1340, 1737-1773):
    - use `bundle-book-checklist` / `mix:book+checklist` in place of `bundle-ttl-checklist`, `bundle-book-ttl` and `mix:book+ttl`
    - update the expected file lists and amounts (₹299 + ₹99 → derived ₹269; $7.99 + $5.99 → $11.99)
  - Line 1154 `["ttl", 29900, …]` becomes `["epc", 34900, "EPC book"]`.
  - Line 1680's pricing id list: replace `"ttl"` with `"epc", "epc-data"`.
  - The heal test (lines ~1578-1628) uses `"buybacks"`.

- [ ] **Step 5: Run.** `node "Payment System/test-shop-worker.mjs"` → `ALL N CHECKS PASSED`.

- [ ] **Step 6: Commit** `git add "Payment System/shop-worker.js" "Payment System/test-shop-worker.mjs"` with the message "Worker: sell EPC Decoded, give Triveni away, add samples and v3 bundles".

---

### Task 2: Client catalogue — cart, bundles, cards, search, library names

**Files:**
- Modify: `Website/js/main.js` (PRODUCTS 116-301, BUNDLES 649-690, BUNDLE_PART_NAMES 695, CART_ITEMS 743-855, CART_EXCLUSIVE 861, groupHtml ~1169, initBundleOffer OFFERED 1778, SEARCH_INDEX ~3879-3900)
- Modify: `Website/library.html` (PRODUCT_NAMES ~179)
- Test: `Payment System/test-cart-parity.mjs`

**Interfaces:**
- Consumes: the Task 1 ids and prices.
- Produces: `retired: true` on CART_ITEMS entries. These are hidden from the popup and skipped by the parity test.

- [ ] **Step 1: Teach the parity test about retired items** (it fails until main.js follows). In `test-cart-parity.mjs`:
  - After the CART_ITEMS grab, add `const LIVE = CART_ITEMS.filter((i) => !i.retired);`.
  - Section 3 loops over `LIVE`, and adds a check that every retired item has NO ITEMS row:

```js
for (const item of CART_ITEMS.filter((i) => i.retired)) {
  if (ITEMS[item.id]) fail(item.id, "is marked retired in the cart but the worker still sells it");
  else pass(item.id, "retired on both sides");
}
```

  - Section 4 enumerates over `const liveIds = LIVE.map((i) => i.id);` instead of `clientIds`. Section 1 keeps comparing the full `clientIds` to MIXABLE.

- [ ] **Step 2: Run** `node "Payment System/test-cart-parity.mjs"`. Expect a FAIL: ttl is offered but has no ITEMS row, and epc is missing.

- [ ] **Step 3: Edit main.js.**
  - **CART_ITEMS:**
    - The `ttl` entry gains `retired: true,` with the comment "Free since 2026-11 (SEBI). Kept so carts already sold still parse — see MIXABLE."
    - Append:

```js
  /* Appended 2026-11, same reason as sss-scanner. */
  {
    id:    "epc",
    group: "research",
    name:  "Solar, Wind & BESS EPC Decoded",
    note:  "495 pages · 29 chapters · 19 company studies",
    cover: "assets/covers/epc-3d.webp",
    price: { INR: 34900, USD: 899 }
  },
  {
    id:    "epc-data",
    group: "research",
    name:  "Solar, Wind & BESS EPC Decoded — Book + Data",
    note:  "The book, plus the 50-sheet DataBook and the valuation model template",
    cover: "assets/covers/epc-3d.webp",
    price: { INR: 49900, USD: 1199 }
  }
```

  - **CART_EXCLUSIVE:** append `["epc", "epc-data"]`.
  - **groupHtml:** filter `i.group === group.id && !i.retired`. Also apply `!i.retired` in `cartGroupIds` at line ~901.
  - **BUNDLES:** replace the two v2 entries with:

```js
  {
    id:    "bundle-ultimate-v3",
    name:  "The Complete Research Library",
    blurb: "The top tier of every paid study published here, in one order.",
    parts: ["bundle", "checklist-ai", "buybacks-data", "epc-data"],
    price: { INR: 129900, USD: 3499 },
    list:  { INR: 169600, USD: 4596 }
  },
```

and

```js
  {
    id:    "bundle-research-v3",
    name:  "The Research Starter",
    blurb: "The reading, without the software: two sectors, a market study, a discipline and a strategy.",
    parts: ["book", "checklist", "sss-playbook", "buybacks", "epc"],
    price: { INR: 99900, USD: 2999 },
    list:  { INR: 134500, USD: 3895 }
  }
```

  - **BUNDLE_PART_NAMES:** add `epc: "Solar, Wind & BESS EPC Decoded", "epc-data": "Solar, Wind & BESS EPC Decoded — Book + Data",`.
  - **initBundleOffer:** `OFFERED = ["bundle-tools", "bundle-research-v3"]`.
  - **PRODUCTS:**
    - Insert first under RESEARCH:

```js
  {
    id:           "epc",
    kind:         "paid",
    group:        "research",
    badge:        "Book + data · 495 pages · Nov 2026",
    title:        "Solar, Wind & BESS EPC Decoded",
    blurb:        "How engineering, procurement and construction works in Indian renewables, from first principles to valuing a listed contractor. 29 chapters, 19 companies studied in depth, one real plant followed from tender to tariff.",
    priceDisplay: "₹349",
    priceFrom:    true,
    reviewIds:    ["epc", "epc-data"],
    cartId:       "epc",
    image:        "assets/covers/epc-3d.webp",
    url:          "renewable-epc.html",
    cta:          "View both tiers"
  },
```

    - Delete the `ttl-preview` card.
    - Change the `ttl` card:
      - `kind: "free"`, `badge: "Free deep dive · 4 files"`, `priceDisplay: "Free"`
      - remove `cartId`
      - `cta: "Get the free kit"`, `url: "ttl.html#get"`
      - move it to sit after `oriana`
  - **SEARCH_INDEX:**
    - Replace the two Triveni entries with one:

```js
    { title: "Triveni Turbine — The Deep Dive (Free)", type: "product", url: "ttl.html#get",
      keywords: "triveni turbine triturbine deep dive dossier company report model checklist free",
      snippet: "172-page dossier, management report card, financial model and answered checklist — free." },
```

    - Add:

```js
    { title: "Solar, Wind & BESS EPC Decoded", type: "product", url: "renewable-epc.html#offers",
      keywords: "solar wind battery bess epc renewable contractor engineering procurement construction sterling wilson waaree kpi green tender lcoe valuation databook model sample 349 499",
      snippet: "495 pages on renewable EPC, from first principles to valuing a listed contractor — from ₹349, free sample." },
```

    - In the Field Guide, Buybacks and Checklist entries, add `free sample chapter` to `keywords`.
- [ ] **Step 4: library.html PRODUCT_NAMES** — add:

```js
      epc: "Solar, Wind & BESS EPC Decoded",
      "epc-data": "Solar, Wind & BESS EPC Decoded — Book + Data",
      "epc-sample": "Solar, Wind & BESS EPC Decoded — Free Sample",
      "book-sample": "The Indian Power Sector Field Guide — Free Sample",
      "buybacks-sample": "Indian Buybacks Decoded — Free Sample",
      "checklist-sample": "The Master Investment Checklist — Free Sample",
      buybacks: "Indian Buybacks Decoded",
      "buybacks-data": "Indian Buybacks Decoded — Data Edition",
      "bundle-research-v3": "The Research Starter",
      "bundle-ultimate-v3": "The Complete Research Library",
```

- [ ] **Step 5: Run** both `node "Payment System/test-cart-parity.mjs"` → `CART PARITY OK` and `node "Payment System/test-shop-worker.mjs"` → all pass. Also run `node --check Website/js/main.js`.
- [ ] **Step 6: Commit** with the message "Site catalogue: EPC in the cart and bundles, Triveni off sale".

---

### Task 3: Media — EPC art, five film encodes, posters

**Files:** Create:
- `Website/assets/covers/epc-3d.webp`
- `Website/assets/promo-epc/{1..8}.webp`, `cover.webp`, `poster.webp`, `promo-720.mp4`, `promo-1080.mp4`
- `Website/assets/promo-{field-guide,checklist,special-situations,ipo-bot}/{poster.webp,promo-720.mp4,promo-1080.mp4}`

- [ ] **Step 1:** Copy the EPC slides with `cp ".../promo-renewable-epc-book1/out/{1..8}.webp" Website/assets/promo-epc/`. Copy `cover-3d.webp` → `covers/epc-3d.webp` and `cover.webp` → `promo-epc/cover.webp`. Check that each image is 1280×1600 (or note its real size for the `<img>` width/height).
- [ ] **Step 2:** Encode each film (EPC from its `video/RenW-EPC-Book1-promo-master.mp4`, the other four from `Video Promos/`):

```bash
ffmpeg -y -i IN.mp4 -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k OUT/promo-1080.mp4
ffmpeg -y -i IN.mp4 -vf scale=-2:720 -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k OUT/promo-720.mp4
```

Target sizes are about 6 MB at 1080p and 3 MB at 720p, matching Buybacks. If a 1080p encode exceeds 8 MB, raise crf by 2.
- [ ] **Step 3: Posters.**
  - EPC: convert the supplied `RenW-EPC-Book1-promo-poster.jpg` to WebP (q80).
  - The other four: build a contact sheet of frames at 1, 4, 8, 12 and 20 s, look at it, pick the frame that reads as a title card, and save it with `ffmpeg -ss T -i IN -frames:v 1` → PIL WebP q80.
- [ ] **Step 4:** Check with `ffprobe` that every output has 1920×1080 / 1280×720 dimensions and an audio stream. Commit with the message "Assets: EPC promo art and five promo films".

---

### Task 4: Downloadable files — Data Edition zip and three sample PDFs (outside git)

**Files:** Create in `...- secrets\AI Products\_R2 upload\`:
- `RenW-EPC-Book1.pdf` (copy), `RenW-EPC-Book1-Teaser.pdf` (copy), `RenW-EPC-Book1-Data-Edition.zip`
- `IES-Power-Field-Guide-Sample.pdf`, `Indian_Buybacks_Decoded_Sample.pdf`, `Master-Investment-Checklist-Sample.pdf`
- Script, kept in the scratchpad: `make_samples.py`

- [ ] **Step 1:** Zip the Data Edition. It holds `RenW-EPC-Book1.pdf`, `RenW-EPC-Book1-DataBook.xlsx`, `RenW-EPC-Model-Template.xlsx` and a short `READ ME.txt` (what each file is, data as of 4 Nov 2026, education only). Use Python `zipfile` with ZIP_DEFLATED.
- [ ] **Step 2:** Find the page ranges:
  - Field Guide: from its 23 bookmarks (Start Here + The Power Value Chain).
  - Buybacks: no bookmarks. Read the contents page text (`page.extract_text()` on pages 1-6) to find the opening and Part I's first chapter.
  - Checklist: from its 105 bookmarks (intro + one self-contained Part).
  - Print the ranges and sanity-check them by extracting the first line of each boundary page.
- [ ] **Step 3:** For each sample:
  - Write the cover, the contents page, the chosen range and a closing page into a new PDF with pypdf.
  - The closing page is rendered with PIL at the source page size (from `mediabox`) and 150 dpi, on brand: bg #0B0B0C, Anton title "That's the sample.", Inter body, lime link line `iamgani.com/<page>`.
  - Save it as a single-page PDF with `Image.save(path, "PDF", resolution=150)`, then append.
- [ ] **Step 4:** Open each output, check the page count, and render the first and last pages to PNG to look at them. Send the user the three closing pages as one contact sheet.

---

### Task 5: Shared table-of-contents component

**Files:** Modify:
- `Website/css/style.css` (append)
- `Website/field-guide.html` (remove page-local `.chapters` / `.chlist` rules)

- [ ] **Step 1:** Append to style.css:

```css
/* ---- Table of contents (every paid research page) ---- */
.toc { display: grid; gap: var(--space-3); }
.toc-part > h3 {
  font-family: var(--font-body); font-size: var(--size-micro); letter-spacing: 0.2em;
  text-transform: uppercase; color: var(--accent); font-weight: 600;
  border-bottom: 1px solid var(--hairline); padding-bottom: 0.6rem; margin-bottom: 0.4rem;
}
.toc-list { display: grid; grid-template-columns: 1fr 1fr; gap: 0 2rem; list-style: none; margin: 0; padding: 0; }
.toc-list li {
  display: grid; grid-template-columns: 2.2rem 1fr; gap: 0.2rem 0.6rem;
  padding: 0.65rem 0; border-bottom: 1px solid var(--hairline-soft);
  font-size: var(--size-small); color: var(--muted);
}
.toc-n { color: var(--faint); font-variant-numeric: tabular-nums; }
.toc-list b { color: var(--ink); font-weight: 500; display: block; }
.toc-more[hidden] { display: none; }
@media (max-width: 760px) { .toc-list { grid-template-columns: 1fr; } }
```

- [ ] **Step 2:** Markup contract, used by Tasks 6 and 7:

```html
<div class="toc fade-up">
  <div class="toc-part">
    <h3>Part I · Foundations</h3>
    <ol class="toc-list">
      <li><span class="toc-n">1</span><span><b>Start here</b>One real plant: every party, every rupee</span></li>
    </ol>
  </div>
</div>
```

- [ ] **Step 3:** Commit together with Task 7's Field Guide edit.

---

### Task 6: The EPC page

**Files:** Create `Website/renewable-epc.html`. Modify `Website/_redirects`.

- [ ] **Step 1:** Add `/renewable-epc          /renewable-epc.html          200` under `# Research.` in `_redirects`.
- [ ] **Step 2:** Build `renewable-epc.html` by copying `indian-buybacks.html`'s full shell (head, nav, footer, `?v=24`), then replacing `<main>` with these sections, in order:
  1. **Head:** `page-head page-head--film`. Micro-label "Renewable EPC Decoded · Book 1 of 3 · November 2026". h1: `Solar, wind &amp; storage, <em class="serif-italic">decoded.</em>`. Lede from slide 1/3: "How engineering, procurement and construction works in Indian renewables, from first principles to valuing a listed contractor. If you can read an annual report and follow the market, you can read this book: every power term is explained the first time it appears."
     - Buttons: "See all three options" → `#offers`, "What's inside" → `#inside`, rv-hero.
     - Film: `promo-epc/promo-720.mp4` / `promo-1080.mp4`, poster `promo-epc/poster.webp`, aria-label "30-second film: a look inside Solar, Wind & BESS EPC Decoded".
     - pv-cta: `<b>Free sample</b> · <b>Book ₹349</b> · <b>Book + Data ₹499</b> · one-time, instant download`.
  2. **Numbers strip** (feature-facts--strip):
     - 495 pages: "Five parts, nine appendices"
     - 29 chapters: "From what a unit of power is to valuing a listed EPC company"
     - 19 companies: "Studied in depth, plus 44 more profiled"
     - 6,528 data rows: "In the DataBook, each with its source and page"
  3. **Carousel** of 8 slides (`assets/promo-epc/N.webp`). Alt text summarises each slide from the contact sheet; slide 1 is eager, the rest lazy.
  4. **The one-plant story** (serif-italic kicker "One real plant, followed through —", h2 "₹944.67 crore, line by line."). Two paragraphs from FACTS:
     - SECI's 100 MW solar plant with a 40 MW / 120 MWh battery at Rajnandgaon, the only Indian solar-and-storage plant the author found whose whole EPC price is public, line by line.
     - The buyer went to a tribunal over one paisa: ₹4.01 against a ₹4.00 ceiling.
     - Followed in chapters 1, 7, 14 and 15.
  5. **Table of contents** `id="inside"`: h2 "What you will read", micro-label "29 chapters · five parts · nine appendices". The `.toc` holds Parts I-V and the appendices, with the exact titles and one-line descriptions from slides 4-5, cross-checked against the book's contents page (`RenW-EPC-Book1.pdf` pp. 3-8).
  6. **Who it's for:** a two-card grid built from slide 3's "All you need" / "Not needed" text.
  7. **Offers** `id="offers"`, three `.offer` cards:
     - **Free sample · 14 pages:** "Chapter 1 in full and a section of Chapter 26". Includes `data-lead-mount="epc-sample" data-lead-label="Send me the sample" data-lead-file="the sample"`.
     - **The Book ₹349:** the 495-page PDF, 29 chapters in five parts, nine appendices, a glossary of 539 terms, a directory of 44 more companies, and `is-off` "No DataBook or model". Button `data-buy="epc" data-buy-name="Solar, Wind & BESS EPC Decoded"`.
     - **Book + Data ₹499** (featured): everything in the Book; the Excel DataBook (50 sheets, 6,528 rows, each with its source and page); the Excel valuation model for an EPC company (13 sheets, live formulas, four cases, pre-filled for Sterling and Wilson RE). Button `data-buy="epc-data"`.
     - Fine print: "By Ganesh S · CA Finalist · CFA Level II. Built from public filings, regulator orders and tender documents; research and final editing were done with the help of Claude AI, and the author directed and checked the work. Education only, not investment advice; I am not SEBI-registered. No buy, sell or hold calls. Data as of 4 November 2026."
  8. **Cross-sell notice:** "Want the whole power value chain, not just the contractors? →", linking to `field-guide.html`.
  9. **Reviews:** `data-reviews="epc,epc-data"`.
- [ ] **Step 3:** Run `preview_start` and open `/renewable-epc.html`. Check the console for errors, then use `read_page` to confirm the film, the 8 slides, the TOC and three offer cards. Use `javascript_tool` to confirm `document.querySelectorAll('[data-buy]').length === 2` and that the lead mount rendered a form. Resize to mobile and check that the film sits under the h1. Take a screenshot.
- [ ] **Step 4:** Commit with the message "Add the Solar, Wind & BESS EPC Decoded page".

---

### Task 7: Contents and samples on the Field Guide, Buybacks, Checklist and SSS pages

**Files:** Modify `Website/field-guide.html`, `Website/indian-buybacks.html`, `Website/checklist.html`, `Website/special-situations.html`.

- [ ] **Step 1: Field Guide.**
  - Replace the `#inside` `.chapters` block with a `.toc` built from the PDF's 23 bookmarks, using the exact titles and grouped into the book's parts. Delete the page-local `.chapters` / `.chlist` CSS.
  - In `#pricing`, above `.tiers`, add a centred free-sample strip: "Read two chapters free first", "Start Here and The Power Value Chain, in full", and a `data-lead-mount="book-sample"` mount.
- [ ] **Step 2: Buybacks.**
  - Under the three part cards in `#inside`, add a "Full contents" `.toc` taken from the PDF's contents page.
  - In `#offers`, make the offer grid three cards by inserting a Free sample card first (`data-lead-mount="buybacks-sample"`), listing what the sample holds.
- [ ] **Step 3: Checklist.**
  - In `#inside`, replace or extend the "Thirteen parts" list with a `.toc` of the 13 parts and their sections (top-level and second-level bookmarks only).
  - Add a Free sample offer card (`data-lead-mount="checklist-sample"`).
- [ ] **Step 4: Special Situations.** In `#inside` ("What the Playbook covers"), add the Playbook's chapter `.toc` from `SSI-Playbook-India.pdf`'s contents pages. No sample.
- [ ] **Step 5:** Preview each page, check the console for errors, and check that each lead mount rendered its form. Screenshot one TOC on desktop and on mobile.
- [ ] **Step 6:** Commit with the message "Contents on every paid study, free sample chapters on three".

---

### Task 8: Promo films on the Field Guide, Checklist, Special Situations and IPO pages

**Files:** Modify `Website/field-guide.html`, `Website/checklist.html`, `Website/special-situations.html`, `Website/ipo-bot.html`.

- [ ] **Step 1:** On checklist, special-situations and ipo-bot:
  - Change `<section class="page-head container">` to `<section class="page-head page-head--film container">`.
  - Wrap the existing children in `<div class="ph-copy">…</div>`.
  - Append the `<div class="ph-film">` block copied from `indian-buybacks.html` lines 82-106, with that page's `assets/promo-*/` paths, its aria-label and its own pv-cta line:
    - Checklist: "Checklist ₹99 · + AI skill ₹299"
    - SSS: "Playbook ₹299 · Scanner ₹399 · Both ₹499"
    - IPO: "₹299 · one-time, instant download"
  - Remove `fade-up` from anything in the head.
- [ ] **Step 2: Field Guide.**
  - Replace the `product-hero` section with a `page-head page-head--film` section, keeping its micro-label, h1, lead (as `.lede`), buttons and trustline inside `.ph-copy`.
  - The film goes in `.ph-film`, with pv-cta "Field Guide ₹299 · Complete Investor Bundle ₹399".
  - Delete the now-unused `.product-hero`, `.cover-wrap` and `.cover-badge` CSS.
- [ ] **Step 3:** Preview each page.
  - Use `javascript_tool` to check that `document.querySelector('[data-promo-video] video').currentSrc` ends in promo-1080.mp4 on desktop and promo-720.mp4 at mobile width.
  - Check that `.pv-controls` is not hidden.
  - Remember that a hidden pane pauses autoplay, so "not playing" there is the harness and not the page.
- [ ] **Step 4:** Commit with the message "Promo films on the Field Guide, Checklist, Special Situations and IPO pages".

---

### Task 9: Triveni page goes free, and every other Triveni mention follows

**Files:** Modify `Website/ttl.html`, `Website/work.html`, `Website/index.html`, `Website/checklist.html` (cross-sell line ~340).

- [ ] **Step 1: ttl.html.**
  - Head buttons become "Get the full kit free" → `#get` plus "What's inside".
  - Meta description and og: replace "Free 10-page preview" with "Free — all four files."
  - Replace the whole `#offers` section with a `<section class="section container" id="get">` containing:
    - centred h2 "Yours, free"
    - text "All four files — the 172-page dossier, the 21-page report card, the model and the answered checklist. Free, because company research should not be sold by someone who is not a SEBI-registered research analyst."
    - a mount: `data-lead-mount="ttl" data-lead-label="Send me the kit" data-lead-file="the kit" data-lead-auto data-lead-note="We'll email you the link too. No spam."`
    - the not-advice fine print, Oriana-style.
  - Keep reviews `data-reviews="ttl"`.
  - Remove the currency toggle from the nav: the page has no prices now, and main.js hides it anyway.
- [ ] **Step 2: work.html.** "Read the free preview" becomes "Get it free" → `ttl.html#get`. Leave index.html's work-row link to `ttl.html` as it is, and check that its text claims no price.
- [ ] **Step 3: checklist.html** cross-sell: the label becomes "The Triveni Turbine deep dive — free".
- [ ] **Step 4:** Run `grep -rn "₹299\|preview" Website/ttl.html` and expect no stale price. Preview the page and check that the lead form renders. Commit with the message "Give Triveni Turbine away in full".

---

### Task 10: Cache bump, setup guide, final checks, memory

**Files:**
- Modify: every `Website/*.html` and `Website/posts/*.html` carrying `?v=23`
- Create: `Payment System/SETUP — EPC launch, Triveni free, samples (step by step).md`
- Modify: the memory files

- [ ] **Step 1:** Run `grep -rl "?v=23" Website | xargs sed -i 's/?v=23/?v=24/g'`. Check that `grep -rn "?v=23" Website` returns nothing.
- [ ] **Step 2:** Run `node "Payment System/test-shop-worker.mjs"`, `node "Payment System/test-cart-parity.mjs"` and `node --check Website/js/main.js`. All must pass.
- [ ] **Step 3: Full-site browser pass.**
  - products.html: the EPC card is first, Triveni shows Free, the bundles show ₹999 / ₹1,299, and the cart popup has no Triveni tile.
  - The cart popup lists EPC; choosing epc-data clears epc.
  - Search for "EPC" and "Triveni" and check the results.
- [ ] **Step 4:** Write the SETUP guide in the style of the existing ones. It has five parts:
  - **Part 1: R2.** Upload the six new objects from `_R2 upload` with exact names, and leave the old ones alone.
  - **Part 2: Worker.** Paste `shop-worker.js` and Deploy. No new variables.
  - **Part 3: Check `/pricing`.** It should show epc ₹349, epc-data ₹499 and bundle-ultimate-v3 ₹1,299, and no ttl.
  - **Part 4: Netlify.** Drag `Website/`, then Ctrl+Shift+R.
  - **Part 5: Click-test.** Each of the four sample forms, the Triveni form, a ₹349 test purchase in Razorpay test mode if available (or a real ₹349), the library showing the order, and the Field Guide / Checklist / SSS / IPO films.
- [ ] **Step 5:** Update `shop-catalogue-and-reviews.md`: new products, Triveni free and why, RETIRED, SAMPLES, the v3 bundles, and `/renewable-epc`. Update the cache-version line in `portfolio-website-project.md`.
- [ ] **Step 6:** Commit with the message "Bump cache to v24 and add the EPC launch setup guide".
