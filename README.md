# TeamSync

A mobile workspace where student teams create projects, assign tasks, discuss progress, and track deadlines.

**Tech Stack:** React Native (Expo, TypeScript, Expo Router) → Python FastAPI → Supabase (PostgreSQL, Auth).

---

## Project Structure

- `mobile/` — Expo React Native app (TypeScript + Expo Router, supports Expo Go & Web)
- `backend/` — Python FastAPI server (JWT/JWKS verification, membership/role checks, REST API)
- `supabase/` — SQL schema migration (`migrations/001_init.sql`) and verification tests (`tests/verify_001_init.sql`)

---

## Setup

### 1. Database (Supabase)

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run `supabase/migrations/001_init.sql`.
3. For local development, turn off **Confirm email** under **Authentication → Providers → Email**.

### 2. Environment Variables

Copy the `.env.example` files and fill in your real values:

- `backend/.env` (from `backend/.env.example`):
  ```env
  SUPABASE_URL=https://your-project.supabase.co
  SUPABASE_SECRET_KEY=sb_secret_...
  ```
- `mobile/.env` (from `mobile/.env.example`):
  ```env
  EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
  EXPO_PUBLIC_API_URL=http://<YOUR-LAN-IP>:8000
  ```

### 3. Run the Backend (FastAPI)

From `TeamSync/backend/`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 4. Run the Mobile App (Expo)

In a new terminal from `TeamSync/mobile/`:

```powershell
npx expo start --tunnel ngrok
```

- Scan the QR code with **Expo Go** on your phone.
- Press **`w`** in the Expo terminal to also open the web version in your browser (great for testing two accounts simultaneously).

---

## Testing & Demo Data

### Run Backend Tests (`pytest`)

From `TeamSync/backend/`:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### Type-check Mobile App

From `TeamSync/mobile/`:

```powershell
npx tsc --noEmit
```

### Seed Demo Data (Optional)

From `TeamSync/backend/` (requires `backend/.env` to be configured):

```powershell
.\.venv\Scripts\python.exe seed_demo.py
```

This creates two demo accounts (`aman@teamsync.demo` and `priya@teamsync.demo`, password `Password123!`), a `Capstone Alpha` team, sample tasks, a comment, and activity logs.
