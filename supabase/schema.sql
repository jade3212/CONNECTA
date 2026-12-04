-- 1. TABLES
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  email text unique not null,
  avatar_url text,
  about text default 'Hey there! I am using CONNECTA.',
  last_seen timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct', 'group')),
  name text,
  description text,
  avatar_url text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.conversation_members (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  is_archived boolean default false,
  is_muted boolean default false,
  joined_at timestamptz default now(),
  unique(conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  content text,
  message_type text not null default 'text' check (message_type in ('text', 'image', 'video', 'file', 'audio', 'system')),
  reply_to uuid references public.messages(id) on delete set null,
  is_pinned boolean default false,
  is_starred boolean default false,
  edited_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.message_receipts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'read')),
  updated_at timestamptz default now(),
  unique(message_id, user_id)
);

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  emoji text not null,
  unique(message_id, user_id, emoji)
);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  file_url text not null,
  file_name text not null,
  file_type text not null,
  file_size bigint not null
);

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  unique(blocker_id, blocked_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null,
  reference_id uuid,
  is_read boolean default false,
  created_at timestamptz default now()
);

-- 2. AUTO-CREATE USER PROFILE ON SIGNUP
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, username, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1) || '_' || substr(new.id::text, 1, 4)),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Backfill any account you already created in Phase 1
insert into public.users (id, username, display_name, email)
select
  id,
  coalesce(raw_user_meta_data->>'username', split_part(email, '@', 1) || '_' || substr(id::text, 1, 4)),
  coalesce(raw_user_meta_data->>'display_name', split_part(email, '@', 1)),
  email
from auth.users
on conflict (id) do nothing;

-- 3. SECURITY HELPER & ROW LEVEL SECURITY (RLS)
create or replace function public.is_conv_member(c_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = c_id and user_id = auth.uid()
  );
$$ language sql security definer;

alter table public.users enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_receipts enable row level security;
alter table public.message_reactions enable row level security;
alter table public.attachments enable row level security;
alter table public.user_blocks enable row level security;
alter table public.notifications enable row level security;

create policy "Users viewable by authenticated" on public.users for select to authenticated using (true);
create policy "Users update own profile" on public.users for update to authenticated using (auth.uid() = id);

create policy "Members view conversations" on public.conversations for select to authenticated
  using (public.is_conv_member(id) or created_by = auth.uid());
create policy "Authenticated create conversations" on public.conversations for insert to authenticated
  with check (auth.uid() = created_by);
create policy "Admins update conversations" on public.conversations for update to authenticated
  using (public.is_conv_member(id));

create policy "Members view member list" on public.conversation_members for select to authenticated
  using (public.is_conv_member(conversation_id));
create policy "Authenticated add members" on public.conversation_members for insert to authenticated
  with check (true);
create policy "Members update own settings" on public.conversation_members for update to authenticated
  using (user_id = auth.uid());
create policy "Members leave or remove" on public.conversation_members for delete to authenticated
  using (public.is_conv_member(conversation_id));

create policy "Members read messages" on public.messages for select to authenticated
  using (public.is_conv_member(conversation_id));
create policy "Members send messages" on public.messages for insert to authenticated
  with check (public.is_conv_member(conversation_id) and sender_id = auth.uid());
create policy "Members update messages" on public.messages for update to authenticated
  using (public.is_conv_member(conversation_id));
create policy "Senders delete messages" on public.messages for delete to authenticated
  using (sender_id = auth.uid());

create policy "Receipts access" on public.message_receipts for all to authenticated using (true) with check (true);
create policy "Reactions access" on public.message_reactions for all to authenticated using (true) with check (true);
create policy "Attachments access" on public.attachments for all to authenticated using (true) with check (true);
create policy "Blocks access" on public.user_blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy "Notifications access" on public.notifications for all to authenticated using (user_id = auth.uid()) with check (true);

-- 4. ENABLE REALTIME UPDATES
alter publication supabase_realtime add table
  public.users,
  public.conversations,
  public.conversation_members,
  public.messages,
  public.message_receipts,
  public.message_reactions,
  public.notifications;