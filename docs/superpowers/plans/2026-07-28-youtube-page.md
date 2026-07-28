# YouTube Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `youtube.html` page between Blog and Products that lists the entire `@ganesh_s` video archive — long-form videos in a 3-across grid on the left, Shorts in a sticky self-scrolling rail on the right — fed by a new Cloudflare Worker.

**Architecture:** A third, independent Cloudflare Worker (`youtube-worker.js`) calls the YouTube Data API v3 with a server-side key, classifies each video by duration, formats all display strings, and returns one cached JSON payload. The static page fetches that payload once; the same memoised promise also feeds site search. Everything degrades to a plain "Watch on YouTube" panel when the worker is absent or failing.

**Tech Stack:** Plain static HTML/CSS/JS (no build step), Cloudflare Workers (ES modules), YouTube Data API v3, Node 18+ for the test harness.

**Spec:** `docs/superpowers/specs/2026-07-28-youtube-page-design.md`

## Global Constraints

- **This project is not a git repository.** There is nothing to commit. Every task therefore ends with a **Checkpoint** step — run the verification commands and confirm output — in place of a commit.
- **Never modify** `Payment System/worker.js` (live payments) or `Payment System/blog-worker.js` (live blog feed). This feature adds a third, separate worker.
- `Website/js/main.js` is written in **ES5 style inside one IIFE**: `var`, `function`, no arrow functions, no `const`/`let`, no template literals. Match it exactly. The worker files use modern ES modules and may use `const`/arrow functions.
- **The YouTube API key must never appear anywhere under `Website/`.** It lives only as a Cloudflare Worker secret.
- **Never use the `padding: X 0` shorthand** on an element that also carries `.container` — it zeroes the horizontal gutter and breaks mobile alignment. Use `padding-top`/`padding-bottom` longhands.
- Classification rule, exact: `seconds < 180` → Short; `seconds >= 180` → long-form.
- Cache-bust token moves from `?v=7` to `?v=8` on **all 10** HTML files.
- Colours, spacing and fonts come from the existing CSS custom properties in `:root` (`--accent`, `--accent-rgb`, `--accent-soft`, `--ink`, `--muted`, `--faint`, `--bg-raise`, `--hairline`, `--space-1..6`, `--size-h3`, `--size-small`, `--size-micro`, `--ease-out`). Never hard-code a hex value that already has a token.
- Nav hrefs are **relative to the file's own folder**. `Website/posts/india-energy-final.html` is nested and must use `../youtube.html`; the nine top-level pages use `youtube.html`.
- The search index stores **relative** URLs (`youtube.html`). `go()` prefixes the `/` at navigation time. Do not root-prefix in the index.

---

### Task 1: Worker pure helpers — duration parsing and display formatting

The worker formats every display string so the browser stays a thin renderer. These are pure functions, so they get tested first and in isolation.

**Files:**
- Create: `Payment System/youtube-worker.js`
- Create: `Payment System/test-youtube-worker.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces, all named exports from `youtube-worker.js`:
  - `parseDuration(iso: string) -> number` — seconds, `0` on unparseable input.
  - `formatCompact(n: number|string) -> string` — `"827"`, `"4.1K"`, `"12K"`, `"1.2M"`, `""` on invalid input.
  - `formatViews(n: number|string) -> string` — `"1 view"`, `"827 views"`, `"4.1K views"`, `""` on invalid input.
  - `formatAgo(published: string, now?: number) -> string` — `"3 months ago"`, `"1 day ago"`, `"just now"`, `""` on unparseable input.

- [ ] **Step 1: Create the worker file with only the helpers**

Create `Payment System/youtube-worker.js`:

```js
/* ============================================================================
   YOUTUBE WORKER — brings your channel's videos to your website
   ----------------------------------------------------------------------------
   This is a THIRD Cloudflare Worker, completely separate from your payment
   worker and your blog worker. Deploying this cannot affect either of them.

   What it does: when your website's YouTube page asks, it reads your channel
   through the official YouTube Data API, splits the videos into long-form and
   Shorts, formats the view counts and dates, and returns one small JSON list.
   The answer is cached for 6 hours, so YouTube is barely touched at all.

   You DON'T edit this file. Paste it into a new Cloudflare Worker and Deploy.

   Variables (dashboard -> Settings -> Variables):
     YT_API_KEY      REQUIRED, add it as a SECRET. Your YouTube Data API v3 key.
     YT_CHANNEL      optional. "@ganesh_s" (default) or a "UC..." channel ID.
     ALLOWED_ORIGIN  optional. Your site URL. Unset allows all origins, which
                     is fine for a public list of public videos.
   ============================================================================ */

const DEFAULT_CHANNEL = "@ganesh_s";
const CACHE_SECONDS = 21600;    // 6 hours — how long a fresh answer is reused
const STALE_SECONDS = 604800;   // 7 days — emergency copy if YouTube is down
const MAX_PAGES = 8;            // 8 pages x 50 = up to 400 videos
const SHORT_MAX_SECONDS = 180;  // under 3 minutes is a Short
const API = "https://www.googleapis.com/youtube/v3";

/* ---------------------------------------------------------------------------
   Helpers. Exported so the test harness can check them on their own.
--------------------------------------------------------------------------- */

