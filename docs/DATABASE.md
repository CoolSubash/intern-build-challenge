# DealDesk: database design

PostgreSQL 16 (Neon in production, Docker locally; SQLite only in the fast test run).
Defined in [`backend/app/models.py`](../backend/app/models.py) with SQLAlchemy 2.
The SQL in section 4 is copied from the real database with `pg_dump --schema-only`.

**Read this in order:**
1. The big picture (section 1) and the diagram (section 2).
2. The tables one by one (section 3).
3. Why the design is shaped this way: normalization from 1NF to BCNF, and the three places where I deliberately chose not to normalize (sections 5 and 6).

---

## 1. The big picture

Three tables. Each one stores **one kind of fact**:

| Table | One row is… | How many rows | Who writes it |
| --- | --- | --- | --- |
| `properties` | one listing, as the listing source sent it, plus Maya's corrections | 30 (seed data) | the seed script; Maya's corrections through `PATCH /api/properties/{id}/overrides` |
| `shortlist_items` | one house Maya saved: her plan for it and her note | 0 to 30 | Maya, through the Shortlist API |
| `assumption_sets` | Maya's current assumptions (rates and buy-box thresholds) | always 1 | Maya, on the Assumptions page |

**Nothing calculated is stored.** Profit, ROI, cap rate, cash-on-cash, ratings and rank are all worked out when they are read, from a listing and the current assumptions. Change one assumption and every listing is re-scored at once, so a stored number can never be out of date. Section 5.3 explains why this is also what 3NF asks for.

---

## 2. Entity-relationship diagram

```mermaid
erDiagram
  properties ||--o| shortlist_items : "is saved as"
  properties {
    varchar(32) id PK "listing id, e.g. P021"
    varchar(200) address "NOT NULL"
    varchar(100) city "NOT NULL, indexed"
    varchar(2) state "NOT NULL"
    varchar(10) zip
    varchar(50) property_type "Single Family / Duplex / Townhouse"
    float beds
    float baths "1.5 is allowed"
    float sqft
    int year_built
    float lot_sqft
    float list_price
    float arv_estimate "estimate"
    float repair_estimate "estimate"
    float rent_estimate_monthly "estimate"
    int days_listed
    varchar(20) status "New / Active / Pending"
    varchar(50) source "where the listing came from"
    jsonb overrides "NOT NULL, Maya's corrections"
    timestamptz created_at
    timestamptz updated_at
  }
  shortlist_items {
    int id PK "surrogate key"
    varchar(32) property_id FK "UNIQUE, ON DELETE CASCADE"
    text note "NOT NULL, empty string if none"
    varchar(10) strategy "flip / rental / NULL = no plan yet"
    timestamptz created_at
  }
  assumption_sets {
    int id PK "always 1"
    jsonb values "NOT NULL, rates and thresholds"
    timestamptz updated_at
  }
```

### How to read the diagram

- Each box is a table. Each line inside a box is a column: **type, name, key, note**.
- **PK** is the primary key, the column that identifies a row. **FK** is a foreign key, which points at another table's primary key.
- The line between the boxes uses crow's-foot notation. Read it from each end:
  - `properties ||` means each shortlist item belongs to **exactly one** property.
  - `o| shortlist_items` means each property has **zero or one** shortlist item.
  - So the relationship is **one-to-zero-or-one**: a house is either saved once, or not saved. The `UNIQUE` constraint on `shortlist_items.property_id` is what makes it "at most one".
- `assumption_sets` has no line because it doesn't refer to a listing. It's the settings every calculation reads.

---

## 3. The tables

### 3.1 `properties`: one listing

