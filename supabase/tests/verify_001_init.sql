-- Verification queries for 001_init.sql
-- Paste and run these in the Supabase SQL Editor AFTER running 001_init.sql.

-- 1) Check that all 6 tables exist and have Row Level Security (RLS) enabled
select
  tablename,
  rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in ('profiles', 'teams', 'team_members', 'tasks', 'comments', 'activity_logs')
order by tablename;

-- 2) Check that the signup trigger exists on auth.users
select
  trigger_name,
  event_manipulation,
  action_statement
from information_schema.triggers
where event_object_schema = 'auth'
  and event_object_table = 'users'
  and trigger_name = 'on_auth_user_created';

-- 3) Test constraints & profile trigger inside a rolled-back transaction (leaves DB clean)
begin;

do $$
declare
  v_user1 uuid := gen_random_uuid();
  v_user2 uuid := gen_random_uuid();
  v_team  uuid;
  v_profile_name text;
begin
  -- Insert a fake auth user to test the on_auth_user_created trigger
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_user1, 'trigger_test_1@example.com', '{"name": "Aarav Test"}'::jsonb);

  select name into v_profile_name from public.profiles where id = v_user1;
  if v_profile_name <> 'Aarav Test' then
    raise exception 'Expected profile name Aarav Test, got %', v_profile_name;
  end if;

  -- Insert a second user without name metadata -> should default to 'Student'
  insert into auth.users (id, email)
  values (v_user2, 'trigger_test_2@example.com');

  select name into v_profile_name from public.profiles where id = v_user2;
  if v_profile_name <> 'Student' then
    raise exception 'Expected default profile name Student, got %', v_profile_name;
  end if;

  -- Create a valid team and add user1 as leader
  insert into public.teams (name, invite_code, created_by)
  values ('Test Team', 'TEST1234', v_user1)
  returning id into v_team;

  insert into public.team_members (team_id, user_id, role)
  values (v_team, v_user1, 'leader');

  -- Constraint test A: blank team name must fail
  begin
    insert into public.teams (name, invite_code, created_by)
    values ('   ', 'BAD00001', v_user1);
    raise exception 'Blank team name should have failed';
  exception when check_violation then
    null; -- expected
  end;

  -- Constraint test B: invalid role must fail
  begin
    insert into public.team_members (team_id, user_id, role)
    values (v_team, v_user2, 'admin');
    raise exception 'Invalid role should have failed';
  exception when check_violation then
    null; -- expected
  end;

  -- Constraint test C: assigning a task to a non-member (user2) must fail
  begin
    insert into public.tasks (team_id, title, assignee_id, created_by)
    values (v_team, 'Outsider task', v_user2, v_user1);
    raise exception 'Assigning non-member should have failed';
  exception when foreign_key_violation then
    null; -- expected
  end;

  -- Constraint test D: invalid task priority must fail
  begin
    insert into public.tasks (team_id, title, priority, created_by)
    values (v_team, 'Bad priority', 'urgent', v_user1);
    raise exception 'Invalid priority should have failed';
  exception when check_violation then
    null; -- expected
  end;

  raise notice 'All constraint and trigger tests passed!';
end $$;

rollback;
