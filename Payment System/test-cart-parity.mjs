/* ============================================================================
   CART PARITY — the popup's arithmetic vs the worker's.

   The cart price is derived twice: once in Website/js/main.js to show the
   offer, and once in shop-worker.js to actually charge it. The worker is the
   authority, so a disagreement does not overcharge anyone -- it does something
   worse for trust, which is advertise one number and take another at Razorpay.

   Nothing here is hand-written. Every list is read out of the two real source
   files, because the last time this file kept its own copy of the exclusion
   rules it went stale the same day the rules changed and cheerfully passed a
   set of carts the worker had started rejecting.

   Run:  node test-cart-parity.mjs      (from Payment System/)
   ============================================================================ */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/* Pull a top-level array/object literal out of a source file by its opening
   line, and evaluate just that literal. Crude, but it means this test reads
   the same bytes the browser and the worker do. */
function grab(src, startNeedle, closeNeedle) {
  const a = src.indexOf(startNeedle);
  if (a < 0) throw new Error("not found: " + startNeedle);
  const b = src.indexOf(closeNeedle, a);
  if (b < 0) throw new Error("no close for: " + startNeedle);
  return eval("(" + src.slice(a + startNeedle.length - 1, b + closeNeedle.length - 1) + ")");
}

const client = fs.readFileSync(path.join(root, "Website/js/main.js"), "utf8");
const server = fs.readFileSync(path.join(here, "shop-worker.js"), "utf8");

const CART_ITEMS     = grab(client, "const CART_ITEMS = [", "\n];");
const CART_EXCLUSIVE = grab(client, "const CART_EXCLUSIVE = [", "];");
const ITEMS          = grab(server, "const ITEMS = {", "\n};");
const MIXABLE        = grab(server, "const MIXABLE = [", "];");
const MIX_EXCLUSIVE  = grab(server, "const MIX_EXCLUSIVE = [", "];");

/* A cart item marked `retired` is kept in CART_ITEMS only so the list stays in
   step with MIXABLE (old carts must still parse). It is never offered and the
   worker must not price it -- Triveni since 2026-11. */
const LIVE = CART_ITEMS.filter((i) => !i.retired);

let bad = 0;
const fail = (...m) => { console.log("  FAIL ", ...m); bad++; };
const pass = (...m) => console.log("  ok   ", ...m);

/* ---- 1. The two sides offer the same products, in the same order ---------
   Order is not cosmetic: both sides name a basket by joining its parts in
   list order, so a basket bought from a popup that disagrees with the worker
   produces an id the worker has never heard of. */
console.log("\n-- the allow-lists agree --");
const clientIds = CART_ITEMS.map((i) => i.id);
if (clientIds.join(",") !== MIXABLE.join(","))
  fail("CART_ITEMS order", clientIds.join(","), "!= MIXABLE order", MIXABLE.join(","));
else pass("CART_ITEMS and MIXABLE list the same ids in the same order");

/* ---- 2. ...and the same rules about what cannot share a cart ---- */
const norm = (pairs) => pairs.map((p) => [...p].sort().join("|")).sort().join(" , ");
if (norm(CART_EXCLUSIVE) !== norm(MIX_EXCLUSIVE))
  fail("CART_EXCLUSIVE", norm(CART_EXCLUSIVE), "!= MIX_EXCLUSIVE", norm(MIX_EXCLUSIVE));
else pass("CART_EXCLUSIVE and MIX_EXCLUSIVE forbid the same pairs");

/* ---- 3. Every advertised price matches the price that will be charged ---- */
console.log("\n-- single-item prices agree --");
for (const item of CART_ITEMS.filter((i) => i.retired)) {
  if (ITEMS[item.id]) fail(item.id, "is marked retired in the cart but the worker still sells it");
  else pass(item.id, "retired on both sides");
}
for (const item of LIVE) {
  if (!ITEMS[item.id]) { fail(item.id, "is offered in the cart but has no ITEMS row"); continue; }
  const wrong = ["INR", "USD"].filter((c) => item.price[c] !== ITEMS[item.id][c]);
  if (wrong.length) wrong.forEach((c) => fail(item.id, c, item.price[c], "vs worker", ITEMS[item.id][c]));
  else pass(item.id);
}

/* ---- 4. Every cart a buyer can actually build ----------------------------
   Enumerated from the real lists, so a new product or a new exclusion is
   covered here the moment it is added to either file. */
