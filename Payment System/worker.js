/* ============================================================================
   POWER FIELD GUIDE — Razorpay payment + gated-download Worker
   ----------------------------------------------------------------------------
   This tiny backend runs FREE on Cloudflare Workers. It now does four things:

     1) /pricing       -> tells the website which currency this visitor should
                          see. Cloudflare knows the visitor's country at the
                          network edge, so India gets ₹ and everyone else $.
     2) /create-order  -> creates a Razorpay order at a price fixed HERE on the
                          server, so the amount can never be tampered with in
                          the browser.
     3) /verify        -> checks Razorpay's payment SIGNATURE with your secret
                          key, AND fetches the order back from Razorpay to see
                          what was actually paid for. Only then does it release
                          the download.
     4) /download      -> streams a paid blog post's PDF straight from your
                          Drive. The Drive address never reaches the browser.

   INTERNATIONAL PAYMENTS: there is no second gateway and no PayPal API key.
   Razorpay handles it. We simply create the order in USD instead of INR, and
   Razorpay's checkout then shows PayPal automatically (it only appears when the
   currency is NOT Indian Rupees).

   ----------------------------------------------------------------------------
   You DON'T edit this file. You paste it into Cloudflare and set your secret
   "Variables" in the dashboard (Settings -> Variables and Secrets):

     RAZORPAY_KEY_ID       e.g. rzp_live_xxxxxxxx   (or rzp_test_ for testing)
     RAZORPAY_KEY_SECRET   your Razorpay secret key  (keep private!)
     DOWNLOAD_URL_BOOK     the secret download link for the Rs 399 book
     DOWNLOAD_URL_BUNDLE   the secret download link for the Rs 499 bundle

   For each paid blog post, add ONE more variable. The name is the post's slug
   in CAPITALS with dashes turned into underscores, prefixed with PDF_ :

     PDF_INDIA_ENERGY_FINAL   the Google Drive share link for that post's PDF

   Until that variable is set, the post shows "unlocking shortly" on the site
   and the worker REFUSES to take money for it. It fails closed on purpose, so
   the Substack post can go live before you've pasted the link in.

   Optional:
     ALLOWED_ORIGIN        your site URL (e.g. https://ganesh-s.netlify.app).
                           Leave unset to allow all origins.
   ============================================================================ */

/* ---- Prices. Two currencies each. Amounts are in the smallest unit:
        INR is paise (39900 = ₹399.00), USD is cents (999 = $9.99). ---- */
const PRODUCTS = {
  book:   { name: "The Field Guide (Book)",     INR: 39900, USD:  999 },   // ₹399 / $9.99
  bundle: { name: "Complete Investor Bundle",   INR: 49900, USD: 1299 },   // ₹499 / $12.99
};

/* ---- Paid blog posts. The PDF link is NOT here — it lives in a dashboard
        variable (see the header above), so it never sits in this file. ---- */
const POSTS = {
  "india-energy-final": {
    name: "IES Part 7 — IEX, Power Financiers & Upstream Fuel",
    file: "IES-Part-7-IEX-Power-Financiers-Upstream-Fuel.pdf",
    INR: 14900, USD: 999,                                                   // ₹149 / $9.99
  },
};

