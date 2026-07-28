# The Complete Setup Guide
### Sell your Field Guide online — payments via Razorpay, download released only after payment

*Everything here is **free to run**. You take payments **directly through Razorpay** (no Instamojo, no marketplace cut of your file), and the buyer's download link appears **only after Razorpay confirms the payment**. You can build and fully test all of it **today** using Razorpay's free Test Mode — real money only starts when you switch to Live Mode.*

---

## How it works (and why it's safe)

When a buyer clicks **Buy**, your page opens the Razorpay payment popup. After they pay, Razorpay sends back a **digitally-signed receipt**. Your tiny free backend (a "Cloudflare Worker") checks that signature with your **secret key** — and **only if it's genuine** does it hand back the download link. The link lives *inside* your backend, never in the web page, so it can't be found without a real, completed payment.

> **This covers BOTH products.** The system already knows about your **₹249 Book** and your **₹349 Bundle**. Each has its own price and its own download link, and both "Buy" buttons use the same secure flow. You don't build anything twice.

**One honest limit:** this stops the *link* from leaking. Once a buyer has the file, they could re-share the file itself — no simple system prevents that. (Ask me about per-buyer watermarking if you want the file traceable too.)

## What you need
- A **Razorpay** account (free; PAN + bank; Test Mode works instantly, full KYC takes 2–7 days).
- A free **Cloudflare** account (hosts your backend for ₹0).
- Somewhere to store the 2 files — **Google Drive** (easiest) or **Cloudflare R2** (best for the big bundle).
- The two ready-made files in `Store/Files to Sell (upload these)/`.
- About **35 minutes**.

You'll set up 5 things: **1) Razorpay  2) file links  3) the Worker  4) its 4 settings  5) paste one URL into your page.**

---

## PART A — Razorpay account + API keys

1. Go to **razorpay.com** → **Sign Up**; verify the OTP.
2. Enter basic details. If asked, choose **Individual / Proprietorship** — you can register with just **PAN + bank account**.
3. Keep the dashboard's top toggle on **Test Mode** for now.
4. Open **Settings → API Keys** → **Generate Test Key**.
5. Copy the **Key Id** (`rzp_test_…`) and the **Key Secret** into a notes file, labelled **"TEST keys"**. The secret shows only once — copy it now.

*(Later, for real money: switch to Live Mode, finish KYC, and Generate Live Keys — see PART G.)*

---

## PART B — Put your 2 files online and get their links

Your backend keeps these links private and only releases them after payment.

### The ₹249 Book (48 MB) — Google Drive
1. Go to **drive.google.com → New → File upload** → choose `Field Guide (Book only) — Rs 249.zip`.
2. Right-click it → **Share → "Anyone with the link" → Copy link**.
3. For a clean direct download, take the **FILE_ID** (the long code between `/d/` and `/view` in that link) and build:
   `https://drive.google.com/uc?export=download&id=FILE_ID`
4. Save it as **"BOOK LINK"**.

### The ₹349 Bundle (2.3 GB) — Google Drive now, or R2 for scale
**Simple (start here): Google Drive.** Upload `Complete Investor Bundle — Rs 349.zip`, set **"Anyone with the link"**, and copy the plain `…/view` link (the `uc?export=download` trick is unreliable for very large files). Save it as **"BUNDLE LINK"**. The buyer lands on Drive and clicks download.

**Best for a file that sells a lot: Cloudflare R2** (free, no download limits, no bandwidth charges). Do this if Drive ever shows "download quota exceeded":
1. In the Cloudflare dashboard → **R2** → **Create bucket** → name it e.g. `field-guide-files`. *(R2 may ask you to add a card to enable it, but the 10 GB / zero-egress free tier means you are not billed at this scale.)*
2. Open the bucket → **Upload** → upload the 2.3 GB bundle ZIP (takes a while).
3. In the bucket's **Settings → Public access**, turn on the free **r2.dev public URL**. Cloudflare gives you a public address like `https://pub-xxxxx.r2.dev`.
4. Your download link is that address + `/` + the file name, with spaces written as `%20`, e.g.
   `https://pub-xxxxx.r2.dev/Complete%20Investor%20Bundle%20-%20Rs%20349.zip`
5. Paste it in a browser to confirm it downloads. Save it as **"BUNDLE LINK"**.

---

## PART C — Create your Cloudflare Worker (all in the browser)

1. Go to **dash.cloudflare.com** → sign up (free, no card needed for Workers).
2. Left menu → **Workers & Pages** → **Create** → **Create Worker**. Name it e.g. **`power-guide-pay`** (this becomes `power-guide-pay.<something>.workers.dev`).
3. Click **Deploy** (it deploys a sample — fine).
4. Click **Edit code**. **Delete everything** in the editor.
5. Open `Store/Payment System/worker.js`, copy ALL of it, and **paste it in**.
6. Click **Deploy** (or "Save and Deploy").
7. Open your Worker's `…workers.dev` URL in a browser — you should see **"Power Field Guide payment worker is running."** Copy that URL, labelled **"WORKER URL"**.

