# Prompt log: Claude Code (Claude Opus 5.5, VS Code extension)

My prompts in order, with their grammar and wording improved for clarity while preserving what I asked and the meaning of each request. The AI and Me sections record what happened in response and what I did with the results.

The prompts are edited for readability. Some state my intent more explicitly than I typed it, but none adds a feature or decision I didn't ask for. Where several short messages are combined into one entry, the entry says so.

---

### 1. Understand the challenge
**Prompt:**
> Please review the project brief at https://github.com/manpow/intern-build-challenge and explain exactly what I need to do. What is the project about, what are the available tracks, and what would I need to deliver?

**AI:** Cloned the repo and read every file (brief, three tracks, templates, data). It explained the rules (24 h, deployed URL, real persistence, mobile, tests, AI log, decision log, video), the 100-point scoring, and each track in plain words, and recommended Track 1 for a first challenge.
**Me:** Understood the requirements. Leaned toward Track 3 at first.

### 2. Set the stack and the requirements
**Prompt:**
> Let's choose Track 3. Use a TypeScript frontend, a Python FastAPI backend, and PostgreSQL. Include a design document with sequence diagrams, a README, and Docker setup. Please explain the available free hosting options and how I can deploy the project. Do not hard-code any sensitive information; use environment variables for secrets. Also, keep a log of everything I ask the AI. Before you start, explain your understanding of the plan and point out anything that needs clarification.

**AI:** Restated the plan before building: what Track 3 would do, the stack, the docs, no secrets in code, the free hosts (Neon / Render / Vercel). It checked that TypeScript was meant for the frontend, since the backend is Python, and asked me to confirm.

### 3. Confirm hosting and location
**Prompt:**
> Use the existing intern-build-challenge folder for the project. Neon, Render, and Vercel are good choices for the database, backend, and frontend hosting, respectively.

**AI:** Started on Track 3: profiled the messy CSV (city spellings, ZIP+4 vs truncated ZIPs, two date formats it showed could be told apart from the data, unreliable `id` column, price/sqft outliers).
**Me:** Interrupted it to rethink the track (next prompt).

### 4. Rethink the track for design and frontend
**Prompt:**
> Which of the three tracks would be best for demonstrating my UI/UX design and frontend development skills? Please compare them and explain your recommendation before we continue.

**AI:** Compared the three tracks on visual impact, frontend work, backend load, mobile fit, how easy each is to explain, and 24 h risk. It recommended Track 1 for a design/frontend showcase and proposed React + Vite + TypeScript + Tailwind.

### 5. Ask for a recommendation
**Prompt:**
> Which track would you recommend I choose, and why? Please give me one clear recommendation.

**AI:** Track 1, with five reasons (most visual, natural on a phone, easiest to explain, simple testable math, lowest risk) and an outline of the screens.

### 6. Build it
**Prompt:**
> Let's go with Track 1. Build the project end to end, including the frontend, backend, unit tests, integration tests, Docker setup, and all required documentation. Keep the AI log updated as well. First, make sure everything works locally; we can deploy it after the local setup and tests are complete.

**AI, in order:**
1. Ran draft flip/rental formulas over all 30 listings to calibrate the rating thresholds before writing the app.
2. Backend: pure finance, scoring and data-quality modules, then the service layer, routers and models. 94 pytest tests, with unit tests written against hand-calculated numbers.
3. Frontend: Deals (Top 3 + filters), Deal detail (verdicts, formulas, what-if sliders, sensitivity grid, overrides), Shortlist compare, Assumptions. 24 Vitest tests.
4. **A test failed:** a data warning could be hidden on a card. Fixed by splitting `reasons` and `notes` in the API.
5. Docker: compose stack (Postgres, API, nginx). **Failed** on a macOS file-sharing restriction; fixed by baking the init script into an image.
6. Verified: smoke test through nginx, data surviving a restart, all 94 backend tests on real Postgres, screenshots at desktop and phone size (fixed a badge wrapping).
7. Wrote the README, design doc with sequence diagrams, deployment guide, decision log, this log and the AI log.

