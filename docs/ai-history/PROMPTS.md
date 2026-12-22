# Prompt log: Claude Code (Claude Opus 5.5, VS Code extension)

My prompts in order, with what the AI did in response and what I did with it.

**How to read each entry:**
- **Prompt:** what I asked, with the grammar and wording corrected after the session. The meaning is unchanged and nothing was added. The [full transcript](claude-code-transcript.md) shows the same wording.
- **Refined (RACE):** the same request in the RACE format, so the intent is easy to follow:
  **R**ole (who the AI should act as), **A**ction (what to do), **C**ontext (the situation and constraints), **E**xpectation (what a good result looks like).
  These were also written after the session for readability. They add no new instructions.
- **AI:** what it did. **Me:** what I did with it.

---

### 1. Understand the challenge
**Prompt:**
> Please read https://github.com/manpow/intern-build-challenge and explain clearly what I actually need to do. What is the project about, and what does it involve?

**Refined (RACE):**
- **Role:** Act as a mentor who explains software projects to a first-time intern applicant.
- **Action:** Read the repo at github.com/manpow/intern-build-challenge and explain, in plain words, what the project is and exactly what I have to deliver.
- **Context:** I'm applying for an internship. This is a 24-hour build challenge, and I don't yet understand the brief, the tracks or how it's scored.
- **Expectation:** A clear summary: the problem, the three tracks, the required deliverables, the scoring, and which track suits a first attempt.

**AI:** Cloned the repo and read every file (brief, three tracks, templates, data). It explained the rules (24 h, deployed URL, real persistence, mobile, tests, AI log, decision log, video), the 100-point scoring, and each track in plain words, and recommended Track 1 for a first challenge.
**Me:** Understood the requirements. Leaned toward Track 3 at first.

### 2. Set the stack and the requirements
**Prompt:**
> Let's do Track 3. Use TypeScript, a Python FastAPI backend and PostgreSQL. Include a design doc with sequence diagrams, a README and Docker, and deploy it on a free host (please explain where I can do that). Don't hard-code anything sensitive. Also keep a log of everything I ask the AI. Before you start, explain back what you understood.

**Refined (RACE):**
- **Role:** Act as a senior full-stack engineer planning a project before writing code.
- **Action:** Confirm your understanding of my plan before building: Track 3, a TypeScript frontend, a Python FastAPI backend, PostgreSQL, Docker, a README, a design doc with sequence diagrams, deployment on free hosts, and a log of my AI use.
- **Context:** Nothing sensitive may be hard-coded: secrets come only from environment variables.
- **Expectation:** Restate the plan, list the free hosting options, and flag anything that looks wrong before starting.

**AI:** Restated the plan before building: what Track 3 would do, the stack, the docs, no secrets in code, the free hosts (Neon / Render / Vercel). It flagged that "TypeScript backend" probably meant a TypeScript frontend and asked me to confirm.

### 3. Confirm hosting and location
**Prompt:**
> Use this same intern-build-challenge folder. And yes, Neon, Render and Vercel are good.

**Refined (RACE):**
- **Role:** Same engineer.
- **Action:** Start the build inside the existing intern-build-challenge folder.
- **Context:** I agree with Neon (database), Render (backend) and Vercel (frontend) for hosting.
- **Expectation:** Work in this folder only, and use those three hosts.

**AI:** Started on Track 3: profiled the messy CSV (city spellings, ZIP+4 vs truncated ZIPs, two date formats it showed could be told apart from the data, unreliable `id` column, price/sqft outliers).
**Me:** Interrupted it to rethink the track (next prompt).

### 4. Rethink the track for design and frontend
**Prompt:**
> Which track is best for showing design and frontend skills? Please explain that first.

**Refined (RACE):**
- **Role:** Act as a product and frontend design advisor.
- **Action:** Compare the three tracks and tell me which one best shows off design and frontend skills.
- **Context:** I want reviewers to see strong UI work, and I have 24 hours.
- **Expectation:** A short comparison of the tracks (visual impact, frontend depth, risk) and a recommendation.

**AI:** Compared the three tracks on visual impact, frontend work, backend load, mobile fit, how easy each is to explain, and 24 h risk. It recommended Track 1 for a design/frontend showcase and proposed React + Vite + TypeScript + Tailwind.

