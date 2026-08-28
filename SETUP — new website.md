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
- **Download button on the free deck doesn't work.** → Check these in order: (1) is `shopWorkerUrl` in `main.js` actually filled in, not blank? (2) does the worker's own URL, opened directly in a browser, return `{"ok":true}`? If not, redeploy it. (3) In the worker's Settings → Bindings, are the D1 and R2 bindings named **exactly** `DB` and `FILES`? A typo'd binding name is the most common cause — the worker's code looks up those exact names and fails silently otherwise.
- **Emails aren't arriving.** → Check `EMAIL_ENABLED` is set to `true` (not the text `false` or left blank) and that `BREVO_API_KEY` is set. If both are right, check your spam folder, then confirm your domain shows as verified in Brevo — unverified domains get silently rejected by most inboxes.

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
| Shop worker `shop-worker` | Cloudflare Workers | ₹0 | Never (after setup below) |
| Shop database | Cloudflare D1 (`iamgani-shop`) | ₹0 | Never |
| Shop files | Cloudflare R2 (`iamgani-files`) | ₹0 (free tier) | Only to add new products |
| Shop emails | Brevo (free tier, 300/day) | ₹0 | Never (after setup below) |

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

## The shop (free pitch deck, checkout, purchase library)

This is the piece that lets visitors download the free pitch deck by leaving
their email, buy paid products, and look up past purchases without a
password. It's a FOURTH Cloudflare Worker — deploying it cannot touch your
payment worker, blog worker, or YouTube worker.

