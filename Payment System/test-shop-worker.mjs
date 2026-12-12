/* Test harness for shop-worker.js. Run with:
     node "Payment System/test-shop-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response/crypto.subtle/btoa). */

import worker, {
  hmacHex,
  timingSafeEqual,
  b64urlEncode,
  b64urlDecode,
  makeToken,
  readToken,
  mintDownloadToken,
  mintLibraryToken,
  mintReviewToken,
} from "./shop-worker.js";

let pass = 0,
  fail = 0;
function check(name, ok, detail) {
  if (ok) {
    pass++;
    console.log("  PASS  " + name);
  } else {
    fail++;
    console.log("  FAIL  " + name + (detail ? "  -> " + detail : ""));
  }
}
function eq(name, actual, expected) {
  check(name, actual === expected, "got " + JSON.stringify(actual) + ", want " + JSON.stringify(expected));
}

/* ------------------------------------------------------------------
   Fake D1 — enough of prepare().bind().first()/.all()/.run() to make
   the exact queries shop-worker.js issues work, backed by an in-memory
   Map (customers, keyed by email) and array (orders). UNIQUE constraints
   that the real schema.sql declares (customers.email primary key,
   orders.id primary key, orders.rzp_order_id unique-when-not-null) are
   enforced here too, so a worker bug that forgets to upsert would fail
   these tests exactly like it would fail against real D1.
------------------------------------------------------------------ */
function makeFakeD1() {
  const customers = new Map();
  const orders = [];
  // reviews.(email, product) is UNIQUE in schema.sql; enforced on insert below
  // so a worker that forgot to check for an existing row would fail here too.
  const reviews = [];
  // rate_log: rows of { who, created } for overLimit(), the shared rate limit.
  const rateLog = [];

  // Race-mode rendezvous: used ONLY by the deliberate concurrency test below
  // to make two "concurrent" readers of orders-by-rzp_order_id genuinely
  // overlap, instead of hoping wall-clock scheduling happens to interleave
  // them. Off (the default) for every other test, where this read behaves
  // like a normal, instant, uncontended lookup with no added delay.
  let raceMode = false;
  let raceWaitingResolve = null;
  async function rendezvousForRace() {
    if (raceWaitingResolve) {
      // Second arrival: release the first caller, then read immediately
      // ourselves -- this is the instant both reads are "in flight" at once.
      const release = raceWaitingResolve;
      raceWaitingResolve = null;
      release();
      return;
    }
    // First arrival: wait to be released by a second caller. The fallback
    // timeout only guards against hanging if no second caller ever shows up.
    await new Promise((resolve) => {
      raceWaitingResolve = resolve;
      setTimeout(resolve, 50);
    });
  }

  function findOrderByRzp(id) {
    return orders.find((o) => o.rzp_order_id === id) || null;
  }

  function prepare(sql) {
    const s = sql.replace(/\s+/g, " ").trim();
    // Real D1 lets you call first()/all()/run() straight off prepare() when a
    // statement has no placeholders -- the summary queries do exactly that.
    // Exposing the same shape here keeps the fake honest about what the real
    // driver accepts, rather than forcing the worker into a needless .bind().
    return Object.assign(statement(s, []), {
      bind(...params) {
        return statement(s, params);
      },
    });
  }

  function statement(s, params) {
    {
      {
        return {
          async first() {
            if (s.startsWith("SELECT * FROM customers WHERE email = ?")) {
              const [email] = params;
              return customers.get(email) || null;
            }
            if (s.startsWith("SELECT * FROM orders WHERE rzp_order_id = ?")) {
              if (raceMode) await rendezvousForRace();
              const [id] = params;
              const row = findOrderByRzp(id);
              // A real D1 .first() hands back a fresh snapshot object, not a
              // live reference into server-side table state -- copy it so a
              // later mutation to the underlying row (e.g. the other racing
              // caller's UPDATE) can't retroactively change what an
              // already-completed read appears to have seen. Without this,
              // object aliasing would quietly mask the exact TOCTOU race
              // this fake exists to let tests prove is closed.
              return row ? { ...row } : null;
            }
            if (s.startsWith("SELECT * FROM reviews WHERE email = ? AND product = ?") ||
                s.startsWith("SELECT id FROM reviews WHERE email = ? AND product = ?")) {
              const [email, product] = params;
              const row = reviews.find((r) => r.email === email && r.product === product);
              return row ? { ...row } : null;
            }
            if (s.startsWith("SELECT COUNT(*) AS n FROM rate_log WHERE who = ? AND created > ?")) {
              const [who, after] = params;
              return { n: rateLog.filter((r) => r.who === who && r.created > after).length };
            }
            throw new Error("fake D1 first(): unrecognized SQL: " + s);
          },
          async all() {
            if (s.startsWith("SELECT * FROM orders WHERE email = ? AND status = 'paid'")) {
              const [email] = params;
              const rows = orders.filter((o) => o.email === email && o.status === "paid");
              rows.sort((a, b) => b.created - a.created);
              return { results: rows };
            }
            if (s.startsWith("SELECT email, product, kind FROM orders WHERE status = 'paid'")) {
              return { results: orders.filter((o) => o.status === "paid").map((o) => ({ ...o })) };
            }
            if (s.startsWith("SELECT id, email, product FROM orders WHERE status = 'paid' AND review_asked = 0")) {
              const [oldest, newest, limit] = params;
              const rows = orders
                .filter((o) => o.status === "paid" && !o.review_asked && o.paid_at >= oldest && o.paid_at <= newest)
                .sort((a, b) => a.paid_at - b.paid_at)
                .slice(0, limit);
              return { results: rows.map((o) => ({ ...o })) };
            }
            if (s.startsWith("SELECT id, name, rating, body, kind, featured, created FROM reviews WHERE product = ?")) {
              const [product] = params;
              const rows = reviews
                .filter((r) => r.product === product && r.status === "published")
                .sort((a, b) => (b.featured - a.featured) || (b.created - a.created));
              return { results: rows.map((r) => ({ ...r })) };
            }
            if (s.startsWith("SELECT product, name, rating, body, kind, featured, created FROM reviews WHERE status = 'published'")) {
              return { results: reviews.filter((r) => r.status === "published").map((r) => ({ ...r })) };
            }
            if (s.startsWith("SELECT * FROM reviews ORDER BY created DESC")) {
              return { results: reviews.slice().sort((a, b) => b.created - a.created).map((r) => ({ ...r })) };
            }
            throw new Error("fake D1 all(): unrecognized SQL: " + s);
          },
          async run() {
            if (s.startsWith("INSERT INTO customers")) {
              const [email, phone, first_seen, last_seen, consent, source] = params;
              if (customers.has(email)) throw new Error("UNIQUE constraint failed: customers.email");
              customers.set(email, { email, phone, first_seen, last_seen, consent, source });
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE customers SET phone = ?")) {
              const [phone, last_seen, consent, email] = params;
              const row = customers.get(email);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.phone = phone;
              row.last_seen = last_seen;
              row.consent = consent;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("INSERT INTO orders")) {
              const [id, email, product, kind, amount, currency, status, rzp_order_id, rzp_payment_id, created, paid_at] = params;
              if (orders.some((o) => o.id === id)) throw new Error("UNIQUE constraint failed: orders.id");
              if (rzp_order_id != null && orders.some((o) => o.rzp_order_id === rzp_order_id))
                throw new Error("UNIQUE constraint failed: orders.rzp_order_id");
              orders.push({
                id, email, product, kind, amount, currency, status,
                rzp_order_id, rzp_payment_id, created, paid_at, email_sent: 0,
                review_asked: 0,
              });
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("INSERT INTO reviews")) {
              const [id, product, email, name, rating, body, kind, status, created] = params;
              if (reviews.some((r) => r.email === email && r.product === product))
                throw new Error("UNIQUE constraint failed: reviews.email, reviews.product");
              reviews.push({ id, product, email, name, rating, body, kind, status, featured: 0, created, hidden_reason: null });
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE reviews SET name = ?")) {
              const [name, rating, body, kind, status, created, id] = params;
              const row = reviews.find((r) => r.id === id);
              if (!row) return { success: true, meta: { changes: 0 } };
              Object.assign(row, { name, rating, body, kind, status, created });
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE reviews SET status = 'published' WHERE email = ?")) {
              const [email, product] = params;
              const row = reviews.find((r) => r.email === email && r.product === product && r.status === "pending");
              if (!row) return { success: true, meta: { changes: 0 } };
              row.status = "published";
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE reviews SET status = 'hidden'")) {
              const [reason, id] = params;
              const row = reviews.find((r) => r.id === id);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.status = "hidden";
              row.hidden_reason = reason;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE reviews SET status = 'published', hidden_reason = NULL WHERE id = ?")) {
              const [id] = params;
              const row = reviews.find((r) => r.id === id);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.status = "published";
              row.hidden_reason = null;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("DELETE FROM reviews WHERE id = ?")) {
              const [id] = params;
              const at = reviews.findIndex((r) => r.id === id);
              if (at < 0) return { success: true, meta: { changes: 0 } };
              reviews.splice(at, 1);
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE reviews SET featured = ?")) {
              const [featured, id] = params;
              const row = reviews.find((r) => r.id === id);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.featured = featured;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE orders SET review_asked = 1")) {
              const [id] = params;
              const row = orders.find((o) => o.id === id);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.review_asked = 1;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("UPDATE orders SET status = 'paid'")) {
              // Mirrors the real query's "AND status != 'paid'" guard: this
              // whole check-and-flip is one synchronous block (no await in
              // between), so it genuinely enforces that only the FIRST
              // caller to reach here for a given rzp_order_id can ever
              // observe changes:1 -- exactly the atomicity the real UPDATE
              // gets from D1/SQLite itself.
              const [rzp_payment_id, paid_at, rzp_order_id] = params;
              const row = findOrderByRzp(rzp_order_id);
              if (!row || row.status === "paid") return { success: true, meta: { changes: 0 } };
              row.status = "paid";
              row.rzp_payment_id = rzp_payment_id;
              row.paid_at = paid_at;
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("CREATE TABLE IF NOT EXISTS rate_log")) {
              return { success: true, meta: { changes: 0 } };
            }
            if (s.startsWith("INSERT INTO rate_log")) {
              const [who, created] = params;
              rateLog.push({ who, created });
              return { success: true, meta: { changes: 1 } };
            }
            if (s.startsWith("DELETE FROM rate_log WHERE created < ?")) {
              const [before] = params;
              const keep = rateLog.filter((r) => r.created >= before);
              const changes = rateLog.length - keep.length;
              rateLog.splice(0, rateLog.length, ...keep);
              return { success: true, meta: { changes } };
            }
            throw new Error("fake D1 run(): unrecognized SQL: " + s);
          },
        };
      }
    }
  }

  return {
    prepare,
    _customers: customers,
    _orders: orders,
    _reviews: reviews,
    _rateLog: rateLog,
    _setRaceMode(v) {
      raceMode = v;
    },
  };
}

/* ------------------------------------------------------------------
   Fake R2 — a Map<key, {body,size}>. get() returns null when missing,
   matching the real binding's contract that handleDownload relies on.
------------------------------------------------------------------ */
function makeFakeR2(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, { body: value });
    },
    _store: store,
  };
}

