# TeamSync: Phase-Wise Build Plan

A mobile workspace where student teams create projects, assign tasks and track progress.
**Stack:** React Native (Expo, TypeScript) → Python FastAPI → Supabase (PostgreSQL, Auth).

---

## 0. How the agent should work

- Read this whole file before starting. Keep the design image at `docs/design-reference.png`.
- Work on one phase at a time, completing its tasks in order.
- Tick each task (`[x]`) once it is done and checked.
- Tasks marked **(You)** need the project owner. Ask, then wait.
- When a phase is complete, run its checks, report the results, commit as `phase N: ...` and stop until told to continue.

---

## 1. Project rules

```
Project: TeamSync, a student team and task management app. Read PLAN.md first.

Structure:
  mobile/    Expo + TypeScript + Expo Router
  backend/   FastAPI
  supabase/  SQL migrations

Rules:
- Build only the current phase. Do not add features or libraries without asking.
- The mobile app uses Supabase ONLY for auth. All data goes through FastAPI.
- The Supabase secret key lives only in backend/.env. Never in mobile/.
- The backend uses the secret key, which bypasses RLS. So EVERY endpoint must
  check the user's team membership and role before reading or writing.
- Never trust a user_id sent by the app. Take it from the verified token.
- Colors, spacing, radius and fonts come from mobile/src/theme. No hardcoded values.
- Every screen needs loading, empty and error states.
- Use React Native StyleSheet. Use `npx expo install` for Expo packages.
- Check current official docs for Expo and Supabase instead of guessing APIs.
- After changes, tell me which files changed and how to test them.
```

---

## 2. Scope

**Version 1:** auth, profile, dashboard, teams, invite codes, roles, tasks, filters, status, progress, comments, activity, in-app deadline alerts.

**Later:** push notifications, live updates, file attachments, dark mode, chat.

### Decisions that fill gaps in the original idea

These are suggested defaults. Change them now if you disagree.

| Topic | Decision |
|---|---|
| Projects | A team is the project. No separate projects table in v1. |
| Who creates, edits, deletes tasks | Team leader only |
| Who changes status | Leader, or the assigned member |
| Who comments | Any team member |
| Team creator | Becomes leader automatically |
| Last leader | Cannot leave or be demoted until another leader exists |
| Removed member | Their tasks become unassigned |
| Statuses | `pending`, `in_progress`, `completed` |
| Overdue | Due date before today (IST) and not completed. Calculated, not stored. |
| Progress | Completed tasks ÷ all tasks. 0% if there are no tasks. |
| Dashboard "Pending" | Every task not completed, including In Progress |
| Reminders (in your image) | In-app banner for tasks due today or tomorrow |

---

## 3. Design system

Based on your image: soft lavender surfaces, one strong violet, navy headings, white cards.

### Colors

| Token | Hex | Use |
|---|---|---|
| `primary` | `#6039CC` | Buttons, active tab, links |
| `primarySoft` | `#F0EDFB` | Chips, icon backgrounds |
| `navy` | `#131354` | Headings, main text |
| `textMuted` | `#66668A` | Secondary text |
| `background` | `#F9F8FD` | Screen background |
| `surface` | `#FFFFFF` | Cards, inputs |
| `border` | `#E6E3F4` | Card and input borders |
| `blueSoft` | `#DBEBFC` | Teams stat card |
| `greenSoft` / `green` | `#E6F6EF` / `#14875A` | Completed, low priority |
| `orangeSoft` / `orange` | `#FCECD7` / `#A85B00` | Pending, medium priority |
| `redSoft` / `red` | `#FDE8EB` / `#C62F45` | High priority, overdue, delete |

### Type

Poppins for headings (600), Inter for everything else (400, 500).

| Style | Size / line height |
|---|---|
| Screen title | 24 / 32 |
| Section title | 18 / 26 |
| Card title | 16 / 24 |
| Body | 14 / 20 |
| Caption | 12 / 16 |

### Shape and spacing

- Spacing: 4, 8, 12, 16, 24, 32. Screen side padding is 16.
- Radius: inputs and buttons 12, cards 16, chips fully rounded.
- Cards: white, 1px `border`, very light or no shadow.
- Buttons: 48 high. Primary is filled violet. Secondary is a violet outline.
- Icons: Lucide, outline style, 20–24 px.
- Tap targets: at least 44 × 44.

### Keep it clean

- One primary button per screen where possible.
- Never show status or priority by color alone. Add a text label.
- Put the creative touches in three places: the logo on login, the colored stat cards and the progress ring.

### Components to build once

`Screen`, `AppText`, `Button`, `Input`, `Card`, `StatCard`, `Chip`, `PriorityBadge`, `TaskRow`, `TeamRow`, `MemberRow`, `Avatar` (initials), `ProgressRing`, `EmptyState`, `ErrorState`, `Loader`, `ConfirmDialog`.

### Screens

| Area | Screens |
|---|---|
| Auth | Login, Sign up |
| Tabs | Home, Teams, My Tasks, Profile |
| Teams | Create, Join, Team detail (Tasks, Members, Progress, Activity) |
| Tasks | Create/Edit, Task detail with comments |