/* "PT1H2M3S" -> 3723. Anything unrecognisable -> 0. */
export function parseDuration(iso) {
  const m = /^P(?:([\d.]+)D)?T?(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?$/.exec(
    String(iso || "")
  );
  if (!m) return 0;
  return (
    (Number(m[1]) || 0) * 86400 +
    (Number(m[2]) || 0) * 3600 +
    (Number(m[3]) || 0) * 60 +
    (Number(m[4]) || 0)
  );
}

/* 4123 -> "4.1K". One decimal place, but never a pointless ".0". */
function oneDecimal(x) {
  return (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
}

export function formatCompact(n) {
  const v = Math.floor(Number(n));
  if (!isFinite(v) || v < 0) return "";
  if (v < 1000) return String(v);
  if (v < 9950) return oneDecimal(v / 1000) + "K";
  if (v < 999500) return Math.round(v / 1000) + "K";
  return oneDecimal(v / 1000000) + "M";
}

export function formatViews(n) {
  const v = Math.floor(Number(n));
  if (!isFinite(v) || v < 0) return "";
  if (v === 1) return "1 view";
  return formatCompact(v) + " views";
}

const AGO_UNITS = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

export function formatAgo(published, now) {
  const t = Date.parse(published);
  if (isNaN(t)) return "";
  let s = Math.floor(((now === undefined ? Date.now() : now) - t) / 1000);
  if (s < 0) s = 0;
  for (const [name, secs] of AGO_UNITS) {
    const n = Math.floor(s / secs);
    if (n >= 1) return n + " " + name + (n === 1 ? "" : "s") + " ago";
  }
  return "just now";
}
```

- [ ] **Step 2: Write the failing test**

Create `Payment System/test-youtube-worker.mjs`:

```js
/* Test harness for youtube-worker.js. Run with:
     node "Payment System/test-youtube-worker.mjs"
   Requires Node 18+ (needs the built-in fetch/Request/Response). */

import {
  parseDuration,
  formatCompact,
  formatViews,
  formatAgo,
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

console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
```

- [ ] **Step 3: Run the tests**

```bash
node "F:/Claude Projects/My portfolio & Products website/Payment System/test-youtube-worker.mjs"
```

Expected: `ALL 30 CHECKS PASSED`.

If any fail, fix the helper in `youtube-worker.js` — not the expectation — unless the expectation is provably wrong.

- [ ] **Step 4: Syntax check**

```bash
node --check "F:/Claude Projects/My portfolio & Products website/Payment System/youtube-worker.js"
```

Expected: silence. (`node --check` accepts ES module syntax in `.js` here because the file has no CommonJS constructs; if it objects to `export`, run `node --input-type=module --check` instead.)

- [ ] **Step 5: Checkpoint**

Confirm: all 30 checks pass, syntax check is silent, and `Payment System/worker.js` and `blog-worker.js` are byte-unchanged (you have not opened them for editing).

---

### Task 2: Worker request handling — API calls, classification, caching

**Files:**
- Modify: `Payment System/youtube-worker.js` (append below the helpers from Task 1)
- Modify: `Payment System/test-youtube-worker.mjs` (append a second test section)

**Interfaces:**
- Consumes: `parseDuration`, `formatCompact`, `formatViews`, `formatAgo` from Task 1.
- Produces: `export default { async fetch(request, env, ctx) }` returning the JSON payload documented in §3.5 of the spec — `{ ok, channel:{ title, url, subs, subsHidden, videoCount }, long:[…], shorts:[…], cachedAt }`. Each video object is `{ id, title, thumb, views, ago, published, seconds }`, plus `thumbFallback` on Shorts only. Task 4 consumes exactly these field names.

- [ ] **Step 1: Write the failing test**

First, change the import at the **top** of `Payment System/test-youtube-worker.mjs` to pull in the default export alongside the helpers:

```js
import worker, {
  parseDuration,
  formatCompact,
  formatViews,
  formatAgo,
} from "./youtube-worker.js";
```

Then append the following **above** the final summary lines (move the `console.log` summary and `process.exit` to the very bottom of the file afterwards):

```js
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
    const ids = decodeURIComponent((u.match(/[?&]id=([^&]*)/) || [, ""])[1]).split(",");
    const items = ids.filter(Boolean).map((id) => fakeVideo(Number(id.replace("vid", ""))));
    return new Response(JSON.stringify({ items }), {
      headers: { "Content-Type": "application/json" },
    });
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
{
  const res = await call(ENV);
  const body = await res.json();
  eq("status 200", res.status, 200);
  eq("ok", body.ok, true);
  eq("X-Cache MISS", res.headers.get("X-Cache"), "MISS");
  eq("channel title", body.channel.title, "Ganesh S");
  eq("subs formatted", body.channel.subs, "1.2K");
  eq("subs not hidden", body.channel.subsHidden, false);
  eq("video count", body.channel.videoCount, 3);
  eq("channel url", body.channel.url, "https://www.youtube.com/@ganesh_s");
  eq("long count", body.long.length, 2);      // vid0, vid2
  eq("shorts count", body.shorts.length, 1);  // vid1
  eq("long is 600s", body.long[0].seconds, 600);
  eq("short is 48s", body.shorts[0].seconds, 48);
  eq("views formatted", body.long[0].views, "1K views");
  check("ago formatted", /ago|just now/.test(body.long[0].ago), body.long[0].ago);
  check("short uses oardefault", body.shorts[0].thumb.endsWith("/oardefault.jpg"), body.shorts[0].thumb);
  check("short has fallback", !!body.shorts[0].thumbFallback);
  check("long has no fallback", body.long[0].thumbFallback === undefined);
  check("newest first", Date.parse(body.long[0].published) > Date.parse(body.long[1].published));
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
      const ids = decodeURIComponent((u.match(/[?&]id=([^&]*)/) || [, ""])[1]).split(",");
      const items = ids.filter(Boolean).map((id, n) => {
        const v = fakeVideo(Number(id.replace("vid", "")));
        v.contentDetails.duration = durations[n] || "PT10M";
        return v;
      });
      return new Response(JSON.stringify({ items }), { headers: { "Content-Type": "application/json" } });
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

console.log("\n-- worker: serve stale on failure --");
await reset();
{
  await call(ENV);                                    // populates fresh + stale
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
```

Then move these three lines to the very end of the file:

```js
console.log("\n" + (fail === 0 ? "ALL " + pass + " CHECKS PASSED" : pass + " passed, " + fail + " FAILED") + "\n");
process.exit(fail === 0 ? 0 : 1);
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
node "F:/Claude Projects/My portfolio & Products website/Payment System/test-youtube-worker.mjs"
```

Expected: fails at import — `youtube-worker.js` has no default export yet.

- [ ] **Step 3: Implement the request handler**

Append to `Payment System/youtube-worker.js`:

```js
/* ---------------------------------------------------------------------------
   The worker itself.
--------------------------------------------------------------------------- */
export default {
  async fetch(request, env, ctx) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ ok: false, error: "Use GET" }, 405, cors);

    // Fail closed. Without a key we say so plainly rather than pretending;
    // the website then shows its "Watch on YouTube" panel instead.
    if (!env.YT_API_KEY) {
      return json({ ok: false, error: "YouTube API key not set" }, 503, cors);
    }

    const cache = caches.default;
    const origin = new URL(request.url).origin;
    const freshKey = new Request(origin + "/yt-cache-fresh");
    const staleKey = new Request(origin + "/yt-cache-stale");

    const hit = await cache.match(freshKey);
    if (hit) return send(await hit.text(), "HIT", cors);

    let payload;
    try {
      payload = await build(env);
    } catch (err) {
      // YouTube is unhappy. A week-old list beats an error message.
      const stale = await cache.match(staleKey);
      if (stale) return send(await stale.text(), "STALE", cors);
      return json({ ok: false, error: "YouTube unavailable", detail: scrub(err, env) }, 502, cors);
    }

    const body = JSON.stringify(payload);
    ctx.waitUntil(cache.put(freshKey, cached(body, CACHE_SECONDS)));
    ctx.waitUntil(cache.put(staleKey, cached(body, STALE_SECONDS)));
    return send(body, "MISS", cors);
  },
};

async function build(env) {
  const key = env.YT_API_KEY;
  const channel = String(env.YT_CHANNEL || DEFAULT_CHANNEL).trim();
  const ch = await fetchChannel(key, channel);
  const ids = await fetchUploadIds(key, ch.uploads);
  const videos = await fetchVideos(key, ids);

  const long = [];
  const shorts = [];
  for (const v of videos) (v.seconds < SHORT_MAX_SECONDS ? shorts : long).push(v);

  const newestFirst = (a, b) => Date.parse(b.published) - Date.parse(a.published);
  long.sort(newestFirst);
  shorts.sort(newestFirst);

  return { ok: true, channel: ch.info, long, shorts, cachedAt: new Date().toISOString() };
}

/* A handle ("@name") and a channel ID ("UC...") need different parameters. */
async function fetchChannel(key, channel) {
  const param = channel.startsWith("@")
    ? "forHandle=" + encodeURIComponent(channel)
    : "id=" + encodeURIComponent(channel);
  const data = await api(key, "/channels?part=contentDetails,snippet,statistics&" + param);
  const item = data.items && data.items[0];
  if (!item) throw new Error("channel not found: " + channel);

  const st = item.statistics || {};
  const hidden = st.hiddenSubscriberCount === true || st.hiddenSubscriberCount === "true";
  return {
    uploads: item.contentDetails.relatedPlaylists.uploads,
    info: {
      title: ((item.snippet || {}).title || "").trim(),
      url: "https://www.youtube.com/" + (channel.startsWith("@") ? channel : "channel/" + item.id),
      subs: hidden ? "" : formatCompact(st.subscriberCount),
      subsHidden: hidden,
      videoCount: Number(st.videoCount || 0),
    },
  };
}

async function fetchUploadIds(key, playlistId) {
  const ids = [];
  let pageToken = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await api(
      key,
      "/playlistItems?part=contentDetails&maxResults=50&playlistId=" +
        encodeURIComponent(playlistId) +
        (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : "")
    );
    for (const it of data.items || []) {
      const id = it.contentDetails && it.contentDetails.videoId;
      if (id) ids.push(id);
    }
    pageToken = data.nextPageToken || "";
    if (!pageToken) break;
  }
  return ids;
}

async function fetchVideos(key, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const data = await api(
      key,
      "/videos?part=snippet,contentDetails,statistics&id=" + ids.slice(i, i + 50).join(",")
    );
    for (const v of data.items || []) out.push(shape(v));
  }
  return out;
}

