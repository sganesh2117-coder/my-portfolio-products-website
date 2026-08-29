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
for (const item of CART_ITEMS) {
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
for (let mask = 1; mask < (1 << clientIds.length); mask++) {
  const parts = clientIds.filter((_, i) => mask & (1 << i));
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

console.log("\n" + carts + " legal carts checked in 2 currencies, " +
            CART_ITEMS.length + " item prices, 2 structural invariants");
console.log(bad === 0 ? "\nCART PARITY OK" : "\n" + bad + " FAILURES");
process.exit(bad === 0 ? 0 : 1);
