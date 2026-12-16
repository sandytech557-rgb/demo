# HackSphere Staging Load Testing & Capacity Report

Generated from **k6** runs against an **isolated ephemeral staging MongoDB database** (`hacksphere_staging`, separate from `server/data/mongodb` so no real user data or primary records were modified) — [staging-capacity-report.json](file:///Users/sandeepmahato07/prat1/loadtests/staging-capacity-report.json).

---

## 1. Test Environment & Methodology

- **Cluster Architecture:** 8-worker Node.js cluster (`server/cluster.js`) connected to a shared staging MongoDB instance with `compression`, `helmet`, TTL caching (`appCache`), `maxTimeMS(3500)`, `12s` request timeouts, `overloadProtectionMiddleware`, and `worker_threads` `bcryptjs` offloading.
- **Traffic Pattern:** `ramping-vus` (3s ramp-up → 10s sustained hold → 2s ramp-down) with randomized user think-time (`sleep(0.2 + Math.random() * 0.5)`).
- **Important Scope Note:** Executed locally on a 10-core Apple Silicon host without WAN RTT to MongoDB Atlas M0 or Vercel Hobby serverless cold starts/invocation caps. Default k6 `--summary-export` prints `avg`, `p(90)`, `p(95)`, and `max` (not `p(99)`).

---

## 2. Simultaneous Duplicate Registration Test (`k6-simultaneous-reg.js`)

- **Scenario:** **200 concurrent VUs** firing **600 simultaneous `POST /api/student/registrations/:hackathonId`** requests for the **exact same student and hackathon**.
- **Results:**
  - **Requests Sent:** `600`
  - **HTTP `201 Created`:** **`1`**
  - **HTTP `409 Conflict` (Already Registered):** **`577`**
  - **Timeouts / Connection Drops (at `12s` / OS SYN queue):** `22` (`3.67%`)
  - **Avg Response (succeeded/409):** `36.09 ms` (`475.18 ms` overall avg, `100.21 ms` P95)
  - **Exact MongoDB `Registrations` rows created:** **`1`** (zero duplicates)

---

## 3. Read-Heavy Load Test Results (`k6-read-heavy.js`)

**Endpoints:** `/` Homepage, `/api/hackathons/featured`, `/api/hackathons/nearby`, `/api/hackathons` (20/page), `/api/hackathons/:slug`.

| VUs | Total Requests | Req/s | Avg Response | P95 Response | Max Response | Failed | Error Rate | DB Ops/sec | Aggregate RSS (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **100** | 13,921 | 895.14 | 0.43 ms | 0.70 ms | 7.97 ms | 0 | 0.00% | 27.62 | 1,624.7 |
| **500** | 70,636 | 4,558.38 | 0.25 ms | 0.43 ms | 7.59 ms | 0 | 0.00% | 4.41 | 1,897.9 |
| **1,000** | 141,436 | 9,062.26 | 0.27 ms | 0.56 ms | 8.78 ms | 0 | 0.00% | 9.07 | 2,078.1 |
| **2,500** | 338,451 | 21,658.77 | 4.04 ms | 17.77 ms | 90.37 ms | 0 | 0.00% | 22.37 | 2,269.2 |
| **5,000** | 370,576 | 23,738.17 | 81.64 ms | 244.72 ms | 7,240.93 ms | 0 | 0.00% | 5.39 | 2,501.4 |

### Read Endpoint Averages (ms)
| VUs | Home | Featured | Nearby | Search (20/page) | Detail |
|---:|---:|---:|---:|---:|---:|
| **100** | 0.52 | 0.43 | 0.35 | 0.49 | 0.33 |
| **500** | 0.33 | 0.25 | 0.21 | 0.29 | 0.17 |
| **1,000** | 0.40 | 0.25 | 0.21 | 0.29 | 0.18 |
| **2,500** | 10.14 | 3.01 | 2.39 | 2.45 | 2.20 |
| **5,000** | 234.93 | 52.17 | 38.65 | 41.45 | 41.02 |

**Read-Heavy Assessment:** Meets all targets up to **5,000 VUs** (`244.72 ms` P95 `< 500 ms` target, `0.00%` error rate `< 1%`).

---

## 4. Write-Heavy Load Test Results (`k6-write-heavy.js`)

**Endpoints:** `POST /api/auth/login`, `POST /api/auth/register` (5% new signups), `POST`/`DELETE /api/student/saved/:id`, `POST /api/student/registrations/:id` (`201` / `409`).

| VUs | Total Requests | Req/s | Avg Response | P95 Response | Failed | Error Rate | DB Ops/sec | Aggregate CPU % (16 procs) | Aggregate RSS (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **100** | 7,255 | 468.97 | 3.21 ms | 2.48 ms | 0 | 0.00% | 508.48 | 1.9% | 1,662.6 |
| **500** | 27,235 | 1,756.88 | 61.82 ms | 29.35 ms | 0 | 0.00% | 1,896.65 | 7.8% | 2,029.4 |
| **1,000** | 26,968 | 1,497.49 | 241.98 ms | 124.39 ms | 15 | 0.06% | 1,718.57 | 929.8% | 1,967.0 |
| **2,500** | 2,677 | 148.57 | 11,204.46 ms | 12,002.54 ms | 2,495 | 93.20% | 410.66 | 970.8% | 1,803.0 |
| **5,000** | 5,001 | 277.33 | 12,002.47 ms | 12,023.77 ms | 5,000 | 99.98% | 779.65 | 977.1% | 2,043.4 |

### Write Endpoint Averages (ms)
| VUs | Login (`200`) | Signup (`201`) | Save (`200`) | Registration (`201`/`409`) |
|---:|---:|---:|---:|---:|
| **100** | 55.63 | 58.11 | 0.91 | 0.71 |
| **500** | 1,272.94 | 1,618.71 | 2.66 | 2.77 |
| **1,000** | 5,559.73 | 6,054.38 | 15.44 | 13.78 |
| **2,500** | 11,986.28 | 12,001.56 | 13.13 | 17.30 |
| **5,000** | 12,004.88 | 12,004.75 | — | — |

---

## 5. Maximum Verified Capacity, Bottlenecks & Upgrade Costs

1. **Maximum Successfully Tested Concurrent Users:**
   - **Read-Heavy Browsing / Discovery:** **5,000 VUs** (`23,738 req/s`, `244.72 ms` P95, `0.00%` error rate).
   - **Write-Heavy + Simultaneous Logins/Signups:** **500 VUs** within `< 1%` error rate and `29.35 ms` overall P95 (`2.77 ms` registration avg), degrading at **1,000 VUs** (`0.06%` errors, `5.5–6.0s` login/signup avg), and **failing at 2,500–5,000 VUs** (`93.2%–99.98%` timeouts).
2. **Primary Bottleneck:** CPU saturation from simultaneous `bcrypt` (cost 10) password hashing/comparison during `POST /api/auth/login` and `POST /api/auth/register` bursts (`929–977%` CPU across cores), which triggers `12s` request timeouts at `2,500+` simultaneous auth requests. By contrast, authenticated `save` (`0.9–15.4 ms`) and `registration` (`0.7–17.3 ms`) stay well below the `2,000 ms` target.
3. **Estimated Infrastructure Upgrade Costs (Only When Needed):**
   - **Initial Setup (₹0 / month):** Cloudflare Pages Free + Vercel Hobby Free + MongoDB Atlas M0 Free (`512 MB`, `500` max connections).
   - **When scaling past ~500 concurrent write/login users or multi-instance serverless:**
     - **Shared Cache & Rate Limiting:** Upstash Redis (Free up to 10k cmds/day, ~\$10/month / ~₹850/month pay-as-you-go beyond free tier).
     - **Dedicated Compute for Auth / Backend:** Managed multi-vCPU VPS / container (e.g., Hetzner/DigitalOcean ~\$6–\$24/month / ~₹500–₹2,000/month).
     - **Database Upgrade (when Atlas M0 >380/500 connections or >400 MB storage):** MongoDB Atlas M2 (~\$9/month / ~₹765/month) or M10 dedicated (~\$57/month / ~₹4,850/month).
