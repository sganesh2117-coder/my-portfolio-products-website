/* ============================================================================
   SHOP WORKER — free lead magnet, paid checkout, purchase library
   ----------------------------------------------------------------------------
   A FOURTH Cloudflare Worker, completely separate from the payment worker
   (worker.js), the blog worker, and the YouTube worker. Deploying this cannot
   affect any of them — in particular it cannot affect worker.js, which is
   live and takes real money today.

   What it does:
     /lead      free pitch-deck download in exchange for an email address.
     /checkout  creates a Razorpay order at a price fixed HERE on the server.
     /verify    the buyer's browser calls this right after paying. It checks
                the payment signature AND re-fetches the order from Razorpay
                to see what was actually bought — the client's word is never
                trusted for price or product (see the comment above
                handleVerify).
     /webhook   Razorpay's OWN server calls this the moment a payment
                captures, independent of the buyer's browser. If the buyer's
                tab dies before /verify runs, this route is what saves the
                sale. Both routes write the same row, keyed on the order's
                Razorpay id, so whichever runs first "wins" and the second is
                a harmless no-op.
     /download  streams a file from R2 to a holder of a valid signed token.
     /library   a passwordless "my purchases" page: mail a signed link,
                then look purchases up by that link's token.
     /contact   the site's contact form. Mails Ganesh (CONTACT_TO), with a
                honeypot and a 5-per-IP-per-hour limit (see handleContact).

   You DON'T edit this file by hand in place — it is deployed as its own
   Cloudflare Worker. Bindings and variables (dashboard -> Settings):

     DB                     D1 binding, database "iamgani-shop"
     FILES                  R2 binding, bucket "iamgani-files"
     RAZORPAY_KEY_ID        same Razorpay account as worker.js
     RAZORPAY_KEY_SECRET    same Razorpay account as worker.js (secret)
     RAZORPAY_WEBHOOK_SECRET  the signing secret Razorpay shows you when you
                              add this worker's URL as a webhook (secret)
     BREVO_API_KEY          transactional email API key (secret, optional)
     EMAIL_ENABLED          "true" to actually send mail, anything else is a
                             dry run — every route still works, mail just
                             doesn't fire. Ships false until Brevo is ready.
     SITE_URL               your site origin, used to build links in emails
     ALLOWED_ORIGIN          your site URL, or a comma-separated list of them
                             (e.g. https://iamgani.com,https://www.iamgani.com).
                             Unset allows all origins.
     CONTACT_TO             (optional) where contact-form messages go.
                             Defaults to the address the site publishes.
     ADMIN_KEY              (secret) the password on /admin/reviews, which is
                             how an abusive review comes down. Unset means that
                             route 404s for everyone, including you.
     WORKER_URL             this worker's own origin. Only the daily cron needs
                             it — every other route reads the request it is
                             handling. Defaults to the shop-worker.winxyz URL.

   Cron: Settings -> Triggers -> Cron Triggers -> "0 4 * * *". Without it the
   7-day "how was it?" email never sends, which is where reviews come from.
   ============================================================================ */

/* ---- What can be bought here. Free products (the pitch deck, the TTL
        dossier preview) have no ITEMS entry — they cost nothing, so they
        never go through /checkout and only need a FILES entry so /download
        knows which R2 object to stream.

        Prices are smallest-unit and live ONLY here. The browser never sends
        an amount; /checkout looks it up and /verify re-checks it against
        what Razorpay actually captured.

        Every paid product is now served by this worker. The old worker.js
        stays deployed as a rollback path but has no caller. ---- */
const ITEMS = {
  book:           { name: "The Field Guide (Book)",                  INR: 29900, USD:  799 }, // ₹299 / $7.99
  bundle:         { name: "Indian Power Sector Field Guide — Complete Bundle", INR: 39900, USD:  999 }, // ₹399 / $9.99
  /* ^ NOT one of the BUNDLES defined below: this is the Field Guide plus its
     own source dataset -- a deluxe edition of ONE product, delivered from
     Drive (see EXTERNAL). Sold for years as "Complete Investor Bundle"; since
     2026-11 the name says whose bundle it is, because in the build-your-own
     cart, beside "The Complete Research Library", a bare "Complete Investor
     Bundle" read like the whole shop. It still ends in "Complete Bundle", so
     past buyers recognise it. MIX_EXCLUSIVE keeps it out of any cart that
     also holds "book" -- the only collision that matters. */
  /* ttl (Triveni Turbine — Full Report Kit) was here at ₹299 / $11.99 until
     2026-11. It is now FREE, through /lead, because selling research on one
     listed company needs a SEBI research-analyst registration Ganesh does not
     hold. Its FILES row stays (past buyers keep their download) and it stays
     in MIXABLE (old carts must still parse), but with no ITEMS row nothing
     can charge for it again -- see resolveItem and RETIRED. */
  checklist:      { name: "The Master Investment Checklist",         INR: 14900, USD:  699 }, // ₹149 / $6.99 (₹99 / $5.99 until 2026-12)
  "checklist-ai": { name: "Master Investment Checklist + AI Skill",  INR: 29900, USD: 1199 }, // ₹299 / $11.99

  /* ---- AI tools & skills, added 2026. Windows software and AI skills
     rather than documents, which is why the USD side is priced nearer a
     Western software rate than a straight rupee conversion: a ₹299 desktop
     app at $3.50 would read as abandonware abroad. The two Special
     Situations rows are TIERS of one product -- see MIX_EXCLUSIVE. ---- */
  "sss-playbook": { name: "The Special Situations Playbook",         INR: 29900, USD:  799 }, // ₹299 / $7.99
  /* Three tiers, not two, since 2026-09. The scanner used to be sold only
     bolted to the Playbook, which made a reader who already understood the
     deal types and just wanted the daily sweep pay for the book twice. The
     combo stays the best value by ₹199, which is the point: the middle tier
     exists to be compared against, and most people buying it will move up. */
  "sss-scanner":  { name: "Special Situations Scanner Bot",          INR: 39900, USD:  999 }, // ₹399 / $9.99
  "sss-bot":      { name: "Special Situations Playbook + Scanner",   INR: 49900, USD: 1199 }, // ₹499 / $11.99
  "ipo-bot":      { name: "Auto IPO Analyser Bot",                   INR: 29900, USD:  799 }, // ₹299 / $7.99
  transcriber:    { name: "Offline Transcriber",                     INR: 19900, USD: 1599 }, // ₹199 / $15.99
  any2md:         { name: "Any2MD — Markdown Converter",             INR: 19900, USD: 1599 }, // ₹199 / $15.99

  /* ---- Research, added 2026-09. Two TIERS of one study: the Data Edition is
     the same PDF plus the dashboards, workbooks and datasets behind it, so the
     pair is mutually exclusive in a cart (see MIX_EXCLUSIVE). ---- */
  buybacks:        { name: "Indian Buybacks Decoded",                 INR: 29900, USD:  799 }, // ₹299 / $7.99
  "buybacks-data": { name: "Indian Buybacks Decoded — Data Edition",  INR: 49900, USD: 1199 }, // ₹499 / $11.99

  /* ---- Book 1 of Renewable EPC Decoded. Two TIERS of one book: Book + Data is
     the same PDF plus the DataBook and the model template, so the pair is
     mutually exclusive in a cart. On sale 2026-11 at ₹349, taken down
     2026-11-19, back since 2026-12 at ₹399. ---- */
  epc:        { name: "Solar, Wind & BESS EPC Decoded",               INR: 39900, USD:  999 }, // ₹399 / $9.99
  "epc-data": { name: "Solar, Wind & BESS EPC Decoded — Book + Data", INR: 49900, USD: 1199 }, // ₹499 / $11.99

  /* ---- The grid, added 2026-12. A report, a map of the listed companies, and
     the two together. td-both contains both of the others, so it excludes each
     of them; a cart holding the two separately is charged as td-both, see
     mergeTiers(). ---- */
  td:         { name: "Transmission, Distribution & Transformers Explained", INR: 39900, USD:  999 }, // ₹399 / $9.99
  "td-map":   { name: "India T&D Equipment Map (PDF + Excel)",        INR: 14900, USD:  699 }, // ₹149 / $6.99
  "td-both":  { name: "Transmission, Distribution & Transformers — Report + Map", INR: 49900, USD: 1199 }, // ₹499 / $11.99
  "power-map": { name: "The Indian Power Sector, Mapped (PDF + Excel)", INR: 14900, USD: 699 }, // ₹149 / $6.99

  /* The paid blog post is deliberately NOT here yet. Its unlock page has a
     bespoke paywall (live geo-priced render, its own unlock state) that the
     shared checkout modal does not reproduce, and it is the lowest-value
     item on the site — not worth destabilising a working payment path for.
     It still runs on worker.js. Migrating it is a follow-up. */
};

/* slug -> R2 object key in the iamgani-files bucket. These names must match
   the objects actually uploaded to the bucket, exactly — a mismatch here is a
   404 on the download link in someone's receipt email, which is the single
   worst failure this worker has. */
const FILES = {
  // free, email-gated via /lead
  deck:                      "IES_Power_Pitch_Deck.pdf",
  "ttl-preview":             "TTL-Dossier-Preview.pdf",
  "book-sample":             "IES-Power-Field-Guide-Sample.pdf",
  "buybacks-sample":         "Indian_Buybacks_Decoded_Sample.pdf",
  "checklist-sample":        "Master-Investment-Checklist-Sample.pdf",
  "epc-sample":              "RenW-EPC-Book1-Teaser.pdf",
  "td-sample":               "TD-Transformers-Sample.pdf",
  /* ^ Free sample chapters, email-gated through /lead (2026-11). Never
     reviewable -- see SAMPLES -- so fourteen pages can't rate the book. */
  "html-to-mp4":             "HTML-to-MP4-Studio.zip",
  "fin-model":               "Interactive-Fin-Model.zip",
  /* ^ The two free tools. A FILES row is ALL a free product needs: /lead
     mints the same signed token /checkout would, so they also work as parts
     of bundle-tools below without any further plumbing. */
  // paid, delivered via /checkout -> /verify (or /webhook)
  book:                      "IES-Power-Field-Guide.pdf",
  ttl:                       "TTL-Full-Report-Kit.zip",   // free since 2026-11, via /lead
  checklist:                 "Master-Investment-Checklist.zip",
  "checklist-ai":            "Master-Investment-Checklist-AI.zip",
  "sss-playbook":            "SSI-Playbook-India.pdf",
  "sss-scanner":             "SSS-Scanner-Bot.zip",
  "sss-bot":                 "SSS-Bot-and-Playbook.zip",
  "ipo-bot":                 "IPO-Analyser-Bot.zip",
  buybacks:                  "Indian_Buybacks_Decoded.pdf",
  "buybacks-data":           "Indian_Buybacks_Decoded_Data_Edition.zip",
  epc:                       "RenW-EPC-Book1.pdf",
  "epc-data":                "RenW-EPC-Book1-Data-Edition.zip",
  td:                        "TD-Transformers-Explained.pdf",
  "td-map":                  "India-TD-Equipment-Map.zip",
  "td-both":                 "TD-Report-and-Map.zip",
  "power-map":               "Indian-Power-Sector-Mapped.zip",
};

/* Items delivered from somewhere other than R2, mapping product id -> the name
   of the env var holding the real URL. The Complete Investor Bundle is ~2 GB of
   primary sources already sitting in Drive; there is nothing to gain from
   moving it into R2 just to proxy it back out again. The signed download token
   still gates access — only the final hop differs. Keeping it here means the
   bundle still gets an order row, a receipt email and a library entry like
   everything else, which was the whole point of the migration. */
const EXTERNAL = {
  bundle: "DOWNLOAD_URL_BUNDLE",
  /* The two big desktop apps: 765 MB and 197 MB. R2 would serve them
     perfectly well, but the dashboard uploader stops at ~300 MB, so they sit
     in Drive for the same reason the bundle does -- and are gated by the same
     signed token, since only the final hop differs. */
  transcriber: "DOWNLOAD_URL_TRANSCRIBER",
  any2md:      "DOWNLOAD_URL_ANY2MD",
};

/* ---- BUNDLES -------------------------------------------------------------
   Fixed SKUs, deliberately not a cart. A bundle is just a product id whose
   DELIVERY fans out to several component ids — and each component is an
   ordinary product that already has its own FILES entry. So a bundle needs no
   new download machinery: the buyer gets one signed token per component, and
   /download is handed a component id exactly like any other. A bundle token
   therefore cannot be replayed to fetch something outside the bundle, because
   no such token is ever minted.

   Prices are DERIVED, never typed by hand: 10% off the sum of the parts,
   floored to a round number. Flooring (not rounding) is what guarantees the
   discount is always at least the 10% the upsell popup advertises — rounding
   up would occasionally have made the site's own claim false. */
