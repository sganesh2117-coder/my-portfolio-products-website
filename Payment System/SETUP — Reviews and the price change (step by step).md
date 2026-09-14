# Reviews + the price change — what to do, in order

Everything is written and tested. Nothing is live until you do the steps below,
**in this order**. The order matters: if the website goes up before the worker,
it will offer prices and carts the worker has never heard of, and those
checkouts fail.

Total time: about 25 minutes, plus however long Razorpay takes to email you the
export.

---

## Before you start

You need to be signed in to:

- **Cloudflare** — dash.cloudflare.com
- **Razorpay** — dashboard.razorpay.com
- **Netlify** — app.netlify.com
- **Brevo** — app.brevo.com (only for Step 7)

And you need one thing written down: your **Razorpay Key Secret**. It is in
Razorpay under Settings → API Keys, and it is already set on the worker as
`RAZORPAY_KEY_SECRET`. Do not paste it into a chat, a document, or a file that
gets committed.

---

## Step 1 — Add the reviews table to the database

Cloudflare → **Workers & Pages** → **D1** → **iamgani-shop** → **Console**.

Open `Payment System/schema.sql` and copy everything from the line
`CREATE TABLE reviews (` to the end of the file. Paste it into the console and
run it.

You should see it create one table, two indexes, and add one column to
`orders`. If it complains that `reviews` already exists, you have run it before
— skip to Step 2.

## Step 2 — Add two settings to the worker

Cloudflare → **Workers & Pages** → **shop-worker** → **Settings** → **Variables
and Secrets**.

| Name | Type | Value |
|---|---|---|
| `ADMIN_KEY` | Secret | A long random password you invent. This is what protects the page where you hide a bad review. |
| `WORKER_URL` | Text | `https://shop-worker.winxyz.workers.dev` |

Write the `ADMIN_KEY` down somewhere you will find it again. Without it the
admin page returns "not found" — for you as well as for everyone else, which is
the point.

## Step 3 — Put the new worker code up

Same worker → **Edit code** (the Quick-edit pane).

Open `Payment System/shop-worker.js`, select all, copy. In the Cloudflare
editor, select all, paste over it, and click **Deploy**.

**Check it worked.** Open this in a browser tab:

    https://shop-worker.winxyz.workers.dev/pricing

You should get a wall of JSON listing every product. Look for
`"checklist":{"name":"The Master Investment Checklist","INR":"₹99"` — if the
checklist says ₹99, the new prices are live on the server.

## Step 4 — Turn on the weekly review email

Same worker → **Settings** → **Triggers** → **Cron Triggers** → **Add Cron
Trigger** → choose **Custom** and enter:

    0 4 * * *

That runs once a day at 4am UTC (9:30am India). Each run finds people who
bought something exactly a week ago, sends them one "how was it?" email, and
marks them so they are never asked twice. It sends at most 50 a day.

If you skip this step everything else still works — you just never get any
reviews, because nobody is ever asked for one.

## Step 5 — Put the website up

Drag the **`Website`** folder onto Netlify's deploy box, the same way as always.

**Check it worked.** Open your site and go to the Products page. The Field Guide
should show **₹599 struck through, ₹299** — and the bundles at the bottom should
say **₹599**, **₹799** and **₹1,199**.

If you still see the old prices, you are looking at a cached copy: hard-refresh
with Ctrl+Shift+R. (Every page now asks for `style.css?v=17`, so this should not
happen — but that is the fix if it does.)

---

## Step 6 — Get your existing buyers into the database

**Why this is needed.** The database only knows about sales made since the new
payment worker went live. Anything sold before that exists only in Razorpay, so
those buyers cannot review anything and are not counted on the site.

### 6a. Export from Razorpay

Razorpay → **Transactions** → **Payments**.

1. Set the **Status** filter to **Captured**.
2. Set the date range to cover everything — from before your first ever sale.
3. Click **Export**, choose **CSV**.
4. **Important:** in the export dialog, make sure **Notes** is ticked. The
   product each person bought is stored in the order notes; without that column
   the file cannot say *what* anyone bought and the script will refuse to run.

Save the file as `payments.csv` inside the `Payment System` folder.

### 6b. Run the script

Open a terminal in the project folder and run:

```bash
cd "Payment System" && node backfill-from-razorpay.mjs payments.csv --secret=YOUR_RAZORPAY_KEY_SECRET
```

It prints which columns it matched — glance at that first, then it writes three
files next to the CSV:

| File | What it is |
|---|---|
| `backfill.sql` | Rows to paste into the D1 console |
| `review-invites.csv` | One row per buyer: their email and their own review link |
| `review-invite-email.html` | The email to send them |

It also prints every buyer's email address to the screen. **That printed list is
the answer to "who are my existing buyers".** I cannot see your Razorpay or your
database from here, so this script is how you get it.

