# Reviews + the price change — the whole thing, in order

Everything is written and tested. This is the complete list of what to do, in
the order to do it.

> **Newest (30 Sept): Indian Buybacks Decoded is on the site.** Two tiers —
> the Report at ₹299 / $7.99 and the Data Edition at ₹499 / $11.99 — on its
> own page, `iamgani.com/indian-buybacks`, with your promo film playing in the
> hero. It has joined two bundles: the **Research Starter** (now ₹799) and the
> **Complete Research Library** (now ₹1,199). The Products page is grouped
> **Research · Tools & Skills** now, instead of Sector · Companies · Tools.
> **It needs two files uploaded — Part 3c. Until then both tiers take money
> and send a broken link.** Then Part 3 (paste the worker) and Part 5 (drag
> the site to Netlify), in that order.
>
> **Already been through this once?** Read this box — the first item is the
> important one, and it means the two reviews already on the site are wrong.
>
> 1. **The star picker was recording the wrong number, and is fixed.** The row
>    of stars was drawn right-to-left by mistake, so tapping the fifth star
>    — what everybody does when they mean five — filed a **one-star** review.
>    The highlight hid it: tapping that star lit all five. Both reviews on the
>    site now read 1 star next to text like *"really useful, thanks"*, because
>    both of those people meant 5. **Part 5b tells you how to put them right.**
> 2. **The admin page now asks for the key in a password box** instead of
>    wanting it in the web address. That is why it would not let you in: a
>    password in a web address gets mangled by the characters people put in
>    passwords — a `#` never even reaches the worker — and every one of those
>    failures looks exactly like a wrong password.
> 3. **Clicking a bar in the ratings breakdown** now shows only the reviews at
>    that rating. Click "1★" and you see the one-star reviews and nothing else.
> 4. **Special Situations is sold three ways now**, not two: the Playbook at
>    ₹299, the Scanner Bot on its own at ₹399, and both together at ₹499.
>    **This one needs a file uploaded — see Part 3b, and do not skip it.**
> 5. Leaving a review is one step, and a review can be changed by posting
>    again with the same email.
> 6. Every count on the site says **buyers**, everywhere, for everyone; every
>    product page carries its rating in the hero; the Products page shows a
>    running total beside the filter chips.
>
> To pick all of this up: **Part 3** (paste the worker again), **Part 3b**
> (upload one file), **Part 5** (drag the site to Netlify again), then
> **Part 5b**. Worker first, as always.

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

The console box is **one line long**. Whatever you paste into it gets flattened
onto a single line, which means the first `--` comment in the file silently
comments out everything after it. That is what `incomplete input: SQLITE_ERROR`
means if you see it — not a mistake on your part.

So do not paste the file. Paste these four lines instead, **one at a time**,
clicking Execute after each.

**1 of 4 — the table**

    CREATE TABLE reviews (id TEXT PRIMARY KEY, product TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, rating INTEGER NOT NULL, body TEXT, kind TEXT NOT NULL, status TEXT NOT NULL, featured INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, hidden_reason TEXT);

**2 of 4 — one review per person per product**

    CREATE UNIQUE INDEX idx_reviews_one_per ON reviews(email, product);

**3 of 4 — makes reading a product's reviews fast**

    CREATE INDEX idx_reviews_product ON reviews(product, status);

**4 of 4 — lets the daily email know who it has already asked**

    ALTER TABLE orders ADD COLUMN review_asked INTEGER NOT NULL DEFAULT 0;

**What good looks like:** each one reports success and returns no rows.

**Check all four are there.** Run this fifth statement:

    SELECT name FROM sqlite_master WHERE name LIKE 'reviews%' OR name LIKE 'idx_reviews%';

It must list three things: `reviews`, `idx_reviews_one_per`, `idx_reviews_product`.

**Two messages that are not errors.** `table reviews already exists` on the first,
or `duplicate column name: review_asked` on the fourth, both mean that piece was
already done. Carry on.

> The same rule applies everywhere else in this guide that asks you to run SQL:
> one statement per Execute, and never paste a comment into that box.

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

