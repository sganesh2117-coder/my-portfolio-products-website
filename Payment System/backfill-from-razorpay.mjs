/* ============================================================================
   backfill-from-razorpay.mjs

   WHY THIS EXISTS
   ---------------
   The D1 database only knows about sales made since shop-worker.js went live.
   The worker before it (worker.js, still deployed for the paid blog post) had
   no database at all, so every earlier sale exists in exactly one place:
   Razorpay. Those buyers cannot review anything and are not counted anywhere
   on the site, because as far as D1 is concerned they never bought.

   This turns a Razorpay payments export into:

     backfill.sql            INSERT OR IGNORE rows to paste into the D1 console
     review-invites.csv      one row per person, with a ready-made review link
     review-invite-email.html  a Brevo-ready template that uses those links

   WHAT IT DOES NOT DO
   -------------------
   It does not touch Razorpay, Cloudflare or D1. It reads a file and writes
   three files. Everything it produces is for you to look at before you use it.

   USAGE
   -----
     node backfill-from-razorpay.mjs payments.csv --secret=<RAZORPAY_KEY_SECRET>

   Optional:
     --worker=https://shop-worker.winxyz.workers.dev   (default, for the links)
     --out=.                                           (where to write)
     --days=90                                         (token lifetime)

   The secret is the same RAZORPAY_KEY_SECRET the worker signs tokens with; a
   link minted with anything else will be rejected. It can also come from the
   environment instead of the command line, which keeps it out of your shell
   history:  RAZORPAY_KEY_SECRET=... node backfill-from-razorpay.mjs ...

   GETTING THE CSV
   ---------------
   Razorpay dashboard -> Transactions -> Payments -> filter Status = Captured,
   date range = the beginning -> Export -> CSV. The file arrives by email or
   downloads directly depending on its size.

   The export's column names have changed between Razorpay dashboard versions,
   so nothing here is hard-coded to one spelling: the columns are matched by
   what they look like, and the script prints what it matched so you can see
   whether it guessed right before you run a line of SQL.
============================================================================ */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/* ---- arguments ---------------------------------------------------------- */

const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (const arg of args) {
  const m = /^--([^=]+)=?(.*)$/.exec(arg);
  if (m) flags[m[1]] = m[2] || true;
  else positional.push(arg);
}

const csvPath = positional[0];
const secret = flags.secret || process.env.RAZORPAY_KEY_SECRET || "";
const workerUrl = String(flags.worker || "https://shop-worker.winxyz.workers.dev").replace(/\/+$/, "");
const outDir = String(flags.out || ".");
const tokenDays = Number(flags.days || 90);