console.log("\n-- every legal cart --");
const discount = (sum, cur) => cur === "USD"
  ? Math.floor((sum * 0.9) / 100) * 100 - 1
  : Math.floor((sum * 0.9) / 1000) * 1000 - 100;

let carts = 0;
const liveIds = LIVE.map((i) => i.id);
for (let mask = 1; mask < (1 << liveIds.length); mask++) {
  const parts = liveIds.filter((_, i) => mask & (1 << i));
  if (parts.length < 2) continue;
  if (MIX_EXCLUSIVE.some(([a, b]) => parts.includes(a) && parts.includes(b))) continue;
  carts++;
  for (const cur of ["INR", "USD"]) {
    const sum    = parts.reduce((t, id) => t + ITEMS[id][cur], 0);
    const shown  = discount(parts.reduce((t, id) => t + CART_ITEMS.find((i) => i.id === id).price[cur], 0), cur);
    const charged = discount(sum, cur);
    if (shown !== charged) fail(parts.join("+"), cur, "popup", shown, "worker", charged);
    // The popup promises "10% off". Flooring must never land above that.
    else if (charged > sum * 0.9) fail(parts.join("+"), cur, "saving is under the advertised 10%");
    else if (cur === "INR") pass(parts.join("+"), "\u20b9" + charged / 100, "(was \u20b9" + sum / 100 + ")");
  }
}

/* ---- 5. The ready-made bundles -------------------------------------------
   Since 2026-09 the three advertised bundles carry hand-set prices instead of
   the derived 10%, which means a basket can be worth LESS as a bundle than the
   formula says. Both sides have to spot that and quote the bundle price, or
   the popup asks ₹619 for the basket the card beside it sells at ₹599.

   Checked here rather than in test-shop-worker.mjs because the failure is a
   DISAGREEMENT between two files, which is exactly what this test is for. */
console.log("\n-- the ready-made bundles --");
const CLIENT_BUNDLES = grab(client, "const BUNDLES = [", "\n];");
const SERVER_BUNDLES = grab(server, "const BUNDLES = {", "\n};");

for (const b of CLIENT_BUNDLES) {
  const server_ = SERVER_BUNDLES[b.id];
  if (!server_) { fail(b.id, "is advertised but the worker has no such bundle"); continue; }

  // The worker's parts list includes the free tools; the popup keeps those in
  // freeParts so they never inflate the struck-through "list" price.
  const paid = server_.parts.filter((p) => ITEMS[p]);
  const free = server_.parts.filter((p) => !ITEMS[p]);
  if (paid.slice().sort().join("+") !== b.parts.slice().sort().join("+"))
    fail(b.id, "paid parts", b.parts.join("+"), "!= worker", paid.join("+"));
  else if (free.slice().sort().join("+") !== (b.freeParts || []).slice().sort().join("+"))
    fail(b.id, "free parts", (b.freeParts || []).join("+"), "!= worker", free.join("+"));
  else pass(b.id, "parts agree (" + paid.length + " paid, " + free.length + " free)");

  for (const cur of ["INR", "USD"]) {
    const sum = paid.reduce((t, id) => t + ITEMS[id][cur], 0);
    // What the worker's ITEMS loop will build: the override, but never dearer
    // than the formula.
    const charged = server_[cur] != null ? Math.min(server_[cur], discount(sum, cur)) : discount(sum, cur);
    if (b.price[cur] !== charged) fail(b.id, cur, "card says", b.price[cur], "worker charges", charged);
    else if (b.list[cur] !== sum) fail(b.id, cur, "struck list", b.list[cur], "!= sum of parts", sum);
    else if (charged > sum) fail(b.id, cur, "costs more than buying the parts separately");
    else pass(b.id, cur, charged, "off a list of", sum);

    // And the hand-built basket of the same parts must not cost more. This is
    // the whole point of cartBundleFor() / bundleMatching().
    if (paid.length >= 2 && discount(sum, cur) < charged)
      fail(b.id, cur, "a hand-built cart of the same parts is CHEAPER than the bundle");
  }
}

console.log("\n" + carts + " legal carts checked in 2 currencies, " +
            LIVE.length + " item prices, " + CLIENT_BUNDLES.length +
            " ready-made bundles, 2 structural invariants");
console.log(bad === 0 ? "\nCART PARITY OK" : "\n" + bad + " FAILURES");
process.exit(bad === 0 ? 0 : 1);