**Do not put the key in the web address any more.** After Part 3, opening

    https://shop-worker.winxyz.workers.dev/admin/reviews

gives you a password box. Type the key there and press Open. The page
remembers you for twelve hours, so a reload will not ask again.

This is the change that fixes "the admin page still does not work". A password
sitting in a web address is quietly destroyed by the characters people actually
choose to put in passwords:

| If your key contains | What the browser sends |
|---|---|
| `#` | everything from the `#` onward is **cut off and never sent** |
| `+` | arrives as a space |
| `&` | the key is split in two |
| `%` not followed by two digits | the request can be rejected outright |
| a space | arrives mangled or not at all |

Every one of those looked, from your side, exactly like a wrong password —
which looked exactly like a broken page. The password box has none of these
problems, and you can keep the key you already set.

If the key is still refused, the page now says so in words instead of showing
nothing. And if `ADMIN_KEY` was never added at all, the page says *that*, names
the secret, and tells you where to put it.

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

While you are in that JSON, search for `sss-scanner` as well. It should say
₹399. That is the new Scanner-Bot-only tier, and Part 3b is what makes it
actually deliverable.

And search for `buybacks`. You should find **two**: `"buybacks"` at ₹299 and
`"buybacks-data"` at ₹499. Then search for `bundle-research-v2` — it should say
**₹799**.

---

# PART 3b — Upload the Scanner Bot on its own

**Do not skip this.** Special Situations now sells three ways:

| What they get | Price | The file it sends them |
|---|---|---|
| The Playbook only | ₹299 | `SSI-Playbook-India.pdf` (already there) |
| **The Scanner Bot only** | **₹399** | **`SSS-Scanner-Bot.zip` — you have to upload this** |
| Both together | ₹499 | `SSS-Bot-and-Playbook.zip` (already there) |

The middle row is new, and there is no file behind it yet. **Until you upload
one, anybody who buys the ₹399 tier pays you and then gets a broken download
link** — which is the worst thing this shop can do to a customer.

1. Take your existing `SSS-Bot-and-Playbook.zip` and make a copy with the
   Playbook PDF taken out — just the bot, its installer, its setup guide and
   its self-test.
2. Name it exactly `SSS-Scanner-Bot.zip`. Capitals and hyphens as written; the
   worker asks for that name character for character.
3. Cloudflare dashboard → **R2** → the **iamgani-files** bucket → **Upload**.
4. Check it landed with the right name. A typo here is a 404 in a paying
   customer's receipt email.

**If you would rather not sell the bot separately yet:** tell me and I will take
the tier back out in two minutes. Selling it with no file behind it is the one
option that is not available.

---

# PART 3c — Upload the two buyback files