if (!csvPath) {
  console.error("Usage: node backfill-from-razorpay.mjs <payments.csv> --secret=<RAZORPAY_KEY_SECRET>");
  process.exit(1);
}
if (!fs.existsSync(csvPath)) {
  console.error("No such file: " + csvPath);
  process.exit(1);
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

const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
if (rows.length < 2) {
  console.error("That file has a header and no rows.");
  process.exit(1);
}
const header = rows[0].map((h) => h.trim());
const body = rows.slice(1);

/* ---- work out which column is which ------------------------------------- */

function findColumn(...patterns) {
  for (const pattern of patterns) {
    const i = header.findIndex((h) => pattern.test(h));
    if (i > -1) return i;
  }
  return -1;
}

const col = {
  paymentId: findColumn(/^id$/i, /payment[_ ]?id/i),
  orderId:   findColumn(/^order[_ ]?id$/i, /order[_ ]?id/i),
  email:     findColumn(/^email$/i, /customer[_ ]?email/i, /email/i),
  amount:    findColumn(/^amount$/i, /amount(?!.*refund)/i),
  currency:  findColumn(/^currency$/i),
  status:    findColumn(/^status$/i),
  created:   findColumn(/created[_ ]?at/i, /^date$/i),
  // /checkout writes the product id into the Razorpay order's notes, so the
  // export carries it as a column named something like notes[id].
  product:   findColumn(/notes\[id\]/i, /notes.*\bid\b/i, /^notes$/i, /product/i),
};

console.log("Columns matched:");
for (const [name, i] of Object.entries(col)) {
  console.log("  " + name.padEnd(10) + (i > -1 ? header[i] : "— not found"));
}
if (col.email === -1) {
  console.error("\nNo email column found, so there is nobody to import. Check the export.");
  process.exit(1);
}
if (col.product === -1) {
  console.error(
    "\nNo product column found. Razorpay only includes order notes in the export\n" +
    "when 'Notes' is ticked in the export dialog -- re-export with it on, or the\n" +
    "rows cannot say WHAT each person bought."
  );
  process.exit(1);
}

/* ---- turn rows into orders ---------------------------------------------- */

const sqlEscape = (v) => (v == null ? "NULL" : "'" + String(v).replace(/'/g, "''") + "'");

function toMillis(raw) {
  if (!raw) return Date.now();
  // Razorpay exports either a unix timestamp in seconds or a printed date,
  // depending on the dashboard version.
  const n = Number(raw);
  if (Number.isFinite(n) && n > 1000000000 && n < 4000000000) return n * 1000;
  const d = new Date(raw);
  return isNaN(d) ? Date.now() : d.getTime();
}

const orders = [];
const skipped = { notCaptured: 0, noEmail: 0, noProduct: 0 };

for (const r of body) {
  const status = col.status > -1 ? String(r[col.status] || "").toLowerCase() : "captured";
  if (status && !/captured|paid|success/.test(status)) { skipped.notCaptured++; continue; }

  const email = String(r[col.email] || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped.noEmail++; continue; }

  const product = String(r[col.product] || "").trim();
  if (!product) { skipped.noProduct++; continue; }

  const paymentId = col.paymentId > -1 ? String(r[col.paymentId] || "").trim() : "";
  const created = toMillis(col.created > -1 ? r[col.created] : null);

  orders.push({
    // Deterministic, so re-running this after a second export cannot create a
    // duplicate row for a payment already imported.
    id: "ord_rzp_" + (paymentId || crypto.createHash("sha1").update(email + product + created).digest("hex").slice(0, 16)),
    email,
    product,
    kind: "product",
    amount: col.amount > -1 ? Math.round(Number(String(r[col.amount]).replace(/[^0-9.]/g, "")) || 0) : 0,
    currency: col.currency > -1 ? String(r[col.currency] || "INR").toUpperCase() : "INR",
    rzp_order_id: col.orderId > -1 ? String(r[col.orderId] || "").trim() || null : null,
    rzp_payment_id: paymentId || null,
    created,
  });
}

/* ---- backfill.sql -------------------------------------------------------
   INSERT OR IGNORE, and review_asked = 1 on every row. These people bought
   months ago; the daily cron must not wake up and mail all of them at once
   as though they had just checked out. They get the one deliberate invite
   you send by hand from review-invites.csv instead. */

const sql =
  "-- Historic Razorpay payments, imported " + new Date().toISOString().slice(0, 10) + "\n" +
  "-- Source: " + path.basename(csvPath) + " (" + orders.length + " captured payments)\n" +
  "--\n" +
  "-- Paste into the Cloudflare D1 console for iamgani-shop. Safe to run twice:\n" +
  "-- every row uses INSERT OR IGNORE against a deterministic id, so a second\n" +
  "-- run of a bigger export adds only what is new.\n" +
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
   one email, pointed at the first thing they bought. */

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
for (const o of orders) {
  if (!byPerson.has(o.email)) byPerson.set(o.email, o);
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

console.log("\n" + orders.length + " captured payments from " + byPerson.size + " people.");
if (skipped.notCaptured) console.log("  skipped " + skipped.notCaptured + " not captured (failed / refunded / pending)");
if (skipped.noEmail) console.log("  skipped " + skipped.noEmail + " with no usable email");
if (skipped.noProduct) console.log("  skipped " + skipped.noProduct + " with no product in the notes");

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