/* One API video -> one small object the website can render directly. */
function shape(v) {
  const sn = v.snippet || {};
  const cd = v.contentDetails || {};
  const st = v.statistics || {};
  const seconds = parseDuration(cd.duration);
  const isShort = seconds < SHORT_MAX_SECONDS;

  const t = sn.thumbnails || {};
  const wide =
    ((t.maxres || t.standard || t.high || t.medium || t.default || {}).url) ||
    "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg";

  const item = {
    id: v.id,
    title: (sn.title || "").trim(),
    // A Short's normal thumbnail is a 16:9 frame with the vertical video
    // letterboxed inside it, so cropping it to 9:16 would show a middle band.
    // "oardefault" is YouTube's original-aspect-ratio thumbnail — vertical for
    // Shorts. It occasionally 404s, hence the fallback.
    thumb: isShort ? "https://i.ytimg.com/vi/" + v.id + "/oardefault.jpg" : wide,
    views: formatViews(st.viewCount),
    ago: formatAgo(sn.publishedAt),
    published: sn.publishedAt || "",
    seconds: seconds,
  };
  if (isShort) item.thumbFallback = wide;
  return item;
}

async function api(key, path) {
  const r = await fetch(API + path + "&key=" + encodeURIComponent(key), {
    headers: { Accept: "application/json" },
    cf: { cacheEverything: true, cacheTtl: 600 },
  });
  // Note the split: the key is in the query string and must never reach a log.
  if (!r.ok) throw new Error("youtube " + r.status + " for " + path.split("?")[0]);
  return r.json();
}

// ---------- small helpers ----------
function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

function send(body, cacheState, cors) {
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "s-maxage=" + CACHE_SECONDS,
      "X-Cache": cacheState,
      ...cors,
    },
  });
}

function cached(body, seconds) {
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "s-maxage=" + seconds },
  });
}

