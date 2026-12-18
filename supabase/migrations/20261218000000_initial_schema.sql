-- Brag Board: initial schema, security rules and server-side functions.
--
-- Security model (see docs/backend-requirements.md):
-- * Row Level Security is on for every table. People see only themselves,
--   the groups they belong to, and people and posts from those groups.
-- * Groups are created and joined only through the functions at the bottom,
--   never by writing to the tables directly.
-- * Posts can only be written as yourself, once per puzzle and once per game
--   per day, and only for (roughly) today or yesterday.
--
-- Helper functions live in the "private" schema, which the API doesn't expose.

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (display_name = btrim(display_name) and char_length(display_name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table public.games (
  id text primary key default gen_random_uuid()::text check (char_length(id) between 1 and 64),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  direction text not null check (direction in ('higher', 'lower')),
  kind text not null check (kind in ('builtin', 'custom')),
  -- Custom games only (paste-and-tap rules, stored as plain data, never run as code):
  match_text text check (char_length(match_text) between 2 and 60),
  score_index smallint check (score_index between 0 and 199),
  puzzle_index smallint check (puzzle_index between 0 and 199),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'builtin' or (match_text is not null and score_index is not null))
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  invite_code text not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, member_id)
);
create index group_members_member_idx on public.group_members (member_id);

create table public.group_games (
  group_id uuid not null references public.groups (id) on delete cascade,
  game_id text not null references public.games (id) on delete cascade,
  position smallint not null default 0,
  primary key (group_id, game_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  game_id text not null references public.games (id) on delete cascade,
  puzzle_id text not null check (char_length(puzzle_id) between 1 and 40),
  day date not null,
  value numeric,
  failed boolean not null default false,
  text text not null check (char_length(text) between 1 and 2000),
  screenshot_path text check (char_length(screenshot_path) <= 200),
  posted_at timestamptz not null default now(),
  check (failed = (value is null)),
  unique (member_id, game_id, puzzle_id),
  unique (member_id, game_id, day)
);
create index posts_day_idx on public.posts (day, game_id);

-- Failed attempts to join with an invite code, for rate limiting.
create table private.join_attempts (
  member_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index join_attempts_idx on private.join_attempts (member_id, attempted_at);

-- ---------------------------------------------------------------- built-in games

insert into public.games (id, name, direction, kind) values
  ('wordle', 'Wordle', 'lower', 'builtin'),
  ('nyt-mini', 'NYT Mini', 'lower', 'builtin'),
  ('krillion', 'Krillion', 'higher', 'builtin'),
  ('closest2thepin', 'Closest2thePin', 'higher', 'builtin'),
  ('paintswirl', 'PaintSwirl', 'higher', 'builtin'),
  ('farflung', 'Farflung', 'higher', 'builtin'),
  ('contexto', 'Contexto', 'lower', 'builtin');

-- ---------------------------------------------------------------- helpers

-- Security definer so policies can check membership without being blocked by
-- the group_members policy itself.
create function private.is_group_member(target_group uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group and member_id = auth.uid()
  );
$$;

create function private.shares_group(other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select other = auth.uid() or exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.member_id = auth.uid() and theirs.member_id = other
  );
$$;

-- 12 characters from a 32-letter alphabet without look-alikes (no I, L, O, U):
-- 60 random bits, shown as XXXX-XXXX-XXXX. Guessing is also rate limited.
create function private.new_invite_code()
returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  random_bytes bytea := uuid_send(gen_random_uuid());
  -- Skip bytes 6 and 8, which hold a UUID's fixed version and variant bits.
  positions constant int[] := array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13];
  code text := '';
  i int;
begin
  foreach i in array positions loop
    code := code || substr(alphabet, (get_byte(random_bytes, i) % 32) + 1, 1);
  end loop;
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end;
$$;

-- Accepts codes typed in lower case, with spaces, or with look-alike letters.
-- Returns null for anything that isn't exactly 12 code characters. Must match
-- normalizeInviteCode() in src/lib/inviteCode.ts.
create function private.normalize_invite_code(raw text)
returns text
language sql immutable set search_path = ''
as $$
  select case when c ~ '^[0-9A-HJKMNP-TV-Z]{12}$'
    then substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4)
  end
  from (select translate(upper(regexp_replace(coalesce(raw, ''), '[^A-Za-z0-9]', '', 'g')), 'ILOU', '110V') as c) s;
$$;

