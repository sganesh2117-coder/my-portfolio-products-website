# T&D report, two power maps, EPC back on sale: what to do, in order

Everything is written and tested. This is what to do, in the order to do it.
It takes about **30 minutes**, most of it waiting for uploads.

**What's new:**

1. **Transmission, Distribution & Transformers Explained** at `iamgani.com/transmission-distribution`, with a 30-second film:
   - **The Report**: ₹399 / $9.99
   - **The Map** (PDF + Excel, 193 companies): ₹149 / $6.99
   - **Both**: ₹499 / $11.99
   - a **free chapter**: Chapter 10, "The last mile", 32 pages
2. **The Indian Power Sector, Mapped** (PDF + Excel, 572 companies) at `iamgani.com/power-sector-map`: ₹149 / $6.99
3. **Solar, Wind & BESS EPC Decoded is back** at `iamgani.com/renewable-epc`:
   - **The Book**: ₹399 / $9.99
   - **Book + Data**: ₹499 / $11.99
   - a free 15-page sample
4. **The Master Investment Checklist** goes from ₹99 to **₹149** / $6.99. Checklist + AI Skill stays ₹299.
5. **Bundles.** Both maps, 70 Indian Power Stocks and Triveni Turbine come free in all three:
   - **The Research Starter**: ₹1,299 / $35.99
   - **The Complete Research Library**: ₹1,699 / $44.99
   - **The Power Sector Bundle** (new): ₹999 / $24.99

**The order matters.** Files first, then the shop worker, then the website. If
the website goes first, the new Buy buttons say "Unknown item" and the sample
forms don't work.

**You can stop between any two parts.** Each part leaves the site working.

---

## Before you start

Be signed in to these two, in two browser tabs:

| | Where | What for |
|---|---|---|
| 1 | dash.cloudflare.com | the files and the shop worker |
| 2 | app.netlify.com | the website itself |

Everything is on this computer, in two folders:

