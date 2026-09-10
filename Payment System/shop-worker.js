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
     ALLOWED_ORIGIN          your site URL. Unset allows all origins.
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
  book:           { name: "The Field Guide (Book)",                  INR: 39900, USD:  999 }, // ₹399 / $9.99
  bundle:         { name: "Complete Investor Bundle",                 INR: 49900, USD: 1299 }, // ₹499 / $12.99
  /* ^ NOT one of the BUNDLES defined below: this is the Field Guide plus its
     own source dataset -- a deluxe edition of ONE product, delivered from
     Drive (see EXTERNAL). It keeps the name it has always been sold under;
     a 2026 rename to "Field Guide — Complete Edition" was reverted because
     buyers already know it by this one. It is not in MIXABLE, so it can never
     end up in a cart beside "book" -- the only collision that mattered. */
  ttl:            { name: "Triveni Turbine — Full Report Kit",       INR: 39900, USD: 1499 }, // ₹399 / $14.99
  checklist:      { name: "The Master Investment Checklist",         INR: 19900, USD:  799 }, // ₹199 / $7.99
  "checklist-ai": { name: "Master Investment Checklist + AI Skill",  INR: 39900, USD: 1499 }, // ₹399 / $14.99

  /* ---- AI tools & skills, added 2026. Windows software and AI skills
     rather than documents, which is why the USD side is priced nearer a
     Western software rate than a straight rupee conversion: a ₹299 desktop
     app at $3.50 would read as abandonware abroad. The two Special
     Situations rows are TIERS of one product -- see MIX_EXCLUSIVE. ---- */
  "sss-playbook": { name: "The Special Situations Playbook",         INR: 39900, USD:  999 }, // ₹399 / $9.99
  "sss-bot":      { name: "Special Situations Playbook + Scanner",   INR: 59900, USD: 1499 }, // ₹599 / $14.99
  "ipo-bot":      { name: "Auto IPO Analyser Bot",                   INR: 39900, USD:  999 }, // ₹399 / $9.99
  transcriber:    { name: "Offline Transcriber",                     INR: 29900, USD: 1999 }, // ₹299 / $19.99
  any2md:         { name: "Any2MD — Markdown Converter",             INR: 29900, USD: 1999 }, // ₹299 / $19.99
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
  "html-to-mp4":             "HTML-to-MP4-Studio.zip",
  "fin-model":               "Interactive-Fin-Model.zip",
  /* ^ The two free tools. A FILES row is ALL a free product needs: /lead
     mints the same signed token /checkout would, so they also work as parts
     of bundle-tools below without any further plumbing. */
  // paid, delivered via /checkout -> /verify (or /webhook)
  book:                      "IES-Power-Field-Guide.pdf",
  ttl:                       "TTL-Full-Report-Kit.zip",
  checklist:                 "Master-Investment-Checklist.zip",
  "checklist-ai":            "Master-Investment-Checklist-AI.zip",
  "sss-playbook":            "SSI-Playbook-India.pdf",
  "sss-bot":                 "SSS-Bot-and-Playbook.zip",
  "ipo-bot":                 "IPO-Analyser-Bot.zip",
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
  /* ^ The flagship: the Complete Investor Bundle (Field Guide + its 2 GB source
     dataset), the Triveni Turbine kit and the checklist with the AI skill.
     ₹499 + ₹399 + ₹399 = ₹1,297, less 10% and floored = ₹1,159.
     Note "bundle" as a PART: it is an ITEMS row delivered from Drive, not one
     of the BUNDLES, so componentsFor() does not recurse and downloadsFor()
     mints one token for it exactly as it would for any single product. */
  "bundle-tools":          { name: "Every Tool & Skill",
                             parts: ["sss-bot", "ipo-bot", "transcriber", "any2md",
                                     "checklist-ai", "html-to-mp4", "fin-model"] },
  /* ^ Every piece of software published here. The last two parts are the FREE
     tools: they contribute nothing to the price (see discounted() below) but
     are delivered with the rest, so the buyer gets seven download links from
     one payment. ₹599 + ₹399 + ₹299 + ₹299 + ₹399 = ₹1,995, less 10% and
     floored = ₹1,789. Listing the free tools explicitly is the point -- a
     bundle that quietly threw them in would be worth less to the buyer. */
  "bundle-research":       { name: "The Research Starter",
                             parts: ["book", "checklist", "sss-playbook"] },
  /* ^ The reading, without the software: the sector Field Guide, the base
     checklist and the Playbook. ₹399 + ₹199 + ₹399 = ₹997, less 10% and
     floored = ₹889. Note sss-playbook here and sss-bot above: the two tiers
     never appear in the same order. */
};