### 5. Ask for a recommendation
**Prompt:**
> Which one do you suggest?

**Refined (RACE):**
- **Role:** Same advisor.
- **Action:** Pick one track and tell me why.
- **Context:** You've compared them; I want a single recommendation.
- **Expectation:** One track, the reasons, and an outline of the screens.

**AI:** Track 1, with five reasons (most visual, natural on a phone, easiest to explain, simple testable math, lowest risk) and an outline of the screens.

### 6. Build it
**Prompt:**
> Yes, go with Track 1. Start building, and write unit tests, integration tests and everything else the project needs, including the AI log. Set up Docker too. Let's check everything locally first and deploy after that.

**Refined (RACE):**
- **Role:** Act as a senior full-stack engineer building a production-quality demo.
- **Action:** Build Track 1 end to end: backend, frontend, Docker, unit and integration tests, and the AI log and other required docs.
- **Context:** Stack as agreed (React + TypeScript, FastAPI, PostgreSQL, Docker). Run and check everything locally first; deployment comes later.
- **Expectation:** A working app on my machine, passing tests, and the documentation the challenge asks for.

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
> Can you do this part for me as well?

**Refined (RACE):**
- **Role:** Same engineer.
- **Action:** Do the remaining paperwork for me as well.
- **Context:** Some deliverables are still open (transcript export, TODOs in the logs).
- **Expectation:** Ask which items I mean, then do them, leaving the parts I must write myself clearly marked.

**AI:** Asked which remaining steps I meant: export transcript, create and push the GitHub repo, fill the TODOs, or guide the deploy. I picked **export transcript** and **fill the TODOs**.
It wrote `scripts/export_transcript.py`, exported the session to `claude-code-transcript.md` with my email and home folder replaced by placeholders (checked by searching the output), recomputed P004 by hand for the AI log, and drafted "What I did without AI" for me to rewrite.
**Me:** _TODO: rewrite the drafted sections in my own words; redo the P004 check with a calculator._

### 8–12. Understanding what was built
**Prompt:**
> Do I need to include my prompts as well?
>
> Run the app. I want to see how it looks.
>
> What did we actually build in this app? Please explain clearly what the challenge asks us to do.
>
> Please explain the key math clearly. Were these formulas given in the challenge, or did we come up with them?
>
> So where are we now? Have we already built the application or not?

**Refined (RACE):**
- **Role:** Act as a patient teacher.
- **Action:** Explain what we built, show me the running app, and explain where each formula comes from.
- **Context:** I need to understand the product well enough to present it in my video.
- **Expectation:** A guided tour, each challenge requirement mapped to a feature, and the math explained with real numbers.

**AI:** Explained which AI-history files are required, opened the running app with a guided tour, mapped every challenge requirement to the feature that meets it, and walked through the flip and rental math with real numbers. It clarified that the challenge gave the data and named measures, while the formulas are standard investor formulas and the assumption values are our editable choices.
**Me:** Used this to understand the product well enough to explain it in the video.

### 13. A confusion I found while using it
**Prompt:**
> When I save a house from either the Flip or the Rental view, where is it saved? Do we need to store them separately? Please explain how bookmarks work.

**Refined (RACE):**
- **Role:** Act as a QA engineer investigating a confusing behaviour.
- **Action:** Check where a bookmark is stored when I save from the Flip view versus the Rental view, and whether they need to be separate.
- **Context:** Saving looks identical in both views, and I can't tell which plan a saved house belongs to.
- **Expectation:** What the database actually stores, why it's confusing, and a recommended fix.

**AI:** Checked the actual database. There was one shortlist table with no plan stored, so saving from Flip or Rental was identical, and the Shortlist page's Flip/Rental switch did nothing visible. It recommended keeping one list but storing the plan per bookmark.

### 14. Fix it, and add pagination
**Prompt:**
> Yes, that confused me: when I save a house, I can't see whether it was saved as a rental or a flip. Also, instead of loading all the listings at once, can you add pagination, using cursor pagination if possible? Please compare offset and cursor pagination and tell me which is better.

