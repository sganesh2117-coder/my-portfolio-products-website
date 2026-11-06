-- D1 schema for iamgani-shop database
-- Paste this into the Cloudflare D1 console to initialize the payment system tables

-- Stores customer information including contact details and consent tracking
CREATE TABLE customers (
  email      TEXT PRIMARY KEY,
  phone      TEXT,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  consent    INTEGER NOT NULL DEFAULT 0,
  source     TEXT
);

-- Stores order records for products, posts, and free items with payment status
CREATE TABLE orders (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL,
  product        TEXT NOT NULL,
  kind           TEXT NOT NULL,           -- 'free' | 'product' | 'post'
  amount         INTEGER NOT NULL,        -- smallest unit; 0 for free
  currency       TEXT NOT NULL,
  status         TEXT NOT NULL,           -- 'created' | 'paid' | 'failed'
  rzp_order_id   TEXT UNIQUE,             -- the idempotency key
  rzp_payment_id TEXT,
  created        INTEGER NOT NULL,
  paid_at        INTEGER,
  email_sent     INTEGER NOT NULL DEFAULT 0
);

-- Index for efficient email-based order lookups
CREATE INDEX idx_orders_email ON orders(email);

-- ---------------------------------------------------------------------------
-- Reviews, added 2026-09.
--
-- Only someone with a paid order for a product may review it, so this table
-- has no notion of a user of its own -- eligibility is read from `orders`
-- every time, fanned out through bundles so a bundle buyer may review each
-- part it delivered. Existing databases need the two ALTER/CREATE statements
-- at the bottom; a fresh one gets everything by running this file.
--
--   status  'pending'   written, awaiting the emailed confirmation click
--           'published' live on the site
--           'hidden'    taken down from /admin/reviews. Never deleted, so the
--                       same person cannot simply post it again.
--   kind    'buyer'     paid for it
--           'download'  took it free. Tagged differently on the page, because
--                       "verified buyer" has to stay true.
-- ---------------------------------------------------------------------------
CREATE TABLE reviews (
  id            TEXT PRIMARY KEY,
  product       TEXT NOT NULL,
  email         TEXT NOT NULL,
  name          TEXT NOT NULL,           -- shown publicly, exactly as typed
  rating        INTEGER NOT NULL,        -- 1..5
  body          TEXT,
  kind          TEXT NOT NULL,           -- 'buyer' | 'download'
  status        TEXT NOT NULL,           -- 'pending' | 'published' | 'hidden'
  featured      INTEGER NOT NULL DEFAULT 0,
  created       INTEGER NOT NULL,
  hidden_reason TEXT
);

-- One review per person per product. A second submission is an edit, not a
-- duplicate, and the worker relies on this constraint to say so.
CREATE UNIQUE INDEX idx_reviews_one_per ON reviews(email, product);
CREATE INDEX idx_reviews_product ON reviews(product, status);

-- Set once by the daily cron so the 7-day "how was it?" email is sent exactly
-- once per order, however many times the cron runs.
ALTER TABLE orders ADD COLUMN review_asked INTEGER NOT NULL DEFAULT 0;

-- Contact-form rate limit (2026-11). The worker creates this itself with
-- CREATE TABLE IF NOT EXISTS on the first message, so running it here is
-- optional. "who" is an HMAC of the sender's IP, never the IP itself; rows
-- older than a day are deleted as new ones arrive.
CREATE TABLE IF NOT EXISTS contact_log (
  who      TEXT NOT NULL,
  created  INTEGER NOT NULL
);
