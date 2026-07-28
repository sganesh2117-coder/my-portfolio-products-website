/* Test harness for youtube-worker.js. Run with:
     node "Payment System/test-youtube-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response). */

import worker, {
  parseDuration,
  formatCompact,
  formatViews,
  formatAgo,
  resetMemoryCache,
} from "./youtube-worker.js";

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

console.log("\n-- duration parsing --");
eq("PT1H2M3S", parseDuration("PT1H2M3S"), 3723);
eq("PT48S", parseDuration("PT48S"), 48);
eq("PT3M", parseDuration("PT3M"), 180);
eq("PT2M59S", parseDuration("PT2M59S"), 179);
eq("P1DT2H", parseDuration("P1DT2H"), 93600);
eq("garbage", parseDuration("banana"), 0);
eq("empty", parseDuration(""), 0);
eq("undefined", parseDuration(undefined), 0);

console.log("\n-- compact numbers --");
eq("827", formatCompact(827), "827");
eq("4123", formatCompact(4123), "4.1K");
eq("9000 has no .0", formatCompact(9000), "9K");
eq("12000", formatCompact(12000), "12K");
eq("999499 stays K", formatCompact(999499), "999K");
eq("999500 rolls to M", formatCompact(999500), "1M");
eq("1200000", formatCompact(1200000), "1.2M");
eq("invalid", formatCompact("banana"), "");

console.log("\n-- view counts --");
eq("singular", formatViews(1), "1 view");
eq("zero", formatViews(0), "0 views");
eq("827", formatViews(827), "827 views");
eq("4123", formatViews(4123), "4.1K views");
eq("12000", formatViews(12000), "12K views");
eq("invalid", formatViews(undefined), "");

console.log("\n-- relative dates --");
const NOW = Date.parse("2026-07-28T00:00:00Z");
const ago = (iso) => formatAgo(iso, NOW);
eq("3 months", ago("2026-04-28T00:00:00Z"), "3 months ago");
eq("1 month singular", ago("2026-06-27T00:00:00Z"), "1 month ago");
eq("2 weeks", ago("2026-07-14T00:00:00Z"), "2 weeks ago");
eq("1 day singular", ago("2026-07-27T00:00:00Z"), "1 day ago");
eq("1 year singular", ago("2025-07-28T00:00:00Z"), "1 year ago");
eq("seconds old", ago("2026-07-27T23:59:30Z"), "just now");
eq("future clamps", ago("2027-01-01T00:00:00Z"), "just now");
eq("unparseable", ago("not a date"), "");

/* ------------------------------------------------------------------
   Request-handling tests. A fake YouTube API lets us drive the worker
   without a real key.
------------------------------------------------------------------ */

/* --- fake edge cache --- */
const cacheStore = new Map();
globalThis.caches = {
  default: {
    async match(req) {
      const body = cacheStore.get(req.url);
      return body === undefined
        ? undefined
        : new Response(body, { headers: { "Content-Type": "application/json" } });
    },
    async put(req, res) {
      cacheStore.set(req.url, await res.text());
    },
  },
};

/* --- fake YouTube API --- */
let apiCalls = [];
let videoCount = 3;
let upstreamFails = false;
let hiddenSubs = false;

/* Video i: even index is long-form (600s), odd is a Short (48s). */
function fakeVideo(i) {
  const isShort = i % 2 === 1;
  return {
    id: "vid" + i,
    snippet: {
      title: "Video number " + i,
      publishedAt: new Date(Date.parse("2026-07-28T00:00:00Z") - i * 86400000).toISOString(),
      thumbnails: { high: { url: "https://i.ytimg.com/vi/vid" + i + "/hqdefault.jpg" } },
    },
    contentDetails: { duration: isShort ? "PT48S" : "PT10M" },
    statistics: { viewCount: String(1000 + i) },
  };
}

/* Shared "/videos?id=..." responder, used by the default fake fetch and by
   any test that needs to override individual videos (e.g. their duration).
   `transform(video, indexInRequest)` may mutate and must return the video. */