### 7. Hand off the remaining paperwork
**Prompt:**
> Can you take care of the remaining paperwork and unfinished documentation as well? Please identify anything that still needs my input before completing it.

**AI:** Asked which remaining steps I meant: export transcript, create and push the GitHub repo, fill the TODOs, or guide the deploy. I picked **export transcript** and **fill the TODOs**.
It wrote `scripts/export_transcript.py`, exported the session to `claude-code-transcript.md` with my email and home folder replaced by placeholders (checked by searching the output), recomputed P004 by hand for the AI log, and drafted "What I did without AI" for me to rewrite.
**Me:** _TODO: rewrite the drafted sections in my own words; redo the P004 check with a calculator._

### 8–12. Understanding what was built
**Prompt:**
*(Five short messages, combined.)*
> Do I need to include my prompts in the submission?
>
> Run the application so I can see what it looks like.
>
> What have we actually built? Please explain the application clearly and how it addresses the challenge requirements.
>
> Please explain the key mathematical formulas used in the application. Were these formulas provided in the challenge, or did we choose and develop them ourselves?
>
> Where do we stand now? Have we completed the application, or is there still development work remaining?

**AI:** Explained which AI-history files are required, opened the running app with a guided tour, mapped every challenge requirement to the feature that meets it, and walked through the flip and rental math with real numbers. It clarified that the challenge gave the data and named measures, while the formulas are standard investor formulas and the assumption values are our editable choices.
**Me:** Used this to understand the product well enough to explain it in the video.

### 13. A confusion I found while using it
**Prompt:**
> When I save a house from either the Flip or Rental view, where is it saved? Are the bookmarks stored separately for each plan, or are they stored together? Please explain how the bookmarking feature works.

**AI:** Checked the actual database. There was one shortlist table with no plan stored, so saving from Flip or Rental was identical, and the Shortlist page's Flip/Rental switch did nothing visible. It recommended keeping one list but storing the plan per bookmark.

### 14. Fix it, and add pagination
**Prompt:**
> I find it confusing that I cannot tell whether a saved house is marked as a Flip or a Rental. Please update the bookmark data model to store the selected plan. Also, the listings currently load all at once. Compare offset pagination with cursor-based pagination, recommend the better approach for this application, and implement it with appropriate tests.

**AI:** Compared offset and cursor pagination and recommended cursor, because the ranking changes while Maya scrolls. Then it built:
- bookmarks that store their plan ("Saved · Rental"), Shortlist filters by plan, a one-tap plan change, and the other plan's numbers greyed out
- cursor pagination with "Load more"
- a startup schema upgrade for existing databases, verified on my real local database with 5 bookmarks kept
- 21 new backend tests and 9 new frontend tests

Two mistakes along the way (best-value highlight, a stale test image) were caught and are in the AI log.
**Me:** _TODO: one line on whether the new shortlist is clear to me now._

### 15–16. Why can I switch Flip/Rental on the Shortlist?
**Prompt:**
*(Two messages, combined.)*
> Why can I switch a saved house between Flip and Rental on the Shortlist page? Please explain what the switch does and why this behavior makes sense for the application.
>
> Shouldn't the Flip page show only flips? My understanding is that the underlying listing data is the same, and we apply either the Flip or Rental calculations to it. I don't want to save the same house multiple times. Each house should be saved once, with the plan reflecting how I saved it, and I should be able to switch the plan later if I want to compare the other strategy. Is that the right way to think about it?

**AI:** Explained that the same house can be analysed either way, so the plan is a label on the bookmark: saved for the view I was in, changeable later. I agreed with keeping one bookmark per house.

### 17. Cleaner shortlist and a travel-site style redesign
**Prompt:**
> Please simplify the Shortlist page so it displays only the rows relevant to the selected plan. Improve the buttons and overall layout, and redesign the application with a clean, polished visual style inspired by travel-booking websites such as Expedia. Make sure the design is consistent and works well on both desktop and mobile.