const BUNDLES = {
  "bundle-ttl-checklist":  { name: "Deep Dive + Checklist",           parts: ["ttl", "checklist"] },
  "bundle-book-ttl":       { name: "Field Guide + Deep Dive",         parts: ["book", "ttl"] },
  "bundle-book-checklist": { name: "Field Guide + Checklist",         parts: ["book", "checklist"] },
  "bundle-complete":       { name: "Research Library — Guide + Deep Dive + Checklist",
                             parts: ["book", "ttl", "checklist"] },
  /* ^ RETIRED. Not advertised anywhere any more, kept only so orders already
     in D1 still resolve to a name and still deliver their three files. It was
     superseded by bundle-ultimate below, which is the same idea built from the
     top tier of each product instead of the base tier. Do not delete it. */
  "bundle-ultimate":       { name: "The Complete Research Library",
                             parts: ["bundle", "ttl", "checklist-ai"] },
  /* ^ RETIRED 2026-09-30, superseded by bundle-ultimate-v2 below, which adds
     the buyback Data Edition. It is kept -- with its original three parts --
     so everyone who bought it still finds exactly those three files in their
     library, and nothing they did not pay for. That is the whole reason for a
     new id: /library reads a bundle's contents live from this table, so
     editing the parts in place would have handed every past buyer the new
     study.
     Its ₹799 override is removed on purpose. bundleMatching() only folds a
     cart into a bundle that carries an override, so without one a hand-built
     cart of these three parts is priced by the formula on both sides, exactly
     as the popup shows it. Orders already in D1 recorded what they paid. */
  "bundle-tools":          { name: "Every Tool & Skill",
                             parts: ["sss-bot", "ipo-bot", "transcriber", "any2md",
                                     "checklist-ai", "html-to-mp4", "fin-model"],
                             INR: 119900, USD: 5099 },
  /* ^ Every piece of software published here. The last two parts are the FREE
     tools: they contribute nothing to the price (see discounted() below) but
     are delivered with the rest, so the buyer gets seven download links from
     one payment. ₹499 + ₹299 + ₹199 + ₹199 + ₹299 = ₹1,495 list; sold at
     ₹1,199, 19.8% off. Listing the free tools explicitly is the point -- a
     bundle that quietly threw them in would be worth less to the buyer. */
  "bundle-research":       { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook"] },
  /* ^ RETIRED 2026-09-30, superseded by bundle-research-v2. Kept, override
     removed, for the same reasons as bundle-ultimate above. */
  "bundle-ultimate-v2":    { name: "The Complete Research Library",
                             parts: ["bundle", "ttl", "checklist-ai", "buybacks-data"] },
  /* ^ RETIRED 2026-11, superseded by bundle-ultimate-v3: Triveni went free and
     the EPC book arrived. Parts kept, override removed, same reasons as
     bundle-ultimate above. Its original note follows.
     The flagship: the Complete Investor Bundle (Field Guide + its 2 GB source
     dataset), the Triveni Turbine kit, the checklist with the AI skill and the
     buyback study's Data Edition -- the top tier of every piece of research.
     ₹399 + ₹299 + ₹299 + ₹499 = ₹1,496 list; sold at ₹1,199, 19.9% off.
     Note "bundle" as a PART: it is an ITEMS row delivered from Drive, not one
     of the BUNDLES, so componentsFor() does not recurse and downloadsFor()
     mints one token for it exactly as it would for any single product. */
  "bundle-research-v2":    { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook", "buybacks"] },
  /* ^ RETIRED 2026-11, superseded by bundle-research-v3. Original note:
     The reading, without the software: the sector Field Guide, the base
     checklist, the Playbook and the buyback Report. ₹299 + ₹99 + ₹299 + ₹299
     = ₹996 list; sold at ₹799, 19.8% off. Note sss-playbook here and sss-bot
     in bundle-tools: the two tiers never appear in the same order. */
  "bundle-ultimate-v3":    { name: "The Complete Research Library",
                             parts: ["bundle", "checklist-ai", "sss-playbook", "buybacks-data",
                                     "deck", "ttl"] },
  /* ^ RETIRED 2026-12, superseded by bundle-ultimate-v4 (the EPC book is back
     and the T&D report is new). Parts kept, override removed, same reasons as
     bundle-ultimate above. Original note: 2026-11. Every paid study: the Field Guide's Complete Bundle, the
     checklist with the AI skill, the Special Situations Playbook and the
     buyback Data Edition. ₹399 + ₹299 + ₹299 + ₹499 = ₹1,496 list; sold at
     ₹1,199, 19.9% off. $41.96 list; $33.99.
     The last two parts are the FREE research (no ITEMS row, so they add ₹0;
     see discounted()). They are delivered with the order for the same reason
     bundle-tools carries the free tools. Single-company research is free for
     everyone at /lead, and stays ₹0 here: the price is for the paid parts.
     History, all in place: the Playbook and the free parts were added the
     week v3 launched (adding only gives past buyers more); on 2026-11-19 a
     withdrawn study came out of it, for past buyers too, and the price went
     from ₹1,499 / $39.99 back to ₹1,199. */
  "bundle-research-v3":    { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook", "buybacks",
                                     "deck", "ttl"] },
  /* ^ RETIRED 2026-12, superseded by bundle-research-v4. Original note: 2026-11. The reading: ₹299 + ₹99 + ₹299 + ₹299 = ₹996 list; sold at
     ₹799, 19.8% off. $29.96 list; $23.99. Plus the same two free parts as
     the Library. It was ₹999 / $29.99 until a study was withdrawn from it on
     2026-11-19, in place, as above. */

  /* ---- 2026-12: the three research bundles on sale now. `gifts` are products
     that carry a price of their own everywhere else but come free inside the
     bundle: they are delivered like any part, add ₹0 to the price and the list
     price, and a cart that holds them as well is still the same bundle. The
     free research (deck, ttl) stays in `parts`, as before, because it has no
     price anywhere. ---- */
  "bundle-ultimate-v4":    { name: "The Complete Research Library",
                             parts: ["bundle", "checklist-ai", "sss-playbook", "buybacks-data",
                                     "epc-data", "td", "deck", "ttl"],
                             gifts: ["td-map", "power-map"],
                             INR: 169900, USD: 4499 },
  /* ^ ₹399 + ₹299 + ₹299 + ₹499 + ₹499 + ₹399 = ₹2,394 list; sold at ₹1,699,
     29% off. $63.94 list; $44.99. */
  "bundle-research-v4":    { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook", "buybacks",
                                     "epc", "td", "deck", "ttl"],
                             gifts: ["td-map", "power-map"],
                             INR: 129900, USD: 3599 },
  /* ^ ₹299 + ₹149 + ₹299 + ₹299 + ₹399 + ₹399 = ₹1,844 list; sold at ₹1,299,
     29.6% off. $50.94 list; $35.99. */
  "bundle-energy":         { name: "The Power Sector Bundle",
                             parts: ["bundle", "epc-data", "td", "deck", "ttl"],
                             gifts: ["td-map", "power-map"],
                             INR: 99900, USD: 2499 },
  /* ^ Everything here on Indian power. ₹399 + ₹499 + ₹399 = ₹1,297 list; sold
     at ₹999, 23% off. $31.97 list; $24.99. */
};

/* Bundles still delivered for past orders but no longer SOLD. /checkout
   refuses them; /verify, /webhook and /library still resolve them, because
   they keep their parts and their ITEMS rows. Every bundle that CHARGED for
   ttl is here: Triveni is free now. The bundles since v3 also hold ttl, but as a
   free part worth ₹0, beside the other free research. */
const RETIRED = new Set(["bundle-ttl-checklist", "bundle-book-ttl", "bundle-complete",
                         "bundle-ultimate", "bundle-research",
                         "bundle-ultimate-v2", "bundle-research-v2",
                         "bundle-ultimate-v3", "bundle-research-v3"]);

/* ---- Bundle price overrides ----------------------------------------------
   Until 2026-09 every bundle price was derived: discounted() took 10% off the
   sum of the parts and that was that. The three ADVERTISED bundles now carry
   an explicit INR/USD instead, because a flat 10% was not a big enough reason
   to buy three things at once. The four legacy bundles below them have no
   override and keep deriving exactly as they always did.

   An override is only ever allowed to be CHEAPER than the derived price. If
   it were dearer, a buyer could assemble the identical basket in the cart
   popup and pay less than the bundle card asks -- which is why canonicalId()
   further down rewrites such a cart to the bundle id, and why the assertion
   here exists to catch the mistake at load time rather than at checkout. */
for (const [bundleId, bundle] of Object.entries(BUNDLES)) {
  const derived = { INR: discounted(bundle.parts, "INR"), USD: discounted(bundle.parts, "USD") };
  ITEMS[bundleId] = {
    name: bundle.name,
    INR: bundle.INR != null ? Math.min(bundle.INR, derived.INR) : derived.INR,
    USD: bundle.USD != null ? Math.min(bundle.USD, derived.USD) : derived.USD,
  };
}

/* ---- CUSTOM BUNDLES ("mix:" ids) -----------------------------------------
   The four fixed BUNDLES above could only sell the combinations we happened to
   have thought of. A buyer who wanted the Field Guide and the AI-skill tier of
   the checklist had no way to say so, and the popup that offered them the
   nearest pre-made SKU was asking them to do our filing for us.

   So the cart popup can now name ANY combination as "mix:book+ttl". This stays
   safe for the same reason the fixed bundles were safe: the id names WHAT is
   bought, never how much it costs. The price is derived here, on the server,
   from the same table and the same formula; the browser's arithmetic is only
   ever used to show the offer, never to set it.

   MIXABLE is an explicit allow-list rather than "anything in ITEMS": it keeps
   free products and the fixed BUNDLES themselves out of a cart, so no bundle
   id can be nested inside another and componentsFor() can never recurse.

   "bundle" IS mixable. It looks like a bundle and is not one: it is an
   ordinary ITEMS row that happens to be delivered from Drive rather than R2,
   so it fans out to exactly itself. It is excluded against "book" below
   instead, because it contains it.

   ORDER MATTERS. A cart is named by joining its parts in this order, so a
   basket has one id whatever order it was clicked in. Inserting a new id is
   safe -- reordering the existing ones would rename carts already sold, and
   orphan the rows in D1 that name them. */
const MIXABLE = ["ttl", "book", "bundle", "checklist", "checklist-ai",
                 "sss-playbook", "sss-bot", "ipo-bot", "transcriber", "any2md",
                 "sss-scanner", "buybacks", "buybacks-data", "epc", "epc-data",
                 "td", "td-map", "td-both", "power-map"];
/* ^ APPENDED, never reordered -- see the paragraph above. An id withdrawn from
   sale stays here, as ttl does: carts already sold must still parse. The five
   ids from sss-playbook on are the paid AI tools; the two free tools are deliberately absent, because
   a cart line worth ₹0 would make the 10% discount arithmetic meaningless
   and there is nothing to charge for. They are given away at /lead instead. */

/* Pairs where one item contains the other. Charging for both would be selling
   the same files twice. */
const MIX_EXCLUSIVE = [["checklist", "checklist-ai"], ["book", "bundle"],
                       ["sss-playbook", "sss-bot"], ["sss-scanner", "sss-bot"],
                       ["buybacks", "buybacks-data"], ["epc", "epc-data"],
                       ["td", "td-both"], ["td-map", "td-both"]];
/* Note what is NOT here: sss-playbook alongside sss-scanner. Neither contains
   the other, so a cart holding both is a legitimate basket -- it is just a
   worse deal than the ₹499 combo, which is why the page marks the combo as
   the best value rather than leaving anyone to work it out. */

/* The parts of a "mix:" id, in MIXABLE order, or null if the id is not a
   well-formed, sane cart. Order-insensitive on the way in so that /verify
   resolves an order whatever order the parts were written in, but always
   canonical on the way out so one basket has exactly one id. */
function parseMix(id) {
  if (typeof id !== "string" || !id.startsWith("mix:")) return null;
  const raw = id.slice(4).split("+").filter(Boolean);
  if (raw.length < 2 || raw.length > MIXABLE.length) return null;
  if (new Set(raw).size !== raw.length) return null;              // no duplicates
  if (!raw.every((part) => MIXABLE.includes(part))) return null;  // nothing exotic
  for (const [a, b] of MIX_EXCLUSIVE) {
    if (raw.includes(a) && raw.includes(b)) return null;
  }
  return MIXABLE.filter((part) => raw.includes(part));
}

/* The T&D report and its map, ticked one by one, ARE the ₹499 tier. Left alone
   the formula would ask ₹489 for the pair on its own and ₹548 less 10% inside a
   bigger cart, so the same two files would have two prices. Merged, the pair is
   always the product the page sells, at the price the page shows. */
const MERGES = [{ of: ["td", "td-map"], into: "td-both" }];
function mergeTiers(parts) {
  let out = parts;
  for (const { of, into } of MERGES) {
    if (of.every((part) => out.includes(part)))
      out = out.filter((part) => !of.includes(part)).concat(into);
  }
  return MIXABLE.filter((part) => out.includes(part));
}
/* The reverse, for comparing a cart with a bundle that holds the report as a
   part and the map as a gift. */
function splitTiers(parts) {
  return parts.flatMap((part) => {
    const merge = MERGES.find((m) => m.into === part);
    return merge ? merge.of : [part];
  });
}

function mixId(parts) {
  return "mix:" + parts.join("+");
}

