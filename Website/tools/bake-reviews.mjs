/* ============================================================================
   bake-reviews.mjs  —  write the star ratings into the HTML before a deploy

   WHY THIS EXISTS
   ---------------
   main.js already injects an AggregateRating into every product page at
   runtime, and Google does render JavaScript. But it renders it on a second
   pass, days or weeks after the first crawl, and only when it feels like
   spending the budget. Until then the page has no rating in it at all, which
   is exactly the window in which you want the stars showing in search results.

   This writes the same block straight into the file, so it is in the HTML the
   crawler gets on the first request. main.js checks for it and stands down
   where it finds one — two AggregateRating blocks for one product is a
   structured-data error, not a belt-and-braces.

   Run it AFTER the worker is live and BEFORE you drag Website/ to Netlify.
   Re-run it whenever the ratings have moved enough to be worth re-deploying
   for. Skipping it costs you nothing except crawl latency; the runtime
   injection still works.

   USAGE
   -----
     node Website/tools/bake-reviews.mjs            write the files
     node Website/tools/bake-reviews.mjs --dry      say what it would write
     node Website/tools/bake-reviews.mjs --strip    take every baked block out

   Optional:
     --worker=https://shop-worker.winxyz.workers.dev   (default: read from main.js)
     --site=https://iamgani.com                        (for the product URL)

   WHAT IT TOUCHES
   ---------------
   Only files that already carry a data-reviews mount, and only the block
   between the two marker comments. Everything else in the file is left
   byte-for-byte alone, line endings included.
============================================================================ */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(HERE, "..");

/* The same floor as MIN_REVIEWS in js/main.js: no stars, on the page or in
   its structured data, until a product has three reviews. */
const MIN_REVIEWS = 3;

const OPEN = "<!-- baked-reviews:start — written by Website/tools/bake-reviews.mjs, do not edit by hand -->";
const CLOSE = "<!-- baked-reviews:end -->";

/* ---- arguments ---------------------------------------------------------- */

const flags = {};
for (const arg of process.argv.slice(2)) {
  const m = /^--([^=]+)=?(.*)$/.exec(arg);
  if (m) flags[m[1]] = m[2] || true;
}
const dry = !!flags.dry;
const strip = !!flags.strip;
const site = String(flags.site || "https://iamgani.com").replace(/\/+$/, "");

/* The worker URL lives in main.js's CONFIG and nowhere else, so read it from
   there rather than keeping a second copy that can fall out of step. */
function workerUrlFromConfig() {
  const src = fs.readFileSync(path.join(SITE_DIR, "js", "main.js"), "utf8");
  const m = /shopWorkerUrl:\s*"([^"]+)"/.exec(src);
  return (m ? m[1] : "").replace(/\/+$/, "");
}
const workerUrl = String(flags.worker || workerUrlFromConfig()).replace(/\/+$/, "");

/* ---- find the pages that show reviews ------------------------------------ */

const pages = fs
  .readdirSync(SITE_DIR)
  .filter((f) => f.endsWith(".html"))
  .map((f) => path.join(SITE_DIR, f))
  .map((file) => ({ file, html: fs.readFileSync(file, "utf8") }))
  .map((page) => {
    const m = /<[^>]*\sdata-reviews="([^"]+)"/.exec(page.html);
    return m ? { ...page, products: m[1].split(",").map((s) => s.trim()).filter(Boolean) } : null;
  })
  .filter(Boolean);

if (!pages.length) {
  console.error("No page in " + SITE_DIR + " carries a data-reviews mount. Nothing to do.");
  process.exit(1);
}

/* ---- writing ------------------------------------------------------------- */

/* Where a previously baked block sits, including the line break and indent in
   front of it. Taking those too is what makes writing and stripping exact
   inverses: strip a file that was never baked from a file that was, and you
   get the original back byte for byte, with nothing left behind to notice in
   next month's diff. */
function bakedRegion(html) {
  const start = html.indexOf(OPEN);
  if (start < 0) return null;
  const end = html.indexOf(CLOSE, start);
  if (end < 0) return null;

  let from = start;
  while (from > 0 && (html[from - 1] === " " || html[from - 1] === "\t")) from--;
  if (html[from - 1] === "\n") from--;
  if (html[from - 1] === "\r") from--;
  return { from, to: end + CLOSE.length };
}

/* Replace the block if there is one, otherwise put it immediately before
   </head>. Splicing rather than re-serialising means a file that has never
   been baked comes out identical except for the inserted lines — no reflowed
   attributes, no changed line endings, nothing to squint at in a diff. */
function spliceBlock(html, block) {
  const eol = html.includes("\r\n") ? "\r\n" : "\n";
  // Match whatever indentation the line before </head> uses, so the inserted
  // block does not stand out as machine-written in an otherwise tidy file.
  const indent = (/\n([ \t]*)<\/head>/i.exec(html) || [, "  "])[1];
  const laid = block ? eol + block.split("\n").map((l) => (l ? indent + l : l)).join(eol) : "";

  const region = bakedRegion(html);
  if (region) return html.slice(0, region.from) + laid + html.slice(region.to);
  if (!block) return html;

  const head = html.search(/<\/head>/i);
  if (head < 0) return null;
  // Back up over the whitespace that opens the </head> line, so the block
  // lands on its own line rather than splitting that one.
  let at = head;
  while (at > 0 && (html[at - 1] === " " || html[at - 1] === "\t")) at--;
  return html.slice(0, at) + laid.slice(eol.length) + eol + html.slice(at);
}