| Folder | What is in it |
|---|---|
| `D:\Claude Projects\website-work\R2-upload\` | the 8 files you will upload to Cloudflare |
| `D:\Claude Projects\website\` | the website and the shop worker |

To open a folder: press **Windows key + E**, click the address bar at the top,
paste the folder's path, press **Enter**.

---

# PART 1 — Upload eight files to R2

1. In Cloudflare, click **R2** in the left menu. It may be under *Storage & Databases*.
2. Click the bucket called **iamgani-files**.
3. Click **Upload**.
4. Open `D:\Claude Projects\website-work\R2-upload\`, press **Ctrl+A** to select all eight files, and drag them into the upload box.

   | File | Size | What it is |
   |---|---|---|
   | `TD-Transformers-Explained.pdf` | 45 MB | T&D report, ₹399 |
   | `India-TD-Equipment-Map.zip` | 2 MB | T&D map, ₹149 |
   | `TD-Report-and-Map.zip` | 44 MB | T&D report + map, ₹499 |
   | `TD-Transformers-Sample.pdf` | 4.5 MB | T&D free chapter |
   | `Indian-Power-Sector-Mapped.zip` | 4 MB | Power sector map, ₹149 |
   | `RenW-EPC-Book1.pdf` | 16 MB | EPC book, ₹399 |
   | `RenW-EPC-Book1-Data-Edition.zip` | 16 MB | EPC book + DataBook + model, ₹499 |
   | `RenW-EPC-Book1-Teaser.pdf` | 1 MB | EPC free sample |

5. If Cloudflare says a `RenW-EPC…` file is already there, **replace it**. These are newer copies.
6. Wait until all eight say they have finished. **Don't close the tab before that.**

### Check it worked

Look at the file list in **iamgani-files**. All eight names must be there,
spelled exactly as above: every capital letter, every hyphen.

- **Don't rename anything.** One wrong letter means a broken download for a paying customer.
- **Don't delete anything that is already there.** Older buyers' links use those files.
- Upload the `.zip` files as they are. Don't unzip them.

---

# PART 2 — Put the new shop worker up

1. Cloudflare → **Workers & Pages** → click **shop-worker**.
2. Click **Edit code**. It is sometimes behind a `</>` icon.
3. On your computer, open the folder `D:\Claude Projects\website\Payment System\`.
4. Right-click **shop-worker.js** → **Open with** → **Notepad**. Don't double-click it.
5. In Notepad press **Ctrl+A**, then **Ctrl+C**.
6. In the Cloudflare editor, click inside the code, press **Ctrl+A**, then **Ctrl+V**. All the old code should be replaced.
7. Click **Deploy**, and confirm if it asks.

No new variables, secrets or database changes this time.

### Check it worked: do not skip this

Open this in a new browser tab:

    https://shop-worker.winxyz.workers.dev/pricing

Press **Ctrl+F** and search for each of these. The worker writes prices without commas; that's normal.

| Search for | You should see right after it |
|---|---|
| `"td"` | `₹399` and `$9.99` |
| `"td-map"` | `₹149` and `$6.99` |
| `"td-both"` | `₹499` and `$11.99` |
| `"power-map"` | `₹149` and `$6.99` |
| `"epc"` | `₹399` and `$9.99` |
| `"checklist"` | `₹149` and `$6.99` |
| `bundle-research-v4` | `₹1299` |
| `bundle-ultimate-v4` | `₹1699` |
| `bundle-energy` | `₹999` |

If `"td"` isn't there, the paste didn't take. Do steps 4–7 again, and refresh the page.

**Between Part 2 and Part 3** the shop already charges ₹149 for the checklist
while the old page may still say ₹99. So do Part 3 straight after.

---

# PART 3 — Put the website up

1. In Netlify, open your site and click **Deploys**.
2. On your computer, open `D:\Claude Projects\website\`.
3. Drag the folder called **`Website`** (the folder itself, not what's inside it) onto Netlify's deploy box.
   - **Not** the outer `website` folder. The one you want has `index.html` directly inside it.
4. Wait for **Published**. The first time takes a few minutes.

---

# PART 4 — Check it all, as a visitor would

Open your site in a **private window** (Ctrl+Shift+N in Chrome), so you see the new version, not a saved copy.

1. **Products page** (`iamgani.com/products`)
   - *Research* shows the T&D report (₹399), EPC (From ₹399) and The Indian Power Sector, Mapped (₹149).
   - The checklist shows **₹149**.
   - The bundles show **₹1,699**, **₹1,299** and **₹999**.
2. **The T&D page** (`iamgani.com/transmission-distribution`)
   - The film plays silently. Tap **Tap for sound** to hear it.
   - The slides swipe, and there are three price boxes.
3. **Get the free T&D chapter yourself**
   - Type your email in the free chapter box and press **Send me the chapter**.
   - A **Download** button should appear. Open the PDF: 32 pages.
   - An email arrives within a minute or two. Check Spam the first time.
4. **The power map page** (`iamgani.com/power-sector-map`): the price is ₹149 and the slides swipe.
5. **The EPC page** (`iamgani.com/renewable-epc`): ₹399 and ₹499. Try its free sample the same way.
6. **The cart**
   - On the T&D page press **Get the report**. In the popup, also tick **India T&D Equipment Map**.
   - The two should turn into *Report + Map* and the total should read **₹499**.
   - Close the popup without paying.
7. **On your phone**, open the T&D page once and scroll to the bottom.

**The best test of all:** buy the ₹149 power map yourself, all the way through
Razorpay. Open the zip: it should hold one PDF and one Excel file. That proves
a brand-new product gets paid for, delivered and emailed. You can refund it
from Razorpay afterwards.

---

# PART 5 — Save the work to GitHub

GitHub is only the backup. Nothing on the live site depends on it, so do this
last, whenever you like. **If the new files are already on your GitHub page,
skip this part.**

1. Press the **Windows key**, type **PowerShell**, press **Enter**.
2. Copy this whole line, right-click inside PowerShell to paste it, and press **Enter**:

       git -C "D:\Claude Projects\website" -c credential.credentialStore=none push https://sganesh2117-coder@github.com/sganesh2117-coder/my-portfolio-products-website.git master

3. A **Connect to GitHub** window opens. Choose **Sign in with your browser**.
4. Sign in as **sganesh2117-coder**. If the browser is already signed in to a different GitHub account, sign out of that one first.
5. When PowerShell shows a line ending in `master -> master`, it is done.

**Use that exact line, not plain `git push`.** Another GitHub account is saved
on this computer, and plain `git push` uses it and fails with error 403. The
line above asks for your own login and doesn't save it on the computer. The
browser may still remember you, so sign out of github.com there if the
computer is shared.

### Check it worked

Open the repository on github.com. The newest commit should be about the T&D
report and the power maps.

**The repository is public.** Anyone can read what is in it, so never add the
files from `R2-upload` (the paid PDFs and zips) or any key or customer list.

---

# Things worth knowing

- **Ticking the T&D report and the T&D map separately costs ₹499**, the same as the *Both* box. The shop merges them, so nobody pays two prices for the same two files.
- **A bundle price needs exactly that bundle.** Adding one more product to a basket that matches a bundle goes back to the normal "10% off everything" price, as it always has.
- **People who bought an older bundle keep exactly what they bought.** The old versions stay in the shop, hidden.
- **The maps are dated 11 December 2026.** Share prices and ratios in them will age. To refresh one later, upload the new zip to R2 **under the same file name**; nothing else has to change.
- **The ₹ / $ switch works on the Products page again.** Since the redesign it had been missing there, so visitors abroad saw only rupee prices on that page.
- **Dollar prices** live in `shop-worker.js` and `Website\js\main.js`. They have to change in both, or the page and the checkout will disagree.
- **Clean links to share:** `iamgani.com/transmission-distribution`, `iamgani.com/power-sector-map`, `iamgani.com/renewable-epc`.

---

# If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| A Buy button says "Unknown item" | The shop worker is still the old one | Part 2 again, then the `/pricing` check |
| A sample form says "Coming very soon" | Same: old shop worker | Part 2 again |
| A download gives an error page | That file isn't in R2, or its name is slightly different | Part 1: compare the name letter by letter |
| The checklist still says ₹99 | Your browser is showing its saved copy, or Part 3 isn't done | Private window, or Ctrl+Shift+R |
| Netlify shows "Page not found" on the home page | The wrong folder was dropped | Part 3 again, with the folder that has `index.html` directly inside it |
| The new site is broken and you want the old one back | | Netlify → **Deploys** → click the previous deploy → **Publish deploy**. It is back in seconds |
| The film shows a still picture | Your device is set to "reduce motion" | Press its Play button |
| The push says "Permission denied" or "403" | It used a different GitHub account | Use the exact line in Part 5, and sign in as **sganesh2117-coder** |