for (const [bundleId, bundle] of Object.entries(BUNDLES)) {
  ITEMS[bundleId] = {
    name: bundle.name,
    // discounted() is defined below and shared with the "mix:" carts, so a
    // named bundle and a hand-built one of the same parts cost the same.
    INR: discounted(bundle.parts, "INR"),
    USD: discounted(bundle.parts, "USD"),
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
                 "sss-playbook", "sss-bot", "ipo-bot", "transcriber", "any2md"];
/* ^ APPENDED, never reordered -- see the paragraph above. The five new ids
   are the paid AI tools; the two free tools are deliberately absent, because
   a cart line worth ₹0 would make the 10% discount arithmetic meaningless
   and there is nothing to charge for. They are given away at /lead instead. */

/* Pairs where one item contains the other. Charging for both would be selling
   the same files twice. */
const MIX_EXCLUSIVE = [["checklist", "checklist-ai"], ["book", "bundle"],
                       ["sss-playbook", "sss-bot"]];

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

function mixId(parts) {
  return "mix:" + parts.join("+");
}

/* One basket, one id. A mix is rewritten into MIXABLE order; anything else is
   passed through untouched. */
function canonicalProductId(id) {
  const parts = parseMix(id);
  return parts ? mixId(parts) : id;
}

/* Priced by exactly the derivation the fixed bundles use above — 10% off the
   sum, floored so the discount is never a rupee less than the 10% the site
   advertises. Kept as one shared helper so the two can never drift apart. */
function discounted(parts, cur) {
  /* A part with no ITEMS row is a FREE product bundled in for goodwill --
     bundle-tools carries two of them. It contributes nothing to the price and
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
  return {
    name: parts.map((part) => ITEMS[part].name).join(" + "),
    INR: discounted(parts, "INR"),
    USD: discounted(parts, "USD"),
  };
}

/* The product ids a purchase actually delivers. Every non-bundle product
   delivers exactly itself, which is why the rest of the worker can treat both
   cases identically. */
function componentsFor(id) {
  if (BUNDLES[id]) return BUNDLES[id].parts.slice();
  const mixed = parseMix(id);
  if (mixed) return mixed;
  return [id];
}

/* True when we can hand this product to a buyer at all — used by /library to
   decide whether minting a download link would just produce a 404. A bundle
   is deliverable only when every one of its parts is: half a bundle is a
   support email, not a delivery. */
function isDeliverable(env, id) {
  return componentsFor(id).every(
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
  deck:          "The Indian Power Sector — Free Screen",
  "ttl-preview": "Triveni Turbine — Dossier Preview",
};

/* One signed link per component, named so a receipt listing seven of them is
   still readable. Single-item products come back as a one-entry array, so
   callers never branch on whether they are handling a bundle. */
async function downloadsFor(env, id, baseUrl) {
  const links = [];
  for (const part of componentsFor(id)) {
    const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, part);
    links.push({
      id: part,
      name: (ITEMS[part] && ITEMS[part].name) || FREE_NAMES[part] || part,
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

const ROUTES = {
  "/lead": ["POST"],
  "/checkout": ["POST"],
  "/verify": ["POST"],
  "/webhook": ["POST"],
  "/download": ["GET"],
  "/library": ["GET", "POST"],
};

export default {
  async fetch(request, env, ctx) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Razorpay-Signature",
    };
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

      return json({ ok: false, error: "Not found" }, 404, cors);
    } catch (err) {
      return json({ ok: false, error: "Server error", detail: scrub(err, env) }, 500, cors);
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
      html: receiptEmailHtml(item.name, downloads, libraryUrl),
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
      html: receiptEmailHtml(item ? item.name : result.order.product, downloads, libraryUrl),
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
  if (!claim || !claim.email) return json({ ok: false, error: "This link is invalid or has expired." }, 403, cors);

  const rows = await ordersForEmail(env, claim.email);
  const orders = await Promise.all(
    rows.map(async (o) => {
      const entry = {
        id: o.id,
        product: o.product,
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

async function sendEmail(env, { to, subject, html }) {
  await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: { email: "no-reply@iamgani.com", name: "Ganesh S" },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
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
export function receiptEmailHtml(itemName, downloads, libraryUrl) {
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
    ' later? Recover ' + (links.length > 1 ? "them" : "it") + ' any time at <a href="' + libraryUrl + '" style="color: ' + EMAIL_INK + ';">your purchase library</a>.</p>'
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
  for (const secret of [env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET, env.BREVO_API_KEY]) {
    if (secret) msg = msg.split(secret).join("***");
  }
  return msg;
}