**Do not skip this.** Same place as Part 3b: Cloudflare dashboard → **R2** →
the **iamgani-files** bucket → **Upload**. Upload these two, from
`My portfolio & Products website - secrets\AI Products\`:

| Tier | Price | File — the name must be exactly this |
|---|---|---|
| The Report | ₹299 | `Indian_Buybacks_Decoded.pdf` |
| Data Edition | ₹499 | `Indian_Buybacks_Decoded_Data_Edition.zip` |

These names use **underscores**, not hyphens, unlike the older files — they are
the names your files already have, so do not rename them. Check both landed
with exactly these names; a typo is a broken link in a paying customer's
receipt. (They are 11.6 MB and 16 MB, well under R2's upload limit.)

### About the two bundles

The Research Starter and the Complete Research Library now include the buyback
study, and cost ₹799 and ₹1,199. **People who bought either bundle before today
do not get the study** — that was your call. To make that true, the two bundles
are now new products behind the scenes (`bundle-research-v2`,
`bundle-ultimate-v2`); the old ones still exist so earlier buyers' libraries
keep showing exactly the three files they paid for. You will see both names in
the database. That is on purpose.

---

# PART 4 — Turn on the weekly review email

Same worker → **Settings** → **Trigger events** → **Cron triggers** → **Add**.

A small box opens with two tabs at the top: **Schedule** and **Cron expression**.
It starts on **Schedule**, which only offers "every N minutes" and is not what you
want. **Click `Cron expression`.** The minutes dropdown is replaced by one text
field. Type exactly:

    0 4 * * *

Then click **Add**.

**What good looks like:** the blue *Estimated upcoming events (UTC)* box redraws
to show **04:00:00 on five consecutive days**. If it is still listing times half
an hour apart, the expression has not been accepted — you are still on the
Schedule tab.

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
- The three bundles at the bottom should say **₹1,199** (Complete Research
  Library), **₹1,199** (Every Tool & Skill) and **₹799** (Research Starter).
- The category chips should read **Everything · Research · Tools & Skills**.
  Click **Research** and then **Tools & Skills** — the Checklist and Special
  Situations appear under **both**, on purpose; under **Everything** they
  appear once.
- To the **right of the filter chips** there should be a line like
  `★★★★☆ 4.4 (17 reviews) · 450 buyers`. The numbers must change as you click
  the chips. The word stays **buyers** on every chip; that is deliberate.
- Open **Indian Buybacks Decoded** (the third card). The film should start by
  itself, silently, beside the headline. Click **Tap for sound** — you should
  hear the music. Click the pause button — it should stop. Scroll down past it
  and back: it should stay paused, because you paused it.
- Open **Special Situations**. The pricing block must show **three** cards —
  ₹299, ₹399 and ₹499 — and the hero button must say *See all three options*.
- Then open any product page — say the Field Guide. Beside the two buttons in
  the hero there should now be a third block with the stars and the buyer
  count. **Click it.** The page should scroll down to the reviews, and the
  heading should not be hidden behind the top menu bar.

If the filter line and the hero block are **not there at all**, that is the
correct behaviour when nothing has been sold or downloaded yet — they stay
hidden rather than showing an empty box. Once Part 6 loads your past buyers in,
they appear on their own.

**If you still see the old prices**, your browser is showing you a saved copy.
Press **Ctrl+Shift+R** to force a fresh one. (Every page now asks for
`style.css?v=22`, which is supposed to prevent exactly this — but that is the fix
if it happens anyway.)

**At this point you are done with the risky part.** The new prices are live, the
review system is running, and new buyers will start being asked for reviews a
week after they buy.

---

# PART 5b — Put the two wrong reviews right

Do this the moment Part 5 is live, and not before — the fix has to be on the
site before anyone re-rates anything, or they will file another 1 star.

**What happened.** The row of stars on the review form was drawn right-to-left.
Tapping the fifth star — what everybody does when they mean five — recorded a
**one**. And it looked right while you did it: tapping that star lit all five,
because the highlight was reversed in the same way. Two people rated two
products, both meant five, and both are sitting on your site as 1 star:

| Product | Who | What they wrote | Recorded as |
|---|---|---|---|
| Pitch Deck | Shamanth Bhardwaj | *"Really handy to go through a bunch of companies in a short time. Thanks"* | ★ 1 |
| Fin Model | Rohan Nayaka | *"Really useful thanks. The Interactive Dashboard is slick man, really well done."* | ★ 1 |

**How to fix them.** There is no button that changes somebody's rating for them,
on purpose — you can take a review down, you cannot reword what someone said.
So:

1. Open `https://shop-worker.winxyz.workers.dev/admin/reviews` and sign in.
2. Press **Delete** on both of those rows. Delete, not Hide. Hide leaves the row
   in place and blocks them from posting again; Delete frees them to write a
   fresh one.
3. Message both of them: *"Sorry — the star picker on my site was recording
   backwards and turned your five into a one. It's fixed. Would you mind
   rating it again?"* It takes them thirty seconds and they will not mind.

**Check the fix first, so you are not asking twice.** On any product page,
scroll to the review form and click the **rightmost** star. All five should
light up. That is the whole test.

---

# PART 6 — Get your existing buyers out of Razorpay

**Why this is needed.** The database only knows about sales made since the new
shop worker went live — six of them. Everything you sold before that exists only
inside Razorpay. Those people cannot review anything and are not counted anywhere
on your site, because as far as the database is concerned they never bought.

