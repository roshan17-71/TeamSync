-- TeamSync Phase 11-13 migration: Team Chat, GitHub repo link, AI summaries
-- Run this in the Supabase SQL Editor.

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.messages (team_id, created_at desc);

create table public.chat_reads (
  team_id uuid not null,
  user_id uuid not null,
  last_read_at timestamptz not null default now(),
  primary key (team_id, user_id),
  foreign key (team_id, user_id)
    references public.team_members (team_id, user_id) on delete cascade
);

alter table public.teams add column github_repo text;  -- "owner/name"

create table public.ai_summaries (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('catch_up','chat')),
  source_key text not null,  -- fingerprint of the input, for caching
  summary text not null,
  created_at timestamptz not null default now()
);

alter table public.messages     enable row level security;
alter table public.chat_reads   enable row level security;
alter table public.ai_summaries enable row level security;

grant select, insert, update, delete on
  public.messages, public.chat_reads, public.ai_summaries
to service_role;

-- live chat: members may read their own team's messages, nothing else
create function public.is_team_member(t uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = t and user_id = auth.uid()
  );
$$;

grant select on public.messages to authenticated;

create policy "members read team messages" on public.messages
  for select to authenticated
  using (public.is_team_member(team_id));

alter publication supabase_realtime add table public.messages;

