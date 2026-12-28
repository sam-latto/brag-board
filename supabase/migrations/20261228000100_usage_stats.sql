-- Usage numbers for the owner's private dashboard (see dashboard/README.md).
--
-- * App opens are kept as one total per account and day, to count how often people
--   check the app, with no times.
--   Nothing the API exposes returns them per account.
-- * Failures and ways of posting are kept only as daily counts, with no account
--   and no time of day, so nothing saved here says who a failure happened to. (With
--   direct access to the database and very few people active, it could be guessed.)
-- * usage_stats() returns totals only, and only to someone with the dashboard key.

-- ---------------------------------------------------------------- tables

create table private.app_opens (
  member_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  opens integer not null default 1,
  primary key (member_id, day)
);

create table private.event_counts (
  day date not null,
  event text not null check (event in (
    'posted', 'unreadable', 'post-failed', 'screenshot-failed',
    'load-failed', 'group-failed', 'sign-up-failed', 'crashed'
  )),
  -- How the score was being posted, or '' when it wasn't about posting.
  route text not null check (route in ('', 'share', 'paste', 'shortcut')),
  platform text not null check (platform in ('iphone', 'android', 'other')),
  -- A game's id, or '' when it isn't known. Not a foreign key: '' isn't a game.
  game_id text not null,
  total integer not null default 1,
  primary key (day, event, route, platform, game_id)
);

-- The dashboard key's SHA-256 hash. The key itself is only on the owner's computer.
create table private.stats_key (
  only_row boolean primary key default true check (only_row),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$')
);

alter table private.app_opens enable row level security;
alter table private.event_counts enable row level security;
alter table private.stats_key enable row level security;
revoke all on private.app_opens, private.event_counts, private.stats_key from public, anon, authenticated;

-- ---------------------------------------------------------------- recording

-- The dashboard's days are the owner's days.
create function private.stats_day(moment timestamptz)
returns date
language sql stable set search_path = ''
as $$ select (moment at time zone 'America/New_York')::date $$;