**AI:** Replaced the shortlist's Flip|Rental button pairs and greyed rows with **Flips / Rentals tabs** that show only that plan's houses and rows, with "Move to rentals" / "Keep as a flip" links. Redesigned the app like a travel booking site: search banner with the Flip/Rental switch, filter sidebar (bottom sheet on phones), large result cards, and a sticky summary box on the deal page. The data has no photos, so each listing gets a drawn house picture generated from its type and id, labelled "Illustration". Checked with tests, a Docker rebuild, the smoke test, and desktop and phone screenshots (no sideways scrolling).
**Me:** _TODO: one line on how the redesign feels to use._

### 18. What is an assumption? And make it responsive
**Prompt:**
> Please explain what an assumption means in this application, using a simple example. Also, review the entire application and make sure every page is responsive on mobile, tablet, and desktop screens. Test the layouts at different screen widths and fix any issues you find.

**AI:** Explained that assumptions are the numbers a listing doesn't give (closing costs, months to sell, loan rate, vacancy) plus my "buy box" thresholds for a good deal. It added a "What is an assumption?" box with a worked example to the page. Then it checked every page at 320, 390, 768, 1024 and 1280 px wide. Nothing scrolled sideways, but at 320 px it found and fixed three things: the logo overlapping the menu, the Save bar wrapping onto two rows, and squeezed labels. It also added an "Unsaved changes" hint.
**Me:** _TODO: one line in my own words on what an assumption is._

### 19. Cleaner Shortlist page
**Prompt:**
> Please redesign the Shortlist page at http://localhost:8080/shortlist so it looks clean, organized, and easy to use. The current page feels too busy. Make it easy to compare saved houses at a glance, and ensure the layout also works well on mobile devices.

**AI:** Redesigned the Shortlist: tabs next to the title, a "Best so far" line, house columns with the facts under the address and a small ✕ to remove, fewer rows with short hints ("Max offer · 70% rule"), and a small green "Best" pill instead of shaded cells. The screenshot review showed the side-by-side table was cramped on phones, so phones now get one card per house, with "Best" still compared across houses. It noticed one house had been saved by me during the check and left it alone when cleaning up its test bookmarks.
**Me:** _TODO: one line on whether this is easier to read._

### 20. Cleaner deal page, and why the sliders go negative
**Prompt:**
> Please redesign the deal detail page so that it has the same clean and organized feel as the Shortlist page. I also need help understanding the what-if sliders: what does the percentage on each slider represent, and why can it become negative? Check whether the calculations and behavior are correct, and fix anything that is wrong or confusing. Review the pasted "Your numbers" section as well. Finally, remove the home logo, because I don't think it improves the design.

**AI:** Explained that the sliders are percentage changes from the listing's estimate, not costs: −20% on repairs means "20% cheaper than estimated". The dollar amount itself can't go below zero (lowest slider position is −30%, and the backend rejects anything below −90%). The panel showed only "−20%", which was confusing, so each slider now shows the dollar result, says "20% more than estimated" in red when it hurts or green when it helps, and marks where the listing's estimate sits on the track. It also removed the big house picture, put the key numbers in one strip, moved the Flip/Rental switch into the summary box (shown first on phones), and turned "Your numbers" into a Listing says | Your value table. The screenshot review caught two more problems, a label collision on the Repairs slider and a grid cut off on phones, and both were fixed.
**Me:** _TODO: one line on whether the sliders make sense to me now._

### 21. Correction: wrong picture removed
**Prompt:**
> I meant to remove the house picture from the saved houses on the Shortlist page, not from the deal detail page. Please restore the picture on the deal detail page and remove the pictures from the Shortlist instead.

**AI:** It had misread "remove home logo" and taken the picture off the deal page. It put the picture back on the deal page and removed the pictures from the Shortlist instead, moving "Remove" next to "Move to rentals" since the ✕ had been on the picture. Lesson: when a request is ambiguous, ask before acting. Here it had guessed and only flagged the guess afterwards.

### 22. Proper remove button with a confirmation
**Prompt:**
> The Shortlist currently has only a text link for removing a saved house. Replace it with a clear cross (✕) button. When I click it, show a confirmation dialog asking, "This will delete it. Are you sure?" Make the dialog explain what will be removed and provide a safe Cancel option as the default.

