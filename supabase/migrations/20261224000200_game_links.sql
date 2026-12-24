-- Brag Board: links for games people add (docs/design/game-link-custom.md).
--
-- * games.url: a game's own web address, so the app can offer "Play". Only for games
--   people added: built-in games' links are in the app's code.
-- * add_custom_game() and add_my_custom_game() take an optional link.
-- * set_game_link() lets the person who added a game add, change or remove its link.
-- * my_added_games() says which games you added. Who added anyone else's stays hidden.
-- Run this after the earlier migrations, and before the app that reads the link goes live.

-- Strangers see and tap these links, so the address is checked here too: https only, a
-- named site (not an IP address), and no login, port, spaces, quotes or angle brackets.
-- Must match ALLOWED_LINK in src/games/links.ts.
alter table public.games
  add column url text
    check (char_length(url) <= 300
      and url ~ '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])/[A-Za-z0-9._~:/?#@!$&()*+,;=%\[\]-]*$'),
  add constraint games_url_custom_only check (url is null or kind = 'custom');
grant select (url) on public.games to authenticated;

-- ---------------------------------------------------------------- adding a game

-- Replaced, not added beside the old ones, so there's only one of each. The link is
-- last and optional: phones still running the older app call them without it.
drop function public.add_my_custom_game(text, text, text, smallint, smallint);
drop function public.add_custom_game(uuid, text, text, text, smallint, smallint);

-- As in 20261218000300_add_games.sql, plus the link.
create function public.add_custom_game(
  target_group uuid,
  game_name text,
  game_direction text,
  match text,
  score_index smallint,
  puzzle_index smallint,
  link text default null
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
    insert into public.games (name, direction, kind, match_text, score_index, puzzle_index, url, created_by)
    values (btrim(game_name), game_direction, 'custom', btrim(match), score_index, puzzle_index, nullif(link, ''), auth.uid())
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

-- As in 20261224000000_my_games.sql, plus the link.
create function public.add_my_custom_game(
  game_name text,
  game_direction text,
  match text,
  score_index smallint,
  puzzle_index smallint,
  link text default null
)
returns text
language plpgsql set search_path = ''
as $$
declare
  new_game text := public.add_custom_game(null, game_name, game_direction, match, score_index, puzzle_index, link);
begin
  insert into public.my_games (member_id, game_id) values (auth.uid(), new_game);
  return new_game;
end;
$$;

-- ---------------------------------------------------------------- changing a link

create function public.my_added_games()
returns table (game_id text)
language sql stable security definer set search_path = ''
as $$ select id from public.games where created_by = auth.uid() $$;

-- When each person changed a link, for the daily limit. Only set_game_link() uses it.
create table private.game_link_changes (
  member_id uuid not null references public.profiles (id) on delete cascade,
  changed_at timestamptz not null default now()
);
create index game_link_changes_member on private.game_link_changes (member_id, changed_at);
alter table private.game_link_changes enable row level security;
revoke all on private.game_link_changes from public, anon, authenticated;

-- Sets the link of a game you added, or removes it (null or empty).
-- Up to 10 changes per person a day, so a link can't keep being swapped. Removing one
-- counts, but is always allowed: a bad link can come down at any time.
create function public.set_game_link(target_game text, link text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  new_link text := nullif(link, '');
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  -- One at a time per person, so calls made at once can't all slip under the limit.
  perform 1 from public.profiles where id = auth.uid() for update;
  -- The same message for someone else's game and one that doesn't exist.
  if not exists (
    select 1 from public.games where id = target_game and kind = 'custom' and created_by = auth.uid()
  ) then
    raise exception 'Only the person who added a game can change its link' using errcode = '42501';
  end if;
  if exists (select 1 from public.games where id = target_game and url is not distinct from new_link) then
    return;
  end if;
  delete from private.game_link_changes
    where member_id = auth.uid() and changed_at <= now() - interval '1 day';
  if new_link is not null
    and (select count(*) from private.game_link_changes where member_id = auth.uid()) >= 10 then
    raise exception 'You’ve changed links a lot today. Try again tomorrow.' using errcode = 'P0001';
  end if;

  update public.games set url = new_link where id = target_game;
  insert into private.game_link_changes (member_id) values (auth.uid());
end;
$$;

revoke all on function public.add_custom_game(uuid, text, text, text, smallint, smallint, text),
  public.add_my_custom_game(text, text, text, smallint, smallint, text),
  public.my_added_games(),
  public.set_game_link(text, text) from public, anon;
grant execute on function public.add_custom_game(uuid, text, text, text, smallint, smallint, text),
  public.add_my_custom_game(text, text, text, smallint, smallint, text),
  public.my_added_games(),
  public.set_game_link(text, text) to authenticated;
