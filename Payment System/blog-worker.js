/* ============================================================================
   BLOG FEED WORKER — brings your Substack posts to your website
   ----------------------------------------------------------------------------
   This tiny backend runs FREE on Cloudflare Workers (a SECOND worker,
   completely separate from your payment worker — deploying this cannot
   affect payments in any way).

   What it does: when your website's Blog page asks, it fetches your latest
   Substack posts, converts them to a simple list (title, subtitle, link,
   date, cover image) and returns it. Results are cached for 30 minutes so it
   stays fast and never bothers Substack too often.

   WHY THIS VERSION EXISTS: Substack rate-limits requests coming from
   Cloudflare's shared servers (it replies "429 Too Many Requests"). That's
   why the first version showed {"error":"Feed unavailable","status":429}.
   This version fixes that by (1) sending real browser headers, (2) letting
   Cloudflare cache Substack's reply at the edge, (3) retrying once after a
   short pause, and (4) trying a SECOND Substack endpoint if the first is
   throttled. It also serves the last good copy if Substack is briefly down.

   You DON'T edit this file. Paste it into your existing blog worker exactly
   like before and click Deploy (see the setup guide).

   Optional Variables (dashboard → Settings → Variables):
     SUBSTACK        your publication URL, e.g. https://sganesh17.substack.com
                     (leave unset to use the default below)
     ALLOWED_ORIGIN  your site URL, e.g. https://ganesh-s.netlify.app
                     (leave unset to allow all origins — fine for a blog list)
   ============================================================================ */

const DEFAULT_SUBSTACK = "https://sganesh17.substack.com";
const CACHE_SECONDS = 1800;    // 30 minutes — how long a fresh answer is served
const STALE_SECONDS = 604800;  // 7 days — how long the emergency copy survives
const MAX_POSTS = 30;

/* The publications this worker can serve, chosen by ?pub= on the request.
   The Blog page's three toggle buttons carry these keys in data-pub.

   "notes" is not a publication at all — Substack Notes live on the READER
   feed, keyed by the author's numeric user id, and appear in neither
   /api/v1/archive nor /feed. It is handled by its own fetcher below.

   To add a fourth tab: add an entry here and a button with the matching
   data-pub in Website/blog.html. Nothing else needs to change. */
const PUBLICATIONS = {
  main:     { kind: "publication", base: DEFAULT_SUBSTACK },
  listings: { kind: "publication", base: "https://listingstracker.substack.com" },
  notes:    { kind: "notes", userId: "42111611", handle: "sganesh17" },
};
const DEFAULT_PUB = "main";

// A real browser fingerprint. Substack is far less likely to throttle this
// than a generic "bot" user-agent.
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

export default {
  async fetch(request, env, ctx) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "GET") return json({ error: "Use GET" }, 405, cors);

    const url = new URL(request.url);
    const pubKey = PUBLICATIONS[url.searchParams.get("pub")] ? url.searchParams.get("pub") : DEFAULT_PUB;
    const pub = PUBLICATIONS[pubKey];
    // env.SUBSTACK still overrides the main publication, as documented above.
    const base = ((pubKey === "main" && env.SUBSTACK) || pub.base || "").replace(/\/+$/, "");

    const cache = caches.default;
    /* The publication key MUST be part of the cache key. The original version
       cached on origin + "/feed-cache" — a key that ignores path AND query —
       so the moment a second publication existed, whichever one was fetched
       first would be served to everyone for the next 30 minutes. */
    const cacheKey = new Request(new URL(request.url).origin + "/feed-cache/" + pubKey);
    /* A SECOND, long-lived copy of the last successful answer, written on
       every success and never read unless upstream fails. Substack rate-limits
       the reader API that backs the Notes tab, and that path has no alternate
       source to fall back to — one 429 and the site dropped the visitor onto a
       generic "Read on Substack" line. With this, a throttled minute serves
       slightly old notes instead of none. */
    const staleKey = new Request(new URL(request.url).origin + "/feed-stale/" + pubKey);

    async function serveStale(detail) {
      const old = await cache.match(staleKey);
      if (!old) return json({ error: "Feed unavailable", detail }, 502, cors);
      const body = await old.text();
      return new Response(body, {
        headers: { "Content-Type": "application/json", "X-Cache": "STALE", ...cors },
      });
    }

    // 1) Serve a fresh cached copy if we have one.
    const cached = await cache.match(cacheKey);
    if (cached) {
      const body = await cached.text();
      return new Response(body, {
        headers: { "Content-Type": "application/json", "X-Cache": "HIT", ...cors },
      });
    }

    // 2) Try to build a fresh list. Two independent sources for resilience:
    //    (a) Substack's JSON API  (cleanest, structured)
    //    (b) the RSS feed         (fallback if the API is throttled)
    let posts = [];
    let source = "";
    if (pub.kind === "notes") {
      // Notes have no RSS equivalent, so there is no second source to fall
      // back to here — one endpoint, or nothing.
      try {
        posts = await fromNotes(pub.userId, pub.handle);
        source = "notes";
      } catch (e) {
        // 3a) Notes have exactly one upstream, so a stale copy is the only
        //     thing standing between a rate-limit and an empty tab.
        return await serveStale(String(e));
      }
    } else {
      try {
        posts = await fromJsonApi(base);
        source = "api";
      } catch (e1) {
        try {
          posts = await fromRss(base);
          source = "rss";
        } catch (e2) {
          // 3b) Both upstreams failed. Fall back to the last good copy, and
          //     only if there isn't one tell the site so it can show the plain
          //     "Read on Substack" link instead of an error.
          return await serveStale(String(e1) + " | " + String(e2));
        }
      }
    }

    const payload = JSON.stringify({ ok: true, pub: pubKey, source, posts });
    const response = new Response(payload, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "s-maxage=" + CACHE_SECONDS,
        "X-Cache": "MISS",
        "X-Source": source,
        ...cors,
      },
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    /* The stale copy is written from the same payload but with a much longer
       TTL, so it long outlives the 30-minute fresh entry and is still there
       the next time upstream refuses to answer. */
    ctx.waitUntil(
      cache.put(
        staleKey,
        new Response(payload, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "s-maxage=" + STALE_SECONDS,
          },
        })
      )
    );
    return response;
  },
};

