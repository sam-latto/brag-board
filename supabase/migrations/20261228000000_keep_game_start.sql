-- Brag Board: a game keeps its start date when a group removes it and adds it back.
--
-- A group's history counts scores from 14 days before a game was added
-- (group_games.added_at). Adding a game back used to set that date to now, so
-- the group's older scores stopped counting for everyone.
-- Run this after 20261227000000_group_history.sql.

create table private.removed_group_games (
  group_id uuid not null references public.groups (id) on delete cascade,
  game_id text not null references public.games (id) on delete cascade,
  added_at timestamptz not null,
  primary key (group_id, game_id)
);

-- Only read and written by the triggers below. A row stays after its game is
-- added back, and wins over any added_at given then. The next removal updates it.
alter table private.removed_group_games enable row level security;
revoke all on private.removed_group_games from public, anon, authenticated;

create function private.remember_game_start()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- When the whole group or game is being deleted, there's nothing to remember.
  if exists (select 1 from public.groups where id = old.group_id)
    and exists (select 1 from public.games where id = old.game_id) then
    insert into private.removed_group_games (group_id, game_id, added_at)
    values (old.group_id, old.game_id, old.added_at)
    on conflict (group_id, game_id) do update set added_at = excluded.added_at;
  end if;
  return null;
end;
$$;

create function private.restore_game_start()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.added_at := coalesce(
    (select r.added_at from private.removed_group_games r
     where r.group_id = new.group_id and r.game_id = new.game_id),
    new.added_at
  );
  return new;
end;
$$;

revoke all on function private.remember_game_start(), private.restore_game_start() from public;

create trigger group_games_remember_start
  after delete on public.group_games
  for each row execute function private.remember_game_start();

create trigger group_games_restore_start
  before insert on public.group_games
  for each row execute function private.restore_game_start();
