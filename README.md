# HeatRunway

**Tagline:** *Know when warmth will run out. Get help before it does.*  
**Event:** Hackstead: Winterfest

HeatRunway is a winter emergency preparedness and community-assistance coordination prototype. It pairs a transparent first-order indoor-cooling planning estimate (**Warmth Runway**) with **Intervention Slack** (`runway_low_min - estimated_response_min`) to help human coordinators prioritize and coordinate community assistance.

> **Safety & Limitations Disclaimer**  
> - Planning estimate only. Not a medical safety prediction or guarantee.  
> - HeatRunway is **not** an emergency-dispatch replacement. For life-threatening situations, contact official emergency services (911 / 112) immediately.  
> - Never autonomously dispatches volunteers; a human coordinator reviews and confirms every assignment.  
> - All households, temperatures, addresses, volunteers, warming centres, and incidents in the demo are **synthetic**.

---

## Architecture

- **Frontend (`frontend/`)**: Next.js App Router, React, TypeScript, Tailwind CSS, Lucide icons, IndexedDB offline queue (`src/lib/offlineQueue.ts`), PWA service worker (`public/sw.js`).
- **Backend (`backend/`)**: Python FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite local default for zero-friction dev; PostgreSQL/Supabase compatible via `DATABASE_URL`).
  - `app/services/thermal_service.py`: Deterministic first-order cooling model (`T_in(t) = T_out + (T_0 - T_out) * exp(-t / tau)`), internal unit: minutes, explicit uncertainty bands, `INSUFFICIENT` guardrails.
  - `app/services/priority_service.py`: Transparent, versioned (`v1.0`) priority rules & Intervention Slack.
  - `app/services/matching_service.py`: Capability/availability/verification/capacity filtering & ranking.
  - `app/services/simulator_service.py`: Deterministic synthetic outage simulator comparing FCFS vs. Intervention Slack.
  - `app/services/weather_service.py`: Open-Meteo adapter with graceful synthetic fallback.
- **Database Migrations & RLS (`supabase/migrations/001_initial_schema.sql`)**: Full PostgreSQL + PostGIS schema and Row Level Security policies for all 12 tables.

---

## Environment Variables (Names Only)

See `.env.example`:
- Frontend: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_MAP_STYLE_URL`
- Backend: `DATABASE_URL`, `DEMO_MODE`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `OPEN_METEO_BASE_URL`, `OPENAI_API_KEY`, `ENVIRONMENT`

---

## Local Run, Test & Build Commands

### 1. Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```
Run backend tests:
```powershell
backend\.venv\Scripts\pytest backend\tests\test_heatrunway.py -v
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm run dev
```
Lint & production build:
```powershell
cd frontend
npm run lint
npm run build
```

### 3. Supabase Auth & Redirect URL Setup

1. Run `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_auth_profiles_and_rls.sql` in your Supabase SQL Editor.
2. In **Supabase → Authentication → URL Configuration**, add:
   - Site URL: `https://heatrunway.vercel.app` (or `http://localhost:3000` for local dev)
   - Redirect URLs: `https://heatrunway.vercel.app/onboarding`, `https://heatrunway.vercel.app/reset-password`, `http://localhost:3000/onboarding`, `http://localhost:3000/reset-password`
3. **Provisioning the first Coordinator/Admin**: Public signup only allows `resident` or `volunteer` (`pending_approval`). To promote a user to `coordinator`, run in Supabase SQL Editor:
   ```sql
   UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"coordinator"}'::jsonb WHERE email = 'coordinator@example.com';
   UPDATE public.profiles SET role = 'coordinator', approval_status = 'approved' WHERE email = 'coordinator@example.com';
   ```

---

## Recommended 3–5 Minute Judge Demo Flow

1. **Landing (`/`) & Sign-in (`/sign-in`)**: Show problem framing, safety disclaimer, and enter **Demo Resident**.
2. **Resident Report (`/resident/report`)**: Submit two cooling indoor readings (`19.2°C -> 18.4°C` over `30 min`), no backup heat, transport requested -> view transparent **HeatRunway Estimate** (`/resident/estimate/[id]`).
3. **Coordinator Operations (`/coordinator`)**: Switch to **Demo Coordinator**, inspect the Priority Queue sorted by Intervention Slack, open the case (`/coordinator/incidents/[id]`), review reason codes, and assign `Volunteer V-02` + `Northside Centre`.
4. **Volunteer Lifecycle (`/volunteer`)**: Switch to **Demo Volunteer V-02**, accept task -> mark en route -> arrived -> delivered.
5. **Resident Confirmation (`/resident/requests`)**: Switch back to **Demo Resident**, confirm safe & warm to close the request.
6. **Warming Centres (`/coordinator/centres`) & Simulator (`/coordinator/simulator`)**: Show capacity verification freshness and run the deterministic FCFS vs. Intervention Slack comparison.

---

## AI / Tool & Library Attribution

- **Libraries/APIs**: Next.js, React, Tailwind CSS, Lucide React, FastAPI, SQLAlchemy, Pydantic, PyJWT, httpx, pytest, Open-Meteo API, Supabase PostgreSQL/PostGIS/Auth design.
- **AI Assistance**: Built during Hackstead: Winterfest with Google Antigravity assisting in scaffolding, implementation, and test generation; all thermal formulas, priority rules, safety boundaries, and demo flows were specified and verified by the team.