const TOKEN_DAYS = 365;   // how long a buyer's download link keeps working

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const country = (request.cf && request.cf.country) || "";

    // ---- health check (open in a browser to confirm it's deployed) ----
    if (request.method === "GET" && (path === "" || path === "/")) {
      return new Response("Power Field Guide payment worker is running. ✅", { headers: cors });
    }

    try {
      /* ---- 0) which currency and prices should this visitor see? ----------
         Cloudflare resolves the country from the visitor's IP at the edge.
         MUST NOT be cached — a cached copy would serve one country's prices
         to another country's readers. */
      if (request.method === "GET" && path === "/pricing") {
        return json(pricingFor(country, env), 200, cors, { "Cache-Control": "no-store" });
      }

      /* ---- 0b) public info about one paid post. Deliberately never
         includes the PDF link — that is the whole point of the paywall. */
      if (request.method === "GET" && path === "/post") {
        const slug = url.searchParams.get("slug") || "";
        const post = POSTS[slug];
        if (!post) return json({ error: "Unknown post" }, 404, cors);
        const currency = currencyFor(country);
        return json({
          slug, name: post.name, country, currency,
          display: money(currency, post[currency]),
          // Both prices, so the ₹/$ toggle can switch without another round trip.
          prices: { INR: money("INR", post.INR), USD: money("USD", post.USD) },
          available: !!pdfUrlFor(slug, env),
        }, 200, cors, { "Cache-Control": "no-store" });
      }

      // ---- 1) create an order at a price this server decides ----
      if (request.method === "POST" && path === "/create-order") {
        const body = await request.json();

        // Accept both the new shape {kind,id} and the original {product},
        // so a page cached in someone's browser keeps working.
        const kind = body.kind || (body.product ? "product" : "");
        const id   = body.id   || body.product || "";
        const item = kind === "post" ? POSTS[id] : PRODUCTS[id];
        if (!item) return json({ error: "Unknown item" }, 400, cors);

        if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET)
          return json({ error: "Server not configured (missing Razorpay keys)" }, 500, cors);

        // Fail closed: never take money for a post whose PDF isn't set yet.
        if (kind === "post" && !pdfUrlFor(id, env))
          return json({ error: "This post isn't available for purchase yet." }, 409, cors);

        // The browser may ASK for a currency (the ₹/$ toggle), but it can only
        // pick from the two we support — and the AMOUNT always comes from the
        // table above, never from the request.
        const currency = normaliseCurrency(body.currency) || currencyFor(country);
        const amount = item[currency];

        const auth = "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
        const r = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: auth },
          // These notes are written by US and read back in /verify. They are
          // what makes it impossible to pay for one thing and claim another.
          body: JSON.stringify({ amount, currency, notes: { kind, id } }),
        });
        const order = await r.json();
        if (!order || !order.id) return json({ error: "Could not create order", detail: order }, 502, cors);

        return json({
          orderId: order.id, amount, currency,
          keyId: env.RAZORPAY_KEY_ID, name: item.name,
          display: money(currency, amount),
        }, 200, cors);
      }

      // ---- 2) verify the payment, then release the download ----
      if (request.method === "POST" && path === "/verify") {
        const body = await request.json();
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
          return json({ ok: false, error: "Missing payment fields" }, 400, cors);

        // (a) Is this a genuine Razorpay payment? Only your secret key can
        //     produce this signature, so a forged one cannot get past here.
        const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, razorpay_order_id + "|" + razorpay_payment_id);
        if (!timingSafeEqual(expected, razorpay_signature))
          return json({ ok: false, error: "Signature mismatch — payment not verified" }, 400, cors);

        // (b) What was actually paid for? We ask Razorpay, rather than
        //     believing the browser. Without this step someone could pay for
        //     the cheap item and then claim the expensive one.
        const auth = "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
        const orderRes = await fetch(
          "https://api.razorpay.com/v1/orders/" + encodeURIComponent(razorpay_order_id),
          { headers: { Authorization: auth } }
        );
        const order = await orderRes.json();
        if (!order || !order.id) return json({ ok: false, error: "Could not confirm the order" }, 502, cors);

        const kind = (order.notes && order.notes.kind) || "product";
        const id   = (order.notes && order.notes.id) || "";
        const item = kind === "post" ? POSTS[id] : PRODUCTS[id];
        if (!item) return json({ ok: false, error: "Order is not for a known item" }, 400, cors);

        // (c) And was the full price paid? Belt and braces.
        if (Number(order.amount) !== Number(item[order.currency]))
          return json({ ok: false, error: "Amount does not match this item" }, 400, cors);

        if (kind === "post") {
          // Hand back a signed link to OUR download endpoint. The Drive
          // address stays inside the worker and is never sent to the browser.
          const token = await makeToken(env.RAZORPAY_KEY_SECRET, id, razorpay_payment_id);
          return json({
            ok: true, kind, name: item.name,
            url: new URL("/download?t=" + encodeURIComponent(token), request.url).toString(),
          }, 200, cors);
        }

        const link = id === "book" ? env.DOWNLOAD_URL_BOOK : env.DOWNLOAD_URL_BUNDLE;
        if (!link) return json({ ok: false, error: "Download link not configured on server" }, 500, cors);
        return json({ ok: true, kind, url: link, name: item.name }, 200, cors);
      }

      // ---- 3) stream a paid post's PDF to a verified buyer ----
      if (request.method === "GET" && path === "/download") {
        const claim = await readToken(env.RAZORPAY_KEY_SECRET, url.searchParams.get("t") || "");
        if (!claim) return new Response("This download link is invalid or has expired.", { status: 403, headers: cors });

        const post = POSTS[claim.slug];
        const src = pdfUrlFor(claim.slug, env);
        if (!post || !src) return new Response("That post is not available.", { status: 404, headers: cors });

        const upstream = await fetchPdf(src);
        // If Drive returns its own HTML page instead of the file (it does this
        // for very large files), don't show the buyer a broken download —
        // send them to the link itself as a fallback.
        if (!upstream) return Response.redirect(src, 302);

        return new Response(upstream.body, {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="' + post.file + '"',
            "Cache-Control": "private, no-store",
            ...cors,
          },
        });
      }

      return json({ error: "Not found" }, 404, cors);
    } catch (e) {
      return json({ error: "Server error", detail: String(e) }, 500, cors);
    }
  },
};

