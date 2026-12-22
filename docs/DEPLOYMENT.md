# Deploying DealDesk for free

**Live:** app https://intern-build-challenge.vercel.app · API https://intern-build-challenge.onrender.com

| Part | Host | Free tier notes |
| --- | --- | --- |
| PostgreSQL | **Neon** (neon.tech) | Free plan, no expiry. Small storage cap, far more than 30 listings need. Compute sleeps when idle and wakes in about a second. |
| Backend (FastAPI in Docker) | **Render** (render.com) | Free web service. **Sleeps after ~15 min idle**, so the first request then takes ~30–60 s. The frontend shows a "server is waking up" message while it waits. |
| Frontend (static React build) | **Vercel** (vercel.com) | Hobby plan, free. Rebuilds on every push. |

Order matters: **database → backend → frontend → back to backend for CORS.**

---

## 0. Push the code to your own GitHub repo

This folder was cloned from the challenge repo, so its `origin` points there. Point it at your own empty repo:

```bash
git remote rename origin upstream          # keep the challenge repo as "upstream"
git remote add origin https://github.com/<you>/<your-repo>.git
git add -A && git commit -m "DealDesk: investor marketplace (Track 1)"
git push -u origin main
```

Check before pushing: `git status` must **not** list `.env`. It is git-ignored.

## 1. Neon: create the database

1. Sign up at https://neon.tech and create a project (pick the region closest to your Render region, e.g. US East).
2. On the project dashboard, click **Connect** and copy the connection string. It looks like
   `postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=require`
3. Keep it somewhere private. It is a password. **Never commit it.**

No tables to create: the API creates them and loads the 30 listings the first time it starts.

## 2. Render: deploy the API

Option A, Blueprint (uses `render.yaml` in this repo):
1. https://render.com → **New → Blueprint** → connect GitHub → pick your repo.
2. It asks for the two secrets:
   - `DATABASE_URL` = the Neon string from step 1
   - `CORS_ORIGINS` = put `http://localhost:5173` for now; you'll update it in step 4
3. Click **Apply**. The first Docker build takes a few minutes.

Option B, manual: **New → Web Service** → your repo → Language **Docker**, Root Directory `backend`, Instance type **Free**, Health check path `/api/health`, and add the same environment variables.

Check it: open `https://<your-service>.onrender.com/api/health`. You should get `{"status":"ok","database":"ok","version":"<commit>"}`, where `version` is the commit Render is running.
Also try `https://<your-service>.onrender.com/docs` for the interactive API docs.

## 3. Vercel: deploy the frontend

1. https://vercel.com → **Add New → Project** → import your repo.
2. **Root Directory: `frontend`**. Framework is detected as Vite: build `npm run build`, output `dist`.
3. Environment variable: `VITE_API_URL` = `https://<your-service>.onrender.com` (no trailing slash).
4. **Deploy**. You get `https://<your-app>.vercel.app`.

`frontend/vercel.json` makes deep links like `/deals/P021` work on refresh.

> `VITE_API_URL` is baked in at build time. If you change it, redeploy the frontend.

## 4. Render again: allow the frontend's origin (CORS)

In Render → your service → **Environment**, set
`CORS_ORIGINS` = `https://<your-app>.vercel.app`
(add more, comma-separated, e.g. `https://<your-app>.vercel.app,http://localhost:5173`). Save. Render redeploys.

## 5. Verify the live site

```bash
./scripts/smoke_test.sh https://<your-service>.onrender.com
```
Then on your phone: open the Vercel URL, save a deal, refresh, and check it's still saved.
Redeploy the backend (Render → Manual Deploy) and check again: the data lives in Neon, so it survives.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Page loads, then "Can't reach the server" | `VITE_API_URL` wrong or missing | Fix it in Vercel and **redeploy** |
| Browser console: "blocked by CORS policy" | `CORS_ORIGINS` doesn't exactly match the Vercel URL | Include `https://`. A trailing `/` is ignored by the API now, but older builds needed the exact origin. Check with `curl -s -D - -o /dev/null -H "Origin: https://<your-app>.vercel.app" https://<your-service>.onrender.com/api/health` and look for `access-control-allow-origin` |
| Render build: `failed to read dockerfile: open Dockerfile: no such file or directory` | Root Directory not set, so Render looks for the Dockerfile at the repo root | Settings → Build & Deploy: Root Directory `backend`, Dockerfile Path `./Dockerfile` |
| `{"detail":"Not Found"}` at the Render URL | Nothing is served at `/`; it's an API | Open `/api/health` or `/docs` instead. This is not an error |
| First load takes ~1 minute | Render free instance was asleep | Expected on the free tier |
| Render logs: `password authentication failed` | Neon string copied incompletely | Re-copy it from Neon → Connect |
| Render logs: `Field required ... DATABASE_URL` | Env var not set | Add it in Render → Environment |

## Cost at this scale

$0/month. Neon free, Render free, Vercel Hobby free.

**What breaks first with 1,000 users:** the Render free instance (one small, sleeping container), then the ranking endpoint, which scores every listing on every request. That's fine for 30 listings, but at thousands of listings it needs caching or storing scores. Next would be the lack of accounts: everyone shares one shortlist. See the decision log.