-- Posts must be for today or yesterday. The app applies the exact rule using
-- the person's own time zone; the server allows a day either side of UTC.
create function private.check_post_day()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.day < (now() at time zone 'utc')::date - 2 or new.day > (now() at time zone 'utc')::date + 1 then
    raise exception 'Only today''s and yesterday''s puzzles can be posted' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger posts_check_day
  before insert on public.posts
  for each row execute function private.check_post_day();

-- Scores must be ones the game can actually give, and a dated puzzle goes on its
-- own day. The same rules as the app's score readers (src/games/builtins.ts) and
-- posting rules (src/data/posting.ts), so nobody can post a made-up score
-- straight to the API. Custom games are only checked for a sensible number.
create function private.check_post_score()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v numeric := new.value;
  puzzle_day date;
  ok boolean;
begin
  if new.failed and new.game_id not in ('wordle', 'contexto') then
    raise exception 'Only Wordle and Contexto can be failed' using errcode = 'check_violation';
  end if;

  ok := case new.game_id
    when 'wordle' then new.puzzle_id ~ '^\d{1,5}$' and (new.failed or (v = trunc(v) and v between 1 and 6))
    when 'contexto' then new.failed or (v = trunc(v) and v between 1 and 100000)
    when 'nyt-mini' then v = trunc(v) and v between 1 and 86399
    when 'closest2thepin' then v between 0 and 300
    when 'paintswirl' then new.puzzle_id ~ '^\d{1,6}$' and v between 0 and 300
    when 'farflung' then new.puzzle_id ~ '^\d{1,6}$' and v between 0 and 500
    when 'krillion' then new.puzzle_id ~ '^\d{1,6}$' and v between 0 and 1000000000
    else v between -1000000000 and 1000000000
  end;
  if not coalesce(ok, false) then
    raise exception 'That isn''t a possible score for this game' using errcode = 'check_violation';
  end if;

  if new.game_id = 'wordle' then
    puzzle_day := date '2021-06-19' + new.puzzle_id::int;
  elsif new.game_id in ('nyt-mini', 'contexto', 'closest2thepin') then
    if new.puzzle_id !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'That isn''t a possible puzzle for this game' using errcode = 'check_violation';
    end if;
    puzzle_day := new.puzzle_id::date;
  end if;
  if puzzle_day is not null and puzzle_day <> new.day then
    raise exception 'That puzzle belongs on another day' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger posts_check_score
  before insert on public.posts
  for each row execute function private.check_post_score();


-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_games enable row level security;
alter table public.posts enable row level security;
alter table private.join_attempts enable row level security;

-- Nobody signed out can read or write anything.
revoke all on all tables in schema public from anon;
revoke all on all tables in schema private from anon, authenticated;

-- profiles: yourself and people you share a group with.
create policy "profiles: read people in my groups" on public.profiles
  for select to authenticated using (private.shares_group(id));
create policy "profiles: create my own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles: edit my own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- games: the shared library. Anyone signed in can read it and add a custom game.
-- Games can't be changed or deleted once added.
create policy "games: read all" on public.games
  for select to authenticated using (true);
create policy "games: add custom games" on public.games
  for insert to authenticated with check (kind = 'custom' and created_by = auth.uid());

-- groups: only members can see a group. Created via create_group(), joined via join_group().
create policy "groups: members read" on public.groups
  for select to authenticated using (private.is_group_member(id));
create policy "groups: members rename" on public.groups
  for update to authenticated using (private.is_group_member(id)) with check (private.is_group_member(id));
revoke update on public.groups from authenticated;
grant update (name) on public.groups to authenticated;

-- group_members: members see each other; you can leave, but not add people.
create policy "group_members: members read" on public.group_members
  for select to authenticated using (private.is_group_member(group_id));
create policy "group_members: leave" on public.group_members
  for delete to authenticated using (member_id = auth.uid());

-- group_games: members see and change their group's game list.
create policy "group_games: members read" on public.group_games
  for select to authenticated using (private.is_group_member(group_id));
create policy "group_games: members add" on public.group_games
  for insert to authenticated with check (private.is_group_member(group_id));
create policy "group_games: members remove" on public.group_games
  for delete to authenticated using (private.is_group_member(group_id));

-- posts: your own, and those of people you share a group with. You write only your own,
-- and after posting you can only attach or remove a screenshot.
create policy "posts: read people in my groups" on public.posts
  for select to authenticated using (private.shares_group(member_id));
