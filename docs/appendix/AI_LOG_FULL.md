# AI Log: full version

The one-page version is [AI_LOG.md](../../AI_LOG.md). This appendix keeps every example and detail.

## Tools I used

- **Claude Code (Claude Opus 5.5) in the VS Code extension.** Used to read and summarize the challenge, compare the three tracks, plan the build, write the backend, frontend, tests, Docker setup and docs, run the tests, and take screenshots to check the layout on desktop and phone.
- **Headless Chrome + puppeteer-core** (driven by Claude Code) to screenshot the running app at real phone size (390×844) and measure horizontal overflow.

The full prompt log is in [docs/ai-history/PROMPTS.md](../../docs/ai-history/PROMPTS.md), and the exported transcript is in [docs/ai-history/](../../docs/ai-history/).

## Three prompts that mattered

1. **"get this and explain what actually i need to do … what is the project about and everything"**
   Goal: understand the challenge before writing anything. The AI cloned the repo and summarized the rules, the floor, the scoring and the three tracks. I used this to see that "a smaller product with clear thinking" and "AI verification" are worth half the points.

2. **"which is good for showing design as well frontend, which application is best, first explain which track is good"**
   I had started down Track 3, then stopped the build to ask this. The AI compared the tracks on visual potential, mobile fit, backend load and 24-hour risk, and recommended Track 1. I switched, because I wanted the frontend and design to show. That changed the whole product.

3. **"go with track 1 … write unit tests, integration tests and everything needed … all docker as well, check locally first, deploy later"**
   This set the bar: tested math, Docker, and a local check before any deploy. The AI first ran the draft formulas on all 30 listings to calibrate the rating thresholds (so the ratings spread into Great/OK/Pass instead of all Pass), then built the app.

## Where the AI was wrong

- **It hid a data warning on the deal cards.** Its first card design showed the top reasons plus "the first warning". On a losing deal, the deal-level warning "misses the 70% rule" took that slot and the data warning "3 baths for 2 beds" disappeared, which is exactly what the brief warns against. **Caught by** a frontend test asserting the warning is visible. **Fix:** the API now returns deal `reasons` and data `notes` as separate lists, and the card always shows every warning.
- **Its own refactor introduced a crash.** It renamed a function with `sed`, and one line became `verdict = verdict(analysis, …)`, a local variable shadowing the function, which raises an error on every listing request. **Caught by** reading the command's output before running the app. It was fixed and all tests were re-run.
- **It assumed Docker could mount project files.** `docker compose up` failed on macOS because Docker Desktop wasn't allowed to share the Desktop folder. **Fix:** bake the init script into a small image instead of mounting it, so it works on any machine without changing settings.
- **A misleading screenshot.** A headless Chrome screenshot at 390 px looked like the page overflowed sideways on phones. It was really Chrome's minimum window width. **Verified** with real device emulation (puppeteer), which measured 0 px horizontal overflow on every page, before changing any CSS for a problem that didn't exist.
- **It missed a confusing design until I used the app.** Its first shortlist didn't record whether a house was saved as a flip or a rental, and its Flip/Rental switch on the Shortlist page changed nothing visible. I only found this by clicking around myself. Fix: each bookmark now stores its plan (tested end to end).
- **A highlight bug in its own new code.** In the new Shortlist, the "best value" highlight was first computed across *all* houses, including greyed-out ones, so a greyed-out house could "win" and nothing would be highlighted. Caught when re-reading the code before testing; fixed, with a test that the best value is picked only among houses on that plan.
- **Greyed-out numbers it made unreadable.** The first version of the greyed-out numbers was nearly invisible. **Caught by** the screenshot review and made readable.
- **A stale test image gave a misleading result.** After adding 21 new backend tests, the Postgres test run still reported 94 passing. **Caught by** noticing the count didn't match; the Docker test image hadn't been rebuilt. After rebuilding, all 115 passed on Postgres.
- **It misread my request once.** I wrote "TypeScript backend Python FastAPI". It asked me to confirm instead of guessing, and the answer was a TypeScript *frontend* with a FastAPI backend.
- **It guessed instead of asking, and removed the wrong picture.** I asked it to "remove the home logo" while talking about the deal page. It took the house picture off the deal page, but I meant the pictures on the Shortlist. It did say what it had guessed, but only after changing the code. **Caught by** me. **Fix:** picture restored on the deal page and removed from the Shortlist. Lesson: an ambiguous request should be a question first, as it did with "TypeScript backend".
- **Its test scripts changed my real data.** To check pages, it added temporary bookmarks to my local shortlist and removed them afterwards. Twice I had changed my shortlist in the browser in the meantime. Once its script tapped ☆ on a house I had just removed (P007) and saved it again. **Caught by** the AI itself, which noticed that the server answered "200 already saved" instead of "201 created" and that the list had changed. It undid the save and checked the server log to work out which changes were mine and which were its own. **Fix:** from then on it only touched bookmarks it had created itself in the same command, and only after the server confirmed they were new. On a team I would give it a separate test database instead.
- **A confusing slider I found by using the app.** The what-if sliders showed only "−20%", so a repairs slider looked like a negative cost. The math was right (it's a percentage change, and the dollar amount can't go below zero), but the label was not clear. **Fix:** each slider now shows the dollar result and says "20% more than estimated" in red (hurts) or green (helps). A test checks the lowest position can never reach $0.
- **Layout mistakes caught only by screenshots**, not by tests:
  - the house banner on the deal page zoomed in and cropped
  - the logo overlapping the menu at 320 px
  - the Save bar wrapping onto two rows on small phones
  - the "estimate" mark drawn in the middle of an asymmetric slider (−20%…+100%) instead of at 0%
  - the "Profit if things go wrong" grid cut off on phones
  - a tab count ("Flips 2") that disagreed with the table ("3 flips")

  Each one was fixed and re-checked at 320, 390, 768, 1024 and 1280 px.
