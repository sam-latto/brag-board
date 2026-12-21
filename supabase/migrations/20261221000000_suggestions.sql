-- Brag Board: suggested games on the profile (docs/design/profile-v2.md).
--
-- * suggested_games: the hand-picked list shipped with the app (src/games/suggestions.ts).
--   Only these games are ever counted, so nobody can learn that some group plays
--   a private custom game.
-- * hidden_suggestions: each person's "Not interested" list, only their own rows.
-- * my_game_suggestions(): the list in the order to show it. It never returns a
--   group, a member or a count.
-- Run this after the earlier migrations.

create table public.suggested_games (
  game_id text primary key references public.games (id) on delete cascade,
  position smallint not null unique
);
alter table public.suggested_games enable row level security;
revoke all on public.suggested_games from anon, authenticated;
grant select on public.suggested_games to authenticated;
create policy "suggested_games: read all" on public.suggested_games
  for select to authenticated using (true);

-- Must match SUGGESTIONS in src/games/suggestions.ts (a test checks).
insert into public.suggested_games (game_id, position) values
  ('contexto', 0),
  ('farflung', 1),
  ('paintswirl', 2),
  ('closest2thepin', 3),
  ('krillion', 4),
  ('nyt-mini', 5),
  ('wordle', 6);

create table public.hidden_suggestions (
  member_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  game_id text not null references public.suggested_games (game_id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (member_id, game_id)
);
alter table public.hidden_suggestions enable row level security;
revoke all on public.hidden_suggestions from anon, authenticated;
grant select, insert, delete on public.hidden_suggestions to authenticated;
create policy "hidden_suggestions: read my own" on public.hidden_suggestions
  for select to authenticated using (member_id = auth.uid());
create policy "hidden_suggestions: hide for myself" on public.hidden_suggestions
  for insert to authenticated with check (member_id = auth.uid());
create policy "hidden_suggestions: unhide my own" on public.hidden_suggestions
  for delete to authenticated using (member_id = auth.uid());

-- The suggested games for the signed-in person, best first, leaving out ones
-- they've hidden or ever posted. A game's rank is the number of groups that play
-- it and share a game with what this person posted in the last 30 days (with no
-- recent posts: all groups). Only groups with 2 or more members who posted in the
-- last 30 days count, so made-up groups are less useful, and a count under 3
-- counts as 0, so what one or two groups play stays hidden. Your own groups don't
-- count: they're other people's tastes you already see. Ties keep the list's own order.
create function public.my_game_suggestions()
returns table (game_id text)
language sql stable security definer set search_path = ''
as $$
  with my_recent as (
    select distinct p.game_id from public.posts p
    where p.member_id = auth.uid() and p.posted_at > now() - interval '30 days'
  ),
  active_groups as (
    select gm.group_id from public.group_members gm
    where exists (
      select 1 from public.posts p
      where p.member_id = gm.member_id and p.posted_at > now() - interval '30 days'
    )
    group by gm.group_id
    having count(*) >= 2
  ),
  similar_groups as (
    select a.group_id from active_groups a
    where not exists (select 1 from public.group_members m where m.group_id = a.group_id and m.member_id = auth.uid())
      and (
        not exists (select 1 from my_recent)
       or exists (
         select 1 from public.group_games gg join my_recent r on r.game_id = gg.game_id
         where gg.group_id = a.group_id
       )
      )
  ),
  counts as (
    select gg.game_id, count(*) as n from public.group_games gg
    join similar_groups s on s.group_id = gg.group_id
    group by gg.game_id
  )
  select s.game_id from public.suggested_games s
  left join counts c on c.game_id = s.game_id
  where auth.uid() is not null
    and not exists (select 1 from public.hidden_suggestions h where h.member_id = auth.uid() and h.game_id = s.game_id)
    and not exists (select 1 from public.posts p where p.member_id = auth.uid() and p.game_id = s.game_id)
  order by case when c.n >= 3 then c.n else 0 end desc, s.position
$$;

revoke all on function public.my_game_suggestions() from public, anon;
grant execute on function public.my_game_suggestions() to authenticated;
