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
--      **어느 공고인지도, 누구인지도 남기지 않는다.** 화면은 공고 id를 아예 보내지 않고, 이 함수도
--      공고가 붙어 와도 가림값(metric_seen)을 만들기 **전에** 버린다 — 하루 중복 막기 가림값에도 공고가 없다
--      (검사 #136 P1). 그래서 같은 학생은 하루 한 번만 센다. 「아쉽게 안 됐어요」는 세지 않는다.
--
-- 개인정보 표는 새로 만들지 않는다. 결과(붙었어요/아쉽게 안 됐어요/아직 몰라요)는 학생 폰에만 있다.
--
-- 되돌리는 법:
--   alter table public.programs drop column if exists result_date;
--   그리고 20261209_pilot_metrics.sql의 metric 확인 조건·count_metric 함수를 다시 돌린다
--   (그 전에 metric = 'result_passed' 줄을 지워야 조건이 다시 걸린다 — 지우는 건 병준이 직접).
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
-- result_passed는 가림값을 만들기 전에 공고를 버림(공고 없이 학생당 하루 한 번).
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

  -- 합격 숫자는 공고와 잇지 않는다: 가림값(hmac)을 만들기 전에 공고를 버린다 (검사 #136 P1)
  if p_metric = 'result_passed' then
    v_program := null;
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
    v_program := null; -- 알림 숫자에는 어느 공고인지 남기지 않는다(합격 숫자는 위에서 이미 버림)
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
