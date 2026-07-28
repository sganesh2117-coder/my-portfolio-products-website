# Geo-aware pricing + paid blog posts — design

Date: 2026-07-28
Status: approved, implementing
Deadline: live before 08:00 IST 2026-07-29 (Substack post publishes then)

## Problem

1. A reader in Stockholm could not buy the Field Guide — checkout only accepted INR.
   PayPal is now activated on Razorpay, so foreign readers need to see and pay a USD price.
2. The final post of the India Energy Sector series should be paid. Substack can't take
   paid subscribers here (Stripe doesn't operate in India), so the paywall moves to the
   website: Substack shows the preview, an unlock button hands off to the site, payment
   happens there, and only a verified payer receives the full post.

## Key finding: no second payment gateway needed

Razorpay's own International Payments product covers this. Same worker, same API keys,
same HMAC signature verification. The only change is passing `currency: "USD"` with the
amount in cents instead of `currency: "INR"` with paise. Razorpay shows the PayPal button
automatically, and *only* when the currency is not INR — so Indian checkout is untouched.

Confirmed activated in the user's dashboard (screenshot): "Accept International Payments
using PayPal on Razorpay Checkout — Activated", with the note that PayPal can collect in
international currencies only, never INR.

## Security fix (pre-existing bug, must land first)

The live `/verify` reads `product` from the request body and never checks it against the
order that was actually paid for. Buy the ₹399 book, re-send the same valid signature with
`product: "bundle"`, receive the ₹499 bundle. Impact is ₹100 today; once a ₹149 post shares
the endpoint it becomes "pay ₹149, receive the ₹499 bundle".

Fix: `/verify` no longer trusts the client for *what was bought*. It fetches the order back
from Razorpay (`GET /v1/orders/{id}`, basic auth) and reads `notes` — which the worker itself
wrote at order-creation time. Signature proves the payment is genuine; the order's own notes
prove what it was for.

## Decisions

| Decision | Choice | Reason |
|---|---|---|
| Geo source | Cloudflare `request.cf.country` | Free, server-side, edge-resolved, unspoofable from the browser |
| Currencies | INR for `IN`, USD everywhere else | One foreign price to maintain; buyer's bank converts |
| Field Guide | ₹399 / $9.99 | Existing INR price kept |
| Bundle | ₹499 / $12.99 | Same relative step-up as the INR pair |
| Paid post | ₹149 / $9.99 | User's call |
| Manual override | small ₹/$ toggle | VPNs, travelling Indians, NRIs. Abuse risk low — Razorpay rejects foreign cards unless enabled |
| Post delivery | PDF | User's call; reuses the proven Field Guide flow. Account system deferred |
| Preview storage | static HTML page on the site | Public text anyway; instant load, SEO-indexable, no KV namespace to create under deadline |
| Secret storage | Worker env var per post | Fail-closed if unset; no redeploy needed to set it |
| Post content source | `Substack/Paid Posts/IES Part 7 …md` | Cleaned by hand — source has PDF-conversion damage |
| Preview cut | mid-sentence at "…lets them borrow at" | ~48% of the post. User chose knowingly over a ~35% alternative |

## Architecture

### Worker (`Payment System/worker.js`) — single worker, extended

```
GET  /pricing              -> { country, currency, products{}, posts{} }   no-store
GET  /post?slug=…          -> { title, price, available }  — never the PDF URL
POST /create-order         -> { kind:"product"|"post", id, currency? }
                              amount read from server table; notes record kind+id
POST /verify               -> signature check, then order fetched back from Razorpay
                              products: returns DOWNLOAD_URL_BOOK / _BUNDLE (unchanged)
                              posts:    returns a signed /download token
GET  /download?t=…         -> validates token, streams the PDF from Drive as an attachment
```

`/download` is why the Drive URL never reaches the browser: the worker fetches upstream and
pipes the bytes back with `Content-Disposition: attachment`. Falls back to redirecting to the
Drive link if the upstream response isn't a PDF, so a Drive change can't take checkout down.

Token: `base64url({slug,pid,exp}) + "." + HMAC-SHA256(RAZORPAY_KEY_SECRET, payload)`, 365-day
expiry. Stored in `localStorage` so a refresh doesn't cost the buyer their purchase.

**Fail-closed:** if the post's PDF env var is empty, `/pricing` and `/post` report
`available:false` and `/create-order` refuses. The post can go live before the PDF is pasted
in without anyone paying into a void.

### Site

- `Website/posts/india-energy-final.html` — kicker, title, cleaned preview, fade-out,
  paywall card with geo price + toggle, buy button, success state with download button.
- `Website/_redirects` — `/unlock/india-energy-final  /posts/india-energy-final.html  200`
- `Website/js/main.js` — `PAID_POSTS` list; a `Pricing` module that fetches `/pricing` once
  (cached in `sessionStorage`), rewrites every `[data-price]` element, and drives the ₹/$
  toggle (choice in `localStorage`).
- `Website/blog.html` — two sections: **Unlock** (paid, from `PAID_POSTS`) and **Writing**
  (existing Substack feed, with paid titles filtered out so the preview post isn't listed twice).
- Price text on `field-guide.html` / `products.html` / `index.html` becomes `data-price`
  markers **with the rupee price left in the HTML as the default** — Indian visitors (the
  majority) see the right price with zero flicker, and the page stays correct if the worker
  is unreachable.

## Why the paywall can't be bypassed

The full post is a PDF whose URL exists only inside the worker, in an environment variable.
It is returned by exactly one code path: `/verify`, after Razorpay's HMAC signature has been
verified against the secret key **and** the order has been fetched back from Razorpay and
confirmed to be for that specific post at that specific amount. The preview page contains no
trace of it. There is nothing in View Source, no client-side flag, no replayable request.
A reader arriving directly on the site sees exactly what a Substack reader sees.

## Accepted limitations

- A buyer can forward their download link. Mitigated (Drive URL hidden, token expires,
  revocable by rotating the key) but not eliminated. Per-buyer expiring links via R2 is the
  future upgrade; not worth it at current volume.
- Auto-download is unreliable on mobile — iOS Safari blocks programmatic downloads not tied
  to a tap. The visible button is the primary path; auto-download fires where allowed.
- No purchase recovery across devices. User explicitly deferred an account system.

## User's deployment steps

1. Paste `Payment System/worker.js` into the Cloudflare Worker dashboard.
2. Add variable `PDF_INDIA_ENERGY_FINAL` = the Drive share link. Deploy.
3. Drag `Website/` to Netlify.
4. Verify: `/pricing` returns INR from India; the unlock page shows ₹149; a test payment
   returns the PDF.
