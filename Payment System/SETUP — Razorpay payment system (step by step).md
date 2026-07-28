# 💳 Your own Razorpay payment system — step by step

*This replaces Instamojo. You take payments **directly through Razorpay**, and the download link is released **only after Razorpay cryptographically confirms the payment**. No marketplace, no middleman taking a cut of your file, no Instamojo. It's still **free** to run.*

> Follow **PART A → F** here for payments. Then use the **other guide** (`SETUP GUIDE — step by step for beginners.md`) **Part 3** to put the page online and **Part 5** to promote it. You can build and fully test all of this **today** using Razorpay's free "Test Mode" — real money only starts once you flip to Live Mode.

---

## How it works (and why the link is safe)

```
 Buyer clicks "Buy"  ─►  Your page asks your Worker to create a Razorpay ORDER (fixed price)
                     ─►  Razorpay's secure popup opens; buyer pays by UPI/card
                     ─►  Razorpay sends back a signed receipt (a cryptographic signature)
                     ─►  Your page sends that receipt to your Worker
                     ─►  Your Worker checks the signature with your SECRET key
                     ─►  ✅ Only if it's genuine does the Worker return the download link
                     ─►  Your page pops up "Payment successful!" with the Download button
```

**Why the download can't leak:** the link lives **only inside your Worker** (never in the web page). The Worker hands it over **only** after it verifies Razorpay's signature with your secret key. There is no way to see the link without a real, completed payment. *(The one honest limit: once a buyer has downloaded the file, they could re-share the file itself — no system prevents that without heavy DRM. This stops the link leaking, which is what you asked for.)*

## What you need
- A **Razorpay account** (free; PAN + bank; full KYC takes 2–7 days but **Test Mode works instantly**).
- A free **Cloudflare account** (this hosts your little "Worker" backend for ₹0).
- A place to store your 2 files — **Google Drive** (easiest) or Dropbox.
- The two files, already made for you, in `Store/Files to Sell (upload these)/`.
- About **30–40 minutes**.

You'll set up 5 things: **① Razorpay ② your file links ③ the Worker ④ its 4 settings ⑤ paste one URL into your page.**

---

## PART A — Razorpay account + API keys (~10 min)

1. Go to **`razorpay.com`** → **Sign Up**. Use your email; verify OTP.
2. Enter basic business details. Choose **"Individual / Proprietorship"** if it asks — an individual can register with **PAN + bank account**. (You can start in Test Mode before KYC is fully approved.)
3. In the dashboard, look at the top for a **Test Mode / Live Mode** toggle. Leave it on **Test Mode** for now.
4. Go to **Settings → API Keys** (sometimes under "Account & Settings"). Click **Generate Test Key**.
5. It shows a **Key Id** (starts with `rzp_test_…`) and a **Key Secret**. **Copy both** into a notes file and label them **"TEST keys"**. ⚠️ The secret is shown only once — copy it now.
6. *(Later, for real money:)* switch to **Live Mode**, finish KYC, and **Generate Live Key** (`rzp_live_…`). You'll swap these in at PART G.

---

## PART B — Put your 2 files online & get their links (~10 min)

You'll host the files and get a **shareable link** for each. Your Worker keeps these links secret.

### The small book (48 MB) — Google Drive is perfect
1. Go to **`drive.google.com`** → **New → File upload** → choose
   `Store/Files to Sell (upload these)/Field Guide (Book only) — Rs 249.zip`.
2. When it's uploaded, **right-click it → Share → Change to "Anyone with the link"** → **Copy link**.
3. That link looks like `https://drive.google.com/file/d/FILE_ID/view?...`. For a cleaner *direct download*, take the **FILE_ID** (the long code between `/d/` and `/view`) and build this link instead:
   `https://drive.google.com/uc?export=download&id=FILE_ID`
   Save it labelled **"BOOK LINK"**. *(Either link works; the `uc?export=download` one starts the download immediately.)*

