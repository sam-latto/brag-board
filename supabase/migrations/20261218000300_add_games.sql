-- Brag Board: adding games to a group that already exists.
--
-- Two functions, both only for members of the group:
-- * add_group_games() adds games from the shared library to the end of the
--   group's list.
-- * add_custom_game() adds a new paste-and-tap game to the shared library and
--   to the group (or only to the library, while a group is being created and
--   doesn't exist yet). It's the rate-limited function 20261218000100_spam_limits.sql
--   promised: nobody can insert into games directly.
-- The rule is stored as plain data; nothing anyone typed is ever run as a
-- pattern or code. Run this after the earlier migrations.

-- Game names are unique, so a new game can't pose as Wordle or as one another
-- group already added. Names are compared ignoring capitals, extra spaces and
-- look-alike forms (full-width letters, non-breaking spaces). Must match
-- gameNameKey() in src/data/validation.ts.
create function private.game_name_key(name text)
returns text
language sql immutable set search_path = ''
as $$ select lower(btrim(regexp_replace(normalize(name, nfkc), '\s+', ' ', 'g'))) $$;

create unique index games_name_unique on public.games (private.game_name_key(name));

-- Members can still remove a game directly; adding goes through the functions
-- below so new games land at the end of the list in order.
drop policy "group_games: members add" on public.group_games;

-- Adds library games to the end of a group's list, skipping ones it has.
-- Returns how many were added.
create function public.add_group_games(target_group uuid, game_ids text[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  start_at smallint;
  added integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not private.is_group_member(target_group) then
    raise exception 'Only members can change a group''s games' using errcode = '42501';
  end if;

  -- One at a time per group, so two people adding at once don't share a position.
  perform 1 from public.groups where id = target_group for update;
  select coalesce(max(position) + 1, 0) into start_at from public.group_games where group_id = target_group;

  -- Each id once, in the order it first appears.
  insert into public.group_games (group_id, game_id, position)
  select target_group, g.id, (start_at + row_number() over (order by chosen.ord) - 1)::smallint
  from (
    select c.id, min(c.ordinality) as ord
    from unnest(game_ids) with ordinality as c(id, ordinality)
    group by c.id
  ) chosen
  join public.games g on g.id = chosen.id
  where not exists (select 1 from public.group_games x where x.group_id = target_group and x.game_id = g.id);
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Adds a new game to the shared library and, unless target_group is null, to
-- that group. Returns its id.
-- Up to 10 new games per person a day, so the library can't be flooded.
create function public.add_custom_game(
  target_group uuid,
  game_name text,
  game_direction text,
  match text,
  score_index smallint,
  puzzle_index smallint
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  new_game text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if target_group is not null and not private.is_group_member(target_group) then
    raise exception 'Only members can change a group''s games' using errcode = '42501';
  end if;
  -- One at a time per person, so calls made at once can't all slip under the limit.
  perform 1 from public.profiles where id = auth.uid() for update;
  if (select count(*) from public.games
      where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can add up to 10 new games a day. Try again tomorrow.' using errcode = 'P0001';
  end if;
  -- Invisible and control characters would let a name look like another one.
  if game_name ~ '[[:cntrl:]\u0080-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]' then
    raise exception 'Use letters, numbers and spaces in the name.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.games where private.game_name_key(name) = private.game_name_key(game_name)) then
    raise exception 'There’s already a game called that. Pick it from the list, or use another name.'
      using errcode = 'P0001';
  end if;
  if match ~ '[[:cntrl:]]' then
    raise exception 'The text a game is recognized by can''t have control characters' using errcode = 'check_violation';
  end if;
  if score_index = puzzle_index then
    raise exception 'The score and the puzzle number must be different numbers' using errcode = 'check_violation';
  end if;

  begin
    insert into public.games (name, direction, kind, match_text, score_index, puzzle_index, created_by)
    values (btrim(game_name), game_direction, 'custom', btrim(match), score_index, puzzle_index, auth.uid())
    returning id into new_game;
  exception when unique_violation then
    -- Someone added the same name a moment ago.
    raise exception 'There’s already a game called that. Pick it from the list, or use another name.'
      using errcode = 'P0001';
  end;

  if target_group is not null then
    perform public.add_group_games(target_group, array[new_game]);
  end if;
  return new_game;
end;
$$;

revoke all on function private.game_name_key(text) from public;
revoke all on function public.add_group_games(uuid, text[]),
  public.add_custom_game(uuid, text, text, text, smallint, smallint) from public, anon;
grant execute on function public.add_group_games(uuid, text[]),
  public.add_custom_game(uuid, text, text, text, smallint, smallint) to authenticated;
