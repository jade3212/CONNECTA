create extension if not exists "pgcrypto";

-- 1. Users table
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null,
  username text not null unique,
  unique_id text not null unique,
  avatar_url text,
  avatar_color text not null default '#7c3aed',
  status text not null default 'Available',
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 2. Conversations table
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct', 'group')),
  name text,
  avatar_url text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Conversation members table
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- 4. Messages table
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  content text not null,
  message_type text not null default 'text' check (message_type in ('text', 'image', 'file', 'audio', 'system')),
  reply_to_id uuid references public.messages(id) on delete set null,
  is_edited boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conv_created on public.messages(conversation_id, created_at asc);
create index if not exists idx_conv_members_user on public.conversation_members(user_id);

-- Generate unique CON-XXXXXX ID
create or replace function public.generate_connecta_id()
returns text
language plpgsql
as $$
declare
  candidate text;
  exists_flag boolean;
begin
  loop
    candidate := 'CON-' || lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    select exists(select 1 from public.users where unique_id = candidate) into exists_flag;
    exit when not exists_flag;
  end loop;
  return candidate;
end;
$$;

-- Auto-create profile when a user signs up via OTP
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  palette text[] := array['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#d97706', '#059669', '#4f46e5', '#dc2626'];
  chosen_color text;
  base_username text;
  final_username text;
  raw_display text;
  suffix int := 0;
begin
  chosen_color := palette[1 + (abs(hashtext(new.id::text)) % array_length(palette, 1))];
  base_username := regexp_replace(
    lower(coalesce(new.raw_user_meta_data->>'username', split_part(coalesce(new.email, 'user'), '@', 1))),
    '[^a-z0-9_]',
    '',
    'g'
  );
  if length(base_username) < 3 then
    base_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  final_username := base_username;
  while exists(select 1 from public.users where username = final_username) loop
    suffix := suffix + 1;
    final_username := base_username || suffix::text;
  end loop;

  raw_display := nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), '');
  if raw_display is null then
    raw_display := initcap(replace(base_username, '_', ' '));
  end if;

  insert into public.users (id, email, display_name, username, unique_id, avatar_color)
  values (
    new.id,
    new.email,
    raw_display,
    final_username,
    public.generate_connecta_id(),
    chosen_color
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Ensure profile exists even if an auth.users row existed prior to trigger
create or replace function public.ensure_user_profile(p_display_name text default null)
returns public.users
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  u_email text;
  existing_row public.users;
  palette text[] := array['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#d97706', '#059669', '#4f46e5', '#dc2626'];
  base_username text;
  final_username text;
  suffix int := 0;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into existing_row from public.users where id = uid;
  if found then
    if p_display_name is not null and trim(p_display_name) <> '' then
      update public.users
      set display_name = trim(p_display_name)
      where id = uid
      returning * into existing_row;
    end if;
    return existing_row;
  end if;

  select email into u_email from auth.users where id = uid;
  base_username := regexp_replace(lower(split_part(coalesce(u_email, 'user'), '@', 1)), '[^a-z0-9_]', '', 'g');
  if length(base_username) < 3 then
    base_username := 'user_' || substr(replace(uid::text, '-', ''), 1, 6);
  end if;

  final_username := base_username;
  while exists(select 1 from public.users where username = final_username) loop
    suffix := suffix + 1;
    final_username := base_username || suffix::text;
  end loop;

  insert into public.users (id, email, display_name, username, unique_id, avatar_color)
  values (
    uid,
    u_email,
    coalesce(nullif(trim(p_display_name), ''), initcap(replace(base_username, '_', ' '))),
    final_username,
    public.generate_connecta_id(),
    palette[1 + (abs(hashtext(uid::text)) % array_length(palette, 1))]
  )
  returning * into existing_row;

  return existing_row;
end;
$$;

grant execute on function public.ensure_user_profile(text) to authenticated;

-- Bump conversation timestamp on new message
create or replace function public.bump_conversation_timestamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists on_message_inserted on public.messages;
create trigger on_message_inserted
  after insert on public.messages
  for each row execute procedure public.bump_conversation_timestamp();

-- Privacy-safe search by exact CON-XXXXXX or @username
create or replace function public.find_user_by_unique_id(search_query text)
returns table (
  id uuid,
  display_name text,
  username text,
  unique_id text,
  avatar_url text,
  avatar_color text,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned text := lower(trim(regexp_replace(coalesce(search_query, ''), '^@+', '')));
begin
  if auth.uid() is null or cleaned = '' then
    return;
  end if;

  return query
  select
    u.id,
    u.display_name,
    u.username,
    u.unique_id,
    u.avatar_url,
    u.avatar_color,
    u.status
  from public.users u
  where lower(u.unique_id) = cleaned
     or lower(u.username) = cleaned
  limit 1;
end;
$$;

grant execute on function public.find_user_by_unique_id(text) to authenticated;

-- Atomic direct chat creation / deduplication
create or replace function public.start_direct_chat(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_uid uuid := auth.uid();
  existing_id uuid;
  created_id uuid;
begin
  if current_uid is null then
    raise exception 'Not authenticated';
  end if;
  if target_user_id is null or target_user_id = current_uid then
    raise exception 'Cannot start a chat with yourself';
  end if;

  select cm1.conversation_id into existing_id
  from public.conversation_members cm1
  join public.conversation_members cm2
    on cm1.conversation_id = cm2.conversation_id
  join public.conversations c
    on c.id = cm1.conversation_id
  where cm1.user_id = current_uid
    and cm2.user_id = target_user_id
    and c.type = 'direct'
  limit 1;

  if existing_id is not null then
    return existing_id;
  end if;

  insert into public.conversations (type, created_by)
  values ('direct', current_uid)
  returning id into created_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values
    (created_id, current_uid, 'admin'),
    (created_id, target_user_id, 'member');

  return created_id;
end;
$$;

grant execute on function public.start_direct_chat(uuid) to authenticated;

-- Enable RLS
alter table public.users enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

-- RLS Policies
drop policy if exists "Users read self or chat peers" on public.users;
create policy "Users read self or chat peers"
on public.users for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.conversation_members cm1
    join public.conversation_members cm2
      on cm1.conversation_id = cm2.conversation_id
    where cm1.user_id = auth.uid()
      and cm2.user_id = public.users.id
  )
);

drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile"
on public.users for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists "Members read conversations" on public.conversations;
create policy "Members read conversations"
on public.conversations for select to authenticated
using (
  exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = id and cm.user_id = auth.uid()
  )
);

