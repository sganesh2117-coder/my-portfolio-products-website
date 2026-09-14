# Reviews + the price change — the whole thing, in order

Everything is written and tested. **Nothing is live yet.** This is the complete
list of what to do, in the order to do it.

Do not skip ahead. The order matters in exactly one place, and it matters a lot:
**the worker has to go up before the website.** If the website goes first it will
offer prices and bundles the worker has never heard of, and those checkouts fail
with a confusing error for the buyer and no money for you.

**Time:** about 30 minutes at the keyboard, plus however long Razorpay takes to
email you an export.

**What you can stop and resume:** everything. Each part below leaves the site in
a working state. If you get through Part 5 and want to stop for the day, stop.

---

## Before you start

Be signed in to these four, in four browser tabs:

| | Where | What for |
|---|---|---|
| 1 | dash.cloudflare.com | the database and the worker |
| 2 | dashboard.razorpay.com | your list of past buyers |
| 3 | app.netlify.com | the website itself |
| 4 | app.brevo.com | the review-request email (Part 8 only) |

And have one thing to hand: your **Razorpay Key Secret**. It is in Razorpay under
**Settings → API Keys**. You need it in Part 6.

> Do not paste that secret into a chat, a document, an email, or any file inside
> this project folder. It is the key that signs every payment — it belongs in the
> Cloudflare dashboard and nowhere else.

---

# PART 1 — Add the reviews table to the database

Cloudflare → **Workers & Pages** → **D1 SQL Database** → **iamgani-shop** →
**Console**.

