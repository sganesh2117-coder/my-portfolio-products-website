# Oriana Power + the three blogs: what to do, in order

Everything is written and tested. This is the list of what to do, in the
order to do it. It takes about **15 minutes**.

**What's new:**

1. **Oriana Power: The Deep Dive** is on the site as a **free** download, with
   its own page at `iamgani.com/oriana-power`. It's the first card on the
   Products page. People type their email, and the PDF downloads straight
   away and is emailed to them too. Each download counts in your "buyers"
   number, and they can leave a star review, exactly like your free pitch
   deck.
2. **The Blog page has three tabs:** **Ganesh S · Special Situations India ·
   Listings Tracker**. The Notes tab is gone. The Contact page now lists all
   three publications.

**The order matters in one place:** the PDF and the shop worker have to go
up **before** the website. If the website goes first, the Oriana form tells
visitors "Coming very soon" instead of giving them the PDF.

**You can stop between any two parts.** Each part leaves the site working.

---

## Before you start

Be signed in to these two, in two browser tabs:

| | Where | What for |
|---|---|---|
| 1 | dash.cloudflare.com | the PDF and the two workers |
| 2 | app.netlify.com | the website itself |

And find this file on your computer. You will upload it in Part 1:

    F:\Claude Projects\My portfolio & Products website - secrets\AI Products\Oriana-Power-The-Deep-Dive.pdf

---

# PART 1 — Upload the PDF

1. In the Cloudflare tab, click **R2** in the left menu. It may be under
   *Storage & Databases*.
2. Click the bucket called **iamgani-files**. This is the same place your
   buyback files went.
3. Click **Upload**.
4. Choose `Oriana-Power-The-Deep-Dive.pdf` (it is about 7 MB).
5. Wait for it to finish, then **find it in the file list** and check the
   name is exactly:

       Oriana-Power-The-Deep-Dive.pdf

   Capital O, P, T, D, D. Hyphens, not spaces or underscores. Keep the
   name exactly as your file already has it. **Do not rename it.** The
   worker asks for that name character for character, and a typo means
   a broken link in every download email.

---

# PART 2 — Put the new shop worker up

1. Cloudflare → **Workers & Pages** → click **shop-worker**.
2. Click **Edit code**. It is sometimes behind a `</>` icon.
3. On your computer, open `Payment System\shop-worker.js` in Notepad.
4. Press **Ctrl+A** (select everything), then **Ctrl+C** (copy).
5. Back in the Cloudflare editor, click inside the code, press **Ctrl+A**,
   then **Ctrl+V**. This pastes over the whole lot.
6. Click **Deploy**.

### Check it worked — do not skip this

Open this in a new browser tab:

    https://shop-worker.winxyz.workers.dev/reviews?product=oriana

- **You see `{"ok":true,"product":"oriana","reviews":[]}`** → it worked. The
  worker now knows about Oriana. (`[]` just means nobody has reviewed it
  yet.)
- **You see `Unknown product`, or an error page** → the paste did not take.
  Do steps 4–6 again, and make sure you replaced *everything* rather than
  pasting on top of what was there.

That's all that changed in this worker. Nothing about prices, payments or
the other products is different.

---

# PART 3 — Put the new blog worker up

Same as Part 2, but for the other worker.

1. Cloudflare → **Workers & Pages** → click **blog-feed**.
2. Click **Edit code**.
3. Open `Payment System\blog-worker.js` in Notepad → **Ctrl+A**, **Ctrl+C**.
4. In the Cloudflare editor: click in the code → **Ctrl+A** → **Ctrl+V**.
5. Click **Deploy**.

### Check it worked

Open this in a new browser tab:

    https://blog-feed.winxyz.workers.dev/?pub=ssi

- **Near the start you see `"pub":"ssi"`, followed by your Special Situations
  India post titles** (like *"REC Ltd is merging into Power Finance Corp"*) →
  it worked.
- **You see `"pub":"main"` and your main-blog titles** (like *"I studied 600+
  buybacks…"*) → you are still looking at the old worker. Wait a minute
  and refresh. If it's still the same, do steps 3–5 again.

> The blog worker remembers each list for 30 minutes. If the Blog page shows
> slightly old posts right after this, that's why. Nothing is broken; it
> catches up on its own.

---

# PART 4 — Put the website up

Drag the **`Website`** folder onto Netlify's deploy box, the same way you
always have.

### Check it worked

Open your site in a **private / incognito window**, so you see what a new
visitor sees, not an old copy:

1. **Products page.** The first card under *Research* is **Oriana Power: The
   Deep Dive**, marked *Free*. Clicking **Free** in the filter row still
   shows it.
2. **`iamgani.com/oriana-power`.** The page opens, and the slides swipe
   left and right with the arrows.
3. **Get the PDF yourself.** Scroll to *Enter your email, get the PDF*. Type
   your own email → **Get the PDF**:
   - the PDF should start downloading by itself, and a **Download the PDF**
     button appears;
   - within a minute or two, an email titled *"Your download is ready"*
     arrives (check Spam the first time).

   If instead it says **"Coming very soon"**, the website is up but Part 1
   or Part 2 is not. Go back and do those.
4. **Blog page.** Three buttons under the headline: **Ganesh S**, **Special
   Situations India**, **Listings Tracker**. Click each one. The heading
   changes and each shows different posts. The **Subscribe on Substack**
   button goes to whichever one you're looking at.
5. **Contact page.** Under *Substack* there are two new rows, **Special
   Situations India** and **Listings Tracker**. Each opens the right
   Substack.

If all five look right, you're done.

---

# Things worth knowing

- **Your own test download counts as one "buyer"** of Oriana, the same as
  testing the pitch deck did. That's harmless.
- **A good place to share it:** `iamgani.com/oriana-power` is the clean link
  to put in Substack posts, YouTube descriptions and on X.
- **The "Free PDF" is free to pass around.** The report itself says it may
  be shared in full. People who get it from a friend won't be counted;
  only people who download it from your page are.
- **Nothing to do on Substack.** The Blog page reads all three publications
  by itself. New posts appear on the site within about 30 minutes of
  publishing.
- **Adding a fourth publication later** is one line in `blog-worker.js` and
  one button in `blog.html`. Just ask.

---

# If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| The Oriana form says "Coming very soon" | The shop worker doesn't know about Oriana yet | Part 2 again, then check the link in Part 2 |
| The download button gives an error page | The PDF isn't in R2, or its name is different | Part 1: check the file is in **iamgani-files** and named exactly `Oriana-Power-The-Deep-Dive.pdf` |
| The Special Situations India tab shows your main blog's posts | The blog worker is still the old one | Part 3 again |
| A tab says "All essays live on Substack — analyses, findings, and a bit more." instead of posts | Substack was briefly busy | Wait a minute and refresh. The page retries once on its own |
| The site looks unchanged | Your browser is showing its saved copy | Open it in a private / incognito window |
