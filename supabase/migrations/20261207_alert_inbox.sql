-- 알림함 — 「마감 3일 전」 알림 기록 (조각 3, 이슈 #115, 2026.12.06 작성)
--
-- ⚠️ 아직 운영에 적용하지 않았다. 로드 OK 후 적용한다.
--    먼저 20261206_student_settings.sql(조각 2)이 들어간 뒤, 이 파일 전체를
--    Supabase 대시보드 → SQL Editor에 붙여넣고 Run. 두 번 돌려도 괜찮다.
--    적용 전에도 알림함은 이 폰에서 계산한 알림만으로 동작한다(서버 쪽만 빠짐).
--
-- 담는 것: 어느 학생에게 어느 공고의 마감(날짜) 알림을 만들었고, 읽었는지.
--   문구는 저장하지 않는다(화면에서 공고 이름으로 만든다).
--   교육급여 칸·학년·지역 같은 맞춤 설정은 담지 않는다. 「신청했어요」 표시도 담지 않는다(폰에만 있음).
-- 만드는 쪽: 하루 한 번 도는 서버 작업(/api/cron/deadline-alerts)만. 지금은 꺼져 있다.
-- 누가 읽나: 학생 본인만(RLS). 관리자 화면에는 나오지 않는다.
-- 언제 지워지나: 마감일로부터 30일 지나면 하루 작업이 지운다(2026.12.07 로드 OK 작업, 요청서 추천값).
--   계정을 지우면 같이(on delete cascade). 공고를 지우면 같이.
--
-- 되돌리는 법(로드 OK 후에만): drop table if exists public.alert_notifications;

create table if not exists public.alert_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id text not null references public.programs (id) on delete cascade,
  -- 지금은 마감 알림 하나뿐. 다른 종류는 나중에 따로 OK를 받아 늘린다.
  kind text not null default 'deadline' check (kind in ('deadline')),
  -- 어느 마감일에 대한 알림인지. 다음 모집으로 마감일이 바뀌면 새 알림이 된다.
  deadline date not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- 같은 알림은 한 번만. 작업이 여러 번 돌아도 겹치지 않는다.
  unique (user_id, program_id, deadline)
);

comment on table public.alert_notifications is
  '알림함(마감 3일 전). 본인만 읽고 읽음 표시만 할 수 있다. 만드는 건 서버(service_role)만.';

create index if not exists alert_notifications_user_idx on public.alert_notifications (user_id, deadline);

-- 권한 (2026.10.30부터 새 표에는 자동으로 안 주므로 여기서 직접 적는다)
alter table public.alert_notifications enable row level security;
revoke all on public.alert_notifications from anon, authenticated, service_role;
grant select on public.alert_notifications to authenticated;
grant update (read_at) on public.alert_notifications to authenticated;
grant select, insert, update, delete on public.alert_notifications to service_role;  -- delete: 보관 기간 지난 기록 지우기

drop policy if exists "본인 알림만 읽기" on public.alert_notifications;
create policy "본인 알림만 읽기" on public.alert_notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "본인 알림만 읽음 표시" on public.alert_notifications;
create policy "본인 알림만 읽음 표시" on public.alert_notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
