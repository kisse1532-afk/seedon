-- 2026.12.07 — 조각 6: 시범 지표 (이름 없이 숫자만) · 이슈 #117
-- ⚠️ 로드 OK 전에는 운영 DB에 적용하지 않는다.
--
-- 되돌리는 법 (그동안 쌓인 숫자도 같이 없어진다):
--   drop function if exists public.count_metric(text, text);
--   drop table if exists public.metric_daily;
--   drop table if exists public.pilot_schools;
--
-- 두 번 돌려도 괜찮다(if not exists / create or replace).
--
-- ─────────────────────────────────────────────────────────────
-- 1) metric_daily — 하루 단위 합계만
-- ─────────────────────────────────────────────────────────────
-- 칸은 날짜 · 무엇 · 공고 · 몇 번, 넷뿐이다.
-- 학생 계정 id · 기기 번호 · 접속 주소 칸은 **없다.** 그래서 "누가 무엇을 신청했나"는
-- 이 표에서 나올 수가 없다. 같은 사람을 하루 한 번만 세는 건 학생 폰이 한다
-- (폰이 「이미 보냈어요」를 자기 안에만 적어 두고, 여기로는 +1만 보낸다 — lib/metrics.ts).
--
--   metric        program_view   공고 상세를 열어 봄 (같은 폰·같은 공고는 하루 한 번)
--                 applied        「신청했어요」를 누름 (같은 폰·같은 공고는 한 번)
--                 alert_shown    알림함에 새 알림이 생김 (같은 알림은 한 번, 공고 없이)
--                 alert_opened   그 알림을 눌러 봄      (같은 알림은 한 번, 공고 없이)
--   program_id    program_view·applied만. 알림 숫자는 어느 공고 알림인지도 남기지 않는다.

create table if not exists public.metric_daily (
  day date not null,
  metric text not null check (metric in ('program_view', 'applied', 'alert_shown', 'alert_opened')),
  program_id text,
  count integer not null default 0 check (count >= 0),
  constraint metric_daily_one_row unique nulls not distinct (day, metric, program_id),
  constraint metric_daily_program_only_for_program_metrics check (
    (metric in ('program_view', 'applied') and program_id is not null)
    or (metric in ('alert_shown', 'alert_opened') and program_id is null)
  )
);

comment on table public.metric_daily is
  '시범 지표 하루 합계(조각 6). 학생 계정·기기·접속 주소 칸 없음. 숫자만. 관리자 화면에서 5 미만은 가려 보인다.';

alter table public.metric_daily enable row level security;

-- 화면(anon·authenticated)은 이 표를 직접 읽지도 쓰지도 못한다.
revoke all on public.metric_daily from anon, authenticated;
grant select, insert, update, delete on public.metric_daily to service_role;
-- (정책 없음 = anon·authenticated는 못 읽음. service_role은 RLS를 건너뛴다.)

-- +1 하는 유일한 길. 계정(auth.uid())을 읽지 않고, 받은 두 값 말고는 아무것도 남기지 않는다.
--
-- 검사 반영(#126): 이 함수는 **서버 키(service_role)로만** 부를 수 있다.
--   브라우저 → 씨드온 서버(app/api/metric: 모양 검사·1분 호출 제한) → 이 함수.
--   공개 키(anon)·로그인 학생(authenticated)이 직접 부르는 길은 닫는다(부풀리기 방지).
-- 안에서 한 번 더 막는 것:
--   · 허용된 이름 넷이 아니면 버린다
--   · 공고 숫자는 게시 중인 실제 공고 id만. 알림 숫자는 공고를 null로 덮는다
--   · 한 번 부르면 언제나 +1 (몇을 더할지 받는 칸이 없다)
--   · 하루 상한: 한 줄(날짜·종류·공고)이 상한에 닿으면 더 올리지 않는다.
--     관리자 화면은 상한에 닿은 날을 「부풀리기 의심」으로 표시한다(lib/metrics.ts DAILY_CAP과 같은 값).
create or replace function public.count_metric(p_metric text, p_program_id text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_program text := p_program_id;
  v_cap integer;
begin
  if p_metric is null then
    return;
  end if;

  v_cap := case p_metric
    when 'program_view' then 1000
    when 'applied' then 300
    when 'alert_shown' then 3000
    when 'alert_opened' then 3000
    else null
  end;
  if v_cap is null then
    return;
  end if;

  if p_metric in ('alert_shown', 'alert_opened') then
    v_program := null;
  elsif v_program is null
     or length(v_program) > 120
     or not exists (select 1 from public.programs where id = v_program and status = 'published') then
    return;
  end if;

  insert into public.metric_daily as m (day, metric, program_id, count)
  values (v_day, p_metric, v_program, 1)
  on conflict (day, metric, program_id)
  do update set count = m.count + 1
  where m.count < v_cap;
end;
$$;

revoke all on function public.count_metric(text, text) from public;
revoke execute on function public.count_metric(text, text) from anon, authenticated;
grant execute on function public.count_metric(text, text) to service_role;

-- ─────────────────────────────────────────────────────────────
-- 2) pilot_schools — 지표 ③ 「계속 쓰겠다는 학교 수」 (로드가 직접 적는다)
-- ─────────────────────────────────────────────────────────────
-- 학교 이름은 적지 않는다. 「학교 A」 같은 별칭과 상태만. 메모 칸도 일부러 없다
-- (메모에 선생님 이름·학교 이름이 들어가기 쉬워서).

create table if not exists public.pilot_schools (
  id uuid primary key default gen_random_uuid(),
  alias text not null unique check (char_length(alias) between 1 and 12),
  status text not null default 'trying' check (status in ('trying', 'continue', 'stop')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.pilot_schools is
  '시범 학교 별칭(학교 A …)과 계속 쓸지 여부. 실제 학교 이름은 적지 않는다. 관리자(서버 키)만.';

alter table public.pilot_schools enable row level security;
revoke all on public.pilot_schools from anon, authenticated;
grant select, insert, update, delete on public.pilot_schools to service_role;