**AI:** Added a round ✕ in the top-right corner of each saved house and a confirmation popup: "Remove 754 Mesquite Dr from your shortlist?", what plan it was saved as, and a warning if a note will be deleted too. Cancel has focus first so pressing Enter by accident is safe; Escape or clicking outside cancels. The deal page's Remove link uses the same popup. Tested that Cancel and Escape delete nothing and only the red Remove deletes.
**Me:** _TODO_

### 23. Same popup on the Deals page star
**Prompt:**
> Please add the same removal confirmation dialog to the star button on the Deals page. When a house is already saved and I click its filled star to remove it, ask for confirmation before deleting the bookmark. Saving an unsaved house should stay a one-click action.

**AI:** A filled ★ on a Deals page card now opens the same "Remove … from your shortlist?" popup, including the note warning, which it reads from the shortlist the header has already loaded. Saving with an empty ☆ is still one tap. Added a test. While checking in the real app, its script saved a house I had removed (P007); it noticed from the API response, undid it, and then tested with a temporary bookmark it created and deleted itself.
**Me:** _TODO_

### 24. Same popup on the deal page star
**Prompt:**
> Please add the same removal confirmation dialog when I click the saved-house star on the deal detail page. Make the behavior consistent with the Deals and Shortlist pages.

**AI:** On the deal page the ★ in "★ Saved as a flip" was only text. It made it a real star button that opens the same "Remove … from your shortlist?" popup, with the note warning (the Remove link already used it). Saving is still one tap. Added the first tests for the deal page's summary box (3 tests). For the real-app check it used only a temporary bookmark it created and deleted, and read the server log to confirm that the shortlist being empty afterwards was my own doing, not its.
**Me:** _TODO_

### 25. Popups everywhere they're needed, then a final check
**Prompt:**
> Please add a confirmation dialog to the Reset button on the Assumptions page and review the rest of the application for any other actions that could delete or reset saved information. Add confirmation dialogs wherever they are needed, but avoid unnecessary confirmations for actions that do not risk losing saved work. Then run the full test suite, verify that the application works, and update all documentation and logs, including the AI log. Finally, tell me clearly whether everything is complete.

**AI:** Listed every action that deletes or resets something and decided which need a popup: "Reset to defaults" (now shows exactly which settings change, e.g. "Interest rate 6.5% → 7%", and is greyed out when nothing differs) and "Use listing values" on the deal page (shows "Repairs $40,000 → $27,000"). The what-if Reset and Clear filters don't get one, because nothing saved is lost. Added 3 tests. Then it ran everything (lint, 115 backend tests on SQLite and on PostgreSQL, 48 frontend tests, build, smoke test) and updated the AI log (including its own mistakes: the wrong picture, and test scripts touching my real shortlist), the decision log (decision 8), the design doc (sequence diagrams and interface rules), the README and the transcript.
**Me:** _TODO_

### 26. Database design, PDFs, and a coverage check before deploying
**Prompt:**
> Did we design the database properly? If not, please create a complete database design document based on the actual database schema. Include an ER diagram, sequence diagrams, explanations of the tables and columns, and normalization analysis covering 1NF, 2NF, 3NF, and BCNF wherever applicable. Update the README to explain how reviewers should read the database design and why the schema satisfies the relevant normal forms. Also, add a script and instructions for generating PDFs of the documentation, and include the generated PDFs in the repository so reviewers do not have to build them themselves. Before deployment, check the project against every challenge requirement and identify anything that is still missing.

**AI:** Wrote [docs/DATABASE.md](../DATABASE.md) from the real database (`pg_dump --schema-only`), not from memory. It covers:
- an ER diagram and how to read crow's-foot notation
- every column and why it is nullable
- the functional dependencies, and normalization step by step from 1NF to BCNF
- the three places it deliberately doesn't normalize (two JSONB columns, and city/state next to ZIP), each with the fully normalized alternative and the reason
- which integrity rules the database enforces and which only the API enforces