/* Error text is returned to the browser, so make sure the key can't ride along. */
function scrub(err, env) {
  return String(err && err.message ? err.message : err).split(env.YT_API_KEY).join("***");
}
```

- [ ] **Step 4: Run the tests**

```bash
node "F:/Claude Projects/My portfolio & Products website/Payment System/test-youtube-worker.mjs"
```

Expected: a line reading `ALL <n> CHECKS PASSED`, around 79 checks (30 from Task 1 plus roughly 49 here). **The number is not the assertion — zero failures is.** Do not tune a test to make a count match.

- [ ] **Step 5: Confirm the key cannot leak**

```bash
node --check "F:/Claude Projects/My portfolio & Products website/Payment System/youtube-worker.js"
```

Expected: silence.

- [ ] **Step 6: Checkpoint**

Confirm: zero test failures, syntax check silent, and the two live workers untouched.

---

### Task 3: The page shell and its styles

Builds `youtube.html` and all its CSS. At the end of this task the page renders correctly with **static placeholder markup** — no data yet. That makes the layout independently reviewable.

**Files:**
- Create: `Website/youtube.html`
- Modify: `Website/css/style.css` (append at end; currently 1112 lines)

**Interfaces:**
- Consumes: the existing `.container`, `.page-head`, `.gl-stage`, `.gl-head`, `.gl-line`, `.section--tight`, `.btn`, `.micro-label`, `.lede`, `.text-muted`, `.link-arrow`, `.fade-up` classes and the `:root` tokens.
- Produces, for Task 4 to bind to: element IDs `yt-long` and `yt-shorts`; classes `.yt-split` (with attribute `data-yt-tab-state`), `.yt-tabs`, `.yt-stats`, `.yt-rail`, `.yt-main`; card classes `.yt-card`, `.yt-card--short`, `.yt-thumb`, `.yt-title`, `.yt-meta`; stat hooks `[data-yt-stat="subs"]` and `[data-yt-stat="videos"]`.

- [ ] **Step 1: Create the page**

Create `Website/youtube.html`. Note it already carries `?v=8` and the six-link nav — Task 6 brings the other nine files up to match.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>YouTube — Ganesh S</title>
  <meta name="description" content="Video breakdowns of India's power sector, value investing and financial analysis by Ganesh S.">
  <link rel="icon" type="image/svg+xml" href="assets/favicon.svg">
  <link rel="stylesheet" href="fonts/fonts.css">
  <link rel="stylesheet" href="css/style.css?v=8">
  <script src="js/main.js?v=8" defer></script>
</head>
<body>

  <header class="nav">
    <div class="container nav-inner">
      <a class="nav-brand" href="index.html">Ganesh S<span class="dot">.</span></a>
      <div class="nav-right">
        <ul class="nav-links">
          <li><a href="about.html">About</a></li>
          <li><a href="work.html">Work</a></li>
          <li><a href="blog.html">Blog</a></li>
          <li><a href="youtube.html" aria-current="page">YouTube</a></li>
          <li><a href="products.html">Products</a></li>
          <li><a href="contact.html">Contact</a></li>
        </ul>
        <button class="nav-search-btn" aria-label="Search" data-search-open>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.5 3a7.5 7.5 0 015.916 12.096l4.744 4.744-1.06 1.06-4.744-4.744A7.5 7.5 0 1110.5 3zm0 2a5.5 5.5 0 100 11 5.5 5.5 0 000-11z"/></svg>
        </button>
        <button class="nav-toggle" aria-label="Menu" aria-expanded="false">
          <span></span><span></span>
        </button>
      </div>
    </div>
  </header>

  <main>
    <section class="page-head container">
      <p class="micro-label micro-label--accent">YouTube</p>
      <div class="gl-stage">
        <h1 class="gl-head">
          <span class="gl-line">The same analysis,</span>
          <span class="gl-line"><span class="accent">out loud</span>.</span>
        </h1>
        <canvas class="hero-gl" aria-hidden="true"></canvas>
      </div>
      <p class="lede">
        The same research that goes into the essays and the Field Guide,
        explained on camera. Long-form breakdowns on the left, quick ones
        on the right — everything the channel has ever published.
      </p>
      <div class="yt-hero-row">
        <a class="btn" data-config="youtubeUrl" href="#">Subscribe on YouTube <span class="arrow">→</span></a>
        <div class="yt-stats" hidden>
          <span class="yt-stat" data-yt-stat="subs" hidden><b></b> subscribers</span>
          <span class="yt-stat" data-yt-stat="videos" hidden><b></b> videos</span>
        </div>
      </div>
    </section>

    <section class="section--tight container">

      <!-- Tabs only exist below 900px, where the two columns can't sit
           side by side. CSS decides; there is nothing to configure. -->
      <div class="yt-tabs" role="tablist" aria-label="Video type">
        <button class="yt-tab is-on" type="button" role="tab" aria-selected="true" aria-controls="yt-long" data-yt-tab="long">Videos</button>
        <button class="yt-tab" type="button" role="tab" aria-selected="false" aria-controls="yt-shorts" data-yt-tab="shorts">Shorts</button>
      </div>

      <div class="yt-split" data-yt-tab-state="long">
        <div class="yt-main">
          <h2 class="yt-col-title">Videos<span style="color: var(--accent);">.</span></h2>
          <p class="group-note">Long-form breakdowns. Newest first — keep scrolling for the oldest.</p>
          <div id="yt-long" class="yt-grid" role="tabpanel" aria-label="Long-form videos">
            <p class="text-muted">Loading videos…</p>
          </div>
        </div>

        <aside class="yt-rail">
          <h2 class="yt-col-title">Shorts<span style="color: var(--accent);">.</span></h2>
          <p class="group-note">One idea at a time.</p>
          <div id="yt-shorts" class="yt-shorts-grid" role="tabpanel" aria-label="Shorts"></div>
        </aside>
      </div>

    </section>
  </main>

  <footer class="footer">
    <div class="container">
      <div class="footer-cta fade-up">
        <p class="micro-label micro-label--accent" style="margin-bottom: 1rem;">Next move</p>
        <h2>Let's talk<span style="color: var(--accent);">.</span></h2>
        <div style="margin-top: 2rem;">
          <a class="btn btn--solid" data-config="email" href="#">Email me <span class="arrow">→</span></a>
        </div>
      </div>
      <div class="footer-meta">
        <span>© <span class="js-year"></span> Ganesh S · Educational content, not investment advice.</span>
        <div class="footer-socials">
          <a data-config="linkedinUrl" href="#">LinkedIn</a>
          <a data-config="substackUrl" href="#">Substack</a>
          <a data-config="twitterUrl" href="#">X</a>
          <a data-config="youtubeUrl" href="#">YouTube</a>
          <a data-config="patreonUrl" href="#">Patreon</a>
        </div>
        <a href="policies.html">Policies &amp; refunds</a>
      </div>
    </div>
  </footer>

</body>
</html>
```

- [ ] **Step 2: Append the styles**

Append to the end of `Website/css/style.css`:

```css

/* ============================================================
   YOUTUBE PAGE — long-form grid (2fr) beside a Shorts rail (1fr).
   The rail is STICKY, not a second full-height scroll pane. Two
   nested scroll panes trap the mouse wheel and remove the page's
   own scroll, which makes the footer unreachable. Sticky gives the
   same independent Shorts scrolling without that cost.
   ============================================================ */

/* ---- hero: subscribe button + live counters ---- */
.yt-hero-row {
  display: flex; align-items: center; flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
  margin-top: var(--space-3);
}
.yt-stats { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.yt-stat { color: var(--faint); font-size: var(--size-small); }
.yt-stat b { color: var(--ink); font-weight: 600; }

/* ---- tab bar: narrow screens only, see the media query below ---- */
.yt-tabs { display: none; gap: 0.5rem; margin-bottom: var(--space-3); }
.yt-tab {
  appearance: none; -webkit-appearance: none; cursor: pointer;
  background: transparent; color: var(--muted);
  border: 1px solid var(--hairline); border-radius: 999px;
  padding: 0.5rem 1.1rem;
  font-family: var(--font-body); font-size: var(--size-small);
  transition: color 0.25s var(--ease-out),
              border-color 0.25s var(--ease-out),
              background 0.25s var(--ease-out);
}
.yt-tab.is-on {
  color: var(--accent);
  border-color: rgba(var(--accent-rgb), 0.5);
  background: var(--accent-soft);
}

/* ---- the two columns ---- */
.yt-split {
  display: grid; grid-template-columns: 2fr 1fr;
  gap: var(--space-4); align-items: start;
}
.yt-split--empty { display: block; }
.yt-col-title { font-size: var(--size-h3); margin-bottom: 0.4rem; }
.yt-split .group-note {
  color: var(--faint); font-size: var(--size-small);
  margin-bottom: var(--space-3);
}
.yt-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-3) var(--space-2); }
.yt-shorts-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-3) var(--space-2); }

/* The rail pins beside the long-form column. Only the grid inside it
   scrolls, so the "Shorts." heading stays put. min-height:0 is required —
   without it the flex child refuses to shrink and overflow never engages. */
.yt-rail {
  position: sticky; top: 92px;
  max-height: calc(100vh - 120px);
  display: flex; flex-direction: column;
}
.yt-rail .yt-shorts-grid {
  flex: 1; min-height: 0;
  overflow-y: auto; padding-right: 0.5rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(var(--accent-rgb), 0.35) transparent;
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 48px), transparent);
          mask-image: linear-gradient(to bottom, #000 calc(100% - 48px), transparent);
}
.yt-rail .yt-shorts-grid::-webkit-scrollbar { width: 6px; }
.yt-rail .yt-shorts-grid::-webkit-scrollbar-track { background: transparent; }
.yt-rail .yt-shorts-grid::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.3); border-radius: 999px;
}
.yt-rail .yt-shorts-grid::-webkit-scrollbar-thumb:hover {
  background: rgba(var(--accent-rgb), 0.55);
}

/* ---- cards. Deliberately NOT .card — that class attaches the site-wide
       tilt effect, which on a hundred tiles looks wrong and costs scroll
       performance. ---- */
.yt-card { display: block; color: inherit; text-decoration: none; }
.yt-thumb {
  position: relative; overflow: hidden;
  border-radius: 10px; background: var(--bg-raise);
  aspect-ratio: 16 / 9;
}
.yt-card--short .yt-thumb { aspect-ratio: 9 / 16; border-radius: 12px; }
.yt-thumb img {
  width: 100%; height: 100%; display: block; object-fit: cover;
  transition: transform 0.6s var(--ease-out);
}
.yt-card:hover .yt-thumb img { transform: scale(1.045); }
/* Play glyph drawn as a CSS triangle so it costs no extra request. */
.yt-thumb::after {
  content: ""; position: absolute; inset: 0; margin: auto;
  width: 0; height: 0; opacity: 0; pointer-events: none;
  border-left: 16px solid var(--ink);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  transition: opacity 0.3s var(--ease-out);
}
.yt-card:hover .yt-thumb::after { opacity: 0.92; }
.yt-title {
  font-family: var(--font-body); font-size: var(--size-small);
  font-weight: 500; line-height: 1.4; color: var(--ink);
  margin: 0.7rem 0 0.25rem;
  display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2;
  -webkit-box-orient: vertical; overflow: hidden;
  transition: color 0.25s var(--ease-out);
}
.yt-card:hover .yt-title { color: var(--accent); }
.yt-meta { color: var(--faint); font-size: var(--size-micro); margin: 0; }
.yt-card--short .yt-title { font-size: var(--size-micro); margin-top: 0.55rem; }

/* ---- narrow screens: stack the columns and let the tabs take over ---- */
@media (max-width: 899px) {
  .yt-tabs { display: flex; }
  .yt-split { grid-template-columns: 1fr; gap: var(--space-3); }
  .yt-rail { position: static; max-height: none; display: block; }
  .yt-rail .yt-shorts-grid {
    overflow: visible; padding-right: 0;
    -webkit-mask-image: none; mask-image: none;
  }
  .yt-grid { grid-template-columns: repeat(2, 1fr); }
  .yt-shorts-grid { grid-template-columns: repeat(3, 1fr); }
  .yt-split[data-yt-tab-state="long"] .yt-rail { display: none; }
  .yt-split[data-yt-tab-state="shorts"] .yt-main { display: none; }
}
@media (max-width: 519px) {
  .yt-grid { grid-template-columns: 1fr; }
  .yt-shorts-grid { grid-template-columns: repeat(2, 1fr); }
}
```

