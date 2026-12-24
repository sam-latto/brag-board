-- Brag Board: My games, each person's own page of games (docs/design/my-games.md).
--
-- * my_games: the games on each person's page, only their own rows. It keeps a
--   game they added but haven't posted, and one they last posted long ago.
-- * Posting a score puts its game there (a trigger, so the iPhone Shortcut's posts count too).
-- * add_my_custom_game() adds a new paste-and-tap game to the shared library and to
--   the person's page in one step, with no group.
-- Run this after the earlier migrations.

create table public.my_games (
  member_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  game_id text not null references public.games (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (member_id, game_id)
);
alter table public.my_games enable row level security;
revoke all on public.my_games from anon, authenticated;
grant select on public.my_games to authenticated;
grant insert (member_id, game_id) on public.my_games to authenticated;
create policy "my_games: read my own" on public.my_games
  for select to authenticated using (member_id = auth.uid());
create policy "my_games: add for myself" on public.my_games
  for insert to authenticated with check (member_id = auth.uid());

create function private.remember_posted_game()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.my_games (member_id, game_id) values (new.member_id, new.game_id)
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.remember_posted_game() from public;

create trigger posts_remember_game
  after insert on public.posts
  for each row execute function private.remember_posted_game();

-- Games people had already posted before this migration.
insert into public.my_games (member_id, game_id, added_at)
select member_id, game_id, min(posted_at) from public.posts group by member_id, game_id
on conflict do nothing;

-- Not security definer: add_custom_game() does its own checks (name, rule, 10 a day),
-- and the row in my_games goes through the policy above. If either fails, neither is saved.
create function public.add_my_custom_game(
  game_name text,
  game_direction text,
  match text,
  score_index smallint,
  puzzle_index smallint
)
returns text
language plpgsql set search_path = ''
as $$
declare
  new_game text := public.add_custom_game(null, game_name, game_direction, match, score_index, puzzle_index);
begin
  insert into public.my_games (member_id, game_id) values (auth.uid(), new_game);
  return new_game;
end;
$$;
revoke all on function public.add_my_custom_game(text, text, text, smallint, smallint) from public, anon;
grant execute on function public.add_my_custom_game(text, text, text, smallint, smallint) to authenticated;