/* ---------- pricing helpers ---------- */

// India pays in rupees. Everywhere else pays in dollars, and Razorpay then
// offers PayPal (it only shows up for non-INR currencies).
function currencyFor(country) {
  return country === "IN" || country === "" ? "INR" : "USD";
}
function normaliseCurrency(c) {
  c = String(c || "").toUpperCase();
  return c === "INR" || c === "USD" ? c : "";
}
function money(currency, amount) {
  const v = (amount / 100).toFixed(2).replace(/\.00$/, "");
  return currency === "INR" ? "₹" + v : "$" + (amount / 100).toFixed(2);
}
function pricingFor(country, env) {
  const currency = currencyFor(country);
  const out = { country, currency, products: {}, posts: {} };
  for (const key in PRODUCTS) {
    out.products[key] = {
      name: PRODUCTS[key].name,
      INR: money("INR", PRODUCTS[key].INR),
      USD: money("USD", PRODUCTS[key].USD),
    };
  }
  for (const slug in POSTS) {
    out.posts[slug] = {
      name: POSTS[slug].name,
      INR: money("INR", POSTS[slug].INR),
      USD: money("USD", POSTS[slug].USD),
      available: !!pdfUrlFor(slug, env),
    };
  }
  return out;
}

// "india-energy-final" -> env.PDF_INDIA_ENERGY_FINAL
function pdfUrlFor(slug, env) {
  const key = "PDF_" + String(slug).toUpperCase().replace(/-/g, "_");
  return (env[key] || "").trim();
}

/* ---------- download helpers ---------- */

/* Turn whatever link you pasted into something that returns actual PDF bytes.
   A Google Drive "share" link points at a viewer page, not the file, so we
   rewrite it to Drive's direct-download address first. */
async function fetchPdf(src) {
  const candidates = [];
  const driveId = (src.match(/\/d\/([^/?#]+)/) || src.match(/[?&]id=([^&#]+)/) || [])[1];
  if (driveId) {
    candidates.push("https://drive.usercontent.google.com/download?id=" + driveId + "&export=download");
    candidates.push("https://drive.google.com/uc?export=download&id=" + driveId);
  } else {
    candidates.push(src);
  }
  for (const candidate of candidates) {
    try {
      const r = await fetch(candidate, { redirect: "follow" });
      const type = r.headers.get("content-type") || "";
      if (r.ok && !type.includes("text/html")) return r;
    } catch (e) { /* try the next one */ }
  }
  return null;
}

/* ---------- token helpers ----------
   A download link the buyer can keep. It is signed with your Razorpay secret,
   so it cannot be made up, and it carries its own expiry date. */
async function makeToken(secret, slug, paymentId) {
  const payload = b64urlEncode(JSON.stringify({
    slug, pid: paymentId, exp: Date.now() + TOKEN_DAYS * 86400000,
  }));
  return payload + "." + (await hmacHex(secret, payload));
}
async function readToken(secret, token) {
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const expected = await hmacHex(secret, parts[0]);
  if (!timingSafeEqual(expected, parts[1])) return null;
  try {
    const claim = JSON.parse(b64urlDecode(parts[0]));
    if (!claim || !claim.slug || !claim.exp || Date.now() > claim.exp) return null;
    return claim;
  } catch (e) { return null; }
}
function b64urlEncode(s) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/* ---------- general helpers ---------- */
function json(obj, status, cors, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...cors, ...(extra || {}) },
  });
}
async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
