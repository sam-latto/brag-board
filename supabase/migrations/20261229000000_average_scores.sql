-- Brag Board: average scores in a group's history, beside average places.
--
-- Replaces group_history() from 20261227000000_group_history.sql. The only change
-- is two more fields in each of its finishes: score_days and average_score. Who
-- may call it stays the same.
-- Run this after 20261228000100_usage_stats.sql.

-- "today" is the caller's own day. Finishes count finished days only; records
-- count at once. Returns:
--   finishes:   per range ('recent' is the last 30 days), game and person.
--               average_score is over every finished score, even on days
--               nobody else played; score_days is how many there are
--   records:    per game, how many finished scores there are, and who holds the
--               best one, as the post each of them first got it with
--   first_days: per game, the first finished day with a score
create or replace function public.group_history(target_group uuid, today date)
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
      select s.game_id, s.member_id, s.day, s.failed, s.value,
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
        count(*) filter (where not p.failed) as score_days,
        round(avg(p.value) filter (where not p.failed), 1) as average_score,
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
