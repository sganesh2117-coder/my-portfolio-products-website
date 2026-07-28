# YouTube page — design

**Date:** 2026-07-28
**Status:** approved, ready for implementation planning
**Feature pass:** v6

---

## 1. Goal

Add a sixth page to the site, `youtube.html`, sitting between Blog and Products in the
nav. It lists the entire archive of the user's YouTube channel (`@ganesh_s`), split into
long-form videos and Shorts, the way a YouTube channel page does — newest first, scroll
down for the oldest.

The page is the same shape as the existing Blog page: a static HTML shell with the
WebGL glitch-warp hero, plus a small Cloudflare Worker that supplies the data. Nothing
about the payment worker, the blog worker, or the paid-post flow changes.

## 2. Why the RSS feed is not an option

`youtube.com/feeds/videos.xml?channel_id=…` is free and needs no key, but it returns
only the **15 most recent** videos and carries **no duration field**. It therefore cannot
reach the oldest video and cannot distinguish a Short from a long-form video. Both are
core requirements, so the design uses the YouTube Data API v3 instead.

## 3. Data source

### 3.1 The worker

A **third** Cloudflare Worker: `Payment System/youtube-worker.js`. Deployed separately
from `worker.js` (payments) and `blog-worker.js` (Substack). Deploying it cannot affect
either of those.

**Environment variables**

| Name | Required | Purpose |
|---|---|---|
| `YT_API_KEY` | yes | YouTube Data API v3 key. A **secret**, never sent to the browser. |
| `YT_CHANNEL` | no | Channel handle (`@ganesh_s`) or channel ID (`UC…`). Defaults to `@ganesh_s`. |
| `ALLOWED_ORIGIN` | no | CORS origin. Unset means `*`, which is fine for a public video list. |

If `YT_API_KEY` is unset the worker **fails closed**: it returns `{ ok:false }` with
HTTP 503 rather than pretending. The page then shows its fallback panel (§5.4), so
`youtube.html` can be deployed before the key exists and will still look intentional.

### 3.2 Fetch sequence

1. `channels.list?part=contentDetails,snippet,statistics` — `forHandle=` when
   `YT_CHANNEL` begins with `@`, otherwise `id=`. Yields the uploads playlist ID
   (`UU…`), channel title, subscriber count, `hiddenSubscriberCount`, video count.
   **1 unit.**
2. `playlistItems.list?part=contentDetails&playlistId=UU…&maxResults=50`, paged via
   `pageToken`. Collects video IDs. **Capped at 8 pages / 400 videos.** **1 unit per page.**
3. `videos.list?part=snippet,contentDetails,statistics&id=<up to 50 comma-joined IDs>`.
   Yields title, thumbnails, ISO-8601 duration, view count, `publishedAt`.
   **1 unit per batch.**

Worst case 1 + 8 + 8 = **17 quota units per refresh** against a 10,000/day allowance.
At four refreshes a day that is under 0.7% of quota.

### 3.3 Classification

Deterministic, per the user's decision:

```
duration < 180 seconds  →  Short
duration >= 180 seconds →  long-form
```

No per-video probing, no override lists, no extra requests. A video sitting exactly at
180 seconds counts as long-form.

### 3.4 Caching

- Fresh copy in `caches.default` for **6 hours**, same mechanism as `blog-worker.js`.
- A second **7-day** stale copy under a different cache key. If a live rebuild fails for
  any reason (quota exhausted, API down, network), the worker serves the stale copy with
  `X-Cache: STALE` rather than an error.
- Response carries `X-Cache: HIT | MISS | STALE` for debugging.

### 3.5 Response shape