/* One basket, one id. A mix is rewritten into MIXABLE order; anything else is
   passed through untouched.

   Since the three advertised bundles started carrying hand-set prices, a mix
   can also BE a bundle: tick the Field Guide, the checklist and the Playbook
   and you have assembled bundle-research by hand. The formula would charge
   ₹619 for that basket and the bundle card next to it advertises ₹599, so
   without this the careful shopper is punished for doing our filing for us.
   Folding the cart into the bundle id fixes the price and, for bundle-tools,
   also hands over the two free tools the mix could never have named. */
function canonicalProductId(id) {
  const parts = parseMix(id);
  if (!parts) return id;
  const bundle = bundleMatching(parts);
  if (bundle) return bundle;
  const merged = mergeTiers(parts);
  return merged.length === 1 ? merged[0] : mixId(merged);
}

/* The advertised bundle a hand-built cart is equivalent to, or null.

   Only bundles with an explicit price override are considered. The four
   legacy bundles still derive from discounted(), so a cart of their parts
   already costs exactly what they cost -- rewriting it would put a retired
   SKU (bundle-complete) on new orders for no gain. And because the ITEMS
   loop above takes Math.min of the override and the derived price, a matched
   bundle can never be the dearer of the two. */
function bundleMatching(parts) {
  const cart = splitTiers(parts);
  for (const [bundleId, bundle] of Object.entries(BUNDLES)) {
    if (bundle.INR == null && bundle.USD == null) continue;
    // Free parts (bundle-tools carries two) are not in MIXABLE, so they can
    // never appear in a cart and must not be compared against one.
    const paid = bundle.parts.filter((part) => ITEMS[part] && !BUNDLES[part]);
    // A gift in the cart changes nothing: the bundle delivers it anyway, at ₹0.
    const gifts = bundle.gifts || [];
    const want = cart.filter((part) => !gifts.includes(part));
    if (paid.slice().sort().join("+") === want.sort().join("+")) return bundleId;
  }
  return null;
}

/* Priced by exactly the derivation the fixed bundles use above — 10% off the
   sum, floored so the discount is never a rupee less than the 10% the site
   advertises. Kept as one shared helper so the two can never drift apart. */
function discounted(parts, cur) {
  /* A part with no ITEMS row is a FREE product bundled in for goodwill --
     bundle-tools carries the two free tools, the v3 research bundles the free
     research. It contributes nothing to the price and
     everything to the delivery, so it is scored as zero here rather than being
     rejected. Every OTHER caller has already validated its parts: parseMix()
     only admits MIXABLE ids, all of which have rows. */
  const sum = parts.reduce((total, part) => total + (ITEMS[part] ? ITEMS[part][cur] : 0), 0);
  return cur === "USD"
    ? Math.floor((sum * 0.9) / 100) * 100 - 1
    : Math.floor((sum * 0.9) / 1000) * 1000 - 100;
}

/* The ITEMS row for any id a buyer can pay for, including a "mix:" cart that
   has no row of its own. Returns null for anything unknown or malformed, so
   callers keep their existing "if (!item) reject" shape. */
function resolveItem(id) {
  if (ITEMS[id]) return ITEMS[id];
  const parts = parseMix(id);
  if (!parts) return null;
  // ttl stays in MIXABLE so old carts still parse, but it has no ITEMS row
  // since it went free -- a cart naming it can be delivered, never sold.
  if (!parts.every((part) => ITEMS[part])) return null;
  return {
    name: parts.map((part) => ITEMS[part].name).join(" + "),
    INR: discounted(parts, "INR"),
    USD: discounted(parts, "USD"),
  };
}

/* The product ids a purchase actually delivers. Every non-bundle product
   delivers exactly itself, which is why the rest of the worker can treat both
   cases identically. */
export function componentsFor(id) {
  if (BUNDLES[id]) return BUNDLES[id].parts.concat(BUNDLES[id].gifts || []);
  const mixed = parseMix(id);
  if (mixed) return mixed;
  return [id];
}

/* A part this worker no longer knows at all: no price, no file, no external
   link. That is what a product withdrawn from the site becomes (its ids may
   stay in MIXABLE so old cart ids still parse), and also what a notify-only
   lead key is. */
function withdrawn(part) {
  return !ITEMS[part] && !FILES[part] && !EXTERNAL[part];
}

/* What an order still delivers today: its components minus withdrawn ones.
   A bundle or cart bought with a part that has since been withdrawn keeps
   delivering everything else it held. */
function liveParts(id) {
  return componentsFor(id).filter((part) => !withdrawn(part));
}

/* True when we can hand this product to a buyer at all — used by /library to
   decide whether minting a download link would just produce a 404. A bundle
   is deliverable only when every one of its live parts is: half a bundle is a
   support email, not a delivery. */
function isDeliverable(env, id) {
  const parts = liveParts(id);
  return parts.length > 0 && parts.every(
    (part) => !!FILES[part] || !!(EXTERNAL[part] && env[EXTERNAL[part]])
  );
}

/* Display names for products with no ITEMS row -- the free tools, which are
   never charged for but do appear in a receipt as parts of bundle-tools. Kept
   here rather than given fake ₹0 ITEMS rows, because an ITEMS row is a licence
   to charge and /checkout would happily try to raise a ₹0 Razorpay order. */
const FREE_NAMES = {
  "html-to-mp4": "HTML to MP4 Studio",
  "fin-model":   "Interactive Excel Model Generator",
  deck:          "70 Indian Power Stocks, Screened",   // "The Indian Power Sector — Free Screen" until 2026-11
  "ttl-preview": "Triveni Turbine — Dossier Preview",
  ttl:           "Triveni Turbine — Full Report Kit",
  "book-sample":      "The Indian Power Sector Field Guide — Free Sample",
  "buybacks-sample":  "Indian Buybacks Decoded — Free Sample",
  "checklist-sample": "The Master Investment Checklist — Free Sample",
  "epc-sample":       "Solar, Wind & BESS EPC Decoded — Free Sample",
  "td-sample":        "Transmission, Distribution & Transformers — Free Sample",
};

/* Free sample chapters. A sample is a taste of a paid book, not the book, so
   it is never reviewable: its downloader gets no "rate this" email from the
   cron, and cannot put stars on the paid product's page. */
const SAMPLES = new Set(["book-sample", "buybacks-sample", "checklist-sample", "epc-sample", "td-sample"]);

/* One signed link per component, named so a receipt listing seven of them is
   still readable. Single-item products come back as a one-entry array, so
   callers never branch on whether they are handling a bundle. */
async function downloadsFor(env, id, baseUrl) {
  const links = [];
  for (const part of liveParts(id)) {
    const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, part);
    links.push({
      id: part,
      name: productName(part),
      url: new URL("/download?t=" + encodeURIComponent(token), baseUrl).toString(),
    });
  }
  return links;
}

/* Content types for /download, keyed by the R2 object's extension. Serving a
   .zip as application/pdf corrupts it on some clients, so this is not
   cosmetic. */
const MIME = {
  pdf: "application/pdf",
  zip: "application/zip",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function mimeFor(key) {
  const ext = String(key).split(".").pop().toLowerCase();
  return MIME[ext] || "application/octet-stream";
}

const DOWNLOAD_TOKEN_DAYS = 365;   // how long a buyer's download link keeps working
const LIBRARY_TOKEN_MINUTES = 30;  // magic-link window for the purchase library
const REVIEW_TOKEN_DAYS = 90;      // how long a mailed "rate this" link stays live
const REVIEW_MAX_NAME = 60;
const REVIEW_MAX_BODY = 1200;
const REVIEW_FOLLOWUP_DAYS = 7;    // the cron asks this long after a purchase
const REVIEW_FOLLOWUP_CAP = 50;    // most emails one cron run may send

const ROUTES = {
  "/lead": ["POST"],
  "/checkout": ["POST"],
  "/verify": ["POST"],
  "/webhook": ["POST"],
  "/download": ["GET"],
  "/library": ["GET", "POST"],
  /* Served here since 2026-09. It used to live on worker.js, whose price table
     only ever knew "book" and "bundle" -- so a visitor outside India saw
     dollars on the Field Guide and rupees on the other ten products. Built
     from ITEMS, this one knows every product and every bundle. worker.js keeps
     its own copy for the paid blog post; nothing there changed. */
  "/pricing": ["GET"],
  "/review": ["POST"],
  "/review/confirm": ["GET"],
  "/reviews": ["GET"],
  "/reviews/summary": ["GET"],
  "/admin/reviews": ["GET", "POST"],
  /* Added 2026-11 for the site's contact form (/contact and /hire). Mails
     Ganesh through the same Brevo account; see handleContact. */
  "/contact": ["POST"],
};

/* ALLOWED_ORIGIN may be one origin or a comma-separated list
   ("https://iamgani.com,https://www.iamgani.com,http://localhost:8123").
   CORS only lets a server name ONE origin per response, so with a list the
   request's own Origin is echoed back when it is on the list, and the first
   entry is sent otherwise (which the browser then refuses, as it should).
   Unset still means "*". */
function allowOrigin(request, env) {
  const raw = String(env.ALLOWED_ORIGIN || "").trim();
  if (!raw) return "*";
  const list = raw.split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  const origin = (request.headers.get("Origin") || "").replace(/\/+$/, "");
  return list.includes(origin) ? origin : list[0];
}

export default {
  async fetch(request, env, ctx) {
    const cors = {
      "Access-Control-Allow-Origin": allowOrigin(request, env),
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Razorpay-Signature",
    };
    if (env.ALLOWED_ORIGIN) cors.Vary = "Origin";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    // ---- health check (open in a browser to confirm it's deployed) ----
    // Outside the try/catch, same as worker.js: a health check should never
    // be able to fail because of a bug three routes away.
    if (request.method === "GET" && path === "/") {
      return json({ ok: true }, 200, cors);
    }

    // Everything below can fail, and every failure still has to come back
    // with CORS headers and without leaking secrets, so it all lives inside
    // one try/catch rather than leaving any route free to throw an
    // uncaught, header-less, secret-shaped error.
    try {
      const allowed = ROUTES[path];
      if (!allowed) return json({ ok: false, error: "Not found" }, 404, cors);
      if (!allowed.includes(request.method)) return json({ ok: false, error: "Method not allowed" }, 405, cors);

      if (path === "/lead") return await handleLead(request, env, ctx, cors);
      if (path === "/checkout") return await handleCheckout(request, env, cors);
      if (path === "/verify") return await handleVerify(request, env, ctx, cors, url);
      if (path === "/webhook") return await handleWebhook(request, env, ctx, cors);
      if (path === "/download") return await handleDownload(env, cors, url);
      if (path === "/library" && request.method === "POST") return await handleLibraryPost(request, env, ctx, cors, url);
      if (path === "/library" && request.method === "GET") return await handleLibraryGet(env, cors, url);
      if (path === "/pricing") return handlePricing(request, cors);
      if (path === "/review") return await handleReviewPost(request, env, ctx, cors, url);
      if (path === "/review/confirm") return await handleReviewConfirm(env, cors, url);
      if (path === "/reviews") return await handleReviewsGet(env, cors, url);
      if (path === "/reviews/summary") return await handleReviewSummary(env, cors);
      if (path === "/admin/reviews") return await handleAdminReviews(request, env, cors, url);
      if (path === "/contact") return await handleContact(request, env, cors);

      return json({ ok: false, error: "Not found" }, 404, cors);
    } catch (err) {
      return json({ ok: false, error: "Server error", detail: scrub(err, env) }, 500, cors);
    }
  },

  /* Daily cron (dashboard → Settings → Triggers → "0 4 * * *").

     Reviews only exist if you ask for them, and the receipt is the wrong
     moment to ask — nobody has read anything yet. So a week after each order
     this sends exactly one "how was it?" email, and sets review_asked so it
     can never send a second. The window is deliberately a day wide rather
     than "older than 7 days": a missed run should skip a day's buyers, not
     wake up and mail every customer you have ever had.

     Capped per run, and every failure is swallowed per-order — one bad
     address must not stop the other forty-nine. */
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    const now = Date.now();
    const newest = now - REVIEW_FOLLOWUP_DAYS * 86400000;
    const oldest = newest - 86400000;

    const res = await env.DB.prepare(
      "SELECT id, email, product FROM orders " +
        "WHERE status = 'paid' AND review_asked = 0 AND paid_at BETWEEN ? AND ? " +
        "ORDER BY paid_at ASC LIMIT ?"
    )
      .bind(oldest, newest, REVIEW_FOLLOWUP_CAP)
      .all();

    for (const order of (res && res.results) || []) {
      const product = componentsFor(order.product).find(isReviewable);
      try {
        // Someone who already reviewed off the receipt link should not then be
        // asked to review the same thing a week later.
        const already = product
          ? await env.DB.prepare("SELECT id FROM reviews WHERE email = ? AND product = ?")
              .bind(order.email, product)
              .first()
          : true;
        if (!already) {
          // WORKER_URL, not SITE_URL: /review/confirm is a route on THIS
          // worker. Every other caller has a real request to take its origin
          // from; a cron has none, so it has to be told.
          await sendReviewInvite(env, ctx, workerOrigin(env), order.email, product, false);
        }
      } catch (e) {
        // fall through — marking it asked below is still the right outcome,
        // since a retry loop on a broken address helps nobody
      }
      await env.DB.prepare("UPDATE orders SET review_asked = 1 WHERE id = ?").bind(order.id).run();
    }
  },
};