---

## 4. Database

```sql
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text not null default '',
  invite_code text not null unique,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('leader','member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '',
  assignee_id uuid,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'pending'
    check (status in ('pending','in_progress','completed')),
  due_date date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- the assignee must be a member of the same team
  foreign key (team_id, assignee_id)
    references public.team_members (team_id, user_id)
    on delete set null (assignee_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  task_id uuid references public.tasks(id) on delete set null,
  action text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index on public.team_members (user_id);
create index on public.tasks (team_id);
create index on public.tasks (assignee_id);
create index on public.comments (task_id);
create index on public.activity_logs (team_id, created_at desc);

-- create a profile automatically on sign up
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Student'));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- lock every table from direct app access
alter table public.profiles      enable row level security;
alter table public.teams         enable row level security;
alter table public.team_members  enable row level security;
alter table public.tasks         enable row level security;
alter table public.comments      enable row level security;
alter table public.activity_logs enable row level security;

-- let only the backend's role use the tables
grant select, insert, update, delete on
  public.profiles, public.teams, public.team_members,
  public.tasks, public.comments, public.activity_logs
to service_role;
```

RLS is on with **no policies**, so the publishable key in the app cannot read or write these tables. FastAPI is the only way in. Add policies only if the app later queries Supabase directly (for example, live updates).

---

## 5. API

All routes except `/health` need `Authorization: Bearer <access_token>`.

| Method and path | Purpose | Allowed |
|---|---|---|
| `GET /health` | Server check | Anyone |
| `GET, PATCH /me` | Profile | Self |
| `GET /me/dashboard` | Counts, deadlines, recent tasks | Self |
| `GET /me/tasks` | My tasks, with filters | Self |
| `GET, POST /teams` | List or create teams | Signed in |
| `POST /teams/join` | Join by invite code | Signed in |
| `GET /teams/{id}` | Team, members, invite code | Member |
| `PATCH /teams/{id}` | Edit team | Leader |
| `PATCH, DELETE /teams/{id}/members/{user_id}` | Change role or remove | Leader |
| `DELETE /teams/{id}/members/me` | Leave team | Member |
| `GET /teams/{id}/tasks` | List and filter | Member |
| `POST /teams/{id}/tasks` | Create | Leader |
| `GET /tasks/{id}` | Details | Member |
| `PATCH, DELETE /tasks/{id}` | Edit or delete | Leader |
| `PATCH /tasks/{id}/status` | Change status | Leader or assignee |
| `GET, POST /tasks/{id}/comments` | Comments | Member |
| `GET /teams/{id}/progress` | Totals and per member | Member |
| `GET /teams/{id}/activity` | Recent activity | Member |

Errors: `401` not signed in, `403` wrong role, `404` not found or not your team, `422` invalid input. Define `/members/me` before `/members/{user_id}` in FastAPI.

---

## 6. Build phases

### Phase 1: Setup

**Goal:** The app and server both run.

**Tasks**
- [ ] **1.1** **(You)** Install Node LTS, Python 3, Git and Expo Go. Create a Supabase project and a GitHub repo.
- [x] **1.2** Create `mobile/` with `create-expo-app` (TypeScript, Expo Router), using an SDK that the installed Expo Go supports.
- [x] **1.3** Create `backend/` with FastAPI, a virtual environment, `requirements.txt` and `GET /health`.
- [x] **1.4** Create `.env.example` files with the variables below.
- [x] **1.5** Add a `.gitignore` covering `.env`, the virtual environment and `node_modules`.
- [ ] **1.6** **(You)** Fill in the real `.env` values.
- [x] **1.7** Write a README with the run commands.

**Done when**
- [ ] The app opens on a phone in Expo Go.
- [ ] `uvicorn app.main:app --reload --host 0.0.0.0` runs.
- [ ] The phone browser can open `http://<LAN-IP>:8000/health`.

Environment variables:
```
# mobile/.env
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:8000

# backend/.env
SUPABASE_URL=
SUPABASE_SECRET_KEY=
```
Use the `sb_publishable_` and `sb_secret_` keys. If college Wi-Fi blocks the phone, use a hotspot.

### Phase 2: Design system

**Goal:** The look is ready before any feature.

**Tasks**
- [x] **2.1** Create `src/theme` with the colors, type, spacing and radius from section 3.
- [x] **2.2** Load the Poppins and Inter fonts.
- [x] **2.3** Build every component listed in section 3, including pressed, disabled and error states.
- [x] **2.4** Add a temporary `/preview` screen showing all components.

**Done when**
- [ ] The preview screen matches the style of the design image.
- [ ] Long names do not break any row.

### Phase 3: Database

**Goal:** Tables, rules and trigger exist.

**Tasks**
- [x] **3.1** Save the SQL from section 4 as `supabase/migrations/001_init.sql`.
- [ ] **3.2** **(You)** Run it in the Supabase SQL editor.
- [x] **3.3** Write test queries for the constraints and the profile trigger.

**Done when**
- [ ] All six tables exist with RLS enabled.
- [ ] A test user added in Supabase gets a profile row.