### 6c. Load it into the database

Open `backfill.sql`, copy all of it, and paste it into the D1 console (same
place as Step 1). It is safe to run twice — every row is `INSERT OR IGNORE`
against a fixed id, so running a bigger export later only adds what is new.

Those buyers can now review, and they are counted in the reader numbers on the
site.

---

## Step 7 — Email your existing buyers and ask for a review

`review-invites.csv` has three columns: `EMAIL`, `PRODUCT`, `REVIEW_URL`. That
last one is a link unique to each person that posts their review with one click,
no typing their email in, nothing to prove.

### The easy way — Brevo (free, already set up)

1. Brevo → **Contacts** → **Import contacts** → upload `review-invites.csv`.
   When it asks, map the columns to attributes of the same names, and save them
   into a **new list** called something like `Past buyers — review request`.
2. Brevo → **Campaigns** → **Create an email campaign**.
3. Subject: **Would you rate what you bought?**
4. For the body, choose the **paste your code / HTML** option and paste the
   whole of `review-invite-email.html`.
5. Recipients: that new list, and nothing else.
6. Send yourself a test first — click the link in it and check it takes you to
   the right product page with the stars ready.
7. Send.

Brevo replaces `{{contact.REVIEW_URL}}` with each person's own link, so one
campaign gives everybody a working one-click review.

### The small-list way

If it is only a handful of people, open `review-invites.csv`, and email each
person normally with their own `REVIEW_URL` pasted in. Same result, no setup.

### Two rules for that send

- **Only to that list.** These are people who actually bought or downloaded
  something. A "how was your purchase" note to a customer is fine; the same note
  to a list you scraped is not.
- **Leave the unsubscribe line in.** It is at the bottom of the template. It is
  there because it has to be.

### Afterwards

Delete `review-invites.csv` once the campaign has gone. The links inside it let
whoever holds them post a review as that person. Git is already set to ignore
the file so it cannot be committed by accident, but a copy sitting in your
Downloads folder is still a copy.

---

## Living with it

### Where reviews show up

- Under each product page — the average, the star breakdown, the reviews, and
  the form.
- Under every product card on the Products page and the homepage:
  `★★★★☆ 4.6 (5) · 37 readers`.
- A strip of the best ones on the homepage. It stays **hidden** until there is
  something to show, so an empty shop never advertises the fact.
- In Google's search results, once Google re-crawls — the pages now carry the
  rating in the format Google reads.

### Who can review

Only someone whose email matches a real order. A stranger typing in an email
gets told no. Someone typing in a *real buyer's* email gets nowhere either: the
review is held, and the link to publish it goes to that buyer's inbox, not to
whoever filled in the form.

Someone who took a free download can review too — their review is tagged
**Verified download** rather than **Verified buyer**, because it would not be
true otherwise.

### That word "readers"

The number beside the stars counts everyone who owns the thing, including free
downloads — that is what you asked for. It is labelled **readers** rather than
**buyers** because calling a free downloader a buyer would be a claim anyone
could catch you out on, and one number people can disprove makes them doubt all
the others. Say the word and it becomes "buyers".

### Taking a bad review down

    https://shop-worker.winxyz.workers.dev/admin/reviews?key=YOUR_ADMIN_KEY

Every review, with a **Hide** button and a **Pin** button. Pinning puts one at
the top of its product page and makes it the one quoted on the homepage.

There is deliberately **no edit button**. You can remove a review; you cannot
reword someone else's. A page of nothing but five stars is the fastest way to
make an experienced buyer stop believing the page — one honest three-star review
is worth more than the three fake fives it sits next to.

---

## What changed in the prices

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

| Bundle | List | Now | Saving |
|---|---|---|---|
| The Research Starter | ₹697 | **₹599** / $17.99 | 14% |
| The Complete Research Library | ₹997 | **₹799** / $26.99 | 20% |
| Every Tool & Skill | ₹1,495 | **₹1,199** / $50.99 | 20% |

The ₹149 paid blog post is not a product and did not change.

### One thing that got fixed along the way

Dollar prices were only ever shown for the Field Guide and the Investor Bundle.
Everyone outside India saw dollars on those two and **rupees on the other ten**,
because the old worker's price list had never been updated past the first two
products. The shop worker now answers that question from the same table it
charges from, so it cannot fall behind the catalogue again.

### And one thing to keep an eye on

Five products now sit at exactly ₹299 — the Field Guide, the Triveni kit, the
Checklist+AI, the Playbook and the IPO Bot. A flat ₹100 off everything squashed
what used to be two price tiers into one, so nothing on the page looks more
serious than anything else any more. Worth revisiting once there is enough sales
data to tell whether the lower prices actually moved anything.