| Column | Type | Null? | Meaning |
| --- | --- | --- | --- |
| `id` | varchar(32) | PK | The id from the listing feed (`P001`…`P030`). A **natural key**: it already exists in the source data, it's stable, and it's what Maya sees. |
| `address`, `city`, `state`, `zip` | varchar | address, city and state required | Where the house is. `city` is indexed because the Deals page filters on it. |
| `property_type` | varchar(50) | yes | Single Family, Duplex or Townhouse |
| `beds`, `baths`, `sqft`, `lot_sqft`, `year_built` | float / int | yes | The house. `baths` is a float because 1.5 baths is normal. |
| `list_price` | float | yes | Asking price |
| `arv_estimate`, `repair_estimate`, `rent_estimate_monthly` | float | yes | **Estimates** from the listing source: value after repair, repair cost, monthly rent |
| `days_listed`, `status`, `source` | int / varchar | yes | How long it has been on the market, New/Active/Pending, and which feed it came from |
| `overrides` | jsonb | **no** (default `{}`) | Maya's corrections, e.g. `{"repair_estimate": 40000}`. Only these 6 keys are accepted: `arv_estimate`, `repair_estimate`, `rent_estimate_monthly`, `sqft`, `beds`, `baths` (checked by the API). |
| `created_at`, `updated_at` | timestamptz | no | When the row was created and last changed (UTC) |

**Why the listing columns may be NULL:** real feeds arrive incomplete. A missing value is stored as missing, never as a made-up 0. The data-quality rules then flag it ("rent is missing, rental returns can't be calculated") instead of hiding it.

**Why bad values are stored as-is:** a $12 price or 120 sqft is kept exactly as the source sent it, and flagged on screen. Maya can correct it in "Your numbers", which writes to `overrides`, and the original stays visible ("Listing says $12").

### 3.2 `shortlist_items`: one saved house

| Column | Type | Null? | Meaning |
| --- | --- | --- | --- |
| `id` | int, auto-increment | PK | Surrogate key |
| `property_id` | varchar(32) | no, **UNIQUE**, FK → `properties.id`, `ON DELETE CASCADE` | Which house. Unique means one bookmark per house. Saving twice returns the existing bookmark (the API is idempotent). If a listing is deleted, its bookmark goes with it. |
| `note` | text | no (default `''`) | Maya's note, up to 2,000 characters (checked by the API) |
| `strategy` | varchar(10) | **yes** | The plan she saved it for: `flip` or `rental`. `NULL` means "no plan yet". This only happens for bookmarks made before plans existed. They aren't guessed. Maya files them with one tap. |
| `created_at` | timestamptz | no | When she saved it. The Shortlist is ordered by this. |

### 3.3 `assumption_sets`: Maya's settings

| Column | Type | Null? | Meaning |
| --- | --- | --- | --- |
| `id` | int | PK | Always `1`: there is one set of assumptions |
| `values` | jsonb | no | e.g. `{"interest_rate": 0.065, "flip_holding_months": 9}`. Only the values Maya changed need to be here. Everything else comes from the defaults in code ([`assumptions.py`](../backend/app/assumptions.py)). |
| `updated_at` | timestamptz | no | Last save |

All rates are stored as fractions (`0.07` = 7%). The Pydantic model checks every key and range (`extra="forbid"`, e.g. interest rate between 0 and 25%) **before** anything is written.

---

## 4. The real schema (SQL)

From `pg_dump --schema-only` on the running database:

```sql
CREATE TABLE properties (
    id                    varchar(32)  NOT NULL,
    address               varchar(200) NOT NULL,
    city                  varchar(100) NOT NULL,
    state                 varchar(2)   NOT NULL,
    zip                   varchar(10),
    property_type         varchar(50),
    beds                  double precision,
    baths                 double precision,
    sqft                  double precision,
    year_built            integer,
    lot_sqft              double precision,
    list_price            double precision,
    arv_estimate          double precision,
    repair_estimate       double precision,
    rent_estimate_monthly double precision,
    days_listed           integer,
    status                varchar(20),
    source                varchar(50),
    overrides             jsonb        NOT NULL,
    created_at            timestamptz  NOT NULL,
    updated_at            timestamptz  NOT NULL,
    CONSTRAINT properties_pkey PRIMARY KEY (id)
);
CREATE INDEX ix_properties_city ON properties (city);

CREATE TABLE shortlist_items (
    id          serial       NOT NULL,
    property_id varchar(32)  NOT NULL,
    note        text         NOT NULL,
    created_at  timestamptz  NOT NULL,
    strategy    varchar(10),                 -- added by app/migrations.py
    CONSTRAINT shortlist_items_pkey PRIMARY KEY (id),
    CONSTRAINT shortlist_items_property_id_key UNIQUE (property_id),
    CONSTRAINT shortlist_items_property_id_fkey FOREIGN KEY (property_id)
        REFERENCES properties (id) ON DELETE CASCADE
);

CREATE TABLE assumption_sets (
    id         serial      NOT NULL,
    "values"   jsonb       NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT assumption_sets_pkey PRIMARY KEY (id)
);
```