/* ---------------------------------------------------------------------------
   Route handlers
--------------------------------------------------------------------------- */

async function handleLead(request, env, ctx, cors) {
  const body = await safeJson(request);
  const email = normalizeEmail(body.email);
  const product = String(body.product || "").trim();
  const consent = !!body.consent;

  if (!isValidEmail(email)) return json({ ok: false, error: "Valid email required" }, 400, cors);
  if (!product) return json({ ok: false, error: "Product required" }, 400, cors);

  /* Free things only. This used to mint a download for ANY product with a
     FILES row, paid ones included -- a hand-written POST naming "book" got the
     ₹299 Field Guide for nothing. A "mix:" id was worse: it was recorded as a
     free order, and /library would then have honoured it part by part. An
     ITEMS row is a price, so anything carrying one is refused here, before a
     row is written. (Found 2026-11; no page on the site ever sent one.) */
  if (ITEMS[product] || BUNDLES[product] || product.startsWith("mix:") ||
      (MIXABLE.includes(product) && !FILES[product]))
    return json({ ok: false, error: "Not a free download" }, 400, cors);

  /* Past LEAD_PER_HOUR from one IP, the visitor still gets the file (the
     page opens the url this returns), but nothing is mailed and nothing is
     stored. That keeps the design rule -- nothing stands between a person
     and a free download -- while making this route useless for flooding an
     inbox or filling the customers table. */
  if (await overLimit(env, request, "lead", LEAD_PER_HOUR)) {
    if (!FILES[product]) return json({ ok: true, notify: true }, 200, cors);
    const t = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, product);
    return json({ ok: true, url: new URL("/download?t=" + encodeURIComponent(t), request.url).toString() }, 200, cors);
  }

  // A D1 hiccup must not cost a visitor their free download (design rule:
  // "mail failure must never cost a download" extends to storage failure
  // for free items too) — so the write is best-effort here. This part is
  // identical for BOTH branches below: a lead is a lead, whether or not
  // there happens to be a file behind it yet.
  try {
    await upsertCustomer(env, { email, phone: null, consent, source: "lead" });
    await insertOrder(env, {
      id: newOrderId(),
      email,
      product,
      kind: "free",
      amount: 0,
      currency: "INR",
      status: "paid",
      rzp_order_id: null,
      rzp_payment_id: null,
      created: Date.now(),
      paid_at: Date.now(),
    });
  } catch (e) {
    // swallow — the signed download URL (or notify confirmation) below is
    // what actually matters
  }

  // Not every product key here has a file behind it. "notify-single-company"
  // (and any future notify-only key) exists purely to capture interest in a
  // product that doesn't exist yet — there's nothing in FILES to hand out,
  // so there's no download token or URL to mint. The two outcomes have
  // deliberately different response shapes so the frontend can't mistake one
  // for the other:
  //   FILES[product] exists      -> { ok: true, url }         (download ready)
  //   FILES[product] is missing  -> { ok: true, notify: true } (no url field)
  if (!FILES[product]) {
    await maybeSendEmail(env, ctx, {
      to: email,
      subject: "You're on the list",
      html: notifyEmailHtml(),
    });
    return json({ ok: true, notify: true }, 200, cors);
  }

  const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, product);
  const downloadUrl = new URL("/download?t=" + encodeURIComponent(token), request.url).toString();

  await maybeSendEmail(env, ctx, {
    to: email,
    subject: "Your download is ready",
    html: leadEmailHtml(downloadUrl),
  });

  return json({ ok: true, url: downloadUrl }, 200, cors);
}

async function handleCheckout(request, env, cors) {
  const body = await safeJson(request);
  const email = normalizeEmail(body.email);
  const phone = String(body.phone || "").trim();
  const rawProduct = String(body.product || "").trim();

  if (!isValidEmail(email)) return json({ ok: false, error: "Valid email required" }, 400, cors);
  if (!phone) return json({ ok: false, error: "Phone required" }, 400, cors);

  /* A "mix:" cart has no ITEMS row of its own; resolveItem derives one, and
     returns null for anything malformed so a hand-typed id cannot invent a
     product or a price. Canonicalising first means one basket always produces
     one id, whatever order the buyer clicked things in. */
  const product = canonicalProductId(rawProduct);
  if (RETIRED.has(product)) return json({ ok: false, error: "No longer sold" }, 400, cors);
  const item = resolveItem(product);
  if (!item) return json({ ok: false, error: "Unknown item" }, 400, cors);

  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET)
    return json({ ok: false, error: "Server not configured (missing Razorpay keys)" }, 503, cors);

  const country = (request.cf && request.cf.country) || "";
  const currency = normaliseCurrency(body.currency) || currencyFor(country);
  const amount = item[currency];

  const auth = "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
  const r = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    // These notes are written by US and read back in /verify — the browser
    // cannot use them to claim a cheaper or different item than it paid for.
    // The email rides along so that /webhook can rebuild the order row if the
    // D1 write below fails; see markPaidIdempotent.
    body: JSON.stringify({ amount, currency, notes: { kind: "product", id: product, email } }),
  });
  const order = await r.json();
  if (!order || !order.id) return json({ ok: false, error: "Could not create order", detail: order }, 502, cors);

  /* Best-effort, exactly like /lead. A D1 outage must not stop someone paying:
     the Razorpay order already exists, and if we threw here the buyer would be
     left holding a live order we never recorded, with /webhook later finding
     nothing to update and sending no email. Losing the row is recoverable —
     markPaidIdempotent heals it from the notes above. Losing the sale is not. */
  try {
    await upsertCustomer(env, { email, phone, consent: false, source: "checkout" });
    await insertOrder(env, {
      id: newOrderId(),
      email,
      product,
      kind: "product",
      amount,
      currency,
      status: "created",
      rzp_order_id: order.id,
      rzp_payment_id: null,
      created: Date.now(),
      paid_at: null,
    });
  } catch (_) {
    /* swallowed on purpose — see above */
  }

  return json({ ok: true, orderId: order.id, keyId: env.RAZORPAY_KEY_ID, amount, currency }, 200, cors);
}

/* /verify never trusts the client for WHAT was bought or HOW MUCH was paid.
   A client could resend a genuine signature for a cheap order alongside a
   body claiming the expensive product — the signature only proves the
   payment is real, not what it was for. So after the signature check, this
   re-fetches the order from Razorpay's own API using only the order id (which
   carries no authority on its own) and reads notes.kind / notes.id — written
   by US at /checkout time — plus the order's own amount, and compares those
   against the server-side ITEMS table before marking anything paid. This is
   the same fix documented in the 2026-07-28 geo-pricing design spec. */
async function handleVerify(request, env, ctx, cors, url) {
  const body = await safeJson(request);
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
    return json({ ok: false, error: "Missing payment fields" }, 400, cors);

  const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, razorpay_order_id + "|" + razorpay_payment_id);
  if (!timingSafeEqual(expected, razorpay_signature))
    return json({ ok: false, error: "Signature mismatch — payment not verified" }, 400, cors);

  const auth = "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
  const orderRes = await fetch(
    "https://api.razorpay.com/v1/orders/" + encodeURIComponent(razorpay_order_id),
    { headers: { Authorization: auth } }
  );
  const order = await orderRes.json();
  if (!order || !order.id) return json({ ok: false, error: "Could not confirm the order" }, 502, cors);

  const id = (order.notes && order.notes.id) || "";
  const item = resolveItem(id);
  if (!item) return json({ ok: false, error: "Order is not for a known item" }, 400, cors);

  if (Number(order.amount) !== Number(item[order.currency]))
    return json({ ok: false, error: "Amount does not match this item" }, 400, cors);

  const result = await markPaidIdempotent(env, {
    rzp_order_id: razorpay_order_id,
    rzp_payment_id: razorpay_payment_id,
    paidAt: Date.now(),
    // Everything here came back from Razorpay after a signature check, not
    // from the browser, so it is safe to rebuild a lost order row from it.
    fallback: {
      email: (order.notes && order.notes.email) || "",
      product: id,
      amount: Number(order.amount),
      currency: order.currency,
    },
  });
  if (!result.order) return json({ ok: false, error: "Order not found" }, 404, cors);

  const downloads = await downloadsFor(env, id, url);

  // Whichever of /verify or /webhook gets here FIRST sends the receipt; the
  // second call is a no-op that still returns the same 200 + url.
  if (result.firstTime) {
    // Same SITE_URL-not-worker-origin, /my-library-not-/library fix as the
    // magic-link email above (see handleLibraryPost) -- the receipt is the
    // one email every paying buyer definitely gets, so it's also the best
    // place to point them at recovery if they ever lose this link.
    const libraryUrl = new URL("/my-library", env.SITE_URL || url).toString();
    await maybeSendEmail(env, ctx, {
      to: result.order.email,
      subject: "Your purchase: " + item.name,
      html: receiptEmailHtml(
        item.name,
        downloads,
        libraryUrl,
        await reviewLinkFor(env, url, result.order.email, id)
      ),
    });
  }

  // `url` stays the first link so nothing that predates bundles has to change;
  // `downloads` is what a bundle-aware caller renders.
  return json({ ok: true, url: downloads[0].url, downloads }, 200, cors);
}

/* Razorpay calls this one server-to-server, independent of the buyer's
   browser — it is what survives a closed tab between payment and /verify.
   The payload's integrity is already proven by the HMAC signature over the
   raw body (Razorpay's own secret, never sent to a browser), so unlike
   /verify there is no need to re-fetch the order — the signed body IS the
   authority here. Must answer fast: Razorpay retries on anything but 200. */
async function handleWebhook(request, env, ctx, cors) {
  const raw = await request.text();
  const signature = request.headers.get("X-Razorpay-Signature") || "";

  if (!env.RAZORPAY_WEBHOOK_SECRET) return json({ ok: false, error: "Webhook not configured" }, 503, cors);

  const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!timingSafeEqual(expected, signature))
    return json({ ok: false, error: "Invalid signature" }, 400, cors);

  let body;
  try {
    body = JSON.parse(raw);
  } catch (e) {
    return json({ ok: false, error: "Bad payload" }, 400, cors);
  }

  // Ignore events we don't act on, but still answer 200 so Razorpay doesn't
  // keep retrying something we were never going to do anything with.
  if (body.event !== "payment.captured") return json({ ok: true }, 200, cors);

  const payment = ((body.payload || {}).payment || {}).entity || {};
  const rzp_order_id = payment.order_id;
  const rzp_payment_id = payment.id;
  if (!rzp_order_id || !rzp_payment_id) return json({ ok: true }, 200, cors);

  /* Razorpay copies the order's notes onto the payment entity, so the signed
     webhook body carries everything needed to rebuild an order row that
     /checkout failed to write. payment.email is Razorpay's own record of who
     paid and is the better source when notes.email is absent. */
  const notes = payment.notes || {};
  const result = await markPaidIdempotent(env, {
    rzp_order_id,
    rzp_payment_id,
    paidAt: Date.now(),
    fallback: {
      email: normalizeEmail(notes.email || payment.email || ""),
      product: String(notes.id || ""),
      amount: Number(payment.amount),
      currency: payment.currency,
    },
  });

  if (result.order && result.firstTime) {
    const item = resolveItem(result.order.product);
    const downloads = await downloadsFor(env, result.order.product, request.url);
    const libraryUrl = new URL("/my-library", env.SITE_URL || request.url).toString();
    await maybeSendEmail(env, ctx, {
      to: result.order.email,
      subject: "Your purchase: " + (item ? item.name : result.order.product),
      html: receiptEmailHtml(
        item ? item.name : result.order.product,
        downloads,
        libraryUrl,
        await reviewLinkFor(env, request.url, result.order.email, result.order.product)
      ),
    });
  }

  return json({ ok: true }, 200, cors);
}

async function handleDownload(env, cors, url) {
  const token = url.searchParams.get("t") || "";
  const claim = await readToken(env.RAZORPAY_KEY_SECRET, token);
  if (!claim || !claim.id) return json({ ok: false, error: "This download link is invalid or has expired." }, 403, cors);

  // Externally-hosted items (see EXTERNAL) redirect once the token checks out.
  const externalVar = EXTERNAL[claim.id];
  if (externalVar && env[externalVar]) {
    return new Response(null, { status: 302, headers: { Location: env[externalVar], ...cors } });
  }

  const key = FILES[claim.id];
  if (!key) return json({ ok: false, error: "That item is not available." }, 404, cors);

  const obj = await env.FILES.get(key);
  if (!obj) return json({ ok: false, error: "That item is not available." }, 404, cors);

  return new Response(obj.body, {
    headers: {
      "Content-Type": mimeFor(key),
      "Content-Disposition": 'attachment; filename="' + key + '"',
      "Cache-Control": "private, no-store",
      ...cors,
    },
  });
}

/* Always returns the same {ok:true} shape and status whether or not `email`
   has ever placed an order — an attacker probing for real customer emails
   must not be able to tell the difference from the response alone. */
