/* Test harness for blog-worker.js. Run with:
     node "Payment System/test-blog-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response).

   Why this file exists: the worker gained a ?pub= parameter, and its cache key
   used to be a bare origin + "/feed-cache" — a key that ignores path AND
   query. With two publications behind one worker, that meant whichever feed
   was fetched first got served to everyone for the next 30 minutes. That
   failure is invisible in a browser (you just see the wrong posts, correctly
   rendered), so it is pinned down here instead.

   Same hand-rolled, zero-dependency style as test-shop-worker.mjs. */

import worker from "./blog-worker.js";

let pass = 0,
  fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (detail ? "  -> " + detail : "")); }
}
function eq(name, actual, expected) {
  check(name, actual === expected, "got " + JSON.stringify(actual) + ", want " + JSON.stringify(expected));
}

/* ------------------------------------------------------------------
   Fakes. `caches.default` does not exist in Node, and it is central to
   the bug above, so it is modelled properly: a Map keyed by the request
   URL the worker actually builds.
------------------------------------------------------------------ */
const cacheStore = new Map();
globalThis.caches = {
  default: {
    async match(req) {
      const hit = cacheStore.get(req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) { cacheStore.set(req.url, res); },
  },
};

let fetched = [];
const realFetch = globalThis.fetch;

function archive(title) {
  return [{ title, subtitle: "sub of " + title, canonical_url: "https://x/p/1", post_date: "2026-08-01", cover_image: "" }];
}

/* One note, shaped exactly like a real item from
   substack.com/api/v1/reader/feed/profile/{id}?types[]=note — the body is a
   plain string with no title field, which is the whole reason notes need
   their own parser. */
const LONG_NOTE_BODY =
  "The turbine business was demerged into a listed shell in FY2011 and promptly reported a loss, " +
  "which is a long enough sentence to force the title split.";
function notesPayload() {
  return {
    items: [
      { type: "comment", context: { type: "note", timestamp: "2026-08-28T03:23:08.254Z" },
        comment: { id: 324259940, body: LONG_NOTE_BODY, date: "2026-08-28T03:23:08.254Z" } },
      { type: "comment", context: { type: "note" }, comment: { id: 1, body: "Short one." } },
      { type: "comment", context: { type: "note" }, comment: { id: 2 } }, // no body -> skipped
    ],
  };
}

function installFetch() {
  fetched = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    fetched.push(u);
    if (u.includes("/api/v1/reader/feed/profile/")) {
      return new Response(JSON.stringify(notesPayload()), { status: 200 });
    }
    if (u.includes("listingstracker.substack.com")) {
      return new Response(JSON.stringify(archive("LISTINGS POST")), { status: 200 });
    }
    if (u.includes("sganesh17.substack.com")) {
      return new Response(JSON.stringify(archive("MAIN POST")), { status: 200 });
    }
    return new Response("nope", { status: 404 });
  };
}

const ctx = { waitUntil: (p) => p };
async function get(query) {
  const req = new Request("https://blog.example.com/" + (query || ""));
  const res = await worker.fetch(req, {}, ctx);
  return { res, body: await res.json() };
}

console.log("\n-- blog worker: each publication serves its OWN posts --");
{
  cacheStore.clear();
  installFetch();
  const main = await get("");
  const listings = await get("?pub=listings");
  eq("main returns its own post", main.body.posts[0].title, "MAIN POST");
  eq("listings returns its own post", listings.body.posts[0].title, "LISTINGS POST");
  eq("main is labelled", main.body.pub, "main");
  eq("listings is labelled", listings.body.pub, "listings");
}

console.log("\n-- blog worker: the cache key includes the publication (the cross-serving bug) --");
{
  cacheStore.clear();
  installFetch();
  await get("");                       // warms the cache for main
  const listings = await get("?pub=listings");
  // If the cache key ignored ?pub=, this would come back as MAIN POST.
  eq("listings is not served main's cached feed", listings.body.posts[0].title, "LISTINGS POST");
  // Four, not two: each publication writes a fresh entry AND a long-lived
  // stale copy that is only ever read when upstream fails.
  eq("each publication caches separately", cacheStore.size, 4);
  eq("main has a fresh entry",  [...cacheStore.keys()].some((k) => k.includes("/feed-cache/main")), true);
  eq("main has a stale entry",  [...cacheStore.keys()].some((k) => k.includes("/feed-stale/main")), true);

  const again = await get("?pub=listings");
  eq("a repeat request is a cache hit", again.res.headers.get("X-Cache"), "HIT");
  eq("and still the right publication", again.body.posts[0].title, "LISTINGS POST");
}

console.log("\n-- blog worker: an unknown ?pub= falls back to main rather than 404ing --");
{
  cacheStore.clear();
  installFetch();
  const bogus = await get("?pub=../../etc/passwd");
  eq("served the default publication", bogus.body.pub, "main");
  eq("with main's posts", bogus.body.posts[0].title, "MAIN POST");
}

console.log("\n-- blog worker: notes are read from the reader feed and given a title --");
{
  cacheStore.clear();
  installFetch();
  const { body } = await get("?pub=notes");
  eq("source is notes", body.source, "notes");
  eq("the note without a body is skipped", body.posts.length, 2);

  const long = body.posts[0];
  check("a long note is truncated into a title", long.title.endsWith("…"), long.title);
  check("truncation lands on a word boundary", !long.title.includes("  ") && long.title.length <= 92, String(long.title.length));
  check("the remainder becomes the subtitle", long.subtitle.length > 0 && !long.subtitle.startsWith(" "));
  check(
    "title + subtitle reconstruct the note",
    (long.title.replace("…", "") + " " + long.subtitle).replace(/\s+/g, " ").trim() === LONG_NOTE_BODY,
    long.title + " || " + long.subtitle
  );
  eq("the link points at the note itself", long.link, "https://substack.com/@sganesh17/note/c-324259940");

  const short = body.posts[1];
  eq("a short note keeps its whole body as the title", short.title, "Short one.");
  eq("and has no subtitle", short.subtitle, "");
}

console.log("\n-- blog worker: a rate-limited notes feed serves the last good copy --");
{
  cacheStore.clear();
  installFetch();
  const warm = await get("?pub=notes");
  eq("first call is live", warm.res.headers.get("X-Cache"), "MISS");

  // Drop ONLY the fresh entry, exactly as its 30-minute TTL would, and leave
  // the long-lived stale copy in place.
  for (const key of [...cacheStore.keys()]) {
    if (key.includes("/feed-cache/")) cacheStore.delete(key);
  }

  // Now Substack rate-limits us, which is the real-world failure that used to
  // drop the Notes tab onto the generic "Read on Substack" line.
  globalThis.fetch = async () => new Response("Too Many Requests", { status: 429 });
  const throttled = await get("?pub=notes");
  eq("status is still 200", throttled.res.status, 200);
  eq("served from the stale copy", throttled.res.headers.get("X-Cache"), "STALE");
  eq("the notes are still there", throttled.body.posts.length, warm.body.posts.length);
  eq("and they are the same notes", throttled.body.posts[0].title, warm.body.posts[0].title);
}

console.log("\n-- blog worker: notes have no RSS fallback, so an upstream failure is reported --");
{
  cacheStore.clear();
  globalThis.fetch = async () => new Response("boom", { status: 500 });
  const { res, body } = await get("?pub=notes");
  eq("status 502", res.status, 502);
  eq("error shape the site knows how to fall back from", body.error, "Feed unavailable");
  eq("nothing was cached", cacheStore.size, 0);
}

globalThis.fetch = realFetch;
console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
