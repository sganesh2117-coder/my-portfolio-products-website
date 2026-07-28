# 🚀 SETUP — Your new portfolio website (step by step, for beginners)

*Follow this once and your full portfolio website — About, Work, Blog, Products, Contact — will be live on the internet for **₹0**. Total hands-on time: about **30–40 minutes**. Your existing field-guide landing page and payment system stay exactly as they are — nothing you do here can break them.*

---

## The big picture (read this once)

```
 Your Website folder          Netlify (free)              Two Cloudflare Workers (free)
 ──────────────────    ►      ─────────────────    ►      ──────────────────────────────
 8 pages, fonts, images       Hosts the site at           1) power-guide-pay  (EXISTS —
 on your computer             yourname.netlify.app           don't touch, handles payments)
                                                          2) blog-feed  (NEW — you'll
                                                             create it in Part 1, it pulls
                                                             your Substack posts)
```

Three parts: **(1)** create the small blog worker, **(2)** put the site online, **(3)** test. That's it.

### What's where
- **`Website/`** ← the entire new site. This is the folder you drag to Netlify.
- **`Website/js/main.js`** ← the ⭐ CONFIG block at the top = the ONLY thing you ever edit (your links).
- **`Payment System/blog-worker.js`** ← the new worker code you'll paste into Cloudflare in Part 1.
- Your old **`Landing Page/`** folder and its Netlify site ← leave them alone; they keep selling.

> ⚠️ **Never put `rzp-key.csv` or `rzp-test-key.csv` inside the `Website` folder.** Those are your secret Razorpay keys. They are not in there now — keep it that way. Anything inside `Website/` becomes public on the internet.

---

## PART 1 — Create the blog worker (~10 min)

This makes your Blog page update itself: publish on Substack → it appears on your site automatically.