```json
{
  "ok": true,
  "channel": {
    "title": "Ganesh S",
    "url": "https://www.youtube.com/@ganesh_s",
    "subs": "1.2K",
    "subsHidden": false,
    "videoCount": 87
  },
  "long": [
    {
      "id": "dQw4w9WgXcQ",
      "title": "How NTPC actually makes money",
      "thumb": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
      "views": "12K views",
      "ago": "3 months ago",
      "published": "2026-04-02T05:30:00Z",
      "seconds": 872
    }
  ],
  "shorts": [
    {
      "id": "aBcDeFgHiJk",
      "title": "The one number utilities hide",
      "thumb": "https://i.ytimg.com/vi/aBcDeFgHiJk/oardefault.jpg",
      "thumbFallback": "https://i.ytimg.com/vi/aBcDeFgHiJk/hqdefault.jpg",
      "views": "4.1K views",
      "ago": "2 weeks ago",
      "published": "2026-07-14T05:30:00Z",
      "seconds": 48
    }
  ],
  "cachedAt": "2026-07-28T09:00:00Z"
}
```

Both arrays are sorted newest-first. Failures return `{ "ok": false, "error": "…" }`.

**Display strings are formatted in the worker, not the browser**, so the page code stays
a thin renderer and the formatting rules live in exactly one place:

- Views — `827 views`; `4.1K views` below 10,000; `12K views` below 1,000,000;
  `1.2M views` above. `1 view` is singular.
- Ago — seconds / minutes / hours / days / weeks / months / years, singular and plural
  handled (`1 month ago`, `3 months ago`).

**Shorts thumbnails.** A Short's `hqdefault.jpg` is a 16:9 frame with the vertical video
pillarboxed inside it, so cropping it to 9:16 would show only a middle band. The worker
therefore also supplies `oardefault.jpg` — YouTube's original-aspect-ratio thumbnail,
which is vertical for Shorts — as `thumb`, with `hqdefault.jpg` as `thumbFallback`. The
page attaches an `error` handler (in JS, not an inline attribute) that swaps to the
fallback if `oardefault` 404s.

## 4. Page — `Website/youtube.html`

### 4.1 Hero

Identical structure to the other five main pages so the WebGL warp picks it up
automatically: `.page-head.container` → micro-label → `.gl-stage` → `.gl-head` with two
`.gl-line` spans → `<canvas class="hero-gl">`.

Headline: **"The same analysis," / "out loud."** with `out loud` wrapped in
`<span class="accent">`.

Below the lede: a **Subscribe on YouTube** button (mirroring the Blog page's *Subscribe
on Substack*) and two live stat chips — subscriber count and video count, filled from
`channel` once the worker responds. If `subsHidden` is true the subscriber chip is
removed rather than showing a zero. Both chips start hidden and appear on data arrival,
so nothing flickers or reserves empty space.

### 4.2 Desktop layout (≥ 900px)

```
                     2fr                                  1fr
┌──────────────────────────────────────┬──────────────────────┐
│ Videos.                              │ Shorts.     ⟨sticky⟩ │
│ ┌────┐ ┌────┐ ┌────┐   16:9          │ ┌───┐ ┌───┐    9:16  │
│ └────┘ └────┘ └────┘                 │ └───┘ └───┘          │
│ ┌────┐ ┌────┐ ┌────┐                 │ ┌───┐ ┌───┐          │
│ └────┘ └────┘ └────┘                 │ ░░░░ fade ░░░░       │
│         ▲ this IS the page scroll    │ ▲ own inner scroll   │
└──────────────────────────────────────┴──────────────────────┘
```

- `.yt-split` is `display:grid; grid-template-columns: 2fr 1fr; align-items:start`.
- `.yt-grid` (long-form) is `repeat(3, 1fr)`, 16:9 thumbnails.
- `.yt-rail` (Shorts) is `position:sticky; top:92px; max-height:calc(100vh - 120px);
  overflow-y:auto`, containing a `repeat(2, 1fr)` grid of 9:16 thumbnails.
  The `92px` is a starting value to be confirmed against the real nav height during the
  browser pass.
- The rail gets a thin accent-tinted scrollbar (`scrollbar-width:thin` +
  `::-webkit-scrollbar` rules) and a `mask-image` fade over its bottom ~48px, so it reads
  as a designed rail rather than a default browser scroll box.

