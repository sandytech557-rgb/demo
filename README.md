# HackSphere — Hackathon Discovery Platform for B.Tech CSE Students

**HackSphere** is a full-stack hackathon discovery platform built exclusively for B.Tech students in Computer Science Engineering (CSE), Information Technology (IT), Artificial Intelligence & Machine Learning (AI/ML), Data Science, and Cyber Security.

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide Icons, Leaflet + OpenStreetMap
- **Backend:** Node.js, Express
- **Database:** MongoDB via Mongoose (`Users`, `Hackathons`, `SavedHackathons`, `Registrations`, `Organizers`)
- **Authentication:** JWT + `bcryptjs`

## Key Features
1. **Featured High Prize Pool Hackathons** (sorted strictly highest prize pool → lowest prize pool)
2. **Hackathons Near Your Location** (browser geolocation + manual City/State/PIN code fallback, Haversine distance sorting, interactive OpenStreetMap venue pins, dynamic average prize pool calculation with exact event count explanation)
3. **Explore All Other Hackathons** (search, multi-dimensional filters, sorting, active vs expired/archive view)
4. **Dedicated Hackathon Details Page** (description, problem statement, 1st/2nd/3rd prize breakdown, eligibility, required skills, team rules, schedule/rounds, venue map, organizer info, FAQs, rules, and **Register Now** redirect to the official registration URL)
5. **Student Auth, Profile, Saved Hackathons & Registration Tracker**
6. **Live Official Data Sync & Admin Verification Console** (ingests real hackathons from Unstop, Devfolio, Devpost, and HackerEarth; auto-archives expired events; allows admins to add/edit/verify/feature/delete hackathons)

## Running Locally

### 1. Backend
```bash
cd server
npm install
npm run dev
```
By default, if `MONGO_URI` is not set in `.env`, the server starts a persistent local MongoDB instance via `mongodb-memory-server` (stored in `server/data/mongodb`). Set `MONGO_URI` in `server/.env` to connect to an external MongoDB cluster.

### 2. Frontend
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

### Production Build
```bash
npm run build
npm start
```

### Default Admin Console Credentials (for testing `/admin`)
- **Email:** `admin@hacksphere.in` (override with `ADMIN_EMAIL` env var)
- **Password:** `Admin@HackSphere2026` (override with `ADMIN_PASSWORD` env var)
