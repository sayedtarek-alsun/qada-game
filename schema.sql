-- قعدة (Qada) — schema v2. Safe to re-run; drops the qd_ tables and rebuilds them.
-- Question bank lives here, not in the game bundle. The bundle only knows the twelve category names.

drop table if exists public.qd_answers cascade;
drop table if exists public.qd_players cascade;
drop table if exists public.qd_rooms cascade;
drop table if exists public.qd_questions cascade;
drop table if exists public.qd_settings cascade;

-- ============ بنك الأسئلة ============
create table public.qd_questions (
  id           bigserial primary key,
  ext_id       text not null unique,          -- معرّف ثابت من البنك، عشان الاستيراد يحدّث مش يكرر
  cat          text not null,                 -- الفئة (من الاثناشر)
  qtype        text not null default 'موقف',
  prompt       text not null,
  choices      jsonb not null,                -- أربع اختيارات
  best         int  not null,                 -- رقم الإجابة الصح ٠..٣
  insight      text,                          -- سطر تفسير بعد الكشف
  used_count   int not null default 0,
  last_used_at timestamptz,
  created_at   timestamptz not null default now()
);
create index qd_q_cat_idx  on public.qd_questions (cat);
create index qd_q_lru_idx  on public.qd_questions (coalesce(last_used_at, 'epoch'::timestamptz), used_count);

