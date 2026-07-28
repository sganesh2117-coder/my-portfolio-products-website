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
