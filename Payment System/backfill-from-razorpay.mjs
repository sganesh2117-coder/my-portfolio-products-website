/* ============================================================================
   backfill-from-razorpay.mjs

   WHY THIS EXISTS
   ---------------
   The D1 database only knows about sales made since shop-worker.js went live.
   The worker before it (worker.js, still deployed for the paid blog post) had
   no database at all, so every earlier sale exists in exactly one place:
   Razorpay. Those buyers cannot review anything and are not counted anywhere
   on the site, because as far as D1 is concerned they never bought.

   This turns a Razorpay export into:

     backfill.sql              INSERT OR IGNORE rows to paste into the D1 console
     review-invites.csv        one row per person, with a ready-made review link
     review-invite-email.html  a Brevo-ready template that uses those links

   WHAT IT DOES NOT DO
   -------------------
   It does not touch Razorpay, Cloudflare or D1. It reads files and writes
   three files. Everything it produces is for you to look at before you use it.

   WHICH EXPORT TO GIVE IT
   -----------------------
   Razorpay has two exports and they carry different halves of the answer:

     Transactions -> Orders     WHAT was bought   (the product is in `notes`)
     Transactions -> Payments   WHO bought it     (the customer's email)

   The Payments export usually carries both, because Razorpay copies the
   order's notes onto the payment. When it does not -- and on older accounts it
   does not -- hand this script BOTH files and it joins them on the order id:

     node backfill-from-razorpay.mjs payments.csv orders.csv --secret=<KEY_SECRET>

   Order matters not at all; each file is identified by its own header.

   USAGE
   -----
     node backfill-from-razorpay.mjs <csv> [<csv>] --secret=<RAZORPAY_KEY_SECRET>

   Optional:
     --worker=https://shop-worker.winxyz.workers.dev   (default, for the links)
     --out=.                                           (where to write)
     --days=90                                         (token lifetime)

   The secret is the same RAZORPAY_KEY_SECRET the worker signs tokens with; a
   link minted with anything else will be rejected. It can also come from the
   environment instead of the command line, which keeps it out of your shell
   history:  RAZORPAY_KEY_SECRET=... node backfill-from-razorpay.mjs ...

   The export's column names have changed between Razorpay dashboard versions,
   so nothing here is hard-coded to one spelling: the columns are matched by
   what they look like, and the script prints what it matched so you can see
   whether it guessed right before you run a line of SQL.
============================================================================ */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { componentsFor, isReviewable } from "./shop-worker.js";

/* ---- arguments ---------------------------------------------------------- */

const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (const arg of args) {
  const m = /^--([^=]+)=?(.*)$/.exec(arg);
  if (m) flags[m[1]] = m[2] || true;
  else positional.push(arg);
}

const secret = flags.secret || process.env.RAZORPAY_KEY_SECRET || "";
const workerUrl = String(flags.worker || "https://shop-worker.winxyz.workers.dev").replace(/\/+$/, "");
const outDir = String(flags.out || ".");
const tokenDays = Number(flags.days || 90);

if (!positional.length) {
  console.error(
    "Usage: node backfill-from-razorpay.mjs <csv> [<csv>] --secret=<RAZORPAY_KEY_SECRET>\n\n" +
    "Give it the Razorpay Payments export. If that export has no product in its\n" +
    "notes, give it the Orders export as well and it will join the two."
  );
  process.exit(1);
}
for (const p of positional) {
  if (!fs.existsSync(p)) {
    console.error("No such file: " + p);
    process.exit(1);
  }
}

/* ---- a small, correct CSV reader ----------------------------------------
   Razorpay's export quotes any field containing a comma, and product notes
   routinely do. Splitting on "," would silently shift every column after the
   first quoted one, which is the sort of bug that produces a plausible-looking
   file full of wrong data -- so this handles quotes and doubled quotes
   properly rather than assuming. */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }   // "" is a literal "
        else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') { quoted = true; continue; }
    if (c === ",") { row.push(field); field = ""; continue; }
    if (c === "\r") continue;
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; continue; }
    field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ""));
}

/* ---- reading one file ---------------------------------------------------- */

