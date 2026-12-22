# DealDesk

[![CI](https://github.com/CoolSubash/intern-build-challenge/actions/workflows/ci.yml/badge.svg)](https://github.com/CoolSubash/intern-build-challenge/actions/workflows/ci.yml)

Helps a real estate investor turn 40 weekly listings into the 3 worth a closer look, with every number explained.

**Live app:** https://intern-build-challenge.vercel.app (no login)
**API:** https://intern-build-challenge.onrender.com · [health](https://intern-build-challenge.onrender.com/api/health) · [interactive docs](https://intern-build-challenge.onrender.com/docs)
**Track:** 1. Investor Marketplace
**Video walkthrough:** https://youtu.be/NVTeWEK0tf0 (3:16)

> The API runs on Render's free plan and sleeps after ~15 idle minutes. If the first load says the server is waking up, wait 30–60 seconds.

![Stack](https://img.shields.io/badge/stack-React%20%2B%20TypeScript%20%7C%20FastAPI%20%7C%20PostgreSQL-0f172a)

## For reviewers: everything the challenge asks for

| Item | Where |
| --- | --- |
| Track | **1. Investor Marketplace** ([brief](tracks/01-investor-marketplace.md)) |
| Live app | https://intern-build-challenge.vercel.app (no login, works on a phone) |
| API | https://intern-build-challenge.onrender.com ([health](https://intern-build-challenge.onrender.com/api/health), [interactive docs](https://intern-build-challenge.onrender.com/docs)) |
| Repo | https://github.com/CoolSubash/intern-build-challenge |
| Video (3–5 min) | https://youtu.be/NVTeWEK0tf0 (3:16, on the live site) |
| AI interaction history | [docs/ai-history/](docs/ai-history/): [prompt log](docs/ai-history/PROMPTS.md) and the [full transcript](docs/ai-history/claude-code-transcript.md) |
| AI log (one page) | [AI_LOG.md](AI_LOG.md) |
| Decision log (one page) | [DECISION_LOG.md](DECISION_LOG.md) |
| Submission details | [SUBMISSION.md](SUBMISSION.md), filled in from [`templates/SUBMISSION.md`](templates/SUBMISSION.md) |
| Everything as PDF | [docs/pdf/DealDesk-Documentation.pdf](docs/pdf/DealDesk-Documentation.pdf) (one file), or each document in [docs/pdf/](docs/pdf/) |

### The floor (every track)

- [x] **A deployed URL that works when clicked, no login wall.** Frontend on Vercel, API on Render, database on Neon.
- [x] **One core user flow, end to end.** Ranked deals → the Top 3 and why → open a deal, try the what-if sliders → save it as a Flip or Rental → compare on the Shortlist. See [What I built](#what-i-built).
- [x] **Real persistence.** Bookmarks, notes, plans, assumptions and corrections are stored in PostgreSQL (Neon). They survive a page refresh and a redeploy, which was checked on the live site.
- [x] **A usable mobile layout.** Checked at 320, 390, 768, 1024 and 1280 px with no sideways scrolling. Filters become a bottom sheet and the Shortlist becomes cards on phones.
- [x] **Tests for the core logic.** 166 tests: the flip and rental math against hand calculations, ranking rules, data-quality rules, the API and the UI. [CI](.github/workflows/ci.yml) runs them on every push. See [Tests](#tests).
- [x] **A public repo with a README a stranger can follow.** This file. [Running locally](#running-locally) is one Docker command.
- [x] **AI interaction history and a one-page AI log.** See the table above.
- [x] **A one-page decision log.** See the table above.
- [x] **A 3–5 minute video walkthrough.** https://youtu.be/NVTeWEK0tf0 (3:16): the problem, the core flow on the live site, a decision and a cut, where the AI was wrong, and what's next.

### Track 1 floor

- [x] **Maya can see the listings and narrow them down fast.** A Top 3 per plan, then every listing ranked, with search and filters for city, max price, min beds, rating and hiding Pending listings.
- [x] **Maya can open one listing and tell in under a minute whether it's a good deal, and why.** A verdict at the top with its reasons, then the formulas with her numbers filled in.
- [x] **Maya can save or shortlist properties, and the shortlist persists.** Stored in PostgreSQL, with the plan it was saved for and an optional note.
- [x] **The return calculations are tested.** [backend/tests/unit/](backend/tests/unit/), checked against hand-worked examples.

### The concepts and open questions in the brief

| The brief asks | Answer | Details |
| --- | --- | --- |
| What makes a good flip versus a good rental? | Separate rules, rankings and Top 3 for each plan; a house can be a good flip and a bad rental. | [Key decisions](#key-decisions), [DESIGN.md](docs/DESIGN.md) |
| At least two return measures, with visible assumptions | Flip: profit, ROI, 70% rule, max offer. Rental: cap rate, cash-on-cash, monthly cash flow, 1% rule. Every assumption is editable on the Assumptions page. | [DESIGN.md](docs/DESIGN.md), the app's deal page |
| Why a single unexplained score isn't trustworthy | No 0–100 score. Ratings come from rules you can read, and every card lists its reasons. | [DECISION_LOG.md](DECISION_LOG.md) |
| How are deals ranked, and how is that explained? | Rating first (Great deal, Worth a look, Pass, Check data), then one stated number (net profit for flips, cash-on-cash return for rentals). The rule is shown on the page. | [DESIGN.md](docs/DESIGN.md) |
| What does Maya compare side by side? | The Shortlist: Flips and Rentals tabs, only the rows that matter for that plan, the best value marked. | the app's Shortlist |
| What if the data is wrong or incomplete? | Broken or Pending listings stay visible with a flag but never make the Top 3. Maya can correct any estimate. | [DECISION_LOG.md](DECISION_LOG.md) |
| What would make her trust it? | Every number traces to a formula and an assumption, plus "what if repairs cost 20% more?" sliders and a sensitivity grid. | the app's deal page |

**Optional ideas from the brief:** side-by-side comparison ✅, sensitivity view ✅, editing listing values (as per-listing corrections) ✅. Not built: saved-search alerts, an admin screen, AI summaries. [Known limitations](#known-limitations) says why.

## The problem

Maya buys houses to flip and to rent. Each week about 40 listings arrive, and she has 10 minutes to decide which 3 deserve a real look. In a spreadsheet the good deals get buried, and a single score with no explanation isn't something she can act on. Flips and rentals are also judged by different numbers.

## What I built

1. **Open the app.** "Look at these first" shows the Top 3 for her strategy (**Flip** or **Rental** toggle, remembered on her device). Each card shows a rating (*Great deal / Worth a look / Pass / Check data*), the headline number and the reasons. Pending listings (already under contract) and listings with broken data are never in the Top 3.
2. **Narrow down** with search, city, max price, beds, rating and "hide pending". The list loads 12 at a time with **Load more** (cursor pagination, so nothing repeats or goes missing even if the ranking changes while she scrolls).
3. **Tap a listing.** She sees both verdicts (flip and rental) with plain-language reasons, then **every number with its formula**, data warnings ("4 beds in 872 sqft, verify"), and a sensitivity grid.
4. **Stress-test.** Sliders move repairs, value after repair and rent up or down from the listing's estimate. Each one shows the resulting dollar amount and says in words whether the change hurts or helps ("20% more than estimated"). Every number updates from the same tested backend math.
5. **Correct the listing.** "Your numbers" overrides ARV, repairs, rent, sqft, beds or baths. The original value is kept and shown.
6. **Save** with ☆. The bookmark remembers **the plan she saved it for**: the Flip or Rental view she was in. Cards show "Saved · Rental". The **Shortlist** has a **Flips** tab and a **Rentals** tab. Each shows only its own houses and only the rows that matter for that plan (no cash-on-cash on the Flips tab), compares houses side by side (one card per house on phones), marks the best value in each row and names the "Best so far". One link moves a house to the other plan. Notes are supported. Removing a house always asks first ("Your note will be deleted too"), on every page.
7. **Assumptions** (the page explains them with a worked example): closing costs, holding months, vacancy, interest rate, and her own "buy box" thresholds. Saving re-scores everything.

Everything (shortlist, notes, overrides, assumptions) is stored in PostgreSQL and survives refreshes and redeploys.

## Key decisions

Full reasoning is in the [decision log](DECISION_LOG.md). The top three:

1. **No hidden score.** Ratings are plain threshold checks against Maya's editable buy box, and the ranking is one visible number per strategy (net profit for flips, cash-on-cash for rentals). Each card says why.
2. **Flip and rental are separate lenses** with different math and different "best" deals. P007 is a top-3 flip but a *Pass* as a rental.
3. **The math lives only in the backend**, as pure, unit-tested functions. Even the what-if sliders call the API, so the UI can never show an untested number.

## Architecture

| Part | Tech | Hosted on | Monthly cost |
| --- | --- | --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router | Vercel (Hobby) | $0 |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic v2 | Render (free web service, Docker) | $0 |
| Database | PostgreSQL 16 | Neon (free) | $0 |

```
Browser ──► Vercel (static SPA) ──VITE_API_URL──► Render (FastAPI) ──DATABASE_URL──► Neon (Postgres)
```

**Why this stack:**
- **React + TypeScript (Vite, Tailwind):** the deal cards, sliders and tabs are reusable components. The API's responses are described as TypeScript types, so the frontend can't use a field that doesn't exist or treat a number as text. Tailwind made the phone layout quick to get right.
- **Python + FastAPI:** the finance math reads almost like the formulas on paper and is easy to unit-test with pytest. FastAPI checks every input (a slider value out of range gets a 422, not a wrong number) and generates the interactive API docs at `/docs`.
- **PostgreSQL:** the data is relational (a bookmark points to one listing, one bookmark per house), so foreign keys and a unique constraint enforce the rules, and it must survive redeploys. Maya's corrections fit in one JSONB column. Neon's free tier doesn't expire.
- **Docker:** one command runs the whole stack for a reviewer, and Render deploys the same image I test locally.
- **Considered and not chosen:** Next.js with the math in TypeScript (I wanted the math in one tested Python module), SQLite (data would be lost on free hosts that reset their disk), and MongoDB (the data has clear relations).

Design doc with formulas and **sequence diagrams**: [docs/DESIGN.md](docs/DESIGN.md). Database design: [docs/DATABASE.md](docs/DATABASE.md).

```
backend/
  app/finance.py        pure deal math (flip + rental)
  app/scoring.py        ratings, reasons, ranking rules
  app/data_quality.py   blocking vs warning checks
  app/explain.py        formula breakdowns shown in the UI
  app/deals.py          service layer (DB + rules → responses)
  app/routers/          HTTP endpoints
  tests/unit/           math, rules, validation
  tests/integration/    real API + real database
frontend/
  src/pages/            Deals, Deal detail, Shortlist, Assumptions
  src/components/       cards, badges, what-if, formula tables
  src/**/*.test.ts(x)   unit + component tests
docker-compose.yml      Postgres + API + nginx-served frontend
```

## Running locally

### Option 1: Docker (everything in one command)

Requires Docker Desktop.

```bash
git clone https://github.com/CoolSubash/intern-build-challenge.git && cd intern-build-challenge
cp .env.example .env            # then set your own POSTGRES_PASSWORD
docker compose up --build
```

- App: http://localhost:8080
- API docs: http://localhost:8000/docs

On first start, the API creates its tables and loads the 30 listings (a copy of `data/properties.json` in `backend/app/seed_data/`).

### Option 2: without Docker (for development)

Requires Python 3.12, Node 22, and a Postgres database (the Docker `db` service on port 5433 works).

```bash
# backend
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql://dealdesk:<your-password>@localhost:5433/dealdesk
uvicorn --factory app.main:create_app --reload        # http://localhost:8000

# frontend (second terminal)
cd frontend
npm ci
npm run dev                                           # http://localhost:5173 (proxies /api to :8000)
```

### Environment variables (names only, never commit values)

| Name | Where | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | backend | Postgres connection string (required) |
| `CORS_ORIGINS` | backend | Comma-separated frontend URLs allowed to call the API |
| `SEED_ON_STARTUP` | backend | `true` loads the sample listings into an empty database |
| `VITE_API_URL` | frontend build | Backend URL in production (blank locally) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `.env` for docker compose | Local database |

Reset the sample data: `docker compose exec backend python -m app.seed --reset`

## Tests

**166 tests: 118 backend (unit + integration, also run on real PostgreSQL) and 48 frontend.**

**CI:** [GitHub Actions](.github/workflows/ci.yml) runs all of them on every push and pull request: ruff and pytest against a real PostgreSQL service, then the frontend typecheck, tests and production build. Deploys aren't done by CI: Render and Vercel redeploy by themselves when `main` changes.

```bash
# Backend, fast (SQLite for integration tests)
cd backend && .venv/bin/pytest

# Backend against real PostgreSQL (uses a separate *_test database)
docker compose --profile test run --rm backend-test

# Frontend
cd frontend && npm test

# End-to-end smoke test against a running stack or a deployed API
./scripts/smoke_test.sh                                   # local docker stack
./scripts/smoke_test.sh https://intern-build-challenge.onrender.com   # deployed
```

What they cover:
- **Finance (unit):** a worked example checked against hand calculations ($100k house → $54,000 flip profit, $10,260 NOI, $498.98 mortgage from a standard amortization table), the 70% and 1% rules, break-even buffers (proved by plugging the buffer back in and getting $0 profit), zero-interest and all-cash edge cases, and what-if scenarios.
- **Scoring (unit):** every rating threshold at its exact boundary, tier-before-metric ranking, Top 3 eligibility (Pending and bad data excluded), and reason text.
- **Data quality (unit):** each blocking and warning rule, including the real seed cases P001 and P029.
- **Pagination (unit + integration):** paging through every page returns each listing exactly once in ranking order (both strategies, with filters); the Top 3 and counts are the same on every page; **no repeats when a listing jumps to #1 mid-scroll**; malformed and wrong-strategy cursors give 400.
- **Shortlist plans and schema upgrade:** plan saved, filtered, changed and not overwritten by a second save; an old v1.0 database gains the plan column on startup and keeps its bookmarks.
- **API (integration):** ranking order, filters, the what-if math through HTTP, overrides that change the math and can be cleared, the shortlist flow (idempotent add, two saves of the same house at once, notes, delete), assumption save and reset, validation errors (422), 404s, and **persistence across an app restart** with no double seeding.
- **Frontend:** formatting, the API client (query building, error messages, network failure), cards never hiding a data warning, "Saved · Flip" labels, the Deals page (top-3 layout, strategy switch remembered, filters sent to the API, saving records the current plan, **Load more sends the cursor**, error and retry), the Shortlist page (Flips/Rentals tabs, only that plan's rows shown, best value highlighted, moving or filing a house), and the Assumptions page (percent ↔ fraction conversion).

## Documentation

**Ready-made PDFs** (diagrams included, no setup needed): [`docs/pdf/`](docs/pdf/). Start with
[`DealDesk-Documentation.pdf`](docs/pdf/DealDesk-Documentation.pdf), which has everything in one file with a table of contents. Each document is also its own PDF.

**Suggested reading order:**

| # | Document | What it answers | Time |
| --- | --- | --- | --- |
| 1 | This README | What it is, how to run it, how it's tested | 5 min |
| 2 | [DECISION_LOG.md](DECISION_LOG.md) | Why it's built this way: the decisions, assumptions and cuts | 5 min |
| 3 | [docs/DESIGN.md](docs/DESIGN.md) | Architecture, every formula, **sequence diagrams** for each user flow (6.1–6.6), the API, pagination, security | 10 min |
| 4 | [docs/DATABASE.md](docs/DATABASE.md) | **Database design:** ER diagram (and how to read it), every column, the real SQL, and normalization from 1NF to BCNF | 10 min |
| 5 | [AI_LOG.md](AI_LOG.md) and [docs/ai-history/](docs/ai-history/) | How AI was used, where it was wrong, and how the work was checked | 5 min |

### Database design in one minute

Three tables, each holding one kind of fact:

```
properties (id PK) ──1 : 0..1── shortlist_items (property_id FK, UNIQUE)      assumption_sets (id = 1)
  a listing, as delivered,        a house Maya saved: her plan and note        her rates and buy box
  + Maya's corrections (JSONB)
```

- **Nothing calculated is stored.** Profit, ratings and rank are worked out when they are read, so changing an assumption can never leave stale numbers behind.
- **Normalization:** all tables meet **BCNF** for the facts they store. Every determinant is a key, including `shortlist_items.property_id`, which is a key because of its `UNIQUE` constraint.
- **Three deliberate exceptions, each explained with the fully normalized alternative:**
  - Maya's corrections, stored as one small JSONB column
  - her assumptions, stored as one small JSONB column
  - city and state kept next to ZIP, because listing data is kept exactly as delivered and flagged, not "fixed"

  See [DATABASE.md, sections 5 and 6](docs/DATABASE.md).

### Rebuilding the PDFs

The PDFs are generated from the Markdown files. Rebuild them after editing any doc:

```bash
./scripts/build_pdf.sh        # needs Node 18+ and Chrome/Chromium; set CHROME_PATH if not found
```

This installs the tool's packages ([`tools/pdf/`](tools/pdf/): marked, mermaid, puppeteer-core) on the first run. It then turns each document into HTML, draws every Mermaid diagram offline, and prints to `docs/pdf/` with the Chrome already on your machine. If any diagram fails to draw, it stops with an error naming the file, so a broken diagram can't slip into the PDFs.

## AI usage

- [AI_LOG.md](AI_LOG.md): tools, the prompts that mattered, where the AI was wrong, and how the work was verified
- [docs/ai-history/](docs/ai-history/): the full prompt log and exported transcript

## Deploying

Live now: frontend on **Vercel**, API on **Render** (Docker), database on **Neon** (PostgreSQL), all free plans. Render and Vercel redeploy by themselves when `main` changes, and [CI](.github/workflows/ci.yml) runs every test on each push.

Step-by-step for Neon + Render + Vercel, with the mistakes to avoid: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Known limitations

### Security

**In place:**
- No secrets in code or git. The database URL and allowed origins come from environment variables, and `.env` is git-ignored.
- Every input is validated by FastAPI/Pydantic: types, ranges and lengths, with unknown fields rejected. Bad input gets a 422, never a wrong number.
- All SQL goes through SQLAlchemy with bound parameters, so there's no SQL injection through user input.
- CORS allows only the Vercel site (and localhost), and only the methods and headers the app uses.
- Encrypted connections: HTTPS on Vercel and Render, and `sslmode=require` to Neon. The API container runs as a non-root user.

**Not in place, and what I'd do:**
- **No login.** The brief asked for no login wall, so anyone with the URL can read and change the shortlist and assumptions. CORS only stops other websites in a browser; it doesn't stop someone calling the API directly. *Next:* accounts (for example Neon Auth or another OAuth provider), with every request tied to a user.
- **No row-level security (RLS).** All rows belong to the one demo user, so there's nothing to separate yet. *Next:* add a `user_id` to shortlist items, assumptions and corrections ([DATABASE.md, section 8](docs/DATABASE.md)). The API filters by user, and Postgres RLS policies (`USING (user_id = current_setting('app.user_id'))`) act as a second line of defence if the API ever forgets a filter.
- **The app connects as the database owner.** *Next:* a least-privilege role that can only read and write the three tables, not change the schema.
- **No rate limiting.** *Next:* a limit per IP or per user in front of the write endpoints.

### Several users at the same time

**Handled:**
- **Saving the same house twice at the same moment:** the database allows only one bookmark per house (`UNIQUE`). The second save gets the existing bookmark instead of an error. This is tested by simulating the race.
- **Scrolling while the ranking changes:** cursor pagination, so no listing repeats or goes missing if someone else's change moves a deal up or down. Tested.
- **Each request runs in its own database session and transaction,** and stale connections are checked before use (Neon closes idle ones).

**Not handled:**
- **Last write wins.** If two people edit the same note, plan, correction or assumptions at once, the later save silently replaces the earlier one. *Next:* a `version` column on each row, with the API returning 409 Conflict when the version a user edited is no longer current (optimistic locking).
- **Shared data.** Everyone shares one shortlist and one set of assumptions, so one person's change re-scores the deals for everyone. Accounts fix this.
- **Screens don't update live.** Someone else's change shows up on the next refresh or refetch.

### Product and scale
- **Estimates are taken at face value** unless Maya corrects them. There are no comps or market data behind ARV or rent.
- **Rental math is simplified:** one expense ratio instead of itemized tax and insurance, and no appreciation, principal paydown or tax effects. Cap rate is measured on all-in cost, not on market value.
- **Free hosting sleeps.** The first load after ~15 idle minutes takes ~30–60 s.
- **No admin screen to add listings.** New listings come from the seed file. Corrections happen through overrides.
- **Schema changes** use one small, tested upgrade step (`app/migrations.py`) on top of `create_all`. Switch to Alembic before the schema changes much more.
- **Some data rules live in the API, not the database:** the allowed plan values (`flip`/`rental`), the override whitelist, and the single assumptions row. The API is the only writer, so this is safe today. `CHECK` constraints are the next step ([DATABASE.md, section 7](docs/DATABASE.md)).
- The challenge brief is kept in [docs/CHALLENGE.md](docs/CHALLENGE.md).
