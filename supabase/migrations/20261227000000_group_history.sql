-- Brag Board: a group's history (docs/design/group-history.md).
--
-- Three functions, all only for members of the group:
-- * group_history() works out everyone's average place, finishes and the
--   records for every game, so the app never has to load every post ever made.
-- * group_game_days() returns one game's posts, a couple of weeks at a time.
-- * group_day() returns one day's posts, for days older than the app loads.
-- Places follow src/ranking/rank.ts and what counts follows
-- src/data/sampleHistory.ts; a test checks they agree.
-- Run this after the earlier migrations.

-- When each game joined the group: scores count from 14 days before. Games
-- already in a group get the day the group started, the best guess there is.
alter table public.group_games add column added_at timestamptz;
update public.group_games gg set added_at = g.created_at from public.groups g where g.id = gg.group_id;
alter table public.group_games alter column added_at set default now(), alter column added_at set not null;

-- The posts that count in a group: its current members' posts in its games, from
-- 14 days before the person joined and the game was added.
-- Checks nothing about the caller: only the functions below may call it.
create function private.group_posts(target_group uuid)
returns setof public.posts
language sql stable security definer set search_path = ''
as $$
  select p.*
  from public.group_members m
  join public.group_games g on g.group_id = m.group_id
  join public.posts p on p.member_id = m.member_id and p.game_id = g.game_id
  where m.group_id = target_group
    and p.day >= (m.joined_at at time zone 'utc')::date - 14
    and p.day >= (g.added_at at time zone 'utc')::date - 14;
$$;

create function private.require_group_member(target_group uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_group_member(target_group) then
    raise exception 'Only members can see a group''s history' using errcode = '42501';
  end if;
end;
$$;

-- "today" is the caller's own day. Finishes count finished days only; records
-- count at once. Returns:
--   finishes:   per range ('recent' is the last 30 days), game and person
--   records:    per game, how many finished scores there are, and who holds the
--               best one, as the post each of them first got it with
--   first_days: per game, the first finished day with a score
create function public.group_history(target_group uuid, today date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_group_member(target_group);
  return (
    with scores as materialized (
      -- "strength" is lower for a better score, whichever way the game counts.
      select p.*, case g.direction when 'higher' then -p.value else p.value end as strength
      from private.group_posts(target_group) p
      join public.games g on g.id = p.game_id
    ),
    placed as (
      select s.game_id, s.member_id, s.day, s.failed,
        -- Fails share the place after everyone who finished.
        rank() over (partition by s.game_id, s.day order by s.failed, s.strength) as place,
        -- A day counts if at least two people played and someone finished.
        count(*) over game_day >= 2 and not bool_and(s.failed) over game_day as counts
      from scores s
      where s.day < today
      window game_day as (partition by s.game_id, s.day)
    ),
    finishes as (
      select r.name as range, p.game_id, p.member_id,
        count(*) filter (where p.counts) as days,
        round(avg(p.place) filter (where p.counts), 1) as average,
        count(*) filter (where p.counts and not p.failed and p.place = 1) as firsts,
        count(*) filter (where p.counts and not p.failed and p.place = 2) as seconds,
        count(*) filter (where p.counts and not p.failed and p.place = 3) as thirds
      from placed p
      join (values ('recent', today - 30), ('all', '-infinity'::date)) as r(name, since) on p.day >= r.since
      group by r.name, p.game_id, p.member_id
    ),
    finished as (
      select s.*,
        rank() over (partition by s.game_id order by s.strength) as standing,
        count(*) over (partition by s.game_id) as score_count
      from scores s
      where not s.failed
    ),
    holders as (
      select distinct on (f.game_id, f.member_id) f.*
      from finished f
      where f.standing = 1
      order by f.game_id, f.member_id, f.day
    ),
    records as (
      select h.game_id, max(h.score_count) as score_count,
        jsonb_agg(
          jsonb_build_object(
            'id', h.id, 'member_id', h.member_id, 'game_id', h.game_id, 'puzzle_id', h.puzzle_id, 'day', h.day,
            'value', h.value, 'failed', h.failed, 'text', h.text, 'screenshot_path', h.screenshot_path,
            'posted_at', h.posted_at
          )
          order by h.day, h.posted_at, h.member_id
        ) as holders
      from holders h
      group by h.game_id
    )
    select jsonb_build_object(
      'finishes', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from finishes f),
      'records', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from records r),
      'first_days', (
        select coalesce(jsonb_object_agg(d.game_id, d.first_day), '{}')
        from (select p.game_id, min(p.day) as first_day from placed p group by p.game_id) d
      )
    )
  );
end;
$$;

-- One game's posts on the latest 14 days before "before_day" that anyone played.
create function public.group_game_days(target_group uuid, target_game text, before_day date)
returns setof public.posts
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_group_member(target_group);
  return query
    with game_posts as materialized (
      select * from private.group_posts(target_group) p where p.game_id = target_game and p.day < before_day
    )
    select * from game_posts g
    where g.day in (select distinct d.day from game_posts d order by d.day desc limit 14)
    order by g.day desc, g.posted_at;
end;
$$;

-- Every post that counts in the group on one day.
create function public.group_day(target_group uuid, target_day date)
returns setof public.posts
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_group_member(target_group);
  return query select * from private.group_posts(target_group) p where p.day = target_day;
end;
$$;

revoke all on function private.group_posts(uuid), private.require_group_member(uuid) from public;
revoke all on function public.group_history(uuid, date), public.group_game_days(uuid, text, date),
  public.group_day(uuid, date) from public, anon;
grant execute on function public.group_history(uuid, date), public.group_game_days(uuid, text, date),
  public.group_day(uuid, date) to authenticated;
