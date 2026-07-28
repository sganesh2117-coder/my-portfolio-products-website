# 🚀 SETUP GUIDE — Step by step, for complete beginners

*Follow this and you'll be selling your Field Guide online, taking UPI/card payments, with buyers getting the download automatically — for **₹0 in setup cost**. No website, no domain, no coding. Total hands-on time: about **1–2 hours**, plus a few days of waiting for one account to verify.*

> This is the **detailed** guide. (There's a shorter summary in `HOW TO SELL THIS — Setup Guide.md` — you can ignore it and just follow this one.)

---

## First, the big picture (read this once)

Here's the whole machine you're about to build:

```
 Your Substack post          Your landing page             A seller account            The buyer
 ──────────────────    ►     ─────────────────      ►      ────────────────     ►      ─────────
 A promo image + a           A nice web page you          Takes the money in ₹        Gets the download
 "Get the guide" link        publish for FREE             (UPI/card) AND hosts        link on screen +
 (you already have           (drag-and-drop, no           your file AND emails        by email — instantly,
 the copy + image)           domain needed)               the download after pay      automatically
```

You only need **three things** set up: (1) a seller account, (2) your landing page online, (3) the two links connecting them. That's it.

### What you need before you start
- Your **PAN card** number
- A **bank account** in your name (a normal personal savings account is fine)
- Your **phone** (for UPI + OTPs) and a **laptop/PC**
- About **1 hour** of focused time
- *(Optional, only if you go the Payhip route later: a Razorpay account, which takes 2–7 days to verify — start that early if you want it.)*

### Where your files are (the `Store` folder)
Everything I made is in the **`Store`** folder inside your project:
- **`Landing Page/`** ← the website (you'll publish this whole folder)
- **`Files to Sell (upload these)/`** ← the two ZIPs buyers download:
  - `Field Guide (Book only) — Rs 249.zip` (48 MB)
  - `Complete Investor Bundle — Rs 349.zip` (2.3 GB)
- **`Promo Images/`** ← the graphics for your Substack post
- **`Substack Promo Copy.md`** ← the words for your Substack post
- **This guide.**

---

## PART 1 — Set up where buyers pay & get the file (~30 min)

You need ONE account that takes the money **and** hands over the file automatically. For you, the easiest is **Instamojo**. (If the 2 GB bundle gives trouble, I show you two easy fixes at the end of this part.)

### Step 1.1 — Create your Instamojo account
1. Open your browser and go to **`instamojo.com`**.
2. Click **Sign Up** (top-right).
3. Enter your **email**, **mobile number**, and a **password**. Verify the OTP they text you.
4. You're in. You now have a free **Trial** account — you can start selling immediately and collect up to **₹9,999/month** before you need to finish full verification. (You'll do the full verification later once sales pick up.)

### Step 1.2 — Add your bank details (so you get paid)
1. In the dashboard, find **Settings → Payout / Bank details** (wording may vary slightly).
2. Enter your **bank account number** and **IFSC code** (find the IFSC on a cheque or in your banking app). A **personal savings account is fine**.
3. Enter your **PAN**.
4. If asked about GST, tick **"I don't have a GSTIN"** — you don't need GST until your sales cross ~₹20 lakh/year.

### Step 1.3 — Create Product 1: the Book (₹249)
1. Click **Add Product** (or **Create → Smart Page / Product**).
2. Choose the **Digital Product** type — the one that lets you **upload a file**. ⚠️ *Do NOT pick a plain "Payment Link" — only the digital-product type delivers the file automatically.*
3. Fill in:
   - **Name:** `The Indian Power Sector — A Value Investor's Field Guide`
   - **Price:** `249`
   - **Short description:** e.g. *"The full 419-page field guide + all 22 chapters (PDF). Instant download."*
   - **Upload file:** click upload and choose
     `Store/Files to Sell (upload these)/Field Guide (Book only) — Rs 249.zip`
4. Make sure the option to **"email the buyer the download automatically"** is **ON**.
5. Click **Save / Publish**.
6. **Copy the product link** it gives you (looks like `https://imojo.in/xxxxx`). Paste it into a notes file for a minute — you'll need it in Part 2. Label it **"BOOK LINK ₹249"**.

### Step 1.4 — Create Product 2: the Complete Bundle (₹349)
Repeat Step 1.3 exactly, but:
- **Name:** `Complete Investor Bundle — Field Guide + 194-company data + 162 filings`
- **Price:** `349`
- **Upload file:** `Complete Investor Bundle — Rs 349.zip` (this is the big 2.3 GB one — the upload will take a while, that's normal; leave the tab open)
- Copy the link and label it **"BUNDLE LINK ₹349"**.

### ⚠️ Step 1.5 — If the 2 GB bundle won't upload or downloads too slowly
Instamojo handles big files but is happiest under ~1 GB. If the bundle misbehaves, pick ONE fix:
- **Fix A (easiest): Google Drive link.** Upload the bundle ZIP to your Google Drive → right-click → **Share → Anyone with the link → Copy link**. Then in the Instamojo bundle product, instead of the file, deliver **that link** (in the description/thank-you content). Quick, but the link *can* be reshared.
- **Fix B (best): use Payhip instead for the bundle.** Payhip allows 5 GB files, takes UPI via Razorpay, **and stamps each buyer's email on every PDF page** (anti-piracy). It needs a Razorpay account (2–7 day verification). See "Level up" at the end.

*(Your small ₹249 book will always upload and download perfectly — so you can launch that today and sort the bundle out in parallel.)*

---

## PART 2 — Put your two links into the page (~5 min)

1. Open the folder **`Store/Landing Page/`**.
2. **Right-click** `index.html` → **Open with → Notepad** (or Notepad++ / any text editor). *(Don't double-click — that opens it in a browser. You want to edit it.)*
3. Press **Ctrl+End** to jump to the bottom. Find the block that starts with **`const CONFIG = {`**. It looks like this:
   ```
   const CONFIG = {
     brandTagline: "By an Independent Investor",
     buyBookUrl:   "#PASTE_YOUR_BOOK_ONLY_LINK",
     buyBundleUrl: "#PASTE_YOUR_BUNDLE_LINK",
     substackUrl:  "https://YOURNAME.substack.com",
     contactEmail: "you@example.com"
   };
   ```
4. Edit **only the text inside the quotes**:
   - `brandTagline` → your name or publication, e.g. `"By Rahul Sharma"`.
   - `buyBookUrl` → paste your **BOOK LINK ₹249** (replace the whole `#PASTE...` including the `#`). Keep the quotes.
   - `buyBundleUrl` → paste your **BUNDLE LINK ₹349**.
   - `substackUrl` → your Substack URL.
   - `contactEmail` → the email where you want refund/support requests.
5. **Save** (Ctrl+S). Close Notepad.

> ✅ Tip: keep each value **inside its quotes** and keep the **commas** at the end of each line. If the page later looks broken, you probably deleted a quote or comma — just fix it and re-save.

---

## PART 3 — Put the page online for FREE (~10 min)

You'll get a free web address like `power-field-guide.netlify.app`. **No domain, no payment.**

1. Open your browser and go to **`app.netlify.com/drop`**.
2. Open your file explorer next to it, find the **`Landing Page`** folder (the whole folder, not the files inside).
3. **Drag the entire `Landing Page` folder** onto the big drop box on the Netlify page. Let go.
4. Wait ~30–60 seconds while it says "Uploading… / Deploying…". When it's done, it shows you a **live link** ending in `.netlify.app`. Click it — your page is live! 🎉
5. **IMPORTANT — keep it forever:** click **Sign up** (free — use Google or email) and it will **claim** this site to your account so it stays online permanently. *(If you skip this, the free preview can disappear after a day.)*
6. **(Optional) Nicer address:** in the site dashboard go to **Site configuration → Change site name** and type something like `indian-power-field-guide`. Your address becomes `indian-power-field-guide.netlify.app`.
7. **Copy your live link** — this is what you'll share on Substack.

> To change anything later (a price, a word, your links): edit the files on your computer, come back to your site's **Deploys** tab, and **drag the folder onto the drop zone again**. It updates instantly.

---

## PART 4 — Test it, then you're live (~15 min)

**Do a real test purchase — this is important.**
1. Open your live landing-page link **on your phone**.
2. Scroll to pricing, tap **Get the Guide (₹249)**. It should open your Instamojo checkout.
3. **Actually pay ₹249** with UPI (yes, to yourself — you'll refund it).
4. Confirm you get the **download link on screen and by email**, and that the file opens.
5. Go to your Instamojo dashboard → find the order → **Refund** it to yourself. (Now the test cost you nothing.)
6. Check that the money showed up in your dashboard (it settles to your bank on Instamojo's normal cycle).

If all that worked — **congratulations, your store is live and working.** 🎉

---

## PART 5 — Promote it on Substack (~15 min)

1. Open **`Store/Substack Promo Copy.md`** — it has a ready-to-publish **launch post** and short **inline call-outs**.
2. Publish the **launch post** as its own Substack post. At the top, insert the image **`Store/Promo Images/Promo — landscape (1600x900).png`** (in Substack's editor: click the image button → upload it).
3. In the post, replace `[LINK]` with your live landing-page link and `[YOUR NAME]` with your name.
4. In **each of your 5–6 power-sector articles**, paste one of the short **inline call-outs** at the end, with your link. (You can also drop in the **`Book mockup — transparent.png`** image next to it.)
5. Add the link to your Substack **About** page too, and pin the launch post.

That's the whole system. Every future sale now runs on autopilot.

---

## 🛟 Troubleshooting (common beginner issues)

- **The "Buy" buttons pop up an alert saying "paste your product link".** → You haven't put your links in `CONFIG` yet (Part 2), or you left the `#PASTE...` text. Fix the two links, save, re-upload the folder.
- **The images don't show on the live page.** → Make sure you dragged the **whole `Landing Page` folder** (which contains the `assets` sub-folder), not just `index.html`. Re-drag the folder.
- **Buyer says the 2 GB download is stuck.** → Big files can time out on mobile data. Tell them to use Wi-Fi, or use "Fix A / Fix B" in Step 1.5. The ₹249 book is small and never has this problem.
- **Payment worked but no download email.** → In the Instamojo product, confirm it's a **Digital Product** (file type) with auto-delivery ON. Re-send from the dashboard if needed.
- **Money not in my bank yet.** → Gateways settle on a cycle (often T+2 / daily on business days), not instantly. Check the dashboard's "Settlements" tab.
- **I edited the page and now it looks broken.** → You likely removed a quote `"` or a comma in `CONFIG`. Re-open `index.html`, compare to the example in Part 2, fix, save, re-upload.

## 💰 Money, fees & rules (quick facts)
- **Setup:** ₹0. Hosting: ₹0.
- **Per sale:** Instamojo ≈ **5% + ₹3** (about ₹15–₹20 on your ₹249–₹349 prices). You keep the rest.
- **GST:** not needed to start; only mandatory after ~₹20 lakh/year in sales. The gateway charges 18% GST on *its fee*, not on your price.
- **Refunds:** your page offers a 7-day money-back guarantee. Digital refund rates are tiny (~0.5%) and offering it *increases* sales. Just click Refund in the dashboard if someone asks.

## ✅ Final checklist
- [ ] Instamojo account created, bank + PAN added
- [ ] Product 1 (₹249 book) live — link copied
- [ ] Product 2 (₹349 bundle) live — link copied
- [ ] Both links + your name/Substack/email pasted into `index.html` CONFIG, saved
- [ ] `Landing Page` folder dragged to Netlify, **signed up to claim the site**
- [ ] Live link opens correctly on phone; both Buy buttons work
- [ ] Test purchase completed and refunded; money seen in dashboard
- [ ] Launch post published on Substack with the promo image + link
- [ ] Inline call-out added to your existing articles

---

## ⬆️ When you're ready to level up (optional, later)
- **Better anti-piracy + sturdier 2 GB delivery:** switch to **Payhip + Razorpay** (5 GB files, and it stamps each buyer's email on every page). Needs a Razorpay account (2–7 day KYC).
- **Your own domain** (e.g. `powerfieldguide.in`): buy one for ~₹700/yr from GoDaddy/Namecheap and point it at your Netlify site (Netlify → Domain settings walks you through it). Totally optional — the free `.netlify.app` link works perfectly.
- **Fully automated expiring download links** and **per-buyer watermarking script:** ask me and I'll build them when your volume justifies it.
- **Raise the price:** ₹249/₹349 is a friendly launch price. Once you have a few reviews, a 419-page primary-research guide can comfortably support ₹499–₹999.

*Educational product; not investment advice. Verify all data independently.*
