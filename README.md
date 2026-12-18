<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="client/public/brand/hackysy-logo-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="client/public/brand/hackysy-logo-light.png" />
    <img alt="HACKYSY Logo" src="client/public/brand/hackysy-logo-dark.png" width="280" />
  </picture>
</p>

# HACKYSY — Hackathon Discovery Platform for B.Tech CS Students

**HACKYSY** is a full-stack hackathon discovery platform built for B.Tech students in Computer Science Engineering (CSE), Information Technology (IT), AI & Machine Learning, Data Science, and Cybersecurity.

- **Live Deployment:** [https://prat1-seven.vercel.app](https://prat1-seven.vercel.app)
- **Repository:** [https://github.com/sandytech557-rgb/demo](https://github.com/sandytech557-rgb/demo)

---

## Key Features

1. **Featured High Prize Pool Hackathons** — Ranked descending by verified prize pool with deadline countdowns, eligibility criteria, team size limits, and official organizer links.
2. **Nearby Campus & City Discovery** — Uses verified college campus coordinates or explicit user-triggered browser geolocation, LocationIQ forward/reverse geocoding + college autocomplete, Haversine distance sorting, and interactive Leaflet (`Esri World Imagery` satellite + street/dark) mapping.
3. **Full Directory Search & Filters** — Debounced search, domain track index, mode/location/prize/deadline/sort filters, active vs. expired archive toggle, and 20-item pagination.
4. **Authentication & Security** — Google OpenID Connect (`PKCE S256` + `state` + `nonce` + `google-auth-library`), `HttpOnly` cookie & JWT sessions, `login_history` tracking, `bcryptjs` password hashing, Helmet security headers, rate limiting, and atomic duplicate-registration prevention (`Registrations` unique compound index).
5. **Dark & Light Modes** — Default dark engineering theme plus SkillSwap-inspired Light Mode with 6 configurable light background templates saved in `localStorage`.
6. **Automated Feed Synchronization** — Scheduled & manual sync from public hackathon feeds (Unstop, Devfolio, Devpost, HackerEarth) with deduplication and expiration sweeps.

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide Icons, Leaflet
- **Backend:** Node.js (ESM), Express, Cookie Parser, Helmet, Express Rate Limit
- **Database:** MongoDB Atlas via Mongoose (`Users`, `login_history`, `Hackathons`, `SavedHackathons`, `Registrations`, `StudentProfiles`, `Organizers`, `LoginAttempts`, `GeocodeCaches`)
- **Integrations:** Google OAuth 2.0 / OpenID Connect, LocationIQ Geocoding API
- **Hosting:** Vercel Serverless Functions + Static CDN

---

## Project Structure

```text
├── api/                 # Vercel serverless API adapter
├── client/              # React + Vite frontend
│   ├── public/brand/    # HACKYSY SVG/PNG brand assets & favicons
│   └── src/
├── server/              # Express backend, Mongoose models, OAuth & sync services
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   └── utils/
├── tests/               # MongoDB, Registration concurrency, LocationIQ, OAuth, & Browser audits
├── vercel.json          # Vercel build, SPA routing & cron schedule
└── dev.mjs              # Local full-stack dev runner
```

---

## Local Setup

### 1. Configure Environment Variables

Copy the template and fill in your credentials locally (never commit `server/.env`):

```bash
cp server/.env.example server/.env
```

Required variables in `server/.env`:
- `MONGODB_URI` — MongoDB Atlas connection string (`mongodb+srv://...`)
- `JWT_SECRET` — Strong random JWT signing secret
- `CLIENT_URL` — `http://localhost:5173` (or production URL)
- `LOCATIONIQ_API_KEY` — LocationIQ API token for geocoding & college search
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Google Cloud Web OAuth credentials (`http://localhost:5173/api/auth/google/callback`)
- `ADMIN_EMAIL` & `ADMIN_PASSWORD` — Admin console credentials (optional overrides)

### 2. Install Dependencies & Run

```bash
npm install
npm --prefix server install
npm --prefix client install
npm run dev
```

Frontend runs at `http://localhost:5173` and proxies `/api/*` to the backend at `http://localhost:5001`.

### 3. Production Build & Verification

```bash
npm run build                        # Build React production bundle
node tests/verify-mongodb.mjs        # Verify MongoDB connection, indexes & pagination
node tests/verify-registration.mjs   # Verify atomic duplicate-registration prevention
node tests/verify-locationiq.mjs     # Verify LocationIQ forward/reverse/autocomplete & guardrails
node tests/verify-google-oauth.mjs   # Verify Google OIDC PKCE/state/nonce & cookie flow
npm run test:browser                 # Automated Chrome audit (themes, geo, responsiveness)
```

---

## License

Released under the [MIT License](LICENSE).
