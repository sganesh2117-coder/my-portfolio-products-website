# The redesign: what to do, in order

Everything is written and tested. This is what to do, in the order to do it.
It takes about **20 minutes**, plus ten minutes of checking.

**What's new:**

1. **The site now leads with you, for recruiters.**
   - A new home page: who you are, six things you can do (each with proof), three featured pieces of research, your path so far, and the latest writing.
   - **`/hire`**: a one-page summary for a hiring manager, two 2-page research samples, the roles you fit, and a contact form.
   - **`/work`**: every project, filterable, and **eight case studies** at `/work/<name>` (for example `/work/indian-buybacks`).
   - **`/about`** rebuilt: a short bio, a credential card, "how I work", skills shown by where they were used, and a highlights view of the timeline.
   - **`/contact`** has a real form. Messages arrive in your Gmail.
   - Recruiter pages show **no prices, no reviews and no pop-ups**.
2. **Products page rebuilt as shelves:** *Start free*, *Flagship research*, *Bundle & save* (the Library as a banner), and *Tools*. A **"Not sure where to start?"** picker highlights two products for event-driven investors, sector investors, or people who want the tools.
3. **Social proof only where it is strong enough to help.**
   - A product's buyer count shows once **25 people** have it.
   - Stars show once a product has **3 reviews**.
   - Below that the page simply doesn't mention it. The site-wide total still shows.
