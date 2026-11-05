# EPC Decoded, Triveni free, films and free samples: what to do, in order

Everything is written and tested. This is what to do, in the order to do it.
It takes about **25 minutes**, most of it waiting for uploads.

**What's new:**

1. **Solar, Wind & BESS EPC Decoded is on sale** at `iamgani.com/renewable-epc`:
   - **The Book**: ₹349 / $8.99
   - **Book + Data**: ₹499 / $11.99 (the book, the DataBook and the model template)
   - a **free 14-page sample**

   It is the first card under *Research* on the Products page.
2. **Triveni Turbine is free**, all four files, email-gated like Oriana.
   - It is off sale everywhere: no price, not in the cart, not in any bundle.
   - People who already paid for it keep their download.
   - The old 10-page preview is gone from the site, but links already emailed still work.
3. **New bundle versions.** People who bought the old versions keep exactly what they bought.
   - **The Research Starter** is now **₹999** ($29.99). The EPC Book is added.
   - **The Complete Research Library** is now **₹1,499** ($39.99). EPC Book + Data and the Special Situations Playbook are added; Triveni is no longer a paid part.
   - **Both also deliver the free research** at ₹0, tagged *Free* on the card, the way Every Tool & Skill delivers the free tools: 70 Indian Power Stocks, Oriana Power and Triveni Turbine.
4. **Free sample chapters**, each email-gated:
   - **Field Guide:** Start Here and The Power Value Chain, 31 pages
   - **Buybacks:** the opening 13 pages
   - **Checklist:** the intro, Part 0 and Part I, 19 pages

   Each sample ends with a page linking back to the full product. Sample downloads are **not** counted as buyers and can't leave reviews on the paid product.
5. **A full table of contents** on the Field Guide, Buybacks, Checklist, Special Situations and EPC pages.
6. **Promo films** on the Field Guide, Checklist, Special Situations and IPO Analyser pages. They work the same way as the Buybacks film: autoplay muted, loop, Pause and Sound buttons.
7. **The free deck is renamed "70 Indian Power Stocks, Screened"**, with a new cover, so it no longer looks like the Field Guide beside it. Its page, its first slide and the "free deck" pop-up use the new name. The PDF itself is unchanged.
8. **The Field Guide's top tier is called "Indian Power Sector Field Guide — Complete Bundle"** in the cart, checkout, receipts and library. On its own it read like the whole shop.
9. **The bundle pop-up can be closed again.** On shorter laptop screens its top, and the × in it, sat under the site's header.
10. **A security fix** (details at the end).

**The order matters:** the files and the shop worker have to go up **before**
the website. If the website goes first:
- the sample forms say "Coming very soon"
- the EPC Buy buttons say "Unknown item"

**You can stop between any two parts.** Each part leaves the site working.

---

## Before you start

Be signed in to these two, in two browser tabs:

| | Where | What for |
|---|---|---|
| 1 | dash.cloudflare.com | the files and the shop worker |
| 2 | app.netlify.com | the website itself |

All six files you will upload are in this folder:

    F:\Claude Projects\My portfolio & Products website - secrets\AI Products\_R2 upload\

That folder also holds older files you uploaded before. **Only upload the six below.**

---

# PART 1 — Upload six files to R2

1. In Cloudflare, click **R2** in the left menu. It may be under *Storage & Databases*.
2. Click the bucket called **iamgani-files**.
3. Click **Upload**, and choose these six files. You can select them all at once.

   | File | Size | What it is |
   |---|---|---|
   | `RenW-EPC-Book1.pdf` | 16 MB | The EPC book, ₹349 tier |
   | `RenW-EPC-Book1-Data-Edition.zip` | 15.5 MB | Book + DataBook + model, ₹499 tier |
   | `RenW-EPC-Book1-Teaser.pdf` | 0.9 MB | EPC free sample |
   | `IES-Power-Field-Guide-Sample.pdf` | 2.7 MB | Field Guide free sample |
   | `Indian_Buybacks_Decoded_Sample.pdf` | 1.6 MB | Buybacks free sample |
   | `Master-Investment-Checklist-Sample.pdf` | 1.7 MB | Checklist free sample |

4. When they finish, **find each one in the file list and check the name is
   exactly as above**:
   - Check every capital letter.
   - EPC and Field Guide names use hyphens.
   - Buybacks names use underscores, like the Buybacks files you already uploaded.

   **Do not rename anything.** A one-letter difference means a broken link in somebody's email.

5. **Do not delete anything that is already there.**
   - `TTL-Full-Report-Kit.zip` is now the free Triveni download.
   - `TTL-Dossier-Preview.pdf` keeps old preview emails working.

---

# PART 2 — Put the new shop worker up

1. Cloudflare → **Workers & Pages** → click **shop-worker**.
2. Click **Edit code**. It is sometimes behind a `</>` icon.
3. On your computer, open `Payment System\shop-worker.js` in Notepad.
4. Press **Ctrl+A**, then **Ctrl+C**.
5. In the Cloudflare editor, click inside the code, press **Ctrl+A**, then **Ctrl+V**.
6. Click **Deploy**.

No new variables or secrets this time. Nothing to set.

