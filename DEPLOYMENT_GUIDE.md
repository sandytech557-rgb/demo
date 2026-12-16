# HackSphere Zero-Budget Deployment Guide (₹0/month)

This guide deploys **HackSphere** on a **₹0/month initial architecture** compatible with the existing React + Vite frontend, Node.js + Express backend, and MongoDB Atlas database.

---

## 1. Architecture Overview (₹0 Initial Cost)

```
Student Browser
   │
   ├── Static Assets (HTML/JS/CSS) ──► Cloudflare Pages + Cloudflare Global CDN (₹0, unlimited bandwidth)
   │
   └── Dynamic API Calls (/api/*) ───► Vercel Serverless Node.js (Hobby ₹0) /api/index.js
                                              │
                                              ├── In-Memory Warm Cache + Edge CDN (Cache-Control s-maxage)
                                              └── MongoDB Atlas M0 Shared Cluster (₹0, 512 MB, max 500 conn)
```

### Free-Tier Quotas to Respect
| Layer | Provider | Free Tier Limit | HackSphere Protection Built-In |
|---|---|---|---|
| **Frontend + CDN** | Cloudflare Pages | Unlimited bandwidth, 500 builds/month | Route/vendor code splitting (`55 kB` entry), immutable `/assets/*` caching (`_headers`), SPA fallback (`_redirects`) |
| **Serverless API** | Vercel Hobby | 100 GB-hrs / month, 10s function timeout, 100 GB bandwidth | `s-maxage=300` Edge CDN headers on public GETs, `compression`, `maxTimeMS(3500)` DB query guard |
| **Database** | MongoDB Atlas M0 | 512 MB storage, **500 max connections**, shared RAM/vCPU | Global connection reuse across warm invocations + `maxPoolSize=5` in serverless mode (`server/db.js`), compound & `2dsphere` indexes |
| **Source Control & Sync** | GitHub + GitHub Actions | 2,000 CI min/month (public repos unlimited) | Scheduled live sync & expiry sweep via workflow or `/api/admin/sync` |

---

## 2. Step-by-Step Deployment

### Step 1: Prepare MongoDB Atlas (₹0 M0 Tier)
1. Create or open your **M0** cluster in MongoDB Atlas.
2. Under **Database Access**, confirm database user `sandytech557_db_user` has `readWrite` permission on the `hacksphere` database with your newly rotated password.
3. Under **Network Access**, add `0.0.0.0/0` (required because Serverless functions use dynamic egress IPs; security is enforced by strong credentials + TLS + JWT + admin middleware).
4. Copy your SRV connection string:
   ```
   mongodb+srv://sandytech557_db_user:<YOUR_NEW_PASSWORD>@<YOUR_CLUSTER_HOST>/hacksphere?retryWrites=true&w=majority
   ```

### Step 2: Push Repository to GitHub
Verify `.gitignore` excludes `.env`, `server/.env`, `client/.env`, `node_modules/`, `server/data/`, and `client/dist/` before pushing:
```bash
git status
git add .
git commit -m "Prepare HackSphere for Cloudflare Pages + Serverless + MongoDB Atlas"
git push origin main
```

### Step 3: Deploy Backend Serverless API (Vercel Hobby — ₹0)
The repository includes `api/index.js` and `vercel.json`, which expose the Express app (`server/app.js`) without rewriting the backend.
1. Import the GitHub repository into **Vercel** (select **Other** framework preset; no build command needed for `api/index.js`).
2. Add **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI` = `mongodb+srv://sandytech557_db_user:<YOUR_NEW_PASSWORD>@<YOUR_CLUSTER_HOST>/hacksphere?retryWrites=true&w=majority`
   - `JWT_SECRET` = *(generate a strong 32+ char random secret)*
   - `CLIENT_URL` = `https://<your-pages-domain>.pages.dev,http://localhost:5173`
   - `SERVERLESS` = `true`
   - `MONGO_MAX_POOL_SIZE` = `5`
   - `ADMIN_EMAIL` = `admin@hacksphere.in`
   - `ADMIN_PASSWORD` = *(strong production admin password)*
3. Deploy and verify `https://<your-vercel-domain>.vercel.app/api/health` returns `200` with `"dbConnected": true`.
4. Trigger your initial verified hackathon sync by logging into `/admin` or calling `POST /api/admin/sync` with your admin JWT.

### Step 4: Deploy Frontend to Cloudflare Pages (₹0)
1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select your GitHub repository and set:
   - **Root directory:** `client`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Add **Environment Variable** in Cloudflare Pages:
   - `VITE_API_URL` = `https://<your-vercel-domain>.vercel.app/api`
4. Deploy! Cloudflare Pages automatically applies `client/public/_headers` (immutable asset caching + security headers) and `client/public/_redirects` (SPA routing).
5. Put Cloudflare in front of your custom domain (if using one) with **Auto Minify / Brotli** enabled and **Cache Rules** respecting origin `Cache-Control` (`s-maxage=300`) for public `GET /api/hackathons/*` endpoints.

---

## 3. When an Infrastructure Upgrade Becomes Necessary

Do **not** pay for infrastructure prematurely. Upgrade only when one of these concrete thresholds is observed in `/api/metrics` or provider dashboards:

1. **Database Connection Saturation (>350–400 concurrent Atlas connections):**
   - Trigger: `MongoDB Atlas Metrics → Connections > 380` or `503 Database temporarily busy` responses during concurrent writes/cold starts.
   - Upgrade path: Upgrade Atlas M0 → **M2/M10** or introduce **Upstash Redis** (free tier 10k req/day, then pay-as-you-go) for shared read caching + rate-limiting across serverless instances.
2. **Simultaneous Login Burst CPU Bottleneck (>250 simultaneous `POST /api/auth/login` per second):**
   - Trigger: Login P95 latency exceeds `1.5s` during campus fest/announcement spikes.
   - Upgrade path: Offload student authentication to an edge/dedicated auth service or scale backend to a multi-vCPU container service (or lower concurrent login strain via refresh tokens / longer-lived JWTs).
3. **Serverless Execution / Bandwidth Quota (>80% of Vercel 100 GB-hrs/month or 10s timeout):**
   - Trigger: High uncached write volume or personalized API traffic exceeding free serverless limits.
   - Upgrade path: Move backend `server/cluster.js` to a low-cost multi-core VPS / managed container alongside Cloudflare CDN.
4. **Storage Growth (>400 MB on Atlas M0 512 MB cap):**
   - Trigger: Archived hackathons and registration history approach 400 MB.
   - Upgrade path: Periodically prune expired hackathons older than 12 months or upgrade Atlas storage tier.