## What is actually in your two files

I ran this on the Orders and Payments exports you sent. Here is the real picture,
so nothing below is a surprise:

- **37 product sales**, all captured. (Plus 2 sales of the ₹149 blog post, which
  is not a product and is deliberately skipped.)
- **16 of those 37 have a real email address**, belonging to **15 people** — one
  of whom is you.
- **21 have no email at all.** Razorpay recorded them as `void@razorpay.com`.

That last number is not a mistake in the export and there is nothing to go and
find. **UPI intent payments never ask the payer for an email**, and that is how
most of your sales were made. There is no address hiding anywhere; Razorpay never
had one. It did not matter at the time, because the old checkout handed the
download straight over on the success page rather than emailing it.

So: **21 of your 37 buyers cannot be asked for a review by email.** Nothing can
change that retrospectively. What the script does instead is give each of those
sales its own anonymous placeholder address, so the purchase still **counts
toward the reader number** on your site even though no invite can be sent. You
end up advertising 37 owners honestly and asking 14 of them (you don't need an
invite) for a review.

> If you ever want those 21 anyway: the Razorpay export has every one of their
> **phone numbers**. A WhatsApp message with their review link would work. That
> is a manual job and I would not bother unless the email round goes well first.

This is already fixed going forward — the current checkout collects an email
before it takes any money, which is why all six recent sales have one.

## 6a. Have both files ready

You have already downloaded both. Put them in the `Payment System` folder and
name them:

- **`payments.csv`** — the Transactions → **Payments** export (has the emails)
- **`orders.csv`** — the Transactions → **Orders** export (has the products)

Give it both. Each carries half the answer and the script joins them on the order
id. If you re-export later, the settings are: **Status = Captured**, date range
starting before your first ever sale, format **CSV**, and **tick "Notes"** if the
dialog offers it.

## 6b. Run the script

Open a terminal in the project folder. Then:

```bash
cd "Payment System" && node backfill-from-razorpay.mjs payments.csv orders.csv --secret=YOUR_RAZORPAY_KEY_SECRET
```

Replace `YOUR_RAZORPAY_KEY_SECRET` with the real one. **This is the one step that
needs your real secret** — the review links are signed with it, and links signed
with anything else are rejected by the worker.

**What good looks like** — very close to this:

    37 paid orders imported.
      15 of them can be emailed a review invite
      21 gave Razorpay no email address — almost always a UPI intent payment…
      skipped 60 not paid (created / attempted / failed / refunded)
      skipped 2 paid blog posts — not a product, nothing to review

followed by the fifteen email addresses. **That printed list is the answer to "who
are my existing buyers."**

If instead it says *"paid orders say WHAT was bought but not BY WHOM"*, you have
given it the Orders export on its own — add `payments.csv`.

It writes three files next to the CSV:

| File | What it is |
|---|---|
| `backfill.sql` | rows to paste into the database |
| `review-invites.csv` | one row per buyer: their email and their own review link |
| `review-invite-email.html` | the email to send them |

## 6c. Load them into the database

Open `backfill.sql` in Notepad, **Ctrl+A**, **Ctrl+C**, and paste it into the D1
console — the same box you used in Part 1. Run it.

This one you *can* paste whole. The file is deliberately written with one
statement per line and not a single `--` comment in it, for exactly the reason
Part 1 explains, so flattening it onto one line does it no harm.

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

**It will have 15 rows.** That is the whole reachable list, and one of them is
you. Do not be disappointed by the size of it — 14 genuine customers asked
properly will out-convert any number of strangers, and a realistic hope is three
or four replies. Three real reviews on a page that currently has none is the
entire difference.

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

# PART 7b — The other half of your list: free downloaders

Part 7's list came out of Razorpay, so it can only contain people who **paid**.
Everyone who took a free download is missing from it — around thirty people.

They are **not** missing from the numbers on your site. The moment the worker
emails somebody their free download it also writes them into the database, so
they have been counted since the day they downloaded. Nothing to fix there. They
have just never been *asked* for a review.