### Check it worked: do not skip this

Open this in a new browser tab:

    https://shop-worker.winxyz.workers.dev/pricing

Press **Ctrl+F** and search for each of these:

- **`"epc"`**: you should see `"INR":"₹349"` and `"USD":"$8.99"` right after it.
- **`bundle-research-v3`**: you should see `"INR":"₹999"`.
- **`bundle-ultimate-v3`**: you should see `"INR":"₹1499"`. The worker writes it without a comma; that's normal.
- **`"ttl"`**: there should be **no match**. Triveni has no price any more.

If `epc` isn't there, the paste didn't take. Do steps 3–6 again, and make sure you replaced everything.

---

# PART 3 — Put the website up

Drag the **`Website`** folder onto Netlify's deploy box, the same way you
always have. It is about 30 MB bigger than last time (the new films), so the
upload takes a little longer.

---

# PART 4 — Check it all, as a visitor would

Open your site in a **private / incognito window**, so you see the new version, not a saved copy.

1. **Products page.**
   - The first card under *Research* is **Solar, Wind & BESS EPC Decoded**, *From ₹349*.
   - **Triveni Turbine** shows *Free*.
   - There is no "Dossier Preview" card any more.
   - The free deck's card reads **70 Indian Power Stocks, Screened**, with the new cover.
   - The bundles further down show **₹1,499** and **₹999**. Each lists 70 Indian Power Stocks, Oriana and Triveni with a green *Free* tag, and the Library lists the Special Situations Playbook.
2. **`iamgani.com/renewable-epc`.**
   - The film plays silently beside the headline (above the text on a phone). Tap **Tap for sound** to hear it.
   - The slides swipe.
   - *What you will read* lists all 29 chapters and 9 appendices.
   - There are three boxes at *Read it free, or get it all*.
3. **Get the EPC sample yourself.**
   - In the *Free Sample* box, type your email and press **Send me the sample**.
   - A **Download** button should appear.
   - An email titled *"Your download is ready"* arrives within a minute or two (check Spam the first time).
4. **Try one more sample**: Field Guide, Buybacks or Checklist. Each page has the same form, either in its offers or, on the Field Guide, above the two editions.
5. **Triveni, free.**
   - Go to `iamgani.com/ttl` and press **Get the full kit free**.
   - Type your email. The zip should start downloading by itself.
6. **The films.** Open the Field Guide, Checklist, Special Situations and IPO Analyser pages. Each one has its film beside the headline.
7. **The cart.**
   - On the EPC page, press **Get the Book · ₹349**.
   - In the popup, tick **Book + Data**. The Book should untick itself and the total should read **₹499**.
   - Triveni should not be anywhere in that list.
   - You can close the popup without paying.

If all seven look right, you're done.

**Optional, but the best test:** buy the ₹349 book yourself, all the way
through Razorpay. It's the cheapest way to prove a brand-new product gets paid
for, delivered and emailed end to end.

---

# Things worth knowing

- **Already pasted the shop worker earlier today?** Paste it once more: the Library's new price and the free extras live in it. Do the `/pricing` check again; the Library should now say ₹1499.
- **Anyone who bought a v3 bundle before this change** gets the Playbook and the free extras in their library too. Adding to a bundle only ever gives its buyers more, so nothing needs doing.
- **Past Triveni buyers are fine.**
  - Their download stays in their library (`/my-library`).
  - They still count on the Triveni page.
  - People downloading it free from now on count there too, since the site says "buyers" for everyone.
- **The ₹499 EPC tier ships the model pre-filled for Sterling and Wilson RE,** as you chose.
  - The page calls its cases "worked examples, not price targets".
  - It never shows a model value or a share price anywhere.
- **Your test downloads of the samples don't count anywhere.** Samples are never counted as buyers. Your Triveni test download does count once, like your Oriana test did.
- **Clean links to share:** `iamgani.com/renewable-epc` for the new book, `iamgani.com/ttl` for the free Triveni kit.
- **Security fix.**
  - The free-download form's address (`/lead`) used to hand out any file in the shop, paid ones included, to anyone who sent it the product's name by hand. Nobody needed to visit the site to do it.
  - The site's own forms never did this. Whether anyone else ever did isn't something I can see from here: such a download would show up in D1 as a free order (`kind = 'free'`) for a paid product id like `book` or `checklist-ai`.
  - The new worker refuses anything with a price. So **Part 2 is worth doing even before the rest**.

---

# If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| A sample form says "Coming very soon" | The shop worker is still the old one | Part 2 again, then the `/pricing` check |
| The EPC Buy button says "Unknown item" | Same: old shop worker | Part 2 again |
| A download button gives an error page | That file isn't in R2, or its name is slightly different | Part 1: find it in **iamgani-files** and compare the name letter by letter |
| The Triveni page still shows ₹299 | Your browser is showing its saved copy | Private / incognito window, or Ctrl+Shift+R |
| A film shows a still picture and doesn't move | Your phone or computer is set to "reduce motion" | Press its Play button. That's on purpose for people who asked their device for less motion |
| The site looks unchanged | Saved copy | Private / incognito window, or Ctrl+Shift+R |
