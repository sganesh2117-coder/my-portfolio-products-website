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