It checked the data before claiming anything about it (27 ZIPs, no ZIP with two cities) and checked every "the API validates X" claim against the code, which caught one wrong word ("positive" → "never negative"). It also added sequence diagram 6.6 (app start: create tables, upgrade, seed), a README "Documentation" section with a reading order, and a PDF builder (`scripts/build_pdf.sh`, `tools/pdf/`) that draws every diagram offline and fails loudly if one is broken.
Its first PDF run reported 9 broken diagrams. The diagrams were fine: its own script let Mermaid draw them before checking them. Its first fix for small diagram text made things worse (diagrams split across pages), which it caught by looking at the pages. It then checked everything against the challenge's requirements.
**Me:** _TODO_

### 27. Shorten both logs to one page, then deploy
**Prompt:**
> Please shorten the AI log and decision log to one page each, while preserving the complete versions elsewhere in the documentation. Then guide me through deploying the application step by step. Also, explain whether I need a CI/CD pipeline for this project and why.

**AI:** Moved the full logs to `docs/appendix/` (unchanged, links fixed) and rewrote `AI_LOG.md` and `DECISION_LOG.md` to about 450–500 words each, keeping every section the challenge template asks for and leaving my DRAFT/TODO parts for me. It added a compact one-page style to the PDF builder and checked with `pdfinfo` that each log PDF is exactly 1 page. It fixed one link that pointed at a decision only in the full log. On "do I need CI/CD": it said no; Render and Vercel already redeploy on every push, and a small GitHub Actions test run is an optional extra. It did not create a repo or push without asking.
**Me:** _TODO_

### 28. Create the repo, push, add CI
**Prompt:**
> Yes, please create a GitHub repository under my account and push the project to it. Add a CI workflow as well.

**AI:** Scanned every file to be committed (and the text of every PDF) for passwords, tokens, email and home paths before pushing. Set a repo-only git identity with GitHub's no-reply email. Created a public repo (the challenge asks for public or shared), kept the challenge repo as `upstream`, and added a GitHub Actions workflow: ruff and pytest on a real Postgres service, then the frontend typecheck, tests and build. The first run passed.
**Me:** _TODO_

### 29. Neon setup
**Prompt:**
*(Two messages, combined.)*
> Please set up Neon for this application by following Neon's official setup guide and connect the application to my Neon project.
>
> Before running any commands, show me each command and explain what it does and what it will change. Wait for my confirmation before executing each step, especially any step involving credentials or API keys.

**AI:** Installed the Neon CLI, checked the sign-in, and showed each command with what it changes before running it. Installed Neon's Claude Code plugin (user level, no API key minted). When I pasted my connection string into chat, it used it once to check the app against Neon (tables created, 30 listings loaded), didn't write it to any file, told me to reset the password, and added rules to the transcript export that remove database passwords and Neon hosts.
**Me:** _TODO_

### 30. Render and Vercel errors
**Prompt:**
*(Several short messages sent while deploying, combined.)*
> Render's build fails because it can't find the Dockerfile. What's wrong?
>
> After the fix, the API's root URL shows "Not Found". Is that a problem?
>
> The health check now returns "ok".
>
> Here are the deployed URLs:
> - Frontend: https://intern-build-challenge.vercel.app
> - Backend API: https://intern-build-challenge.onrender.com

**AI:** Checked that the Dockerfile was in the pushed repo, so the cause had to be Render's Root Directory setting. Explained that "Not Found" at `/` is normal for an API. Ran the smoke test against the live API (all passed) and then a `curl` with an `Origin` header, which showed CORS blocked the site because `CORS_ORIGINS` ended in `/`. After I fixed the setting, it made the API strip trailing slashes (with a test) so this can't happen again.
**Me:** _TODO_

### 31. Live URLs, checklist, final check
**Prompt:**
> I have fixed the CORS configuration. Please add the live deployment URLs to the README, update all relevant documentation and logs, and review every checkbox in the README to make sure it accurately reflects the current state of the project. Then perform a final verification and clearly explain whether the submission is ready or whether anything remains unfinished.

**AI:** Added the live URLs and a submission checklist to the README, filled in the deployment entry of the decision log, added the real errors to the deploy guide, rebuilt the PDFs, and checked persistence across a real redeploy before ticking that box.
**Me:** _TODO_
