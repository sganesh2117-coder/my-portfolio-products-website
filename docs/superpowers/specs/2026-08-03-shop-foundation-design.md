# Shop foundation — free pitch deck, lead capture, email delivery, purchase library

**Date:** 2026-08-03  
**Status:** approved, ready for implementation  
**Feature pass:** foundation (Phase 1)

---

## 1. Goal and rationale

Ganesh has two products: a 70+ company power-sector analysis (existing Field Guide, paid) and a 160+ page pitch deck on the same sector (new, free). The site currently has no mechanism to capture visitor email or store purchase records, creating two critical gaps:

1. **No storage.** The payment worker (`Payment System/worker.js`) has no database, KV, or file bindings. Purchases live only in the Razorpay dashboard and the buyer's browser `localStorage`.
2. **No email.** Nothing in the site sends mail. If a buyer's browser dies between payment completion and the `/verify` call, **the sale vanishes silently with no record and no recovery path.** This is not hypothetical—it is a live defect that costs money today.

This build closes both gaps: email delivery ensures no sale is lost, purchase records enable a passwordless "my purchases" library, and the infrastructure also ships the free pitch deck on platforms that actually capture leads.

## 2. Scope and deferrals

**Deferred by explicit decision (Phase 3 onward):**
- **Cart + bundles.** Defined only once 2–3 paid products exist. Discount ladder is pre-agreed: 2 items 10% / 3–4 items 15% / 5+ items 20%.
- **Inline paywall (Phase 4).** A Substack-style paywall replacing the paid-post PDF—weeks out, deferred pending email infrastructure validation.

**Explicitly out of scope this build:**
- No download tracking or hit counters (tokens remain stateless HMAC).
- No revocation or time-limited access (both demand state infrastructure beyond this foundation).
- No invoicing, GSTIN, or tax breakdown (order confirmation is receipt-only; schema reserved for later).

---

## 3. Architecture

**One new Cloudflare Worker.** Three existing workers remain untouched.

```
Browser ──▶ shop-worker.js  (NEW)
            /lead  /checkout  /verify  /webhook  /download  /library
                │            │             │
             D1 iamgani-shop │          Brevo API
             R2 iamgani-files            (gated off initially)
```

### Why a new worker

The three existing workers (`Payment System/worker.js`, `blog-worker.js`, `youtube-worker.js`) each serve a distinct purpose and are isolated from one another. The payment worker currently handles real money with zero test coverage. Adding a full database, an email provider, and free-product flow to it would create risk: any defect in the new code could crash payments.

The `shop-worker.js` is purpose-built for shop operations. It can be deployed independently, tested thoroughly, and retired or replaced without affecting the income-generating payment stream.

### Bindings and configuration

| Environment variable | Purpose | Status |
|---|---|---|
| `RAZORPAY_KEY_ID` | Public key for Razorpay | User provides |
| `RAZORPAY_KEY_SECRET` | Signing key (secret, never sent to browser) | User provides |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature verification | User provides |
| `BREVO_API_KEY` | Transactional email API (optional, gated) | User provides when ready |
| `EMAIL_ENABLED` | Feature flag; `true` to send mail, `false` to dry-run | Starts `false` |
| `SITE_URL` | Frontend origin for token links | User provides |
| `ALLOWED_ORIGIN` | CORS origin (unset means `*` for public endpoints) | User provides |

| Binding | Type | Purpose |
|---|---|---|
| `DB` | D1 | `iamgani-shop` database (customers, orders tables) |
| `FILES` | R2 | `iamgani-files` bucket (PDFs, images) |

---

## 4. Reliability model: dual-write idempotency

The `/verify` endpoint (browser-driven, after payment) and `/webhook` endpoint (Razorpay server-driven) both attempt to write the same database row, keyed on `orders.rzp_order_id` with a `UNIQUE` constraint. Whichever writes first wins; the second is a no-op.

**This design makes a closed tab during payment survivable:**

1. Buyer completes payment on Razorpay.
2. Razorpay's server immediately fires `/webhook`.
3. Buyer's browser dies before calling `/verify`.
4. Result: webhook wrote the row; buyer's data is safe and mail is sent.

Alternatively, if the webhook fails or is delayed:
1. Buyer's browser calls `/verify` successfully.
2. Row is written, download URL returned to buyer.
3. Webhook eventually arrives and sees `UNIQUE` conflict on `rzp_order_id`.
4. Result: row is not re-written; buyer got their link; no duplicate email.

