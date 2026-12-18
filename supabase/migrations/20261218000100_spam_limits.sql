-- Brag Board: limits against spam.
--
-- Accounts are free and anonymous (sign-up is just a name), so one person could
-- make many. These limits keep that from flooding the shared game library or
-- piling up groups. Run this after 20261218000000_initial_schema.sql.

-- ---------------------------------------------------------------- custom games

-- The app doesn't add custom games yet (paste-and-tap comes later). Until then
-- nobody can add one, so the library everyone shares can't be flooded or use a
-- name or id meant for a built-in game. The feature will add a rate-limited
-- function for this instead of a direct insert.
drop policy "games: add custom games" on public.games;

-- Who added a game isn't anyone else's business: hide created_by.
revoke select on public.games from authenticated;
grant select (id, name, direction, kind, match_text, score_index, puzzle_index, created_at)
  on public.games to authenticated;

-- ---------------------------------------------------------------- group limits

-- Up to 20 groups per person (creating one counts, since you're its first
-- member) and up to 50 games per group (adding games one at a time counts too).
create function private.check_group_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'group_members' then
    if (select count(*) from public.group_members where member_id = new.member_id) >= 20 then
      raise exception 'You can be in up to 20 groups. Leave one to join or create another.'
        using errcode = 'check_violation';
    end if;
  elsif (select count(*) from public.group_games where group_id = new.group_id) >= 50 then
    raise exception 'A group can have up to 50 games.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger group_members_limit
  before insert on public.group_members
  for each row execute function private.check_group_limits();

create trigger group_games_limit
  before insert on public.group_games
  for each row execute function private.check_group_limits();

revoke all on function private.check_group_limits() from public;
