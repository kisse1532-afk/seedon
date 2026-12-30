-- 2026.12.11 — 결과 기록·비슷한 공고 (기능 지도 I·J·B)
-- ⚠️ 운영 DB에는 아직 적용하지 않는다. 병준이 검사한 뒤 적용한다.
-- ⚠️ 20261209_pilot_metrics.sql이 먼저 적용돼 있어야 한다(2)는 그 표·함수를 고친다).
--
-- 두 가지를 한다.
--   1) programs.result_date — 공고에 적힌 「결과 발표일」. 비어 있으면 모른다는 뜻.
--      값이 있으면, 그 공고에 「신청했어요」를 누르고 아직 결과를 안 남긴 학생의 알림함에
--      그날부터 「결과 나왔는지 확인해 보세요」가 뜬다. 알림은 **그 폰이 직접 계산**한다
--      (「신청했어요」·결과 기록은 폰에만 있다 — lib/deadline-alerts.ts buildResultAlerts).
--      서버가 휴대폰 알림을 보내지 않는다(꺼진 채).
--   2) 시범 지표에 'result_passed'(「붙었어요」 기록 수)를 더한다.
--      「내 신청」에서 학생이 결과를 「붙었어요」로 고르면 날짜별 합계에 1을 더한다.
--      **어느 공고인지도, 누구인지도 남기지 않는다.** 이 함수는 result_passed면 그날의 소금을 읽거나
--      가림값(metric_seen)을 만들기 **전에** 날짜별 합계만 올리고 끝낸다. 계정에서 나온 값은 해시도 쓰지 않는다
--      (검사 #136 P1 — 가림값이 있으면 DB 관리자가 그날의 소금으로 다시 계산해 누가 합격을 기록했는지 알 수 있다).
--      ⚠️ 그래서 서버는 「학생당 하루 한 번」을 막지 못한다. 중복은 학생 폰의 기억으로만 막는다.
--      폰을 바꾸거나, 폰 기록을 지우고 다시 고르거나, 일부러 여러 번 보내면 **숫자가 실제보다 커질 수 있다.**
--      하루 전체 합계 상한(300)만 남는다. 「아쉽게 안 됐어요」는 세지 않는다.
--
-- 개인정보 표는 새로 만들지 않는다. 결과(붙었어요/아쉽게 안 됐어요/아직 몰라요)는 학생 폰에만 있다.
--
-- 되돌리는 법 (순서대로, 병준이 직접. 적어 둔 결과 발표일과 합격 숫자는 없어진다):
--   1) 20261209_pilot_metrics.sql을 다시 돌린다 — count_metric이 옛것으로 돌아가 result_passed를 더 안 센다.
--      (그 파일은 이미 있는 표를 건너뛰므로 확인 조건은 아래 3)에서 따로 되돌린다.)
--   2) delete from public.metric_daily where metric = 'result_passed';
--   3) alter table public.metric_daily drop constraint if exists metric_daily_metric_check;
--      alter table public.metric_daily add constraint metric_daily_metric_check
--        check (metric in ('program_view', 'applied', 'alert_shown', 'alert_opened'));
--      alter table public.metric_daily drop constraint if exists metric_daily_program_only_for_program_metrics;
--      alter table public.metric_daily add constraint metric_daily_program_only_for_program_metrics check (
--        (metric in ('program_view', 'applied') and program_id is not null)
--        or (metric in ('alert_shown', 'alert_opened') and program_id is null)
--      );
--   4) alter table public.programs drop column if exists result_date;
--
-- 두 번 돌려도 괜찮다(if not exists / drop constraint if exists / create or replace).

-- ─────────────────────────────────────────────────────────────
-- 1) 결과 발표일
-- ─────────────────────────────────────────────────────────────
alter table public.programs add column if not exists result_date date;

comment on column public.programs.result_date is
  '공식 공고에 적힌 결과 발표일. 확인 못 했으면 비워 둔다(추측 금지). 학생 폰의 알림함이 이 날부터 「결과 나왔는지 확인해 보세요」를 띄운다.';

