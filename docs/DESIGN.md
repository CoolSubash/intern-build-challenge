# DealDesk: design

## 1. The user and the job

**Maya** gets about 40 listings a week and has 10 minutes between meetings to pick the 3 worth a closer look.
She invests two ways, and they are judged differently:

| | Flip (renovate and resell) | Rental (buy and hold) |
| --- | --- | --- |
| What she cares about | Dollars left after selling | Cash return every year on the cash she put in |
| Main number | **Net profit** | **Cash-on-cash return** |
| Supporting numbers | ROI, the 70% rule, how far repairs can overrun | Cap rate, monthly cash flow, the 1% rule |
| Biggest risk | Repairs run over, ARV is too optimistic | Rent is too optimistic, vacancy |

The product answers three questions in this order:
1. **Where do I look first?** The Top 3, ranked by one visible number.
2. **Why is this a good deal?** Every rating comes with plain-language reasons, and every number has its formula.
3. **What if the estimates are wrong?** What-if sliders, a sensitivity grid, data warnings, and her own corrections.

## 2. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React + TypeScript SPA<br/>(Vite, Tailwind, TanStack Query)"]
  end
  subgraph Vercel
    Static["Static files<br/>(built SPA)"]
  end
  subgraph Render
    API["FastAPI (Docker)<br/>routers → service → pure finance"]
  end
  subgraph Neon
    DB[("PostgreSQL<br/>properties · shortlist_items · assumption_sets")]
  end
  UI -- "loads app" --> Static
  UI -- "JSON over HTTPS<br/>VITE_API_URL" --> API
  API -- "SQLAlchemy + psycopg<br/>DATABASE_URL" --> DB
