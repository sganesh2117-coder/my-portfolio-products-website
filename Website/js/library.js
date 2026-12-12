/* ============================================================
   PURCHASE LIBRARY — the script for /my-library only (kept off
   main.js: this page is the only caller, so there's nothing to
   share). A file rather than an inline <script>, so the site's
   Content-Security-Policy (Website/_headers) needs no exception.

   Two independent flows share this one page:

   1. Email-request form (#library-request): visitor enters an
      email, we POST it to the shop worker's /library route. That
      route ALWAYS returns the same {ok:true} shape whether or not
      the email has ever bought anything — deliberately, so an
      attacker probing addresses can't learn which ones are real
      customers (see the comment above handleLibraryPost in
      Payment System/shop-worker.js). This script honours that: no
      matter how the fetch settles — success, a {ok:false} body, a
      non-JSON body, or a dead network — the SAME generic line is
      shown. There is no per-branch messaging to accidentally leak,
      and no wireLeadCapture() call either: that helper hardcodes
      POST .../lead and calls onSuccess only on {ok:true} (see its
      doc-comment in main.js), which is exactly the branching this
      flow must not do. A few lines of bespoke fetch wiring here
      keep the anti-enumeration contract airtight instead of
      stretching a shared helper to fit a shape it wasn't built for.

   2. Magic-link landing (?t=<token>): the emailed link points back
      at this same page with a token in the query string. On load,
      if that param is present, the request form is hidden and we
      call GET /library?t=... instead, rendering whatever paid
      orders come back (or a clear "expired" message that falls
      back to showing the request form again).
   ============================================================ */