---

## PART D — Set the Worker's 4 settings

1. In your Worker → **Settings → Variables and Secrets** (older UI: **Settings → Variables**).
2. Add these four (mark the two Razorpay ones as **Secret / Encrypt** if offered):

| Variable name | Value |
|---|---|
| `RAZORPAY_KEY_ID` | your Test Key Id (`rzp_test_…`) |
| `RAZORPAY_KEY_SECRET` | your Test Key Secret |
| `DOWNLOAD_URL_BOOK` | your BOOK LINK |
| `DOWNLOAD_URL_BUNDLE` | your BUNDLE LINK |

3. *(Optional)* add `ALLOWED_ORIGIN` = your site URL to lock the Worker to your page.
4. **Save / Deploy.** Names must match **exactly** (capitals + underscores) — a typo here is the #1 cause of problems.

---

## PART E — Connect it to your landing page

1. Open `Store/Landing Page/index.html` in **Notepad**.
2. Press **Ctrl+End**, find `const CONFIG = {`, and edit:
   - `workerUrl` → paste your **WORKER URL** (keep the quotes).
   - `brandTagline`, `substackUrl`, `contactEmail` → your details.
3. **Save.**

---

## PART F — Put the page online (free) and test it

**Publish (2 min):** go to **app.netlify.com/drop**, drag the whole **`Landing Page`** folder onto the box, wait ~30 sec, then **Sign up** to claim the site so it stays live. You get a free `…netlify.app` address. *(To update later, drag the folder again.)*

**Test with fake money (Test Mode):**
1. Open your live page, click **Get the Guide (₹249)** — the Razorpay popup opens.
2. Pay with Razorpay's **test card**: `4111 1111 1111 1111`, any future expiry (`12/30`), any CVV (`123`). *(Or test UPI `success@razorpay`.)*
3. You should see **"Payment successful!"** with a working **Download** button. Click it — the file downloads.
4. Repeat for the **₹349 Bundle** button to confirm it delivers the bundle link.

If both work — your system is correct. ✅

---

## PART G — Go live (real payments)

1. Finish Razorpay **KYC** (PAN + bank proof in the dashboard). Approval ~2–7 working days.
2. Switch Razorpay to **Live Mode** → **Generate Live Keys** (`rzp_live_…`).
3. In the Worker → **Variables**, replace `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` with the **Live** ones. **Save/Deploy.**
4. Do one real ₹249 purchase yourself, confirm the download, then refund it from the Razorpay dashboard.
5. Live! Money settles to your bank on Razorpay's cycle (usually T+2).

---

## PART H — Promote on Substack
Use `Store/Substack Promo Copy.md` (a ready launch post + short call-outs) and the graphics in `Store/Promo Images/`. Put the landscape promo at the top of your launch post, drop a short call-out into each of your power-sector articles, and add your page link. That's your marketing done.

---

## Troubleshooting
- **"Paste your Worker URL" alert on Buy** → you didn't put the Worker URL in `CONFIG.workerUrl` (PART E).
- **Razorpay popup won't open / "Could not start payment"** → open the Worker URL (should say "running"); check `RAZORPAY_KEY_ID`/`SECRET` are set with no stray spaces; re-deploy after adding variables.
- **Payment works but no download / "verification failed"** → almost always a wrong `RAZORPAY_KEY_SECRET`. Re-copy it exactly, re-deploy. Also confirm the two `DOWNLOAD_URL_…` variables are set.
- **Download opens a Drive page instead of downloading** → fine for the big bundle; for the book use the `uc?export=download&id=…` form.
- **Drive says "download quota exceeded"** → the bundle got popular; move it to **Cloudflare R2** (PART B).

## Costs
- Cloudflare Worker + R2: **free** (well within free tiers).
- Google Drive: **free** (15 GB).
- Razorpay: no setup/monthly fee; **~2%** per sale (~₹7 on ₹349). **You keep ~98%.**

## Final checklist
- [ ] Razorpay Test Key Id + Secret copied
- [ ] Both files hosted; BOOK LINK + BUNDLE LINK copied
- [ ] Worker created, `worker.js` pasted, deployed ("running" shows)
- [ ] 4 Variables set exactly + deployed
- [ ] Worker URL pasted into `index.html`; page published to Netlify
- [ ] Test purchase works for **both** ₹249 and ₹349 → download appears
- [ ] KYC done → Live keys swapped in → one real test + refund
- [ ] Promoted on Substack

*Educational product; not investment advice.*