/* ------------------------------------------------------------------
   Fake Razorpay + Brevo over a stubbed global fetch.
------------------------------------------------------------------ */
let rzpOrders, rzpCounter, emailCalls, fetchCalls;
function resetFakes() {
  rzpOrders = new Map();
  rzpCounter = 0;
  emailCalls = [];
  fetchCalls = [];
}
resetFakes();

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  fetchCalls.push(u);

  if (u === "https://api.razorpay.com/v1/orders" && opts && opts.method === "POST") {
    const body = JSON.parse(opts.body);
    rzpCounter++;
    const id = "order_" + rzpCounter;
    const order = { id, amount: body.amount, currency: body.currency, notes: body.notes, status: "created" };
    rzpOrders.set(id, order);
    return new Response(JSON.stringify(order), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (u.startsWith("https://api.razorpay.com/v1/orders/")) {
    const id = decodeURIComponent(u.split("/v1/orders/")[1]);
    const order = rzpOrders.get(id);
    if (!order)
      return new Response(JSON.stringify({ error: { description: "not found" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    return new Response(JSON.stringify(order), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (u === "https://api.brevo.com/v3/smtp/email") {
    emailCalls.push(JSON.parse(opts.body));
    return new Response(JSON.stringify({ messageId: "fake-" + emailCalls.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response("not found", { status: 404 });
};

function freshEnv(overrides) {
  return Object.assign(
    {
      DB: makeFakeD1(),
      FILES: makeFakeR2({ "IES_Power_Pitch_Deck.pdf": { body: "PDF-BYTES-HERE" } }),
      RAZORPAY_KEY_ID: "rzp_test_key",
      RAZORPAY_KEY_SECRET: "test_secret_abc",
      RAZORPAY_WEBHOOK_SECRET: "webhook_secret_xyz",
      BREVO_API_KEY: "brevo_test_key",
      EMAIL_ENABLED: "true",
      SITE_URL: "https://iamgani.com",
    },
    overrides || {}
  );
}

const waited = [];
const ctx = { waitUntil: (p) => waited.push(p) };

async function call(env, opts = {}) {
  const method = opts.method || "GET";
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  const init = { method, headers };
  if (opts.body !== undefined) init.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
  const req = new Request("https://shop.example.com" + (opts.path || "/"), init);
  const res = await worker.fetch(req, env, ctx);
  await Promise.all(waited.splice(0));
  return res;
}

/* The admin page's buttons are forms, so its actions are POSTs carrying a
   url-encoded body rather than links carrying a query string. */
async function adminPost(env, key, action, id, extra = {}) {
  const form = new URLSearchParams({ key, action, id, ...extra });
  // Note: URLSearchParams percent-encodes for us, which is exactly the point
  // of moving the key out of the query string and into a POST body.
  return call(env, {
    method: "POST",
    path: "/admin/reviews",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
}

/* ==================================================================
   Token helpers
================================================================== */
console.log("\n-- token helpers: HMAC/base64url plumbing --");
{
  const h = await hmacHex("secret", "hello");
  check("hmacHex returns hex", /^[0-9a-f]{64}$/.test(h), h);
  check("timingSafeEqual true", timingSafeEqual("abc", "abc") === true);
  check("timingSafeEqual false (different)", timingSafeEqual("abc", "abd") === false);
  check("timingSafeEqual false (length)", timingSafeEqual("abc", "abcd") === false);
  eq("b64url roundtrip", b64urlDecode(b64urlEncode("hello world")), "hello world");
  check("b64url has no +/=", !/[+/=]/.test(b64urlEncode(">>>???")));
}

console.log("\n-- download token: mint -> verify -> expiry --");
{
  const secret = "shhh";
  const token = await mintDownloadToken(secret, "deck");
  const claim = await readToken(secret, token);
  check("valid token decodes", !!claim, JSON.stringify(claim));
  eq("claim.id", claim.id, "deck");

  const badSig = token.split(".")[0] + ".deadbeef";
  eq("tampered signature rejected", await readToken(secret, badSig), null);
  eq("wrong secret rejected", await readToken("othersecret", token), null);

  const savedNow = Date.now;
  Date.now = () => savedNow() + 366 * 86400000; // 366 days later -> past the 365-day expiry
  eq("expired token rejected", await readToken(secret, token), null);
  Date.now = savedNow;
}

console.log("\n-- library token: mint -> verify -> expiry --");
{
  const secret = "shhh2";
  const token = await mintLibraryToken(secret, "buyer@example.com");
  const claim = await readToken(secret, token);
  eq("claim.email", claim.email, "buyer@example.com");

  const savedNow = Date.now;
  Date.now = () => savedNow() + 31 * 60000; // 31 minutes later -> past the 30-minute expiry
  eq("expired library token rejected", await readToken(secret, token), null);
  Date.now = savedNow;
}

/* ==================================================================
   Worker: basic routing
================================================================== */
console.log("\n-- worker: basic routing --");
{
  resetFakes();
  const env = freshEnv();
  const health = await call(env, { path: "/" });
  eq("GET / -> 200", health.status, 200);
  eq("GET / ok:true", (await health.json()).ok, true);

  const opt = await call(env, { method: "OPTIONS", path: "/lead" });
  eq("OPTIONS -> 204", opt.status, 204);
  eq("OPTIONS CORS", opt.headers.get("Access-Control-Allow-Origin"), "*");

  const notFound = await call(env, { path: "/nope" });
  eq("unknown path -> 404", notFound.status, 404);

  const wrongMethod = await call(env, { method: "GET", path: "/lead" });
  eq("GET on POST-only route -> 405", wrongMethod.status, 405);

  const scoped = await call(freshEnv({ ALLOWED_ORIGIN: "https://iamgani.com" }), { path: "/" });
  eq("ALLOWED_ORIGIN honoured", scoped.headers.get("Access-Control-Allow-Origin"), "https://iamgani.com");
}

/* ==================================================================
   /lead
================================================================== */
console.log("\n-- worker: /lead happy path --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, { method: "POST", path: "/lead", body: { email: "Lead@Example.com", product: "deck", consent: true } });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  check("url present", typeof body.url === "string" && body.url.includes("/download?t="), body.url);
  eq("one email sent", emailCalls.length, 1);
  eq("one order row created", env.DB._orders.length, 1);
  eq("order kind free", env.DB._orders[0].kind, "free");
  eq("order status paid", env.DB._orders[0].status, "paid");
  eq("order amount 0", env.DB._orders[0].amount, 0);
  eq("customer stored lowercased", env.DB._customers.has("lead@example.com"), true);
}

console.log("\n-- worker: /lead with empty product is rejected --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, { method: "POST", path: "/lead", body: { email: "x@example.com", product: "" } });
  eq("status 400", res.status, 400);
  eq("ok false", (await res.json()).ok, false);
  eq("no order row written", env.DB._orders.length, 0);
}

console.log("\n-- worker: /lead notify-only product (no FILES entry) captures the lead but mints no download --");
{
  // "notify-single-company" is the products.html "Coming soon" card's
  // notify-me product key -- there is no R2 object for it yet (it has no
  // FILES entry, unlike "deck"), so this must NOT be treated as an error.
  // The lead should still be captured (customer + order rows), just with a
  // different response shape and a different email than the download-ready
  // path below.
  resetFakes();
  const env = freshEnv();
  const res = await call(env, {
    method: "POST", path: "/lead",
    body: { email: "notify@example.com", product: "notify-single-company", consent: true },
  });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  eq("notify true", body.notify, true);
  check("no url field on the notify-only response", body.url === undefined, JSON.stringify(body));
  eq("one email sent", emailCalls.length, 1);
  eq("one order row created", env.DB._orders.length, 1);
  eq("order product recorded", env.DB._orders[0].product, "notify-single-company");
  eq("order kind free", env.DB._orders[0].kind, "free");
  eq("order status paid", env.DB._orders[0].status, "paid");
  eq("order amount 0", env.DB._orders[0].amount, 0);
  eq("customer stored", env.DB._customers.has("notify@example.com"), true);
}

console.log("\n-- worker: /lead notify-only product, EMAIL_ENABLED=false -> still succeeds, Brevo never called --");
{
  resetFakes();
  const env = freshEnv({ EMAIL_ENABLED: "false" });
  const before = emailCalls.length;
  const res = await call(env, {
    method: "POST", path: "/lead",
    body: { email: "notify-noemail@example.com", product: "notify-single-company" },
  });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  eq("notify true", body.notify, true);
  eq("no email sent", emailCalls.length, before);
  eq("order row still written", env.DB._orders.length, 1);
}

console.log("\n-- worker: /lead same email twice succeeds (no unique-constraint error) --");
{
  resetFakes();
  const env = freshEnv();
  const first = await call(env, { method: "POST", path: "/lead", body: { email: "dup@example.com", product: "deck" } });
  const second = await call(env, { method: "POST", path: "/lead", body: { email: "dup@example.com", product: "deck" } });
  eq("first call 200", first.status, 200);
  eq("second call 200", second.status, 200);
  const secondBody = await second.json();
  eq("second call ok true", secondBody.ok, true);
  check("second call still returns url", typeof secondBody.url === "string" && secondBody.url.length > 0);
  eq("exactly one customer row", env.DB._customers.size, 1);
  eq("two order rows (one per lead submission)", env.DB._orders.length, 2);
}

console.log("\n-- worker: EMAIL_ENABLED=false -> /lead still returns url, Brevo never called --");
{
  resetFakes();
  const env = freshEnv({ EMAIL_ENABLED: "false" });
  const before = emailCalls.length;
  const res = await call(env, { method: "POST", path: "/lead", body: { email: "noemail@example.com", product: "deck" } });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  check("url still returned", typeof body.url === "string" && body.url.length > 0);
  eq("no email sent", emailCalls.length, before);
}

console.log("\n-- worker: EMAIL_ENABLED unset -> same as false --");
{
  resetFakes();
  const env = freshEnv({ EMAIL_ENABLED: undefined });
  delete env.EMAIL_ENABLED;
  const before = emailCalls.length;
  const res = await call(env, { method: "POST", path: "/lead", body: { email: "nokey@example.com", product: "deck" } });
  eq("ok true", (await res.json()).ok, true);
  eq("no email sent", emailCalls.length, before);
}

/* ==================================================================
   /checkout
================================================================== */
console.log("\n-- worker: /checkout validation --");
{
  resetFakes();
  const env = freshEnv();
  const noPhone = await call(env, { method: "POST", path: "/checkout", body: { email: "a@example.com", product: "book" } });
  eq("missing phone -> 400", noPhone.status, 400);

  const badItem = await call(env, { method: "POST", path: "/checkout", body: { email: "a@example.com", phone: "999", product: "nope" } });
  eq("unknown item -> 400", badItem.status, 400);

  const noKeys = await call(freshEnv({ RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "" }), {
    method: "POST", path: "/checkout", body: { email: "a@example.com", phone: "999", product: "book" },
  });
  eq("missing razorpay keys -> 503", noKeys.status, 503);
}

console.log("\n-- worker: /checkout happy path creates a 'created' order keyed on rzp order id --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "Buyer@Example.com", phone: "9999999999", product: "book" },
  });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  eq("amount matches server-side ITEMS table", body.amount, 29900);
  eq("currency default INR", body.currency, "INR");
  check("orderId present", typeof body.orderId === "string" && body.orderId.length > 0);
  eq("keyId echoed", body.keyId, "rzp_test_key");
  eq("one order row, status created", env.DB._orders[0].status, "created");
  eq("order row's rzp_order_id matches", env.DB._orders[0].rzp_order_id, body.orderId);
}

/* ==================================================================
   /verify
================================================================== */
async function checkoutBook(env, email) {
  const res = await call(env, {
    method: "POST", path: "/checkout",
    body: { email, phone: "9999999999", product: "book" },
  });
  return res.json();
}

console.log("\n-- worker: /verify missing fields --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, { method: "POST", path: "/verify", body: {} });
  eq("status 400", res.status, 400);
}

console.log("\n-- worker: /verify bad signature is rejected --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "sig-test@example.com");
  const res = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: "pay_1", razorpay_signature: "not-the-real-signature" },
  });
  const body = await res.json();
  eq("status 400", res.status, 400);
  eq("ok false", body.ok, false);
  eq("order stays 'created'", env.DB._orders.find((o) => o.rzp_order_id === order.orderId).status, "created");
}

console.log("\n-- worker: /verify rejects tampered amount (server-side item table mismatch) --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "tamper@example.com");
  // Simulate the order-on-Razorpay's-side amount not matching what our ITEMS
  // table expects for this item -- exactly the scenario the privilege-
  // escalation fix must catch, since /verify reads amount from Razorpay's
  // own record, never from the client body.
  const rzpOrder = rzpOrders.get(order.orderId);
  rzpOrder.amount = 1; // nowhere near the real ₹399 price
  const paymentId = "pay_tamper";
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);
  const res = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  });
  const body = await res.json();
  eq("status 400", res.status, 400);
  eq("ok false", body.ok, false);
  eq("order stays 'created'", env.DB._orders.find((o) => o.rzp_order_id === order.orderId).status, "created");
}

console.log("\n-- worker: /verify happy path returns a working download url and sends one email --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "verify-happy@example.com");
  const paymentId = "pay_happy";
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);
  const before = emailCalls.length;
  const res = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  });
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok true", body.ok, true);
  check("url present", typeof body.url === "string" && body.url.includes("/download?t="));
  eq("exactly one email sent", emailCalls.length - before, 1);
  eq("order now 'paid'", env.DB._orders.find((o) => o.rzp_order_id === order.orderId).status, "paid");
}

/* ==================================================================
   Dual-write idempotency: /verify + /webhook must agree on exactly
   one row and exactly one email, regardless of arrival order.
================================================================== */
function webhookBodyFor(paymentId, orderId, amount, currency) {
  return JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: orderId, amount, currency } } },
  });
}

console.log("\n-- worker: /verify then /webhook -> one row, one email --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "verify-then-webhook@example.com");
  const paymentId = "pay_vw";
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);

  const before = emailCalls.length;
  const verifyRes = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  });
  eq("verify ok", (await verifyRes.json()).ok, true);
  eq("one email after verify", emailCalls.length - before, 1);

  const rawBody = webhookBodyFor(paymentId, order.orderId, order.amount, order.currency);
  const webhookSig = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
  const webhookRes = await call(env, {
    method: "POST", path: "/webhook", body: rawBody,
    headers: { "X-Razorpay-Signature": webhookSig },
  });
  eq("webhook status 200", webhookRes.status, 200);
  eq("webhook ok true", (await webhookRes.json()).ok, true);
  eq("still exactly one email", emailCalls.length - before, 1);
  eq("still exactly one order row for this rzp_order_id", env.DB._orders.filter((o) => o.rzp_order_id === order.orderId).length, 1);
}

console.log("\n-- worker: /webhook then /verify (reverse order) -> same guarantee --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "webhook-then-verify@example.com");
  const paymentId = "pay_wv";

  const before = emailCalls.length;
  const rawBody = webhookBodyFor(paymentId, order.orderId, order.amount, order.currency);
  const webhookSig = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
  const webhookRes = await call(env, {
    method: "POST", path: "/webhook", body: rawBody,
    headers: { "X-Razorpay-Signature": webhookSig },
  });
  eq("webhook ok true", (await webhookRes.json()).ok, true);
  eq("one email after webhook", emailCalls.length - before, 1);
  eq("order already 'paid' after webhook", env.DB._orders.find((o) => o.rzp_order_id === order.orderId).status, "paid");

  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);
  const verifyRes = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  });
  const verifyBody = await verifyRes.json();
  eq("verify still returns 200", verifyRes.status, 200);
  eq("verify still returns ok true", verifyBody.ok, true);
  check("verify still returns a working url", typeof verifyBody.url === "string" && verifyBody.url.includes("/download?t="));
  eq("no second email", emailCalls.length - before, 1);
  eq("still exactly one order row", env.DB._orders.filter((o) => o.rzp_order_id === order.orderId).length, 1);
}

console.log("\n-- worker: /verify and /webhook fired CONCURRENTLY for the same order -> exactly one email, one transition (closes the TOCTOU race) --");
{
  // The original bug: markPaidIdempotent did a SELECT to read status, THEN
  // a separate UPDATE. Under genuine concurrency, both /verify and /webhook
  // could read status:'created' before either UPDATE committed, both derive
  // firstTime:true, and both send an email. Promise.all (not sequential
  // awaits) is what actually exercises that race -- both handlers race
  // through their own awaits (hmac, the fake Razorpay fetch) toward the
  // same rzp_order_id with neither having committed first.
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "race-test@example.com");
  const paymentId = "pay_race";
  const verifySignature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);
  const rawBody = webhookBodyFor(paymentId, order.orderId, order.amount, order.currency);
  const webhookSig = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);

  const before = emailCalls.length;
  env.DB._setRaceMode(true); // force the two reads below to genuinely overlap
  const [verifyRes, webhookRes] = await Promise.all([
    call(env, {
      method: "POST", path: "/verify",
      body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: verifySignature },
    }),
    call(env, {
      method: "POST", path: "/webhook", body: rawBody,
      headers: { "X-Razorpay-Signature": webhookSig },
    }),
  ]);
  env.DB._setRaceMode(false);

  eq("verify status 200", verifyRes.status, 200);
  eq("webhook status 200", webhookRes.status, 200);
  eq("exactly one email sent despite concurrent verify+webhook", emailCalls.length - before, 1);
  eq(
    "exactly one order row for this rzp_order_id, and it's 'paid'",
    env.DB._orders.filter((o) => o.rzp_order_id === order.orderId && o.status === "paid").length,
    1
  );
}

