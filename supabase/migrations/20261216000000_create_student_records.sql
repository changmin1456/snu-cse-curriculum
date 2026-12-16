-- 학생 한 명의 기록. 실제 이수 과목과 예정 과목은 다른 칸에 저장한다.
create table public.student_records (
  user_id uuid primary key references auth.users (id) on delete cascade,
  completed jsonb not null default '[]',
  plan jsonb not null default '{}',
  settings jsonb not null default '{}',
  updated_at timestamptz not null default now(),

  constraint completed_is_list check (jsonb_typeof(completed) = 'array'),
  constraint plan_is_object check (jsonb_typeof(plan) = 'object'),
  constraint settings_is_object check (jsonb_typeof(settings) = 'object'),
  constraint record_is_small check (
    length(completed::text) + length(plan::text) + length(settings::text) < 300000
  )
);

alter table public.student_records enable row level security;

revoke all on public.student_records from anon, authenticated;
grant select, insert, update, delete on public.student_records to authenticated;

-- 로그인한 사용자는 자기 기록만 읽고 쓸 수 있다.
create policy "자기 기록 읽기" on public.student_records
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "자기 기록 만들기" on public.student_records
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "자기 기록 고치기" on public.student_records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "자기 기록 지우기" on public.student_records
  for delete to authenticated
  using ((select auth.uid()) = user_id);
