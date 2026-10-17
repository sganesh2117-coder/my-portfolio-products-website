/* Test harness for blog-worker.js. Run with:
     node "Payment System/test-blog-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response).

   Why this file exists: the worker gained a ?pub= parameter, and its cache key
   used to be a bare origin + "/feed-cache" — a key that ignores path AND
   query. With several publications behind one worker, that meant whichever feed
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

function installFetch() {
  fetched = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    fetched.push(u);
    if (u.includes("specialsituationsindia.substack.com")) {
      return new Response(JSON.stringify(archive("SSI POST")), { status: 200 });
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
  const ssi = await get("?pub=ssi");
  const listings = await get("?pub=listings");
  eq("main returns its own post", main.body.posts[0].title, "MAIN POST");
  eq("special situations returns its own post", ssi.body.posts[0].title, "SSI POST");
  eq("listings returns its own post", listings.body.posts[0].title, "LISTINGS POST");
  eq("main is labelled", main.body.pub, "main");
  eq("special situations is labelled", ssi.body.pub, "ssi");
  eq("listings is labelled", listings.body.pub, "listings");
  check("special situations is read from its own Substack",
        fetched.some((u) => u.startsWith("https://specialsituationsindia.substack.com/api/v1/archive")),
        fetched.join(" | "));
}

console.log("\n-- blog worker: the cache key includes the publication (the cross-serving bug) --");
{
  cacheStore.clear();
  installFetch();
  await get("");                       // warms the cache for main
  const ssi = await get("?pub=ssi");
  const listings = await get("?pub=listings");
  // If the cache key ignored ?pub=, these would come back as MAIN POST.
  eq("special situations is not served main's cached feed", ssi.body.posts[0].title, "SSI POST");
  eq("listings is not served main's cached feed", listings.body.posts[0].title, "LISTINGS POST");
  // Six, not three: each publication writes a fresh entry AND a long-lived
  // stale copy that is only ever read when upstream fails.
  eq("each publication caches separately", cacheStore.size, 6);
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

console.log("\n-- blog worker: the retired Notes tab falls back to main --");
{
  // A visitor holding a page cached from before October 2026 can still ask
  // for ?pub=notes. They get the main publication, not an error.
  cacheStore.clear();
  installFetch();
  const old = await get("?pub=notes");
  eq("served the default publication", old.body.pub, "main");
  check("and Substack's reader feed is never asked",
        !fetched.some((u) => u.includes("/reader/feed/")), fetched.join(" | "));
}

console.log("\n-- blog worker: a publication whose JSON API fails is read from RSS --");
{
  cacheStore.clear();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/api/v1/archive")) return new Response("down", { status: 500 });
    if (u.startsWith("https://specialsituationsindia.substack.com/feed")) {
      return new Response(
        "<rss><channel><item><title><![CDATA[REC is merging into PFC]]></title>" +
          "<description>A scheme of amalgamation</description>" +
          "<link>https://specialsituationsindia.substack.com/p/rec</link>" +
          "<pubDate>Sat, 17 Oct 2026 03:54:56 GMT</pubDate></item></channel></rss>",
        { status: 200 }
      );
    }
    return new Response("nope", { status: 404 });
  };
  const { body } = await get("?pub=ssi");
  eq("source is rss", body.source, "rss");
  eq("the post came through", body.posts[0].title, "REC is merging into PFC");
}

console.log("\n-- blog worker: a rate-limited feed serves the last good copy --");
{
  cacheStore.clear();
  installFetch();
  const warm = await get("?pub=ssi");
  eq("first call is live", warm.res.headers.get("X-Cache"), "MISS");

  // Drop ONLY the fresh entry, exactly as its 30-minute TTL would, and leave
  // the long-lived stale copy in place.
  for (const key of [...cacheStore.keys()]) {
    if (key.includes("/feed-cache/")) cacheStore.delete(key);
  }

  // Now Substack rate-limits both sources, which used to drop the visitor
  // onto the generic "Read on Substack" line.
  globalThis.fetch = async () => new Response("Too Many Requests", { status: 429 });
  const throttled = await get("?pub=ssi");
  eq("status is still 200", throttled.res.status, 200);
  eq("served from the stale copy", throttled.res.headers.get("X-Cache"), "STALE");
  eq("the posts are still there", throttled.body.posts.length, warm.body.posts.length);
  eq("and they are the same posts", throttled.body.posts[0].title, warm.body.posts[0].title);
}

console.log("\n-- blog worker: both sources down and no stale copy reports an error --");
{
  cacheStore.clear();
  globalThis.fetch = async () => new Response("boom", { status: 500 });
  const { res, body } = await get("?pub=ssi");
  eq("status 502", res.status, 502);
  eq("error shape the site knows how to fall back from", body.error, "Feed unavailable");
  eq("nothing was cached", cacheStore.size, 0);
}

globalThis.fetch = realFetch;
console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