- [ ] **Step 3: Add temporary placeholder cards so the layout can be judged**

Temporarily paste **six** of these into `#yt-long`:

```html
<a class="yt-card" href="#"><div class="yt-thumb"><img src="https://placehold.co/480x270/131315/6B675E?text=video" alt="" width="480" height="270"></div><h3 class="yt-title">A placeholder title long enough to wrap onto exactly two lines and then clamp with an ellipsis</h3><p class="yt-meta">12K views · 3 months ago</p></a>
```

and **eight** of these into `#yt-shorts`:

```html
<a class="yt-card yt-card--short" href="#"><div class="yt-thumb"><img src="https://placehold.co/270x480/131315/6B675E?text=short" alt="" width="270" height="480"></div><h3 class="yt-title">A short title that also runs to two lines</h3><p class="yt-meta">4.1K views · 2 weeks ago</p></a>
```

Eight Shorts is deliberate — the rail must overflow, or its inner scroll cannot be tested.

- [ ] **Step 4: Look at it**

Write a no-cache server to the scratchpad. A plain `python -m http.server` sends caching headers that will serve you stale CSS and waste an hour — this bit the project twice already.

Create `<scratchpad>/nocache_server.py`:

```python
import http.server, os

os.chdir(r"F:\Claude Projects\My portfolio & Products website\Website")

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

http.server.HTTPServer(("127.0.0.1", 8137), H).serve_forever()
```

Run it in the background:

```bash
python "<scratchpad>/nocache_server.py"
```

Remember to stop it when the work is done, and confirm the port is released with `Get-NetTCPConnection -LocalPort 8137` (PowerShell) — a stray server from a previous session has caused confusion before.

Open `http://localhost:8137/youtube.html` and confirm at **1280px**:
- Two columns, long-form 3 across, Shorts 2 across.
- Scrolling the page moves the long-form column; the Shorts heading stays pinned and the Shorts grid scrolls inside itself with a thin green scrollbar and a fade at its bottom edge.
- The page's own scrollbar still works and the footer is reachable.
- Tab bar is not visible.

At **860px**: one column, tab bar visible, long-form 2 across. At **500px**: long-form 1 across, Shorts 2 across. No horizontal scrollbar at any width.

- [ ] **Step 5: Remove the placeholders**

Delete the placeholder cards, restoring `#yt-long` to its single `<p class="text-muted">Loading videos…</p>` and `#yt-shorts` to empty.

- [ ] **Step 6: Checkpoint**

Confirm: layout verified at all three widths, placeholders removed, no other HTML file touched yet.

---

### Task 4: Front-end data module

**Files:**
- Modify: `Website/js/main.js` — CONFIG block (~line 18) and a new module inserted immediately **after** the Pricing module's closing `});` (currently line 327) and **before** the `SEARCH_INDEX` comment block (currently line 329).

**Interfaces:**
- Consumes: the worker payload from Task 2; the DOM hooks from Task 3.
- Produces, inside the existing IIFE, for Task 5 to reuse:
  - `getYouTubeData() -> Promise<payload|null>` — memoised, resolves `null` on any failure or blank config, never rejects.
  - `videoCard(v, isShort) -> HTMLAnchorElement`

- [ ] **Step 1: Add the CONFIG key**

In `Website/js/main.js`, change the Workers block so it reads:

```js
  // Workers (backends running free on Cloudflare)
  blogWorkerUrl:    "https://blog-feed.winxyz.workers.dev/",    // paste your blog worker URL after deploying it (see setup guide)
  paymentWorkerUrl: "https://power-guide-pay.winxyz.workers.dev",
  youtubeWorkerUrl: "",   // paste your YouTube worker URL after deploying it — blank is fine, the page falls back to a plain YouTube link
```

- [ ] **Step 2: Insert the module**

Insert immediately after the Pricing module's closing `});` and before the `/* ===... Site-wide search` comment:

