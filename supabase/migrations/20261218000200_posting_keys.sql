-- Brag Board: posting keys, for posting from the iPhone Share menu.
--
-- An Apple Shortcut sends a shared result to the app's /api/share endpoint with
-- the person's posting key. The endpoint reads the score with the app's own
-- parsers, then calls post_with_key() below. A key can only post scores for its
-- owner; it can't read anything. Only a SHA-256 hash of it is stored.
-- See docs/design/iphone-shortcut.md. Run this after the earlier migrations.

create table private.posting_keys (
  member_id uuid primary key references public.profiles (id) on delete cascade,
  key_hash text not null unique,
  last4 text not null check (char_length(last4) = 4),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table private.posting_keys enable row level security;

-- Every use of a key, for rate limiting.
create table private.posting_key_uses (
  member_id uuid not null references public.profiles (id) on delete cascade,
  used_at timestamptz not null default now()
);
create index posting_key_uses_idx on private.posting_key_uses (member_id, used_at);
alter table private.posting_key_uses enable row level security;

revoke all on all tables in schema private from anon, authenticated;

create function private.hash_posting_key(key text)
returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(key, 'UTF8')), 'hex') $$;

-- Keys look like bb_ followed by 32 letters and digits (made in the app).
create function private.is_posting_key(key text)
returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(key ~ '^bb_[A-Za-z0-9]{32}$', false) $$;

-- The owner of a key, counting this as a use. Null for a wrong or reset key.
-- Raises 'Too many tries' past 20 uses a minute.
create function private.use_posting_key(key text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid;
begin
  if not private.is_posting_key(key) then
    return null;
  end if;
  select member_id into owner from private.posting_keys where key_hash = private.hash_posting_key(key);
  if owner is null then
    return null;
  end if;
  if (select count(*) from private.posting_key_uses
      where member_id = owner and used_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many tries' using errcode = 'P0001';
  end if;
  insert into private.posting_key_uses (member_id) values (owner);
  delete from private.posting_key_uses where member_id = owner and used_at < now() - interval '1 hour';
  update private.posting_keys set last_used_at = now() where member_id = owner;
  return owner;
end;
$$;

-- ---------------------------------------------------------------- for the app (signed in)

-- Saves a new key for the signed-in person, replacing any old one. The app makes
-- the key and keeps it on the phone; the server keeps only its hash.
create function public.set_posting_key(key text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not private.is_posting_key(key) then
    raise exception 'That isn''t a posting key' using errcode = 'check_violation';
  end if;
  insert into private.posting_keys (member_id, key_hash, last4)
  values (auth.uid(), private.hash_posting_key(key), right(key, 4))
  on conflict (member_id) do update
    set key_hash = excluded.key_hash, last4 = excluded.last4, created_at = now(), last_used_at = null;
end;
$$;

-- The signed-in person's key: its last 4 characters and when it was made and last used.
create function public.my_posting_key()
returns table (last4 text, created_at timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select k.last4, k.created_at, k.last_used_at from private.posting_keys k where k.member_id = auth.uid()
$$;

-- ---------------------------------------------------------------- for /api/share (signed out)

-- The Shortcut's test message: the key owner's name, or null for a wrong key.
create function public.check_posting_key(key text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid := private.use_posting_key(key);
begin
  return (select display_name from public.profiles where id = owner);
end;
$$;

-- Posts a score for the key's owner. The posts table's own checks still apply
-- (possible score, today's or yesterday's puzzle). Returns:
--   'posted'           posted, and a group of theirs plays the game
--   'posted-no-group'  posted, but none of their groups plays it
--   'duplicate'        they already posted this game for that day, or this puzzle
--   'bad-key'          wrong or reset key
create function public.post_with_key(
  key text,
  game_id text,
  puzzle_id text,
  day date,
  value numeric,
  failed boolean,
  text text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid := private.use_posting_key(key);
begin
  if owner is null then
    return 'bad-key';
  end if;
  begin
    insert into public.posts (member_id, game_id, puzzle_id, day, value, failed, text)
    values (owner, post_with_key.game_id, post_with_key.puzzle_id, post_with_key.day,
            post_with_key.value, post_with_key.failed, post_with_key.text);
  exception when unique_violation then
    return 'duplicate';
  end;
  if exists (
    select 1 from public.group_members m
    join public.group_games g on g.group_id = m.group_id
    where m.member_id = owner and g.game_id = post_with_key.game_id
  ) then
    return 'posted';
  end if;
  return 'posted-no-group';
end;
$$;

-- Functions are callable by everyone unless revoked.
revoke all on function private.hash_posting_key(text) from public;
revoke all on function private.is_posting_key(text) from public;
revoke all on function private.use_posting_key(text) from public;
revoke all on function public.set_posting_key(text) from public, anon;
revoke all on function public.my_posting_key() from public, anon;
revoke all on function public.check_posting_key(text) from public;
revoke all on function public.post_with_key(text, text, text, date, numeric, boolean, text) from public;
grant execute on function public.set_posting_key(text) to authenticated;
grant execute on function public.my_posting_key() to authenticated;
grant execute on function public.check_posting_key(text) to anon;
grant execute on function public.post_with_key(text, text, text, date, numeric, boolean, text) to anon;