async function handleLibraryPost(request, env, ctx, cors, url) {
  const body = await safeJson(request);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return json({ ok: false, error: "Valid email required" }, 400, cors);

  /* Over either limit: the same {ok:true}, and nothing is sent. A 429 would
     leak nothing about who is a customer, but the silent answer also gives a
     script nothing to tune against. A real person who asks a fourth time in
     an hour already has three links in their inbox. Both counters are always
     read, so one cannot be used to spend the other. */
  const perIp = await overLimit(env, request, "library", LIBRARY_PER_HOUR);
  const perEmail = await overLimit(env, request, "library-email", LIBRARY_PER_EMAIL_HOUR, email);
  if (perIp || perEmail) return json({ ok: true }, 200, cors);

  try {
    await upsertCustomer(env, { email, phone: null, consent: false, source: "library" });
  } catch (e) {
    // non-fatal — the magic link below is what the visitor actually needs
  }

  const token = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, email);
  // Must resolve on the SITE's origin (env.SITE_URL), not this worker's own
  // request origin -- otherwise the emailed link hits this worker's own
  // GET /library JSON route directly instead of the Website/library.html
  // page, and the visitor sees raw JSON. Must also use the pretty path
  // "/my-library" (see Website/_redirects), not "/library" -- that path IS
  // this worker's own route and would recreate the same bug one level down.
  const libraryUrl = new URL("/my-library?t=" + encodeURIComponent(token), env.SITE_URL || url).toString();

  await maybeSendEmail(env, ctx, {
    to: email,
    subject: "Your purchase library link",
    html: magicLinkEmailHtml(libraryUrl),
  });

  return json({ ok: true }, 200, cors);
}

async function handleLibraryGet(env, cors, url) {
  const token = url.searchParams.get("t") || "";
  const claim = await readToken(env.RAZORPAY_KEY_SECRET, token);
  // scope:"review" tokens live for 90 days and travel in marketing email. They
  // prove an address, not an entitlement, so they must never open the library.
  if (!claim || !claim.email || claim.scope === "review")
    return json({ ok: false, error: "This link is invalid or has expired." }, 403, cors);

  /* An order shows only while it still holds something. One for a product
     withdrawn from the site (paid or free), or a notify-only signup, has no
     live parts left, so it is left out rather than shown as a dead row asking
     them to email for it. A bundle or cart that held a withdrawn part still
     shows, delivering the rest, and a cart is renamed to what it still holds. */
  const rows = (await ordersForEmail(env, claim.email)).filter(
    (o) => liveParts(o.product).length > 0
  );
  const orders = await Promise.all(
    rows.map(async (o) => {
      const live = liveParts(o.product);
      const shrunk = parseMix(o.product) && live.length < componentsFor(o.product).length;
      const entry = {
        id: o.id,
        product: shrunk ? (live.length === 1 ? live[0] : mixId(live)) : o.product,
        amount: o.amount,
        currency: o.currency,
        paid_at: o.paid_at,
      };
      // Only mint a download link for products we can actually deliver -- an
      // R2 object, or an external URL (see FILES and EXTERNAL near the top of
      // this file). A retired product whose file is gone must omit downloadUrl
      // entirely rather than hand back a link that 404s at /download; the
      // frontend's mailto fallback then kicks in.
      if (isDeliverable(env, o.product)) {
        const links = await downloadsFor(env, o.product, url);
        // downloadUrl remains the single primary link every existing caller
        // (library.html, the tests) already reads; downloads carries the rest
        // of a bundle's files alongside it.
        entry.downloadUrl = links[0].url;
        entry.downloads = links;
      }
      return entry;
    })
  );

  return json({ ok: true, orders }, 200, cors);
}

/* ---------------------------------------------------------------------------
   Pricing

   The website asks one question on load — "which currency am I looking at?" —
   and gets back every price already formatted, so no arithmetic crosses the
   wire. This used to be answered by worker.js, whose table knew two products
   out of twelve; built from ITEMS it now knows all of them plus every bundle.
--------------------------------------------------------------------------- */

function handlePricing(request, cors) {
  const country =
    (request.cf && request.cf.country) || request.headers.get("cf-ipcountry") || "";
  const products = {};
  for (const [id, item] of Object.entries(ITEMS)) {
    products[id] = { name: item.name, INR: money("INR", item.INR), USD: money("USD", item.USD) };
  }
  // no-store: geo-dependent, and a cached answer would show one visitor the
  // other's currency. Same reasoning as worker.js's own /pricing.
  return json({ country, currency: currencyFor(country), products, posts: {} }, 200, cors, {
    "Cache-Control": "no-store",
  });
}

/* ---------------------------------------------------------------------------
   Reviews

   Only people who own a thing may rate it, which is what makes the stars worth
   printing. Ownership is read from the orders table — the same rows that drive
   the purchase library — so there is no separate notion of a customer to keep
   in step, and a bundle buyer is automatically entitled to review each of the
   parts the bundle actually delivered.
--------------------------------------------------------------------------- */

/* Reviewable = a real thing someone received. Bundles are excluded because a
   bundle's rating is its components' ratings, and so are the notify-only lead
   keys ("notify-single-company"), which have neither a price nor a file — an
   order row for one records interest, not a delivery. */
export function isReviewable(id) {
  if (!id || BUNDLES[id] || String(id).startsWith("mix:")) return false;
  if (SAMPLES.has(id)) return false;
  return !!ITEMS[id] || !!FILES[id];
}

function productName(id) {
  return (ITEMS[id] && ITEMS[id].name) || FREE_NAMES[id] || id;
}

/* Everything this address may review, mapped to how it was acquired. A paid
   order outranks a free one for the same product, so somebody who took the
   dossier preview and later bought the kit is tagged "buyer", not "download". */
async function reviewableFor(env, email) {
  const rows = await ordersForEmail(env, email);
  const out = new Map();
  for (const row of rows) {
    const kind = row.kind === "free" ? "download" : "buyer";
    for (const part of componentsFor(row.product)) {
      if (!isReviewable(part)) continue;
      if (out.get(part) !== "buyer") out.set(part, kind);
    }
  }
  return out;
}

function newReviewId() {
  return "rev_" + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
}

async function handleReviewPost(request, env, ctx, cors, url) {
  const body = await safeJson(request);
  const product = String(body.product || "").trim();
  const rating = Math.trunc(Number(body.rating));
  const name = String(body.name || "").trim().slice(0, REVIEW_MAX_NAME);
  const text = String(body.body || "").trim().slice(0, REVIEW_MAX_BODY);

  if (!isReviewable(product)) return json({ ok: false, error: "Unknown product" }, 400, cors);
  if (!(rating >= 1 && rating <= 5))
    return json({ ok: false, error: "Choose a rating from 1 to 5 stars" }, 400, cors);
  if (!name) return json({ ok: false, error: "Please add the name to show with your review" }, 400, cors);

  /* Two ways in, and since 2026-09-15 both publish on the spot.

     A token — from a review email, or from the library page the visitor
     already opened with one — proves the address outright. A typed email
     proves only that the person knows an address that bought something, which
     is weaker. It used to be held back behind a confirmation email, and that
     was the right call on paper and the wrong one in practice: it made leaving
     a review a five-step errand across two devices (type it, go to your inbox,
     click, come back, type it AGAIN, send), and almost nobody finishes that.
     A review section with no reviews in it protects nothing.

     What guards the weaker path instead: the address still has to match a real
     paid or free order, so this is not open to the internet; every review can
     be taken down or deleted from /admin/reviews; and an edit replaces the
     row rather than adding one, so the worst case is noise on one product
     from somebody who already knew a customer's email address. */
  const claim = body.t ? await readToken(env.RAZORPAY_KEY_SECRET, String(body.t)) : null;
  const verified = !!(claim && claim.email);
  const email = normalizeEmail(verified ? claim.email : body.email);
  if (!isValidEmail(email)) return json({ ok: false, error: "Valid email required" }, 400, cors);

  /* Counted before the ownership lookup: "no purchase found under that
     email" is an answer to "is this address a customer?", so it must not be
     askable more than REVIEW_PER_HOUR times an hour from one place. */
  if (await overLimit(env, request, "review", REVIEW_PER_HOUR))
    return json({ ok: false, error: "That's a lot of reviews from here in an hour. Please try again later." }, 429, cors);

  const owned = await reviewableFor(env, email);
  if (!owned.has(product))
    return json(
      { ok: false, error: "No purchase found under that email address. Reviews are open to buyers only." },
      403,
      cors
    );

  const existing = await env.DB.prepare("SELECT * FROM reviews WHERE email = ? AND product = ?")
    .bind(email, product)
    .first();

  /* Posting again with the same address REPLACES what is there — that is how
     somebody changes their mind, or fixes the rating they mis-tapped. One row
     per person per product either way, enforced by idx_reviews_one_per.

     The one thing a resubmission cannot do is revive a review an admin has
     hidden. Otherwise the Hide button would last exactly as long as it took
     its author to press Post again, and there would be no way to deal with an
     abusive review at all. To let somebody start over after a hide, DELETE the
     row in /admin/reviews rather than hiding it. */
  const now = Date.now();
  const wasHidden = !!existing && existing.status === "hidden";
  const status = wasHidden ? "hidden" : "published";
  if (existing) {
    await env.DB.prepare(
      "UPDATE reviews SET name = ?, rating = ?, body = ?, kind = ?, status = ?, created = ? WHERE id = ?"
    )
      .bind(name, rating, text || null, owned.get(product), status, now, existing.id)
      .run();
  } else {
    await env.DB.prepare(
      "INSERT INTO reviews (id, product, email, name, rating, body, kind, status, featured, created) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)"
    )
      .bind(newReviewId(), product, email, name, rating, text || null, owned.get(product), status, now)
      .run();
  }

  if (wasHidden) {
    return json(
      { ok: true, published: false, updated: true,
        message: "Saved — but this review is currently held back from the site." },
      200,
      cors
    );
  }
  return json({ ok: true, published: true, updated: !!existing }, 200, cors);
}

/* A signed "rate this" link for one person and one product, or "" when there
   is nothing to rate. One builder for all three senders — the receipt, the
   confirm step and the weekly cron — so the 90-day scope can never be
   accidentally left off one of them.

   Given a bundle or a mix, it points at the first component worth reviewing:
   a receipt for seven files should not carry seven separate asks. */
async function reviewLinkFor(env, baseUrl, email, orderProduct) {
  if (!env.RAZORPAY_KEY_SECRET) return "";
  const product = componentsFor(orderProduct).find(isReviewable);
  if (!product) return "";
  const token = await mintReviewToken(env.RAZORPAY_KEY_SECRET, email);
  const target = new URL("/review/confirm", baseUrl);
  target.searchParams.set("t", token);
  target.searchParams.set("p", product);
  return target.toString();
}

/* Mails that link. `confirming` distinguishes the second step of a review
   typed into the site from the cold ask a week after purchase. */
async function sendReviewInvite(env, ctx, url, email, product, confirming) {
  const link = await reviewLinkFor(env, url, email, product);
  if (!link) return;
  await maybeSendEmail(env, ctx, {
    to: email,
    subject: confirming ? "Confirm your review" : "How was " + productName(product) + "?",
    html: reviewInviteEmailHtml(link, productName(product), !!confirming),
  });
}

/* Clicking the emailed link. Publishes a pending review if there is one;
   otherwise hands the visitor to the product page with a live token in the URL
   so the form there can submit straight through without a second round trip. */
async function handleReviewConfirm(env, cors, url) {
  const claim = await readToken(env.RAZORPAY_KEY_SECRET, url.searchParams.get("t") || "");
  const product = String(url.searchParams.get("p") || "").trim();
  if (!claim || !claim.email || !isReviewable(product))
    return json({ ok: false, error: "This link is invalid or has expired." }, 403, cors);

  const email = normalizeEmail(claim.email);
  // 'hidden' is deliberately not revivable here — un-hiding is the admin's
  // decision, not the reviewer's.
  await env.DB.prepare(
    "UPDATE reviews SET status = 'published' WHERE email = ? AND product = ? AND status = 'pending'"
  )
    .bind(email, product)
    .run();

  const site = (env.SITE_URL || url.origin).replace(/\/+$/, "");
  const back = site + "/" + (REVIEW_PAGES[product] || "products.html") +
    "?review=" + encodeURIComponent(product) + "&t=" + encodeURIComponent(url.searchParams.get("t") || "");
  return new Response(null, { status: 302, headers: { ...cors, Location: back } });
}

/* Which page on the site shows a given product's reviews. Used only to send a
   confirming reviewer somewhere sensible; an id missing from here lands on the
   products page, which is the wrong page but never a broken one.

   These are paths, and they are NOT all the same shape on purpose: the short
   ones each have a 200 rewrite in Website/_redirects, and the two ending
   .html do not. Writing /field-guide here would work only for as long as
   Netlify's "pretty URLs" default stays on, and a 404 at the end of a review
   link is the one place the whole flow cannot afford one. */