**Rationale for sticky rather than two fixed panes.** Two nested full-height scroll panes
trap the wheel — with the cursor over a pane the page will not move — and remove the
page's own scroll, making the footer awkward to reach. The sticky rail delivers the
independent Shorts scrolling that was asked for while the long-form column remains the
page scroll, so browser scrollbar, footer and scroll restoration all keep working.

### 4.3 Below 900px

The columns stack and a **tab bar appears: Videos / Shorts**, showing one grid at a time.
The tab bar is `display:none` on desktop, where both columns are always visible; the rail
simultaneously drops `position:sticky`, `max-height` and `overflow-y` so it flows
normally.

Column counts by width:

| Width | Long-form | Shorts |
|---|---|---|
| ≥ 900px | 3 per row | 2 per row |
| 520–899px | 2 per row | 3 per row |
| < 520px | 1 per row | 2 per row |

Tab state lives in a class on the split container; the inactive grid is `hidden`. Tabs are
real `<button>`s with `aria-selected`, and the two grids carry `role="tabpanel"`.

### 4.4 Cards

Thumbnail, then title clamped to two lines, then `12K views · 3 months ago`. No duration
badge — explicitly declined.

- The whole card is one `<a target="_blank" rel="noopener">` to
  `https://www.youtube.com/watch?v=<id>` for long-form, `https://www.youtube.com/shorts/<id>`
  for Shorts.
- `<img loading="lazy" decoding="async">` with explicit `width`/`height`, so a hundred
  videos cost nothing until scrolled to and nothing shifts as they load.
- Hover: thumbnail scales ~1.04 under `overflow:hidden`, with a play glyph fading in.
- Cards are deliberately **not** given the `.card` class. `.card` attaches the site-wide
  tilt interaction, which on a hundred tiles would both look wrong and cost scroll
  performance.

## 5. Front-end wiring — `Website/js/main.js`

### 5.1 CONFIG

One new key in the CONFIG block at the top of the file:

```js
youtubeWorkerUrl: "",   // paste your YouTube worker URL after deploying it
```

Blank is a supported state, not an error.

### 5.2 Fetch, shared between page and search

A single memoised promise (`getYouTubeData()`) wraps the one fetch to the worker, so the
video grids and the search overlay never request it twice. Same pattern as
`blogEntriesPromise` at [main.js:438].

### 5.3 Render module

A `DOMContentLoaded` block that returns immediately unless `#yt-long` is present, so the
other nine pages pay nothing. It renders both grids, fills the hero chips, and wires the
tab buttons.

### 5.4 Failure behaviour

If `youtubeWorkerUrl` is blank, the fetch fails, or `ok` is false, the split is replaced
by a single clean panel with a **Watch on YouTube** button pointing at `CONFIG.youtubeUrl`
— the same graceful degradation `substackFallback()` gives the blog list. No console
errors in any of those states.

### 5.5 Search

Video titles become searchable, merged live exactly like blog posts:

- `getVideoEntries()` maps both arrays into search entries of the existing external shape:
  `{ title, type:"video", url:"https://www.youtube.com/…", external:true, keywords, snippet }`.
  `external:true` already routes through `go()` at [main.js:547] to open a new tab, so no
  navigation code changes.
- `snippet` is `12K views · 3 months ago`; `keywords` is the title plus `video`/`short`
  so "shorts" as a query surfaces them.
- **Both** `groupLabels` and `groupOrder` at [main.js:462-463] gain `video` → "Videos".
  A `type` missing from `groupOrder` silently drops the entry — the bug hit during the v5
  pass — so this is a paired edit, never a single one.
- A static entry for the page itself is added to `SEARCH_INDEX`:
  `{ title:"YouTube", type:"page", url:"youtube.html", … }`. Note the index stores
  **relative** names; `go()` prefixes the `/` at navigation time. Do not root-prefix here.
- If the worker is unreachable, `getVideoEntries()` resolves to `[]` and search keeps
  working with everything else.

## 6. Site-wide integration

