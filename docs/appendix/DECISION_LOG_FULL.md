# Decision Log: full version

The one-page version is [DECISION_LOG.md](../../DECISION_LOG.md). This appendix keeps every example and detail.

## The user and the problem, in my own words

Maya invests in houses two ways, flipping and renting, and each week she has about 10 minutes to find the 3 listings (out of ~40) worth a real look. Success means she opens the app, knows within 30 seconds where to look, and can see *why* a deal is good and *how sure* she should be, without opening a spreadsheet.

## Five decisions I made

1. **Decision (product): no single opaque score. Ratings come from her buy box, and the ranking uses one visible number per strategy.**
   **Options:** a weighted 0–100 score; ML-style ranking; plain threshold ratings plus one sort metric.
   **Why:** The brief says a score with no explanation isn't trustworthy. Thresholds ("profit ≥ $30k and ROI ≥ 15%") can be read, argued with and edited on the Assumptions page. Sorting by net profit (flip) or cash-on-cash (rental) means Maya can predict the order herself. Every card lists the reasons behind its rating.

2. **Decision (product): flip and rental are two separate lenses, with a toggle, not one blended view.**
   **Options:** one combined score; show both side by side everywhere; a strategy toggle with both verdicts on the detail page.
   **Why:** They are different businesses. A flip lives or dies on ARV minus costs. A rental lives on cash flow after the mortgage. In the seed data P007 is the #2 flip ($73k profit) but a *Pass* as a rental (2.3% cash-on-cash). Blending them would hide that. The detail page shows both verdicts, because Maya might flip a house she was viewing as a rental.

3. **Decision (product): Pending listings and listings with broken data never enter the Top 3, but stay visible.**
   **Options:** hide them; rank them normally; rank them but keep them out of the Top 3 with a visible flag.
   **Why:** A Pending listing is already under contract, so recommending it wastes one of her 3 slots. A $12 price or 120 sqft house produces garbage math. Hiding them silently would hurt trust ("where did P012 go?"), so they stay in the list with a clear note. Warnings that don't break the math (2 beds/3 baths, 4 beds in 872 sqft) stay eligible but are always shown on the card. I wrote a test so a warning can never be truncated away.

4. **Decision (technical): all math lives in Python as pure functions, and the frontend never calculates returns, not even for the what-if sliders.**
   **Options:** duplicate the formulas in TypeScript for instant sliders; compute in the backend only.
   **Why:** Two copies of the formulas would drift, and the challenge says "we will check the math." One tested implementation means the number on screen is always the tested number. The slider cost is a ~200 ms debounced API call, which is acceptable.

5. **Decision (hosting): Neon (Postgres) + Render (FastAPI in Docker) + Vercel (static frontend), all on free tiers.**
   **Options:** everything on Render (its free Postgres expires after 30 days); Railway (trial credit only); Fly.io (no free tier for new accounts); Supabase for the database.
   **Why:** Neon's free database doesn't expire, so data survives redeploys indefinitely. Render runs the same Dockerfile I test locally. Vercel is the simplest host for a Vite build. The trade-off is that Render's free instance sleeps after ~15 idle minutes, so the first request takes ~30–60 s. I handle that in the UI with a "server is waking up" message instead of a blank spinner.

Later decisions (after using the app myself):