const REVIEW_PAGES = {
  book: "field-guide.html",
  bundle: "field-guide.html",
  ttl: "ttl",
  "ttl-preview": "ttl",
  checklist: "checklist",
  "checklist-ai": "checklist",
  "sss-playbook": "special-situations",
  "sss-scanner": "special-situations",
  "sss-bot": "special-situations",
  "ipo-bot": "ipo-bot",
  transcriber: "transcriber",
  any2md: "markdown-converter",
  "html-to-mp4": "html-to-mp4",
  "fin-model": "fin-model",
  buybacks: "indian-buybacks",
  "buybacks-data": "indian-buybacks",
  epc: "renewable-epc",
  "epc-data": "renewable-epc",
  td: "transmission-distribution",
  "td-map": "transmission-distribution",
  "td-both": "transmission-distribution",
  "power-map": "power-sector-map",
  deck: "deck",
};

/* Published reviews for one product, newest first. Public, so it returns a
   display name and never an email address. */
async function handleReviewsGet(env, cors, url) {
  const product = String(url.searchParams.get("product") || "").trim();
  if (!isReviewable(product)) return json({ ok: false, error: "Unknown product" }, 400, cors);

  const res = await env.DB.prepare(
    "SELECT id, name, rating, body, kind, featured, created FROM reviews " +
      "WHERE product = ? AND status = 'published' ORDER BY featured DESC, created DESC"
  )
    .bind(product)
    .all();
  const reviews = ((res && res.results) || []).map((r) => ({
    id: r.id,
    name: r.name,
    rating: r.rating,
    body: r.body || "",
    verified: r.kind === "buyer",
    featured: !!r.featured,
    created: r.created,
  }));

  return json({ ok: true, product, reviews }, 200, cors, {
    "Cache-Control": "public, max-age=300",
  });
}

/* One call that paints the whole catalogue: average, review count, owner count
   and the single best review per product. The card grid would otherwise make
   twelve requests to draw one screen.

   Both queries read every row rather than aggregating in SQL, because a bundle
   order has to be fanned out through componentsFor() before it can be counted
   against anything — and SQLite cannot do that. The orders table is small and
   the response is cached for five minutes at the edge; if it ever stops being
   small, this is the thing to replace with a rollup table. */
const EMPTY_SET = new Set();

async function handleReviewSummary(env, cors) {
  /* Two counts, not one, and the difference is the whole point.

     `buyers` is people who paid. `owners` is everybody who received the thing,
     free downloads included. They used to be one pooled number labelled
     "readers" on the site, which was true but vague; the site now prints
     "N buyers" on a product and "N downloads" on a free one, and each of those
     words has to be literally true where it appears. One falsifiable number
     makes every other number on the page worth doubting, so the label and the
     figure behind it are chosen together -- do not relabel one without the
     other. `kind` is 'product' for a sale and 'free' for a lead magnet. */
  const owners = new Map();   // product -> Set(email), everyone who received it
  const buyers = new Map();   // product -> Set(email), only those who paid
  const orderRows = await env.DB.prepare(
    "SELECT email, product, kind FROM orders WHERE status = 'paid'"
  ).all();
  for (const row of (orderRows && orderRows.results) || []) {
    for (const part of componentsFor(row.product)) {
      if (!isReviewable(part)) continue;
      if (!owners.has(part)) owners.set(part, new Set());
      owners.get(part).add(row.email);
      if (row.kind === "product") {
        if (!buyers.has(part)) buyers.set(part, new Set());
        buyers.get(part).add(row.email);
      }
    }
  }

  const reviewRows = await env.DB.prepare(
    "SELECT product, name, rating, body, kind, featured, created FROM reviews WHERE status = 'published'"
  ).all();

  const out = {};
  for (const part of owners.keys()) {
    out[part] = {
      avg: 0,
      count: 0,
      owners: owners.get(part).size,
      buyers: (buyers.get(part) || EMPTY_SET).size,
      best: null,
    };
  }

  for (const r of (reviewRows && reviewRows.results) || []) {
    const row = out[r.product] ||
      (out[r.product] = { avg: 0, count: 0, owners: 0, buyers: 0, best: null });
    row.count += 1;
    row.avg += r.rating;
    const candidate = {
      name: r.name,
      rating: r.rating,
      body: r.body || "",
      verified: r.kind === "buyer",
      featured: !!r.featured,
      created: r.created,
    };
    if (isBetterReview(candidate, row.best)) row.best = candidate;
  }
  for (const key of Object.keys(out)) {
    out[key].avg = out[key].count ? Math.round((out[key].avg / out[key].count) * 10) / 10 : 0;
  }

  return json({ ok: true, products: out }, 200, cors, { "Cache-Control": "public, max-age=300" });
}

/* "Best" means: one you pinned, then the highest rating, then the one that
   actually says something, then the most recent. Length is a proxy for effort,
   not for quality, but it beats showing a five-star review that reads "good". */
function isBetterReview(a, b) {
  if (!b) return true;
  if (!!a.featured !== !!b.featured) return a.featured;
  if (a.rating !== b.rating) return a.rating > b.rating;
  if (a.body.length !== b.body.length) return a.body.length > b.body.length;
  return a.created > b.created;
}

/* The moderation escape hatch. Reviews publish on the spot, so this is how an
   abusive or spam one comes down — and it can hide, pin or delete, but never
   reword. Editing someone else's review into something nicer is exactly the
   thing that makes a review section worthless.

   Hide vs Delete, because they are not the same tool:
     Hide    takes it off the site and KEEPS it. The author cannot bring it
             back by posting again, so this is the one for an abusive review.
     Delete  removes the row entirely, which frees that person to write a
             fresh one. This is the one for a mis-tap — a friend who meant
             five stars and hit one.

   Every action is a POST from a button, not a link. A browser or a mail client
   is allowed to fetch a link it sees just to see what is there, and a Delete
   that fires because something prefetched it is unrecoverable. */
async function handleAdminReviews(request, env, cors, url) {
  const post = request.method === "POST"
    ? new URLSearchParams(await request.text())
    : new URLSearchParams();

  /* Trimmed on both sides. A secret pasted into the Cloudflare box carries a
     trailing newline far more often than anyone would believe, and a password
     typed into a form on a phone picks up a leading space from the keyboard.
     Neither is a different password to the person typing it, and a byte
     comparison disagreeing about a character nobody can see is
     indistinguishable from "the page is broken". */
  const key = String(
    post.get("key") || url.searchParams.get("key") || readCookie(request, "rvadmin") || ""
  ).trim();
  const real = String(env.ADMIN_KEY || "").trim();

  /* A missing ADMIN_KEY and a wrong one used to be the same blank 404, which
     is airtight and unhelpable: the owner typing a key they know is right gets
     the same nothing as a stranger, with no way to tell the secret was simply
     never added to the worker. */
  if (!real) {
    return new Response(
      "ADMIN_KEY is not set on this worker, so there is no key that would open this page." + "\n\n" +
        "Cloudflare dashboard -> Workers & Pages -> shop-worker -> Settings ->" + "\n" +
        "Variables and Secrets -> Add -> type Secret, name ADMIN_KEY, value" + "\n" +
        "whatever password you want. Deploy, then reload this page." + "\n",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...cors } }
    );
  }

  /* This used to answer a wrong key with a blank 404, so the page would not
     admit that it existed. That cost three days of "the admin page is still
     not working".

     A password in a query string is mangled by the characters people actually
     put in passwords: a `#` truncates the URL inside the browser and never
     reaches the worker at all, a `+` arrives as a space, an `&` splits it in
     two, a `%` that is not a valid escape can reject the whole request. Every
     one of those looked exactly like a wrong password, which looked exactly
     like a broken page.

     So ask for it in a form, POST it in a body where none of those characters
     mean anything, and say plainly when it does not match. What guards this
     page is the key. The pretence that the URL is unknown was never doing the
     work, and it made the one legitimate user unable to get in. */
  if (!timingSafeEqual(key, real)) {
    return new Response(adminLoginHtml(Boolean(key)), {
      status: key ? 401 : 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...cors },
    });
  }

  /* Held for half a day so a reload, a Back button or a bookmark does not ask
     again. HttpOnly, so nothing running on any page can read it back out. */
  const setCookie =
    "rvadmin=" + encodeURIComponent(real) +
    "; Path=/admin; HttpOnly; Secure; SameSite=Lax; Max-Age=43200";

  let note = "";
  const action = String(post.get("action") || "").trim();
  const id = String(post.get("id") || "").trim();
  if (action && id) {
    if (action === "hide") {
      await env.DB.prepare("UPDATE reviews SET status = 'hidden', hidden_reason = ? WHERE id = ?")
        .bind(String(post.get("reason") || "").slice(0, 200) || "unspecified", id)
        .run();
      note = "Hidden. It is off the site, and posting again will not bring it back.";
    } else if (action === "show") {
      await env.DB.prepare("UPDATE reviews SET status = 'published', hidden_reason = NULL WHERE id = ?")
        .bind(id)
        .run();
      note = "Back on the site.";
    } else if (action === "feature" || action === "unfeature") {
      await env.DB.prepare("UPDATE reviews SET featured = ? WHERE id = ?")
        .bind(action === "feature" ? 1 : 0, id)
        .run();
      note = action === "feature" ? "Pinned to the top of its product page." : "Unpinned.";
    } else if (action === "delete") {
      await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(id).run();
      note = "Deleted. That person can now write a new one with the same email address.";
    } else {
      return json({ ok: false, error: "Unknown action" }, 400, cors);
    }
  }

  const res = await env.DB.prepare("SELECT * FROM reviews ORDER BY created DESC").all();
  const rows = (res && res.results) || [];

  // Rendered as a page rather than JSON: the person who uses this is not going
  // to read a wall of braces to decide whether a review is spam.
  const button = (act, row, label, confirmText) =>
    '<form method="post" style="display:inline;margin:0 8px 0 0;"' +
    (confirmText ? ' onsubmit="return confirm(' + "'" + confirmText + "'" + ')"' : "") +
    '><input type="hidden" name="key" value="' + escapeHtml(key) + '">' +
    '<input type="hidden" name="id" value="' + escapeHtml(row.id) + '">' +
    '<input type="hidden" name="action" value="' + act + '">' +
    '<button type="submit">' + label + "</button></form>";

  const body = rows.length
    ? rows
        .map(
          (r) =>
            '<tr style="border-top:1px solid #E7E4DA;">' +
            "<td>" + "★".repeat(r.rating) + "</td>" +
            "<td>" + escapeHtml(productName(r.product)) + "</td>" +
            "<td>" + escapeHtml(r.name) + "<br><small>" + escapeHtml(r.email) + "</small></td>" +
            "<td>" + escapeHtml(r.body || "") + "</td>" +
            "<td>" + r.status + (r.featured ? " · pinned" : "") + "</td>" +
            "<td style=\"white-space:nowrap;\">" +
            (r.status === "hidden" ? button("show", r, "Un-hide") : button("hide", r, "Hide")) +
            (r.featured ? button("unfeature", r, "Unpin") : button("feature", r, "Pin")) +
            button("delete", r, "Delete",
                   "Delete this review for good? The person who wrote it will be able to post a new one.") +
            "</td></tr>"
        )
        .join("")
    : '<tr><td colspan="6" style="padding:24px 0;">No reviews yet.</td></tr>';

  const html =
    '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    "<title>Reviews</title>" +
    "<style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#211F1B;}" +
    "table{border-collapse:collapse;width:100%;}td,th{padding:8px;vertical-align:top;text-align:left;}" +
    "small{color:#6B675E;}button{font:inherit;padding:4px 10px;cursor:pointer;}" +
    ".note{background:#F1F7DF;border:1px solid #CDE38A;padding:10px 14px;border-radius:8px;}</style>" +
    "<h1>Reviews</h1>" +
    (note ? '<p class="note">' + escapeHtml(note) + "</p>" : "") +
    "<p><b>Hide</b> takes a review off the site and keeps it — the author cannot " +
    "put it back by posting again. <b>Delete</b> removes it for good and lets that " +
    "person write a fresh one, which is what you want after a mis-tapped star. " +
    "There is deliberately no way to edit what somebody else wrote.</p>" +
    "<table><tr><th>Rating</th><th>Product</th><th>Who</th><th>Said</th><th>Status</th><th></th></tr>" +
    body +
    "</table>";
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Set-Cookie": setCookie,
      ...cors,
    },
  });
}

/* The way in. Deliberately says nothing about what is behind it, and nothing
   about whether the key was close -- but it does say, out loud, that the key
   was refused, because the alternative was a blank page that could equally
   have meant the worker was down. */
function adminLoginHtml(refused) {
  return (
    '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    "<title>Sign in</title>" +
    "<style>body{font:15px/1.6 system-ui,sans-serif;margin:0;display:grid;" +
    "place-items:center;min-height:100vh;color:#211F1B;background:#FAF8F3;}" +
    "form{width:min(22rem,90vw);display:grid;gap:10px;}" +
    "input,button{font:inherit;padding:10px 12px;border-radius:8px;" +
    "border:1px solid #D9D5C9;}button{cursor:pointer;background:#211F1B;color:#fff;border-color:#211F1B;}" +
    "p{margin:0;color:#6B675E;font-size:13px;}.bad{color:#9B2C1F;}</style>" +
    '<form method="post"><h1 style="margin:0;font-size:19px;">Reviews</h1>' +
    (refused
      ? '<p class="bad">That key was not accepted. Check for a stray space, and ' +
        "that it matches the ADMIN_KEY secret on the worker exactly.</p>"
      : "<p>Enter the admin key.</p>") +
    '<input type="password" name="key" autocomplete="current-password" autofocus ' +
    'aria-label="Admin key" required>' +
    "<button type=" + '"submit"' + ">Open</button></form>"
  );
}

