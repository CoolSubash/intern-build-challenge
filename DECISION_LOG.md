# Decision Log

One page. Full reasoning, with all 8 decisions: [docs/appendix/DECISION_LOG_FULL.md](docs/appendix/DECISION_LOG_FULL.md).

## The user and the problem, in my own words

Maya flips some houses and rents others, and has ~10 minutes a week to find the 3 listings (of ~40) worth a look. Success: within 30 seconds she knows where to look, *why* a deal is good, and *how sure* to be.

## Five decisions I made

1. **Product: no opaque score.** *Options:* a weighted 0–100 score; buy-box ratings plus one visible sort number. *Why:* "profit ≥ $30k and ROI ≥ 15%" can be read and edited, the order is predictable, and every card lists its reasons.
2. **Product: flip and rental are separate lenses.** *Options:* a blended score; a toggle. *Why:* P007 is the #2 flip but a *Pass* as a rental, and blending hides that. Bookmarks remember their plan.
3. **Product: Pending or broken listings never enter the Top 3, but stay visible with a flag.** *Why:* they waste a slot or give garbage math, and hiding them would cost trust.
4. **Technical: React + TypeScript, Python FastAPI, PostgreSQL, Docker; all math in one tested Python module.** *Explored:* Next.js full-stack (one language, but the math would live in TypeScript and run in two places), SQLite (free hosts wipe the disk on redeploy), MongoDB (the data is relational), Supabase (Postgres with login and row-level security built in, more than a no-login demo needs). *Why:* Python keeps the finance formulas short and easy to test, FastAPI rejects bad inputs and documents the API at `/docs`, and PostgreSQL enforces one bookmark per house and keeps data across redeploys. Docker runs the same image locally and on Render. Even the sliders call the API, because two copies of the formulas drift apart.
5. **Hosting: Neon + Render (Docker) + Vercel, all free.** *Options:* Render Postgres (expires after 30 days), Railway (trial), Fly.io (no free tier). *Why:* Neon doesn't expire, and Render runs my tested Dockerfile. *Trade-off:* Render sleeps when idle, so the UI shows "waking up".

Also: cursor pagination (no repeats or skips while rankings change) and asking before deleting saved work (full log, decisions 7–8).

## Assumptions

- **Defaults are editable rules of thumb:** 2% closing, 10% contingency, 6 months at 1%/month, 8% selling, 8% vacancy, 35% expenses, 25% down at 7% over 30 years. If her market differs, she edits them and everything is re-scored.
- **Listing estimates are trusted unless she corrects them,** hence the sensitivity grid and repair-overrun buffer.
- **The 30 seed listings are unchanged.** Odd data is flagged, not edited away.

## What I cut

Login (the brief wants no login wall), an admin screen and CSV import (overrides cover wrong data), alerts (need email), AI summaries (the reasons are already plain and traceable), and paid comps data.

## What broke

- **Docker couldn't mount a file on macOS,** so I baked it into a small image. **A card hid a data warning:** a test caught it, and warnings are now separate. **A new column would have crashed my database:** a tested startup upgrade kept my 5 bookmarks.
- **Deployment:** Render's first build failed ("open Dockerfile: no such file") because Root Directory wasn't `backend`; fixed in the settings. Then the live site couldn't reach the API: `CORS_ORIGINS` had a trailing `/`, and browsers send the origin without one. A `curl` with an `Origin` header found it; I fixed the setting and made the API strip trailing slashes (with a test).

## Hosting and cost

Free tiers: **$0/month**. **With 1,000 users, what breaks first:** the sleeping free instance, then the shared shortlist (no accounts, so anyone can change it, and edits are last-write-wins), then scoring every listing per request. Details: [README, Known limitations](README.md#known-limitations).

## If I had one more week

1. **Accounts and per-user data,** because nothing else matters once two people use it. 2. **A listing intake flow,** because her input is her inbox. 3. **Comps checks on ARV and rent,** because optimistic estimates are the biggest risk.
