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
    return {
      bind(...params) {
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
            throw new Error("fake D1 first(): unrecognized SQL: " + s);
          },
          async all() {
            if (s.startsWith("SELECT * FROM orders WHERE email = ? AND status = 'paid'")) {
              const [email] = params;
              const rows = orders.filter((o) => o.email === email && o.status === "paid");
              rows.sort((a, b) => b.created - a.created);
              return { results: rows };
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
              });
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
            throw new Error("fake D1 run(): unrecognized SQL: " + s);
          },
        };
      },
    };
  }

  return {
    prepare,
    _customers: customers,
    _orders: orders,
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
  eq("amount matches server-side ITEMS table", body.amount, 39900);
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

console.log("\n-- worker: /library GET omits downloadUrl for a paid order on a product with no FILES entry --");
{
  // Every product currently on sale has a FILES entry, so this uses a
  // retired one: an order placed against a product whose R2 object has since
  // been removed. handleLibraryGet must not mint a token for it -- that link
  // would just 404 at /download, which is worse than showing no link at all.
  // Insert the paid row directly; no live checkout flow produces this state.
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
  eq("one order returned", libBody.orders.length, 1);
  eq("order product is the retired one", libBody.orders[0].product, "retired-product");
  check(
    "no downloadUrl field for a product with no FILES entry",
    !("downloadUrl" in libBody.orders[0]),
    JSON.stringify(libBody.orders[0])
  );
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
  ["sss-playbook", 39900, "Special Situations Playbook"],
  ["sss-bot", 59900, "Special Situations Playbook + Scanner"],
  ["ipo-bot", 39900, "Auto IPO Analyser Bot"],
  // `external` marks a product delivered from Drive rather than R2: /download
  // answers with a 302 to the configured link instead of streaming bytes.
  ["transcriber", 29900, "Offline Transcriber", "https://drive.example.com/transcriber"],
  ["any2md", 29900, "Any2MD", "https://drive.example.com/any2md"],
  ["bundle", 49900, "Complete Investor Bundle", "https://drive.example.com/bundle"],
  ["ttl", 39900, "Triveni Turbine kit"],
  ["checklist", 19900, "Master Investment Checklist"],
  ["checklist-ai", 39900, "Checklist + AI skill"],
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
  ["bundle-ttl-checklist",  ["TTL-Full-Report-Kit.zip", "Master-Investment-Checklist.zip"], 52900, 1999],
  ["bundle-book-ttl",       ["IES-Power-Field-Guide.pdf", "TTL-Full-Report-Kit.zip"],       70900, 2199],
  ["bundle-book-checklist", ["IES-Power-Field-Guide.pdf", "Master-Investment-Checklist.zip"], 52900, 1599],
  ["bundle-complete",       ["IES-Power-Field-Guide.pdf", "TTL-Full-Report-Kit.zip", "Master-Investment-Checklist.zip"], 88900, 2899],
  // ₹399 + ₹199 + ₹399 = ₹997, less 10% and floored = ₹889.
  ["bundle-research",       ["IES-Power-Field-Guide.pdf", "Master-Investment-Checklist.zip", "SSI-Playbook-India.pdf"], 88900, 2499],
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
  const { verified } = await buyItem(env, "bundle-ttl-checklist", "scope@example.com", "pay_scope");
  const ids = verified.downloads.map((l) => l.id).sort();
  eq("tokens are minted per component, never for the bundle id itself", ids.join(","), "checklist,ttl");
  check("no token carries the bundle id", ids.indexOf("bundle-ttl-checklist") === -1);

  // The Field Guide is NOT in this bundle; its file must stay unreachable.
  const bookToken = await mintDownloadToken(env.RAZORPAY_KEY_SECRET, "book");
  check("a token for a different product is a different token", verified.downloads.every((l) => !l.url.includes(bookToken)));
}

console.log("\n-- worker: every bundle is at least 10% cheaper than buying the parts separately --");
{
  resetFakes();
  const env = envWithProducts();
  const parts = { book: {}, ttl: {}, checklist: {}, "sss-playbook": {} };
  for (const id of Object.keys(parts)) {
    for (const currency of ["INR", "USD"]) {
      parts[id][currency] = (await call(env, {
        method: "POST", path: "/checkout",
        body: { email: "price@example.com", phone: "9999999999", product: id, currency },
      }).then((r) => r.json())).amount;
    }
  }
  for (const [bundle, members] of [
    ["bundle-ttl-checklist",  ["ttl", "checklist"]],
    ["bundle-book-ttl",       ["book", "ttl"]],
    ["bundle-book-checklist", ["book", "checklist"]],
    ["bundle-complete",       ["book", "ttl", "checklist"]],
    ["bundle-research",       ["book", "checklist", "sss-playbook"]],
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
    body: { email: "mix@example.com", phone: "9999999999", product: "bundle-book-ttl" },
  }).then((r) => r.json());

  const { created, verified } = await buyItem(env, "mix:book+ttl", "mix@example.com", "pay_mix_book_ttl");
  eq("same price as the named bundle", created.amount, named.amount);
  eq("verify ok", verified.ok, true);
  eq("both files delivered", (verified.downloads || []).length, 2);
  eq("and they are the right two", verified.downloads.map((l) => l.id).sort().join(","), "book,ttl");
}

console.log("\n-- worker: the order of the parts does not create a second, different order --");
{
  resetFakes();
  const env = envWithProducts();
  const forward = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "order@example.com", phone: "9999999999", product: "mix:book+ttl" },
  }).then((r) => r.json());
  const backward = await call(env, {
    method: "POST", path: "/checkout",
    body: { email: "order@example.com", phone: "9999999999", product: "mix:ttl+book" },
  }).then((r) => r.json());
  eq("both are accepted", forward.ok && backward.ok, true);
  eq("and cost the same", forward.amount, backward.amount);

  const products = env.DB._orders.map((r) => r.product);
  check(
    "both were stored under the one canonical id",
    products.every((id) => id === "mix:ttl+book" || id === "mix:book+ttl") &&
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
  eq("₹ price ignores the free parts", created.amount, 178900);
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
    ["bundle-tools",    178900, 7099],
    ["bundle-research",  88900, 2499],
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
    body: { email: "deadtab@example.com", phone: "9999999999", product: "bundle-complete" },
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
  eq("receipt carries three download links", (receipt.match(/\/download\?t=/g) || []).length, 3);
}

console.log("\n-- worker: /library lists all of a bundle's files, not just the first --");
{
  resetFakes();
  const env = envWithProducts();
  await buyItem(env, "bundle-complete", "lib-bundle@example.com", "pay_lib_bundle");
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
  stored.notes = { ...stored.notes, id: "ttl" };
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
    body: { email: "healed@example.com", phone: "9999999999", product: "ttl" },
  }).then((r) => r.json());
  eq("checkout still succeeds despite the D1 failure", created.ok, true);
  eq("no order row was written", env.DB._orders.length, 0);

  env.DB.prepare = realPrepare; // D1 recovers before the webhook lands

  const payload = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: {
      id: "pay_healed", order_id: created.orderId, amount: 39900, currency: "INR",
      email: "healed@example.com", notes: { kind: "product", id: "ttl", email: "healed@example.com" },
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
  eq("rebuilt row keeps the product", env.DB._orders[0].product, "ttl");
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
      id: "pay_race", order_id: created.orderId, amount: 19900, currency: "INR",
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

console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