-- programs 표의 기존 권한(anon select 등)은 칸을 더해도 그대로 따라온다. 새 표가 아니라 grant는 필요 없다.

-- ─────────────────────────────────────────────────────────────
-- 2) 시범 지표: result_passed
-- ─────────────────────────────────────────────────────────────
alter table public.metric_daily drop constraint if exists metric_daily_metric_check;
alter table public.metric_daily add constraint metric_daily_metric_check
  check (metric in ('program_view', 'applied', 'alert_shown', 'alert_opened', 'result_passed'));

alter table public.metric_daily drop constraint if exists metric_daily_program_only_for_program_metrics;
alter table public.metric_daily add constraint metric_daily_program_only_for_program_metrics check (
  (metric in ('program_view', 'applied') and program_id is not null)
  or (metric in ('alert_shown', 'alert_opened', 'result_passed') and program_id is null)
);

-- 20261209의 함수와 같다. 바뀐 곳: 하루 상한 표에 result_passed(300) 추가,
-- result_passed는 소금·가림값에 닿기 전에 날짜별 합계만 올리고 끝냄(학생당 하루 한 번은 폰의 기억으로만).
-- 나머지 넷의 동작은 20261209와 똑같다.
create or replace function public.count_metric(p_metric text, p_program_id text, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_program text := p_program_id;
  v_cap integer;
  v_salt bytea;
  v_h text;
begin
  if p_metric is null or p_user is null then
    return;
  end if;
  if exists (select 1 from public.user_profiles where user_id = p_user and is_internal) then
    return;
  end if;

  v_cap := case p_metric
    when 'program_view' then 1000
    when 'applied' then 300
    when 'alert_shown' then 3000
    when 'alert_opened' then 3000
    when 'result_passed' then 300
    else null
  end;
  if v_cap is null then
    return;
  end if;

  -- 합격 숫자는 사람과도 공고와도 잇지 않는다: 소금·가림값에 닿기 전에 합계만 올리고 끝낸다 (검사 #136 P1).
  -- 하루 상한은 그날 전체 합계 한 줄로만 건다. 동시에 눌러도 그 줄을 차례로 잠그고 다시 보므로 상한을 넘지 않는다.
  if p_metric = 'result_passed' then
    insert into public.metric_daily as m (day, metric, program_id, count)
    values (v_day, p_metric, null, 1)
    on conflict (day, metric, program_id)
    do update set count = m.count + 1
    where m.count < v_cap;
    return;
  end if;

  if v_program is not null and length(v_program) > 120 then
    return;
  end if;
  if p_metric in ('program_view', 'applied') and (
       v_program is null
       or not exists (select 1 from public.programs where id = v_program and status = 'published')) then
    return;
  end if;

  delete from public.metric_seen where day < v_day;
  delete from public.metric_day_salt where day < v_day;

  insert into public.metric_day_salt (day, salt)
  values (v_day, extensions.gen_random_bytes(32))
  on conflict (day) do nothing;
  select salt into v_salt from public.metric_day_salt where day = v_day;

  v_h := encode(
    extensions.hmac(convert_to(p_user::text || '|' || p_metric || '|' || coalesce(v_program, ''), 'UTF8'), v_salt, 'sha256'),
    'hex');
  insert into public.metric_seen (day, h) values (v_day, v_h) on conflict do nothing;
  if not found then
    return; -- 오늘 이미 셌다
  end if;

  if p_metric in ('alert_shown', 'alert_opened') then
    v_program := null; -- 알림 숫자에는 어느 공고인지 남기지 않는다
  end if;

  insert into public.metric_daily as m (day, metric, program_id, count)
  values (v_day, p_metric, v_program, 1)
  on conflict (day, metric, program_id)
  do update set count = m.count + 1
  where m.count < v_cap;
end;
$$;

revoke all on function public.count_metric(text, text, uuid) from public;
revoke execute on function public.count_metric(text, text, uuid) from anon, authenticated;
grant execute on function public.count_metric(text, text, uuid) to service_role;