console.log("\n-- worker: bad webhook signature rejected --");
{
  resetFakes();
  const env = freshEnv();
  const order = await checkoutBook(env, "bad-webhook-sig@example.com");
  const rawBody = webhookBodyFor("pay_bad", order.orderId, order.amount, order.currency);
  const res = await call(env, {
    method: "POST", path: "/webhook", body: rawBody,
    headers: { "X-Razorpay-Signature": "0".repeat(64) },
  });
  eq("status 400", res.status, 400);
  eq("order unaffected", env.DB._orders.find((o) => o.rzp_order_id === order.orderId).status, "created");
}

console.log("\n-- worker: EMAIL_ENABLED=false -> /verify still returns url, Brevo never called --");
{
  resetFakes();
  const env = freshEnv({ EMAIL_ENABLED: "false" });
  const order = await checkoutBook(env, "noemail-verify@example.com");
  const paymentId = "pay_noemail";
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, order.orderId + "|" + paymentId);
  const before = emailCalls.length;
  const res = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: order.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  });
  const body = await res.json();
  eq("ok true", body.ok, true);
  check("url still returned", typeof body.url === "string" && body.url.length > 0);
  eq("no email sent", emailCalls.length, before);
}

/* ==================================================================
   /download
================================================================== */
console.log("\n-- worker: /download streams the right R2 object --");
{
  resetFakes();
  const env = freshEnv();
  const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "deck");
  const res = await call(env, { path: "/download?t=" + encodeURIComponent(token) });
  eq("status 200", res.status, 200);
  eq("content-type pdf", res.headers.get("Content-Type"), "application/pdf");
  check("content-disposition attachment", (res.headers.get("Content-Disposition") || "").includes("attachment"));
  eq("cache-control private no-store", res.headers.get("Cache-Control"), "private, no-store");
  eq("body forwarded from R2", await res.text(), "PDF-BYTES-HERE");
}

console.log("\n-- worker: /download rejects invalid/expired token --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, { path: "/download?t=not-a-real-token" });
  eq("status 403", res.status, 403);

  const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "deck");
  const savedNow = Date.now;
  Date.now = () => savedNow() + 366 * 86400000;
  const expiredRes = await call(env, { path: "/download?t=" + encodeURIComponent(token) });
  eq("expired -> 403", expiredRes.status, 403);
  Date.now = savedNow;
}

console.log("\n-- worker: /download 404s when the R2 object is missing --");
{
  resetFakes();
  const env = freshEnv();
  env.FILES._store.delete("IES_Power_Pitch_Deck.pdf");
  const token = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "deck");
  const res = await call(env, { path: "/download?t=" + encodeURIComponent(token) });
  eq("status 404", res.status, 404);
}

console.log("\n-- worker: /lead -> download token -> /download round-trips against the REAL uploaded R2 object key --");
{
  // This is the test that would have caught the original FILES.deck
  // mismatch: it proves /lead's token, once redeemed at /download, actually
  // resolves against the exact R2 object key the design doc says is
  // uploaded to the iamgani-files bucket ("IES_Power_Pitch_Deck.pdf"), not
  // some other placeholder path.
  resetFakes();
  const env = freshEnv();
  const getCalls = [];
  const realGet = env.FILES.get.bind(env.FILES);
  env.FILES.get = async (key) => {
    getCalls.push(key);
    return realGet(key);
  };

  const leadRes = await call(env, { method: "POST", path: "/lead", body: { email: "roundtrip@example.com", product: "deck" } });
  const leadBody = await leadRes.json();
  eq("lead status 200", leadRes.status, 200);
  const token = new URL(leadBody.url).searchParams.get("t");

  const downloadRes = await call(env, { path: "/download?t=" + encodeURIComponent(token) });
  eq("download status 200 (not 404)", downloadRes.status, 200);
  eq("download body resolves from R2", await downloadRes.text(), "PDF-BYTES-HERE");
  check(
    "R2 .get() called with FILES.deck's real key",
    getCalls.includes("IES_Power_Pitch_Deck.pdf"),
    JSON.stringify(getCalls)
  );
}

/* ==================================================================
   /library
================================================================== */
console.log("\n-- worker: /library POST returns identical shape whether or not the email has orders --");
{
  resetFakes();
  const env = freshEnv();
  await call(env, { method: "POST", path: "/lead", body: { email: "has-orders@example.com", product: "deck" } });

  const before = emailCalls.length;
  const resWithOrders = await call(env, { method: "POST", path: "/library", body: { email: "has-orders@example.com" } });
  const bodyWithOrders = await resWithOrders.json();

  const resNoOrders = await call(env, { method: "POST", path: "/library", body: { email: "never-seen@example.com" } });
  const bodyNoOrders = await resNoOrders.json();

  eq("same status for existing customer", resWithOrders.status, 200);
  eq("same status for unknown email", resNoOrders.status, 200);
  eq(
    "identical response shape",
    JSON.stringify(Object.keys(bodyWithOrders).sort()),
    JSON.stringify(Object.keys(bodyNoOrders).sort())
  );
  eq("identical response value", JSON.stringify(bodyWithOrders), JSON.stringify(bodyNoOrders));
  eq("an email attempt was made for both (no enumeration signal)", emailCalls.length - before, 2);
}

console.log("\n-- worker: /library POST mails a magic link pointed at the SITE's origin and the pretty /my-library path, not this worker's own request origin/route --");
{
  // Regression test for the bug where the magic link was built from this
  // worker's OWN request URL (new URL(path, url)) instead of env.SITE_URL,
  // and pointed at "/library" (this worker's own JSON route) instead of the
  // pretty "/my-library" path that Website/_redirects maps to library.html.
  // Either mistake means the emailed link resolves to raw JSON instead of
  // the purchase-library page.
  resetFakes();
  const env = freshEnv(); // freshEnv() sets SITE_URL: "https://iamgani.com"
  const before = emailCalls.length;

  const res = await call(env, { method: "POST", path: "/library", body: { email: "magic-link@example.com" } });
  eq("status 200", res.status, 200);
  eq("an email was sent", emailCalls.length - before, 1);

  const sent = emailCalls[emailCalls.length - 1];
  const hrefMatch = /href="([^"]*\?t=[^"]*)"/.exec(sent.htmlContent || "");
  check("magic link href found in email html", !!hrefMatch, JSON.stringify(sent));
  const libraryUrl = hrefMatch && hrefMatch[1];
  const parsed = libraryUrl ? new URL(libraryUrl) : null;
  check(
    "magic link points at env.SITE_URL, not the worker's own request origin",
    !!parsed && libraryUrl.startsWith(env.SITE_URL),
    libraryUrl
  );
  check(
    "magic link uses the pretty /my-library path, not this worker's own /library route",
    !!parsed && parsed.pathname === "/my-library",
    libraryUrl
  );
}

console.log("\n-- worker: /library GET returns only that email's paid orders --");
{
  resetFakes();
  const env = freshEnv();
  await call(env, { method: "POST", path: "/lead", body: { email: "library-user@example.com", product: "deck" } });

  const tokenWithOrders = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "library-user@example.com");
  const resWithOrders = await call(env, { path: "/library?t=" + encodeURIComponent(tokenWithOrders) });
  const bodyWithOrders = await resWithOrders.json();
  eq("status 200", resWithOrders.status, 200);
  eq("ok true", bodyWithOrders.ok, true);
  eq("one order returned", bodyWithOrders.orders.length, 1);
  eq("order shape has product", bodyWithOrders.orders[0].product, "deck");

  const tokenNoOrders = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "no-such-customer@example.com");
  const resNoOrders = await call(env, { path: "/library?t=" + encodeURIComponent(tokenNoOrders) });
  const bodyNoOrders = await resNoOrders.json();
  eq("same status for no orders", resNoOrders.status, 200);
  eq("empty orders array", bodyNoOrders.orders.length, 0);
  eq(
    "identical shape regardless of orders",
    JSON.stringify(Object.keys(bodyWithOrders).sort()),
    JSON.stringify(Object.keys(bodyNoOrders).sort())
  );
}

console.log("\n-- worker: /library GET mints a real downloadUrl for a paid 'deck' order, and it round-trips at /download --");
{
  // This is the fix for the "purchase library" magic-link page: before it,
  // handleLibraryGet returned {id, product, amount, currency, paid_at} with
  // no download field at all, so every visitor hit library.html's mailto
  // fallback instead of actually re-downloading anything. Mirrors the
  // existing /lead -> /download round-trip test above, but going through
  // /library instead of /lead.
  resetFakes();
  const env = freshEnv();
  await call(env, { method: "POST", path: "/lead", body: { email: "relib@example.com", product: "deck" } });

  const getCalls = [];
  const realGet = env.FILES.get.bind(env.FILES);
  env.FILES.get = async (key) => {
    getCalls.push(key);
    return realGet(key);
  };

  const libToken = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "relib@example.com");
  const libRes = await call(env, { path: "/library?t=" + encodeURIComponent(libToken) });
  const libBody = await libRes.json();
  eq("library status 200", libRes.status, 200);
  eq("one order returned", libBody.orders.length, 1);
  check(
    "order has a downloadUrl field",
    typeof libBody.orders[0].downloadUrl === "string" && libBody.orders[0].downloadUrl.includes("/download?t="),
    JSON.stringify(libBody.orders[0])
  );

  const dlToken = new URL(libBody.orders[0].downloadUrl).searchParams.get("t");
  const downloadRes = await call(env, { path: "/download?t=" + encodeURIComponent(dlToken) });
  eq("download via library-minted token status 200", downloadRes.status, 200);
  eq("download body resolves from R2", await downloadRes.text(), "PDF-BYTES-HERE");
  check(
    "R2 .get() called with FILES.deck's real key",
    getCalls.includes("IES_Power_Pitch_Deck.pdf"),
    JSON.stringify(getCalls)
  );
}

console.log("\n-- worker: /library GET leaves out a paid order for a product withdrawn from sale --");
{
  // A product withdrawn from the site (as the EPC book was for three weeks in
  // late 2026) loses its
  // ITEMS and FILES rows, for past buyers too, at Ganesh's request. Its paid
  // orders stay in D1 but must not reappear in the library -- not even as a
  // dead row with no link. Insert the paid row directly; no live checkout flow
  // produces this state.
  resetFakes();
  const env = freshEnv();
  const email = "nobook-download@example.com";
  env.DB._orders.push({
    id: "ord_book_test",
    email,
    product: "retired-product",
    kind: "product",
    amount: 39900,
    currency: "INR",
    status: "paid",
    rzp_order_id: "order_book_test",
    rzp_payment_id: "pay_book_test",
    created: Date.now(),
    paid_at: Date.now(),
    email_sent: 0,
  });

  const libToken = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, email);
  const libRes = await call(env, { path: "/library?t=" + encodeURIComponent(libToken) });
  const libBody = await libRes.json();
  eq("library status 200", libRes.status, 200);
  eq("the withdrawn product's order is left out", libBody.orders.length, 0);
}

console.log("\n-- worker: /library GET rejects an invalid or expired token --");
{
  resetFakes();
  const env = freshEnv();
  const badRes = await call(env, { path: "/library?t=garbage" });
  eq("bad token -> 403", badRes.status, 403);

  const token = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "expiring@example.com");
  const savedNow = Date.now;
  Date.now = () => savedNow() + 31 * 60000;
  const expiredRes = await call(env, { path: "/library?t=" + encodeURIComponent(token) });
  eq("expired token -> 403", expiredRes.status, 403);
  Date.now = savedNow;
}

console.log("\n-- worker: /library POST validates email format --");
{
  resetFakes();
  const env = freshEnv();
  const res = await call(env, { method: "POST", path: "/library", body: { email: "not-an-email" } });
  eq("status 400", res.status, 400);
}

/* ==================================================================
   Error messages never leak secrets
================================================================== */
console.log("\n-- worker: server errors never leak secrets --");
{
  resetFakes();
  const env = freshEnv();
  const savedFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("boom near secret " + env.RAZORPAY_KEY_SECRET + " and " + env.BREVO_API_KEY);
  };
  const res = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "leak-test@example.com", phone: "999", product: "book" },
  });
  const body = await res.json();
  eq("status 500", res.status, 500);
  check("secret not leaked", !JSON.stringify(body).includes(env.RAZORPAY_KEY_SECRET));
  check("brevo key not leaked", !JSON.stringify(body).includes(env.BREVO_API_KEY));
  globalThis.fetch = savedFetch;
}