- **Nav**: a sixth link, YouTube, between Blog and Products, in the `ul.nav-links` of all
  **10** HTML files (9 existing + the new page). `youtube.html` carries
  `aria-current="page"` on its own link. Desktop shows six links from 900px up; below that
  the existing right-side drawer already handles any number.
  **Gotcha:** `posts/india-energy-final.html` is nested and its nav uses `../blog.html`
  style hrefs, so its new link must be `../youtube.html`, not `youtube.html`. All nine
  existing files were confirmed to carry exactly one `.nav-links` block and `?v=7`.
- **Cache-bust**: `?v=7` → `?v=8` on `css/style.css` and `js/main.js` in all 10 files.
- **CSS**: appended to `css/style.css` as a new commented section, following the existing
  file's conventions. Nothing existing is modified.
- **Setup guide**: a short section covering creating the Google Cloud API key, enabling
  YouTube Data API v3, deploying the worker, setting `YT_API_KEY`, and pasting the worker
  URL into `youtubeWorkerUrl`.
- **`_redirects`**: no change needed; `youtube.html` is served directly.

### Explicitly out of scope

- No "latest 3 videos" row on the homepage — considered and declined.
- No in-page lightbox player — declined in favour of opening YouTube in a new tab.
- No duration badges on thumbnails — declined.
- No changes to the payment worker, blog worker, paid-post flow, or any existing page
  beyond the nav link and the cache-bust bump.

## 7. Verification

### 7.1 Worker — Node test harness with mocked `fetch`

Modelled on the existing `test-worker.mjs` from the v5 pass.

1. Duration parsing: `PT1H2M3S`, `PT48S`, `PT3M`, `PT2M59S`, malformed input.
2. Classification boundary: 179s → Short, 180s → long-form, 181s → long-form.
3. Pagination: three pages of 50 IDs are all collected; the 8-page cap holds.
4. Batching: 120 IDs produce exactly 3 `videos.list` calls of ≤50 IDs each.
5. Formatting: view counts across all four bands, singular `1 view`; ago strings across
   all units, singular and plural.
6. `hiddenSubscriberCount: true` produces `subsHidden: true` and no `subs` chip.
7. Missing `YT_API_KEY` → HTTP 503, `ok:false`, and no outbound request attempted.
8. Upstream failure with a stale copy present → stale served, `X-Cache: STALE`.
9. Upstream failure with no cache → `ok:false`, not a thrown exception.
10. CORS headers present on success, failure and `OPTIONS`.
11. Handle form (`@name`) vs channel-ID form (`UC…`) select the right query parameter.

### 7.2 Static checks

- `node --check` on `Payment System/youtube-worker.js` and `Website/js/main.js`.
- Grep the `Website/` folder for `YT_API_KEY` and any `AIza…` string — must not appear.
- Confirm `?v=8` appears in all 10 HTML files and `?v=7` in none.
- Confirm the YouTube nav link count is 6 in all 10 files.

### 7.3 Browser pass (local no-cache server)

At 1280 / 900 / 520 / 375px, with the worker stubbed by a local JSON fixture:

- Sticky rail pins and scrolls internally at 1280; no wheel-trapping on the page.
- Tab bar hidden at 1280, visible and switching correctly at 520 and 375.
- Grid column counts match the table in §4.3 at each breakpoint.
- No horizontal overflow at any width.
- Hero warp activates (`body.gl-active`) as on the other pages.
- Search finds a video by title, groups it under "Videos", and opens a new tab.
- Fallback panel renders correctly with `youtubeWorkerUrl` blank and with a 500ing stub.

### 7.4 Not verifiable here

The real YouTube API cannot be called without the user's key, so the first live fetch —
actual channel resolution, real thumbnails, true Shorts/long split on the real archive —
must be confirmed by the user after deploying the worker.

## 8. User setup steps

1. Google Cloud Console → new project → enable **YouTube Data API v3** → Credentials →
   create an **API key**. Restricting it to the YouTube Data API is recommended.
2. Cloudflare → create a new Worker → paste `youtube-worker.js` → add secret
   `YT_API_KEY` → Deploy.
3. Paste the worker URL into `youtubeWorkerUrl` in `Website/js/main.js`.
4. Drag `Website/` to Netlify.