### The big bundle (2.3 GB) — use the normal Drive share link
1. Upload `Complete Investor Bundle — Rs 349.zip` to Google Drive the same way (this upload takes a while — leave it running).
2. Set it to **"Anyone with the link" → Copy link**. Use the **plain** `…/view` link this time (the `uc?export=download` trick is unreliable for very large files). The buyer lands on a Drive page and clicks download. Save it labelled **"BUNDLE LINK"**.
3. *(Optional, if the bundle ever sells a lot:)* Google Drive throttles very popular large files. If that happens, move just the bundle to **Cloudflare R2** (free storage, no download limits) — ask me and I'll walk you through it.

---

## PART C — Create your Cloudflare Worker (~8 min, all in the browser)

1. Go to **`dash.cloudflare.com`** → sign up (free, no card).
2. In the left menu click **Workers & Pages** → **Create** → **Create Worker** (or the "Hello World" starter). Give it a name like **`power-guide-pay`** — this becomes your address `power-guide-pay.<something>.workers.dev`.
3. Click **Deploy** (it deploys a default "Hello World" — that's fine).
4. Now click **Edit code** (or **</> Edit code**). You'll see a code editor with some sample code.
5. **Delete everything** in that editor, then **open the file `Store/Payment System/worker.js`**, copy ALL of it, and **paste it in**.
6. Click **Deploy** (top-right / "Save and Deploy").
7. Click your Worker's URL (the `…workers.dev` link) — you should see **"Power Field Guide payment worker is running. ✅"**. That means it's live. Copy that URL and label it **"WORKER URL"**.

---

## PART D — Set the Worker's 4 settings (Variables) (~5 min)

Your Worker needs your keys and links, stored safely (never in the web page).

1. In your Worker, go to **Settings → Variables and Secrets** (older UI: **Settings → Variables → Environment Variables**).
2. **Add these four** (click "Add variable" for each). For the two Razorpay ones, choose **"Encrypt" / Secret** if offered:

   | Variable name | Value to paste |
   |---|---|
   | `RAZORPAY_KEY_ID` | your Test **Key Id** (`rzp_test_…`) |
   | `RAZORPAY_KEY_SECRET` | your Test **Key Secret** (mark as Secret) |
   | `DOWNLOAD_URL_BOOK` | your **BOOK LINK** from PART B |
   | `DOWNLOAD_URL_BUNDLE` | your **BUNDLE LINK** from PART B |

3. *(Optional but nice)* add `ALLOWED_ORIGIN` = your landing-page URL (e.g. `https://yourguide.netlify.app`) to lock the Worker to your site. Skip it for now if you don't have the URL yet.
4. Click **Save / Deploy** so the variables take effect.

> ✅ The names must match **exactly** (all capitals, underscores). A typo here is the #1 cause of "it didn't work".

---

## PART E — Connect it to your landing page (~3 min)

1. Open `Store/Landing Page/index.html` in **Notepad**.
2. Press **Ctrl+End**, find the **`const CONFIG = {`** block, and edit these lines:
   ```
   workerUrl:    "PASTE YOUR WORKER URL HERE",   // e.g. https://power-guide-pay.xyz.workers.dev
   brandTagline: "By Your Name",
   substackUrl:  "https://yourname.substack.com",
   contactEmail: "you@example.com"
   ```
   Paste your **WORKER URL** into `workerUrl` (keep the quotes; no trailing slash needed).
3. **Save.** Then re-publish the page (drag the `Landing Page` folder to Netlify again — see the other guide, Part 3).

That's the whole wiring done. 🎉

---

## PART F — Test it (with fake money) before going live (~5 min)

Because you're still in **Test Mode**, you can run the entire flow with a **test card** — no real money moves.
1. Open your live landing page, click **Get the Guide (₹249)**. The Razorpay popup should open.
2. Choose **Card** and use Razorpay's **test card**: number `4111 1111 1111 1111`, any future expiry (e.g. `12/30`), any CVV (e.g. `123`), any name. (Razorpay also has test UPI `success@razorpay`.)
3. Complete the "payment". You should see your **"Payment successful!"** pop-up with a working **Download now** button.
4. Click it — confirm the file downloads. **If this works, your system is correct.** ✅

> If the popup doesn't open or you get an error, jump to Troubleshooting below.

---

## PART G — Go live (real payments) (~2 min, after KYC)

1. Finish your Razorpay **KYC** (upload PAN + bank proof in the Razorpay dashboard). Approval is usually 2–7 working days.
2. Switch the Razorpay dashboard to **Live Mode** and **Generate Live API Keys** (`rzp_live_…`).
3. In your Cloudflare Worker → **Variables**, replace `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` with the **Live** ones. **Save/Deploy.**
4. Do one small **real** test purchase yourself (₹249 via UPI), confirm the download, then refund it from the Razorpay dashboard.
5. You're live. Money settles to your bank on Razorpay's cycle (usually T+2).

---

## 🛟 Troubleshooting

- **"Almost there! Paste your Worker URL…" alert when I click Buy.** → You haven't put the Worker URL into `CONFIG.workerUrl` in `index.html` (PART E), or you left the `PASTE…` text.
- **Razorpay popup doesn't open / "Could not start payment".** → Check the Worker is deployed (open its URL — it should say "running ✅"), and that `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` variables are set with **no extra spaces**. Re-deploy after adding variables.
- **Payment works but no download / "verification failed".** → Almost always a wrong `RAZORPAY_KEY_SECRET` (the signature check uses it). Re-copy the secret exactly and re-deploy. Also confirm `DOWNLOAD_URL_BOOK` / `DOWNLOAD_URL_BUNDLE` are set.
- **Download opens a Google Drive page instead of downloading.** → That's fine for the big bundle. For the book, use the `uc?export=download&id=FILE_ID` form (PART B).
- **"Sign-up / KYC" blocks Live payments.** → Use Test Mode to build and demo everything now; flip to Live once KYC clears.
- **Blocked by CORS in the browser console.** → If you set `ALLOWED_ORIGIN`, make sure it exactly matches your site URL (https, no trailing slash). Or remove that variable to allow all.

## 🔒 Security summary (what you can tell buyers)
- The download link is **never** in the web page's code.
- It is released **only** after your server verifies Razorpay's cryptographic signature with your secret key — i.e. only after a **real, completed payment**.
- Prices are fixed on the server, so no one can pay a lower amount.
- *(Optional next level:)* one-time, auto-expiring links + per-buyer PDF watermarking — ask me when you want them.

## 💰 Costs
- Cloudflare Worker: **free** (100,000 requests/day free — you'll use a tiny fraction).
- Google Drive: **free** (15 GB).
- Razorpay: **no setup/monthly fee**; ~**2%** per transaction (UPI can be lower). On a ₹349 sale that's ~₹7. **You keep ~98%** — much better than a marketplace's 5–10%.

## ✅ Checklist
- [ ] Razorpay account made; **Test** Key Id + Secret copied
- [ ] Both files on Google Drive; BOOK LINK + BUNDLE LINK copied
- [ ] Cloudflare Worker created, `worker.js` pasted, deployed (URL shows "running ✅")
- [ ] 4 Variables set exactly (KEY_ID, KEY_SECRET, DOWNLOAD_URL_BOOK, DOWNLOAD_URL_BUNDLE) + deployed
- [ ] Worker URL pasted into `index.html` CONFIG; page re-uploaded to Netlify
- [ ] Test-mode purchase works → "Payment successful!" → file downloads
- [ ] (When KYC done) swapped in **Live** keys; did one real ₹249 test + refund
- [ ] Promoted on Substack (other guide, Part 5)

*Educational product; not investment advice.*