/* ==================================================================
   The products added when every paid item moved onto this worker
================================================================== */
function envWithProducts(overrides) {
  return freshEnv({
    FILES: makeFakeR2({
      "IES_Power_Pitch_Deck.pdf": { body: "PDF-BYTES-HERE" },
      "TTL-Dossier-Preview.pdf": { body: "TTL-PREVIEW-BYTES" },
      "TTL-Full-Report-Kit.zip": { body: "TTL-KIT-ZIP-BYTES" },
      "Master-Investment-Checklist.zip": { body: "CHECKLIST-ZIP-BYTES" },
      "Master-Investment-Checklist-AI.zip": { body: "CHECKLIST-AI-ZIP-BYTES" },
      "IES-Power-Field-Guide.pdf": { body: "FIELD-GUIDE-BYTES" },
      "SSI-Playbook-India.pdf": { body: "SSI-PLAYBOOK-BYTES" },
      "SSS-Bot-and-Playbook.zip": { body: "SSS-BOT-ZIP-BYTES" },
      "IPO-Analyser-Bot.zip": { body: "IPO-BOT-ZIP-BYTES" },
      "HTML-to-MP4-Studio.zip": { body: "HTML-MP4-ZIP-BYTES" },
      "Interactive-Fin-Model.zip": { body: "FIN-MODEL-ZIP-BYTES" },
      "Indian_Buybacks_Decoded.pdf": { body: "BUYBACKS-PDF-BYTES" },
      "Indian_Buybacks_Decoded_Data_Edition.zip": { body: "BUYBACKS-DATA-ZIP-BYTES" },
      "RenW-EPC-Book1.pdf": { body: "EPC-PDF-BYTES" },
      "RenW-EPC-Book1-Data-Edition.zip": { body: "EPC-DATA-ZIP-BYTES" },
      "RenW-EPC-Book1-Teaser.pdf": { body: "EPC-TEASER-BYTES" },
      "TD-Transformers-Explained.pdf": { body: "TD-PDF-BYTES" },
      "India-TD-Equipment-Map.zip": { body: "TD-MAP-ZIP-BYTES" },
      "TD-Report-and-Map.zip": { body: "TD-BOTH-ZIP-BYTES" },
      "TD-Transformers-Sample.pdf": { body: "TD-SAMPLE-BYTES" },
      "Indian-Power-Sector-Mapped.zip": { body: "POWER-MAP-ZIP-BYTES" },
      "IES-Power-Field-Guide-Sample.pdf": { body: "FG-SAMPLE-BYTES" },
      "Indian_Buybacks_Decoded_Sample.pdf": { body: "BB-SAMPLE-BYTES" },
      "Master-Investment-Checklist-Sample.pdf": { body: "CL-SAMPLE-BYTES" },
    }),
    // The three products delivered from Drive rather than R2. Without these
    // set, EXTERNAL items are simply not deliverable and bundle-tools would
    // half-deliver -- which is the exact failure the fan-out tests exist to
    // catch, so they have to be present here to be exercised at all.
    DOWNLOAD_URL_BUNDLE: "https://drive.example.com/bundle",
    DOWNLOAD_URL_TRANSCRIBER: "https://drive.example.com/transcriber",
    DOWNLOAD_URL_ANY2MD: "https://drive.example.com/any2md",
    ...(overrides || {}),
  });
}

async function buyItem(env, product, email, paymentId) {
  const created = await call(env, {
    method: "POST", path: "/checkout",
    body: { email, phone: "9999999999", product },
  }).then((r) => r.json());
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, created.orderId + "|" + paymentId);
  const verified = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: created.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  }).then((r) => r.json());
  return { created, verified };
}

for (const [product, amount, label, external] of [
  ["sss-playbook", 29900, "Special Situations Playbook"],
  ["sss-bot", 49900, "Special Situations Playbook + Scanner"],
  ["ipo-bot", 29900, "Auto IPO Analyser Bot"],
  // `external` marks a product delivered from Drive rather than R2: /download
  // answers with a 302 to the configured link instead of streaming bytes.
  ["transcriber", 19900, "Offline Transcriber", "https://drive.example.com/transcriber"],
  ["any2md", 19900, "Any2MD", "https://drive.example.com/any2md"],
  ["bundle", 39900, "Indian Power Sector Field Guide — Complete Bundle", "https://drive.example.com/bundle"],
  ["checklist", 14900, "Master Investment Checklist"],
  ["epc", 39900, "Solar, Wind & BESS EPC Decoded"],
  ["epc-data", 49900, "EPC Decoded — Book + Data"],
  ["td", 39900, "Transmission, Distribution & Transformers"],
  ["td-map", 14900, "India T&D Equipment Map"],
  ["td-both", 49900, "T&D report + map"],
  ["power-map", 14900, "The Indian Power Sector, Mapped"],
  ["checklist-ai", 29900, "Checklist + AI skill"],
]) {
  console.log("\n-- worker: buying " + label + " delivers a working download and one receipt --");
  {
    resetFakes();
    const env = envWithProducts();
    const { created, verified } = await buyItem(env, product, "buyer-" + product + "@example.com", "pay_" + product);

    eq("amount comes from the server-side ITEMS table", created.amount, amount);
    eq("verify ok", verified.ok, true);
    check("download url returned", typeof verified.url === "string" && verified.url.includes("/download?t="));
    eq("exactly one receipt email", emailCalls.length, 1);
    eq("order marked paid", env.DB._orders[0].status, "paid");

    const token = new URL(verified.url).searchParams.get("t");
    const dl = await call(env, { path: "/download?t=" + encodeURIComponent(token) });
    if (external) {
      eq("download redirects to the Drive link", dl.status, 302);
      eq("at the configured address", dl.headers.get("Location"), external);
      check("the raw Drive link is never in the receipt itself",
            !JSON.stringify(verified).includes("drive.example.com"));
    } else {
      eq("download status 200", dl.status, 200);
      check("download body non-empty", (await dl.text()).length > 0);
    }
  }
}

/* ==================================================================
   Bundles — the whole point is that ONE payment delivers SEVERAL
   files. A bundle that emails a single link is the "I paid and never
   got the rest" support thread this worker exists to prevent, so the
   fan-out is asserted file by file rather than just "a url came back".
================================================================== */
for (const [bundle, parts, inr, usd] of [
  ["bundle-book-checklist", ["IES-Power-Field-Guide.pdf", "Master-Investment-Checklist.zip"], 39900, 1299],
  // ₹299 + ₹149 + ₹299 + ₹299 + ₹399 + ₹399 = ₹1,844 list; sold at ₹1,299 / $35.99.
  // After the six paid files come the gifts, delivered at ₹0: the free research
  // and the two maps, which carry a price of their own everywhere else.
  ["bundle-research-v4",    ["IES-Power-Field-Guide.pdf", "Master-Investment-Checklist.zip", "SSI-Playbook-India.pdf", "Indian_Buybacks_Decoded.pdf",
                             "RenW-EPC-Book1.pdf", "TD-Transformers-Explained.pdf",
                             "IES_Power_Pitch_Deck.pdf", "TTL-Full-Report-Kit.zip", "India-TD-Equipment-Map.zip", "Indian-Power-Sector-Mapped.zip"], 129900, 3599],
  // Every bundle holding Triveni, and both -v2s, are RETIRED since 2026-11:
  // /checkout refuses them (asserted in the 2026-11 block at the end).
]) {
  console.log("\n-- worker: " + bundle + " delivers every one of its " + parts.length + " files on one payment --");
  {
    resetFakes();
    const env = envWithProducts();
    const { created, verified } = await buyItem(env, bundle, bundle + "@example.com", "pay_" + bundle);

    eq("₹ price is the derived bundle price, not a part price", created.amount, inr);
    eq("verify ok", verified.ok, true);
    eq("one download link per component", (verified.downloads || []).length, parts.length);
    check("legacy `url` still points at the first component", verified.url === verified.downloads[0].url);
    eq("exactly one receipt email for the whole bundle", emailCalls.length, 1);

    // Every link must resolve to its own distinct file.
    const fetched = [];
    for (const link of verified.downloads) {
      const dl = await call(env, {
        path: "/download?t=" + encodeURIComponent(new URL(link.url).searchParams.get("t")),
      });
      eq("component downloads: " + link.id, dl.status, 200);
      fetched.push(await dl.text());
    }
    eq("every component returned different bytes", new Set(fetched).size, parts.length);

    // And the one receipt must carry all of them, not just the first.
    const receipt = emailCalls[0].htmlContent || emailCalls[0].html || JSON.stringify(emailCalls[0]);
    check(
      "receipt email links all " + parts.length + " files",
      verified.downloads.every((l) => receipt.includes(l.url)),
      receipt.slice(0, 200)
    );

    // USD is derived by the same rule and must also beat the sum of the parts.
    const usdOrder = await call(env, {
      method: "POST", path: "/checkout",
      body: { email: "usd-" + bundle + "@example.com", phone: "9999999999", product: bundle, currency: "USD" },
    }).then((r) => r.json());
    eq("$ price is the derived bundle price", usdOrder.amount, usd);
  }
}

console.log("\n-- worker: a bundle token cannot be replayed for anything outside the bundle --");
{
  resetFakes();
  const env = envWithProducts();
  const { verified } = await buyItem(env, "bundle-book-checklist", "scope@example.com", "pay_scope");
  const ids = verified.downloads.map((l) => l.id).sort();
  eq("tokens are minted per component, never for the bundle id itself", ids.join(","), "book,checklist");
  check("no token carries the bundle id", ids.indexOf("bundle-book-checklist") === -1);

  // The Playbook is NOT in this bundle; its file must stay unreachable.
  const otherToken = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "sss-playbook");
  check("a token for a different product is a different token", verified.downloads.every((l) => !l.url.includes(otherToken)));
}

console.log("\n-- worker: every bundle is at least 10% cheaper than buying the parts separately --");
{
  resetFakes();
  const env = envWithProducts();
  const parts = { book: {}, checklist: {}, "sss-playbook": {} };
  for (const id of Object.keys(parts)) {
    for (const currency of ["INR", "USD"]) {
      parts[id][currency] = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "price@example.com", phone: "9999999999", product: id, currency },
      }).then((r) => r.json())).amount;
    }
  }
  for (const [bundle, members] of [
    ["bundle-book-checklist", ["book", "checklist"]],
    // The other derived bundles all hold Triveni or are retired, so /checkout
    // refuses them and they have no price to compare (2026-11).
    // bundle-tools is absent from THIS loop on purpose: two of its seven parts
    // are free and have no ITEMS row, so "sum of the parts" is not a figure
    // this loop can compute. Its price is pinned exactly, below.
  ]) {
    for (const currency of ["INR", "USD"]) {
      const sum = members.reduce((total, id) => total + parts[id][currency], 0);
      const price = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "price@example.com", phone: "9999999999", product: bundle, currency },
      }).then((r) => r.json())).amount;
      // Flooring, not rounding, is what makes this hold for every combination
      // -- rounding up would occasionally undercut the advertised 10%.
      check(
        bundle + " (" + currency + ") saves >= 10%: " + price + " vs " + sum,
        price <= sum * 0.9
      );
    }
  }
}

/* ==================================================================
   CUSTOM BUNDLES ("mix:" ids) — the cart popup can name any
   combination, so the server must price and deliver combinations
   nobody wrote down in advance. The danger here is not the happy
   path: it is a hand-typed id smuggling in a free product, the same
   product twice, or a nested bundle. Each of those is asserted to be
   a 400, not a cheap sale.
================================================================== */
console.log("\n-- worker: a mix: cart is priced and delivered exactly like the equivalent named bundle --");
{
  resetFakes();
  const env = envWithProducts();
  const named = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "mix@example.com", phone: "9999999999", product: "bundle-book-checklist" },
  }).then((r) => r.json());

  const { created, verified } = await buyItem(env, "mix:book+checklist", "mix@example.com", "pay_mix_book_checklist");
  eq("same price as the named bundle", created.amount, named.amount);
  eq("verify ok", verified.ok, true);
  eq("both files delivered", (verified.downloads || []).length, 2);
  eq("and they are the right two", verified.downloads.map((l) => l.id).sort().join(","), "book,checklist");
}

console.log("\n-- worker: the order of the parts does not create a second, different order --");
{
  resetFakes();
  const env = envWithProducts();
  const forward = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "order@example.com", phone: "9999999999", product: "mix:book+checklist" },
  }).then((r) => r.json());
  const backward = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "order@example.com", phone: "9999999999", product: "mix:checklist+book" },
  }).then((r) => r.json());
  eq("both are accepted", forward.ok && backward.ok, true);
  eq("and cost the same", forward.amount, backward.amount);

  const products = env.DB._orders.map((r) => r.product);
  check(
    "both were stored under the one canonical id",
    products.every((id) => id === "mix:book+checklist") &&
      new Set(products).size === 1,
    JSON.stringify(products)
  );
}

console.log("\n-- worker: a mix: cart nobody wrote a bundle for is still priced at 10% off --");
{
  resetFakes();
  const env = envWithProducts();
  for (const currency of ["INR", "USD"]) {
    const parts = {};
    for (const id of ["book", "checklist-ai"]) {
      parts[id] = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "novel@example.com", phone: "9999999999", product: id, currency },
      }).then((r) => r.json())).amount;
    }
    const sum = parts.book + parts["checklist-ai"];
    const mix = (await call(env, {
      method: "POST", path: "/checkout",
      body: { email: "novel@example.com", phone: "9999999999", product: "mix:book+checklist-ai", currency },
    }).then((r) => r.json())).amount;
    check(
      "book + checklist-ai (" + currency + ") saves >= 10%: " + mix + " vs " + sum,
      mix <= sum * 0.9
    );
  }
}

console.log("\n-- worker: a malformed or abusive mix: id is rejected, never quietly priced --");
{
  resetFakes();
  const env = envWithProducts();
  for (const [id, why] of [
    ["mix:",                     "empty"],
    ["mix:book",                 "one part is not a bundle"],
    ["mix:book+book",            "the same product twice"],
    ["mix:checklist+checklist-ai", "a tier and the tier that contains it"],
    ["mix:sss-playbook+sss-bot", "the Playbook and the tier that contains it"],
    ["mix:book+html-to-mp4",     "a free tool smuggled in"],
    ["mix:book+fin-model",       "the other free tool smuggled in"],
    ["mix:book+deck",            "a free product smuggled in"],
    ["mix:book+ttl-preview",     "a free preview smuggled in"],
    ["mix:book+ttl",             "Triveni, which is free since 2026-11"],
    ["mix:book+book-sample",     "a free sample smuggled in"],
    ["mix:epc+epc-data",         "the EPC book and the tier that contains it"],
    ["mix:td+td-both",           "the T&D report and the tier that contains it"],
    ["mix:td-map+td-both",       "the T&D map and the tier that contains it"],
    ["mix:book+td-sample",       "a free sample smuggled in"],
    ["mix:book+bundle-complete", "a bundle nested inside a mix"],
    ["mix:book+bundle",          "the legacy Drive edition nested inside a mix"],
    ["mix:book+nonsense",        "an id that does not exist"],
  ]) {
    const res = await call(env, {
      method: "POST", path: "/checkout",
      body: { email: "abuse@example.com", phone: "9999999999", product: id },
    });
    eq("rejected (" + why + "): " + id, res.status, 400);
  }
  eq("not one of them created an order", env.DB._orders.length, 0);
}