function findColumn(header, ...patterns) {
  for (const pattern of patterns) {
    const i = header.findIndex((h) => pattern.test(h));
    if (i > -1) return i;
  }
  return -1;
}

/* Razorpay writes the product into the ORDER's notes as JSON. Depending on
   which worker took the money, and which dashboard version produced the file,
   it arrives in one of three shapes:

     a whole JSON blob in one `notes` column   {"kind":"product","id":"ttl"}
     the old two-key shape                     {"product":"book"}
     already flattened into its own column     notes[id]

   So: try to parse it, and fall back to treating the cell as the id itself. */
function readNotes(raw) {
  const text = String(raw || "").trim();
  if (!text) return {};
  if (text[0] !== "{") return { id: text };
  try {
    const parsed = JSON.parse(text);
    return {
      id: parsed.id || parsed.product || "",
      email: parsed.email || "",
      kind: parsed.kind || "",
    };
  } catch {
    return {};
  }
}

/* The `orders` table stores money the way Razorpay's API does: in the
   currency's smallest unit, so ₹199 is 19900 and $7.99 is 799. The dashboard's
   CSV export prints the major unit instead, always with two decimals —
   "249.00". Importing that verbatim would file every historic sale at a
   hundredth of what it was. The decimal point is what tells the two apart. */
function readAmount(raw) {
  const text = String(raw || "").replace(/[^0-9.]/g, "");
  if (!text) return 0;
  const n = Number(text);
  if (!Number.isFinite(n)) return 0;
  return text.includes(".") ? Math.round(n * 100) : Math.round(n);
}

function toMillis(raw) {
  if (!raw) return Date.now();
  const text = String(raw).trim();
  // Razorpay exports either a unix timestamp in seconds, an ISO date, or
  // dd/mm/yyyy hh:mm:ss depending on the dashboard version. Node reads the
  // last one as mm/dd/yyyy, which silently moves a July order to a month that
  // may not exist -- so that shape is picked apart by hand.
  const n = Number(text);
  if (Number.isFinite(n) && n > 1000000000 && n < 4000000000) return n * 1000;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (dmy) {
    const [, d, mo, y, h = 0, mi = 0, s = 0] = dmy;
    return Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  }
  const parsed = new Date(text);
  return isNaN(parsed) ? Date.now() : parsed.getTime();
}

function readFile(file) {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  if (rows.length < 2) {
    console.error(path.basename(file) + " has a header and no rows.");
    process.exit(1);
  }
  const header = rows[0].map((h) => h.trim());
  const col = {
    id:       findColumn(header, /^id$/i, /payment[_ ]?id/i),
    orderId:  findColumn(header, /^order[_ ]?id$/i, /order[_ ]?id/i),
    email:    findColumn(header, /^email$/i, /customer[_ ]?email/i, /email/i),
    amount:   findColumn(header, /^amount$/i, /amount(?!.*refund)/i),
    currency: findColumn(header, /^currency$/i),
    status:   findColumn(header, /^status$/i),
    created:  findColumn(header, /created[_ ]?at/i, /^date$/i),
    notes:    findColumn(header, /notes\[id\]/i, /notes.*\bid\b/i, /^notes$/i, /product/i),
  };

  const body = rows.slice(1);
  const records = body.map((r) => {
    const notes = readNotes(col.notes > -1 ? r[col.notes] : "");
    const own = String(col.id > -1 ? r[col.id] || "" : "").trim();
    const emailCell = String(col.email > -1 ? r[col.email] || "" : "").trim().toLowerCase();
    return {
      own,
      orderId: String(col.orderId > -1 ? r[col.orderId] || "" : "").trim() || (/^order_/.test(own) ? own : ""),
      paymentId: /^pay_/.test(own) ? own : "",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCell) ? emailCell : (notes.email || "").toLowerCase(),
      product: notes.id || "",
      noteKind: notes.kind || "",
      amount: readAmount(col.amount > -1 ? r[col.amount] : ""),
      currency: String(col.currency > -1 ? r[col.currency] || "INR" : "INR").toUpperCase(),
      status: String(col.status > -1 ? r[col.status] || "" : "").toLowerCase(),
      created: toMillis(col.created > -1 ? r[col.created] : null),
    };
  });

  // What kind of export is this? The Orders export's own id column holds
  // order_..., the Payments export's holds pay_... and carries order_id
  // alongside. Anything else is judged on whether it has emails.
  const looksLikeOrders = records.some((r) => /^order_/.test(r.own));
  const kind = looksLikeOrders ? "orders" : "payments";

  console.log("\n" + path.basename(file) + "  — read as the " + kind.toUpperCase() + " export");
  for (const [name, i] of Object.entries(col)) {
    console.log("  " + name.padEnd(9) + (i > -1 ? header[i] : "— not found"));
  }
  console.log("  " + String(records.length).padEnd(9) + "rows");

  return { file, kind, records };
}

