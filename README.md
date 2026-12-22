# TeamSync

A mobile workspace where student teams create projects, assign tasks, and track progress.

**Tech Stack:** React Native (Expo, TypeScript, Expo Router) → Python FastAPI → Supabase (PostgreSQL, Auth).

---

## Project Structure

- `mobile/` — Expo React Native app (TypeScript + Expo Router)
- `backend/` — Python FastAPI server
- `supabase/` — SQL migrations (added in Phase 3)

---

## Setup

### 1. Environment Variables

Copy the `.env.example` files and fill in your real values:

- `backend/.env` (from `backend/.env.example`)
- `mobile/.env` (from `mobile/.env.example`)

### 2. Run the Backend (FastAPI)

From the project root (`TeamSync/`):

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Test in your browser or phone browser:
- `http://127.0.0.1:8000/health` (on your laptop)
- `http://<your-laptop-LAN-IP>:8000/health` (on your phone on the same Wi-Fi)

### 3. Run the Mobile App (Expo)

In a new terminal from `TeamSync/`:

```powershell
cd mobile
npx expo start
```

Scan the QR code with **Expo Go** on your phone.