/* ==================================================================
   bundle-tools is the first bundle whose parts span all three delivery
   routes at once: R2 objects, Drive redirects, and two FREE products
   that have no ITEMS row at all. Each of those is a separate way for
   the fan-out to quietly drop a file, so this checks the whole set --
   the price the free parts must NOT have inflated, the seven links,
   the human-readable name on the two that come from FREE_NAMES rather
   than ITEMS, and that the Drive ones really do redirect.
================================================================== */
console.log("\n-- worker: bundle-tools delivers all seven parts, free ones included --");
{
  resetFakes();
  const env = envWithProducts();
  const { created, verified } = await buyItem(env, "bundle-tools", "tools@example.com", "pay_tools");

  // ₹599 + ₹399 + ₹299 + ₹299 + ₹399 = ₹1,995. The two free parts add nothing.
  eq("₹ price ignores the free parts", created.amount, 119900);
  eq("verify ok", verified.ok, true);
  eq("seven download links", (verified.downloads || []).length, 7);

  const byId = Object.fromEntries(verified.downloads.map((l) => [l.id, l]));
  for (const id of ["sss-bot", "ipo-bot", "transcriber", "any2md",
                    "checklist-ai", "html-to-mp4", "fin-model"]) {
    check("a link for " + id, !!byId[id], JSON.stringify(Object.keys(byId)));
  }
  // FREE_NAMES, not the raw slug: a receipt reading "html-to-mp4" looks broken.
  eq("free part is named for a human", byId["html-to-mp4"].name, "HTML to MP4 Studio");
  eq("the other free part too", byId["fin-model"].name, "Interactive Excel Model Generator");

  // R2 part: real bytes.
  const zip = await call(env, { path: new URL(byId["sss-bot"].url).pathname +
                                      new URL(byId["sss-bot"].url).search });
  eq("an R2 part streams", zip.status, 200);
  eq("with the right bytes", await zip.text(), "SSS-BOT-ZIP-BYTES");

  // Drive part: a redirect to the configured URL, never the URL itself in the
  // receipt -- the signed token is what gates it.
  const drive = await call(env, { path: new URL(byId["transcriber"].url).pathname +
                                        new URL(byId["transcriber"].url).search });
  eq("a Drive part redirects", drive.status, 302);
  eq("to the configured link", drive.headers.get("Location"), "https://drive.example.com/transcriber");
  check("the raw Drive link never appears in the receipt",
        !JSON.stringify(verified).includes("drive.example.com"));

  // A free part still costs a token like everything else.
  const free = await call(env, { path: new URL(byId["fin-model"].url).pathname +
                                       new URL(byId["fin-model"].url).search });
  eq("a free part streams too", free.status, 200);
  eq("with its own bytes", await free.text(), "FIN-MODEL-ZIP-BYTES");

  eq("exactly one receipt for all seven", emailCalls.length, 1);
}

console.log("\n-- worker: the two new bundles are priced exactly as advertised --");
{
  resetFakes();
  const env = envWithProducts();
  for (const [bundle, inr, usd] of [
    ["bundle-tools",        119900, 5099],
    ["bundle-research-v4",  129900, 3599],
    ["bundle-ultimate-v4",  169900, 4499],
    ["bundle-energy",        99900, 2499],
  ]) {
    for (const [currency, want] of [["INR", inr], ["USD", usd]]) {
      const price = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "price@example.com", phone: "9999999999", product: bundle, currency },
      }).then((r) => r.json())).amount;
      eq(bundle + " (" + currency + ")", price, want);
    }
  }
}

console.log("\n-- worker: a bundle bought with a dead tab is still delivered in full by the webhook --");
{
  resetFakes();
  const env = envWithProducts();
  const created = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "deadtab@example.com", phone: "9999999999", product: "bundle-research-v4" },
  }).then((r) => r.json());

  // /verify never runs: the buyer closed the tab the instant payment landed.
  const raw = webhookBodyFor("pay_deadtab", created.orderId, created.amount, created.currency);
  const res = await call(env, {
    method: "POST", path: "/webhook", body: raw,
    headers: { "X-Razorpay-Signature": await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw) },
  });
  eq("webhook 200", res.status, 200);
  eq("exactly one receipt", emailCalls.length, 1);
  const receipt = emailCalls[0].htmlContent || emailCalls[0].html || JSON.stringify(emailCalls[0]);
  eq("receipt carries ten download links (six paid, four free)", (receipt.match(/\/download\?t=/g) || []).length, 10);
}

console.log("\n-- worker: /library lists all of a bundle's files, not just the first --");
{
  resetFakes();
  const env = envWithProducts();
  // bundle-complete is RETIRED and can no longer be bought, so its order is
  // written as D1 already holds it -- which is exactly the case that matters:
  // somebody who bought it years ago must still find all three files.
  env.DB._orders.push({ id: "ord_lib_bundle", email: "lib-bundle@example.com", product: "bundle-complete",
    kind: "product", amount: 61900, currency: "INR", status: "paid", rzp_order_id: "order_lib_bundle",
    rzp_payment_id: "pay_lib_bundle", created: Date.now(), paid_at: Date.now(), review_asked: 1 });
  const token = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "lib-bundle@example.com");
  const body = await call(env, { path: "/library?t=" + encodeURIComponent(token) }).then((r) => r.json());
  eq("one order", body.orders.length, 1);
  eq("three download links on the order", body.orders[0].downloads.length, 3);
  check(
    "downloadUrl still present for callers that predate bundles",
    body.orders[0].downloadUrl === body.orders[0].downloads[0].url
  );
}

console.log("\n-- worker: /download serves the right content type per file extension --");
{
  resetFakes();
  const env = envWithProducts();

  const zipRes = await buyItem(env, "checklist", "mime-zip@example.com", "pay_mime_zip");
  const zipDl = await call(env, {
    path: "/download?t=" + encodeURIComponent(new URL(zipRes.verified.url).searchParams.get("t")),
  });
  // A .zip served as application/pdf is a corrupt file on some clients, which
  // is exactly the sort of thing a buyer reports as "your download is broken".
  eq("zip served as application/zip", zipDl.headers.get("Content-Type"), "application/zip");

  const pdfRes = await buyItem(env, "book", "mime-pdf@example.com", "pay_mime_pdf");
  const pdfDl = await call(env, {
    path: "/download?t=" + encodeURIComponent(new URL(pdfRes.verified.url).searchParams.get("t")),
  });
  eq("pdf still served as application/pdf", pdfDl.headers.get("Content-Type"), "application/pdf");
}

console.log("\n-- worker: /lead on the TTL preview mints a real download, not the notify-only branch --");
{
  resetFakes();
  const env = envWithProducts();
  const res = await call(env, {
    method: "POST", path: "/lead",
    body: { email: "preview@example.com", product: "ttl-preview", consent: true },
  });
  const body = await res.json();
  eq("status 200", res.status, 200);
  check("download url returned", typeof body.url === "string" && body.url.includes("/download?t="));
  check("not the notify-only response", body.notify !== true, JSON.stringify(body));

  const dl = await call(env, {
    path: "/download?t=" + encodeURIComponent(new URL(body.url).searchParams.get("t")),
  });
  eq("preview downloads", await dl.text(), "TTL-PREVIEW-BYTES");
}

console.log("\n-- worker: a free download taken off the site disappears cleanly --");
{
  /* A free study that is withdrawn loses its FILES row. Anyone who downloaded
     it keeps an order row in D1, and an old link may still be in their inbox.
     None of that may resurface: the link 404s, it cannot be reviewed, and the
     library leaves it out rather than showing a dead "email us" row. */
  resetFakes();
  const env = envWithProducts();
  const at = Date.now();
  env.DB._orders.push(
    { id: "ord_gone", email: "gone@example.com", product: "withdrawn-study", kind: "free",
      amount: 0, currency: "INR", status: "paid", created: at, paid_at: at },
    { id: "ord_deck", email: "gone@example.com", product: "deck", kind: "free",
      amount: 0, currency: "INR", status: "paid", created: at - 1, paid_at: at - 1 });
  const old = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "withdrawn-study");
  const dl = await call(env, { path: "/download?t=" + encodeURIComponent(old) });
  eq("an old link to it is a 404", dl.status, 404);
  const rv = await call(env, { path: "/reviews?product=withdrawn-study" });
  eq("it is not a reviewable product", rv.status, 400);
  const t = await mintLibraryToken(env.RAZORPAY_KEY_SECRET, "gone@example.com");
  const lib = await call(env, { path: "/library?t=" + encodeURIComponent(t) }).then((r) => r.json());
  eq("the library shows only what can still be delivered",
     lib.orders.map((o) => o.product).join(","), "deck");
}

console.log("\n-- worker: a tampered amount on a NEW item is still rejected --");
{
  resetFakes();
  const env = envWithProducts();
  const created = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "tamper@example.com", phone: "9999999999", product: "checklist" },
  }).then((r) => r.json());

  // Rewrite the order at Razorpay to claim the cheap item was actually the
  // expensive one. /verify must catch the mismatch against ITEMS.
  const stored = rzpOrders.get(created.orderId);
  stored.notes = { ...stored.notes, id: "buybacks" };
  const signature = await hmacHex(env.RAZORPAY_KEY_SECRET, created.orderId + "|pay_tamper");
  const res = await call(env, {
    method: "POST", path: "/verify",
    body: { razorpay_order_id: created.orderId, razorpay_payment_id: "pay_tamper", razorpay_signature: signature },
  });
  eq("status 400", res.status, 400);
  eq("no receipt sent", emailCalls.length, 0);
}

console.log("\n-- worker: an order lost by a D1 failure at /checkout is healed by the webhook --");
{
  /* The failure this whole migration exists to prevent: /checkout creates the
     Razorpay order, the D1 write fails, the buyer pays anyway. Before, the
     webhook found no row, sent nothing, and the sale vanished silently. Now
     the row is rebuilt from the order notes and the receipt still goes out. */
  resetFakes();
  const env = envWithProducts();

  const realPrepare = env.DB.prepare.bind(env.DB);
  env.DB.prepare = (sql) =>
    sql.startsWith("INSERT INTO orders")
      ? { bind: () => ({ run: async () => { throw new Error("D1 down"); } }) }
      : realPrepare(sql);

  const created = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "healed@example.com", phone: "9999999999", product: "buybacks" },
  }).then((r) => r.json());
  eq("checkout still succeeds despite the D1 failure", created.ok, true);
  eq("no order row was written", env.DB._orders.length, 0);

  env.DB.prepare = realPrepare; // D1 recovers before the webhook lands

  const payload = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: {
      id: "pay_healed", order_id: created.orderId, amount: 29900, currency: "INR",
      email: "healed@example.com", notes: { kind: "product", id: "buybacks", email: "healed@example.com" },
    } } },
  });
  const res = await call(env, {
    method: "POST", path: "/webhook", body: payload,
    headers: { "X-Razorpay-Signature": await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, payload) },
  });

  eq("webhook 200", res.status, 200);
  eq("the lost order row was rebuilt", env.DB._orders.length, 1);
  eq("rebuilt row is paid", env.DB._orders[0].status, "paid");
  eq("rebuilt row keeps the buyer's email", env.DB._orders[0].email, "healed@example.com");
  eq("rebuilt row keeps the product", env.DB._orders[0].product, "buybacks");
  eq("the buyer still got exactly one receipt", emailCalls.length, 1);
}

console.log("\n-- worker: healing runs at most once even if /verify and /webhook race --");
{
  resetFakes();
  const env = envWithProducts();

  const realPrepare = env.DB.prepare.bind(env.DB);
  env.DB.prepare = (sql) =>
    sql.startsWith("INSERT INTO orders")
      ? { bind: () => ({ run: async () => { throw new Error("D1 down"); } }) }
      : realPrepare(sql);
  const created = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "race@example.com", phone: "9999999999", product: "checklist" },
  }).then((r) => r.json());
  env.DB.prepare = realPrepare;

  const payload = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: {
      id: "pay_race", order_id: created.orderId, amount: 14900, currency: "INR",
      email: "race@example.com", notes: { kind: "product", id: "checklist", email: "race@example.com" },
    } } },
  });
  const sig = await hmacHex(env.RAZORPAY_KEY_SECRET, created.orderId + "|pay_race");

  await Promise.all([
    call(env, { method: "POST", path: "/webhook", body: payload,
      headers: { "X-Razorpay-Signature": await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, payload) } }),
    call(env, { method: "POST", path: "/verify",
      body: { razorpay_order_id: created.orderId, razorpay_payment_id: "pay_race", razorpay_signature: sig } }),
  ]);

  eq("exactly one order row exists", env.DB._orders.length, 1);
  eq("exactly one receipt was sent", emailCalls.length, 1);
}

/* ==================================================================
   /pricing — moved here from worker.js, whose table knew two products
   out of twelve. That gap was invisible in India and meant every
   visitor abroad saw rupee prices on ten of the twelve products.
================================================================== */
console.log("\n-- worker: /pricing quotes every product, not just the two the old worker knew --");
{
  resetFakes();
  const env = envWithProducts();
  const res = await call(env, { path: "/pricing" });
  const body = await res.json();
  eq("status 200", res.status, 200);
  for (const id of ["book", "bundle", "checklist", "checklist-ai", "sss-playbook",
                    "sss-bot", "ipo-bot", "transcriber", "any2md", "buybacks", "buybacks-data",
                    "epc", "epc-data", "td", "td-map", "td-both", "power-map"])
    check(id + " is priced", !!body.products[id], JSON.stringify(body.products[id]));
  check("bundles are priced too", !!body.products["bundle-tools"]);
  eq("rupees are formatted for display", body.products.checklist.INR, "₹149");
  eq("dollars keep their cents", body.products.checklist.USD, "$6.99");
  eq("the hand-set bundle price is what's quoted", body.products["bundle-research-v4"].INR, "₹1299");
  eq("no country header means rupees", body.currency, "INR");
}

