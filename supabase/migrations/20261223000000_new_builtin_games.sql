-- Brag Board: four more built-in games. Connections (fewest mistakes wins),
-- Strands (fewest hints wins), Jinxed (highest score wins) and Karman (highest
-- climb wins).
-- Run this after the earlier migrations, before deploying the app version that
-- reads them.
--
-- First check whether someone already added one of these as a custom game:
--   select id, name, match_text from public.games
--   where kind = 'custom'
--     and name || ' ' || match_text ~* 'connections|strands|jinxed|k[aáÁ]rm[aáÁ]n';
-- If it finds any, move their groups to the built-in game before running this.
-- With exactly the same name, this stops with an error and changes nothing. With
-- a similar one ("Jinxed Daily Brew") it runs, but new results go to the built-in
-- game and that group's own row stops getting scores.

begin;

insert into public.games (id, name, direction, kind) values
  ('connections', 'Connections', 'lower', 'builtin'),
  ('strands', 'Strands', 'lower', 'builtin'),
  ('jinxed', 'Jinxed', 'higher', 'builtin'),
  ('karman', 'Karman', 'higher', 'builtin');

-- First on the suggestions list, because no group plays them yet. The others move
-- down four, in two steps so no two rows share a position on the way.
-- Must match SUGGESTIONS in src/games/suggestions.ts (a test checks).
update public.suggested_games set position = position + 1000;
update public.suggested_games set position = position - 996;
insert into public.suggested_games (game_id, position) values
  ('connections', 0),
  ('strands', 1),
  ('jinxed', 2),
  ('karman', 3);

-- The same rules as before, plus the new games, matching the app's score readers
-- (src/games/builtins.ts):
-- * Connections: 0 to 3 mistakes, or a fail, on the puzzle's own day.
-- * Strands: up to 50 hints, on the puzzle's own day.
-- * Jinxed: up to a million points. Karman: up to 140 km (a perfect flight).
--   Their puzzles change at midnight US Eastern, so they go on the day they're posted.
create or replace function private.check_post_score()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v numeric := new.value;
  puzzle_day date;
  ok boolean;
begin
  if new.failed and new.game_id not in ('wordle', 'contexto', 'connections') then
    raise exception 'Only Wordle, Contexto and Connections can be failed' using errcode = 'check_violation';
  end if;

  ok := case new.game_id
    when 'wordle' then new.puzzle_id ~ '^\d{1,5}$' and (new.failed or (v = trunc(v) and v between 1 and 6))
    when 'connections' then new.puzzle_id ~ '^\d{1,5}$' and (new.failed or (v = trunc(v) and v between 0 and 3))
    when 'strands' then new.puzzle_id ~ '^\d{1,5}$' and v = trunc(v) and v between 0 and 50
    when 'jinxed' then new.puzzle_id ~ '^\d{1,6}$' and v = trunc(v) and v between 0 and 1000000
    when 'karman' then new.puzzle_id ~ '^\d{1,5}$' and v between 0 and 140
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
  elsif new.game_id = 'connections' then
    puzzle_day := date '2023-06-11' + new.puzzle_id::int;
  elsif new.game_id = 'strands' then
    puzzle_day := date '2024-03-03' + new.puzzle_id::int;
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

commit;
