-- TeamSync initial schema, trigger, and row-level security
-- Run this in the Supabase SQL Editor (or via Supabase CLI migrations).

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