/* ==================================================================
   A hand-built cart that IS a bundle.

   The three advertised bundles carry hand-set prices below what the
   10% formula produces, so without canonicalisation the popup would
   quote ₹619 for the basket the bundle card beside it sells at ₹599.
================================================================== */
console.log("\n-- worker: a cart matching a bundle is charged as that bundle --");
{
  resetFakes();
  const env = envWithProducts();

  const order = (product, n) => call(env, {
    method: "POST", path: "/checkout",
    body: { email: "canon" + n + "@example.com", phone: "9999999999", product },
  }).then((r) => r.json());
  const last = () => env.DB._orders[env.DB._orders.length - 1].product;
  const STARTER = "mix:book+checklist+sss-playbook+buybacks+epc+td";

  eq("charged the bundle price, not the derived ₹1,649", (await order(STARTER, 1)).amount, 129900);
  eq("recorded under the bundle id", last(), "bundle-research-v4");
  eq("same basket, same price whatever order it was clicked",
     (await order("mix:td+epc+buybacks+sss-playbook+book+checklist", 2)).amount, 129900);

  /* The maps are gifts in the bundle but ₹149 products everywhere else, so a
     careful shopper may well tick them too. That cart IS the bundle and must
     cost the bundle's price, however the T&D map got into it. */
  for (const extra of ["+td-map", "+power-map", "+td-map+power-map"]) {
    eq("the bundle's parts" + extra + " still cost the bundle price", (await order(STARTER + extra, 3)).amount, 129900);
    eq("and are recorded as the bundle", last(), "bundle-research-v4");
  }
  eq("the T&D report + map tier counts as the report plus a gift",
     (await order(STARTER.replace("+td", "+td-both"), 4)).amount, 129900);
  eq("recorded as the bundle too", last(), "bundle-research-v4");
  eq("the Library folds the same way",
     (await order("mix:bundle+checklist-ai+sss-playbook+buybacks-data+epc-data+td-both+power-map", 5)).amount, 169900);
  eq("under its own id", last(), "bundle-ultimate-v4");
  eq("and so does the Power Sector Bundle", (await order("mix:bundle+epc-data+td", 6)).amount, 99900);
  eq("under its own id", last(), "bundle-energy");

  // The v3 baskets are just carts now, priced by the formula.
  eq("the retired v3 basket prices by the formula",
     (await order("mix:book+checklist+sss-playbook+buybacks", 7)).amount, 93900);
  eq("and is not folded into the retired id", last(), "mix:book+checklist+sss-playbook+buybacks");

  // The RETIRED bundle's three parts are just a cart now. Folding them into
  // bundle-research would put a retired id on a new order, and would charge a
  // price the popup (which no longer knows that bundle) never showed.
  const oldBasket = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "canon3@example.com", phone: "9999999999", product: "mix:book+checklist+sss-playbook" },
  }).then((r) => r.json());
  eq("the retired bundle's basket prices by the formula", oldBasket.amount, 66900);
  eq("and is not folded into the retired id",
     env.DB._orders[env.DB._orders.length - 1].product, "mix:book+checklist+sss-playbook");

  // The tools cart is the interesting one: matching it also hands over the two
  // free tools, which a "mix:" id has no way to name.
  const tools = await buyItem(env, "mix:checklist-ai+sss-bot+ipo-bot+transcriber+any2md",
                              "tools-cart@example.com", "pay_tools_cart");
  eq("charged the bundle price", tools.created.amount, 119900);
  eq("and delivers all seven files", tools.verified.downloads.length, 7);

  // A basket that is NOT a bundle still prices from the formula.
  const plain = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "plain@example.com", phone: "9999999999", product: "mix:checklist-ai+book" },
  }).then((r) => r.json());
  eq("an ordinary cart is unaffected", plain.amount, 52900);
  eq("and keeps its mix id", env.DB._orders[env.DB._orders.length - 1].product, "mix:book+checklist-ai");
}

console.log("\n-- worker: the buyback study's two tiers --");
{
  resetFakes();
  const env = envWithProducts();
  for (const [id, file, bytes, inr, usd] of [
    ["buybacks",      "Indian_Buybacks_Decoded.pdf",              "BUYBACKS-PDF-BYTES",      29900, 799],
    ["buybacks-data", "Indian_Buybacks_Decoded_Data_Edition.zip", "BUYBACKS-DATA-ZIP-BYTES", 49900, 1199],
  ]) {
    for (const [currency, want] of [["INR", inr], ["USD", usd]]) {
      const price = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "bb@example.com", phone: "9999999999", product: id, currency },
      }).then((r) => r.json())).amount;
      eq(id + " costs " + want + " " + currency, price, want);
    }
    const { verified } = await buyItem(env, id, id + "@example.com", "pay_" + id);
    const dl = await call(env, { path: new URL(verified.url).pathname + new URL(verified.url).search });
    eq(id + " downloads " + file, await dl.text(), bytes);
  }

  // The Data Edition contains the report, so a cart may hold one or the other.
  const both = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "bb2@example.com", phone: "9999999999", product: "mix:buybacks+buybacks-data" },
  });
  check("the two tiers cannot share a cart", both.status >= 400, String(both.status));

  // Beside anything else it is an ordinary 10%-off cart.
  const withBook = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "bb3@example.com", phone: "9999999999", product: "mix:book+buybacks" },
  }).then((r) => r.json());
  eq("the report mixes with other products", withBook.amount, 52900);
}

/* ==================================================================
   Reviews.

   The rule that makes the stars worth printing: you can only rate
   what you own. Everything else here exists to stop someone who
   merely KNOWS an address from posting under it.
================================================================== */
console.log("\n-- worker: only someone who owns a product can review it --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "owner@example.com", "pay_rev_1");

  const stranger = await call(env, {
    method: "POST", path: "/review",
    body: { email: "stranger@example.com", product: "buybacks", rating: 5, name: "Nobody" },
  });
  eq("a non-buyer is refused", stranger.status, 403);
  eq("and nothing is written", env.DB._reviews.length, 0);

  const unknown = await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "no-such-thing", rating: 5, name: "A" },
  });
  eq("an unknown product is refused", unknown.status, 400);

  const bundleId = await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "bundle-research", rating: 5, name: "A" },
  });
  eq("a bundle itself is not reviewable", bundleId.status, 400);

  for (const bad of [0, 6, "five", null]) {
    const res = await call(env, {
      method: "POST", path: "/review",
      body: { email: "owner@example.com", product: "buybacks", rating: bad, name: "A" },
    });
    eq("rating " + JSON.stringify(bad) + " is refused", res.status, 400);
  }

  const noName = await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "buybacks", rating: 5, name: "  " },
  });
  eq("a blank name is refused", noName.status, 400);
}

console.log("\n-- worker: a review typed on the site goes straight up --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "owner@example.com", "pay_rev_2");
  emailCalls.length = 0;

  const posted = await call(env, {
    method: "POST", path: "/review",
    body: { email: "Owner@Example.com", product: "buybacks", rating: 5, name: "Ganesh S", body: "Worth it." },
  }).then((r) => r.json());
  eq("accepted", posted.ok, true);
  /* The confirm-by-email step was removed on 2026-09-15. It was five steps
     across two devices -- type it, open your inbox, click, come back, type it
     AGAIN, send -- and almost nobody finished it. What still guards this: the
     address has to match a real order, and anything posted can be deleted. */
  eq("and published on the spot", posted.published, true);
  eq("one row", env.DB._reviews.length, 1);
  eq("status published", env.DB._reviews[0].status, "published");
  eq("email normalised to lower case", env.DB._reviews[0].email, "owner@example.com");
  eq("tagged as a buyer", env.DB._reviews[0].kind, "buyer");
  eq("and no confirmation email is sent", emailCalls.length, 0);

  const live = await call(env, { path: "/reviews?product=buybacks" }).then((r) => r.json());
  eq("it is public immediately", live.reviews.length, 1);
  eq("with the name as typed", live.reviews[0].name, "Ganesh S");
  eq("marked verified", live.reviews[0].verified, true);
  check("and no email address is exposed",
        !JSON.stringify(live).includes("owner@example.com"), JSON.stringify(live));

  const stranger = await call(env, {
    method: "POST", path: "/review",
    body: { email: "nobody@example.com", product: "buybacks", rating: 5, name: "Nobody" },
  });
  eq("an address with no order is still refused", stranger.status, 403);
  eq("and wrote nothing", env.DB._reviews.length, 1);
}

console.log("\n-- worker: posting again replaces the review rather than adding one --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "owner@example.com", "pay_rev_3");

  await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "buybacks", rating: 1, name: "Ganesh S", body: "Mis-tapped." },
  });
  eq("first one lands", env.DB._reviews[0].rating, 1);

  const edit = await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "buybacks", rating: 5, name: "Ganesh S", body: "Meant five." },
  }).then((r) => r.json());
  eq("the rating is corrected", env.DB._reviews[0].rating, 5);
  eq("the text with it", env.DB._reviews[0].body, "Meant five.");
  eq("still exactly one row", env.DB._reviews.length, 1);
  eq("and the caller is told it replaced one", edit.updated, true);
  eq("still live", edit.published, true);

  // A token holder can edit too -- that path never went away.
  const token = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "owner@example.com");
  await call(env, {
    method: "POST", path: "/review",
    body: { t: token, product: "buybacks", rating: 3, name: "Ganesh S", body: "On reflection, fine." },
  });
  eq("an edit with a token is applied", env.DB._reviews[0].rating, 3);
  eq("and still does not duplicate", env.DB._reviews.length, 1);
}

console.log("\n-- worker: a hidden review cannot be revived by posting again --");
{
  resetFakes();
  const env = envWithProducts({ ADMIN_KEY: "let-me-in" });
  await buyItem(env, "buybacks", "abusive@example.com", "pay_rev_hide");
  await call(env, {
    method: "POST", path: "/review",
    body: { email: "abusive@example.com", product: "buybacks", rating: 1, name: "Cross", body: "Abuse." },
  });
  await adminPost(env, "let-me-in", "hide", env.DB._reviews[0].id, { reason: "abuse" });
  eq("hidden", env.DB._reviews[0].status, "hidden");

  /* Otherwise the Hide button would last exactly as long as it took its author
     to press Post again. Deleting is the move that lets somebody start over. */
  const again = await call(env, {
    method: "POST", path: "/review",
    body: { email: "abusive@example.com", product: "buybacks", rating: 5, name: "Cross", body: "Nicer now." },
  }).then((r) => r.json());
  eq("re-posting does not publish it", again.published, false);
  eq("it stays hidden", env.DB._reviews[0].status, "hidden");
  eq("and off the public list",
     (await call(env, { path: "/reviews?product=buybacks" }).then((r) => r.json())).reviews.length, 0);
}

console.log("\n-- worker: a review token is not a library key --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "owner@example.com", "pay_rev_4");
  const reviewToken = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "owner@example.com");
  const res = await call(env, { path: "/library?t=" + encodeURIComponent(reviewToken) });
  eq("the 90-day review token cannot open the purchase library", res.status, 403);
}

console.log("\n-- worker: buying a bundle earns the right to review each part --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "bundle-research-v4", "bundler@example.com", "pay_rev_5");
  const token = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "bundler@example.com");

  for (const part of ["book", "checklist", "sss-playbook", "td", "power-map"]) {
    const res = await call(env, {
      method: "POST", path: "/review",
      body: { t: token, product: part, rating: 4, name: "B" },
    });
    eq("can review " + part, res.status, 200);
  }
  const notOwned = await call(env, {
    method: "POST", path: "/review",
    body: { t: token, product: "ipo-bot", rating: 4, name: "B" },
  });
  eq("but not something the bundle never contained", notOwned.status, 403);
}

console.log("\n-- worker: a free download is reviewable, and honestly labelled --");
{
  resetFakes();
  const env = envWithProducts();
  await call(env, { method: "POST", path: "/lead", body: { email: "reader@example.com", product: "deck" } });
  const token = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "reader@example.com");
  const res = await call(env, {
    method: "POST", path: "/review",
    body: { t: token, product: "deck", rating: 5, name: "R" },
  });
  eq("accepted", res.status, 200);
  eq("but tagged a download, not a purchase", env.DB._reviews[0].kind, "download");
  const live = await call(env, { path: "/reviews?product=deck" }).then((r) => r.json());
  eq("and it does not claim to be a verified buyer", live.reviews[0].verified, false);

  // A notify-only lead is interest, not a delivery -- there is nothing to rate.
  await call(env, { method: "POST", path: "/lead", body: { email: "waiting@example.com", product: "notify-single-company" } });
  const t2 = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "waiting@example.com");
  const notify = await call(env, {
    method: "POST", path: "/review",
    body: { t: t2, product: "notify-single-company", rating: 5, name: "W" },
  });
  eq("a notify-only signup cannot review", notify.status, 400);
}

console.log("\n-- worker: /reviews/summary counts owners and averages ratings --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "a@example.com", "pay_sum_1");
  await buyItem(env, "buybacks", "b@example.com", "pay_sum_2");
  // Same buyer, twice: one person, not two.
  await buyItem(env, "buybacks", "b@example.com", "pay_sum_3");
  await buyItem(env, "bundle-book-checklist", "c@example.com", "pay_sum_4");

  for (const [email, rating] of [["a@example.com", 5], ["b@example.com", 4]]) {
    const t = await mintReviewToken(env.RAZORPAY_KEY_SECRET, email);
    await call(env, { method: "POST", path: "/review",
      body: { t, product: "buybacks", rating, name: email[0], body: rating === 4 ? "A longer, more considered note." : "Good" } });
  }

  const sum = await call(env, { path: "/reviews/summary" }).then((r) => r.json());
  eq("buybacks has two distinct owners", sum.products.buybacks.owners, 2);
  eq("two reviews", sum.products.buybacks.count, 2);
  eq("averaged to one decimal", sum.products.buybacks.avg, 4.5);
  eq("the best review is the 5", sum.products.buybacks.best.rating, 5);
  eq("a bundle buyer counts toward each part", sum.products.book.owners, 1);
  eq("a part nobody reviewed has no rating", sum.products.book.count, 0);
  check("and bundles are not listed as reviewable things", !sum.products["bundle-book-checklist"]);

  /* buyers vs owners. The site prints "N buyers" over the first and
     "N downloads" over the second, so a free download must never raise the
     buyer count -- that is the whole reason the two are reported apart. */
  eq("everyone who paid is a buyer", sum.products.buybacks.buyers, 2);

  // Triveni is the real case of one product with both: people who paid for it
  // before 2026-11, and people downloading it free since.
  env.DB._orders.push({ id: "ord_ttl_paid", email: "paid-ttl@example.com", product: "ttl",
    kind: "product", amount: 29900, currency: "INR", status: "paid", rzp_order_id: "order_ttl_paid",
    rzp_payment_id: "pay_ttl_paid", created: Date.now(), paid_at: Date.now(), review_asked: 1 });
  await call(env, { method: "POST", path: "/lead",
    body: { email: "free@example.com", product: "deck", consent: true } });
  await call(env, { method: "POST", path: "/lead",
    body: { email: "d@example.com", product: "ttl", consent: true } });
  const sum2 = await call(env, { path: "/reviews/summary" }).then((r) => r.json());
  eq("a free download adds an owner", sum2.products.ttl.owners, 2);
  eq("but never a buyer", sum2.products.ttl.buyers, 1);
  eq("a free-only product has owners", sum2.products.deck.owners, 1);
  eq("and no buyers at all", sum2.products.deck.buyers, 0);
}