```js
  /* ============================================================
     YOUTUBE — the video page. One fetch to the YouTube worker
     fills both grids and the hero counters. The promise is kept
     so site search can reuse the same answer without asking twice.
     ============================================================ */
  var ytPromise = null;
  function getYouTubeData() {
    if (ytPromise) return ytPromise;
    var url = (CONFIG.youtubeWorkerUrl || "").replace(/\/+$/, "");
    if (!url) { ytPromise = Promise.resolve(null); return ytPromise; }
    ytPromise = fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && d.ok && d.long && d.shorts) ? d : null; })
      .catch(function () { return null; });
    return ytPromise;
  }

  function videoUrl(v, isShort) {
    return "https://www.youtube.com/" + (isShort ? "shorts/" + v.id : "watch?v=" + v.id);
  }

  function videoCard(v, isShort) {
    var a = document.createElement("a");
    a.className = "yt-card" + (isShort ? " yt-card--short" : "");
    a.href = videoUrl(v, isShort);
    a.target = "_blank";
    a.rel = "noopener";

    var thumb = document.createElement("div");
    thumb.className = "yt-thumb";

    var img = document.createElement("img");
    img.src = v.thumb;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.width = isShort ? 270 : 480;
    img.height = isShort ? 480 : 270;
    // A Short's vertical thumbnail occasionally doesn't exist. Fall back once
    // to the ordinary 16:9 one rather than showing a broken image.
    if (v.thumbFallback) {
      img.addEventListener("error", function onError() {
        img.removeEventListener("error", onError);
        img.src = v.thumbFallback;
      });
    }
    thumb.appendChild(img);

    var h3 = document.createElement("h3");
    h3.className = "yt-title";
    h3.textContent = v.title;

    var meta = document.createElement("p");
    meta.className = "yt-meta";
    meta.textContent = [v.views, v.ago].filter(Boolean).join(" · ");

    a.appendChild(thumb);
    a.appendChild(h3);
    a.appendChild(meta);
    return a;
  }

  /* Worker missing or unreachable — show the channel link, not an error. */
  function youtubeFallback(split) {
    split.innerHTML = "";
    split.className = "yt-split yt-split--empty";
    var p = document.createElement("p");
    p.className = "text-muted";
    p.textContent = "The video list is taking a moment. Everything is on the channel itself.";
    var wrap = document.createElement("p");
    wrap.style.marginTop = "1.25rem";
    var a = document.createElement("a");
    a.className = "link-arrow";
    a.href = CONFIG.youtubeUrl;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = 'Watch on YouTube <span class="arrow">→</span>';
    wrap.appendChild(a);
    split.appendChild(p);
    split.appendChild(wrap);
    var tabs = document.querySelector(".yt-tabs");
    if (tabs) tabs.hidden = true;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var longEl = document.getElementById("yt-long");
    if (!longEl) return;                       // every other page pays nothing
    var shortsEl = document.getElementById("yt-shorts");
    var split = document.querySelector(".yt-split");

    // Tabs. Present in the markup on every width; CSS shows them under 900px.
    var tabs = document.querySelector(".yt-tabs");
    if (tabs && split) {
      tabs.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-yt-tab]");
        if (!b) return;
        split.setAttribute("data-yt-tab-state", b.getAttribute("data-yt-tab"));
        tabs.querySelectorAll("button[data-yt-tab]").forEach(function (x) {
          var on = x === b;
          x.classList.toggle("is-on", on);
          x.setAttribute("aria-selected", on ? "true" : "false");
        });
      });
    }

    getYouTubeData().then(function (d) {
      if (!d) { youtubeFallback(split); return; }

      longEl.innerHTML = "";
      d.long.forEach(function (v) { longEl.appendChild(videoCard(v, false)); });
      if (!d.long.length) longEl.innerHTML = '<p class="text-muted">No long-form videos yet.</p>';

      if (shortsEl) {
        shortsEl.innerHTML = "";
        d.shorts.forEach(function (v) { shortsEl.appendChild(videoCard(v, true)); });
        if (!d.shorts.length) shortsEl.innerHTML = '<p class="text-muted">No shorts yet.</p>';
      }

      var stats = document.querySelector(".yt-stats");
      if (!stats || !d.channel) return;
      var subs = stats.querySelector('[data-yt-stat="subs"]');
      var vids = stats.querySelector('[data-yt-stat="videos"]');
      if (subs && d.channel.subs && !d.channel.subsHidden) {
        subs.querySelector("b").textContent = d.channel.subs;
        subs.hidden = false;
      }
      if (vids && d.channel.videoCount) {
        vids.querySelector("b").textContent = d.channel.videoCount;
        vids.hidden = false;
      }
      if ((subs && !subs.hidden) || (vids && !vids.hidden)) stats.hidden = false;
    });
  });
```

- [ ] **Step 3: Syntax check**

```bash
node --check "F:/Claude Projects/My portfolio & Products website/Website/js/main.js"
```

Expected: silence.

- [ ] **Step 4: Test the fallback path first**

With `youtubeWorkerUrl` still `""`, reload `http://localhost:8137/youtube.html`.

Expected: the split is replaced by "The video list is taking a moment…" plus a working *Watch on YouTube* link; the tab bar is hidden; **the browser console is completely clean** — no errors, no warnings.

- [ ] **Step 5: Test the happy path with a local fixture**

Save this as `Website/yt-fixture.json` (temporary — deleted in Step 7):

```json
{
  "ok": true,
  "channel": { "title": "Ganesh S", "url": "https://www.youtube.com/@ganesh_s", "subs": "1.2K", "subsHidden": false, "videoCount": 42 },
  "long": [
    { "id": "aaa11111111", "title": "How NTPC actually makes money, and why the market keeps mispricing it", "thumb": "https://placehold.co/480x270/131315/6B675E?text=long+1", "views": "12K views", "ago": "3 months ago", "published": "2026-04-28T00:00:00Z", "seconds": 872 },
    { "id": "bbb22222222", "title": "Reading a power purchase agreement", "thumb": "https://placehold.co/480x270/131315/6B675E?text=long+2", "views": "8.4K views", "ago": "5 months ago", "published": "2026-02-28T00:00:00Z", "seconds": 640 },
    { "id": "ccc33333333", "title": "IEX explained", "thumb": "https://placehold.co/480x270/131315/6B675E?text=long+3", "views": "1 view", "ago": "1 year ago", "published": "2025-07-28T00:00:00Z", "seconds": 415 }
  ],
  "shorts": [
    { "id": "sss11111111", "title": "The one number utilities hide", "thumb": "https://placehold.co/270x480/131315/6B675E?text=short+1", "thumbFallback": "https://placehold.co/480x270/131315/6B675E?text=fallback", "views": "4.1K views", "ago": "2 weeks ago", "published": "2026-07-14T00:00:00Z", "seconds": 48 },
    { "id": "sss22222222", "title": "Discom dues in 40 seconds", "thumb": "https://example.invalid/missing.jpg", "thumbFallback": "https://placehold.co/480x270/131315/6B675E?text=fallback+worked", "views": "2.2K views", "ago": "1 month ago", "published": "2026-06-28T00:00:00Z", "seconds": 39 }
  ],
  "cachedAt": "2026-07-28T09:00:00Z"
}
```

Temporarily set `youtubeWorkerUrl: "yt-fixture.json"` and reload.

Expected:
- Three long-form cards, two Shorts cards.
- Hero shows `1.2K subscribers` and `42 videos`.
- The second Short's thumbnail 404s and **visibly swaps to the "fallback worked" image** — this is the `thumbFallback` path, and it is the one thing here that is easy to get silently wrong.
- Hovering a card scales the thumbnail, fades in the play triangle, turns the title green.
- Clicking a card opens `youtube.com/watch?v=aaa11111111` in a new tab; clicking a Short opens `youtube.com/shorts/sss11111111`.
- Titles longer than two lines clamp with an ellipsis.
- Console clean.

