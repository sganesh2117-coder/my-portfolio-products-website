# The Study Material Collector — how to use it

*Ships with The Master Investment Checklist (2026 Edition).*

---

## What this is

The checklist tells you **which questions to ask**. This tool solves the other half of the
problem: **finding the documents that answer them**.

For a single Indian listed company, that means annual reports going back decades,
prospectuses and offer documents, concall transcripts, credit-rating rationales, regulator
orders, court records, patent filings, standards, trade data and industry datasets —
scattered across a dozen portals that each fail in their own particular way.

The Study Material Collector goes and gets them. Name a company, and it works through the
checklist's own spine — industry, then business, competition, technology, risk — collecting
and verifying sources into an organised research library on your own disk.

It is built to save you the fifty-plus hours of searching, downloading and filing that
otherwise sit between you and a first honest opinion.

## What it is *not*

**It is a collector, never an analyst.** This is the single most important thing to
understand about it.

It will not summarise a document, rate a company, form a view, or tell you whether something
is a good investment. It finds sources, verifies they are what they claim to be, files them
where you can find them again, and tells you honestly what it could not find.

That restraint is deliberate. A checklist is only worth something if the judgement at the end
is genuinely yours. A tool that pre-digests the evidence quietly makes the decision for you.

---

## Installing it

### Option A — Claude Code (recommended)

This is what it was built for.

1. Unzip the `AI-Skill` folder from your download.
2. Copy the `study-material-collector` folder into your skills directory:
   - **Windows:** `C:\Users\<you>\.claude\skills\`
   - **macOS / Linux:** `~/.claude/skills/`
3. Restart Claude Code.
4. Type `/study-material-collector` or simply ask: *"Collect the study material for
   Triveni Turbine."*

### Option B — any other capable AI

The skill is plain text. There is nothing magic in the packaging.

Open `SKILL.md`, paste its contents into your assistant of choice as the system or opening
instruction, then name your company. You lose the helper scripts (which automate downloading
and verification), so you will be doing more of the fetching by hand — but the *method*, the
source atlas and the ordering all still work.

Assistants with browsing or file access will get much further than those without.

---

## A worked example

Say you want to research **Triveni Turbine Ltd**.

**1. Start it.**

> Collect the study material for Triveni Turbine Ltd (NSE: TRITURBINE).

**2. Gate 1 — applicability.** It will come back with a list of checklist areas it thinks do
*not* apply to this company, and ask you to sign off. A capital-goods manufacturer has no
loan book, so the banking-specific forensics are irrelevant; saying so up front stops it
hunting for documents that were never going to exist.

Read this list properly. It is the one point where your judgement shapes everything after.

**3. It runs six phases**, following the checklist's order rather than working outward from
the company's own website. Industry and independent sources come first, deliberately — so
you meet the sector on neutral terms before you read the company's account of itself.

**4. Progress is reported in questions, not files.** You will see things like *"142 of 594
items now answerable"* rather than *"downloaded 87 PDFs"*. A hundred documents that answer
nothing is not progress.

**5. You get a library**, plus a set of documents that tell you what you are holding:

| File | What it tells you |
|---|---|
| `MANIFEST` | Every source collected, verified, with where it came from |
| `GAPS` | What could **not** be found, and what was tried — read this one |
| `SOURCING-PLAN` | Which source types can answer which checklist items |
| `APPLICABILITY` | What was excluded at Gate 1, and why |
| `READING-ORDER` | The order to read it all in |
| `MONITORING` | What to keep watching after you have a position |

**6. Then you do the work.** Open the checklist, follow `READING-ORDER`, and answer the 594
items yourself. That was always the point.

---

## Why 594 questions don't need 594 documents

A common first reaction is that this must involve thousands of files. It does not, because
the checklist's items ask for six different kinds of evidence:

- **DOC** — a document has to be found and read
- **DATA** — a figure from a dataset or filing
- **COMPUTED** — you calculate it from data already collected (**271 items**)
- **INTERVIEW** — someone has to be spoken to (scuttlebutt)
- **OBSERVE** — you go and look at something yourself
- **SELF** — a question about *you*: your competence, your biases, your process (**163 items**)

More than two-thirds of the checklist is either computed from material already in hand or is
a question only you can answer. The collector targets the DOC and DATA items, which is where
the genuine legwork lives.

---

## The one gotcha worth knowing

Several Indian regulatory portals serve documents over connections that corporate antivirus
and TLS-inspecting proxies dislike. If downloads start failing in bulk with certificate or
handshake errors, that is almost always what is happening — not a bug in the tool.

Try it on a home connection, or add an exception for the portal in question. The skill's own
`README.md` covers this in more detail, and `scripts/smoke_test.py` will tell you which
portals are reachable from where you are sitting right now. Run it first if you want to know
before you start.

---

## Honest limits

- **Indian listed companies only.** The source atlas, the portal knowledge and the India
  layer are all built around that. It will not do the same job on a US or European name.
- **Portals change.** Indian regulatory sites are rebuilt without notice. When a route
  breaks, the skill is designed to log a NOT-FOUND and keep going rather than stall — check
  `GAPS` and fill those by hand.
- **NOT-FOUND is a real answer.** The tool is built never to claim coverage it does not have.
  An honest gap you know about is worth far more than a library that looks complete and
  isn't.
- **It cannot make you read.** It removes the hunting. The reading, the thinking and the
  decision remain entirely yours — which is the whole idea.

---

*Questions: iamgani.com · Educational content, not investment advice.*
