# IPL AUCTION ARENA

A production-quality, real-time multiplayer IPL Player Auction Simulator built with Next.js 16 (App Router), TypeScript, Tailwind CSS, Supabase PostgreSQL + Realtime, and a zero-config local SQLite + Server-Sent Events (SSE) persistence engine for instant local multiplayer testing.

## Features

- **Two Authoritative Roles**:
  - **Host / Auctioneer**: Create rooms (Custom Fantasy or Official IPL 2027 Franchise Mode), share room codes, non-localhost invite links & scannable QR codes, approve/reject/assign/remove teams, drag-and-drop category queue boxes (`Legends`, `Batters`, `Wicketkeepers`, `All-Rounders`, `Bowlers`) before or during live bidding, control timers, declare SOLD/UNSOLD, and revert accidental sales via confirmation-based Undo.
  - **Team Owners (up to 10 teams)**: Join via code, QR code, or invite link, claim an IPL 2027 franchise (with exact 184 retained players & remaining purses) or create a custom team, bid live against a server-authoritative countdown clock, manage squad balance & Playing XI (max 4 overseas), and export squads.
  - **Mandatory Explicit Leave**: Hosts and participants stay registered in an active room until explicitly clicking **Leave Room** (or Host **Close & Leave**), preventing accidental abandonment or joining multiple rooms at once.
  - **Spectator Mode**: Watch live bidding, purses, leaderboards, and history read-only.
- **Curated 250-Player Pool + IPL Legends**:
  - **250 Curated Players**: 16 iconic IPL **Legends** (`MS Dhoni`, `Yuvraj Singh`, `Suresh Raina`, `Chris Gayle`, `AB de Villiers`, `Lasith Malinga`, etc.), all **74 Overseas** auction players, capped & experienced Indian stars, and **132 retained stars**, while filtering out unknown recent domestic players.
  - All **10 official IPL 2027 franchises** and all **184 retained squad players** remain pre-loaded on their team rosters in Franchise Mode.
  - Search, filter (`Legends`, `Auction Pool`, `Retained Stars`, Indian/Overseas, Role, Capped/Uncapped), add custom players, and import via **CSV or JSON**.
- **Server-Side Validation & Atomic Concurrency**:
  - Every bid is validated server-side against remaining purse, squad size limit, overseas quota, minimum-squad reserve guardrail, tiered bid increment brackets, and highest-bidder checks.
  - Executed inside `SELECT ... FOR UPDATE` PostgreSQL RPCs (Supabase) or `BEGIN IMMEDIATE` transactions (SQLite) so simultaneous bids never produce duplicate sales or inconsistent purses.
- **Persistence & Reconnection**:
  - Auction state, bids, purchases, purses, and squads survive page refreshes and temporary disconnections.

---

## Quick Start & Multi-Device LAN Mode (Phones / Laptops on Same Wi-Fi)

To run locally using the built-in Node 22 SQLite + SSE engine without Supabase credentials, use the explicit local dev launcher (or set `ENABLE_LOCAL_SQLITE=true` in `.env.local`):

```bash
npm install
npm run dev:local
```

When `.env.local` has your Supabase credentials configured, run `npm run dev` to test directly against Supabase Cloud. Both scripts bind to `0.0.0.0:3000`. Inside any room, the **Invite & QR Code** card automatically detects your LAN IPv4 address (for example `http://192.168.1.x:3000/join?code=XXXXXX`) instead of copying `localhost`, so phones and other laptops on the same Wi-Fi can scan the QR code or open the copied link directly. You can also paste any public/Cloudflare Tunnel/ngrok URL into the Invite card to update both the copied link and QR code.

---

## 24/7 Cloud Deployment (Works Even When Your Laptop Is Off)

Running `npm run dev` on your own laptop only serves the site while your laptop stays on. To let **any friend on any device anywhere in the world** open the website, sign in, and host/join auctions 24/7, deploy using **Supabase** (persistent database + auth + realtime) plus either **Google Cloud Run** or **Vercel**:

### Step 1: Configure Supabase PostgreSQL & Auth
1. Open your Supabase project (e.g., [https://supabase.com](https://supabase.com)):
   - In **Authentication → Providers → Email**, disable *Confirm email* (optional, for instant registration) and enable **Anonymous Sign-Ins** (*Authentication → Settings → Allow anonymous sign-ins*) so friends can click **Quick Enter** with just a display name.
   - Copy `Project URL`, `anon public` key, and `service_role` key from **Project Settings → API**.
2. Run SQL Migrations (in order) in the Supabase SQL Editor:
   - `supabase/migrations/0001_initial_schema.sql` (Creates all 11 tables, foreign keys, indexes, and enables Supabase Realtime)
   - `supabase/migrations/0002_rls_and_policies.sql` (Enables Row-Level Security & role-based policies)
   - `supabase/migrations/0003_atomic_auction_rpcs.sql` (Creates atomic `SELECT ... FOR UPDATE` PL/pgSQL RPCs for bidding, SOLD, UNSOLD, and Undo)
   - `supabase/migrations/0004_seed_ipl2027.sql` (Seeds the curated 250-player catalog: 16 Legends + 102 IPL 2027 Auction Stars + 132 Retained Stars)
   - `supabase/migrations/0005_grants_and_api_privileges.sql` (Grants Data API privileges to `service_role`, `authenticated`, and `anon`)

### Option A: Deploy to Google Cloud Run (Docker)
This repository includes a production multi-stage [Dockerfile](file:///d:/auction/Dockerfile) (`output: 'standalone'` when `DOCKER_BUILD=1`) configured for Google Cloud Run (`PORT=8080`, `HOSTNAME=0.0.0.0`).

Install and authenticate the Google Cloud CLI (`gcloud`) with your Google Cloud project account, then build and deploy from the repository root:

```bash
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

# Option A1: Deploy with Cloud Build + Supabase env vars (recommended for multi-instance production)
gcloud builds submit --tag gcr.io/YOUR_GCP_PROJECT_ID/ipl-auction-arena .

gcloud run deploy ipl-auction-arena \
  --image gcr.io/YOUR_GCP_PROJECT_ID/ipl-auction-arena \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co,NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY,AUTH_SESSION_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET,NEXT_PUBLIC_SITE_URL=https://YOUR_CLOUD_RUN_URL"
```

> **Note**: Because Next.js inlines `NEXT_PUBLIC_*` environment variables during `npm run build` for browser Supabase clients, either pass `--build-arg NEXT_PUBLIC_SUPABASE_URL=... --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=...` during `docker build` / `cloudbuild.yaml`, or deploy on Vercel where build + runtime env vars are shared automatically. If running Cloud Run without Supabase (SQLite fallback mode), pass `--max-instances=1` (note SQLite on Cloud Run container disk resets on redeploy/scale-to-zero).

### Option B: Deploy to Vercel (Zero-Config Next.js Hosting)
1. Push this repository to GitHub (never commit `.env.local`).
2. Import the repo at [https://vercel.com/new](https://vercel.com/new) and ensure **Node.js Version** is set to **22.x** in Project Settings.
3. Add these Environment Variables in Vercel Project Settings (both legacy `ANON_KEY` / `SERVICE_ROLE_KEY` and Supabase's newer `PUBLISHABLE_KEY` / `SECRET_KEY` formats are supported):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   # Either legacy anon key OR modern publishable key:
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   # Either legacy service_role key OR modern secret key (SERVER-ONLY):
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-or-secret-key
   AUTH_SESSION_SECRET=a-long-random-32-char-secret
   NEXT_PUBLIC_SITE_URL=https://your-app.vercel.app
   ```
   *(If you use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` as variable names instead, those are detected automatically too.)*
4. Click **Deploy** (without reusing stale build caches if adding `NEXT_PUBLIC_*` variables for the first time). Your public `https://your-app.vercel.app` URL works from any laptop, phone, or tablet 24/7.