console.log("\n-- worker: /admin/reviews is the only way a review comes down --");
{
  resetFakes();
  const env = envWithProducts({ ADMIN_KEY: "let-me-in" });
  await buyItem(env, "buybacks", "owner@example.com", "pay_admin_1");
  const t = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "owner@example.com");
  await call(env, { method: "POST", path: "/review", body: { t, product: "buybacks", rating: 1, name: "Cross" } });

  /* This used to answer a wrong key with a blank 404 so the page would not
     admit it existed. The secrecy protected nothing -- the key is what guards
     the page -- and it cost three days, because a key mangled in transit
     (a `#` truncates the URL in the browser, a `+` arrives as a space) is
     indistinguishable from a wrong one, which is indistinguishable from a
     broken worker. Now it asks, in a form, and says when it is refused. */
  const refused = await call(env, { path: "/admin/reviews?key=wrong" });
  eq("a wrong key is refused, out loud", refused.status, 401);
  check("with a form to try again", (await refused.text()).includes('type="password"'));

  const cold = await call(env, { path: "/admin/reviews" });
  eq("no key at all gets the sign-in page", cold.status, 200);
  const coldBody = await cold.text();
  check("which asks for one", coldBody.includes('name="key"'));
  check("and does not say it was refused", !coldBody.includes("not accepted"));

  /* A secret pasted into the Cloudflare box keeps its trailing newline more
     often than anyone believes, and a phone keyboard adds a leading space. */
  const padded = await adminPost(env, "  let-me-in\n", "", "");
  eq("a key with whitespace round it still opens the page", padded.status, 200);
  check("and the session is held in a cookie, not the URL",
        (padded.headers.get("Set-Cookie") || "").includes("rvadmin="));
  check("which no script can read back out",
        (padded.headers.get("Set-Cookie") || "").includes("HttpOnly"));

  const viaCookie = await call(env, {
    path: "/admin/reviews",
    headers: { Cookie: "rvadmin=let-me-in" },
  });
  eq("so a reload does not ask again", viaCookie.status, 200);

  const id = env.DB._reviews[0].id;
  const page = await call(env, { path: "/admin/reviews?key=let-me-in" });
  eq("the right key renders the page", page.status, 200);
  check("as HTML, not JSON", (page.headers.get("Content-Type") || "").includes("text/html"));

  await adminPost(env, "let-me-in", "hide", id, { reason: "spam" });
  eq("hidden", env.DB._reviews[0].status, "hidden");
  eq("with a reason on the record", env.DB._reviews[0].hidden_reason, "spam");
  eq("and gone from the public list",
     (await call(env, { path: "/reviews?product=buybacks" }).then((r) => r.json())).reviews.length, 0);

  await adminPost(env, "let-me-in", "show", id);
  eq("un-hiding puts it back", env.DB._reviews[0].status, "published");

  await adminPost(env, "let-me-in", "feature", id);
  eq("pinning is recorded", env.DB._reviews[0].featured, 1);

  /* Every action is a POST from a button. A mail client or a browser is
     allowed to fetch a link it sees just to find out what is there, and a
     Delete that fires because something prefetched it is unrecoverable. */
  await call(env, { path: "/admin/reviews?key=let-me-in&action=delete&id=" + id });
  eq("a GET cannot delete anything", env.DB._reviews.length, 1);

  await adminPost(env, "let-me-in", "delete", id);
  eq("a POST does", env.DB._reviews.length, 0);

  /* Which is the whole point of Delete over Hide: the row is gone, so the
     person is free to write a fresh one. This is the mis-tapped-star fix. */
  const fresh = await call(env, {
    method: "POST", path: "/review",
    body: { email: "owner@example.com", product: "buybacks", rating: 5, name: "Cross", body: "Meant this." },
  }).then((r) => r.json());
  eq("and they can start over", fresh.published, true);
  eq("with one row again", env.DB._reviews.length, 1);
  eq("at the rating they meant", env.DB._reviews[0].rating, 5);
}

console.log("\n-- worker: /admin/reviews says so when ADMIN_KEY was never set --");
{
  resetFakes();
  const env = envWithProducts();
  delete env.ADMIN_KEY;

  /* Told to anyone who asks, now that the route no longer pretends not to
     exist. There is no key that opens this page and no page behind it either,
     so there is nothing left to keep back -- and the owner staring at it is
     the only person who will ever read it. */
  const told = await call(env, { path: "/admin/reviews" });
  eq("the page says why it cannot work", told.status, 503);
  const toldBody = await told.text();
  check("naming the secret", toldBody.includes("ADMIN_KEY"));
  check("and where to add it", toldBody.includes("Variables and Secrets"));
}

console.log("\n-- worker: the weekly cron asks for a review exactly once --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "week-old@example.com", "pay_cron_1");
  await buyItem(env, "book", "brand-new@example.com", "pay_cron_2");

  const DAY = 86400000;
  env.DB._orders.find((o) => o.email === "week-old@example.com").paid_at = Date.now() - 7.5 * DAY;
  // brand-new keeps today's timestamp and must not be mailed.

  emailCalls.length = 0;
  await worker.scheduled({}, env, ctx);
  await Promise.all(waited.splice(0));
  eq("exactly one buyer was asked", emailCalls.length, 1);
  eq("the right one", emailCalls[0].to[0].email, "week-old@example.com");
  check("and it is the follow-up, not a receipt",
        emailCalls[0].subject.startsWith("How was"), emailCalls[0].subject);
  eq("the order is flagged asked",
     env.DB._orders.find((o) => o.email === "week-old@example.com").review_asked, 1);

  // Running again the next day must not mail the same person twice.
  emailCalls.length = 0;
  await worker.scheduled({}, env, ctx);
  await Promise.all(waited.splice(0));
  eq("a second run sends nothing", emailCalls.length, 0);
}

console.log("\n-- worker: someone who already reviewed is not nagged a week later --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "quick@example.com", "pay_cron_3");
  const t = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "quick@example.com");
  await call(env, { method: "POST", path: "/review", body: { t, product: "buybacks", rating: 5, name: "Q" } });

  env.DB._orders[0].paid_at = Date.now() - 7.5 * 86400000;
  emailCalls.length = 0;
  await worker.scheduled({}, env, ctx);
  await Promise.all(waited.splice(0));
  eq("no follow-up sent", emailCalls.length, 0);
  eq("but the order is still marked asked, so it never comes round again",
     env.DB._orders[0].review_asked, 1);
}

console.log("\n-- worker: the receipt carries a review link --");
{
  resetFakes();
  const env = envWithProducts();
  emailCalls.length = 0;
  await buyItem(env, "buybacks", "receipt@example.com", "pay_receipt_rev");
  eq("one receipt", emailCalls.length, 1);
  check("with a rate-it link in it",
        /\/review\/confirm\?t=/.test(emailCalls[0].htmlContent), emailCalls[0].htmlContent.slice(0, 200));
}

console.log("\n-- 2026-12: EPC back, T&D and the maps, v4 bundles; Triveni still free --");
{
  resetFakes();
  const env = envWithProducts();
  const pricing = await call(env, { path: "/pricing" }).then((r) => r.json());
  for (const [id, inr, usd] of [
    ["epc", "₹399", "$9.99"], ["epc-data", "₹499", "$11.99"],
    ["td", "₹399", "$9.99"], ["td-map", "₹149", "$6.99"], ["td-both", "₹499", "$11.99"],
    ["power-map", "₹149", "$6.99"], ["checklist", "₹149", "$6.99"],
    ["bundle-research-v4", "₹1299", "$35.99"], ["bundle-ultimate-v4", "₹1699", "$44.99"],
    ["bundle-energy", "₹999", "$24.99"],
  ]) {
    eq(id + " is " + inr, pricing.products[id] && pricing.products[id].INR, inr);
    eq(id + " is " + usd, pricing.products[id] && pricing.products[id].USD, usd);
  }
  check("ttl has no price any more", !pricing.products.ttl);

  const ttlCheckout = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "ttl" } });
  eq("ttl cannot be bought", ttlCheckout.status, 400);
  const mixTtl = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "mix:ttl+book" } });
  eq("nor can a cart holding it", mixTtl.status, 400);
  for (const retired of ["bundle-ultimate-v3", "bundle-research-v3", "bundle-ultimate-v2", "bundle-research-v2", "bundle-ultimate",
                         "bundle-complete", "bundle-ttl-checklist", "bundle-book-ttl", "bundle-research"]) {
    const r = await call(env, { method: "POST", path: "/checkout",
      body: { email: "t@example.com", phone: "9999999999", product: retired } });
    eq(retired + " is no longer sold", r.status, 400);
  }

  const lead = await call(env, { method: "POST", path: "/lead",
    body: { email: "free-ttl@example.com", product: "ttl" } }).then((r) => r.json());
  check("ttl is a free download now", !!lead.url, JSON.stringify(lead));

  for (const s of ["book-sample", "buybacks-sample", "checklist-sample", "epc-sample", "td-sample"]) {
    const r = await call(env, { method: "POST", path: "/lead",
      body: { email: "s@example.com", product: s } }).then((x) => x.json());
    check(s + " is a free download", !!r.url, JSON.stringify(r));
  }

  const ids = (v) => (v.verified.downloads || []).map((d) => d.id).sort().join(",");
  eq("the Library delivers six paid parts and four gifts", ids(await buyItem(env, "bundle-ultimate-v4", "v4@example.com", "pay_v4")),
     "bundle,buybacks-data,checklist-ai,deck,epc-data,power-map,sss-playbook,td,td-map,ttl");
  check("the free parts carry their free names in the receipt",
        /70 Indian Power Stocks, Screened/.test(emailCalls[emailCalls.length - 1].htmlContent || ""));
  eq("the Power Sector Bundle delivers three paid parts and four gifts", ids(await buyItem(env, "bundle-energy", "en@example.com", "pay_en")),
     "bundle,deck,epc-data,power-map,td,td-map,ttl");

  // Report + map bought one by one is the ₹499 tier, never ₹489 or ₹548.
  const pair = await buyItem(env, "mix:td+td-map", "pair@example.com", "pay_pair");
  eq("the T&D report and map together cost the ₹499 tier", pair.created.amount, 49900);
  eq("and are recorded as that tier", env.DB._orders[env.DB._orders.length - 1].product, "td-both");
  eq("delivering its one zip", ids(pair), "td-both");
  const trio = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "mix:book+td+td-map" } }).then((r) => r.json());
  eq("with another product the pair still counts as ₹499", trio.amount, 70900);
  eq("in a canonical cart id", env.DB._orders[env.DB._orders.length - 1].product, "mix:book+td-both");
  const usd = await call(env, { method: "POST", path: "/checkout",
    body: { email: "t@example.com", phone: "9999999999", product: "mix:td-map+td", currency: "USD" } }).then((r) => r.json());
  eq("in dollars too", usd.amount, 1199);

  // Someone who bought the Library before this change keeps exactly what they bought.
  resetFakes();
  const env2 = envWithProducts();
  env2.DB._orders.push({ id: "ord_v3", email: "lib@example.com", product: "bundle-ultimate-v3",
    kind: "product", amount: 119900, currency: "INR", status: "paid", rzp_order_id: "order_v3",
    rzp_payment_id: "pay_v3", created: Date.now(), paid_at: Date.now(), review_asked: 1 });
  const libToken = await mintLibraryToken(env2.RAZORPAY_KEY_SECRET, "lib@example.com");
  const lib = await call(env2, { path: "/library?t=" + encodeURIComponent(libToken) }).then((r) => r.json());
  eq("a v3 Library buyer still has their six files, and no more",
     (lib.orders[0].downloads || []).map((d) => d.id).sort().join(","),
     "bundle,buybacks-data,checklist-ai,deck,sss-playbook,ttl");
}

console.log("\n-- 2026-11: /lead gives away free things only --");
{
  /* /lead used to mint a download for ANY product with a FILES row, paid ones
     included: a hand-written POST naming "book" got the ₹299 Field Guide free.
     And a "mix:" id was recorded as a free order, which /library would then
     have honoured part by part. Both are refused before anything is stored. */
  resetFakes();
  const env = envWithProducts();
  for (const id of ["book", "epc", "td", "td-map", "power-map", "buybacks-data", "bundle", "bundle-tools",
                    "bundle-research-v4", "bundle-energy", "mix:book+checklist"]) {
    const r = await call(env, { method: "POST", path: "/lead",
      body: { email: "sneaky@example.com", product: id } });
    eq("/lead refuses paid " + id, r.status, 400);
  }
  eq("and nothing was recorded", env.DB._orders.length, 0);
  const ok = await call(env, { method: "POST", path: "/lead",
    body: { email: "fine@example.com", product: "deck" } });
  eq("a genuinely free product still works", ok.status, 200);
  const notify = await call(env, { method: "POST", path: "/lead",
    body: { email: "fine@example.com", product: "notify-single-company" } }).then((r) => r.json());
  eq("and so does a notify-only signup", notify.notify, true);
}