**Schema changes.** The tables are created at startup (`create_all`). That never changes a table that already exists, so [`app/migrations.py`](../backend/app/migrations.py) holds small, idempotent upgrade steps. So far there is one: add `shortlist_items.strategy`. It runs at every start and does nothing once applied. It is tested on a database in the old shape, and it upgraded my own local database without losing its 5 bookmarks. For more schema changes I would switch to Alembic.

---

## 5. Normalization: 1NF → 2NF → 3NF → BCNF

Normalization means arranging tables so **each fact is stored once**. Then a fact can't be updated in one place and left stale in another. Each normal form is a stricter test.

First, the **functional dependencies** (FDs). "A → B" means "if you know A, there is only one possible B".

| Table | Functional dependencies | Candidate keys |
| --- | --- | --- |
| `properties` | `id` → every other column. In the real world also `zip` → `city, state` (see 5.3). | `id` |
| `shortlist_items` | `id` → every column; `property_id` → every column | `id` **and** `property_id` (it is UNIQUE and NOT NULL) |
| `assumption_sets` | `id` → `values, updated_at` | `id` |

### 5.1 First normal form (1NF): one value per cell, no repeating groups

Every column holds one value, and every table has a primary key: ✅ for all ordinary columns.

**Two JSON columns, `properties.overrides` and `assumption_sets.values`, hold several values in one cell.** Strictly, that breaks 1NF. It's a deliberate choice, explained with the fully normalized alternative in 6.1 and 6.2.

### 5.2 Second normal form (2NF): no column depends on only *part* of a key

2NF only matters when a key has several columns. Every primary and candidate key here is a **single column** (`id`, or `property_id`), so no partial dependency is possible. ✅ All three tables are in 2NF.

### 5.3 Third normal form (3NF): no column depends on another non-key column

A 3NF violation looks like "id → X → Y". Y is then stored on every row that has X, and those copies can disagree.

- **Calculated values are not stored, so 3NF holds where it would be easiest to break it.** Net profit depends on (price, ARV, repairs) *and* the assumptions, and the rating depends on profit and ROI. Storing them in `properties` would create exactly the "id → inputs → profit" chain 3NF forbids. Editing an assumption would leave 30 stale profits. Computing them on read means there's nothing to keep in sync. ✅
- **Overrides are kept apart from the listing values.** Maya's repair estimate doesn't overwrite `repair_estimate`. The original fact (what the listing said) and the new fact (what Maya believes) are different facts, so they're stored separately. ✅
- **The one real 3NF question: `zip` → `city, state`.** In the US, a ZIP code mostly decides the city and state, which would make `id → zip → city` a transitive dependency. The fully normalized version is a `zip_codes(zip PK, city, state)` table.
  I kept city and state on the listing on purpose:
  1. **The data comes from outside feeds and is sometimes wrong.** A separate ZIP table would either reject a listing whose city disagrees with its ZIP, or silently "correct" it. This product's rule is to keep what the source said and flag problems, not fix them.
  2. **Real ZIPs don't always map to one city.** Some cross city lines, and the postal city can differ from the municipality. So the dependency isn't guaranteed.
  3. **Listings are never edited by city.** Nothing updates "all houses in 75236", so the update anomaly 3NF prevents can't happen here.

  In today's data the dependency does hold: 30 listings, 27 ZIPs, no ZIP with two cities. A listing is one fact as delivered, so `properties` is in 3NF with respect to the facts it actually records.

### 5.4 Boyce-Codd normal form (BCNF): every determinant is a candidate key

BCNF is stricter than 3NF: the left side of **every** FD must be a candidate key.

- `properties`: the only determinant is `id`, a key ✅ (with the ZIP caveat above).
- `shortlist_items`: the determinants are `id` and `property_id`, and **both are candidate keys** ✅. This is the table where BCNF has a real test, and it passes because of the `UNIQUE` constraint. Without it, two bookmarks could exist for one house, and `property_id` would no longer determine the note or plan.
- `assumption_sets`: the determinant `id` is the key ✅.