const files = positional.map(readFile);

/* ---- join --------------------------------------------------------------
   Orders carry WHAT, payments carry WHO, and either file may carry both. The
   order id is the one key they always share. */

const isPaid = (s) => !s || /captured|paid|success|authorized/.test(s);

const productByOrderId = new Map();
const emailByOrderId = new Map();

for (const { records } of files) {
  for (const r of records) {
    if (!r.orderId) continue;
    if (r.product && !productByOrderId.has(r.orderId)) productByOrderId.set(r.orderId, r);
    if (r.email && !emailByOrderId.has(r.orderId)) emailByOrderId.set(r.orderId, r.email);
  }
}

const orders = [];
const seen = new Set();
const skipped = { notPaid: 0, noEmail: 0, noProduct: 0, notAProduct: 0 };
let paidRows = 0;

for (const { records } of files) {
  for (const r of records) {
    if (!isPaid(r.status)) { skipped.notPaid++; continue; }
    paidRows++;

    const source = r.product ? r : (productByOrderId.get(r.orderId) || r);
    const product = source.product;
    const noteKind = source.noteKind;
    const email = r.email || emailByOrderId.get(r.orderId) || "";

    // The ₹149 paid blog post is not a product, has no file, and cannot be
    // reviewed. It belongs in `orders` with kind 'post' or not at all; adding
    // it here would put a post id into a review invite.
    if (noteKind === "post") { skipped.notAProduct++; continue; }
    if (!product) { skipped.noProduct++; continue; }
    if (!email) { skipped.noEmail++; continue; }

    // Deterministic id, so re-running this against a later, bigger export
    // cannot create a second row for a payment already imported. rzp_order_id
    // is UNIQUE in the schema, which dedupes against rows shop-worker itself
    // wrote, so anything already in D1 is ignored rather than duplicated.
    const key = r.paymentId || r.orderId || (email + product + r.created);
    if (seen.has(key)) continue;
    seen.add(key);

    orders.push({
      id: "ord_rzp_" + (r.paymentId || r.orderId ||
        crypto.createHash("sha1").update(email + product + r.created).digest("hex").slice(0, 16)),
      email,
      product,
      kind: "product",
      amount: r.amount || source.amount || 0,
      currency: r.currency || source.currency || "INR",
      rzp_order_id: r.orderId || null,
      rzp_payment_id: r.paymentId || null,
      created: r.created || source.created,
    });
  }
}

/* ---- say exactly what is missing, and how to go and get it --------------
   Printed whether or not anything imported. A run that quietly drops 31 of 37
   buyers and reports success is worse than one that fails outright. */

function reportMissing() {
  if (skipped.noEmail) {
    console.log(
      "\n" + skipped.noEmail + " paid orders say WHAT was bought but not BY WHOM,\n" +
      "so they could not be imported and those buyers cannot be invited.\n\n" +
      "That is what the ORDERS export looks like: Razorpay keeps the customer's\n" +
      "email on the PAYMENT, not on the order. Go and get the other file:\n\n" +
      "  Razorpay -> Transactions -> Payments\n" +
      "  Status filter: Captured.  Date range: from before your first ever sale.\n" +
      "  Export -> CSV, with Notes ticked.\n\n" +
      "Then run this again with both files, in either order:\n\n" +
      "  node backfill-from-razorpay.mjs payments.csv orders.csv --secret=...\n"
    );
  }
  if (skipped.noProduct) {
    console.log(
      "\n" + skipped.noProduct + " paid orders say WHO bought but not WHAT.\n\n" +
      "Re-export with 'Notes' ticked in the export dialog, or add the Orders\n" +
      "export as a second file so the product can be joined on the order id.\n"
    );
  }
}