console.log("\n-- 2026-11: a Triveni buyer from before keeps the kit --");
{
  resetFakes();
  const env = envWithProducts();
  // An order written before Triveni went free, exactly as D1 holds it.
  env.DB._orders.push({ id: "ord_old", email: "old@example.com", product: "mix:ttl+book",
    kind: "product", amount: 53900, currency: "INR", status: "paid", rzp_order_id: "order_old",
    rzp_payment_id: "pay_old", created: Date.now(), paid_at: Date.now(), review_asked: 1 });
  const t = await mintReviewToken(env.RAZORPAY_KEY_SECRET, "old@example.com");
  const rev = await call(env, { method: "POST", path: "/review",
    body: { t, product: "ttl", rating: 5, name: "Old" } });
  eq("an old cart buyer can still review Triveni", rev.status, 200);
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

/* ==================================================================
   /contact (2026-11): the site's contact form
================================================================== */
const CONTACT_OK = {
  name: "Priya Recruiter",
  email: "Priya@Fund.example",
  company: "Example Capital",
  reason: "Hiring, full-time",
  message: "We are hiring an analyst for our consumer desk.\nCould we talk this week?",
  page: "/hire",
};
function contactCall(env, body, ip) {
  return call(env, {
    method: "POST",
    path: "/contact",
    headers: { "CF-Connecting-IP": ip || "203.0.113.7" },
    body,
  });
}

console.log("\n-- /contact: a valid message is mailed to Ganesh --");
{
  resetFakes();
  const env = freshEnv();
  const r = await contactCall(env, CONTACT_OK);
  eq("valid message -> 200", r.status, 200);
  eq("ok:true", (await r.json()).ok, true);
  eq("exactly one email", emailCalls.length, 1);
  const m = emailCalls[0];
  eq("sent to the published address", m.to[0].email, "sganesh1721@gmail.com");
  eq("Reply-To is the sender", m.replyTo && m.replyTo.email, "priya@fund.example");
  eq("Reply-To carries the name", m.replyTo && m.replyTo.name, "Priya Recruiter");
  check("subject names the reason and sender",
    m.subject.includes("Hiring, full-time") && m.subject.includes("Priya Recruiter"), m.subject);
  check("body carries the message", m.htmlContent.includes("consumer desk"));
  check("body carries the company and page", m.htmlContent.includes("Example Capital") && m.htmlContent.includes("/hire"));
  eq("one rate-limit row written", env.DB._rateLog.length, 1);
  check("the raw IP is never stored", !JSON.stringify(env.DB._rateLog).includes("203.0.113.7"));

  resetFakes();
  const env2 = freshEnv({ CONTACT_TO: "inbox@example.com" });
  await contactCall(env2, CONTACT_OK);
  eq("CONTACT_TO overrides the address", emailCalls[0].to[0].email, "inbox@example.com");
}

console.log("\n-- /contact: hostile input is escaped, not rendered --");
{
  resetFakes();
  const env = freshEnv();
  const r = await contactCall(env, {
    ...CONTACT_OK,
    name: "Eve\r\nBcc: victim@example.com",
    company: "<img src=x onerror=alert(1)>",
    message: "<script>alert('x')</script> and more text",
  });
  eq("still accepted", r.status, 200);
  const m = emailCalls[0];
  check("no newline survives into the subject", !/[\r\n]/.test(m.subject), JSON.stringify(m.subject));
  check("script tag escaped", !m.htmlContent.includes("<script>") && m.htmlContent.includes("&lt;script&gt;"));
  check("img tag escaped", !m.htmlContent.includes("<img"));
}

console.log("\n-- /contact: the honeypot is silent --");
{
  resetFakes();
  const env = freshEnv();
  const r = await contactCall(env, { ...CONTACT_OK, website: "http://spam.example" });
  eq("honeypot -> 200 (the bot learns nothing)", r.status, 200);
  eq("honeypot ok:true", (await r.json()).ok, true);
  eq("honeypot sends nothing", emailCalls.length, 0);
  eq("honeypot stores nothing", env.DB._rateLog.length, 0);
}

console.log("\n-- /contact: validation --");
{
  resetFakes();
  const env = freshEnv();
  const cases = [
    ["bad email", { ...CONTACT_OK, email: "not-an-email" }, "email"],
    ["missing name", { ...CONTACT_OK, name: "   " }, "name"],
    ["long name", { ...CONTACT_OK, name: "x".repeat(81) }, "name"],
    ["long company", { ...CONTACT_OK, company: "x".repeat(121) }, "company"],
    ["unknown reason", { ...CONTACT_OK, reason: "Sell me a car" }, "reason"],
    ["missing reason", { ...CONTACT_OK, reason: "" }, "reason"],
    ["too short", { ...CONTACT_OK, message: "hi" }, "message"],
    ["too long", { ...CONTACT_OK, message: "x".repeat(4001) }, "message"],
  ];
  for (const [label, body, field] of cases) {
    const r = await contactCall(env, body);
    const j = await r.json();
    eq(label + " -> 400", r.status, 400);
    eq(label + " names the field", j.field, field);
  }
  const empty = await call(env, { method: "POST", path: "/contact", body: "not json" });
  eq("unparseable body -> 400", empty.status, 400);
  eq("nothing mailed for any invalid message", emailCalls.length, 0);
  eq("and nothing counted against the limit", env.DB._rateLog.length, 0);
  const get = await call(env, { method: "GET", path: "/contact" });
  eq("GET /contact -> 405", get.status, 405);
}

console.log("\n-- /contact: 5 per IP per hour --");
{
  resetFakes();
  const env = freshEnv();
  for (let i = 1; i <= 5; i++) {
    const r = await contactCall(env, CONTACT_OK, "198.51.100.1");
    eq("message " + i + " of 5 accepted", r.status, 200);
  }
  const sixth = await contactCall(env, CONTACT_OK, "198.51.100.1");
  eq("6th in the hour -> 429", sixth.status, 429);
  const sixthErr = (await sixth.json()).error;
  check("429 says to try again later, and gives no address", /try again/i.test(sixthErr) && !/@/.test(sixthErr));
  eq("only five emails went out", emailCalls.length, 5);
  const other = await contactCall(env, CONTACT_OK, "198.51.100.2");
  eq("a different IP is unaffected", other.status, 200);

  const savedNow = Date.now;
  Date.now = () => savedNow() + 3600000 + 1000;
  const later = await contactCall(env, CONTACT_OK, "198.51.100.1");
  Date.now = savedNow;
  eq("an hour later the first IP may write again", later.status, 200);

  Date.now = () => savedNow() + 2 * 86400000;
  await contactCall(env, CONTACT_OK, "198.51.100.9");
  Date.now = savedNow;
  eq("rows older than a day are pruned", env.DB._rateLog.length, 1);
}

console.log("\n-- /contact: failures are reported, never swallowed --");
{
  resetFakes();
  const off = await contactCall(freshEnv({ EMAIL_ENABLED: "false" }), CONTACT_OK);
  eq("email switched off -> 503", off.status, 503);
  eq("and nothing sent", emailCalls.length, 0);

  const savedFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 401 });
  const refused = await contactCall(freshEnv(), CONTACT_OK);
  globalThis.fetch = async () => { throw new Error("network down brevo_test_key"); };
  const thrown = await contactCall(freshEnv(), CONTACT_OK);
  globalThis.fetch = savedFetch;
  eq("Brevo refuses -> 502", refused.status, 502);
  eq("fetch throws -> 502", thrown.status, 502);
  check("no secret in the error", !JSON.stringify(await thrown.json()).includes("brevo_test_key"));

  // A broken D1 skips the limit rather than losing the message.
  resetFakes();
  const broken = freshEnv();
  broken.DB = { prepare() { throw new Error("D1 down"); } };
  const r = await contactCall(broken, CONTACT_OK);
  eq("D1 down -> message still sent", r.status, 200);
  eq("one email", emailCalls.length, 1);
}

console.log("\n-- CORS: ALLOWED_ORIGIN as a comma list --");
{
  resetFakes();
  const env = freshEnv({ ALLOWED_ORIGIN: "https://iamgani.com, https://www.iamgani.com,http://localhost:8123/" });
  const www = await call(env, { method: "OPTIONS", path: "/contact", headers: { Origin: "https://www.iamgani.com" } });
  eq("www is echoed", www.headers.get("Access-Control-Allow-Origin"), "https://www.iamgani.com");
  eq("Vary: Origin is set", www.headers.get("Vary"), "Origin");
  const local = await call(env, { path: "/", headers: { Origin: "http://localhost:8123" } });
  eq("localhost is echoed (trailing slash in the list ignored)", local.headers.get("Access-Control-Allow-Origin"), "http://localhost:8123");
  const evil = await call(env, { path: "/", headers: { Origin: "https://evil.example" } });
  eq("an unlisted origin gets the first entry", evil.headers.get("Access-Control-Allow-Origin"), "https://iamgani.com");
  const open = await call(freshEnv(), { path: "/", headers: { Origin: "https://evil.example" } });
  eq("unset still means *", open.headers.get("Access-Control-Allow-Origin"), "*");
  eq("and no Vary when unset", open.headers.get("Vary"), null);
}

/* ==================================================================
   Rate limits (2026-11, spec SEC-4) on the routes that mail an address
   the caller chose, or answer "is this address a customer?". /contact's
   own limit is tested above; all four share overLimit() and rate_log.
================================================================== */
console.log("\n-- rate limit: /lead past 20 an hour still hands over the file --");
{
  resetFakes();
  const env = freshEnv();
  const ip = { "CF-Connecting-IP": "198.51.100.20" };
  for (let i = 1; i <= 20; i++)
    await call(env, { method: "POST", path: "/lead", headers: ip, body: { email: "l" + i + "@example.com", product: "deck" } });
  eq("twenty leads -> twenty emails", emailCalls.length, 20);
  eq("and twenty orders", env.DB._orders.length, 20);

  const over = await call(env, { method: "POST", path: "/lead", headers: ip, body: { email: "victim@example.com", product: "deck" } });
  const j = await over.json();
  eq("the 21st still -> 200", over.status, 200);
  check("and still carries a download url", typeof j.url === "string" && j.url.includes("/download?t="), JSON.stringify(j));
  eq("but nothing is mailed", emailCalls.length, 20);
  eq("and nothing is stored", env.DB._orders.length, 20);
  const u = new URL(j.url);
  const dl = await call(env, { path: u.pathname + u.search });
  eq("the url really downloads", dl.status, 200);

  const notify = await call(env, { method: "POST", path: "/lead", headers: ip, body: { email: "victim@example.com", product: "notify-single-company" } });
  eq("a notify-only key over the limit -> notify:true", (await notify.json()).notify, true);
  eq("still nothing mailed", emailCalls.length, 20);

  await call(env, { method: "POST", path: "/lead", headers: { "CF-Connecting-IP": "198.51.100.21" }, body: { email: "x@example.com", product: "deck" } });
  eq("another IP is unaffected", emailCalls.length, 21);
  check("no raw IP is stored", !JSON.stringify(env.DB._rateLog).includes("198.51.100"));
}

console.log("\n-- rate limit: /library POST, 3 an hour per address, 10 per IP, same answer --");
{
  resetFakes();
  const env = freshEnv();
  const send = (email, ip) =>
    call(env, { method: "POST", path: "/library", headers: { "CF-Connecting-IP": ip }, body: { email } });

  for (let i = 1; i <= 3; i++) await send("target@example.com", "203.0.113." + i);
  eq("three links to one address, from three IPs", emailCalls.length, 3);
  const fourth = await send("target@example.com", "203.0.113.4");
  eq("the 4th for that address -> 200", fourth.status, 200);
  eq("with the same {ok:true}", JSON.stringify(await fourth.json()), JSON.stringify({ ok: true }));
  eq("but no 4th email", emailCalls.length, 3);
  check("the address itself is never stored in rate_log", !JSON.stringify(env.DB._rateLog).includes("target@example.com"));

  resetFakes();
  const env2 = freshEnv();
  for (let i = 1; i <= 10; i++)
    await call(env2, { method: "POST", path: "/library", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { email: "a" + i + "@example.com" } });
  eq("ten addresses from one IP -> ten emails", emailCalls.length, 10);
  const eleventh = await call(env2, { method: "POST", path: "/library", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { email: "a11@example.com" } });
  eq("the 11th -> 200 {ok:true}", JSON.stringify([eleventh.status, await eleventh.json()]), JSON.stringify([200, { ok: true }]));
  eq("but no 11th email", emailCalls.length, 10);

  const savedNow = Date.now;
  Date.now = () => savedNow() + 3600000 + 1000;
  await call(env2, { method: "POST", path: "/library", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { email: "a12@example.com" } });
  Date.now = savedNow;
  eq("an hour later that IP may ask again", emailCalls.length, 11);
}

console.log("\n-- rate limit: /review, 10 an hour per IP, counted before the ownership check --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "buybacks", "owner@example.com", "pay_rl_1");
  const ip = { "CF-Connecting-IP": "192.0.2.77" };
  for (let i = 1; i <= 10; i++) {
    const r = await call(env, {
      method: "POST", path: "/review", headers: ip,
      body: { email: "probe" + i + "@example.com", product: "buybacks", rating: 5, name: "P" },
    });
    eq("probe " + i + " -> 403 (not a buyer)", r.status, 403);
  }
  const owner = await call(env, {
    method: "POST", path: "/review", headers: ip,
    body: { email: "owner@example.com", product: "buybacks", rating: 5, name: "Owner" },
  });
  eq("the 11th from that IP -> 429, buyer or not", owner.status, 429);
  check("and says to try later", /later/i.test((await owner.json()).error));
  eq("nothing written", env.DB._reviews.length, 0);

  const elsewhere = await call(env, {
    method: "POST", path: "/review", headers: { "CF-Connecting-IP": "192.0.2.78" },
    body: { email: "owner@example.com", product: "buybacks", rating: 5, name: "Owner" },
  });
  eq("the owner from another IP -> 200", elsewhere.status, 200);
}

console.log("\n-- rate limit: a broken D1 never blocks anybody --");
{
  resetFakes();
  const env = freshEnv();
  env.DB = { prepare() { throw new Error("D1 down"); } };
  for (let i = 1; i <= 4; i++)
    await call(env, { method: "POST", path: "/library", headers: { "CF-Connecting-IP": "203.0.113.9" }, body: { email: "same@example.com" } });
  eq("four links still go out with D1 down", emailCalls.length, 4);
}

console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
