<div align="center">

# TeamSync

**A mobile workspace where student teams create projects, assign tasks, chat live, browse GitHub code, and catch up with AI.**

![React Native](https://img.shields.io/badge/React_Native-Expo_SDK_58-6039CC?style=flat-square&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.13-009688?style=flat-square&logo=fastapi&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_Auth_%2B_Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)

</div>

---

## Features

- **Authentication & Profile:** Persisted email/password login & sign-up with Supabase Auth, automatic profile creation trigger, display name editing, and safe logout.
- **Teams & Role-Based Access:** Create teams with auto-generated 8-character invite codes, join teams, copy invite codes, promote/demote leaders, remove members, and protect the last leader.
- **Tasks, Filters & Deadlines:** Create and assign tasks with priority (`low`, `medium`, `high`), due dates, IST-calculated `Overdue` badges, status tracking (`pending`, `in_progress`, `completed`), and a compact filter modal (Status, Priority, Assignee, Overdue).
- **Comments & Activity Feed:** Task discussions with keyboard-safe composer and a newest-first team activity log.
- **Live Team Chat:** Real-time group chat powered by Supabase Realtime + PostgreSQL RLS, unread message badges, older-message pagination, reconnect sync, and retry on failed sends.
- **GitHub Repository Viewer:** Leaders link a public `owner/name` repository; teammates browse README, folders/files (read-only text viewer + *Open on GitHub* for binary/large files), Commits, Pull Requests, and Issues with 5-minute caching.
- **AI Assistant (Read-Only):** **Catch me up** and **Summarise chat** (*Unread* or *Last 24 hours*) using Gemini or Groq free tier, with per-user `source_key` caching, a 10/day quota, first-use privacy notice, and prompt-injection protection.
- **Dashboard & Progress:** Home stat cards (`Teams`, `Pending`, `Completed`, `Overdue`), due-soon reminder banner, upcoming deadlines, and a circular team Progress Ring with per-member completion percentages.

---

## Architecture & Security

```
┌──────────────────────────┐        HTTPS + Bearer JWT        ┌──────────────────────────┐
│   Mobile App (Expo)      │ ───────────────────────────────► │   FastAPI Backend        │
│   • Supabase Auth only   │                                  │   • JWKS JWT verification│
│   • Supabase Realtime    │ ◄──── Live chat (RLS gated) ──── │   • Membership & role    │
│     (read own teams)     │                                  │     checks on every route│
└──────────────────────────┘                                  └────────────┬─────────────┘
                                                                           │ service_role
                                                                           ▼
                                                              ┌──────────────────────────┐
                                                              │   Supabase PostgreSQL    │
                                                              │   (RLS enabled, locked)  │
                                                              └──────────────────────────┘
```

- **Zero secrets in `mobile/`:** `SUPABASE_SECRET_KEY`, `GITHUB_TOKEN`, and `AI_API_KEY` live strictly in `backend/.env`.
- **Never trust client IDs:** User identity (`sub`) is always extracted from the verified JWT via Supabase JWKS.

---

## Screenshots

### Authentication & Profile

| Login | Create Account | Profile |
| :---: | :---: | :---: |
| <img src="docs/screenshots/01-login.png" width="220" alt="Login screen" /> | <img src="docs/screenshots/02-signup.png" width="220" alt="Create account screen" /> | <img src="docs/screenshots/21-profile.jpg" width="220" alt="Profile screen" /> |

### Home Dashboard

| Home Overview | Due-Soon Reminder Banner |
| :---: | :---: |
| <img src="docs/screenshots/03-home-dashboard.png" width="220" alt="Home dashboard" /> | <img src="docs/screenshots/18-home-due-soon.jpg" width="220" alt="Home dashboard with due-soon reminder" /> |

### Teams & Role Controls

| Teams List | Create Team | Join Team |
| :---: | :---: | :---: |
| <img src="docs/screenshots/04-teams-list.png" width="220" alt="Teams list" /> | <img src="docs/screenshots/05-create-team.png" width="220" alt="Create team" /> | <img src="docs/screenshots/06-join-team.png" width="220" alt="Join team" /> |

| Members (Member View) | Members (Leader Controls & Unread Badge) |
| :---: | :---: |
| <img src="docs/screenshots/09-team-members.png" width="220" alt="Team members (member view)" /> | <img src="docs/screenshots/19-team-members-leader.jpg" width="220" alt="Team members (leader controls and chat unread badge)" /> |

### Tasks, Filters, Progress & Activity

| My Tasks | My Tasks (Pending) | Filter Modal | Team Tasks |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/07-my-tasks.png" width="190" alt="My Tasks" /> | <img src="docs/screenshots/20-my-tasks-pending.jpg" width="190" alt="My Tasks pending" /> | <img src="docs/screenshots/08-filter-tasks-modal.png" width="190" alt="Filter modal" /> | <img src="docs/screenshots/10-team-tasks.png" width="190" alt="Team tasks" /> |

| Team Progress Ring | Team Activity Feed |
| :---: | :---: |
| <img src="docs/screenshots/16-team-progress.png" width="220" alt="Team progress ring" /> | <img src="docs/screenshots/17-team-activity.png" width="220" alt="Team activity feed" /> |

### Live Chat, GitHub Code Viewer & AI Assistant

| Live Team Chat | GitHub README | GitHub Files |
| :---: | :---: | :---: |
| <img src="docs/screenshots/11-team-chat.png" width="220" alt="Team chat" /> | <img src="docs/screenshots/12-github-readme.png" width="220" alt="GitHub README" /> | <img src="docs/screenshots/13-github-files.png" width="220" alt="GitHub files" /> |

| GitHub Commits | AI Assistant |
| :---: | :---: |
| <img src="docs/screenshots/14-github-commits.png" width="220" alt="GitHub commits" /> | <img src="docs/screenshots/15-ai-assistant.jpg" width="220" alt="AI Assistant" /> |

---

## Project Structure

```
TeamSync/
├── mobile/                  # Expo React Native app (TypeScript + Expo Router)
│   └── src/
│       ├── app/             # File-based routes ((auth), (tabs), teams/, tasks/)
│       ├── components/      # Reusable design system + Chat, Code, AI tabs
│       ├── context/         # AuthContext (persisted Supabase session)
│       ├── lib/             # supabase.ts & api.ts
│       └── theme/           # Colors, Poppins/Inter typography, spacing, radius
├── backend/                 # Python FastAPI server
│   ├── app/
│   │   ├── routers/         # me, teams, tasks, comments, dashboard, chat, github, ai
│   │   └── services/        # ai_service.py (Gemini / Groq)
│   ├── tests/               # pytest test suite
│   └── seed_demo.py         # Demo data seeder
├── supabase/
│   ├── migrations/          # 001_init.sql & 002_features.sql
│   └── tests/               # verify_001_init.sql
└── docs/screenshots/        # App screenshots
```

---

## Setup & Running Locally

### 1. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run in order:
   - `supabase/migrations/001_init.sql`
   - `supabase/migrations/002_features.sql`
3. For local development, turn off **Confirm email** under **Authentication → Providers → Email**.

### 2. Environment Variables

Copy the `.env.example` templates and fill in your real keys:

- **`backend/.env`** (from `backend/.env.example`):
  ```env
  SUPABASE_URL=https://your-project.supabase.co
  SUPABASE_SECRET_KEY=sb_secret_...
  GITHUB_TOKEN=github_pat_...       # Optional: public read-only token (5,000 req/hr)
  AI_PROVIDER=gemini                # gemini or groq
  AI_API_KEY=your-ai-api-key
  AI_MODEL=gemini-2.5-flash         # or llama-3.1-8b-instant for groq
  ```
- **`mobile/.env`** (from `mobile/.env.example`):
  ```env
  EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
  EXPO_PUBLIC_API_URL=http://<YOUR-LAN-IP>:8000
  ```

### 3. Run the Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 4. Run the Mobile App (Expo Go & Web)

In a second terminal:

```powershell
cd mobile
npx expo start --tunnel ngrok
```

- Scan the QR code with **Expo Go** on your phone.
- Press **`w`** in the terminal to also open the web version in your browser (great for testing two accounts simultaneously).

---

## Testing & Demo Data

```powershell
# Backend unit & permission tests (from backend/)
.\.venv\Scripts\python.exe -m pytest -v

# Mobile TypeScript check (from mobile/)
npx tsc --noEmit

# Optional: seed demo accounts & sample data (from backend/)
.\.venv\Scripts\python.exe seed_demo.py
```