drop policy if exists "Members read membership rows" on public.conversation_members;
create policy "Members read membership rows"
on public.conversation_members for select to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = conversation_members.conversation_id
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages"
on public.messages for select to authenticated
using (
  exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = messages.conversation_id
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Members send messages" on public.messages;
create policy "Members send messages"
on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = messages.conversation_id
      and cm.user_id = auth.uid()
  )
);

-- 5. User relations (restrict / block) used by RightPanel controls
--    Columns (blocker_id, target_id, mode) match src/lib/chat.tsx.
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  target_id uuid not null references public.users(id) on delete cascade,
  mode text not null check (mode in ('restricted', 'blocked')),
  created_at timestamptz not null default now(),
  primary key (blocker_id, target_id)
);

alter table public.user_blocks enable row level security;

drop policy if exists "Users read own relations" on public.user_blocks;
create policy "Users read own relations"
on public.user_blocks for select to authenticated
using (blocker_id = auth.uid());

drop policy if exists "Users manage own relations" on public.user_blocks;
create policy "Users manage own relations"
on public.user_blocks for all to authenticated
using (blocker_id = auth.uid())
with check (blocker_id = auth.uid());

-- Remove self (or another member) from a conversation; deletes the conversation
-- when nobody is left. Signature matches rpc("remove_from_conversation", { conv_id }).
create or replace function public.remove_from_conversation(conv_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_uid uuid := auth.uid();
  remaining int;
begin
  if current_uid is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.conversation_members
  where conversation_id = conv_id and user_id = current_uid;

  select count(*) into remaining
  from public.conversation_members
  where conversation_id = conv_id;

  if remaining = 0 then
    delete from public.conversations where id = conv_id;
  end if;
end;
$$;

grant execute on function public.remove_from_conversation(uuid) to authenticated;

-- Storage buckets for avatars and chat attachments (public read)
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true), ('attachments', 'attachments', true)
on conflict (id) do nothing;

drop policy if exists "Public read avatars" on storage.objects;
create policy "Public read avatars"
on storage.objects for select to public
using (bucket_id = 'avatars');

drop policy if exists "Auth write own avatar" on storage.objects;
create policy "Auth write own avatar"
on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Auth update own avatar" on storage.objects;
create policy "Auth update own avatar"
on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Public read attachments" on storage.objects;
create policy "Public read attachments"
on storage.objects for select to public
using (bucket_id = 'attachments');

drop policy if exists "Auth write attachments" on storage.objects;
create policy "Auth write attachments"
on storage.objects for insert to authenticated
with check (bucket_id = 'attachments');

-- Enable Realtime
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.users;
exception when duplicate_object then null;
end $$;