1. Go to **`dash.cloudflare.com`** and log in (same account you used for the payment worker).
2. In the left menu, click **Workers & Pages** → **Create** → **Create Worker**.
3. Name it **`blog-feed`** (or anything you like) → click **Deploy**. (It deploys a "Hello World" — that's fine.)
4. Click **Edit code**.
5. On your computer, open **`Payment System/blog-worker.js`** in Notepad → **Select All** (Ctrl+A) → **Copy** (Ctrl+C).
6. Back in Cloudflare's editor: **Select All → Paste** (replacing everything) → click **Deploy** (top right).
7. Find your worker's URL — it looks like **`https://blog-feed.YOURNAME.workers.dev`**. Open it in a new browser tab. You should see text starting with `{"ok":true,"posts":[{"title":...`. If you see your post titles in there — it works. ✅
8. **Copy that URL** — you need it in the next part.

---

## PART 2 — Connect your links & put the site online (~15 min)

### Step 2.1 — Fill in your links
1. Open **`Website/js/main.js`** in Notepad (right-click → Open with → Notepad).
2. At the very top is the ⭐ **CONFIG** block. Edit only the text inside the quotes:
   - `blogWorkerUrl` → paste the worker URL from Part 1 (between the quotes).
   - `youtubeUrl`, `patreonUrl`, `twitterUrl` → paste your real profile links (replace the `#`).
   - Everything else (name, email, Substack, LinkedIn, payment worker) is already filled in — check it's correct.
3. **Save** (Ctrl+S) and close.

> ✅ Keep each value **inside its quotes**, keep the **commas**. If the site later looks broken, you probably deleted a quote or comma — reopen, fix, save, re-upload.

### Step 2.2 — Put it online
1. Go to **`app.netlify.com`** and log in (same account as your landing page).
2. Click **Add new site → Deploy manually** (this is the drag-and-drop screen — same as before).
3. Drag the **entire `Website` folder** (the folder itself, not the files inside) onto the drop zone.
4. Wait ~30 seconds. You get a live link like `random-name-12345.netlify.app`. Click it — your site is live! 🎉
5. **Nicer address:** Site configuration → **Change site name** → type something like `ganesh-s` → your address becomes **`ganesh-s.netlify.app`**.

### Step 2.3 — Updating the site later (the routine, forever)
1. Change the files on your computer (or ask Claude Code to — "add a project to my work page", "add my new product", "update my about page").
2. Netlify → your site → **Deploys** tab → drag the `Website` folder onto the drop zone again. Done — live in seconds.

*(Your blog needs no updates at all — new Substack posts appear on the site by themselves, within about 30 minutes of publishing.)*

---

## PART 3 — Test everything (~10 min)

Open your new live link **on your phone** and check:

- [ ] All 6 menu pages open (About, Work, Blog, Products, Contact, and the logo → Home)
- [ ] **Blog page** shows your real Substack posts; tapping one opens the post on Substack
- [ ] **Contact page** links actually open your LinkedIn / Substack / X / YouTube / Patreon
- [ ] Products → **field guide page** → tap **Get the Guide · ₹249** → the Razorpay payment window opens (you can close it without paying — that alone proves the whole payment chain works, because it uses your existing, already-tested worker)
- [ ] Optional full test: pay ₹249 to yourself with UPI, confirm the download link appears, then refund yourself in the Razorpay dashboard

**Done. Your portfolio is live.** Share `ganesh-s.netlify.app` on LinkedIn, in your resume header, everywhere.

---

## 🛟 Troubleshooting

- **Blog page says "All essays live on Substack" instead of showing posts.** → `blogWorkerUrl` in `main.js` is empty or has a typo. Check Part 1 step 7 URL works in your browser, paste it exactly (with `https://`, no spaces), save, re-drag the folder.
- **A social link goes nowhere.** → Its URL in CONFIG is still `#`. Paste the real link.
- **Buy button says "could not start the payment".** → Your payment worker may be paused or the URL changed. Open `https://power-guide-pay.winxyz.workers.dev` in a browser — it should say "…worker is running ✅".
- **Site looks broken after an edit.** → Almost always a deleted quote/comma in `main.js` CONFIG. Compare with this guide's Step 2.1.
- **Fonts look plain/wrong.** → You probably dragged the files instead of the whole folder. Drag the entire `Website` folder so `fonts/`, `css/`, `js/`, `assets/` all come along.

---

## 🌐 March 2027 — moving to your own domain (when you're ready)

Budget ~₹700–1,000/year. Nothing on the site needs to change.

1. Buy a domain (e.g. `ganeshs.in`) from Namecheap / GoDaddy / Cloudflare.
2. Netlify → your site → **Domain management** → **Add a domain** → type your domain and follow the prompts (it tells you exactly which 2 DNS records to set at your registrar).
3. Wait for it to verify (minutes to a few hours). Netlify gives you free HTTPS automatically.
4. Your site is now `ganeshs.in`, and the old `.netlify.app` address keeps working and redirecting.
5. Optional at that point: also point the old field-guide landing page to a subdomain like `guide.ganeshs.in`, or retire it and update your Substack links to `ganeshs.in/field-guide.html`.

---

## What runs where (for your reference)

| Piece | Where it lives | Cost | You touch it? |
|---|---|---|---|
| Portfolio website (`Website/`) | Netlify (new site) | ₹0 | Re-drag folder to update |
| Old field-guide landing page | Netlify (existing site) | ₹0 | Leave as is |
| Payment worker `power-guide-pay` | Cloudflare Workers | ₹0 | Never |
| Blog worker `blog-feed` | Cloudflare Workers | ₹0 | Never (after Part 1) |
| Download files | Your Google Drive | ₹0 | Never |
| Blog content | Substack | ₹0 | Just keep writing |
| YouTube worker `youtube-feed` | Cloudflare Workers | ₹0 | Never (after setup below) |

---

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

- The video list is cached for up to 6 hours, so a video posted this morning
  may take a few hours to show up on the site. It can also refresh sooner than
  that — whenever Cloudflare happens to restart the worker in the background,
  which is out of your control but harmless. That is deliberate — it keeps the
  page instant instead of calling YouTube on every visit.
- Anything **under 3 minutes** is filed as a Short, anything over as a video.
- The API allowance is 10,000 units a day. This uses roughly 17 per refresh —
  under 0.1%. You will never hit the limit.

---

*Educational product; not investment advice. Verify all data independently.*