**Refined (RACE):**
- **Role:** Same engineer.
- **Action:** Store the plan (Flip or Rental) with each bookmark, and add pagination to the listings. Compare offset and cursor pagination first and recommend one.
- **Context:** I couldn't tell what a saved house was saved for. Listings currently load in a single request.
- **Expectation:** Bookmarks that show their plan, the better pagination method implemented, and tests for both.

**AI:** Compared offset and cursor pagination and recommended cursor, because the ranking changes while Maya scrolls. Then it built:
- bookmarks that store their plan ("Saved · Rental"), Shortlist filters by plan, a one-tap plan change, and the other plan's numbers greyed out
- cursor pagination with "Load more"
- a startup schema upgrade for existing databases, verified on my real local database with 5 bookmarks kept
- 21 new backend tests and 9 new frontend tests

Two mistakes along the way (best-value highlight, a stale test image) were caught and are in the AI log.
**Me:** _TODO: one line on whether the new shortlist is clear to me now._

### 15–16. Why can I switch Flip/Rental on the Shortlist?
**Prompt:**
> Quick question: why can I switch a saved house between Flip and Rental on the Shortlist page? Please explain.
>
> Shouldn't the Flip page show only flips? Here's how I understand it: the data is the same, and we apply the flip or rental math to it, so we don't want to save the same house several times. A house is saved as whatever I saved it for, and I can switch it later if I want to compare.

**Refined (RACE):**
- **Role:** Act as a product designer explaining a design choice.
- **Action:** Explain why the Shortlist lets me switch a saved house between Flip and Rental.
- **Context:** I expected the Flip page to show only flips, and I'm not sure what the switch does.
- **Expectation:** A short explanation of how the plan label works, and whether the design should change.

**AI:** Explained that the same house can be analysed either way, so the plan is a label on the bookmark: saved for the view I was in, changeable later. I agreed with keeping one bookmark per house.

### 17. Cleaner shortlist and a travel-site style redesign
**Prompt:**
> On the Shortlist, show only the rows needed for flips or for rentals, and hide the ones that don't apply. Also improve the design and the buttons. Can you give the whole app a proper design, like Expedia?

**Refined (RACE):**
- **Role:** Act as a senior product designer, inspired by travel booking sites like Expedia.
- **Action:** Show only the rows that matter for each plan on the Shortlist, and redesign the whole app to look cleaner and more polished.
- **Context:** The Shortlist shows rows that don't apply to the chosen plan, and the button pairs feel cluttered.
- **Expectation:** A cleaner Shortlist and a consistent, modern design that works on desktop and phone.

**AI:** Replaced the shortlist's Flip|Rental button pairs and greyed rows with **Flips / Rentals tabs** that show only that plan's houses and rows, with "Move to rentals" / "Keep as a flip" links. Redesigned the app like a travel booking site: search banner with the Flip/Rental switch, filter sidebar (bottom sheet on phones), large result cards, and a sticky summary box on the deal page. The data has no photos, so each listing gets a drawn house picture generated from its type and id, labelled "Illustration". Checked with tests, a Docker rebuild, the smoke test, and desktop and phone screenshots (no sideways scrolling).
**Me:** _TODO: one line on how the redesign feels to use._

### 18. What is an assumption? And make it responsive
**Prompt:**
> Can you explain what an assumption is? Also make sure the app is responsive.

**Refined (RACE):**
- **Role:** Act as a teacher and a responsive-design reviewer.
- **Action:** Explain what an "assumption" is in this app, and make every page responsive.
- **Context:** I don't fully understand the Assumptions page, and I need a usable mobile layout.
- **Expectation:** A plain explanation (also shown on the page), and every page checked at phone, tablet and desktop widths.

**AI:** Explained that assumptions are the numbers a listing doesn't give (closing costs, months to sell, loan rate, vacancy) plus my "buy box" thresholds for a good deal. It added a "What is an assumption?" box with a worked example to the page. Then it checked every page at 320, 390, 768, 1024 and 1280 px wide. Nothing scrolled sideways, but at 320 px it found and fixed three things: the logo overlapping the menu, the Save bar wrapping onto two rows, and squeezed labels. It also added an "Unsaved changes" hint.
**Me:** _TODO: one line in my own words on what an assumption is._