### Phase 4: Authentication and profile

**Goal:** Sign up, log in, stay logged in, log out.

**Tasks**
- [x] **4.1** Set up `supabase-js` for auth only, with persisted sessions.
- [x] **4.2** Build the Login and Sign up screens, sending `name` in the sign-up metadata.
- [x] **4.3** Protect the tab screens from signed-out users.
- [x] **4.4** Add a FastAPI dependency that verifies the access token (JWKS, expiry, issuer, audience) and returns the user id.
- [x] **4.5** Add `GET /me` and `PATCH /me`.
- [x] **4.6** Create one API client in the app that attaches the token.
- [x] **4.7** Build the Profile screen with name editing and logout.
- [ ] **4.8** **(You)** Turn off email confirmation in Supabase for development only.

**Done when**
- [ ] Reopening the app keeps the user logged in.
- [ ] `/me` without a valid token returns 401.
- [ ] An edited name persists.

### Phase 5: Teams and roles

**Goal:** Users can create, join and manage teams.

**Tasks**
- [x] **5.1** Build the team and member endpoints from section 5, following the rules in section 2.
- [x] **5.2** Generate random 8-character invite codes on the server.
- [x] **5.3** Make team creation all-or-nothing, so no team is left without a leader.
- [x] **5.4** Build the Teams list, Create team and Join team screens.
- [x] **5.5** Build Team detail with the Members tab, role controls and invite code copy.
- [x] **5.6** Write `pytest` permission tests.

**Done when**
- [ ] A second account can join with the code.
- [ ] A wrong or repeated code shows a clear message.
- [ ] A member cannot change roles or remove anyone.
- [ ] An outsider cannot open the team, even with its ID.

### Phase 6: Tasks

**Goal:** Tasks can be created, assigned and tracked.

**Tasks**
- [x] **6.1** Build the task endpoints from section 5 with role checks.
- [x] **6.2** Build the Create/Edit task screen (assignee, priority, due date).
- [x] **6.3** Build the team Tasks tab with status, priority and member filters.
- [x] **6.4** Build the My Tasks tab.
- [x] **6.5** Add status changes, overdue labels and delete confirmation.
- [x] **6.6** Log create, assign, update, status change and delete to `activity_logs`.
- [x] **6.7** Write `pytest` tests for leader, assignee, other member and outsider.

**Done when**
- [ ] A leader can create and assign a task.
- [ ] The assignee can change status but cannot edit the title.
- [ ] Filters work together.
- [ ] Overdue tasks are clearly labelled.

### Phase 7: Comments and activity

**Goal:** Teams can discuss tasks and see changes.

**Tasks**
- [x] **7.1** Add the comment endpoints.
- [x] **7.2** Build the Task detail screen with comments.
- [x] **7.3** Keep the keyboard from covering the comment box.
- [x] **7.4** Add the activity endpoint and the team Activity tab, newest first.

**Done when**
- [ ] Both accounts see each other’s comments after refresh.
- [ ] Activity reads naturally, such as “Aman completed Design UI”.

### Phase 8: Dashboard and progress

**Goal:** Users see their work at a glance.

**Tasks**
- [x] **8.1** Build `/me/dashboard` and `/teams/{id}/progress`.
- [x] **8.2** Build Home with the greeting and four stat cards.
- [x] **8.3** Add the due-soon banner, upcoming deadlines and recently updated tasks.
- [x] **8.4** Build the Progress tab with the progress ring and per-member progress.
- [x] **8.5** Add pull to refresh and refresh on screen focus.

**Done when**
- [ ] Numbers match a manual count.
- [ ] A new user sees empty states with Create and Join buttons.

### Phase 9: Polish, security and demo

**Goal:** The app is safe and ready to show.

**Tasks**
- [ ] **9.1** Audit every endpoint for missing membership or role checks, and report findings before fixing.
- [ ] **9.2** Check the app and Git history for secrets.
- [ ] **9.3** Fix all loading, empty and error states.
- [ ] **9.4** Remove the `/preview` screen.
- [ ] **9.5** Add a seed script with demo data.
- [ ] **9.6** Finish the README.

**Done when**
- [ ] All tests pass.
- [ ] Nothing crashes when the server is off.
- [ ] Sign up → create team → join → assign → complete → see progress works end to end.

### Phase 10: Extras (optional)

**Goal:** Add only when asked, one at a time.

**Tasks**
- [ ] **10.1** Host the FastAPI backend online.
- [ ] **10.2** Build an Android APK with EAS.
- [ ] **10.3** Add push reminders (needs a development build).
- [ ] **10.4** Add live updates with Supabase Realtime.
- [ ] **10.5** Add file attachments with Supabase Storage.

**Done when**
- [ ] Each extra works on a real phone without breaking the Phase 9 flow.

---

## 7. Demo script (3 minutes)

1. Leader creates a team and shares the code.
2. A second phone joins.
3. Leader assigns a high-priority task due tomorrow.
4. Member sees the alert, comments and completes it.
5. Leader shows the progress ring and activity feed.
