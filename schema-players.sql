-- قعدة — جداول الحسابات والأصدقاء والحالة
-- شغّل الملف ده مرة واحدة في Supabase → SQL Editor. آمن لو اتشغّل أكتر من مرة.

create table if not exists public.qd_profiles (
  player_key text primary key,                       -- كود اللاعب زي QD-7X4K
  name       text not null,
  status     text not null default 'online',         -- online | in_room | busy | away
  room_code  text,
  last_seen  timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.qd_friends (
  id         bigserial primary key,
  from_key   text not null,
  to_key     text not null,
  state      text not null default 'pending',        -- pending | accepted | declined
  created_at timestamptz not null default now(),
  unique (from_key, to_key)
);

create index if not exists qd_profiles_seen_idx on public.qd_profiles (last_seen desc);
create index if not exists qd_friends_from_idx on public.qd_friends (from_key);
create index if not exists qd_friends_to_idx   on public.qd_friends (to_key);

alter table public.qd_profiles enable row level security;
alter table public.qd_friends  enable row level security;

drop policy if exists qd_profiles_all on public.qd_profiles;
create policy qd_profiles_all on public.qd_profiles for all to anon, authenticated using (true) with check (true);

drop policy if exists qd_friends_all on public.qd_friends;
create policy qd_friends_all on public.qd_friends for all to anon, authenticated using (true) with check (true);

-- لايف: حالة اللاعبين وطلبات الصداقة
do $$
begin
  begin alter publication supabase_realtime add table public.qd_profiles; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.qd_friends;  exception when duplicate_object then null; end;
end $$;

select 'ok' as status;