-- Adds one to a day's count. Anything unexpected is ignored rather than raised:
-- counting must never get in the way of the app.
create function private.count_event(event text, route text, platform text, game text, happened_at timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  today date := private.stats_day(now());
  -- Phones send failures later when they were offline, but not from any day they like.
  event_day date := least(greatest(private.stats_day(coalesce(happened_at, now())), today - 7), today);
  known_game text := coalesce((select g.id from public.games g where g.id = game), '');
begin
  insert into private.event_counts as c (day, event, route, platform, game_id)
  values (event_day, count_event.event, coalesce(count_event.route, ''), count_event.platform, known_game)
  on conflict on constraint event_counts_pkey do update set total = c.total + 1
    where c.total < 100000;
exception when others then
  null;
end;
$$;

-- The app was opened, or came back on screen after a while.
create function public.record_open()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Nothing without a profile (the name didn't save at sign-up), and no more opens
  -- in a day than a person could make.
  insert into private.app_opens as o (member_id, day)
  select p.id, private.stats_day(now()) from public.profiles p where p.id = auth.uid()
  on conflict (member_id, day) do update set opens = o.opens + 1
    where o.opens < 200;
end;
$$;

-- Something failed, or a score was posted, in the app. Doesn't record who.
create function public.record_event(event text, route text, platform text, game text, happened_at timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or record_event.route = 'shortcut' then
    return;
  end if;
  perform private.count_event(event, route, platform, game, happened_at);
end;
$$;

-- A result the iPhone Shortcut couldn't post, from /api/share. Only with a real
-- posting key, so strangers can't make up failures. Doesn't record whose key.
create function public.record_shortcut_failure(key text, event text, game text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if event in ('unreadable', 'post-failed')
    and exists (select 1 from private.posting_keys k where k.key_hash = private.hash_posting_key(key)) then
    perform private.count_event(event, 'shortcut', 'iphone', game, now());
  end if;
end;
$$;

-- Scores posted with the Shortcut are the ones saved with nobody signed in.
create function private.count_shortcut_post()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    perform private.count_event('posted', 'shortcut', 'iphone', new.game_id, now());
  end if;
  return null;
end;
$$;

create trigger posts_count_shortcut
  after insert on public.posts
  for each row execute function private.count_shortcut_post();

-- ---------------------------------------------------------------- the dashboard's numbers

-- Totals for the last `days` days, today included. Never returns a name, an
-- account, a group or a pasted result. "Active" means posted or opened the app.
create function public.usage_stats(key text, days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := private.stats_day(now());
  since date := today - (least(greatest(coalesce(days, 30), 1), 365) - 1);
begin
  -- A plain SHA-256: setKeySql() in dashboard/open.mjs must make the same hash.
  if key is null or not exists (
    select 1 from private.stats_key k where k.key_hash = private.hash_posting_key(key)
  ) then
    raise exception 'Wrong dashboard key' using errcode = '42501';
  end if;

  return (
    with people as (
      select id, private.stats_day(created_at) as joined from public.profiles
    ),
    posted as (
      select member_id, game_id, private.stats_day(posted_at) as on_day from public.posts
    ),
    opened as (
      select member_id, day as on_day, opens from private.app_opens
    ),
    active as (
      select member_id, on_day from posted
      union
      select member_id, on_day from opened
    ),
    all_days as (
      select d::date as on_day
      from generate_series(
        greatest(since, coalesce((select min(joined) from people), today))::timestamp, today::timestamp, '1 day'
      ) d
    ),
    recent_events as (
      select * from private.event_counts where day >= since
    )
    select jsonb_build_object(
      'tracking_since', (
        select min(d) from (select min(on_day) from opened union all select min(day) from private.event_counts) t(d)
      ),
      'users', (select count(*) from people),
      'new_users', (select count(*) from people where joined >= since),
      'active_today', (select count(*) from active where on_day = today),
      'active_7', (select count(distinct member_id) from active where on_day > today - 7),
      'active_7_before', (
        select count(distinct member_id) from active where on_day > today - 14 and on_day <= today - 7
      ),
      'active_30', (select count(distinct member_id) from active where on_day > today - 30),
      'groups', (select count(*) from public.groups),
      -- A group is alive when at least two of its members were active this week.
      'active_groups', (
        select count(*) from (
          select m.group_id from public.group_members m
          join active a on a.member_id = m.member_id and a.on_day > today - 7
          group by m.group_id having count(distinct m.member_id) >= 2
        ) g
      ),
      'daily', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'day', d.on_day,
          'signups', (select count(*) from people p where p.joined = d.on_day),
          'active', (select count(*) from active a where a.on_day = d.on_day),
          'posts', (select count(*) from posted p where p.on_day = d.on_day),
          'opens', (select coalesce(sum(o.opens), 0) from opened o where o.on_day = d.on_day),
          'failures', (
            select coalesce(sum(e.total), 0) from recent_events e where e.day = d.on_day and e.event <> 'posted'
          )
        ) order by d.on_day), '[]') from all_days d
      ),
      -- On a day someone opened the app, how many times did they?
      'opens_per_person', (
        select jsonb_build_object(
          'average', round(avg(opens), 1),
          'once', count(*) filter (where opens = 1),
          'twice', count(*) filter (where opens = 2),
          'three_to_five', count(*) filter (where opens between 3 and 5),
          'more', count(*) filter (where opens > 5)
        ) from opened where on_day >= since
      ),
      -- Of people who joined more than N days ago, how many were active N or more days after joining?
      'retention', (
        select jsonb_agg(jsonb_build_object(
          'after_days', n,
          'joined', (select count(*) from people p where p.joined < today - n),
          'came_back', (
            select count(*) from people p
            where p.joined < today - n
              and exists (select 1 from active a where a.member_id = p.id and a.on_day >= p.joined + n)
          )
        ) order by n) from unnest(array[1, 7, 30]) n
      ),
      'first_steps', jsonb_build_object(
        'in_group', (select count(distinct member_id) from public.group_members),
        'posted', (select count(distinct member_id) from posted),
        'posted_two_days', (
          select count(*) from (select member_id from posted group by 1 having count(distinct on_day) >= 2) t
        )
      ),
      'games', (
        select coalesce(jsonb_agg(jsonb_build_object('name', name, 'posts', posts, 'people', people)
          order by posts desc, name), '[]')
        from (
          select g.name, count(*) as posts, count(distinct p.member_id) as people
          from posted p join public.games g on g.id = p.game_id
          where p.on_day >= since group by g.id, g.name
        ) t
      ),
      'routes', (
        select coalesce(jsonb_object_agg(route, total), '{}')
        from (select route, sum(total) as total from recent_events where event = 'posted' group by route) t
      ),
      'failures', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'event', event, 'route', route, 'platform', platform, 'game', game, 'total', total, 'last_day', last_day
        ) order by total desc, event, route, platform, game), '[]')
        from (
          select e.event, e.route, e.platform, g.name as game, sum(e.total) as total, max(e.day) as last_day
          from recent_events e left join public.games g on g.id = e.game_id
          where e.event <> 'posted' group by e.event, e.route, e.platform, g.name
        ) t
      )
    )
  );
end;
$$;

-- ---------------------------------------------------------------- function access

revoke all on function private.stats_day(timestamptz),
  private.count_event(text, text, text, text, timestamptz),
  private.count_shortcut_post() from public, anon, authenticated;
revoke all on function public.record_open(),
  public.record_event(text, text, text, text, timestamptz),
  public.record_shortcut_failure(text, text, text),
  public.usage_stats(text, integer) from public, anon, authenticated;

grant execute on function public.record_open(),
  public.record_event(text, text, text, text, timestamptz) to authenticated;
grant execute on function public.record_shortcut_failure(text, text, text) to anon;
grant execute on function public.usage_stats(text, integer) to anon;