/* One named cookie out of the header, without pulling in anything to do it. */
function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name)
      return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

/* ---------------------------------------------------------------------------
   D1 helpers
--------------------------------------------------------------------------- */

async function upsertCustomer(env, { email, phone, consent, source }) {
  const now = Date.now();
  const existing = await env.DB.prepare("SELECT * FROM customers WHERE email = ?").bind(email).first();
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO customers (email, phone, first_seen, last_seen, consent, source) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(email, phone || null, now, now, consent ? 1 : 0, source || null).run();
    return;
  }
  await env.DB.prepare("UPDATE customers SET phone = ?, last_seen = ?, consent = ? WHERE email = ?")
    .bind(phone || existing.phone || null, now, consent ? 1 : existing.consent ? 1 : 0, email)
    .run();
}

async function insertOrder(env, o) {
  await env.DB.prepare(
    "INSERT INTO orders (id, email, product, kind, amount, currency, status, rzp_order_id, rzp_payment_id, created, paid_at, email_sent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(
      o.id,
      o.email,
      o.product,
      o.kind,
      o.amount,
      o.currency,
      o.status,
      o.rzp_order_id,
      o.rzp_payment_id,
      o.created,
      o.paid_at,
      0
    )
    .run();
}

/* Marks the order row matching rzp_order_id paid, exactly once — even when
   /verify and /webhook race each other for the SAME order (the exact case
   the dual-write idempotency design exists to handle). A prior version did
   a SELECT to read existing.status, decided firstTime from that read, then
   issued a separate UPDATE; under genuine concurrency both callers could
   observe status:'created' before either UPDATE committed, both derive
   firstTime:true, and both send an email. To close that TOCTOU window, the
   check-and-transition is a SINGLE atomic UPDATE with the guard in the WHERE
   clause (status != 'paid'); D1's .run() result reports meta.changes, and
   only the call whose UPDATE actually flipped a row gets changes:1 — the
   other necessarily gets changes:0, no matter how the two calls interleave.
   Keyed on orders.rzp_order_id, the same column the schema's UNIQUE
   constraint protects. */
async function markPaidIdempotent(env, { rzp_order_id, rzp_payment_id, paidAt, fallback }) {
  const result = await env.DB.prepare(
    "UPDATE orders SET status = 'paid', rzp_payment_id = ?, paid_at = ? WHERE rzp_order_id = ? AND status != 'paid'"
  )
    .bind(rzp_payment_id, paidAt, rzp_order_id)
    .run();

  const firstTime = !!(result && result.meta && result.meta.changes === 1);

  const order = await env.DB.prepare("SELECT * FROM orders WHERE rzp_order_id = ?").bind(rzp_order_id).first();
  if (order) return { order, firstTime };

  /* No row exists. That means /checkout created the Razorpay order but its D1
     write did not land — a real failure mode, since the buyer has by now paid
     against an order we have no record of. Rather than drop the sale silently
     (the exact defect this worker was built to end), rebuild the row from the
     order notes Razorpay handed back to us. Those notes are written by US at
     /checkout and read back after a signature check, so they are as
     trustworthy here as our own database would have been.

     Two callers can reach this point concurrently. Both will attempt the
     INSERT; orders.rzp_order_id is UNIQUE, so exactly one succeeds and the
     loser lands in the catch, re-reads the winner's row and reports
     firstTime:false. One row, one email, either way. */
  if (!fallback || !fallback.email || !fallback.product) return { order: null, firstTime: false };

  try {
    await insertOrder(env, {
      id: newOrderId(),
      email: fallback.email,
      product: fallback.product,
      kind: "product",
      amount: fallback.amount,
      currency: fallback.currency,
      status: "paid",
      rzp_order_id,
      rzp_payment_id,
      created: paidAt,
      paid_at: paidAt,
    });
    const healed = await env.DB.prepare("SELECT * FROM orders WHERE rzp_order_id = ?").bind(rzp_order_id).first();
    return { order: healed, firstTime: true };
  } catch (_) {
    const raced = await env.DB.prepare("SELECT * FROM orders WHERE rzp_order_id = ?").bind(rzp_order_id).first();
    return { order: raced || null, firstTime: false };
  }
}

async function ordersForEmail(env, email) {
  const res = await env.DB.prepare("SELECT * FROM orders WHERE email = ? AND status = 'paid' ORDER BY created DESC")
    .bind(email)
    .all();
  return (res && res.results) || [];
}

function newOrderId() {
  return "ord_" + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
}

/* ---------------------------------------------------------------------------
   Email (Brevo transactional API). Every call site goes through
   maybeSendEmail so the EMAIL_ENABLED / BREVO_API_KEY gate lives in exactly
   one place.
--------------------------------------------------------------------------- */

async function maybeSendEmail(env, ctx, { to, subject, html }) {
  if (env.EMAIL_ENABLED !== "true" || !env.BREVO_API_KEY) return;
  ctx.waitUntil(sendEmail(env, { to, subject, html }).catch(() => {}));
}

/* replyTo is optional. Only the contact form sets it, so that pressing Reply
   in Gmail answers the person who wrote rather than no-reply@. The response
   is returned for the one caller (the contact form) that needs to know
   whether Brevo actually accepted the message; everything else ignores it. */
async function sendEmail(env, { to, subject, html, replyTo }) {
  const payload = {
    sender: { email: "no-reply@iamgani.com", name: "Ganesh S" },
    to: [{ email: to }],
    subject,
    htmlContent: html,
  };
  if (replyTo) payload.replyTo = replyTo;
  return fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": env.BREVO_API_KEY,
    },
    body: JSON.stringify(payload),
  });
}

/* ---------------------------------------------------------------------------
   overLimit(env, request, bucket, max, subject?) -- the one rate limiter.

   Every route here that sends an email to an address the caller chose, or
   answers "does this address own anything?", is a tool for somebody else if
   it is unlimited: an inbox can be flooded with "your link" mails, the Brevo
   allowance burned through, or a list of addresses checked one by one for
   customers. So each of those routes counts what it accepts:

     /contact       5 an hour per IP      (CONTACT_PER_HOUR)
     /lead         20 an hour per IP      (LEAD_PER_HOUR)
     /library POST 10 an hour per IP, and 3 an hour per email address
     /review       10 an hour per IP      (REVIEW_PER_HOUR)

   The IP limits are generous because Indian mobile networks put many people
   behind one address. The counts live in a rate_log table this function
   creates for itself (no dashboard step). Only an HMAC of the bucket and the
   IP (or email) is stored, never the thing itself, and rows older than a day
   are deleted as new ones arrive. A D1 failure means "not over the limit":
   a storage hiccup must never cost a real visitor their message or file.

   Returns true when this request is one too many. When it is not, the
   request is counted.
--------------------------------------------------------------------------- */
const RATE_WINDOW_MS = 3600000;
const LEAD_PER_HOUR = 20;
const LIBRARY_PER_HOUR = 10;
const LIBRARY_PER_EMAIL_HOUR = 3;
const REVIEW_PER_HOUR = 10;

async function overLimit(env, request, bucket, max, subject) {
  if (!env.DB) return false;
  try {
    const key = subject != null ? subject : request.headers.get("CF-Connecting-IP") || "unknown";
    const who = await hmacHex(env.RAZORPAY_KEY_SECRET || "rate-log", bucket + ":" + key);
    const now = Date.now();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS rate_log (who TEXT NOT NULL, created INTEGER NOT NULL)").run();
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_log WHERE who = ? AND created > ?")
      .bind(who, now - RATE_WINDOW_MS)
      .first();
    if (row && Number(row.n) >= max) return true;
    await env.DB.prepare("INSERT INTO rate_log (who, created) VALUES (?, ?)").bind(who, now).run();
    await env.DB.prepare("DELETE FROM rate_log WHERE created < ?").bind(now - 86400000).run();
    return false;
  } catch (e) {
    return false;
  }
}

/* ---------------------------------------------------------------------------
   /contact -- the form on /contact and /hire. It mails Ganesh and nobody
   else: there is deliberately no "thanks, we got it" copy to the sender,
   because a form that mails any address it is given is a free spam relay.

   Abuse controls, cheapest first:
     1. a honeypot field ("website") real people never see. A bot that fills
        it gets an ordinary { ok: true } and nothing is sent or stored, so it
        learns nothing.
     2. length caps and a fixed list of reasons.
     3. at most CONTACT_PER_HOUR accepted messages per IP per hour, counted
        by overLimit() above (an HMAC of the IP, never the address itself).
   A D1 failure skips the rate limit rather than losing a recruiter's
   message. A mail failure is reported, so the page can offer the plain
   email address instead.
--------------------------------------------------------------------------- */
const CONTACT_REASONS = ["Hiring, full-time", "Research collaboration", "Product support", "Other"];
const CONTACT_MAX = { name: 80, email: 254, company: 120, message: 4000, page: 200 };
const CONTACT_MIN_MESSAGE = 10;
const CONTACT_PER_HOUR = 5;
const CONTACT_TO_DEFAULT = "sganesh1721@gmail.com"; // where messages go; never shown on the site

function oneLine(s) {
  return String(s == null ? "" : s).replace(/[\r\n\t]+/g, " ").trim();
}

async function handleContact(request, env, cors) {
  const body = await safeJson(request);

  if (oneLine(body.website)) return json({ ok: true }, 200, cors);

  const name = oneLine(body.name);
  const email = normalizeEmail(body.email);
  const company = oneLine(body.company);
  const reason = oneLine(body.reason);
  const message = String(body.message == null ? "" : body.message).replace(/\r\n?/g, "\n").trim();
  const page = oneLine(body.page);

  const bad = (field, error) => json({ ok: false, field, error }, 400, cors);
  if (!name) return bad("name", "Please add your name.");
  if (name.length > CONTACT_MAX.name) return bad("name", "That name is too long.");
  if (!isValidEmail(email) || email.length > CONTACT_MAX.email) return bad("email", "Please check the email address.");
  if (company.length > CONTACT_MAX.company) return bad("company", "That company name is too long.");
  if (!CONTACT_REASONS.includes(reason)) return bad("reason", "Please choose a reason.");
  if (message.length < CONTACT_MIN_MESSAGE) return bad("message", "A line or two more, please.");
  if (message.length > CONTACT_MAX.message) return bad("message", "Please keep it under " + CONTACT_MAX.message + " characters.");

  if (env.EMAIL_ENABLED !== "true" || !env.BREVO_API_KEY)
    return json({ ok: false, error: "The form is switched off right now. Please try again later." }, 503, cors);

  if (await overLimit(env, request, "contact", CONTACT_PER_HOUR))
    return json({ ok: false, error: "That's a lot of messages in an hour. Please try again later." }, 429, cors);

  let res;
  try {
    res = await sendEmail(env, {
      to: env.CONTACT_TO || CONTACT_TO_DEFAULT,
      subject: "iamgani.com · " + reason + " · " + name,
      html: contactEmailHtml({ name, email, company, reason, message, page }),
      replyTo: { email, name },
    });
  } catch (e) {
    res = null;
  }
  if (!res || !res.ok)
    return json({ ok: false, error: "That didn't send. Please try again in a few minutes." }, 502, cors);
  return json({ ok: true }, 200, cors);
}

function contactEmailHtml({ name, email, company, reason, message, page }) {
  const row = (k, v) =>
    '<tr><td style="padding: 4px 16px 4px 0; color: ' + EMAIL_MUTED + '; white-space: nowrap; vertical-align: top;">' + k +
    '</td><td style="padding: 4px 0; color: ' + EMAIL_INK + ';">' + v + "</td></tr>";
  return (
    '<div style="font-family: ' + EMAIL_FONT + "; font-size: 15px; line-height: 1.55; color: " + EMAIL_INK +
    '; max-width: 600px;">' +
    '<p style="margin: 0 0 16px; font-size: 13px; color: ' + EMAIL_MUTED + ';">New message from the iamgani.com contact form. Reply to answer them directly.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size: 14px; margin: 0 0 20px;">' +
    row("Name", escapeHtml(name)) +
    row("Email", '<a href="mailto:' + encodeURIComponent(email).replace(/%40/g, "@") + '" style="color: ' + EMAIL_INK + ';">' + escapeHtml(email) + "</a>") +
    (company ? row("Company", escapeHtml(company)) : "") +
    row("Reason", escapeHtml(reason)) +
    (page ? row("Sent from", escapeHtml(page.slice(0, CONTACT_MAX.page))) : "") +
    "</table>" +
    '<div style="border-left: 3px solid ' + EMAIL_ACCENT + '; padding: 4px 0 4px 16px; white-space: pre-wrap;">' +
    escapeHtml(message) +
    "</div></div>"
  );
}

