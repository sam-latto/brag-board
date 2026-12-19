-- Brag Board: the person who started a group can remove people from it.
--
-- * Only the group's starter (groups.created_by), while still in the group,
--   can remove someone, and nobody can remove the starter.
-- * Removing deletes the membership, so Row Level Security takes away the
--   removed person's access to the group, its members and (unless they share
--   another group) its members' posts and screenshots. Posts belong to people,
--   so the removed person keeps theirs.
-- * A removed person can't rejoin with the invite link or code until the
--   starter lets them back in. Removing can also give the group a new code.
-- Run this after the earlier migrations.

create table public.group_removals (
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  removed_at timestamptz not null default now(),
  primary key (group_id, member_id)
);

-- Only read and written through the functions below.
alter table public.group_removals enable row level security;
revoke all on public.group_removals from anon, authenticated;

-- Raises unless the caller started this group and is still in it.
create function private.require_group_starter(target_group uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null
    or not exists (select 1 from public.groups where id = target_group and created_by = auth.uid())
    or not private.is_group_member(target_group) then
    raise exception 'Only the person who started this group can do that.' using errcode = '42501';
  end if;
end;
$$;

-- Takes someone out of a group and keeps them from rejoining with the code.
-- With new_code, the group also gets a new invite code. Returns the group's
-- invite code (the new one, if it changed).
create function public.remove_member(target_group uuid, target_member uuid, new_code boolean default false)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text;
begin
  perform private.require_group_starter(target_group);
  -- Lock the group so a join_group() at the same moment waits for this removal
  -- and then sees it (join_group takes the same lock).
  perform 1 from public.groups where id = target_group for update;
  if target_member = auth.uid() then
    raise exception 'You can’t remove the person who started the group.' using errcode = 'check_violation';
  end if;

  delete from public.group_members where group_id = target_group and member_id = target_member;
  if not found then
    raise exception 'They’re not in this group.' using errcode = 'P0002';
  end if;

  insert into public.group_removals (group_id, member_id) values (target_group, target_member)
  on conflict (group_id, member_id) do update set removed_at = now();

  if new_code then
    update public.groups set invite_code = private.new_invite_code() where id = target_group
    returning invite_code into code;
  else
    select invite_code into code from public.groups where id = target_group;
  end if;
  return code;
end;
$$;

-- Lets a removed person rejoin with the invite link or code. It doesn't add them back.
create function public.let_back_in(target_group uuid, target_member uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_group_starter(target_group);
  delete from public.group_removals where group_id = target_group and member_id = target_member;
end;
$$;

-- The people removed from a group, for its starter only. Their names come from
-- here because, once removed, they no longer share the group with the starter.
create function public.removed_members(target_group uuid)
returns table (member_id uuid, display_name text, removed_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_group_starter(target_group);
  return query
    select r.member_id, p.display_name, r.removed_at
    from public.group_removals r
    join public.profiles p on p.id = r.member_id
    where r.group_id = target_group
    order by r.removed_at desc;
end;
$$;

-- Refuses a removed person before they can see or join the group again.
create function private.refuse_if_removed(target_group uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.group_removals where group_id = target_group and member_id = auth.uid()) then
    raise exception 'You were removed from this group, so this invite doesn’t work for you. Ask the person who started it to let you back in.'
      using errcode = 'P0001';
  end if;
end;
$$;

-- group_preview and join_group as before, plus the check above.
create or replace function public.group_preview(code text)
returns table (group_id uuid, name text, member_count bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid := private.find_group_by_code(code);
begin
  if found is not null then
    perform private.refuse_if_removed(found);
  end if;
  return query
    select g.id, g.name, (select count(*) from public.group_members m where m.group_id = g.id)
    from public.groups g where g.id = found;
end;
$$;

create or replace function public.join_group(code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid := private.find_group_by_code(code);
begin
  if found is not null then
    -- The same lock as remove_member(), so a removal can't slip in between the check and the insert.
    perform 1 from public.groups where id = found for update;
    perform private.refuse_if_removed(found);
    insert into public.group_members (group_id, member_id) values (found, auth.uid())
    on conflict do nothing;
  end if;
  return found;
end;
$$;

revoke all on function
  public.remove_member(uuid, uuid, boolean),
  public.let_back_in(uuid, uuid),
  public.removed_members(uuid)
from public, anon;
grant execute on function
  public.remove_member(uuid, uuid, boolean),
  public.let_back_in(uuid, uuid),
  public.removed_members(uuid)
to authenticated;

revoke all on function private.require_group_starter(uuid), private.refuse_if_removed(uuid) from public;