### Governing rule: mail failure must never cost a download

1. Signed download URL is minted and returned in the HTTP response first.
2. Email send is fire-and-forget via `ctx.waitUntil()`.
3. If email fails but the URL is in the user's hands, the transaction succeeds from their perspective.
4. For free leads, a D1 write failure still returns the download—do not punish a visitor for infrastructure issues.

---

## 5. Data model

### Schema

```sql
CREATE TABLE customers (
  email      TEXT PRIMARY KEY,
  phone      TEXT,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  consent    INTEGER NOT NULL DEFAULT 0,
  source     TEXT
);

CREATE TABLE orders (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL,
  product        TEXT NOT NULL,
  kind           TEXT NOT NULL,           -- 'free' | 'product' | 'post'
  amount         INTEGER NOT NULL,        -- smallest unit; 0 for free
  currency       TEXT NOT NULL,
  status         TEXT NOT NULL,           -- 'created' | 'paid' | 'failed'
  rzp_order_id   TEXT UNIQUE,             -- idempotency key for dual-write
  rzp_payment_id TEXT,
  created        INTEGER NOT NULL,
  paid_at        INTEGER,
  email_sent     INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_orders_email ON orders(email);
```

### Download tokens: stateless HMAC, not state

Download tokens use the exact `makeToken`/`readToken`/`hmacHex`/`timingSafeEqual` scheme proven in the existing payment worker (`worker.js:300–325`). Tokens are **stateless**:

- A signed HMAC over email + expiry, using a server secret.
- No downloads table. No hit counters. No revocation state.
- Validation is cryptographic, not database-dependent.

This keeps the delivery path fast, resilient, and schema-simple. Hit counting and revocation are deferred—simplicity beats features on a security-critical path.

### Prices: server-side only

Prices are never sent to the browser. The frontend `PRODUCTS` array in `Website/js/main.js` carries display metadata only—title, blurb, tags, image, url. When a buyer initiates checkout, `/checkout` fetches the real price server-side from a `PRODUCTS` constant in `shop-worker.js`, preventing tampering.

---

## 6. Routes

| Method | Path | Behaviour |
|---|---|---|
| `GET` | `/` | Health check, returns `{ok: true}`. Unguarded. |
| `POST` | `/lead` | Email + product → upsert customer → insert free order → mint token → return download URL and `{ok, url}` → fire email. |
| `POST` | `/checkout` | Product + email + phone + currency → validate → upsert customer → insert `status:'created'` order → create Razorpay order → return `{orderId, keyId, amount, currency}`. |
| `POST` | `/verify` | HMAC signature check → re-fetch order from Razorpay API → confirm `amount` and `notes.id` match server records (privilege-escalation fix) → insert/update row idempotently on `rzp_order_id` → return download URL → fire email. |
| `POST` | `/webhook` | Verify `X-Razorpay-Signature` header → mark order paid idempotently → fire email. Returns 200 immediately (mail is async). |
| `GET` | `/download?t=<token>` | Verify token HMAC → fetch PDF from R2 → stream with `Content-Disposition: attachment`, `Cache-Control: private, no-store`. |
| `POST` | `/library` | Email → upsert customer → mint 30-minute magic token → fire link email. **Always returns `{ok: true}`** whether or not email exists (no account enumeration). |
| `GET` | `/library?t=<token>` | Verify token HMAC → fetch customer's paid orders → return `[{id, product, amount, currency, paid_at}, …]` as JSON. |
| `OPTIONS` | `/*` | CORS preflight. Returns 204 with `Access-Control-*` headers. |

