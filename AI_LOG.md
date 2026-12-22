# AI Log

One page. Every example in full: [docs/appendix/AI_LOG_FULL.md](docs/appendix/AI_LOG_FULL.md).

## Tools I used

- **Claude Code (Claude Opus 5.5, VS Code):** understanding the brief, planning, writing code, tests, Docker and docs, running tests.
- **Headless Chrome + puppeteer-core** (driven by Claude Code): phone and desktop screenshots, layout checks, PDFs.

## Three prompts that mattered

1. **"Explain what I actually need to do."** A summary of the rules and scoring before any code. It showed me that clear thinking and AI verification are half the points.
2. **"Which track is best for showing design?"** I stopped the Track 3 work it had started, compared the tracks, and switched to Track 1.
3. **"Build it with tests and Docker, local first."** It first ran the formulas on all 30 listings to set the rating thresholds, so ratings spread across Great deal / Worth a look / Pass.

## Where the AI was wrong

- **It hid a data warning:** one warning slot let "misses the 70% rule" push out "3 baths for 2 beds". *Caught by* a test. *Fix:* deal reasons and data warnings are separate lists, all shown.
- **Its edit would have crashed the app:** a find-and-replace produced `verdict = verdict(...)`. *Caught by* reading the output before running it.
- **It guessed instead of asking:** "remove the home logo" took the picture off the wrong page. *Caught by* me. Ambiguous requests should be questions.
- **Its test scripts changed my real data:** it re-saved a house I had removed. *Caught by* the AI ("already saved" instead of "created"). It undid the change, and its scripts now only touch data they created.

## How I verified the work

- **Tests use numbers worked out by hand,** not copied from the code: $100k price, $200k ARV, $20k repairs → $130,000 invested, $54,000 profit. Break-even buffers are plugged back in and must give exactly $0.
- **Two real listings recomputed by hand:** P021 → $97,380 profit. P004: $147,000 price + $2,940 closing + $23,100 repairs (with the 10% buffer) + $8,820 holding = $181,860 invested; $259,000 ARV − $20,720 selling costs − $181,860 = **$56,420 profit, 31.0% ROI**. The live app shows the same numbers.
- **117 backend tests** on SQLite *and* PostgreSQL, **48 frontend tests**, a smoke test, and screenshots at 320–1280 px.

## What I did without AI

I chose the track, the stack and the hosting, and set the bar: tests, Docker, and everything working locally before deploying. I used the app myself and found the product problems the AI missed: bookmarks didn't say whether they were a flip or a rental, the sliders were confusing, and saved houses could be deleted with no warning. I set up Neon, Render and Vercel, and fixed the deploy issues (the Dockerfile path and CORS).

**I wouldn't trust AI to:** mark its own homework, make product calls alone, run unsupervised on shared data, or handle secrets and deploys without review.

## Full history

[Prompt log](docs/ai-history/PROMPTS.md) · [Exported transcript](docs/ai-history/claude-code-transcript.md) (personal details removed)