**Result:** all three tables are in BCNF, apart from the deliberate, documented exceptions: two JSON columns (1NF) and city/state stored alongside zip (3NF).

---

## 6. Deliberate trade-offs

### 6.1 `properties.overrides` as JSONB, not an `overrides` table

The fully normalized design:

```sql
CREATE TABLE property_overrides (
    property_id varchar(32) REFERENCES properties(id) ON DELETE CASCADE,
    field       varchar(30) CHECK (field IN ('arv_estimate','repair_estimate','rent_estimate_monthly','sqft','beds','baths')),
    value       double precision NOT NULL,
    PRIMARY KEY (property_id, field)
);
```

Why JSONB instead:
- **Overrides are always read and written together with their listing**, never on their own. One row read gives the listing and Maya's corrections, with no join on every request.
- **They're tiny and their keys are fixed:** at most 6 keys, from a whitelist the API checks (`OVERRIDABLE_FIELDS` in `models.py`).
- **"Clear all my numbers" is one write** (`{}`), not a multi-row delete.
- **The cost:** the database itself doesn't enforce the key list or value types; the API does. If overrides ever need history ("who changed what, when") or querying across listings ("show every house where Maya changed repairs"), switch to the table above.

### 6.2 `assumption_sets.values` as JSONB, not one column per assumption

- The 17 assumptions are **validated as a whole** by one Pydantic model. Ranges, allowed keys and defaults all live in one place in the code.
- **A new assumption needs no database migration:** it's added to the model with a default, and old rows still load.
- **One row (`id = 1`)**, because there is one user. With accounts this becomes `user_id` (FK, UNIQUE) instead of a fixed id, as in section 8.

### 6.3 Surrogate `id` on `shortlist_items` even though `property_id` is unique

`property_id` alone could be the primary key. The extra `id` costs little and keeps the table ready for accounts, when the key becomes (`user_id`, `property_id`) and one house can be saved by many users.

---

## 7. Integrity rules: where each one is enforced

| Rule | Enforced by |
| --- | --- |
| A listing id exists and is unique | **Database** (primary key) |
| A bookmark points at a real listing | **Database** (foreign key) |
| One bookmark per house | **Database** (UNIQUE) and the API (saving twice returns the existing bookmark) |
| Deleting a listing deletes its bookmark | **Database** (`ON DELETE CASCADE`) |
| `strategy` is `flip`, `rental` or NULL | API (Pydantic `Literal["flip","rental"]`) |
| Override keys are from the 6-field whitelist; values are in range and never negative (e.g. ARV > 0, rent ≤ $200,000/mo) | API (Pydantic) |
| Assumptions are known keys, within range | API (Pydantic, `extra="forbid"`) |
| A note is at most 2,000 characters | API (Pydantic) |
| Only one `assumption_sets` row | Application (always reads and writes `id = 1`) |

**Known gap:** the last five rules are checked by the API only, not by the database. The API is the only writer, so this is safe today. The next step would be `CHECK` constraints, for example `CHECK (strategy IN ('flip','rental'))` and `CHECK (id = 1)`. I left them out to avoid a second migration during the 24 hours. This is listed in the README's known limitations.

**Money is stored as `double precision`.** The amounts are whole-dollar *estimates* from listings, and every result is shown rounded, so float rounding (far below a cent) can't change a displayed number. For real payments I'd use `NUMERIC(12,2)`.

---

## 8. If there were user accounts

```mermaid
erDiagram
  users ||--o{ shortlist_items : saves
  users ||--|| assumption_sets : has
  users ||--o{ property_overrides : corrects
  properties ||--o{ shortlist_items : "saved by"
  properties ||--o{ property_overrides : "corrected by"
  users { uuid id PK
          text email UK }
  shortlist_items { uuid user_id PK,FK
                    varchar property_id PK,FK
                    text note
                    varchar strategy }
  assumption_sets { uuid user_id PK,FK
                    jsonb values }
  property_overrides { uuid user_id PK,FK
                       varchar property_id PK,FK
                       varchar field PK
                       float value }
```

Listings stay shared. Everything that is Maya's own (bookmarks, assumptions and corrections) gets a `user_id` in its key. Overrides would move out of `properties`, because with many users they're no longer a fact about the listing alone. This is the first thing to build for real use (decision log, "If I had one more week").