### 19. Cleaner Shortlist page
**Prompt:**
> Please redesign the Shortlist page (http://localhost:8080/shortlist) so it's neat and clean.

**Refined (RACE):**
- **Role:** Act as a UI designer.
- **Action:** Redesign the Shortlist page (localhost:8080/shortlist) to be neat and clean.
- **Context:** It works, but it looks busy.
- **Expectation:** A tidier layout that's easy to compare at a glance, also on phones.

**AI:** Redesigned the Shortlist: tabs next to the title, a "Best so far" line, house columns with the facts under the address and a small ✕ to remove, fewer rows with short hints ("Max offer · 70% rule"), and a small green "Best" pill instead of shaded cells. The screenshot review showed the side-by-side table was cramped on phones, so phones now get one card per house, with "Best" still compared across houses. It noticed one house had been saved by me during the check and left it alone when cleaning up its test bookmarks.
**Me:** _TODO: one line on whether this is easier to read._

### 20. Cleaner deal page, and why the sliders go negative
**Prompt:**
> Redesign the deal detail page so it's clean like the Shortlist. On the sliders, what does the cost mean, and why can it go negative? Please check that. [Pasted the "Your numbers" section.] Look at this section as well. Also remove the home picture; it makes the design look a little ugly.

**Refined (RACE):**
- **Role:** Act as a UI designer and a reviewer of the finance logic.
- **Action:** Redesign the deal detail page to be cleaner, explain why the what-if sliders show negative values, and fix that if it's wrong. Also remove the house picture I pointed at.
- **Context:** The sliders show percentages like −20% and I can't tell what they mean. The "Your numbers" section is hard to read.
- **Expectation:** A cleaner page, sliders that show clearly what they change, and an explanation of the negative values.

**AI:** Explained that the sliders are percentage changes from the listing's estimate, not costs: −20% on repairs means "20% cheaper than estimated". The dollar amount itself can't go below zero (lowest slider position is −30%, and the backend rejects anything below −90%). The panel showed only "−20%", which was confusing, so each slider now shows the dollar result, says "20% more than estimated" in red when it hurts or green when it helps, and marks where the listing's estimate sits on the track. It also removed the big house picture, put the key numbers in one strip, moved the Flip/Rental switch into the summary box (shown first on phones), and turned "Your numbers" into a Listing says | Your value table. The screenshot review caught two more problems, a label collision on the Repairs slider and a grid cut off on phones, and both were fixed.
**Me:** _TODO: one line on whether the sliders make sense to me now._

### 21. Correction: wrong picture removed
**Prompt:**
> Why did you remove the house picture from the deal page? I wanted it removed from the saved (Shortlist) page, not from the deal page.

**Refined (RACE):**
- **Role:** Same designer.
- **Action:** Put the house picture back on the deal page, and remove the pictures from the Shortlist instead.
- **Context:** You removed the wrong picture: I meant the one on the saved houses, not the deal page.
- **Expectation:** The deal page picture restored; no pictures on the Shortlist.

**AI:** It had misread "remove home logo" and taken the picture off the deal page. It put the picture back on the deal page and removed the pictures from the Shortlist instead, moving "Remove" next to "Move to rentals" since the ✕ had been on the picture. Lesson: when a request is ambiguous, ask before acting. Here it had guessed and only flagged the guess afterwards.

### 22. Proper remove button with a confirmation
**Prompt:**
> Right now there's just a "Remove" link. Can you make a proper remove button, like a cross, and show a popup asking "This will delete it. Are you sure?" when I click it?

**Refined (RACE):**
- **Role:** Act as a UX designer focused on safe deletion.
- **Action:** Replace the plain "remove" text with a proper ✕ button, and ask for confirmation before removing.
- **Context:** Removing a saved house currently happens with one click and no warning.
- **Expectation:** A clear ✕ button and a popup that says what will be deleted, with Cancel as the safe default.

**AI:** Added a round ✕ in the top-right corner of each saved house and a confirmation popup: "Remove 754 Mesquite Dr from your shortlist?", what plan it was saved as, and a warning if a note will be deleted too. Cancel has focus first so pressing Enter by accident is safe; Escape or clicking outside cancels. The deal page's Remove link uses the same popup. Tested that Cancel and Escape delete nothing and only the red Remove deletes.
**Me:** _TODO_

### 23. Same popup on the Deals page star
**Prompt:**
> Add the same remove popup to the star on the Deals page.

**Refined (RACE):**
- **Role:** Same UX designer.
- **Action:** Use the same confirmation popup when I un-star a house on the Deals page.
- **Context:** Un-starring there removes a saved house without asking.
- **Expectation:** The same popup and behaviour as on the Shortlist, with a test.

**AI:** A filled ★ on a Deals page card now opens the same "Remove … from your shortlist?" popup, including the note warning, which it reads from the shortlist the header has already loaded. Saving with an empty ☆ is still one tap. Added a test. While checking in the real app, its script saved a house I had removed (P007); it noticed from the API response, undid it, and then tested with a temporary bookmark it created and deleted itself.
**Me:** _TODO_

### 24. Same popup on the deal page star
**Prompt:**
> Add the same popup when I remove a house with the star on the deal page.

**Refined (RACE):**
- **Role:** Same UX designer.
- **Action:** Use the same confirmation popup when I remove a house with the star on the deal page.
- **Context:** The deal page star doesn't ask before removing.
- **Expectation:** Consistent behaviour across all three pages, with tests.

**AI:** On the deal page the ★ in "★ Saved as a flip" was only text. It made it a real star button that opens the same "Remove … from your shortlist?" popup, with the note warning (the Remove link already used it). Saving is still one tap. Added the first tests for the deal page's summary box (3 tests). For the real-app check it used only a temporary bookmark it created and deleted, and read the server log to confirm that the shortlist being empty afterwards was my own doing, not its.
**Me:** _TODO_

### 25. Popups everywhere they're needed, then a final check
**Prompt:**
> Add the same popup to the Reset button on the Assumptions page, and anywhere else it's needed. When you're done, tell me whether everything is finished, and update all the logs, including the AI log.

**Refined (RACE):**
- **Role:** Act as a UX designer and release checker.
- **Action:** Add the confirmation popup to the Assumptions "Reset" button and anywhere else something saved can be lost. Then check that everything works and that all the logs are up to date.
- **Context:** I want consistent protection against losing saved work before I deploy.
- **Expectation:** Popups where they're needed (and a reason where they aren't), all tests passing, and updated logs.