6. **Decision (product): bookmarks remember the plan they were saved for.**
   **Options:** one list with no plan (v1); two separate lists (flip list + rental list); one list where each bookmark stores its plan.
   **Why:** Using the app, I saved houses and then couldn't tell whether I had saved each one as a flip or a rental, and the Flip/Rental switch on the Shortlist page didn't visibly change anything. Two lists would mean saving the same house twice. One list with a plan per bookmark keeps it simple: the card says "Saved · Rental", the Shortlist has Flips and Rentals tabs, and the plan can be changed with one tap. (A first version greyed out the other plan's rows; it was cluttered, so each tab now shows only the rows for its plan.)

7. **Decision (technical): cursor pagination with "Load more", not offset pages.**
   **Options:** no pagination; offset (`?page=3`); cursor (`?cursor=…`).
   **Why:** The ranking changes whenever Maya edits an estimate or an assumption. With offset pages, a listing moving up would make the next page repeat one listing and skip another, and she'd never notice the skip. A cursor continues from the last item's position in the order, so there are no repeats (there's a test that moves a listing to #1 mid-scroll). "Load more" also fits a phone better than page numbers. Trade-off: no "jump to page 7", which a 10-minute triage doesn't need.

8. **Decision (product): ask before deleting anything Maya saved, and only then.**
   **Options:** delete immediately (v1); an "Undo" toast after deleting; a confirmation popup.
   **Why:** A bookmark can carry a note, and assumptions or "Your numbers" can hold many careful edits. Losing them to a mis-tap on a phone is worse than one extra tap. A popup says exactly what will be lost: "Your note will be deleted too: '…'", or "Interest rate: 6.5% → 7%". It is cheaper to build and test than undo, which would need soft-delete on the server.
   **Where:** removing a house (Shortlist ✕, the ★ on Deals cards, the ★ and Remove on the deal page), "Reset to defaults" on Assumptions (greyed out when there is nothing to reset), and "Use listing values".
   **Where not:** saving (one tap stays one tap), moving a house between Flip and Rental (one tap undoes it), the what-if Reset (sliders are never saved) and Clear filters. A popup on harmless actions would teach Maya to click through popups without reading them.

Smaller decisions:
- **Maya can override ARV, repairs, rent, sqft, beds and baths**, stored next to the listing rather than over it. The original is always shown ("Listing says $357,000"). This answers "what happens when the data is wrong?".
- **Cap rate is measured on all-in cost** (price + closing + repairs), not the asking price, because these houses need work before they earn rent. The label says so.
- **The shortlist add is idempotent.** A double tap on a phone doesn't create duplicates.
- **Drawn house pictures, not photos.** The data is synthetic and has no photos. Stock photos of real houses would mislead, so each listing gets a simple drawing based on its type and id, labelled "Illustration". The Shortlist has no pictures, so the comparison stays compact.
- **No login.** The brief asks for no login wall, and this is a single-user demo. This is the first thing to change for real use (see below).

## Assumptions

- **Defaults** (all editable): closing 2%, repair contingency 10%, flip holding 6 months at 1% of price per month, selling costs 8% of ARV, vacancy 8%, operating expenses 35% of rent, 25% down, 7% interest, 30-year loan. These are common rules of thumb, not market data. If Maya's lender or market differs, she changes them and everything is re-scored.
- **ARV, repair and rent estimates are taken as given** unless she overrides them. If they are systematically optimistic, the ratings will be too. That's why the sensitivity grid and "repairs can overrun by X%" buffer exist.
- **Maya uses financing for rentals and is judged on cash-on-cash.** For an all-cash buyer, she can set the down payment to 100%.
- **"Pending" means under contract.** If her market uses Pending differently, the Top 3 exclusion rule should change.
- **Data:** I used the 30 provided listings unchanged. The seed data has a few oddities (P001 has 2 beds and 3 baths; P029 has 4 beds in 872 sqft), and the product flags them instead of me editing them away.

## What I cut

- **Login and multiple users.** It would add a lot of setup for something the brief explicitly doesn't want for the demo.
- **An admin screen to add or edit listings, and CSV import.** Overrides cover "the data is wrong", and adding listings isn't part of Maya's 10-minute job.
- **Saved searches and alerts.** They need email or push infrastructure, and the strategy toggle is remembered per device.
- **AI-generated deal summaries.** The reasons list is already plain English and fully traceable to numbers. An LLM summary would add something Maya has to double-check.
- **Comps or market data APIs.** These are paid, out of scope, and the data is synthetic anyway.
- **Full database migrations (Alembic).** One small upgrade step is handled by `app/migrations.py`. If the schema keeps changing, switch to Alembic.

## What broke

- **Docker couldn't mount a file from my Desktop folder.** `docker compose up` failed with "mounts denied: path is not shared" (Docker Desktop file sharing on macOS). Instead of asking every reviewer to change Docker settings, I baked the init script into a tiny Postgres image (`docker/postgres/Dockerfile`), so no bind mount is needed.
- **A data warning could be hidden on a card.** The first version of the card showed the top reasons plus "the first warning", and a deal-level warning ("misses the 70% rule") took the slot that a data warning ("3 baths for 2 beds") should have had. A frontend test I wrote for exactly this case failed. I fixed the root cause by having the API return deal `reasons` and data `notes` as separate lists, so the card always shows every warning.
- **Adding the plan column meant changing an existing table**, and `create_all` never alters existing tables. My own Docker database (with 5 saved houses) would have crashed on the new code. I added a small, idempotent startup upgrade (`app/migrations.py`), tested it on an old-schema database, and watched it upgrade my real local database in place with all 5 bookmarks kept.
- **A refactor broke a variable name.** Renaming a helper with `sed` produced `verdict = verdict(...)` inside a function, which would have crashed every list request. I caught it reading the command output before running anything, then fixed and re-tested it.
- **Deployment:** _TODO: fill in after deploying to Neon/Render/Vercel: what failed (if anything), how you found it, how you fixed it._

## Hosting and cost

- Frontend on **Vercel** (Hobby), API on **Render** (free web service, Docker), database on **Neon** (free Postgres). **$0/month** at this scale.
- **If 1,000 people used it tomorrow:** first, the single free Render instance (sleeps, small CPU). Second, everyone would share one shortlist and one set of assumptions, because there are no accounts. Third, `/api/deals` scores every listing on every request. That's instant for 30 listings, but at tens of thousands it would need precomputed scores or caching. The fixes are a paid always-on instance, user accounts with per-user tables, then caching.

## If I had one more week

1. **Accounts and per-user data** (shortlist, overrides, assumptions per investor). Nothing else matters once two people use it.
2. **A listing intake flow**: paste or upload a listing, run the data-quality checks, then add it. Maya's real input is her inbox, not a seed file.
3. **Comparable-sales sanity checks** on ARV and rent (e.g. flag an ARV more than 20% above nearby sold comps). The biggest risk in this product is optimistic estimates, and right now only Maya can catch them.