**Before you do this, know what it buys you.** These people can only rate the
free thing they took — the Power Sector screen and the Triveni preview. Their
reviews appear on the pitch-deck page and nowhere else. It puts no stars on
anything you sell. It is worth doing because the pitch-deck page is where most
people meet you first, but do not expect it to move the shop.

## 7b-1. Get the list out of the database

D1 console. One line, no comments, exactly as below:

    SELECT DISTINCT email, product FROM orders WHERE status = 'paid' AND kind = 'free' AND email NOT IN (SELECT email FROM orders WHERE kind = 'product') ORDER BY email;

That last bracket is what keeps anybody who later bought something out of this
list — they are already getting Part 7's email, and two "rate it" notes in one
week reads as spam even when both are honest.

Export the result as CSV. Save it next to the scripts as `free-downloads.csv`.

## 7b-2. Turn it into links

    node review-invites-from-d1.mjs free-downloads.csv --secret=YOUR_KEY_SECRET --exclude=review-invites.csv

Same secret as Part 6. It prints how many people it found and what each will be
asked to rate, and writes two files:

| File | What it is |
|---|---|
| `review-invites-free.csv` | one row per person with their own review link |
| `review-invite-free-email.html` | the email for them — different wording |

## 7b-3. Send it as its own campaign

Import `review-invites-free.csv` as a **separate Brevo list**, and paste
`review-invite-free-email.html` as that campaign's body.

> **Do not merge the two lists.** The buyers' email says "what you bought"; this
> one says "what you downloaded". Each is a lie to the other group, and being
> told you bought something you did not is exactly the kind of small wrongness
> that makes somebody unsubscribe.

Delete both files once it has gone out, same as Part 7.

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

- **In each product page's hero**, as a third block beside the buy button:
  `★★★★☆ 4.8 (4 reviews)` over `12 buyers · Read them →`. Click it and the page
  scrolls to the reviews. Before the first review lands it reads `No reviews
  yet · 12 buyers · Be the first →`, and if nobody owns the thing at all it is
  not drawn — an empty rating box only advertises that nobody has bought this.
- **Under each product page** — the average, the 5-to-1 star breakdown, every
  review, and the form to write one.
- **Under every product card** on the Products page:
  `★★★★☆ 4.6 (5) · 14 buyers`. A card for a product sold at two tiers shows
  both tiers' ratings together, not half of them.
- **Beside the filter chips on the Products page**, as a running total for
  whatever the chips have left on screen. On "Everything" it is the whole shop;
  click "Sector" and it becomes the sector's own average and its own people.
  It only ever describes the cards below it, so anyone who doubts it can add
  the card chips up by hand and get the same answer.
- **A strip of the best ones on the homepage.** It stays completely hidden until
  there is something to show, so an empty shop never advertises the fact.
- **Inside the checkout popup** — the best review for whatever is being bought,
  right above the Continue button.
- **On your library page** — a one-tap rating row for each thing someone owns.
- **In Google's search results**, once Google re-crawls.

## Who is allowed to review, and how long it takes them

Only someone whose email matches a real order — paid or free download. A
stranger typing in any other address is told no and nothing is written.

**Somebody who does match is published on the spot.** They pick the stars, type
a name and the email they bought with, and it is live. That is the whole thing.

It used to be stricter: the review was held back and a confirm link was emailed
to that address, so nobody could post in a customer's name. On paper that was
the right call. In practice it asked a person to type a review, leave the site,
open their inbox, click a link, come back, **type the whole thing again**, and
send — five steps across two devices, and almost nobody finishes that. A review
section with no reviews in it protects nothing.

What guards it now:

- The address still has to match a real order, so this is not open to the
  internet. It is open to people who know one of your customers' addresses.
- Posting again with the same address **replaces** that person's review instead
  of adding a second one, so the worst case is one wrong review on one product.
- Anything at all can be deleted from the admin page in two clicks.

**Anyone can change their own review at any time.** Same email, same product,
post again — the old one is replaced. The form fills itself in with what that
browser wrote last time, so most people are editing rather than retyping. That
also works from a different device or browser; the prefill is a convenience,
the replacement is the rule.