**AI:** Listed every action that deletes or resets something and decided which need a popup: "Reset to defaults" (now shows exactly which settings change, e.g. "Interest rate 6.5% → 7%", and is greyed out when nothing differs) and "Use listing values" on the deal page (shows "Repairs $40,000 → $27,000"). The what-if Reset and Clear filters don't get one, because nothing saved is lost. Added 3 tests. Then it ran everything (lint, 115 backend tests on SQLite and on PostgreSQL, 48 frontend tests, build, smoke test) and updated the AI log (including its own mistakes: the wrong picture, and test scripts touching my real shortlist), the decision log (decision 8), the design doc (sequence diagrams and interface rules), the README and the transcript.
**Me:** _TODO_

### 26. Database design, PDFs, and a coverage check before deploying
**Prompt:**
> Did you design the database? If not, please do: a proper design doc with sequence diagrams and everything else that's needed. In the README, explain how to read the database design and why it is in 1NF, 2NF, 3NF and BCNF, where that applies. Add a script that creates PDFs, with instructions, and commit the PDFs here so reviewers don't have to create them. Then check whether we've covered everything before we deploy.

**Refined (RACE):**
- **Role:** Act as a database designer and technical writer.
- **Action:** Write a proper database design document, including the ER diagram, sequence diagrams, and normalization from 1NF to BCNF, and explain in the README how to read it. Add a script that builds PDFs of the docs and commit the PDFs. Then check that we cover every requirement before deploying.
- **Context:** Reviewers should be able to read everything without building anything themselves.
- **Expectation:** DATABASE.md, updated design docs, a PDF build script, committed PDFs, and a requirements check.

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
> Yes, shorten both logs to one page. Then let's deploy: please guide me through it.