/* ---------------------------------------------------------------------------
   Source A — Substack JSON API (structured, no fragile parsing)
   GET {base}/api/v1/archive?sort=new&limit=N
--------------------------------------------------------------------------- */
async function fromJsonApi(base) {
  const url = base + "/api/v1/archive?sort=new&search=&limit=" + MAX_POSTS;
  const r = await fetchResilient(url, "application/json");
  const arr = await r.json();
  if (!Array.isArray(arr) || !arr.length) throw new Error("api: empty");
  return arr.slice(0, MAX_POSTS).map((p) => ({
    title: (p.title || "").trim(),
    subtitle: (p.subtitle || p.description || "").trim(),
    link: p.canonical_url || "",
    date: p.post_date || "",
    image: p.cover_image || "",
  }));
}

/* ---------------------------------------------------------------------------
   Source B — RSS feed (fallback)
   GET {base}/feed
--------------------------------------------------------------------------- */
async function fromRss(base) {
  const r = await fetchResilient(base + "/feed", "application/xml");
  const xml = await r.text();
  const items = xml.split("<item>").slice(1);
  if (!items.length) throw new Error("rss: no items");
  const posts = [];
  for (const raw of items.slice(0, MAX_POSTS)) {
    const item = raw.split("</item>")[0];
    posts.push({
      title: text(item, "title"),
      subtitle: text(item, "description"),
      link: text(item, "link"),
      date: text(item, "pubDate"),
      image: attr(item, "enclosure", "url"),
    });
  }
  return posts;
}

/* ---------------------------------------------------------------------------
   Source C — Substack Notes (the reader feed, not a publication)
   GET https://substack.com/api/v1/reader/feed/profile/{userId}?types[]=note

   Notes are comments on the author's profile, not posts: they have a body and
   no title. The list on the site wants a title and a subtitle, so the first
   sentence-ish becomes the heading and the remainder the body — split on a
   word boundary rather than mid-word.
--------------------------------------------------------------------------- */
const NOTE_TITLE_CHARS = 90;

async function fromNotes(userId, handle) {
  const url =
    "https://substack.com/api/v1/reader/feed/profile/" +
    encodeURIComponent(userId) +
    "?types%5B%5D=note&limit=" +
    MAX_POSTS;
  const r = await fetchResilient(url, "application/json");
  const data = await r.json();
  const items = Array.isArray(data && data.items) ? data.items : [];

  const posts = [];
  for (const item of items) {
    const note = item && item.comment;
    if (!note || !note.body) continue;
    const text = String(note.body).replace(/\s+/g, " ").trim();
    if (!text) continue;

    let title = text;
    let subtitle = "";
    if (text.length > NOTE_TITLE_CHARS) {
      const cut = text.slice(0, NOTE_TITLE_CHARS).replace(/\s+\S*$/, "");
      title = cut + "…";
      subtitle = text.slice(cut.length).trim();
    }

    posts.push({
      title,
      subtitle,
      link: "https://substack.com/@" + handle + "/note/c-" + note.id,
      date: note.date || (item.context && item.context.timestamp) || "",
      image: "",
    });
    if (posts.length >= MAX_POSTS) break;
  }

  if (!posts.length) throw new Error("notes: empty");
  return posts;
}

/* ---------------------------------------------------------------------------
   Fetch with browser headers, Cloudflare edge caching, and one retry on 429.
--------------------------------------------------------------------------- */
async function fetchResilient(url, accept) {
  const opts = {
    headers: { ...BROWSER_HEADERS, Accept: accept + ",*/*;q=0.8" },
    // Let Cloudflare cache Substack's response at the edge so we rarely hit
    // Substack directly — the single biggest defense against 429s.
    cf: { cacheEverything: true, cacheTtl: CACHE_SECONDS },
  };
  let r = await fetch(url, opts);
  if (r.status === 429) {
    // Throttled — wait briefly and try once more.
    await sleep(1200);
    r = await fetch(url, opts);
  }
  if (!r.ok) throw new Error("upstream " + r.status + " for " + url);
  return r;
}

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

// ---------- helpers ----------
function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

/* Pull the text out of a tag like <title><![CDATA[...]]></title> */
function text(chunk, tag) {
  const m = chunk.match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">"));
  if (!m) return "";
  return decodeEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim());
}

/* Pull an attribute out of a self-closing tag like <enclosure url="..."/> */
function attr(chunk, tag, name) {
  const m = chunk.match(new RegExp("<" + tag + "[^>]*\\b" + name + '="([^"]*)"'));
  return m ? m[1] : "";
}

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
