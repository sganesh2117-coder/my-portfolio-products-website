# How to sell your Field Guide — a plain-English setup guide

You don't need a website, a domain, or any coding. This whole thing is **free to set up** and you only pay a small cut (~5–10%) **per sale**. Total time: about **1–2 hours** spread over a few days (some waiting for account approval).

Here's the machine you're building:

```
   Your Substack post  ──►  Your landing page (free)  ──►  Buyer pays (₹, UPI/card)  ──►  Buyer auto-gets the download
        (a link)            (drag-and-drop to host)         (Instamojo / Payhip)          (link on screen + email)
```

Everything I built for you lives in this **`Store`** folder:
- **`Landing Page/`** — the website (drag this whole folder to a free host).
- **`Files to Sell (upload these)/`** — the two ZIP files buyers download (₹249 book, ₹349 bundle).
- **This guide.**

Do the 4 steps below **in order**.

---

## STEP 1 — Set up where buyers pay & get the file (~30–45 min)

You need one account that does **three jobs at once**: takes the money in ₹, hosts your ZIP, and automatically gives the buyer the download after they pay. Two good choices:

### ✅ Option A — Instamojo (fastest; recommended to launch this week)
Best if you want to go live in a day. An individual can sign up with just **PAN + bank account** — no company needed.

1. Go to **instamojo.com** → **Sign Up** (email/phone + password). You can start selling immediately on a free Trial (collect up to ₹9,999/month before full KYC).
2. Add your **bank account** (a personal savings account is fine) and **PAN**. Tick "I don't have a GSTIN" if you aren't GST-registered (you only need GST after ~₹20 lakh/year in sales).
3. Click **Add Product → Digital Product** (the *file* type — **not** a plain "payment link"; only the digital-product type auto-delivers the file).
4. **Product 1 — Book only:** Name it "The Indian Power Sector — Field Guide". Price **₹249**. Upload the file **`Files to Sell/Field Guide (Book only) — Rs 249.zip`**. Save → copy the link (looks like `imojo.in/xxxx`).
5. **Product 2 — Complete Bundle:** repeat. Price **₹349**. Upload **`Complete Investor Bundle — Rs 349.zip`**. Save → copy that link.
6. Confirm "email the buyer a download link automatically" is ON.

> ⚠️ **The 2 GB bundle:** Instamojo allows big files but is happiest under ~1 GB. **Upload it and do a test download.** If the 2 GB is slow/flaky, do this instead: put the bundle ZIP on **Google Drive**, get a share link, and in Instamojo make the delivered content **that link** (or switch the bundle to Option B below). The small ₹249 book will always work fine.

**Fee:** ~5% + ₹3 per sale (about ₹28 on a ₹499 sale, less on ₹249/₹349), no monthly cost. Money settles to your bank automatically.

