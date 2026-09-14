/* ============================================================================
   review-invites-from-d1.mjs — invite the people Razorpay never heard of

   backfill-from-razorpay.mjs builds its invite list from a Razorpay export, so
   it can only ever reach people who PAID. Everyone who took a free download is
   invisible to it: no payment, no row, no invite. They are not missing from the
   site's numbers -- handleLead() writes an `orders` row with kind='free' at the
   moment it sends the download email, so they have been counted all along --
   they have simply never been asked for a review.

   The list has to come from D1 rather than from a Brevo send log, and the
   reason is specific. The log records that "Your download is ready" was sent;
   it does not record WHICH free thing was behind it. Guessing wrong is not a
   cosmetic error: a /review submission is checked against what that address
   actually owns, so somebody sent to the wrong product writes their review and
   is then refused at the last step. D1 knows exactly. Ask D1.

   Run this in the Cloudflare D1 console and export the result as CSV:

     SELECT DISTINCT email, product FROM orders WHERE status = 'paid' AND kind = 'free' AND email NOT IN (SELECT email FROM orders WHERE kind = 'product') ORDER BY email;

   (One line, no comments -- that console flattens whatever it is given onto a
   single line, which turns any "--" into a comment over the rest of the query.)

   The NOT IN is what keeps a buyer out of this list: somebody who took the free
   screen and later bought something belongs in the buyers' campaign, and two
   "rate it" emails in one week reads as spam however true each one is.

   Then:

     node review-invites-from-d1.mjs free-downloads.csv --secret=<KEY_SECRET>

   Writes review-invites-free.csv and review-invite-free-email.html. Both hold
   live signed links -- .gitignore blocks them, and they should be deleted once
   the campaign has gone out.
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
const excludeFile = flags.exclude ? String(flags.exclude) : "";

if (!positional.length) {
  console.error(
    "Usage: node review-invites-from-d1.mjs <csv> --secret=<RAZORPAY_KEY_SECRET>\n\n" +
    "The CSV is the D1 export of free downloaders -- the query is in the comment\n" +
    "at the top of this file. Add --exclude=review-invites.csv to drop anyone\n" +
    "already on the buyers' list."
  );
  process.exit(1);
}
if (!fs.existsSync(positional[0])) {
  console.error("No such file: " + positional[0]);
  process.exit(1);
}
if (!secret) {
  console.error(
    "No --secret given. Every link in the output is signed with\n" +
    "RAZORPAY_KEY_SECRET and is worthless without it, so there is nothing\n" +
    "useful to write. Re-run with --secret=..."
  );
  process.exit(1);
}

/* ---- a small, correct CSV reader ---------------------------------------- */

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

function columnsOf(rows) {
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const email = header.findIndex((h) => /email|mail/.test(h));
  const product = header.findIndex((h) => /product|item/.test(h));
  if (email < 0 || product < 0) {
    console.error(
      "That file has no email and product columns. Its header is:\n  " +
      rows[0].join(", ") + "\n\n" +
      "Export the result of the SELECT at the top of this script, which names\n" +
      "both columns, rather than some other query."
    );
    process.exit(1);
  }
  return { email, product };
}

const rows = parseCsv(fs.readFileSync(positional[0], "utf8"));
if (rows.length < 2) {
  console.error("That file has a header and no rows, so there is nobody to invite.");
  process.exit(1);
}
const col = columnsOf(rows);

/* Anyone already invited, so nobody is asked twice in the same week. */
const already = new Set();
if (excludeFile) {
  if (!fs.existsSync(excludeFile)) {
    console.error("No such file: " + excludeFile);
    process.exit(1);
  }
  const ex = parseCsv(fs.readFileSync(excludeFile, "utf8"));
  const exCol = ex[0].findIndex((h) => /email|mail/i.test(h));
  for (const r of ex.slice(1)) {
    if (exCol > -1 && r[exCol]) already.add(r[exCol].trim().toLowerCase());
  }
}

/* ---- one invite per person ---------------------------------------------- */

const byPerson = new Map();
const skipped = { invited: 0, unreviewable: 0, badEmail: 0 };
const unreviewable = new Set();

for (const r of rows.slice(1)) {
  const email = String(r[col.email] || "").trim().toLowerCase();
  const product = String(r[col.product] || "").trim();
  if (!email || !email.includes("@")) { skipped.badEmail++; continue; }
  if (already.has(email)) { skipped.invited++; continue; }
  // The same fan-out the buyers' list uses: /review/confirm refuses a bundle or
  // a "mix:" id outright, so a link has to name a component, never the order.
  const target = componentsFor(product).find(isReviewable);
  if (!target) { skipped.unreviewable++; unreviewable.add(product); continue; }
  if (!byPerson.has(email)) byPerson.set(email, { email, product: target });
}