- **Its PDF builder reported problems that weren't there, then a fix made things worse.** The first run said 9 diagrams were broken. It was the script, which let Mermaid draw the diagrams before checking them. A later tweak to enlarge diagram text split diagrams across pages. **Caught by** the builder's own error check and by looking at the rendered pages. Fixed, and re-checked page by page.
- **Removing could not be undone, with no warning.** Until late in the build, the ✕, ★ and "Reset to defaults" buttons deleted immediately, including any note I had written. I asked for a confirmation popup. It is now used everywhere something I saved can be deleted (see decision 8).

## How I verified the work

- **Math checked against hand calculations, not against the code.** The unit tests use a worked example: price $100k, ARV $200k, repairs $20k, rent $1,500. The expected values (total investment $130,000; profit $54,000; NOI $10,260; cash invested $49,000) were worked out step by step in the test comments. The mortgage payment ($498.98 on $75k at 7% for 30 years) matches a standard amortization table.
- **Break-even buffers proved by plugging them back in.** If the app says "repairs can run 245% over", the test applies +245% and checks that profit is exactly $0.
- **A real listing checked by hand:** P021 has price $189,000, ARV $360,000 and repairs $27,000. Closing $3,780 + repairs with contingency $29,700 + holding $11,340 gives $233,820 invested. $360,000 − $28,800 selling − $233,820 = **$97,380**, which is what the app shows.
- **The thresholds were calibrated on all 30 listings** before writing the UI, so the ratings spread out (flip: 10 Great, 3 OK, 17 Pass).
- **Integration tests run against real PostgreSQL** in Docker, not only SQLite, including a test that restarts the app and checks the shortlist, overrides and assumptions are still there.
- **End-to-end smoke test** (`scripts/smoke_test.sh`) through nginx, plus a manual check that a shortlisted deal survives `docker compose restart`.
- **Screenshots at desktop and phone size** were reviewed after every design change. Every page is measured for sideways scrolling at 320, 390, 768, 1024 and 1280 px (0 px everywhere).
- **Every popup was tested for the safe path:** Cancel, Escape and clicking outside delete nothing, Cancel has focus first, and only the red button deletes or resets. This was checked both in tests and by hand in the running app without changing my saved data.
- **Final check (all green):** backend lint clean; 115 backend tests on SQLite and the same 115 on real PostgreSQL in Docker; 48 frontend tests; production build; end-to-end smoke test through nginx.
- **A second listing, recomputed by hand: P004** (2765 Walnut Dr, Dallas). Price $147,000, ARV $259,000, repairs $21,000.
  Closing 2% = $2,940 · repairs + 10% contingency = $23,100 · holding 1% × 6 months = $8,820 → invested **$181,860**.
  Selling 8% of ARV = $20,720 → profit $259,000 − $20,720 − $181,860 = **$56,420**; ROI = 56,420 ÷ 181,860 = **31.0%**.
  70% rule: 0.7 × 259,000 − 21,000 = $160,300 max offer, and the $147,000 price is under it. All of these match the app.
  _(DRAFT: redo these few lines with a calculator yourself before submitting, so you can explain them in the video.)_

## What I did without AI

_(DRAFT written from what happened in this build. Rewrite it in your own words; reviewers will ask about it in the video.)_

- **I chose the direction.** I started on Track 3, then stopped the build and asked which track would best show frontend and design. After comparing the trade-offs I switched to Track 1. That choice shaped everything after it.
- **I set the stack and the hosting:** TypeScript frontend, FastAPI, PostgreSQL, Docker, and free hosting on Neon, Render and Vercel.
- **I set the quality bar:** unit and integration tests, Docker, and "check locally first, deploy later", so nothing went live untested.
- **I verified the math myself** by recomputing P004 by hand (above).
- **I deployed it:** created the Neon, Render and Vercel accounts, set the environment variables, and fixed what broke (see the decision log).

**What I would not trust AI to do on a team:**
- **Mark its own homework.** Its tests are only as good as the expected numbers. I'd want them checked against independent, hand-worked numbers, which is what caught real problems here.
- **Make product calls alone.** It will confidently build the wrong thing well. It needed me to decide which track, which user, and what "done" means.
- **Run commands unsupervised on anything that matters.** One of its own find-and-replace edits broke a function. It was caught by reading the output, not by luck.
- **Handle secrets or deploy to shared infrastructure** without a person reviewing what is being sent where.

## Full history

- Prompt-by-prompt log: [docs/ai-history/PROMPTS.md](../../docs/ai-history/PROMPTS.md)
- Exported Claude Code transcript: [docs/ai-history/claude-code-transcript.md](../../docs/ai-history/claude-code-transcript.md) (every prompt, reply, command and output; personal details removed)