```

Locally, `docker compose` runs the same three parts: nginx serves the SPA and forwards `/api` to the FastAPI container, which talks to a Postgres container.

### Backend layers

| Layer | File | Rule |
| --- | --- | --- |
| HTTP | `app/routers/*.py` | Validation (Pydantic), status codes, nothing else |
| Service | `app/deals.py` | Loads rows, applies overrides and assumptions, builds responses |
| Rules | `app/finance.py`, `app/scoring.py`, `app/data_quality.py`, `app/explain.py` | **Pure functions.** No database, no HTTP. This is what the unit tests pin down. |
| Data | `app/models.py`, `app/db.py`, `app/seed.py` | SQLAlchemy models, engine, seed loader |

The math lives **only** in Python. The frontend never recalculates a return. The what-if sliders call the API, so the numbers Maya sees are always the tested ones.

## 3. Data model

> The full database design (every column, the real SQL, how to read the diagram, and the 1NF → BCNF normalization analysis) is in **[DATABASE.md](DATABASE.md)**. This is the summary.

```mermaid
erDiagram
  properties ||--o| shortlist_items : "saved as"
  properties {
    string id PK "P001"
    string address
    string city
    float list_price
    float arv_estimate "estimate"
    float repair_estimate "estimate"
    float rent_estimate_monthly "estimate"
    float beds
    float baths
    float sqft
    int days_listed
    string status "New / Active / Pending"
    json overrides "Maya's corrections, original kept"
  }
  shortlist_items {
    int id PK
    string property_id FK "unique: one bookmark per house"
    text note
    string strategy "flip / rental / null = plan not set"
    datetime created_at
  }
  assumption_sets {
    int id PK "always 1"
    json values "rates + buy-box thresholds"
    datetime updated_at
  }
```

Design choices:
- **Overrides are stored next to the listing, not over it.** The original number is never lost. The UI always shows "Listing says X".
- **Ratings are computed when they are read, not stored.** Change an assumption and all 30 listings are re-scored instantly, with no stale data.
- **Assumptions are one JSON row**, merged onto code defaults. A new assumption added later gets its default without a migration.
- **One shortlist, and each bookmark remembers its plan.** Saving from the Flip view stores `strategy = "flip"`; from the Rental view, `"rental"`. Maya can change it later. Two separate lists were rejected because the same house would need saving twice and keeping in sync. Bookmarks saved before plans existed stay `null` ("Plan not set") instead of being guessed.
- **Schema upgrades** (`app/migrations.py`): `create_all` never alters an existing table, so a small idempotent step adds `shortlist_items.strategy` to databases created by v1.0. It is tested on an old-schema database and runs at every start (a no-op when already applied).

## 4. The math (with defaults)

All defaults are editable on the Assumptions page.

**Flip**
```
repairs_with_contingency = repair_estimate × (1 + 10%)
total_investment = price + price×2% (closing) + repairs_with_contingency + price×1%×6 months (holding)
net_profit       = ARV − ARV×8% (selling) − total_investment
ROI              = net_profit ÷ total_investment
70% rule         = price ≤ 0.70 × ARV − repair_estimate
repair buffer    = net_profit ÷ repairs_with_contingency   (how far repairs can overrun before profit hits 0)
```

**Rental**
```
NOI              = rent×12 × (1 − 8% vacancy − 35% operating expenses)
all_in_cost      = price + closing + repairs_with_contingency
cap rate         = NOI ÷ all_in_cost          (on all-in cost, because the house needs work first)
mortgage         = standard amortization on 75% of price, 7%, 30 years
cash_flow        = NOI − 12 × mortgage
cash_invested    = 25% down + closing + repairs_with_contingency
cash-on-cash     = cash_flow ÷ cash_invested
1% rule          = monthly rent ≥ 1% of all_in_cost
```

**Ratings (Maya's buy box)**

| | Great deal | Worth a look | Pass |
| --- | --- | --- | --- |
| Flip | profit ≥ $30k **and** ROI ≥ 15% | profit ≥ $15k **and** ROI ≥ 8% | otherwise |
| Rental | cash-on-cash ≥ 10% **and** cap ≥ 8% | cash-on-cash ≥ 5% **and** cash flow > 0 | otherwise |

**Ranking:** rating tier first, then the strategy's main number (net profit or cash-on-cash).
**Top 3:** the first three listings that are Great or Worth a look, **not Pending** (already under contract), and **not blocked by bad data**.

## 5. Data quality

| Severity | Examples | Effect |
| --- | --- | --- |
| **Blocking** | Missing price/ARV/repairs/rent, price under $10,000, sqft under 300 or over 15,000 | Rated **Check data**, never in the Top 3 |
| **Warning** | Baths > beds, under 250 sqft per bedroom, ARV below price, rent outside 0.3%–3% of price, repairs over 75% of price | Still rated, and the warning is shown on the card and the detail page |

In the seed data this flags **P029** (4 beds in 872 sqft) and **P001** (2 beds, 3 baths). Maya can correct a value under "Your numbers", and the warning clears.

## 6. Sequence diagrams

### 6.1 Morning triage: open the app and see the Top 3

```mermaid
sequenceDiagram
  actor Maya
  participant UI as React SPA
  participant API as FastAPI
  participant Svc as deals service
  participant Rules as finance + scoring + data_quality
  participant DB as PostgreSQL

  Maya->>UI: Open DealDesk (strategy remembered: Flip)
  UI->>API: GET /api/deals?strategy=flip
  API->>Svc: list_deals(flip, filters)
  Svc->>DB: SELECT assumption_sets WHERE id=1
  Svc->>DB: SELECT properties + shortlist_items
  loop each listing
    Svc->>Rules: check_property(values with overrides)
    Svc->>Rules: analyze_flip / analyze_rental
    Svc->>Rules: verdict_for(strategy) → rating + reasons
  end
  Svc->>Svc: sort by (rating tier, net profit), pick Top 3 (skip Pending / blocked)
  API-->>UI: 200 {top_picks, deals[rating, reasons, notes, metrics]}
  UI-->>Maya: "Look at these first" + ranked cards
```

### 6.2 Understand one deal and stress-test it

```mermaid
sequenceDiagram
  actor Maya
  participant UI as React SPA
  participant API as FastAPI
  participant Rules as finance + scoring
  participant DB as PostgreSQL

  Maya->>UI: Tap a card
  UI->>API: GET /api/deals/P021
  API->>DB: SELECT property, shortlist item, assumptions
  API->>Rules: analyze + verdicts + formula steps + sensitivity grid
  API-->>UI: 200 detail
  UI-->>Maya: Flip and rental verdicts, reasons, step-by-step math
  Maya->>UI: Drag "Repairs" to +20% (shows $32,400, "20% more than estimated")
  Note over UI: debounced 200 ms
  UI->>API: GET /api/deals/P021?repair_adj=0.2
  API->>Rules: same functions on adjusted inputs (nothing saved)
  API-->>UI: 200 detail (scenario applied)
  UI-->>Maya: Every number updates + "what-if" banner
```

### 6.2b Scroll the list (cursor pagination)

```mermaid
sequenceDiagram
  actor Maya
  participant UI as React SPA
  participant API as FastAPI
  participant DB as PostgreSQL

  UI->>API: GET /api/deals?strategy=flip&limit=12
  API->>DB: load listings, assumptions
  API->>API: score + sort ALL filtered listings by (tier, metric, id)
  API-->>UI: top_deals (always the true Top 3), deals 1–12, count 30, next_cursor = "after #12"
  Maya->>UI: Edits an estimate: P010 jumps to #1
  Maya->>UI: Tap "Load 12 more"
  UI->>API: GET /api/deals?strategy=flip&limit=12&cursor=…
  API->>API: decode cursor → position (tier, profit, id) of item #12
  API->>API: re-score, keep only items ranked AFTER that position
  API-->>UI: deals 13–24, next_cursor
  Note over UI,API: No repeats and no skipped listings, even though the ranking changed.<br/>With offset (skip 12) everything after P010's old spot would shift by one.
```

### 6.3 Shortlist a deal (persisted, with its plan)

```mermaid
sequenceDiagram
  actor Maya
  participant UI as React SPA
  participant API as FastAPI
  participant DB as PostgreSQL

  Maya->>UI: Viewing "Rental", taps ☆ Save
  UI->>API: POST /api/shortlist {property_id: "P021", strategy: "rental"}
  API->>DB: property exists?
  alt not found
    API-->>UI: 404
  else already saved
    API-->>UI: 200 existing entry (idempotent, no duplicate)
  else new
    API->>DB: INSERT shortlist_items (strategy = rental)
    API-->>UI: 201 entry
  end
  UI->>UI: invalidate queries → card shows "Saved · Rental", nav badge updates
  Maya->>UI: Open Shortlist, "Rentals" tab
  UI->>API: GET /api/shortlist
  API-->>UI: entries with plan + side-by-side metrics
  UI-->>Maya: rental houses with rental rows only, best value per row highlighted
  Maya->>UI: "Move to flips"
  UI->>API: PATCH /api/shortlist/P021 {strategy: "flip"}
  API->>DB: UPDATE shortlist_items SET strategy = 'flip'
  API-->>UI: 200
  Maya->>UI: Tap ✕ (or the filled ★)
  UI-->>Maya: Popup "Remove 754 Mesquite Dr from your shortlist?" + "Your note will be deleted too"
  alt Cancel, Escape or click outside
    UI-->>Maya: Nothing sent, nothing deleted
  else Remove
    UI->>API: DELETE /api/shortlist/P021
    API->>DB: DELETE shortlist_items WHERE property_id = 'P021'
    API-->>UI: 204
  end
```

### 6.4 Correct bad data or change assumptions

```mermaid
sequenceDiagram
  actor Maya
  participant UI as React SPA
  participant API as FastAPI
  participant DB as PostgreSQL

  Maya->>UI: "Your numbers": sqft = 1872 for P029
  UI->>API: PATCH /api/properties/P029/overrides {sqft: 1872, ...}
  API->>API: validate (Pydantic: known fields only, in range, no negatives)
  API->>DB: UPDATE properties SET overrides = {...}
  API-->>UI: 200 detail (warning cleared, rating recomputed)
  Maya->>UI: Assumptions: interest 7% → 6.5%, Save
  UI->>API: PUT /api/assumptions {...}
  API->>DB: UPSERT assumption_sets id=1
  API-->>UI: 200
  UI->>UI: invalidate all queries → every listing re-scored
  Maya->>UI: "Reset to defaults"
  UI-->>Maya: Popup lists what changes ("Interest rate 6.5% → 7%")
  Maya->>UI: Reset
  UI->>API: POST /api/assumptions/reset
  API->>DB: UPSERT assumption_sets id=1 (defaults)
  API-->>UI: 200
```

### 6.5 Deploy

```mermaid
sequenceDiagram
  actor Dev
  participant GH as GitHub
  participant Render
  participant Vercel
  participant Neon

  Dev->>GH: git push main
  GH-->>Render: webhook
  Render->>Render: docker build backend (runtime stage)
  Render->>Render: start uvicorn on $PORT, health check /api/health
  Render->>Neon: create tables if missing, seed if empty
  GH-->>Vercel: webhook
  Vercel->>Vercel: npm ci && npm run build (VITE_API_URL baked in)
  Vercel-->>Dev: https://<app>.vercel.app
```

### 6.6 App start: create tables, upgrade, seed

Runs every time the API starts, locally or on Render. Every step is safe to repeat.

```mermaid
sequenceDiagram
  participant Host as uvicorn (Render / Docker)
  participant App as FastAPI lifespan
  participant DB as PostgreSQL

  Host->>App: create_app() using DATABASE_URL from the environment
  App->>DB: CREATE TABLE IF NOT EXISTS (properties, shortlist_items, assumption_sets)
  App->>DB: Is shortlist_items.strategy missing? (migrations.py)
  alt old database (v1.0)
    App->>DB: ALTER TABLE shortlist_items ADD COLUMN strategy VARCHAR(10)
    Note over App: logs "Applied schema upgrades: add_shortlist_strategy"
  else already up to date
    Note over App: nothing to do
  end
  opt SEED_ON_STARTUP=true
    App->>DB: SELECT count(*) FROM properties
    alt empty
      App->>DB: INSERT 30 listings from seed_data/properties.json
    else has data
      Note over App: keep it (bookmarks and edits survive redeploys)
    end
  end
  App-->>Host: ready, serving /api
```

## 7. API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness + database check |
| GET | `/api/deals?strategy=flip\|rental&city=&max_price=&min_beds=&rating=&hide_pending=&q=&limit=12&cursor=` | One page of the ranked list (cursor pagination) + the Top 3 + counts. Pass `next_cursor` back as `cursor`; it's `null` on the last page |
| GET | `/api/deals/{id}?arv_adj=&repair_adj=&rent_adj=` | Full analysis, formula steps, sensitivity; optional what-if |
| PATCH | `/api/properties/{id}/overrides` | Save or clear Maya's corrections (`null` clears) |
| GET | `/api/shortlist?plan=flip\|rental\|unset` | Bookmarks, optionally filtered by plan |
| POST | `/api/shortlist` `{property_id, strategy, note}` | Bookmark a house for a plan (idempotent: saving again changes nothing) |
| PATCH / DELETE | `/api/shortlist/{id}` `{note?, strategy?}` | Change note and/or plan / remove |
| GET / PUT | `/api/assumptions` | Read / replace assumptions (validated ranges) |
| POST | `/api/assumptions/reset` | Back to defaults |

Interactive docs: `http://localhost:8000/docs` when running locally.

## 8. Pagination: why cursor, not offset

| | Offset (`?page=3`) | Cursor (`?cursor=…`) ✅ chosen |
| --- | --- | --- |
| Ranking changes between pages (Maya edits an estimate or assumption) | Items shift: repeats and silent skips | Continues from the last item's *position*: no repeats |
| Speed at large scale | Database reads and discards every skipped row | Index seek to the position, same speed on every page |
| Jump to page 7, show "page 3 of 9" | Easy | Not possible (only "next") |
| Fits | Admin tables with page numbers | Feeds and "Load more" on a phone ✅ |

How it works here:
- The order is a total order: **(rating tier ↓, metric ↓, id ↑)**. The id tie-break means two listings with the same profit still have a fixed order.
- The cursor is opaque URL-safe base64 of `{v, strategy, tier, metric, id}` for the last item on the page. The server returns `400` for a malformed cursor or one from the other strategy (a flip cursor means "after this *profit*", which is meaningless when sorted by cash-on-cash).
- **The Top 3, counts and ranks are computed on the whole filtered list, not the page**, so they never change as Maya loads more.
- Honest note: with 30 listings the server still scores every listing per request (scores depend on Maya's live assumptions), so cursors don't save work *yet*. Their value today is correctness. When scores are stored and indexed, the same cursor becomes a SQL keyset query: `WHERE (tier, metric, id) < (:t, :m, :id) ORDER BY … LIMIT 12`.

## 9. Security and configuration

- No secrets in code or git. `DATABASE_URL` and `CORS_ORIGINS` come from environment variables. `.env` is git-ignored, and only `.env.example` (placeholders) is committed.
- CORS allows only the configured frontend origins.
- Every write is validated by Pydantic (types, ranges, unknown fields rejected). Strings are length-capped.
- The container runs as a non-root user.
- SQL only through SQLAlchemy with bound parameters (no string-built queries), so user input can't inject SQL.
- No login, by decision. It is a single-user tool for a demo, and the challenge asks for no login wall. Adding auth is the first item if this becomes multi-user (see the decision log).
- No row-level security yet, because every row belongs to the one demo user. With accounts: a `user_id` on shortlist items, assumptions and corrections ([DATABASE.md, section 8](DATABASE.md)), filtered by the API, plus Postgres RLS policies as a second check. The app should also connect as a least-privilege role instead of the database owner, and writes should be rate-limited.

### 9.1 Concurrency

| Situation | What happens | How |
| --- | --- | --- |
| Two saves of the same house at once | One bookmark; the second request gets it back (200), not an error | `UNIQUE (property_id)` plus catching the constraint error and rolling back. Tested by simulating the race |
| Ranking changes while someone scrolls | No repeats, no skipped listings | Cursor pagination (section 8). Tested |
| Two edits to the same note, plan, correction or assumptions | **Last write wins**, silently | Not handled. Next: a `version` column and 409 Conflict (optimistic locking) |
| Database drops an idle connection | Reconnects transparently | `pool_pre_ping`, one session and transaction per request |

## 10. Interface rules

- **Ask before deleting saved work, and only then.** One shared `ConfirmDialog` (role `alertdialog`) is used for removing a house and for both resets. It says what will be lost, Cancel has focus first, and Escape or a click outside cancels. Saving and other one-tap, reversible actions never ask (decision 8 in the [full decision log](appendix/DECISION_LOG_FULL.md)).
- **Show money, not just percentages.** What-if sliders show the resulting dollar amount and whether the change helps (green) or hurts (red), so "−20%" can't be read as a negative cost.
- **Only the rows that matter.** The Shortlist has Flips and Rentals tabs, each with only its own rows, and one card per house on phones.
- **Every page is checked at 320, 390, 768, 1024 and 1280 px** for sideways scrolling.