function blockFor(name, url, avg, count) {
  const json = JSON.stringify(
    {
      "@context": "https://schema.org",
      "@type": "Product",
      // The same @id tools/structured-data.py gives this page's Product (with
      // its offers), so the rating and the offers read as one product.
      "@id": url + "#product",
      name,
      url,
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: Math.round(avg * 10) / 10,
        reviewCount: count,
        bestRating: 5,
        worstRating: 1,
      },
    },
    null,
    2
  );
  return (
    OPEN + "\n" +
    '<script type="application/ld+json" data-baked-reviews>\n' +
    json + "\n" +
    "</script>\n" +
    CLOSE
  );
}

function titleOf(html) {
  const m = /<title>([\s\S]*?)<\/title>/i.exec(html);
  // Same rule the runtime injection uses, so the two can never name the same
  // product two different things: everything before the em dash.
  return m ? m[1].split("—")[0].trim() : "";
}

/* ---- strip mode ---------------------------------------------------------- */

if (strip) {
  let n = 0;
  for (const page of pages) {
    const out = spliceBlock(page.html, "");
    if (out !== null && out !== page.html) {
      if (!dry) fs.writeFileSync(page.file, out);
      n++;
      console.log((dry ? "would strip  " : "stripped     ") + path.basename(page.file));
    }
  }
  console.log("\n" + n + " file" + (n === 1 ? "" : "s") + (dry ? " would be changed." : " changed."));
  process.exit(0);
}

/* ---- fetch the numbers --------------------------------------------------- */

if (!workerUrl) {
  console.error("No worker URL. Pass --worker=https://... or set CONFIG.shopWorkerUrl in js/main.js.");
  process.exit(1);
}

let products;
try {
  const res = await fetch(workerUrl + "/reviews/summary");
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  products = (data && data.products) || {};
} catch (err) {
  console.error(
    "Could not read " + workerUrl + "/reviews/summary\n  " + err.message + "\n\n" +
    "The worker has to be deployed before this can bake anything. If you have\n" +
    "not put shop-worker.js up yet, do that first — and if you never run this\n" +
    "at all, the ratings still appear, just a crawl or two later."
  );
  process.exit(1);
}

/* ---- bake ---------------------------------------------------------------- */

let written = 0;
let skipped = 0;

for (const page of pages) {
  /* A page that lists two tiers (checklist and checklist-ai) shows one merged
     rating, so the average is weighted by each tier's count — the same number
     the merged on-page list produces. Adding the two averages and halving
     them would let one review of one tier outvote twenty of the other. */
  let total = 0;
  let count = 0;
  for (const id of page.products) {
    const row = products[id];
    if (!row || !row.count) continue;
    total += Number(row.avg) * Number(row.count);
    count += Number(row.count);
  }

  const name = titleOf(page.html);
  const slug = path.basename(page.file);
  // The page's own canonical, when it has one. Half these pages are served at
  // a clean URL by a 200-rewrite in _redirects and half are not, and guessing
  // which is which from the filename would put the wrong address in the
  // structured data for whichever half I guessed wrong.
  const canonical = (/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i.exec(page.html) || [])[1];
  const url = canonical || site + "/" + (slug === "index.html" ? "" : slug);

  // Below the floor, no block. The page itself shows no stars until three
  // reviews (MIN_REVIEWS in js/main.js), and a rating in the structured data
  // that the visitor cannot see is against Google's own guidelines -- the kind
  // of thing that gets rich results turned off for a whole domain.
  const shown = count >= MIN_REVIEWS;
  const block = shown ? blockFor(name, url, total / count, count) : "";
  const out = spliceBlock(page.html, block);

  if (out === null) {
    console.log("  no </head> in " + slug + " — skipped");
    skipped++;
    continue;
  }
  if (out === page.html) {
    console.log("  " + slug.padEnd(26) + (shown ? "already current" : count + " of " + MIN_REVIEWS + " reviews needed"));
    skipped++;
    continue;
  }
  if (!dry) fs.writeFileSync(page.file, out);
  console.log(
    (dry ? "  would bake " : "  baked      ") + slug.padEnd(26) +
    (shown ? (Math.round((total / count) * 10) / 10) + " ★ from " + count + " reviews"
           : "removed — under " + MIN_REVIEWS + " reviews")
  );
  written++;
}

console.log(
  "\n" + written + " page" + (written === 1 ? "" : "s") + (dry ? " would change" : " changed") +
  (skipped ? ", " + skipped + " left alone" : "") + "."
);
if (written && !dry) console.log("Deploy Website/ for this to reach anyone.");