function videosResponse(u, transform) {
  const ids = decodeURIComponent((u.match(/[?&]id=([^&]*)/) || [, ""])[1]).split(",");
  const items = ids
    .filter(Boolean)
    .map((id, n) => {
      const v = fakeVideo(Number(id.replace("vid", "")));
      return transform ? transform(v, n) : v;
    });
  return new Response(JSON.stringify({ items }), {
    headers: { "Content-Type": "application/json" },
  });
}

globalThis.fetch = async (url) => {
  const u = String(url);
  apiCalls.push(u);
  if (upstreamFails) return new Response("boom", { status: 500 });

  if (u.includes("/channels?")) {
    return new Response(
      JSON.stringify({
        items: [
          {
            id: "UCtest123",
            snippet: { title: "Ganesh S" },
            contentDetails: { relatedPlaylists: { uploads: "UUtest123" } },
            statistics: {
              subscriberCount: "1234",
              videoCount: String(videoCount),
              hiddenSubscriberCount: hiddenSubs,
            },
          },
        ],
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  }

  if (u.includes("/playlistItems?")) {
    const token = (u.match(/pageToken=(\d+)/) || [, "0"])[1];
    const start = Number(token);
    const items = [];
    for (let i = start; i < Math.min(start + 50, videoCount); i++) {
      items.push({ contentDetails: { videoId: "vid" + i } });
    }
    const next = start + 50 < videoCount ? String(start + 50) : undefined;
    return new Response(JSON.stringify({ items, nextPageToken: next }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (u.includes("/videos?")) {
    return videosResponse(u);
  }

  return new Response("nope", { status: 404 });
};

const waited = [];
const ctx = { waitUntil: (p) => waited.push(p) };

async function call(env, opts = {}) {
  apiCalls = [];
  const req = new Request("https://yt.example.com/", { method: opts.method || "GET" });
  const res = await worker.fetch(req, env, ctx);
  await Promise.all(waited.splice(0));
  return res;
}

async function reset() {
  cacheStore.clear();
  upstreamFails = false;
  hiddenSubs = false;
  videoCount = 3;
  resetMemoryCache();
}

const ENV = { YT_API_KEY: "test_key_abc", YT_CHANNEL: "@ganesh_s" };

console.log("\n-- worker: fail closed --");
await reset();
{
  const res = await call({});
  const body = await res.json();
  eq("no key -> 503", res.status, 503);
  eq("no key -> ok:false", body.ok, false);
  eq("no key -> no outbound call", apiCalls.length, 0);
  check("no key -> CORS present", res.headers.get("Access-Control-Allow-Origin") === "*");
}

console.log("\n-- worker: happy path --");
await reset();
videoCount = 5; // vid0/2/4 long-form, vid1/3 Shorts -- need >=2 Shorts to check their order
{
  const res = await call(ENV);
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok", body.ok, true);
  eq("X-Cache MISS", res.headers.get("X-Cache"), "MISS");
  eq("channel title", body.channel.title, "Ganesh S");
  eq("subs formatted", body.channel.subs, "1.2K");
  eq("subs not hidden", body.channel.subsHidden, false);
  eq("video count", body.channel.videoCount, 5);
  eq("channel url", body.channel.url, "https://www.youtube.com/@ganesh_s");
  eq("long count", body.long.length, 3);      // vid0, vid2, vid4
  eq("shorts count", body.shorts.length, 2);  // vid1, vid3
  eq("long is 600s", body.long[0].seconds, 600);
  eq("short is 48s", body.shorts[0].seconds, 48);
  eq("views formatted", body.long[0].views, "1K views");
  check("ago formatted", /ago|just now/.test(body.long[0].ago), body.long[0].ago);
  check("short uses oardefault", body.shorts[0].thumb.endsWith("/oardefault.jpg"), body.shorts[0].thumb);
  check("short has fallback", !!body.shorts[0].thumbFallback);
  check("long has no fallback", body.long[0].thumbFallback === undefined);
  check("newest first (long)", Date.parse(body.long[0].published) > Date.parse(body.long[1].published));
  check(
    "newest first (shorts)",
    Date.parse(body.shorts[0].published) > Date.parse(body.shorts[1].published)
  );
  eq("shorts[0] is vid1", body.shorts[0].id, "vid1");
  eq("shorts[1] is vid3", body.shorts[1].id, "vid3");
  check("key never in payload", !JSON.stringify(body).includes("test_key_abc"));
}

console.log("\n-- worker: classification boundary --");
await reset();
{
  // Override durations: exactly 179s, 180s and 181s.
  const saved = globalThis.fetch;
  const durations = ["PT2M59S", "PT3M", "PT3M1S"];
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/videos?")) {
      return videosResponse(u, (v, n) => {
        v.contentDetails.duration = durations[n] || "PT10M";
        return v;
      });
    }
    return saved(url);
  };
  const body = await (await call(ENV)).json();
  eq("179s is a Short", body.shorts.length, 1);
  eq("179s short seconds", body.shorts[0].seconds, 179);
  eq("180s and 181s are long", body.long.length, 2);
  globalThis.fetch = saved;
}

console.log("\n-- worker: caching --");
await reset();
{
  await call(ENV);
  const res2 = await call(ENV);
  eq("second call is a HIT", res2.headers.get("X-Cache"), "HIT");
  eq("HIT makes no API calls", apiCalls.length, 0);
  const body2 = await res2.json();
  eq("HIT still ok", body2.ok, true);
}

/* ------------------------------------------------------------------
   Fix 1: the in-memory (per-isolate) cache in front of caches.default.
   caches.default is a documented no-op on *.workers.dev, so these tests
   simulate that by swapping in a stub whose match() always returns
   undefined and whose put() does nothing -- exactly what production sees
   today. If the in-memory layer weren't there, every one of these would
   fail: match() never returns anything, so every request would rebuild.
------------------------------------------------------------------ */
const noopEdgeCache = { async match() { return undefined; }, async put() {} };

console.log("\n-- worker: in-memory cache survives a no-op edge cache (*.workers.dev) --");
await reset();
{
  const savedCacheDefault = globalThis.caches.default;
  globalThis.caches.default = noopEdgeCache;
  await call(ENV);
  const res2 = await call(ENV);
  eq("second call is a HIT from memory", res2.headers.get("X-Cache"), "HIT");
  eq("HIT makes no API calls", apiCalls.length, 0);
  const body2 = await res2.json();
  eq("HIT still ok", body2.ok, true);
  globalThis.caches.default = savedCacheDefault;
}

console.log("\n-- worker: in-memory cache expires after CACHE_SECONDS --");
await reset();
{
  const savedCacheDefault = globalThis.caches.default;
  globalThis.caches.default = noopEdgeCache;
  const savedNow = Date.now;
  await call(ENV);
  const CACHE_SECONDS = 21600; // mirrors the worker's own constant (6 hours)
  Date.now = () => savedNow() + CACHE_SECONDS * 1000 + 1000; // just past expiry
  const res2 = await call(ENV);
  eq("rebuild after memo expiry", res2.headers.get("X-Cache"), "MISS");
  check("API called again after expiry", apiCalls.length > 0, String(apiCalls.length));
  Date.now = savedNow;
  globalThis.caches.default = savedCacheDefault;
}

console.log("\n-- worker: in-memory cache serves stale when upstream then fails --");
await reset();
{
  const savedCacheDefault = globalThis.caches.default;
  globalThis.caches.default = noopEdgeCache;
  const savedNow = Date.now;
  await call(ENV); // populates the in-memory fresh + stale copy
  const CACHE_SECONDS = 21600; // mirrors the worker's own constant (6 hours)
  // Push past freshUntil but stay well inside the 7-day staleUntil window.
  Date.now = () => savedNow() + CACHE_SECONDS * 1000 + 1000;
  upstreamFails = true;
  const res = await call(ENV);
  eq("stale served from memory", res.headers.get("X-Cache"), "STALE");
  eq("stale status 200", res.status, 200);
  eq("stale body ok", (await res.json()).ok, true);
  Date.now = savedNow;
  globalThis.caches.default = savedCacheDefault;
}

console.log("\n-- worker: resetMemoryCache clears the in-memory cache --");
await reset();
{
  const savedCacheDefault = globalThis.caches.default;
  globalThis.caches.default = noopEdgeCache;
  await call(ENV);
  resetMemoryCache();
  const res = await call(ENV);
  eq("MISS after resetMemoryCache", res.headers.get("X-Cache"), "MISS");
  globalThis.caches.default = savedCacheDefault;
}

console.log("\n-- worker: serve stale on failure --");
await reset();
{
  await call(ENV);                                    // populates fresh + stale
  // The in-memory layer (Fix 1) would otherwise shadow the edge cache we're
  // about to test here, so drop it and force this request through to
  // cache.match(staleKey) specifically.
  resetMemoryCache();
  cacheStore.delete("https://yt.example.com/yt-cache-fresh");
  upstreamFails = true;
  const res = await call(ENV);
  eq("stale served", res.headers.get("X-Cache"), "STALE");
  eq("stale status 200", res.status, 200);
  eq("stale body ok", (await res.json()).ok, true);
}

console.log("\n-- worker: total failure --");
await reset();
{
  upstreamFails = true;
  const res = await call(ENV);
  const body = await res.json();
  eq("no cache + upstream down -> 502", res.status, 502);
  eq("ok false", body.ok, false);
  check("detail does not leak the key", !JSON.stringify(body).includes("test_key_abc"));
}

console.log("\n-- worker: pagination and batching --");
await reset();
{
  videoCount = 120;
  const body = await (await call(ENV)).json();
  eq("all 120 returned", body.long.length + body.shorts.length, 120);
  eq("3 playlist pages", apiCalls.filter((u) => u.includes("/playlistItems?")).length, 3);
  eq("3 video batches", apiCalls.filter((u) => u.includes("/videos?")).length, 3);
}

console.log("\n-- worker: page cap --");
await reset();
{
  videoCount = 600;
  const body = await (await call(ENV)).json();
  eq("capped at 400", body.long.length + body.shorts.length, 400);
  eq("stopped at 8 pages", apiCalls.filter((u) => u.includes("/playlistItems?")).length, 8);
}

console.log("\n-- worker: hidden subscriber count --");
await reset();
{
  hiddenSubs = true;
  const body = await (await call(ENV)).json();
  eq("subsHidden true", body.channel.subsHidden, true);
  eq("subs blank", body.channel.subs, "");
}

console.log("\n-- worker: channel id form --");
await reset();
{
  await call({ YT_API_KEY: "test_key_abc", YT_CHANNEL: "UCabc123" });
  const chCall = apiCalls.find((u) => u.includes("/channels?"));
  check("uses id= for UC ids", chCall.includes("id=UCabc123"), chCall);
  check("does not use forHandle", !chCall.includes("forHandle"), chCall);
}
await reset();
{
  await call(ENV);
  const chCall = apiCalls.find((u) => u.includes("/channels?"));
  check("uses forHandle= for @handles", chCall.includes("forHandle=%40ganesh_s"), chCall);
}

console.log("\n-- worker: CORS and methods --");
await reset();
{
  const res = await call(ENV, { method: "OPTIONS" });
  check("OPTIONS allowed", res.status === 200 || res.status === 204, String(res.status));
  eq("OPTIONS CORS", res.headers.get("Access-Control-Allow-Origin"), "*");
  const post = await call(ENV, { method: "POST" });
  eq("POST rejected", post.status, 405);
  const scoped = await call({ ...ENV, ALLOWED_ORIGIN: "https://ganesh-s.netlify.app" });
  eq("ALLOWED_ORIGIN honoured", scoped.headers.get("Access-Control-Allow-Origin"), "https://ganesh-s.netlify.app");
}

console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