### ✅ Option B — Payhip + Razorpay (better for the 2 GB file + anti-piracy)
Choose this if you want the sturdiest big-file delivery **and** automatic **per-buyer watermarking** (it stamps each buyer's email on every PDF page — the best cheap deterrent against people re-sharing your book).

1. Open a **Razorpay** account (razorpay.com) and finish KYC (personal PAN/Aadhaar + bank). Approval takes ~2–7 working days — start this first if you go this route.
2. Sign up free at **payhip.com**. In **Settings → Payment**, connect your Razorpay account and set currency to **INR** (buyers then pay by **UPI**/card and the money lands directly in your Indian bank).
3. Create two products (₹249 and ₹349), upload the two ZIPs (Payhip handles up to 5 GB per file — the 2 GB bundle is fine).
4. In each product's **protection settings**, turn on **PDF stamping** (free) to watermark every page with the buyer's email.
5. Copy the two product links.

**Fee:** Payhip 5% (free plan) **plus** Razorpay ~2% = ~7% per sale. No monthly cost.

**My recommendation:** launch on **Instamojo** now (Option A). If the 2 GB bundle gives you trouble or you start seeing piracy, move the bundle (or everything) to **Payhip + Razorpay** later — the landing page doesn't care which you use.

---

## STEP 2 — Put your two links into the landing page (~5 min)

1. Open **`Store/Landing Page/index.html`** in **Notepad** (right-click → Open with → Notepad) or any text editor.
2. Near the bottom you'll see a block that starts with `const CONFIG = {`. Edit only these lines:
   ```
   brandTagline: "By Your Name",                    // your name / publication
   buyBookUrl:   "PASTE YOUR ₹249 LINK HERE",
   buyBundleUrl: "PASTE YOUR ₹349 LINK HERE",
   substackUrl:  "https://YOURNAME.substack.com",   // your newsletter
   contactEmail: "you@example.com"                  // for refunds/support
   ```
3. Paste the two product links from Step 1 into `buyBookUrl` and `buyBundleUrl`. Add your name, Substack URL and email. **Save.** (Don't touch anything else.)

> The prices, copy and design are already set. To change a price or word later, edit the text and re-upload the folder (Step 3).

---

## STEP 3 — Publish the landing page for free (~10 min)

You'll get a free web address like `yourguide.netlify.app`. **No domain needed.**

### Easiest — Netlify Drop
1. Go to **app.netlify.com/drop**.
2. **Drag the whole `Landing Page` folder** onto the box. Wait ~30 seconds — it goes live and shows you a link ending in `.netlify.app`.
3. Click **Sign up** (free, Google/email) and **claim the site** so it stays online permanently.
4. (Optional) In **Site settings → Change site name**, rename it to something like `power-field-guide.netlify.app`.
5. To update later: make your edits, then drag the folder onto the site's **Deploys** tab again.

### Alternative — Cloudflare Pages (unlimited bandwidth, good if you expect lots of traffic)
dash.cloudflare.com → **Workers & Pages → Create → Pages → Upload assets** → name it → drag the folder → **Deploy**. Live at `yourname.pages.dev`.

**Test it:** open your new link on your phone. Everything should look right; the two "Buy" buttons should open your Instamojo/Payhip checkout.

---

## STEP 4 — Test the full flow, then launch (~15 min)

1. On your live page, click **Buy** and actually **purchase your own book** (use a real ₹249 payment via UPI). Confirm: payment works → you get the **download link on screen + by email** → the file opens.
2. **Refund yourself** from the Instamojo/Payhip dashboard (so it's free to test).
3. Confirm the money appeared in your dashboard/bank.
4. **Plug it into Substack:** in each of your 5–6 power-sector posts, add a short call-out with a button/link, e.g.:
   > 📘 *Want the whole picture? I've compiled everything into a 419-page field guide — [get it here →](YOUR_LANDING_PAGE_LINK).*
   Also add the link to your Substack **About** page and pin a launch post.

That's it — you're live.

---

## A few things worth knowing

- **"Can I stop people sharing the file?"** Honestly, not 100% — any downloadable file *can* be re-shared. But you can make it not worth the effort: buyers only get the link **after paying**, and if you use **Payhip/Gumroad watermarking** (or the tiny Python script I can write you), **each buyer's email is stamped on every page** — so a leaked copy points straight back to them. Price fairly, add the "licensed to the purchaser" line (already in the READ ME inside your ZIPs), and treat a little leakage as normal.
- **Why the 2 GB bundle is a separate, higher tier:** most buyers just want the book (small, fast). The 2 GB is almost all the 162 company-filing PDFs — a bonus for serious buyers, delivered as the ₹349 tier so mobile buyers of the ₹249 book never have to download it.
- **GST:** you don't need it to start. It only becomes mandatory once your sales cross ~₹20 lakh/year. (The gateway adds 18% GST on *its own fee*, not on your price.)
- **Refunds:** the page promises a 7-day money-back guarantee. Digital refund rates are tiny (~0.5%) and offering it *increases* sales. Just refund from your dashboard if someone asks.
- **This page is reusable.** For your next field guide, copy the `Landing Page` folder, swap the cover image + sample images in `assets/`, change the text and the two links, and re-publish. Same design, new product.
- **Pricing:** ₹249/₹349 is friendly for a first launch and your warm Substack list. Once you have reviews, you could comfortably raise it — a 419-page primary-research guide can support ₹499–₹999. Your call.

## What it costs you
- **Setup:** ₹0. Hosting: ₹0. Landing page: ₹0.
- **Per sale:** ~5% (Instamojo) to ~7% (Payhip+Razorpay). On a ₹349 sale that's roughly ₹18–25. You keep the rest.

## Want me to go further?
I can also: write the **exact Substack promo blurb** for each of your 6 posts, build the **automatic per-buyer watermarking** script, design a nicer **book-cover 3D mockup** image, or set up the **fully-automated Cloudflare R2 + expiring-link** delivery if you outgrow Instamojo. Just ask.
```
```
*Educational product; not investment advice. Verify all data independently.*
