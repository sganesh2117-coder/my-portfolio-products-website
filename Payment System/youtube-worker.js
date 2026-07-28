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