Open the file `Payment System/schema.sql` in Notepad. Scroll down until you see
the line:

    CREATE TABLE reviews (

Select from **that line** to the **very end of the file**. Copy it. Paste it into
the Cloudflare console box and click the button to run it.

**What good looks like:** it reports success, having made one table, two indexes,
and added one column to `orders`.

**If it says `table reviews already exists`:** you have already done this. Move on
to Part 2, nothing is broken.

---

# PART 2 — Add two settings to the worker

Cloudflare → **Workers & Pages** → **shop-worker** → **Settings** →
**Variables and Secrets** → **Add**.

Add these two:

| Name | Type | Value |
|---|---|---|
| `ADMIN_KEY` | **Secret** | A long password you invent. Twenty-odd random characters. |
| `WORKER_URL` | **Text** | `https://shop-worker.winxyz.workers.dev` |

Click **Deploy** / **Save** when it asks.

**Write the `ADMIN_KEY` down somewhere you will find it in six months.** It is the
only thing standing between the public and the page where you hide a bad review.
There is no "forgot password" — if you lose it you simply set a new one here.

> Type it exactly: `ADMIN_KEY`, capitals and the underscore. A worker looking for
> `ADMIN_KEY` cannot see a variable called `Admin_Key`.

---

# PART 3 — Put the new worker code up

Same worker → **Edit code** (the quick-edit pane, sometimes behind a `</>` icon).

1. Open `Payment System/shop-worker.js` in Notepad.
2. **Ctrl+A**, **Ctrl+C** — select all of it, copy.
3. In the Cloudflare editor, click inside the code, **Ctrl+A**, then **Ctrl+V** —
   paste over the lot.
4. Click **Deploy**.

### Check it worked — do not skip this

Open this in a new browser tab:

    https://shop-worker.winxyz.workers.dev/pricing

You will get a wall of JSON. Press **Ctrl+F** in that tab and search for
`checklist`. You are looking for:

    "checklist":{"name":"The Master Investment Checklist","INR":"₹99"

**If the checklist says ₹99, the new prices are live on the server.** That is the
half that actually takes money, so that is the half that matters.

**If you get an error page instead**, the paste went wrong. Paste it again — and
make sure you replaced *everything*, not pasted on top of what was there.

---

# PART 4 — Turn on the weekly review email

Same worker → **Settings** → **Triggers** → **Cron Triggers** → **Add Cron
Trigger** → choose **Custom** → type exactly:

    0 4 * * *

Save.

That runs once a day at 4am UTC, which is 9:30am in India. Each run finds people
who bought something exactly a week ago, sends them one "how was it?" email, and
ticks them off so they are never asked twice. It will send at most 50 a day.

**If you skip this**, everything else still works — you just never collect any
reviews from new buyers, because nobody is ever asked.

---

# PART 5 — Put the website up

Drag the **`Website`** folder onto Netlify's deploy box, the same way you always
have.

### Check it worked

Open your site, go to the **Products** page:

- The Field Guide should show **₹599 struck through, ₹299 beside it**.
- The three bundles at the bottom should say **₹599**, **₹799** and **₹1,199**.

**If you still see the old prices**, your browser is showing you a saved copy.
Press **Ctrl+Shift+R** to force a fresh one. (Every page now asks for
`style.css?v=17`, which is supposed to prevent exactly this — but that is the fix
if it happens anyway.)

**At this point you are done with the risky part.** The new prices are live, the
review system is running, and new buyers will start being asked for reviews a
week after they buy. Parts 6 to 8 are about your *existing* buyers, and you can
do them tomorrow.

---

# PART 6 — Get your existing buyers out of Razorpay

**Why this is needed.** The database only knows about sales made since the new
shop worker went live — six of them. Everything you sold before that exists only
inside Razorpay. Those people cannot review anything and are not counted anywhere
on your site, because as far as the database is concerned they never bought.

There are about **37 of them**. That is 37 potential reviews sitting in a
dashboard doing nothing.

## 6a. Export the right file

**This is the step that goes wrong.** Razorpay has two exports that look almost
identical and are not:

| Export | Has the product? | Has the email? |
|---|---|---|
| Transactions → **Orders** | yes | **no** |
| Transactions → **Payments** | usually | **yes** |

The file you sent me was the **Orders** export. It told me exactly what everyone
bought and could not tell me who any of them were — 31 of 37 buyers were
unusable. So:

Razorpay → **Transactions** → **Payments** (not Orders).

1. Set the **Status** filter to **Captured**.
2. Set the date range to cover *everything* — start it before your first ever
   sale. June 2026 is safely early.
3. Click **Export** → **CSV**.
4. **Tick "Notes"** in the export dialog if it offers it. The product each person
   bought is stored in the order notes.

Save it into the `Payment System` folder as **`payments.csv`**.

**Also keep the Orders export** you already downloaded. Rename it to
`orders.csv` and put it in the same folder. If the Payments export turns out not
to carry the notes, that second file fills in the gap and the script joins the
two automatically.

## 6b. Run the script

Open a terminal in the project folder. Then:

```bash
cd "Payment System" && node backfill-from-razorpay.mjs payments.csv orders.csv --secret=YOUR_RAZORPAY_KEY_SECRET
```

Replace `YOUR_RAZORPAY_KEY_SECRET` with the real one. If you only have the
payments file, leave `orders.csv` off the end.

**Read what it prints before doing anything with it.** It tells you which columns
it recognised in each file and how many people it found. If it says something
like *"31 paid orders say WHAT was bought but not BY WHOM"*, you have exported
Orders again — go back to 6a.

**What good looks like:** a line like `37 paid orders from 33 people.` followed by
the list of their email addresses. **That printed list is the answer to "who are
my existing buyers."**

It writes three files next to the CSV:

| File | What it is |
|---|---|
| `backfill.sql` | rows to paste into the database |
| `review-invites.csv` | one row per buyer: their email and their own review link |
| `review-invite-email.html` | the email to send them |

## 6c. Load them into the database

Open `backfill.sql` in Notepad, **Ctrl+A**, **Ctrl+C**, and paste it into the D1
console — the same box you used in Part 1. Run it.

It is safe to run twice. Every row is written in a way that skips anything
already there, so if you export a bigger file next month and run it again, only
the new sales get added.

Those buyers can now review, and they are counted in the reader numbers on your
site.

---

# PART 7 — Ask them for a review

`review-invites.csv` has three columns: `EMAIL`, `PRODUCT`, `REVIEW_URL`. That
last one is a link unique to each person. Clicking it posts their review with one
click — no typing their email in, nothing to prove.

## The easy way — Brevo, which you already have for free

1. Brevo → **Contacts** → **Import contacts** → upload `review-invites.csv`.
   When it asks about columns, map them to attributes with the same names, and
   save them into a **new list** called something like `Past buyers — review
   request`.
2. Brevo → **Campaigns** → **Create an email campaign**.
3. Subject line: **Would you rate what you bought?**
4. For the body, choose the **paste your code / HTML** option and paste the whole
   of `review-invite-email.html`.
5. Recipients: **that new list and nothing else.**
6. **Send yourself a test first.** Click the link in it. It should take you to the
   right product page with the stars ready to click.
7. Send.

Brevo swaps `{{contact.REVIEW_URL}}` for each person's own link, so one campaign
gives everybody a working one-click review.

## The small-list way

If it is only a handful of people, open `review-invites.csv`, and email each
person normally with their own `REVIEW_URL` pasted in. Same result, no setup.

## Two rules for that send

- **Only to that list.** These are people who actually bought or downloaded
  something. A "how was your purchase" note to a customer is fine; the same note
  to a list you bought or scraped is not.
- **Leave the unsubscribe line in.** It is at the bottom of the template. It is
  there because it has to be.

## Afterwards, delete the CSV

Delete `review-invites.csv` once the campaign has gone out. The links inside it
let whoever holds them post a review as the person named. The project is already
set up so it can never be committed by accident, but a copy sitting in your
Downloads folder is still a copy.

---

# PART 8 — Once reviews start arriving: bake them in, redeploy

**Wait until you actually have some reviews.** A week after Part 7 is about right.

Your product pages fetch their ratings when a visitor opens them, which works
perfectly for people. Google is slower: it reads the raw HTML on its first visit
and only comes back to run the JavaScript days or weeks later. Until it does,
your pages have no star rating in them at all — during exactly the window you
want the stars showing up in search results.

This writes the numbers straight into the HTML so they are there on the first
look:

```bash
node Website/tools/bake-reviews.mjs
```

It prints what it changed, like `baked ttl.html 4.6 ★ from 5 reviews`. Then drag
the `Website` folder to Netlify again.

Re-run it whenever the ratings have moved enough to be worth a redeploy — once a
month is plenty. Two other things it can do:

```bash
node Website/tools/bake-reviews.mjs --dry
```

says what it *would* write without touching anything, and

```bash
node Website/tools/bake-reviews.mjs --strip
```

takes every baked number back out, leaving the files exactly as they were.

**If you never run it at all, nothing breaks.** The ratings still appear for
every human visitor. You just wait a crawl or two longer for the stars in Google.

---

# Living with it

## Where reviews show up

- **Under each product page** — the average, the 5-to-1 star breakdown, every
  review, and the form to write one.
- **Under every product card** on the Products page and the homepage:
  `★★★★☆ 4.6 (5) · 37 readers`.
- **A strip of the best ones on the homepage.** It stays completely hidden until
  there is something to show, so an empty shop never advertises the fact.
- **Inside the checkout popup** — the best review for whatever is being bought,
  right above the Continue button.
- **On your library page** — a one-tap rating row for each thing someone owns.
- **In Google's search results**, once Google re-crawls.

## Who is allowed to review

Only someone whose email matches a real order. A stranger typing in an email gets
told no.

Someone typing in a *real buyer's* email gets nowhere either: the review is held
back, and the link to publish it is emailed to that buyer's inbox — not to
whoever filled in the form. That is what stops anyone posting in your customers'
names.

Someone who took a free download can review too. Their review is tagged
**Verified download** instead of **Verified buyer**, because the other label
would not be true.

## That word "readers"

The number beside the stars counts everyone who owns the thing, free downloads
included — that is what you asked for, and it is the bigger, better number. It is
labelled **readers** rather than **buyers** because a free downloader is not a
buyer, and one number a visitor can catch you exaggerating makes them doubt all
the others on the page. You confirmed you are happy with "readers"; if you ever
change your mind it is a one-word change.

## Taking a bad review down

    https://shop-worker.winxyz.workers.dev/admin/reviews?key=YOUR_ADMIN_KEY

Every review, with a **Hide** button and a **Pin** button. Pinning puts one at the
top of its product page and makes it the one quoted on the homepage.

Anyone without the key gets a plain "not found" — it does not even admit the page
exists.

**There is deliberately no edit button.** You can take a review down; you cannot
reword what somebody else said. And a page of nothing but five stars is the
fastest way to make an experienced buyer stop believing the page — one honest
three-star review is worth more than the three fake fives sitting next to it.

---

# What changed in the prices

| Product | Was | Now | Was ($) | Now ($) |
|---|---|---|---|---|
| Field Guide | ₹399 | ₹299 | $9.99 | $7.99 |
| Complete Investor Bundle | ₹499 | ₹399 | $12.99 | $9.99 |
| Triveni Turbine kit | ₹399 | ₹299 | $14.99 | $11.99 |
| Master Checklist | ₹199 | ₹99 | $7.99 | $5.99 |
| Checklist + AI Skill | ₹399 | ₹299 | $14.99 | $11.99 |
| Special Situations Playbook | ₹399 | ₹299 | $9.99 | $7.99 |
| Playbook + Scanner | ₹599 | ₹499 | $14.99 | $11.99 |
| IPO Analyser Bot | ₹399 | ₹299 | $9.99 | $7.99 |
| Offline Transcriber | ₹299 | ₹199 | $19.99 | $15.99 |
| Any2MD | ₹299 | ₹199 | $19.99 | $15.99 |

| Bundle | List price | Now | Saving |
|---|---|---|---|
| The Research Starter | ₹697 | **₹599** / $17.99 | 14% |
| The Complete Research Library | ₹997 | **₹799** / $26.99 | 20% |
| Every Tool & Skill | ₹1,495 | **₹1,199** / $50.99 | 20% |

The ₹149 paid blog post is not a product and did not change.

### One thing that got fixed along the way

Dollar prices were only ever shown for the Field Guide and the Investor Bundle.
Everyone outside India saw dollars on those two and **rupees on the other ten**,
because the old worker's price list had never been updated past the first two
products. Prices are now answered from the same table the worker charges from, so
it cannot fall behind the catalogue again.

### One thing to keep an eye on

Five products now sit at exactly ₹299 — the Field Guide, the Triveni kit, the
Checklist+AI, the Playbook and the IPO Bot. Taking a flat ₹100 off everything
squashed what used to be two price tiers into one, so nothing on the page looks
more serious than anything else any more. You said you are fine with that; it is
worth another look once there is enough sales data to tell whether the lower
prices actually moved anything.

---

# If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| `/pricing` shows the old ₹199 checklist | the worker paste did not take | redo Part 3, replacing everything |
| Website shows old prices | your browser's cached copy | Ctrl+Shift+R |
| Checkout fails right after the website went up | the website went up before the worker | do Parts 1–3, then redeploy the site |
| `/admin/reviews` says "not found" | wrong key, or `ADMIN_KEY` not set | check Part 2, and check the spelling |
| The script says "no email anywhere" | you exported Orders, not Payments | redo Part 6a |
| No review emails going out | the cron trigger is not set | do Part 4 |
| Star ratings not in Google yet | it has not re-crawled | do Part 8, then wait |

## Two things nobody has tested yet, so watch them

1. **A cart you build yourself in the popup has never been paid for with a real
   card.** Every combination is tested in code, but no real money has gone through
   one. When you have a moment, buy something small from yourself — the ₹199
   Transcriber is the cheapest way to prove it.
2. **The ₹1,199 "Every Tool & Skill" bundle delivers seven files in one email.**
   That has also never been through a real payment. Worth testing before you
   promote it.