- [ ] **Step 6: Test the tabs**

Narrow to 860px. Expected: tab bar visible, *Videos* active showing the long-form grid only; clicking *Shorts* hides the long-form column and shows the Shorts grid; `aria-selected` flips on both buttons.

- [ ] **Step 7: Revert the fixture**

Set `youtubeWorkerUrl` back to `""` and delete `Website/yt-fixture.json`.

```bash
ls "F:/Claude Projects/My portfolio & Products website/Website/yt-fixture.json"
```

Expected: `No such file or directory`.

- [ ] **Step 8: Checkpoint**

Confirm: fallback clean, happy path correct including the thumbnail fallback swap, tabs working, fixture deleted, `youtubeWorkerUrl` back to `""`.

---

### Task 5: Site search integration

**Files:**
- Modify: `Website/js/main.js` — `SEARCH_INDEX` (~line 346), `getBlogEntries` region (~line 460), `groupLabels`/`groupOrder` (~lines 462-463), `render()` (~lines 517-518).

**Interfaces:**
- Consumes: `getYouTubeData()` from Task 4; the existing `external: true` branch in `go()`.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Add the static page entry**

In `SEARCH_INDEX`, immediately after the `Blog` page entry, insert:

```js
    { title: "YouTube", type: "page", url: "youtube.html",
      keywords: "youtube video videos shorts channel watch explainer breakdown",
      snippet: "Every video from the channel — long-form breakdowns and Shorts." },
```

The URL is deliberately **relative**; `go()` prefixes the `/`.

- [ ] **Step 2: Add the video entry loader**

Immediately after the closing brace of `getBlogEntries()`, insert:

```js
    var videoEntriesPromise = null;
    function getVideoEntries() {
      if (videoEntriesPromise) return videoEntriesPromise;
      videoEntriesPromise = getYouTubeData()
        .then(function (d) {
          if (!d) return [];
          function entry(v, isShort) {
            return {
              title: v.title,
              type: "video",
              url: videoUrl(v, isShort),
              external: true,
              keywords: v.title + " " + (isShort ? "short shorts video youtube" : "video youtube watch"),
              snippet: [v.views, v.ago].filter(Boolean).join(" · ")
            };
          }
          return d.long.map(function (v) { return entry(v, false); })
            .concat(d.shorts.map(function (v) { return entry(v, true); }));
        })
        .catch(function () { return []; });
      return videoEntriesPromise;
    }
```

- [ ] **Step 3: Register the group — both lines, never one**

A `type` that is missing from `groupOrder` is silently dropped from results. Replace both lines:

```js
    var groupLabels = { page: "Pages & sections", section: "Pages & sections", product: "Products", post: "Unlock", blog: "Writing", video: "Videos" };
    var groupOrder = ["page", "section", "product", "post", "blog", "video"];
```

- [ ] **Step 4: Merge video entries into the result set**

In `render()`, replace:

```js
      getBlogEntries().then(function (blogEntries) {
        var all = SEARCH_INDEX.concat(blogEntries);
```

with:

```js
      Promise.all([getBlogEntries(), getVideoEntries()]).then(function (extra) {
        var all = SEARCH_INDEX.concat(extra[0], extra[1]);
```

- [ ] **Step 5: Syntax check**

```bash
node --check "F:/Claude Projects/My portfolio & Products website/Website/js/main.js"
```

Expected: silence.

- [ ] **Step 6: Verify with the fixture**

Temporarily restore `Website/yt-fixture.json` (from Task 4 Step 5) and set `youtubeWorkerUrl: "yt-fixture.json"`. Reload any page, press **Ctrl-K**, and search `NTPC`.

Expected:
- A **Videos** group appears containing "How NTPC actually makes money…", with `12K views · 3 months ago` as its snippet.
- Selecting it opens `youtube.com/watch?v=aaa11111111` in a **new tab**, leaving the site tab where it was.
- Searching `shorts` surfaces the two Short entries.
- Searching `youtube` shows the YouTube **page** entry under "Pages & sections"; selecting it navigates to `/youtube.html`.
- Arrow keys and Enter still work across the merged list.

- [ ] **Step 7: Verify search survives a dead worker**

Set `youtubeWorkerUrl: "https://example.invalid/nope"`, reload, press Ctrl-K, search `field guide`.

Expected: results appear normally, no Videos group, console clean. Then set it back to `""` and delete `Website/yt-fixture.json`.

- [ ] **Step 8: Checkpoint**

Confirm: videos searchable, group renders, external results open in a new tab, search unaffected when the worker is dead, fixture deleted, `youtubeWorkerUrl` back to `""`.

---

### Task 6: Nav link and cache-bust across the whole site

Mechanical but easy to get subtly wrong — one missed file leaves a page with no way to reach YouTube, and one missed `?v=` leaves phones on stale CSS.

**Files:**
- Modify: `Website/about.html`, `blog.html`, `contact.html`, `field-guide.html`, `index.html`, `policies.html`, `products.html`, `work.html`, `posts/india-energy-final.html`
- (`Website/youtube.html` already done in Task 3.)

**Interfaces:** none.

- [ ] **Step 1: Record the starting state**

```bash
cd "F:/Claude Projects/My portfolio & Products website/Website" && grep -c 'youtube.html' *.html posts/*.html
```

Expected: `youtube.html:1`, every other file `0`.

- [ ] **Step 2: Add the nav link to the eight top-level pages**

In each of `about.html`, `blog.html`, `contact.html`, `field-guide.html`, `index.html`, `policies.html`, `products.html`, `work.html`, insert this line between the Blog `<li>` and the Products `<li>`:

```html
          <li><a href="youtube.html">YouTube</a></li>
```

The Blog line differs per file — on `blog.html` it carries `aria-current="page"`. Match each file's existing indentation. Do not alter any other line.

- [ ] **Step 3: Add the nav link to the nested post page**

In `posts/india-energy-final.html`, between the Blog and Products list items, insert — note the `../`:

```html
          <li><a href="../youtube.html">YouTube</a></li>
```

- [ ] **Step 4: Bump the cache-bust token**

In all nine files, change `css/style.css?v=7` → `css/style.css?v=8` and `js/main.js?v=7` → `js/main.js?v=8`.

- [ ] **Step 5: Verify every file**

```bash
cd "F:/Claude Projects/My portfolio & Products website/Website" && for f in *.html posts/*.html; do echo "$f  links=$(grep -c '<li><a href=' $f)  yt=$(grep -c 'youtube.html' $f)  v7=$(grep -c 'v=7' $f)  v8=$(grep -c 'v=8' $f)"; done
```

Expected for all 10 files: `links=6`, `yt=1`, `v7=0`, `v8=2`.

`yt=1` is the check that matters most on `posts/india-energy-final.html` — confirm separately that its link is `../youtube.html`:

```bash
grep -n 'youtube.html' "F:/Claude Projects/My portfolio & Products website/Website/posts/india-energy-final.html"
```

Expected: one line, containing `../youtube.html`.

- [ ] **Step 6: Click through**

With the local server running, visit each of the ten pages and confirm the nav reads About · Work · Blog · YouTube · Products · Contact, that YouTube is highlighted only on `youtube.html`, and that the link works from the nested post page at `/posts/india-energy-final.html`.

At 860px, open the drawer on two pages and confirm six links appear and the drawer still slides and closes correctly.

- [ ] **Step 7: Checkpoint**

Confirm: all 10 files show `links=6 yt=1 v7=0 v8=2`, nested link uses `../`, drawer fine at 860px.

---

### Task 7: Setup documentation and final verification

**Files:**
- Modify: `SETUP — new website.md` (repository root — confirm the exact filename first with `ls`)

**Interfaces:** none.

- [ ] **Step 1: Confirm the setup file's name**

```bash
ls "F:/Claude Projects/My portfolio & Products website/"
```

Use whichever setup document exists. If none does, create `SETUP — YouTube page.md` at the root instead.

- [ ] **Step 2: Append the setup section**

```markdown
## The YouTube page

The YouTube page lists every video on your channel. It needs a free Google API
key and one more Cloudflare Worker. Until you finish these steps the page still
works — it shows a "Watch on YouTube" link instead of the grid, so nothing looks
broken.

**1. Get the API key** (about five minutes, free, no card needed)

1. Go to <https://console.cloud.google.com/> and sign in.
2. Create a new project — call it anything, e.g. "website".
3. In the search bar type **YouTube Data API v3**, open it, click **Enable**.
4. Left menu → **Credentials** → **Create credentials** → **API key**.
5. Copy the key. Optionally click **Restrict key** → under *API restrictions*
   choose **YouTube Data API v3**. That way the key can do nothing else.

**2. Deploy the worker**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Create Worker**.
   Name it `youtube-feed`. This is a THIRD worker — it does not touch your
   payment worker or your blog worker.
2. Click **Deploy**, then **Edit code**. Delete whatever is there and paste the
   whole of `Payment System/youtube-worker.js`. Click **Deploy**.
3. Go to **Settings → Variables and Secrets**. Add:
   - `YT_API_KEY` — **as a Secret**, value = the key you copied. Never as a
     plain text variable.
   - `YT_CHANNEL` — optional, only if your handle is not `@ganesh_s`.
4. Copy the worker's URL, e.g. `https://youtube-feed.yourname.workers.dev`.

**3. Connect it to the site**

Open `Website/js/main.js` and paste the URL into the CONFIG block at the top:

```js
  youtubeWorkerUrl: "https://youtube-feed.yourname.workers.dev",
```

Then drag `Website/` to Netlify as usual.

**Checking it worked:** open the worker URL directly in a browser. You should
see a wall of JSON starting `{"ok":true,"channel":{"title":"Ganesh S"...`. If
you see `{"ok":false,"error":"YouTube API key not set"}`, the secret did not
save — redo step 2.3.

**Good to know**

- The list refreshes every 6 hours, so a video posted this morning may take a
  few hours to appear. That is deliberate — it keeps the page instant.
- Anything **under 3 minutes** is filed as a Short, anything over as a video.
- The API allowance is 10,000 units a day. This uses roughly 17 per refresh —
  under 0.1%. You will never hit the limit.
```

- [ ] **Step 3: Run every automated check**

```bash
node "F:/Claude Projects/My portfolio & Products website/Payment System/test-youtube-worker.mjs"
```

Expected: zero failures.

```bash
node --check "F:/Claude Projects/My portfolio & Products website/Payment System/youtube-worker.js" && node --check "F:/Claude Projects/My portfolio & Products website/Website/js/main.js" && echo BOTH OK
```

Expected: `BOTH OK`.

- [ ] **Step 4: Prove no secret and no stray file shipped**

```bash
cd "F:/Claude Projects/My portfolio & Products website/Website" && grep -rn "YT_API_KEY\|AIza\|googleapis.com/youtube" . ; echo "exit=$?"
```

Expected: no matches (`exit=1`). The site must never contain the key, and must never call the YouTube API directly — only the worker does.

```bash
ls "F:/Claude Projects/My portfolio & Products website/Website/yt-fixture.json"
```

Expected: `No such file or directory`.

```bash
grep -n 'youtubeWorkerUrl' "F:/Claude Projects/My portfolio & Products website/Website/js/main.js"
```

Expected: one line, value `""`.

- [ ] **Step 5: Confirm the live workers were never touched**

```bash
cd "F:/Claude Projects/My portfolio & Products website/Payment System" && ls -l worker.js blog-worker.js
```

Expected: `worker.js` 16106 bytes, `blog-worker.js` 7877 bytes — the sizes recorded before this work began. Any difference means a live worker was edited by mistake and must be reverted.

- [ ] **Step 6: Full browser pass**

With the local no-cache server and the Task 4 fixture temporarily restored, walk 1280 / 900 / 520 / 375px on `youtube.html` and confirm:

- Sticky rail pins and scrolls internally at 1280; page scroll never gets trapped.
- Tab bar hidden at 1280, visible and switching at 520 and 375.
- Column counts: 3/2 at ≥900, 2/3 at 520–899, 1/2 below 520.
- No horizontal overflow at any width.
- The hero glitch-warp activates (`document.body.classList.contains("gl-active")` is `true` in the console) exactly as on the Blog page.
- Search finds a video and opens it in a new tab.
- Console clean at every width.

Then delete the fixture and set `youtubeWorkerUrl` back to `""` one final time.

- [ ] **Step 7: Checkpoint and hand off**

Report to the user, plainly and without overstating:

- What was built and verified locally.
- What is **not** verified: the real YouTube API was never called, because that needs their key. First live fetch — channel resolution, real thumbnails, the true Shorts/long split on the actual archive — is theirs to confirm.
- Their three remaining steps: create the API key, deploy the worker with `YT_API_KEY` as a secret, paste the worker URL into `youtubeWorkerUrl`, then drag `Website/` to Netlify.
- That `?v=8` means phones will pick up the new CSS on first load after deploy.

---

## Notes for whoever executes this

- **Task order matters.** Task 5 calls `getYouTubeData()`, which Task 4 defines. Task 4's module must sit inside the same IIFE as the search code — that IIFE opens at line 49 and closes at the very bottom of `main.js`.
- **The `thumbFallback` swap in Task 4 Step 5 is the single most forgettable check.** It only shows itself when a Short's vertical thumbnail 404s, which will happen on the real channel and would otherwise ship as a broken image.
- **`groupLabels` and `groupOrder` are a paired edit.** Changing only one silently drops every video from search — this exact bug cost time during the previous feature pass.
- If the sticky rail refuses to scroll internally, the cause is almost always a missing `min-height: 0` on the flex child. It is in the CSS above; do not remove it.