4. **Every paid product page** gained:
   - "Who it's for / who it isn't for"
   - a short FAQ (delivery, payment, refunds, what's inside)
   - an "about the author" line and the edition date
   - "More from the library"
   - a **buy bar** that slides up from the bottom once you scroll past the top, and gets out of the way when the prices are on screen
5. **After a purchase**, the thank-you screen suggests one related product the buyer doesn't already own.
6. **Search engines and link previews.**
   - Every page has its own title, description and preview image (the picture that shows when the link is shared on LinkedIn or WhatsApp).
   - A sitemap, a robots file and a favicon.
   - Google can now read your prices from the product pages.
7. **Security.**
   - The site sends security headers.
   - The shop worker now limits how often anyone can use the free-download, "lost a download?", review and contact forms. Details are at the end.
8. **Analytics.** New events: `product_view`, `begin_checkout`, `purchase`, `lead_submit`, `sample_download`, `case_study_view`, `hire_page_view` and `contact_submit`.
   - Two of these, `case_study_view` and `hire_page_view`, were in an earlier build but never reached Google Analytics. That is fixed.
9. **Oriana Power is gone from the site and the shop.**
   - Its product page, case study, 2-page sample, cover, preview images and search entries are deleted, and nothing on the site mentions it. The home page features Triveni Turbine in its place.
   - The shop worker no longer hands out the PDF, and the Complete Research Library and the Research Starter no longer include it.
   - Download links already emailed for it stop working once the new worker is up, and anyone who downloaded it no longer sees it in their purchase library.
   - The old addresses (`/oriana-power`, `/work/oriana-power`) show the "page not found" page.
10. **Solar, Wind & BESS EPC Decoded is gone too**, the same way, for everyone, including anyone who already bought it.
   - Its product page, case study, cover, promo film, free sample and search entries are deleted. The old addresses (`/renewable-epc`, `/work/renewable-epc`) show "page not found".
   - The worker no longer sells or delivers it. Links already emailed for it stop working, and it disappears from buyers' purchase libraries. A cart that held EPC with other products still delivers the others.
   - **Both research bundles lose it and get cheaper:** the Research Starter is now **₹799 / $23.99** (was ₹999), the Complete Research Library **₹1,199 / $33.99** (was ₹1,499). Past bundle buyers keep everything else in their bundle.
   - Anyone who paid for EPC has lost it, so you may want to refund them. The "Who downloaded or bought what" section below shows how to find them.
11. **No phone number, CV, email address or LinkedIn anywhere.**
   - The CV page and the CV PDF are deleted. Old CV links (`/cv`, `/assets/Ganesh-S-CV.pdf`) now open `/hire`.
   - Every "Email me" button now says **"Send a message"** and opens the contact form. The copy-email buttons and every LinkedIn link are gone, including from the data Google reads.
   - `/hire` and `/contact` say the CV and phone number are sent on request.
   - The Policies page sends buyers to the contact form ("Product support") for help, refunds and data requests. So do the payment-problem messages.
   - Messages from the form still land in your Gmail. When you reply, that person sees your address, so that stays your choice each time.
   - The old Field Guide site (the `Landing Page` folder) has had the same clean-up. See the end of Part 3.

**The order matters:** the shop worker goes up **before** the website.
Otherwise the new contact form answers "That didn't send" until it does.

---

## Before you start

Be signed in to these two, in two browser tabs:

| | Where | What for |
|---|---|---|
| 1 | dash.cloudflare.com | the shop worker |
| 2 | app.netlify.com | the website itself |

**No files to upload to R2 this time.** There is one optional file to delete, at the end of Part 1.

---

# PART 1 — Put the new shop worker up (5 min)

1. Cloudflare → **Workers & Pages** → click **shop-worker**.
2. Click **Edit code**. It is sometimes behind a `</>` icon.
3. On your computer, open `Payment System\shop-worker.js` in Notepad.
4. Press **Ctrl+A**, then **Ctrl+C**.
5. In the Cloudflare editor, click inside the code, press **Ctrl+A**, then **Ctrl+V**.
6. Click **Deploy**.

**No new secrets.** The contact form uses the Brevo key and the
`EMAIL_ENABLED` setting the worker already has. Messages go to
**sganesh1721@gmail.com**. The site never shows that address; only the worker knows it. To send them
somewhere else, add a variable called `CONTACT_TO` with that address (same
screen as Part 2).

### Check it worked: do not skip this

Open this in a new browser tab:

    https://shop-worker.winxyz.workers.dev/contact

- **New worker:** `{"ok":false,"error":"Method not allowed"}`. That's right: the address only accepts form submissions.
- **Old worker:** `"Not found"`. The paste didn't take. Do steps 3–6 again, and make sure you replaced everything.

### Optional: delete the Oriana and EPC files from R2

Once the new worker is up, nothing can download these any more, so this is
only tidying:

1. Cloudflare → **R2** → the **iamgani-files** bucket.
2. Tick these four, then **Delete**:
   - `Oriana-Power-The-Deep-Dive.pdf`
   - `RenW-EPC-Book1.pdf`
   - `RenW-EPC-Book1-Data-Edition.zip`
   - `RenW-EPC-Book1-Teaser.pdf`

Leave every other file alone.

### Who downloaded or bought what

Cloudflare → **Workers & Pages** → **D1 SQL Database** → **iamgani-shop** →
**Console**. Paste one line at a time and click **Execute**. These only read;
they change nothing.

**Everyone who downloaded the Oriana Power report** (one row per email, with
the first time and how many times):

    SELECT o.email, datetime(MIN(o.created)/1000, 'unixepoch') AS first_download_utc, COUNT(*) AS times, c.consent FROM orders o LEFT JOIN customers c ON c.email = o.email WHERE o.product = 'oriana' AND o.status = 'paid' GROUP BY o.email ORDER BY first_download_utc;

`consent` is 1 if they ticked the box to hear from you, 0 if not.

**Everyone who got Oriana inside a bundle** (it was a free extra in both
research bundles):

    SELECT email, product, amount/100.0 AS paid, currency, datetime(paid_at/1000, 'unixepoch') AS paid_utc FROM orders WHERE product IN ('bundle-ultimate-v3', 'bundle-research-v3') AND status = 'paid' ORDER BY paid_at;

**Everyone who paid for EPC**, on its own, in a cart, or inside a bundle, with
the Razorpay payment id you'd refund against:

    SELECT email, product, amount/100.0 AS paid, currency, datetime(paid_at/1000, 'unixepoch') AS paid_utc, rzp_payment_id FROM orders WHERE status = 'paid' AND (product IN ('epc', 'epc-data', 'bundle-ultimate-v3', 'bundle-research-v3') OR (product LIKE 'mix:%' AND product LIKE '%epc%')) ORDER BY paid_at;

**Everyone who downloaded the free EPC sample:**

    SELECT email, datetime(created/1000, 'unixepoch') AS downloaded_utc FROM orders WHERE product = 'epc-sample' ORDER BY created;

Your own test orders will be in these lists too.

The lists hold customers' email addresses. If you copy one into a file,
keep it outside the project folder, and don't paste it anywhere public.

---

# PART 2 — Nothing to do: the shop worker already answers only your site

Your shop worker already has `ALLOWED_ORIGIN` set to `https://iamgani.com`, so
other websites can't call it from a visitor's browser. Leave it as it is.

The new worker also accepts a list, for the day you need one, for example
testing the site on your own computer:

    https://iamgani.com,http://localhost:8123

(Cloudflare → shop-worker → Settings → Variables and Secrets → `ALLOWED_ORIGIN`.)
`www.iamgani.com` doesn't need adding: where www is set up at all, Netlify
sends those visitors on to `iamgani.com` before any page loads.

---

# PART 3 — Put the website up

Drag the **`Website`** folder onto Netlify's deploy box, the same way you always have.

There is a new file in it called **`_headers`** (no extension). Netlify reads
it and sends the security headers. **Leave it in the folder.**

### Then the old Field Guide site

Your old landing page (the **`Landing Page`** folder) is a separate Netlify
site. Its email address is gone too: its Contact link, its "any trouble?" line
and its policies now point to `iamgani.com/contact`. Put it up **after** the
website above, so that page exists when people click through.

1. Netlify → your list of sites → click the **old landing-page site** (not iamgani.com).
2. **Deploys** → drag the **`Landing Page`** folder onto the box.

---

# PART 4 — Check it all, as a visitor would (10 min)

Open your site in a **private / incognito window**, so you see the new version, not a saved copy.

1. **The new pages open.** Each of these should load a real page, not a "page not found":
   - `iamgani.com/hire`
   - `iamgani.com/work`, then click any case study
   - `iamgani.com/robots.txt` (a few lines of text)
   - `iamgani.com/sitemap.xml` (a list of 29 addresses)
   - `iamgani.com/favicon.ico` (the small icon)
   - And two that should **not** load: `iamgani.com/oriana-power` and `iamgani.com/renewable-epc` both show the "page not found" page.
   - And the old CV link: `iamgani.com/assets/Ganesh-S-CV.pdf` opens the `/hire` page, not a PDF.
   - Scroll to the footer of any page: no email address and no LinkedIn. "Send a message" opens the contact form.
2. **Send yourself a message.**
   - Go to `iamgani.com/contact`.
   - Fill in the form with your own name and a *different* email of yours, pick any reason, and press Send.
   - The form should be replaced by *"Thanks, <your first name>. I'll reply to <the email you typed> within 24 hours."*
   - Within a minute or two an email titled *"iamgani.com · <reason> · <your name>"* arrives in **sganesh1721@gmail.com** (check Spam the first time).
   - Press **Reply**: it should be addressed to the email you typed, not to yourself.
3. **Link previews.**
   - Go to **opengraph.xyz** and paste `iamgani.com`, then `iamgani.com/hire`, then `iamgani.com/work/indian-buybacks`.
   - Each should show a card with its own picture and title.
   - LinkedIn keeps old previews for about a week. To refresh one there, paste the link into **linkedin.com/post-inspector**.
4. **Security headers.**
   - Go to **securityheaders.com** and scan `iamgani.com`.
   - Expect a good grade, an A or a B. The one thing it flags is that the Content-Security-Policy is "Report-Only". That is on purpose for the first week (Part 5).
5. **Products page.**
   - Four shelves: *Start free*, *Flagship research*, *Bundle & save*, *Tools*.
   - Press each answer under **"Not sure where to start?"**. Two cards should light up and the page should scroll to them.
6. **A product page.** Open `iamgani.com/indian-buybacks` and scroll slowly.
   - A bar with the price and a Buy button slides up from the bottom once the top of the page has gone.
   - It hides again when the price boxes are on screen, and at the very bottom.
   - The FAQ questions open and close.
7. **Google can read your prices (optional).**
   - Go to **search.google.com/test/rich-results** and test `iamgani.com/indian-buybacks`.
   - It should find a **Product** with two offers, ₹299 and ₹499.
8. **Analytics (optional).**
   - On your phone, accept cookies on the site, then open a product page and a case study.
   - In Google Analytics → **Reports → Realtime**, the events `product_view` and `case_study_view` appear within a minute.

If all eight look right, you're done.

---

# PART 5 — One week later: switch the security policy on (5 min)

The `_headers` file sends a **Content-Security-Policy** in *Report-Only* mode.
Report-Only means it blocks nothing. It only notes in the browser what it
*would* have blocked. A week of that tells us nothing on the site needs anything
it forbids.

1. On a computer, open your site in Chrome or Edge and press **F12**, then click **Console**.
2. Visit these pages, keeping the console open:
   - the home page
   - `/blog` and `/youtube`
   - a product page (open the checkout, then close it)
   - `/contact`
   - `/my-library`
3. Look for red or yellow lines containing **`[Report Only]`**.
   - **None:** open `Website\_headers` in Notepad and change `Content-Security-Policy-Report-Only` to `Content-Security-Policy`, then save and redeploy.
   - **Some:** send me the lines and I'll add what they need.

The only page known to report is the old paid post at
`/posts/india-energy-final`. It has its own script. It needs a small fix before
the policy is switched on, or that one page's checkout would stop working.

---

# Things worth knowing

- **The rate limits.** The shop worker now counts, per hour:

  | Form | Limit | What happens past it |
  |---|---|---|
  | Contact | 5 per connection | "That's a lot of messages in an hour. Please try again later." |
  | Free downloads and "notify me" | 20 per connection | The file still downloads on screen; no email is sent and nothing is recorded |
  | "Lost a download?" | 10 per connection, and 3 per email address | The page shows its usual "a link is on its way", but no email is sent |
  | Reviews | 10 per connection | "Please try again later" |

  - These stop anyone using your site to flood someone's inbox, using up your Brevo allowance, or checking a list of email addresses to see who your customers are.
  - The limits are generous because many Indian mobile users share one internet address.
  - The worker stores a scrambled code for each connection or email, never the address itself, and deletes it after a day.
  - It creates its own table (`rate_log`) in D1, so there is nothing to set up.
- **Download links last a year.** The design notes suggested 1–3 days. A year means buyers can use the link in their receipt whenever they like. Shorter means anyone who comes back later uses *Lost a download?* instead.
  - Leaving it at a year is reasonable for files this price.
  - It's one number in the worker (`DOWNLOAD_TOKEN_DAYS`) if you ever want it shorter.
- **The "Subscribe" button on the home page opens your Substack**, where people sign up. It is a link, not a form on your own page.
- **The Special Situations Scanner picture** on the home page and its case study is drawn, and labelled *"Sample layout"*. Send three real Telegram screenshots and I'll swap them in.
- **The case studies have no promo films.** They're meant to read like reports. The films stay on the product pages.
- **Edition dates on the product pages** ("Edition 1 · September 2026", "Released September 2026" and so on) come from the products themselves where they say, and otherwise from when each product first went on the site. Correct any that are wrong.
- **The Products picker's answers** are my choices:

  | Answer | Products it highlights |
  |---|---|
  | Event-driven | Buybacks and Special Situations |
  | Sectors | Field Guide and 70 Indian Power Stocks (free) |
  | Tools | IPO Analyser and the Excel model skill |

  Easy to change if you'd pair them differently.
- **When you change a price**, also run this from the project folder before you deploy, so what Google reads matches the price:

      python tools/structured-data.py

---

# Before you deploy: please read these, they're my drafts

Everything below is written from your reports and product pages, and every
number traces back to one of them. It is still **in your name**, so read it:

1. **The two 2-page samples**, in `Website\assets\samples\`:
   - Indian Buybacks
   - Triveni Turbine
2. **The eight case studies** at `/work/...`, especially the four longer ones:
   - Indian Buybacks
   - the Special Situations Scanner
   - Triveni Turbine
   - the Power Sector Field Guide
3. **The `/hire` page:** the summary, the roles listed, and the availability line: *"I can join now with exam leave agreed in writing, or from June 2027."*
4. **"Who it's for / not for" and the FAQ** on the eight paid product pages.

---

# Things only you can supply

Each one is marked `TODO(owner)` in the file. Nothing is broken without them;
each spot just reads a little thinner.

| What | Where it goes |
|---|---|
| One line per case study on "what I'd do differently next time" | all eight case studies |
| A finding with a number for the Field Guide case study, e.g. which link in the value chain earned the best return on capital | `/work/power-sector-field-guide` |
| Your Substack subscriber count, if you'd like it shown | About → *At a glance* |
| Whether to list **Python** as a skill (it's left out until you say) | About → skills |
| Impact numbers from articleship: hours saved by the Tally import, packs a month, the stock audit's size | `/experience` |
| A headshot (shoulders up, plain background) | About, the credential card |
| A running or cycling photo, and a Western Ghats photo (4:3, about 1200 px wide) | About → *Beyond the numbers* |
| Three real Telegram screenshots of the Scanner | home page and the Scanner case study |

---

# If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| The contact form says "That didn't send" | The shop worker is still the old one | Part 1 again, and its check |
| The contact form says "The form is switched off right now" | The worker's `EMAIL_ENABLED` isn't `true`, or the Brevo key is missing | Cloudflare → shop-worker → Settings → Variables: `EMAIL_ENABLED` = `true` |
| Prices are missing on Products | The site can't reach the shop worker | Check `ALLOWED_ORIGIN` still reads exactly `https://iamgani.com` (Part 2) |
| A link preview shows the old picture, or none | LinkedIn or WhatsApp saved the old one | LinkedIn: post-inspector. WhatsApp refreshes on its own within a few days |
| A page says "page not found" | The upload missed something | Drag the whole `Website` folder again |
| The site looks unchanged | Your browser is showing its saved copy | Private / incognito window, or Ctrl+Shift+R |