if (!orders.length) {
  console.log("\n" + paidRows + " paid rows, and not one of them could be imported.");
  reportMissing();
  process.exit(1);
}

/* ---- backfill.sql -------------------------------------------------------
   INSERT OR IGNORE, and review_asked = 1 on every row. These people bought
   months ago; the daily cron must not wake up and mail all of them at once
   as though they had just checked out. They get the one deliberate invite
   you send by hand from review-invites.csv instead. */

const sqlEscape = (v) => (v == null ? "NULL" : "'" + String(v).replace(/'/g, "''") + "'");

const sql =
  "-- Historic Razorpay payments, imported " + new Date().toISOString().slice(0, 10) + "\n" +
  "-- Source: " + files.map((f) => path.basename(f.file)).join(" + ") +
  " (" + orders.length + " paid orders)\n" +
  "--\n" +
  "-- Paste into the Cloudflare D1 console for iamgani-shop. Safe to run twice:\n" +
  "-- every row uses INSERT OR IGNORE against a deterministic id, and\n" +
  "-- rzp_order_id is UNIQUE, so anything shop-worker already recorded is\n" +
  "-- skipped rather than duplicated.\n" +
  "--\n" +
  "-- review_asked is 1 on every row ON PURPOSE: these are old orders, and the\n" +
  "-- daily cron must not treat them as fresh and email everyone at once.\n\n" +
  orders
    .map((o) =>
      "INSERT OR IGNORE INTO orders (id, email, product, kind, amount, currency, status, " +
      "rzp_order_id, rzp_payment_id, created, paid_at, email_sent, review_asked) VALUES (" +
      [sqlEscape(o.id), sqlEscape(o.email), sqlEscape(o.product), sqlEscape(o.kind),
       o.amount, sqlEscape(o.currency), "'paid'", sqlEscape(o.rzp_order_id),
       sqlEscape(o.rzp_payment_id), o.created, o.created, 1, 1].join(", ") +
      ");"
    )
    .join("\n") + "\n";

/* ---- review-invites.csv -------------------------------------------------
   One row per PERSON, not per payment: someone who bought three things gets
   one email, pointed at the first reviewable thing they bought.

   That fan-out is not cosmetic. /review/confirm refuses a bundle id and a
   "mix:" id outright -- a bundle's rating is its components' ratings -- so a
   link built from the raw order id would 403 for anyone who bought a bundle,
   which here is most people. componentsFor() and isReviewable() are imported
   from the worker itself so the two can never drift apart. */

function b64url(s) {
  return Buffer.from(s, "utf8").toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function mintReviewToken(email) {
  const payload = b64url(JSON.stringify({
    email,
    scope: "review",
    exp: Date.now() + tokenDays * 86400000,
  }));
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return payload + "." + sig;
}

const byPerson = new Map();
const unreviewable = new Set();
for (const o of orders) {
  const target = componentsFor(o.product).find(isReviewable);
  if (!target) { unreviewable.add(o.product); continue; }
  if (!byPerson.has(o.email)) byPerson.set(o.email, { email: o.email, product: target });
}

let invitesCsv = "";
if (!secret) {
  console.log(
    "\nNo secret given, so review-invites.csv was NOT written. The links in it\n" +
    "are signed with RAZORPAY_KEY_SECRET and are worthless without it. Re-run\n" +
    "with --secret=... when you are ready to send the invites."
  );
} else {
  const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  invitesCsv = "EMAIL,PRODUCT,REVIEW_URL\n" +
    [...byPerson.values()].map((o) => {
      const url = workerUrl + "/review/confirm?t=" + encodeURIComponent(mintReviewToken(o.email)) +
                  "&p=" + encodeURIComponent(o.product);
      return [esc(o.email), esc(o.product), esc(url)].join(",");
    }).join("\n") + "\n";
}

/* ---- the email itself ---------------------------------------------------
   Brevo substitutes {{contact.REVIEW_URL}} per recipient from the CSV columns
   above, so one campaign sends everyone their own one-click link. The
   unsubscribe tag is required, not decoration: this goes to real customers,
   and a marketing email without a way out is not one you should send. */

const emailHtml = `<!-- Brevo campaign template.
     Import review-invites.csv as a contact list (EMAIL, PRODUCT, REVIEW_URL),
     then paste this as the HTML body. {{contact.REVIEW_URL}} becomes each
     person's own signed link. -->
<div style="background:#F5F4EE;padding:32px 16px;font-family:Inter,-apple-system,'Segoe UI',sans-serif;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E4DA;border-radius:16px;overflow:hidden;">
    <div style="padding:30px 32px 0 32px;">
      <span style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B675E;">Ganesh S <span style="color:#BFF54A;">&middot;</span></span>
    </div>
    <div style="padding:20px 32px 32px 32px;font-size:16px;line-height:1.6;color:#211F1B;">
      <h1 style="margin:0 0 12px 0;font-size:22px;color:#211F1B;">Would you rate what you bought?</h1>
      <p style="margin:0 0 16px 0;">
        You bought something from me a while back, and I have never asked what you
        made of it. I have just added ratings to the site, and yours would be the
        first thing a new reader sees.
      </p>
      <p style="margin:0;">
        It is one click for a star rating, and a box if you want to say more.
        Please be honest &mdash; a page of nothing but five stars helps nobody,
        least of all me.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;"><tr><td style="border-radius:100px;background:#BFF54A;">
        <a href="{{contact.REVIEW_URL}}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#211F1B;text-decoration:none;border-radius:100px;">Rate it &#9733;&#9733;&#9733;&#9733;&#9733;</a>
      </td></tr></table>
      <p style="margin:0;font-size:13px;color:#6B675E;">
        Prices came down across the shop this month too &mdash; if you were
        waiting on something, it is cheaper than when you last looked.
      </p>
    </div>
    <div style="padding:18px 32px;border-top:1px solid #E7E4DA;font-size:12px;color:#6B675E;">
      Ganesh S &middot; Educational content, not investment advice.<br>
      You are getting this because you bought or downloaded something from iamgani.com.
      <a href="{{unsubscribe}}" style="color:#6B675E;">Unsubscribe</a>.
    </div>
  </div>
</div>
`;

/* ---- write ---------------------------------------------------------------- */

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "backfill.sql"), sql);
fs.writeFileSync(path.join(outDir, "review-invite-email.html"), emailHtml);
if (invitesCsv) fs.writeFileSync(path.join(outDir, "review-invites.csv"), invitesCsv);

console.log("\n" + orders.length + " paid orders from " + byPerson.size + " people.");
if (skipped.notPaid) console.log("  skipped " + skipped.notPaid + " not paid (created / attempted / failed / refunded)");
if (skipped.notAProduct) console.log("  skipped " + skipped.notAProduct + " paid blog posts — not a product, nothing to review");
if (skipped.noEmail) console.log("  skipped " + skipped.noEmail + " with no email anywhere in the files given");
if (skipped.noProduct) console.log("  skipped " + skipped.noProduct + " with no product in the notes");
if (unreviewable.size) console.log("  no reviewable component for: " + [...unreviewable].join(", "));
reportMissing();

console.log("\nWritten to " + path.resolve(outDir) + ":");
console.log("  backfill.sql              paste into the D1 console");
if (invitesCsv) console.log("  review-invites.csv        import into Brevo as a contact list");
console.log("  review-invite-email.html  paste as the campaign body");

console.log("\nThe buyers, for your own reference:");
for (const email of [...byPerson.keys()].sort()) console.log("  " + email);

if (invitesCsv) {
  console.log(
    "\nreview-invites.csv contains signed links that let their holder post a\n" +
    "review as that person. Treat it like a password file: do not commit it,\n" +
    "and delete it once the campaign has gone out."
  );
}