/* ---------------------------------------------------------------------------
   Email templates. Inline CSS only -- no <style> block, no external
   stylesheet, no CSS custom properties (var(...)): email clients strip
   <style> tags unpredictably and don't resolve CSS variables, so every color
   below is a literal hex value copied from Website/css/style.css's :root
   block (--bg, --accent, --faint) rather than referenced by name. Bodies are
   rendered on a LIGHT background regardless of the site's dark theme --
   dark-mode email clients handle `prefers-color-scheme` inconsistently, and
   the 2026-08-03 shop-foundation design doc calls for light backgrounds
   here for that reason. The font stack is a plain web-safe fallback
   (Helvetica, Arial, sans-serif) since email clients won't load the site's
   custom webfonts (Fraunces/Inter).
--------------------------------------------------------------------------- */

const EMAIL_FONT = "Helvetica, Arial, sans-serif";
const EMAIL_INK = "#0B0B0C";      // site's --bg, reused here as ink-on-light (near-black)
const EMAIL_MUTED = "#6B675E";    // site's --faint
const EMAIL_ACCENT = "#BFF54A";   // site's --accent (signal green)
const EMAIL_BORDER = "#E7E4DA";   // light hairline for a white-on-white card edge

/* Minimal escaping for dynamic values that don't already carry a safety
   guarantee. Not used on downloadUrl/libraryUrl -- those are absolute URLs
   this worker itself builds (new URL(...).toString()) from a signed token,
   never from raw user input, so they're safe to place directly in an href. */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailButton(label, url) {
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 28px 0;"><tr><td style="border-radius: 100px; background: ' +
    EMAIL_ACCENT +
    ';">' +
    '<a href="' + url + '" style="display: inline-block; padding: 14px 30px; font-family: ' + EMAIL_FONT + '; font-size: 15px; font-weight: 700; color: ' + EMAIL_INK + '; text-decoration: none; border-radius: 100px;">' +
    label +
    "</a></td></tr></table>"
  );
}

/* Shared shell: centered card, small wordmark header, body slot, muted
   footer. `bodyHtml` is trusted markup assembled by the functions below --
   callers are responsible for escaping any dynamic value that isn't
   already known-safe before it goes in. */
function emailShell(bodyHtml) {
  return (
    '<div style="background: #F5F4EE; padding: 32px 16px; font-family: ' + EMAIL_FONT + ';">' +
      '<div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border: 1px solid ' + EMAIL_BORDER + '; border-radius: 16px; overflow: hidden;">' +
        '<div style="padding: 30px 32px 0 32px;">' +
          '<span style="font-family: ' + EMAIL_FONT + '; font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ' + EMAIL_MUTED + ';">Ganesh S <span style="color: ' + EMAIL_ACCENT + ';">&middot;</span></span>' +
        "</div>" +
        '<div style="padding: 20px 32px 32px 32px; font-family: ' + EMAIL_FONT + '; font-size: 16px; line-height: 1.6; color: ' + EMAIL_INK + ';">' +
          bodyHtml +
        "</div>" +
        '<div style="padding: 18px 32px; border-top: 1px solid ' + EMAIL_BORDER + '; font-family: ' + EMAIL_FONT + '; font-size: 12px; color: ' + EMAIL_MUTED + ';">' +
          "Ganesh S &middot; Educational content, not investment advice." +
        "</div>" +
      "</div>" +
    "</div>"
  );
}

export function leadEmailHtml(downloadUrl) {
  return emailShell(
    '<h1 style="margin: 0 0 12px 0; font-family: ' + EMAIL_FONT + '; font-size: 22px; color: ' + EMAIL_INK + ';">Your pitch deck is ready</h1>' +
    "<p style=\"margin: 0;\">Thanks for your interest in the Indian Power Sector pitch deck — 70 listed companies, one Munger&ndash;Buffett filter, applied twice. Your download link is below.</p>" +
    emailButton("Download the pitch deck (PDF)", downloadUrl) +
    '<p style="margin: 0; font-size: 13px; color: ' + EMAIL_MUTED + ';">This link is yours to keep, so save it if you want to come back to the deck later.</p>'
  );
}

/* For notify-only leads (no FILES entry yet -- see handleLead): there is
   nothing to download, just an interest signal to acknowledge. No params
   are passed in because there's no order-specific URL to reference yet. */
export function notifyEmailHtml() {
  return emailShell(
    '<h1 style="margin: 0 0 12px 0; font-family: ' + EMAIL_FONT + '; font-size: 22px; color: ' + EMAIL_INK + ';">You\'re on the list</h1>' +
    '<p style="margin: 0;">Thanks for your interest in a single-company report. There\'s nothing to download yet — this one\'s still being built — but you\'re on the list, and we\'ll email you the moment it\'s ready. It may take a while, so thanks in advance for your patience.</p>'
  );
}

/* `downloads` is the array from downloadsFor(): one entry per file the order
   delivers. A single-item purchase gets the same one-button email it always
   got; a bundle gets one clearly labelled button per component, because a
   bundle receipt with a single link is exactly the "I paid and never got the
   rest" support thread this worker exists to prevent. A bare URL string is
   still accepted so any older caller keeps working. */
export function receiptEmailHtml(itemName, downloads, libraryUrl, reviewUrl) {
  // itemName is developer-controlled today (it comes from the ITEMS table
  // above, keyed by a product slug the server itself chose at /checkout
  // time) -- but it's escaped anyway on the assumption that a future task
  // could source item names from somewhere less trusted (e.g. an admin form
  // or a dynamic catalog), and escaping now costs nothing.
  const safeName = escapeHtml(itemName);
  const links = typeof downloads === "string" ? [{ name: itemName, url: downloads }] : downloads || [];

  const body =
    links.length > 1
      ? '<p style="margin: 0;">This confirms your purchase of <strong>' + safeName +
        "</strong> — " + links.length + " files, each with its own link below.</p>" +
        links.map((l) => emailButton("Download " + escapeHtml(l.name), l.url)).join("")
      : '<p style="margin: 0;">This confirms your purchase of <strong>' + safeName +
        "</strong>. Your download is ready below.</p>" +
        emailButton("Download your file", links.length ? links[0].url : libraryUrl);

  return emailShell(
    '<h1 style="margin: 0 0 12px 0; font-family: ' + EMAIL_FONT + '; font-size: 22px; color: ' + EMAIL_INK + ';">Thanks for your order</h1>' +
    body +
    '<p style="margin: 0; font-size: 13px; color: ' + EMAIL_MUTED + ';">This is your order confirmation — keep it for your records. Lost ' +
    (links.length > 1 ? "these links" : "this link") +
    ' later? Recover ' + (links.length > 1 ? "them" : "it") + ' any time at <a href="' + libraryUrl + '" style="color: ' + EMAIL_INK + ';">your purchase library</a>.</p>' +
    /* The ask, kept deliberately small and at the bottom. Nobody has read
       anything yet at the moment this email arrives, so the real request is
       the follow-up a week later -- this line is only here for the buyer who
       already knows what they think and would otherwise have nowhere to say
       it. Omitted entirely when there is no token to link to. */
    (reviewUrl
      ? '<p style="margin: 12px 0 0 0; font-size: 13px; color: ' + EMAIL_MUTED +
        ';">Once you\'ve had a look — <a href="' + reviewUrl + '" style="color: ' + EMAIL_INK +
        ';">rate it ★★★★★</a>. Honest ratings only, please; they\'re the only thing a new reader has to go on.</p>'
      : "")
  );
}

export function magicLinkEmailHtml(libraryUrl) {
  return emailShell(
    '<h1 style="margin: 0 0 12px 0; font-family: ' + EMAIL_FONT + '; font-size: 22px; color: ' + EMAIL_INK + ';">Your purchase library link</h1>' +
    '<p style="margin: 0;">Click below to view everything you\'ve bought. This link expires in ' +
    LIBRARY_TOKEN_MINUTES +
    " minutes.</p>" +
    emailButton("View my purchases", libraryUrl) +
    '<p style="margin: 0; font-size: 13px; color: ' + EMAIL_MUTED + ';">If you didn\'t request this, you can safely ignore this email.</p>'
  );
}

/* Two jobs, one template. `confirming` is the second step of a review typed
   into the website — the reviewer has already written it and only has to prove
   the address. Otherwise this is the ask itself, sent a week after purchase. */
export function reviewInviteEmailHtml(reviewUrl, name, confirming) {
  const heading = confirming ? "One click to post your review" : "How was " + escapeHtml(name) + "?";
  const lead = confirming
    ? "Your review of <b>" + escapeHtml(name) + "</b> is written and waiting. Confirming just proves this address is yours — nobody can post a review in your name."
    : "You picked up <b>" + escapeHtml(name) + "</b> a week ago. If it was useful — or if it wasn't — a rating helps the next person decide. It takes about thirty seconds.";
  return emailShell(
    '<h1 style="margin: 0 0 12px 0; font-family: ' + EMAIL_FONT + '; font-size: 22px; color: ' + EMAIL_INK + ';">' + heading + "</h1>" +
    '<p style="margin: 0;">' + lead + "</p>" +
    emailButton(confirming ? "Post my review" : "Rate it ★★★★★", reviewUrl) +
    '<p style="margin: 0; font-size: 13px; color: ' + EMAIL_MUTED + ';">Please be honest — a page of nothing but five stars helps nobody. ' +
    (confirming ? "If you didn't write this, ignore this email and it will never appear." : "Don't want these? Just reply with \"no thanks\" and I won't ask again.") +
    "</p>"
  );
}

/* ---------------------------------------------------------------------------
   Token helpers — same scheme as Payment System/worker.js:300-325
   (makeToken/readToken/hmacHex/timingSafeEqual/b64urlEncode/b64urlDecode),
   generalised to carry either payload shape this worker needs. Tokens are
   stateless: an HMAC over a JSON payload plus its own expiry, verified with
   the same secret. No downloads table, no revocation, no hit counting.
--------------------------------------------------------------------------- */

export async function mintDownloadToken(secret, id) {
  return makeToken(secret, { id, exp: Date.now() + DOWNLOAD_TOKEN_DAYS * 86400000 });
}

export async function mintLibraryToken(secret, email) {
  return makeToken(secret, { email, exp: Date.now() + LIBRARY_TOKEN_MINUTES * 60000 });
}

/* Proves someone owns the address a review is posted under, and nothing else.

   It has to live far longer than the library's 30 minutes -- it is mailed out
   with a receipt and again a week later, and people reply to email when they
   get round to it. That long life is exactly why it carries scope:"review":
   handleLibraryGet refuses it, so a review link forwarded to a friend cannot
   be turned into a download link for everything its owner has ever bought. */
export async function mintReviewToken(secret, email) {
  return makeToken(secret, {
    email,
    scope: "review",
    exp: Date.now() + REVIEW_TOKEN_DAYS * 86400000,
  });
}

export async function makeToken(secret, payload) {
  const encoded = b64urlEncode(JSON.stringify(payload));
  return encoded + "." + (await hmacHex(secret, encoded));
}

export async function readToken(secret, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const expected = await hmacHex(secret, parts[0]);
  if (!timingSafeEqual(expected, parts[1])) return null;
  try {
    const claim = JSON.parse(b64urlDecode(parts[0]));
    if (!claim || !claim.exp || Date.now() > claim.exp) return null;
    return claim;
  } catch (e) {
    return null;
  }
}

export function b64urlEncode(s) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function b64urlDecode(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

/* ---------------------------------------------------------------------------
   Small general-purpose helpers
--------------------------------------------------------------------------- */

function currencyFor(country) {
  return country === "IN" || country === "" ? "INR" : "USD";
}
function normaliseCurrency(c) {
  c = String(c || "").toUpperCase();
  return c === "INR" || c === "USD" ? c : "";
}
/* Smallest units -> the string the website prints. Rupees drop a trailing
   ".00" because nobody writes ₹299.00; dollars never do, because $7.99 with
   the cents lopped off would read as a different price. Copied verbatim from
   worker.js so the two /pricing responses format identically. */
function money(currency, amount) {
  const v = (amount / 100).toFixed(2).replace(/\.00$/, "");
  return currency === "INR" ? "₹" + v : "$" + (amount / 100).toFixed(2);
}
/* Where this worker answers. Only the cron needs it — everything else derives
   the origin from the request it is already handling. The fallback is the
   address the website's CONFIG.shopWorkerUrl already points at, so the cron
   works before anyone thinks to set the variable. */
function workerOrigin(env) {
  return (env.WORKER_URL || "https://shop-worker.winxyz.workers.dev").replace(/\/+$/, "");
}

function normalizeEmail(e) {
  return String(e || "").trim().toLowerCase();
}
function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

async function safeJson(request) {
  try {
    return await request.json();
  } catch (e) {
    return {};
  }
}

function json(obj, status, cors, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...cors, ...(extra || {}) },
  });
}

/* Error text can be returned to the browser, so make sure no secret can ride
   along inside an error message. */
function scrub(err, env) {
  let msg = String(err && err.message ? err.message : err);
  for (const secret of [env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET, env.BREVO_API_KEY, env.ADMIN_KEY]) {
    if (secret) msg = msg.split(secret).join("***");
  }
  return msg;
}