-- ============ الغرف واللاعبين والإجابات ============
create table public.qd_rooms (
  code             text primary key,
  host_secret      text not null,
  status           text not null default 'lobby',
  round_index      int  not null default 0,
  rounds           int  not null default 10,
  timer_seconds    int  not null default 20,
  questions        jsonb not null default '[]'::jsonb,  -- الأسئلة المختارة للماتش (نص كامل)
  phase_started_at bigint,
  timer_ends_at    bigint,
  defense          boolean not null default true,
  focus            text not null default 'all',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.qd_players (
  room_code       text not null references public.qd_rooms(code) on delete cascade,
  player_id       text not null,
  name            text not null,
  color           int  not null default 0,
  is_host         boolean not null default false,
  score           int  not null default 0,
  correct_count   int  not null default 0,
  confident_count int  not null default 0,
  joined_at       timestamptz not null default now(),
  last_seen       timestamptz not null default now(),
  primary key (room_code, player_id)
);

create table public.qd_answers (
  room_code        text not null references public.qd_rooms(code) on delete cascade,
  round_index      int  not null,
  player_id        text not null,
  choice           int,
  confident        boolean not null default false,
  defense          text,
  defense_vote_for text,
  points           int not null default 0,
  created_at       timestamptz not null default now(),
  primary key (room_code, round_index, player_id)
);

create table public.qd_settings (k text primary key, v text not null);
insert into public.qd_settings (k, v) values ('import_token', 'k2oEUDeeHZv1s9DXNNsejjaW')
  on conflict (k) do nothing;

create index qd_rooms_created_idx on public.qd_rooms (created_at desc);
create index qd_answers_room_idx  on public.qd_answers (room_code, round_index);

-- ============ الصلاحيات ============
-- اللعبة من غير حسابات: كود الغرفة هو السر الوحيد. مفيش بيانات شخصية.
alter table public.qd_rooms     enable row level security;
alter table public.qd_players   enable row level security;
alter table public.qd_answers   enable row level security;
alter table public.qd_questions enable row level security;
alter table public.qd_settings  enable row level security;

drop policy if exists qd_rooms_all on public.qd_rooms;
create policy qd_rooms_all on public.qd_rooms for all to anon, authenticated using (true) with check (true);

drop policy if exists qd_players_all on public.qd_players;
create policy qd_players_all on public.qd_players for all to anon, authenticated using (true) with check (true);

drop policy if exists qd_answers_all on public.qd_answers;
create policy qd_answers_all on public.qd_answers for all to anon, authenticated using (true) with check (true);

-- بنك الأسئلة: قراءة بس للاعبين. الكتابة من الدوال بس (security definer).
drop policy if exists qd_questions_read on public.qd_questions;
create policy qd_questions_read on public.qd_questions for select to anon, authenticated using (true);

-- ============ اختيار الأسئلة ============
-- بيختار جولات من الأسئلة الأقل استخدامًا والأقدم استخدامًا (تدوير يومي طبيعي)،
-- وبيرجّع نص السؤال كامل للغرفة، وبيزوّد العدّاد.
create or replace function public.qd_pick(p_rounds int, p_focus text default 'all')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare ids bigint[]; picked jsonb;
begin
  select array_agg(id order by ord) into ids from (
    select id, row_number() over () as ord
    from (
      select id from public.qd_questions
      where (p_focus is null or p_focus = 'all' or p_focus = '' or cat = p_focus)
      order by coalesce(last_used_at, 'epoch'::timestamptz) asc, used_count asc, random()
      limit greatest(coalesce(p_rounds, 10), 1)
    ) s
  ) t;

  if ids is null then
    select array_agg(id order by random()) into ids from (
      select id from public.qd_questions order by random() limit greatest(coalesce(p_rounds,10),1)
    ) f;
  end if;
  if ids is null then return '[]'::jsonb; end if;

  update public.qd_questions set used_count = used_count + 1, last_used_at = now() where id = any(ids);

  select jsonb_agg(jsonb_build_object(
           'id', q.id, 'cat', q.cat, 'prompt', q.prompt,
           'choices', q.choices, 'best', q.best, 'insight', q.insight
         ) order by array_position(ids, q.id))
    into picked
    from public.qd_questions q where q.id = any(ids);

  return coalesce(picked, '[]'::jsonb);
end $$;

-- ============ استيراد البنك ============
-- p_rows: [{"id":"..","t":"الفئة","q":"السؤال","o":["..","..","..",".."],"a":0,"insight":".."}]
create or replace function public.qd_import(p_token text, p_rows jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare n int; expect text;
begin
  select v into expect from public.qd_settings where k = 'import_token';
  if expect is null or p_token is distinct from expect then raise exception 'bad token'; end if;
  with rows as (
    select
      coalesce(nullif(r->>'id',''), md5(r->>'q')) as ext_id,
      r->>'t' as cat,
      coalesce(nullif(r->>'type',''), 'موقف') as qtype,
      r->>'q' as prompt,
      r->'o' as choices,
      coalesce((r->>'a')::int, 0) as best,
      r->>'insight' as insight
    from jsonb_array_elements(p_rows) r
    where (r->>'q') is not null and jsonb_array_length(coalesce(r->'o','[]'::jsonb)) >= 2
  ), up as (
    insert into public.qd_questions (ext_id, cat, qtype, prompt, choices, best, insight)
    select ext_id, cat, qtype, prompt, choices, best, insight from rows
    on conflict (ext_id) do update
      set cat = excluded.cat, qtype = excluded.qtype, prompt = excluded.prompt,
          choices = excluded.choices, best = excluded.best, insight = excluded.insight
    returning 1
  )
  select count(*) into n from up;
  return n;
end $$;

-- ============ تنظيف ============
create or replace function public.qd_cleanup() returns void
language sql security definer set search_path = public as $$
  delete from public.qd_rooms where created_at < now() - interval '3 days';
$$;

grant execute on function public.qd_pick(int, text)      to anon, authenticated;
grant execute on function public.qd_import(text, jsonb)  to anon, authenticated;
grant execute on function public.qd_cleanup()            to anon, authenticated;

-- ============ updated_at ============
create or replace function public.qd_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists qd_rooms_touch on public.qd_rooms;
create trigger qd_rooms_touch before update on public.qd_rooms for each row execute function public.qd_touch();

-- ============ Realtime ============
do $$
begin
  begin alter publication supabase_realtime add table public.qd_rooms;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.qd_players; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.qd_answers; exception when duplicate_object then null; end;
end $$;

select 'ok' as status, (select count(*) from public.qd_questions) as questions;