**Error responses** (all routes except `/` and `/webhook`):
- `400`: malformed request (missing field, bad format, expired token).
- `403`: unauthorized (bad signature, token mismatch).
- `404`: not found (product code doesn't exist).
- `405`: method not allowed (POST on a GET route, etc.).
- `503`: configuration error (env var missing—rare, indicates deployment issue, not user error).

All errors return `{ok: false, error: "message"}` with appropriate headers. Secrets (API keys, tokens, notes IDs) are stripped from error messages before returning to the browser.

---

## 7. Feature flagging and graceful degradation

Email is **not required to ship**. Every email send is guarded by `if (env.EMAIL_ENABLED === "true")`:

- `/lead` returns the download URL whether or not mail sends.
- `/verify` returns the URL whether or not mail sends.
- `/webhook` returns 200 whether or not mail sends.
- `/library` returns the magic link email whether or not it succeeds.

When `EMAIL_ENABLED` is false or `BREVO_API_KEY` is unset, all download and purchase flows work fully—mail simply does not fire. Toggling `EMAIL_ENABLED=true` in the Cloudflare dashboard and redeploying once Brevo is ready is the entire upgrade path. No code change required.

---

## 8. What's ready vs. what the user must complete

### Already done by Ganesh

- `iamgani.com` domain purchased at Cloudflare Registrar, DNS pointed at Netlify (`ganesh-s.netlify.app`), both records set to **DNS only** (grey cloud), Let's Encrypt cert provisioned and verified live.
- R2 bucket `iamgani-files` created; `IES_Power_Pitch_Deck.pdf` uploaded.
- D1 database `iamgani-shop` created, no tables yet.

### Still pending (build must tolerate absence)

- **Brevo account.** Email provider setup—not started yet.
  - Build ships with `EMAIL_ENABLED=false`, so everything works without mail.
  - User creates Brevo account, verifies domain, adds DKIM/DMARC at Cloudflare.
  - User sets `BREVO_API_KEY` in Cloudflare dashboard.
  - User flips `EMAIL_ENABLED=true` and redeploys worker.

---

## 9. Security and privacy notes

### Privilege escalation prevention in `/verify`

A client could submit a tampered `amount` or `product` in the request body to `/verify`, tricking the worker into marking a ₹1000 order as ₹10,000 or assigning a paid product to a free request. The `/verify` route prevents this by:

1. Never trusting client data for `amount`, `product`, or `kind`.
2. Re-fetching the order from Razorpay's API using only the `rzp_order_id` (which the client can have without authority).
3. Reading `notes.kind`, `notes.id`, and `amount` from Razorpay's response.
4. Comparing server-side records against Razorpay's values before marking paid.

This is the same fix documented in the 2026-07-28 geo-pricing design spec (§3.3).

### Email and phone storage (DPDP Act)

The `customers` table stores email and phone. These are collected for:
- Lead capture on the free pitch deck.
- Checkout (email + phone required for orders).
- Purchase library retrieval.

A privacy policy clause for `policies.html` is included in the implementation plan. **Ganesh must read this clause before shipping**—it is not legal advice, and the user is responsible for legal compliance. The clause covers DPDP Act requirements: storage purpose, retention, contact for deletion requests.

---

## 10. Testing and verification

Comprehensive test coverage (Node 18+ harness, zero dependencies) validates:

- Token minting, verification, and expiry.
- Dual-write idempotency (verify then webhook, webhook then verify).
- Razorpay signature verification.
- Tampered amount rejection on `/verify`.
- Graceful degradation when `EMAIL_ENABLED` is false or unset.
- Duplicate lead submissions (second call succeeds, returns URL, no unique-constraint error).
- Account enumeration prevention on `/library` (same response regardless of email existence).

Browser pass confirms:
- Carousel and form interactions.
- Download links work and files are valid.
- Library password-less link flow.
- Page layout at desktop, tablet, and mobile widths.
- No horizontal overflow or layout shift.

End-to-end with real money (₹1 test product via Razorpay test keys):
- Browser-tab closure during payment: webhook writes the row, buyer recovers via magic link.
- Both `/verify` and `/webhook` paths tested explicitly.

---

## 11. Deployment checklist for the user

1. **Brevo.** Create account, verify domain at Brevo, add DKIM/DMARC records to Cloudflare (grey cloud, not proxied).
2. **D1 schema.** Paste the provided `schema.sql` into the Cloudflare D1 console for the `iamgani-shop` database.
3. **Secrets.** Add to Cloudflare Workers:
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `BREVO_API_KEY` (once Brevo is ready)
4. **Deploy `shop-worker.js`.** Bind D1 as `DB` (iamgani-shop), R2 as `FILES` (iamgani-files).
5. **Webhook.** Razorpay dashboard → Webhooks → add the worker URL, event `payment.captured`, copy the signing secret into `RAZORPAY_WEBHOOK_SECRET`.
6. **Frontend config.** Add `shopWorkerUrl` to `CONFIG` in `Website/js/main.js`, paste the deployed worker URL, redeploy to Netlify.
7. **Enable email.** Once Brevo domain verification is complete, set `EMAIL_ENABLED=true` in Cloudflare and redeploy the worker.
8. **Optional: API subdomain.** Route both workers to `api.iamgani.com` for cleaner branding and to fix the known edge-cache no-op on `*.workers.dev`.

---