create policy "posts: create my own" on public.posts
  for insert to authenticated
  with check (member_id = auth.uid() and (screenshot_path is null or screenshot_path like auth.uid()::text || '/%'));
create policy "posts: edit my own" on public.posts
  for update to authenticated
  using (member_id = auth.uid())
  with check (member_id = auth.uid() and (screenshot_path is null or screenshot_path like auth.uid()::text || '/%'));
-- No delete policy: posts are permanent, so nobody can delete a bad result and post again.
revoke update on public.posts from authenticated;
grant update (screenshot_path) on public.posts to authenticated;

-- ---------------------------------------------------------------- functions the app calls

-- Creates a group with the caller as its first member and the chosen games.
create function public.create_group(group_name text, game_ids text[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_group uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if coalesce(array_length(game_ids, 1), 0) > 50 then
    raise exception 'Too many games' using errcode = 'check_violation';
  end if;

  insert into public.groups (name, invite_code, created_by)
  values (btrim(group_name), private.new_invite_code(), auth.uid())
  returning id into new_group;

  insert into public.group_members (group_id, member_id) values (new_group, auth.uid());

  insert into public.group_games (group_id, game_id, position)
  select new_group, g.id, (ordinality - 1)::smallint
  from unnest(game_ids) with ordinality as chosen(id, ordinality)
  join public.games g on g.id = chosen.id
  on conflict do nothing;

  return new_group;
end;
$$;

-- Shared by group_preview() and join_group(): finds a group by invite code,
-- counting failed guesses and refusing after 10 in an hour.
create function private.find_group_by_code(code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if (select count(*) from private.join_attempts
      where member_id = auth.uid() and attempted_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many tries. Wait an hour and try again.' using errcode = 'P0001';
  end if;

  select id into found from public.groups where invite_code = private.normalize_invite_code(code);
  if found is null then
    insert into private.join_attempts (member_id) values (auth.uid());
  end if;
  return found;
end;
$$;

-- Shows a group's name and size before joining. Returns no rows for a wrong code.
create function public.group_preview(code text)
returns table (group_id uuid, name text, member_count bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid := private.find_group_by_code(code);
begin
  return query
    select g.id, g.name, (select count(*) from public.group_members m where m.group_id = g.id)
    from public.groups g where g.id = found;
end;
$$;

-- Joins the group with this invite code. Returns the group id, or null for a wrong code.
create function public.join_group(code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid := private.find_group_by_code(code);
begin
  if found is not null then
    insert into public.group_members (group_id, member_id) values (found, auth.uid())
    on conflict do nothing;
  end if;
  return found;
end;
$$;

revoke all on function public.create_group(text, text[]), public.group_preview(text), public.join_group(text) from public, anon;
grant execute on function public.create_group(text, text[]), public.group_preview(text), public.join_group(text) to authenticated;

-- When the last member leaves, the group goes too, so its invite code stops working.
-- (Posts belong to people, not groups, so nothing else is lost.)
create function private.delete_empty_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
  end if;
  return null;
end;
$$;

create trigger group_members_delete_empty_group
  after delete on public.group_members
  for each row execute function private.delete_empty_group();

-- ---------------------------------------------------------------- screenshot storage

-- Private bucket. Files live at <member id>/<post id>.jpg. The app re-encodes
-- screenshots to JPEG, which strips location and other metadata.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 10485760, array['image/jpeg']);

create policy "screenshots: read from people in my groups" on storage.objects
  for select to authenticated
  using (bucket_id = 'screenshots' and private.shares_group(((storage.foldername(name))[1])::uuid));
-- Only <your id>/<id of one of your posts>.jpg: one screenshot per post, nothing else.
create policy "screenshots: upload my own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'screenshots'
    and exists (
      select 1 from public.posts p
      where p.member_id = auth.uid() and name = p.member_id::text || '/' || p.id::text || '.jpg'
    )
  );
create policy "screenshots: delete my own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
-- Replacing a screenshot uploads over the old file. (Reading your own is covered
-- above: shares_group() is true for yourself.)
create policy "screenshots: replace my own" on storage.objects
  for update to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- function access

-- Last, so it covers every private function above: only the two that policies
-- use can be called by signed-in people; the rest run only inside other functions.
revoke all on all functions in schema private from public;
grant execute on function private.is_group_member(uuid), private.shares_group(uuid) to authenticated;