**Refined (RACE):**
- **Role:** Act as an editor and a deployment guide.
- **Action:** Shorten the AI log and the decision log to one page each, then guide me through deployment. Also tell me whether I need a CI/CD pipeline.
- **Context:** The challenge asks for one-page logs, and I haven't deployed before.
- **Expectation:** Two one-page logs (full versions kept), a CI/CD answer, and step-by-step deploy instructions.

**AI:** Moved the full logs to `docs/appendix/` (unchanged, links fixed) and rewrote `AI_LOG.md` and `DECISION_LOG.md` to about 450–500 words each, keeping every section the challenge template asks for and leaving my DRAFT/TODO parts for me. It added a compact one-page style to the PDF builder and checked with `pdfinfo` that each log PDF is exactly 1 page. It fixed one link that pointed at a decision only in the full log. On "do I need CI/CD": it said no; Render and Vercel already redeploy on every push, and a small GitHub Actions test run is an optional extra. It did not create a repo or push without asking.
**Me:** _TODO_

### 28. Create the repo, push, add CI
**Prompt:**
> Yes, create the repo and push. Add CI too.

**Refined (RACE):**
- **Role:** Act as a DevOps engineer.
- **Action:** Create a GitHub repo under my account, push the project, and add a CI workflow.
- **Context:** I approve creating the repo and pushing. Nothing sensitive may be committed.
- **Expectation:** A public repo, a passing CI run, and a check that no secrets were pushed.

**AI:** Scanned every file to be committed (and the text of every PDF) for passwords, tokens, email and home paths before pushing. Set a repo-only git identity with GitHub's no-reply email. Created a public repo (the challenge asks for public or shared), kept the challenge repo as `upstream`, and added a GitHub Actions workflow: ruff and pytest on a real Postgres service, then the frontend typecheck, tests and build. The first run passed.
**Me:** _TODO_

### 29. Neon setup
**Prompt:**
> Set up Neon for this app by following Neon's setup guide, and link it to my Neon project.
>
> Set me up for Neon, showing me each command and what it changes, and wait for my confirmation before running it.

**Refined (RACE):**
- **Role:** Act as a careful DevOps engineer.
- **Action:** Set up Neon for this app following Neon's agent setup guide. Show me each command and explain what it changes before running it.
- **Context:** My Neon project and organization IDs are given. I want to approve every step, especially anything involving API keys.
- **Expectation:** Neon tools installed with my approval at each step, and the app working against my Neon database.

**AI:** Installed the Neon CLI, checked the sign-in, and showed each command with what it changes before running it. Installed Neon's Claude Code plugin (user level, no API key minted). When I pasted my connection string into chat, it used it once to check the app against Neon (tables created, 30 listings loaded), didn't write it to any file, told me to reset the password, and added rules to the transcript export that remove database passwords and Neon hosts.
**Me:** _TODO_