/* ---- links -------------------------------------------------------------- */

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

const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
const invites = [...byPerson.values()];
const invitesCsv = "EMAIL,PRODUCT,REVIEW_URL\n" +
  invites.map((o) => {
    const url = workerUrl + "/review/confirm?t=" + encodeURIComponent(mintReviewToken(o.email)) +
                "&p=" + encodeURIComponent(o.product);
    return [esc(o.email), esc(o.product), esc(url)].join(",");
  }).join("\n") + "\n";

/* ---- the email ----------------------------------------------------------
   Deliberately not the buyers' template with one word changed. These people
   paid nothing, so "what you bought" is false to them and reads as a mailshot
   that does not know who it is talking to. It also has a second job the buyers'
   email does not need: they came for one free thing and many have never seen
   the shop at all, so the last line points at it once, plainly, and stops. */

const emailHtml = `<!-- Brevo campaign template — FREE DOWNLOADERS.
     Import review-invites-free.csv as its OWN contact list (EMAIL, PRODUCT,
     REVIEW_URL) and send to that list only. Do not merge it with the buyers'
     list: this copy says "downloaded" and theirs says "bought", and each is
     false to the other group. -->
<div style="background:#F5F4EE;padding:32px 16px;font-family:Inter,-apple-system,'Segoe UI',sans-serif;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E4DA;border-radius:16px;overflow:hidden;">
    <div style="padding:30px 32px 0 32px;">
      <span style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B675E;">Ganesh S <span style="color:#BFF54A;">&middot;</span></span>
    </div>
    <div style="padding:20px 32px 32px 32px;font-size:16px;line-height:1.6;color:#211F1B;">
      <h1 style="margin:0 0 12px 0;font-size:22px;color:#211F1B;">Was it any use?</h1>
      <p style="margin:0 0 16px 0;">
        You downloaded something free from me a while back, and I never asked
        whether it was worth your time. I have just added ratings to the site,
        and an honest line from you would tell the next person more than
        anything I can write about it myself.
      </p>
      <p style="margin:0;">
        One click for the stars, and a box if you want to say more. If it was
        not much use, say that &mdash; that is the more useful review, and it is
        the one I would rather have.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;"><tr><td style="border-radius:100px;background:#BFF54A;">
        <a href="{{contact.REVIEW_URL}}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#211F1B;text-decoration:none;border-radius:100px;">Rate it &#9733;&#9733;&#9733;&#9733;&#9733;</a>
      </td></tr></table>
      <p style="margin:0;font-size:13px;color:#6B675E;">
        There is a paid shop behind that free download &mdash; reports,
        checklists and a few tools. Prices came down across all of it this
        month, so if you looked once and left, it is cheaper now.
      </p>
    </div>
    <div style="padding:18px 32px;border-top:1px solid #E7E4DA;font-size:12px;color:#6B675E;">
      Ganesh S &middot; Educational content, not investment advice.<br>
      You are getting this because you downloaded something from iamgani.com.
      <a href="{{unsubscribe}}" style="color:#6B675E;">Unsubscribe</a>.
    </div>
  </div>
</div>
`;

/* ---- write -------------------------------------------------------------- */

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "review-invites-free.csv"), invitesCsv);
fs.writeFileSync(path.join(outDir, "review-invite-free-email.html"), emailHtml);

const byProduct = new Map();
for (const o of invites) byProduct.set(o.product, (byProduct.get(o.product) || 0) + 1);

console.log("\n" + invites.length + " free downloaders to invite.");
for (const [p, n] of [...byProduct].sort((a, b) => b[1] - a[1])) {
  console.log("  " + String(n).padStart(3) + "  will be asked to rate  " + p);
}
if (skipped.invited) {
  console.log("  skipped " + skipped.invited + " already on the buyers' list");
}
if (skipped.unreviewable) {
  console.log("  skipped " + skipped.unreviewable + " with nothing reviewable behind them: " +
              [...unreviewable].join(", "));
}
if (skipped.badEmail) {
  console.log("  skipped " + skipped.badEmail + " rows with no usable email");
}

console.log("\nWritten to " + path.resolve(outDir) + ":");
console.log("  review-invites-free.csv        import as its OWN Brevo list");
console.log("  review-invite-free-email.html  paste as that campaign's HTML body");
console.log("\nBoth hold live signed links. Delete them once the campaign is sent.");