**Already done ✅** (from earlier work on this site, nothing to redo):
- Domain `iamgani.com` bought and its DNS pointed at Netlify.
- R2 bucket `iamgani-files` created, with the pitch-deck PDF already uploaded.
- D1 database `iamgani-shop` created (it's just empty right now — no tables
  yet, that's the next step).

**1. Run the database setup (~2 min)**

1. Cloudflare dashboard → **Workers & Pages** → **D1 SQL Database** → click
   **`iamgani-shop`**.
2. Look for a **Console** or **Query** tab (Cloudflare occasionally moves
   this around — it's wherever the database lets you paste and run SQL).
3. On your computer, open **`Payment System/schema.sql`** in Notepad →
   Select All → Copy.
4. Paste it into the console → click **Run** (or **Execute**).
5. You should see it create two tables with no errors. ✅ (If you want to
   double check, most D1 consoles have a **Tables** tab — you should now see
   `customers` and `orders` listed.)

**2. Deploy the worker (~5 min)**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Create
   Worker**. Name it **`shop-worker`** (or anything you like) → **Deploy**.
   This is a FOURTH worker — it does not touch your payment, blog, or
   YouTube workers.
2. Click **Edit code**. Delete whatever is there and paste the whole of
   **`Payment System/shop-worker.js`**. Click **Deploy**.
3. Go to **Settings → Bindings** (some dashboards call this **Settings →
   Variables and Bindings**, or put it under a separate **Bindings** tab —
   look for wherever the worker connects to your D1 database and R2
   bucket). Add:
   - A **D1 database binding** — variable name **exactly `DB`** → pointing
     at **`iamgani-shop`**.
   - An **R2 bucket binding** — variable name **exactly `FILES`** →
     pointing at **`iamgani-files`**.

   ⚠️ These two names must be typed **exactly** as `DB` and `FILES` (capital
   letters, no extra spaces) — the worker's code looks them up by that exact
   name, and a typo here is the single most common reason the shop breaks.

**3. Set the secrets (~5 min)**

Same place as the YouTube key: **Settings → Variables and Secrets**. Add
each of these:

- `RAZORPAY_KEY_ID` — **Secret.** Your Razorpay public key (same account as
  your existing payment worker).
- `RAZORPAY_KEY_SECRET` — **Secret.** Your Razorpay signing key. Never share
  this.
- `RAZORPAY_WEBHOOK_SECRET` — **Secret.** You'll get this value in step 5
  below (Razorpay webhook) — you can leave it blank for now and come back.
- `BREVO_API_KEY` — **Secret.** Your email-sending API key. You'll get this
  in step 4 (Brevo) — leave it blank until then.
- `EMAIL_ENABLED` — **plain variable**, set to `false` for now. This is the
  on/off switch for actually sending email; everything else (downloads,
  payments, the library) works fully either way. Flip it to `true` only
  once Brevo is verified (step 4).
- `SITE_URL` — **plain variable.** Your site's address, e.g.
  `https://iamgani.com`.
- `ALLOWED_ORIGIN` — **plain variable.** Your site's address again (same
  value as `SITE_URL`). This just tells the worker which website is allowed
  to call it.

⚠️ **Never paste a real key value into chat, notes, or any file in this
repo — only into Cloudflare's Secret fields directly**, exactly like you
did for the YouTube API key.

**4. Brevo (email) setup (~10 min)**

Brevo is the service that actually sends your download-link and receipt
emails. Its free tier sends up to 300 emails a day — plenty for this stage,
same idea as the YouTube API's daily allowance.

1. Sign up free at **`brevo.com`**.
2. In Brevo, go to **Senders, Domains & Dedicated IPs → Domains → Add a
   domain** → type `iamgani.com` → follow its steps.
3. Brevo will show you a few DNS records (DKIM, DMARC). Add each one at
   Cloudflare → DNS, the same way you added your domain's records earlier —
   set them to **DNS only** (grey cloud), not proxied.
4. Wait for Brevo to show the domain as verified (usually minutes to a few
   hours).
5. Brevo → **SMTP & API** → copy your **API key**.
6. Back in Cloudflare, paste that key into the worker's `BREVO_API_KEY`
   secret (step 3 above), then change `EMAIL_ENABLED` to `true`, and click
   **Deploy** again so the change takes effect.

**5. Razorpay webhook (~3 min)**

This is what saves a sale even if the buyer's browser closes right after
paying.

1. Razorpay dashboard → **Settings → Webhooks → Add New Webhook**.
2. **Webhook URL:** your shop-worker's URL with `/webhook` on the end, e.g.
   `https://shop-worker.yourname.workers.dev/webhook`.
3. **Active events:** tick **`payment.captured`**.
4. Save. Razorpay now shows you a **Webhook Secret** — copy it.
5. Paste that value into the worker's `RAZORPAY_WEBHOOK_SECRET` secret
   (step 3 above) and **Deploy** again.

**6. Connect it to the site**

Open `Website/js/main.js` and paste the worker's URL into the CONFIG block
at the top:

```js
  shopWorkerUrl:    "https://shop-worker.yourname.workers.dev",
```

Then drag `Website/` to Netlify as usual.

**7. Checking it worked**

1. Open the worker's URL directly in a browser — you should see
   `{"ok":true}`. That confirms it deployed and both bindings loaded.
2. Go to `pitch-deck.html` on your live site and submit the email form for
   real. A download should start immediately (this works even before Brevo
   is set up — the download link doesn't depend on email).
3. Once Brevo is verified and `EMAIL_ENABLED` is `true`, submit the form
   again and confirm the email actually lands in your inbox (check spam the
   first time).

**8. Optional / advanced: route it through `api.iamgani.com`**

Instead of the default `workers.dev` address, you can point a subdomain
like `api.iamgani.com` at your workers (Cloudflare dashboard → Workers &
Pages → your worker → **Settings → Domains & Routes → Add**). This is
purely cosmetic for the shop worker, but it also fixes a small, known
inefficiency on your existing blog and YouTube workers: Cloudflare's edge
cache (the `caches.default` API they use to avoid refetching Substack/
YouTube on every visit) is a documented no-op on `*.workers.dev` addresses —
it only actually caches anything on a custom domain. Nothing breaks either
way; it's just slightly less efficient until you do this. Treat this as
optional cleanup, not something blocking the shop from working.

---

*Educational product; not investment advice. Verify all data independently.*

---

## Adding the TTL dossier and the Master Investment Checklist (Aug 2026)

Two new products went live, and every paid product moved off the old
`worker.js` onto `shop-worker.js`. That migration is the important part: until
now a paid buyer was never asked for an email, so if their tab closed between
paying and the download appearing, **the sale left no record and they had to be
sent the file by hand.** That is fixed — checkout now asks for an email up
front, records the order, and emails the download link.

### Step 1 — Build the product files

```bash
python tools/build-products.py
```

This rebuilds the products as `.zip` instead of `.rar` (Mac and phones cannot
open `.rar` without extra software) and prints where it put them. It also
writes the buyer's how-to guide into the AI-skill bundle.

### Step 2 — Upload to R2

In the Cloudflare dashboard → R2 → bucket **`iamgani-files`**, upload these
five objects. **The names must match exactly** — the worker looks them up by
name, and a typo means a dead download link in someone's receipt email:

| File | Where it comes from |
|---|---|
| `TTL-Dossier-Preview.pdf` | built by the script |
| `TTL-Full-Report-Kit.zip` | built by the script |
| `Master-Investment-Checklist.zip` | built by the script |
| `Master-Investment-Checklist-AI.zip` | built by the script |
| `IES-Power-Field-Guide.pdf` | the Field Guide PDF — upload your own copy |

`IES_Power_Pitch_Deck.pdf` is already there from the last round.

### Step 3 — Redeploy the shop worker

Cloudflare → Workers → `shop-worker` → Quick edit → paste the new
`Payment System/shop-worker.js` → Save and deploy.

**No new bindings, secrets or variables are needed.** `DB`, `FILES`, the
Razorpay keys, Brevo and `EMAIL_ENABLED` are all already set.

### Step 4 — Redeploy the site

Drag the `Website` folder onto Netlify as usual.

### Step 5 — Test it with real money

Buy one product yourself and check three things:

1. The download link appears on screen **and** arrives by email.
2. The `.zip` opens cleanly.
3. Then buy again and **close the tab the instant payment completes.** The
   email must still arrive. That is the whole point of this change — if it
   doesn't, the Razorpay webhook is not reaching the worker, so check
   Razorpay → Webhooks and confirm the URL still points at `<worker>/webhook`.

### Step 6 — Redeploy the BLOG worker (new — needed for the three Blog tabs)

Cloudflare → Workers → your blog worker (`blog-feed`) → Quick edit → paste the
new `Payment System/blog-worker.js` → Save and deploy.

No new variables. Until you do this, the three buttons on the Blog page all
show the same publication, because the old worker ignores the `?pub=`
parameter the page now sends.

Then open the Blog page and click all three tabs: **Ganesh S**, **Listings
Tracker** and **Notes**. Each must show different posts.

### Notes

- **Bundles.** Four fixed bundles now exist, priced in `shop-worker.js` and
  *derived* (10% off the sum of the parts, rounded down) — never typed by hand.
  If you change a single product's price, the bundle prices follow
  automatically, **but** you must then update the matching `BUNDLES` list near
  the top of `Website/js/main.js`, which is what the popup and the Products page
  display. The worker is what actually charges; the site only advertises.
  Nothing new to upload — a bundle just delivers files that are already in R2.
- **"Field Guide — Complete Edition"** is the old ₹499 "Complete Investor
  Bundle", renamed only in the wording. It is the Field Guide plus its source
  dataset, not one of the new multi-product bundles, and having two things
  called "Bundle" on one page was confusing. Its product id is still `bundle`,
  so live orders and Razorpay records are unaffected. It stays on its Google
  Drive link (it is ~2 GB; no reason to move that into R2) and still needs
  `DOWNLOAD_URL_BUNDLE` set on `shop-worker` — copy the value from the old
  `worker.js`.
- **The paid blog post** still runs on the old `worker.js`. Its unlock page has
  its own paywall design that the shared checkout doesn't reproduce yet.
- **Leave `worker.js` deployed** for a couple of weeks as a rollback path. It
  still serves `/pricing` (which the ₹/$ price swap reads) and the paid post.

### Regenerating the product images

The 3D covers and the promo panels are generated, not hand-drawn:

```bash
python tools/build-images.py
```

It renders them in headless Edge against the site's own stylesheet and fonts,
so they always match the live design. Edit the copy inside
`tools/build-images.py` and re-run to change a panel.