document.addEventListener("DOMContentLoaded", function () {
  var api = (CONFIG.shopWorkerUrl || "").replace(/\/+$/, "");

  var requestSection = document.getElementById("library-request");
  var form = document.getElementById("libraryForm");
  var emailInput = document.getElementById("libraryEmail");
  var btn = document.getElementById("libraryBtn");
  var status = document.getElementById("libraryStatus");
  var resultsSection = document.getElementById("library-results");
  var resultsBody = document.getElementById("library-results-body");

  var GENERIC_SENT = "If that email has any purchases, a link is on its way.";

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function formatDate(ms) {
    var d = new Date(ms);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  /* Amounts arrive in the smallest currency unit (paise / cents) —
     same convention field-guide.html's checkout uses when it talks
     to Razorpay. There's no client-side money formatter anywhere
     else on the site to share (the live ₹/$ price swap on other
     pages is server-driven text, never computed in the browser),
     so this is a small, local one. */
  function formatMoney(amount, currency) {
    if (!amount) return "Free";
    var value = amount / 100;
    var shown = value % 1 === 0 ? String(value) : value.toFixed(2);
    if (currency === "INR") return "₹" + shown;
    if (currency === "USD") return "$" + shown;
    return (currency || "") + " " + shown;
  }

  /* The shop worker has no catalog endpoint — /library only ever
     returns each order's raw product key (see handleLibraryGet in
     Payment System/shop-worker.js: id/product/amount/currency/
     paid_at, nothing else). This maps the couple of keys we know
     about today to the friendly names shown elsewhere on the site,
     and falls back to a readable version of the key itself for
     anything else, so a future product never renders as blank. */
  var PRODUCT_NAMES = {
    deck: "70 Indian Power Stocks, Screened",
    book: "The Indian Power Sector — A Value Investor's Field Guide",
    bundle: "Indian Power Sector Field Guide — Complete Bundle",
    "ttl-preview": "Triveni Turbine — Dossier Preview",
    ttl: "Triveni Turbine — Full Report Kit",
    checklist: "The Master Investment Checklist",
    "checklist-ai": "The Master Investment Checklist + AI Skill",
    "bundle-ttl-checklist": "Deep Dive + Checklist",
    "bundle-book-ttl": "Field Guide + Deep Dive",
    "bundle-book-checklist": "Field Guide + Checklist",
    "bundle-complete": "The Complete Research Library",
    buybacks: "Indian Buybacks Decoded",
    "buybacks-data": "Indian Buybacks Decoded — Data Edition",
    epc: "Solar, Wind & BESS EPC Decoded",
    "epc-data": "Solar, Wind & BESS EPC Decoded — Book + Data",
    "epc-sample": "Solar, Wind & BESS EPC Decoded — Free Sample",
    "book-sample": "The Indian Power Sector Field Guide — Free Sample",
    "buybacks-sample": "Indian Buybacks Decoded — Free Sample",
    "checklist-sample": "The Master Investment Checklist — Free Sample",
    td: "Transmission, Distribution & Transformers Explained",
    "td-map": "India T&D Equipment Map (PDF + Excel)",
    "td-both": "Transmission, Distribution & Transformers — Report + Map",
    "td-sample": "Transmission, Distribution & Transformers — Free Sample",
    "power-map": "The Indian Power Sector, Mapped (PDF + Excel)",
    "bundle-research-v3": "The Research Starter",
    "bundle-research-v4": "The Research Starter",
    "bundle-ultimate-v4": "The Complete Research Library",
    "bundle-energy": "The Power Sector Bundle",
    "bundle-ultimate-v3": "The Complete Research Library"
  };
  function productName(key) {
    if (PRODUCT_NAMES[key]) return PRODUCT_NAMES[key];
    return String(key || "Purchase").replace(/[-_]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  /* Re-download capability: the /library response (as the worker
     stands today) carries no download token or URL per order — only
     /checkout's and /webhook's receipt emails mint one, via a secret
     only the worker holds, so this page cannot construct a valid
     /download?t= link on its own. This checks defensively for a few
     plausible field names in case a later change to shop-worker.js
     adds one (downloadUrl, download_url, or a raw token to build the
     URL from) and otherwise points to the contact form so nobody
     lands on a dead button. */
  function downloadMarkup(o) {
    /* A bundle order delivers several files, and the worker returns them as
       `downloads` (one signed link each) alongside the single downloadUrl.
       One button per file, or the buyer assumes the first link is all they
       bought. */
    if (o.downloads && o.downloads.length > 1) {
      return o.downloads.map(function (d) {
        return '<a class="btn btn--solid" style="margin: 0.35rem 0 0;" href="' + escapeHtml(d.url) +
               '" target="_blank" rel="noopener">' + escapeHtml(d.name) + ' <span class="arrow">→</span></a>';
      }).join("");
    }
    var url = o.downloadUrl || o.download_url || o.url || null;
    if (!url && o.token) url = api + "/download?t=" + encodeURIComponent(o.token);
    if (url) {
      return '<a class="btn btn--solid" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">Download <span class="arrow">→</span></a>';
    }
    var ref = o.id ? " (quote order " + escapeHtml(String(o.id)) + ")" : "";
    return '<a class="link-arrow" href="/contact">Ask for a fresh copy' + ref + ' <span class="arrow">→</span></a>';
  }

  /* The lowest-friction place on the whole site to ask for a review: the
     visitor is holding a valid library token, so the worker takes the rating
     as proven and publishes it at once — no email round trip, no second
     click. A bundle is rated by its first component, because "Every Tool &
     Skill" is not a thing anyone has an opinion about; the tools are. */
  function reviewMarkup(o) {
    var target = (o.downloads && o.downloads.length && o.downloads[0].id) || o.product;
    var stars = "";
    for (var n = 1; n <= 5; n++) {
      stars += '<button type="button" class="lib-star" data-rate="' + n + '" ' +
               'aria-label="' + n + ' star' + (n > 1 ? "s" : "") + '">★</button>';
    }
    return '<div class="lib-rate" data-rate-product="' + escapeHtml(target) + '">' +
             '<span class="micro-label">Rate it</span>' +
             '<span class="lib-stars">' + stars + "</span>" +
             '<input type="text" class="lib-name rv-input" maxlength="60" placeholder="Name to show" aria-label="Name to show with your review">' +
             '<span class="lib-rate-note" aria-live="polite"></span>' +
           "</div>";
  }

  function orderCard(o) {
    return (
      '<div class="card">' +
        '<span class="badge">' + escapeHtml(formatDate(o.paid_at)) + '</span>' +
        '<h3 style="margin-top: 0.6rem;">' + escapeHtml(productName(o.product)) + '</h3>' +
        '<div class="shop-card-foot" style="margin-top: 1rem;">' +
          '<span class="price-tag">' + escapeHtml(formatMoney(o.amount, o.currency)) + '</span>' +
          downloadMarkup(o) +
        '</div>' +
        reviewMarkup(o) +
      '</div>'
    );
  }

  /* One delegated handler for every star on the page. A rating alone is a
     complete review -- asking for prose before accepting a click is how you
     end up with no ratings at all -- so the note afterwards invites a
     comment on the product page rather than demanding one up front. */
  document.addEventListener("click", function (e) {
    var star = e.target.closest ? e.target.closest(".lib-star") : null;
    if (!star) return;
    var box = star.closest(".lib-rate");
    var nameEl = box.querySelector(".lib-name");
    var note = box.querySelector(".lib-rate-note");
    var rating = Number(star.getAttribute("data-rate"));

    // Light the stars first, whatever happens next: the click must feel
    // like it landed even if the name is still missing.
    box.querySelectorAll(".lib-star").forEach(function (s, i) {
      s.classList.toggle("is-on", i < rating);
    });

    // Remembered across cards, so rating four things is four clicks and one
    // bit of typing rather than four.
    try {
      if (!nameEl.value) nameEl.value = localStorage.getItem("reviewName") || "";
    } catch (err) { /* private mode */ }

    if (!nameEl.value.trim()) {
      note.textContent = "Add the name to show, then tap a star.";
      nameEl.focus();
      return;
    }
    try { localStorage.setItem("reviewName", nameEl.value.trim()); } catch (err) {}

    note.textContent = "Saving…";
    fetch(api + "/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        t: token,
        product: box.getAttribute("data-rate-product"),
        rating: rating,
        name: nameEl.value.trim()
      })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        note.textContent = res.ok
          ? "Thanks — posted. Add a few words on the product page if you have them."
          : (res.d.error || "That didn't save.");
      })
      .catch(function () { note.textContent = "Couldn't reach the server."; });
  });

  function renderOrders(orders) {
    if (!orders || !orders.length) {
      resultsBody.innerHTML = '<p class="text-muted">No purchases found for this link.</p>';
      return;
    }
    resultsBody.innerHTML = '<div class="grid-2">' + orders.map(orderCard).join("") + '</div>';
  }

  function showExpired() {
    resultsSection.hidden = true;
    requestSection.hidden = false;
    status.textContent = "This link has expired — request a new one below.";
  }

  /* ---------- Magic-link landing: ?t=<token> ---------- */
  var token = new URLSearchParams(window.location.search).get("t");

  if (token) {
    requestSection.hidden = true;
    resultsSection.hidden = false;
    resultsBody.innerHTML = '<p class="text-muted">Loading your purchases…</p>';

    if (!api) {
      // Shop worker not deployed yet — nothing to fetch from.
      resultsBody.innerHTML = '<p class="text-muted">The purchase library isn\'t available yet — check back shortly.</p>';
    } else {
      fetch(api + "/library?t=" + encodeURIComponent(token))
        .then(function (r) {
          return r.json().then(
            function (d) { return d; },
            function () { return null; } // body wasn't valid JSON
          );
        })
        .then(function (d) {
          if (d && d.ok) {
            renderOrders(d.orders);
          } else {
            showExpired();
          }
        })
        .catch(function () {
          showExpired();
        });
    }
  } else {
    /* ---------- Email-request form ---------- */
    if (!api) {
      // Same degrade-gracefully convention as every other form on the
      // site: disable rather than let a fetch to an empty URL fail ugly.
      emailInput.disabled = true;
      btn.disabled = true;
      status.textContent = "Coming soon — check back shortly.";
    } else {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var email = emailInput.value.trim();
        if (!email) return;

        emailInput.disabled = true;
        btn.disabled = true;
        btn.textContent = "Sending…";

        // Deliberately does not branch on the fetch's outcome — success,
        // a {ok:false} body, a bad-JSON body, or a network failure all
        // show the exact same line. Anything else would let a visitor
        // (or an attacker scripting this form) tell a real customer
        // email apart from one that's never bought anything, which is
        // precisely what the worker's identical-response contract exists
        // to prevent.
        function settle() {
          status.textContent = GENERIC_SENT;
        }

        fetch(api + "/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email })
        })
          .then(settle, settle);
      });
    }
  }
});