## That number beside the stars

It says **buyers**, everywhere on the site, for everybody who has the thing —
people who paid and people who took a free download, in one figure. Product
pages, the cards, the hero block, the running total beside the filter chips:
one number, one word, no exceptions and nothing to think about.

That is Ganesh's call, made deliberately. The alternative the site carried for
one day — buyers, downloads and owners as three separate words depending on
what was being counted — was more precise and read like an accountant had
written the shop. The database still keeps the two apart (the worker returns
both figures; the site simply shows the total), so if the paid-only number is
ever wanted back, it is one function in `main.js` — `ownersLabel()` — and
nothing else.

Two products sold at two tiers each — the checklist with and without the AI
skill, the Playbook with and without the scanner, the Field Guide and its
bundle — count their people **once, not twice**. Somebody who bought the base
edition and upgraded is one person in two database rows, and adding them would
be counting the same customer twice. Their reviews, though, do add: nobody
writes the same review twice.

## The bars under the stars are buttons

Under the average on every product page there is the usual 5→1 breakdown. Each
row is clickable: press **1★** and the list below shows only the one-star
reviews, press it again and the full list comes back.

It is there because that is what a careful buyer does. They do not read the
five-star reviews; they go straight to the worst one to find out what they are
in for. Making them scroll for it does not stop them looking — it just makes
the page feel like it is hiding something. A row with nothing behind it stays
on screen but does not respond, so the shape of the distribution still reads at
a glance.

---

## Taking a bad review down — or letting someone redo it

    https://shop-worker.winxyz.workers.dev/admin/reviews

No key in the address any more — that was what kept locking you out. You get a
password box; type the `ADMIN_KEY` you set in Part 2 and press **Open**. It
remembers you for twelve hours.

Every review, with three buttons. **The two removal buttons are not the same
tool, and picking the wrong one is the thing that will waste your afternoon:**

| Button | What it does | Use it when |
|---|---|---|
| **Hide** | Takes it off the site and keeps the row. The author **cannot** put it back by posting again. | The review is abusive or spam and you want it gone for good. |
| **Delete** | Removes the row entirely, which frees that person to write a fresh one. | A friend meant five stars and tapped one. This is the one you want. |
| **Pin** | Puts one at the top of its product page and makes it the one quoted on the homepage. | You have a review worth leading with. |

Delete asks you to confirm, because it cannot be undone.

**Why Hide is not enough for a mis-tap.** One review per person per product is
enforced by the database. Hide leaves the row sitting there, deliberately
un-revivable — otherwise the Hide button would last exactly as long as it took
an abusive reviewer to press Post again. So the person whose star you hid can
post all they like and nothing appears. Delete the row and they are a new
reviewer again.

**On the password box, and why it replaced the old secret address.** The page
used to refuse a wrong key by pretending not to exist — a blank "not found",
for you and for a stranger alike. The idea was that an address nobody knows is
an address nobody attacks. What actually guards this page is the key; the
secrecy was doing no work, and it cost three days of "the admin page is still
not working" with no way to tell a wrong password from a mangled one from a
missing setting. Now it asks, and it answers. See Part 2 for the list of
characters that were quietly destroying the key on its way through the address
bar.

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
| `/admin/reviews` will not let you in | the key is right but was mangled in the address bar | stop putting it in the address. Open `/admin/reviews` bare and use the password box |
| `/admin/reviews` says ADMIN_KEY is not set | the secret was never added to the worker | Part 2, then Deploy |
| a review shows the wrong number of stars | reviews filed before the star picker was fixed | Part 5b — Delete them and ask for a re-rate |
| the ₹399 Scanner tier sends a broken link | `SSS-Scanner-Bot.zip` is not in the R2 bucket | Part 3b |
| The script says "no email anywhere" | you gave it Orders on its own | add `payments.csv` — see Part 6a |
| Only 15 people in the invite list | 21 of your sales were UPI, which never captured an email | nothing to fix — see Part 6 |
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