### 30. Render and Vercel errors
**Prompt:**
> [Pasted Render's build error: it couldn't find the Dockerfile.]
>
> [Pasted what the API's root address showed.]
>
> Here are my URLs: https://intern-build-challenge.vercel.app and https://intern-build-challenge.onrender.com

**Refined (RACE):**
- **Role:** Act as a deployment troubleshooter.
- **Action:** Help me fix the errors I see on Render and check the live URLs.
- **Context:** Render says it can't find the Dockerfile, and the API's root address shows "Not Found".
- **Expectation:** The cause of each error, the fix, and a live check of the deployed API and site.

**AI:** Checked that the Dockerfile was in the pushed repo, so the cause had to be Render's Root Directory setting. Explained that "Not Found" at `/` is normal for an API. Ran the smoke test against the live API (all passed) and then a `curl` with an `Origin` header, which showed CORS blocked the site because `CORS_ORIGINS` ended in `/`. After I fixed the setting, it made the API strip trailing slashes (with a test) so this can't happen again.
**Me:** _TODO_

### 31. No Claude in the commits
**Prompt:**
> When committing, please remove Claude as a co-author on GitHub.

**Refined (RACE):**
- **Role:** Same engineer.
- **Action:** Remove Claude as a co-author from the commits on GitHub, and leave it off future commits.
- **Context:** I want the repo history under my name. AI use is still disclosed in the AI log.
- **Expectation:** Clean commit history, with the code unchanged.

**AI:** Rewrote the two pushed commits without the co-author line (same files, checked with `git diff`), kept a backup branch, and force-pushed. AI use is still disclosed in this folder and the AI log.
**Me:** _TODO_

### 32. Live URLs, checklist, final check
**Prompt:**
> Yes, I fixed CORS. Please add the live URLs and update everything properly, including all the checkboxes in the README. Then explain clearly whether everything is ready or not.

**Refined (RACE):**
- **Role:** Act as a release manager.
- **Action:** Add the live URLs and a checklist of every requirement to the README, update everything else that's needed, and tell me clearly whether the submission is ready.
- **Context:** CORS is fixed, and the app is deployed on Vercel, Render and Neon.
- **Expectation:** A README where reviewers can see each requirement at a glance, and an honest ready / not-ready summary.

**AI:** Added the live URLs and a submission checklist to the README, filled in the deployment entry of the decision log, added the real errors to the deploy guide, rebuilt the PDFs, and checked persistence across a real redeploy before ticking that box.
**Me:** _TODO_

### 33. Refine the prompts with RACE, clearer README
**Prompt:**
> For the Claude Code transcript, can you refine my prompts so it's clear what I asked? Use the RACE framework. Also make the README show everything the instructions ask for, so it's easy to see.

**Refined (RACE):**
- **Role:** Act as an editor.
- **Action:** Refine my prompts with the RACE framework so it's clear what I asked, and make the README show every requirement clearly.
- **Context:** My original prompts are short and have typos. Reviewers read the AI history.
- **Expectation:** Each prompt with a clear RACE version, the originals kept unchanged, and a README organised by the challenge's requirements.

**AI:** At first it kept the transcript exactly as typed (see 35). It added a RACE version under each prompt in this file and a link from the top of the transcript, and reorganised the README around the challenge's own requirement list.
**Me:** _TODO_

### 34. A clean transcript, and every requirement checked and linked
**Prompt:**
> Make my Claude Code transcript clean and readable, and make sure everything is done properly. Every requirement should have a ticked checkbox and a link, so reviewers can find it easily.

**Refined (RACE):**
- **Role:** Act as an editor and a release checker.
- **Action:** Make the Claude Code transcript clean and easy to read, finish anything still open, and make sure every requirement has a ticked checkbox and a link in the README.
- **Context:** Reviewers will open the transcript and the README first. The transcript is long and mixes my prompts with automatic messages.
- **Expectation:** A readable transcript that still contains everything, and a README checklist where each item links to its evidence.

**AI:** Rewrote the export script, not the transcript by hand, so the transcript stays a complete export. It now starts with a clickable list of my 43 prompts. Tool calls are folded into expandable blocks with their output. Messages I sent while it was working are included and labelled. Automatic summaries, helper-agent reports and "command finished" notices are folded and marked as not typed by me. It found a password fragment and a partial Neon host that its own earlier checks had leaked into the transcript, removed both, and re-scanned to zero. It also checked every claim in the new README tables against the code and fixed three that were wrong (filter names, rating names, the rental ranking metric).
**Me:** _TODO_

### 35. Correct the grammar of my prompts
**Prompt:**
> Please refine the prompts I wrote: improve the grammar and the way I asked, where possible.
>
> Don't keep my original prompts. Replace them with grammatically correct, better-worded versions.

**Refined (RACE):**
- **Role:** Act as an editor.
- **Action:** Rewrite every prompt I sent with correct grammar and clearer wording, and show those versions instead of the originals.
- **Context:** My prompts were typed quickly and are hard to read. Reviewers will read the transcript and this log.
- **Expectation:** Clear, correct prompts with the same meaning, and a note saying they were edited.

**AI:** Wrote a corrected version of each prompt (same meaning, nothing added) in [prompt-cleanups.json](prompt-cleanups.json). The export script and this log now show those versions instead of the typed ones, including where the automatic summaries quote them. It suggested keeping the originals, since the challenge asks for the real history. When I said not to keep them, it did as I asked, and added a note at the top of both files saying the prompts were corrected after the session.
**Me:** _TODO_

---

_Add later prompts here as you go._
