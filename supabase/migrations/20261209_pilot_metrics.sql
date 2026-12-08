-- 2026.12.07 — 조각 6: 시범 지표 (이름 없이 숫자만) · 이슈 #117
-- ⚠️ 로드 OK 전에는 운영 DB에 적용하지 않는다.
--
-- 되돌리는 법 (그동안 쌓인 숫자도 같이 없어진다):
--   drop function if exists public.count_metric(text, text, uuid);
--   drop table if exists public.metric_seen;
--   drop table if exists public.metric_day_salt;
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
-- 이 표에서 나올 수가 없다. **로그인한 학생만** 센다(로드 결정 2026.12.07). 같은 학생·같은 공고를
-- 하루 한 번만 세는 건 아래 1-2)의 가림값이 한다(계정 id는 저장하지 않음).
--
--   metric        program_view   공고 상세를 열어 봄 (같은 학생·같은 공고는 하루 한 번)
--                 applied        「신청했어요」를 누름 (같은 학생·같은 공고는 하루 한 번)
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

-- ─────────────────────────────────────────────────────────────
-- 1-2) 하루 중복 막기 (로드 결정 2026.12.07: 로그인한 학생만, 같은 학생·같은 공고는 하루 한 번)
-- ─────────────────────────────────────────────────────────────
-- 계정 id는 어느 표에도 저장하지 않는다. 대신
--   · metric_day_salt: 그날 하루만 쓰는 무작위 비밀 글자(소금) 한 줄. 날이 바뀌면 지운다.
--   · metric_seen: hmac(계정 id · 무엇 · 공고, 그날 소금)으로 만든 가림값. 「오늘 이미 셌다」만 안다.
--     날이 바뀌면 지운다. 소금이 지워진 뒤에는 이 값을 계정과 다시 이을 방법이 없다
--     (같은 계정이라도 날마다 다른 값이 나와서 날짜끼리 이을 수도 없다).
-- 두 표 모두 화면(anon·authenticated)과 서버 키(service_role)가 직접 읽지 못한다. 아래 함수만 쓴다.
create table if not exists public.metric_day_salt (
  day date primary key,
  salt bytea not null
);
create table if not exists public.metric_seen (
  day date not null,
  h text not null,
  primary key (day, h)
);
comment on table public.metric_day_salt is '시범 지표 하루 중복 막기용 그날의 무작위 소금. 날이 바뀌면 count_metric이 지운다. 아무에게도 권한 없음.';
comment on table public.metric_seen is '시범 지표 「오늘 이미 셌다」 가림값(hmac). 계정 id 아님. 날이 바뀌면 count_metric이 지운다.';
alter table public.metric_day_salt enable row level security;
alter table public.metric_seen enable row level security;
revoke all on public.metric_day_salt from public, anon, authenticated, service_role;
revoke all on public.metric_seen from public, anon, authenticated, service_role;

-- +1 하는 유일한 길 (로드 결정 2026.12.07 반영).
--   브라우저(로그인한 학생) → 씨드온 서버(app/api/metric: 로그인 확인·모양 검사·호출 제한) → 이 함수.
--   이 함수는 **서버 키(service_role)로만** 부를 수 있다. 공개 키·로그인 학생이 직접 부르는 길은 닫는다.
-- 안에서 하는 것:
--   · 계정이 없으면(로그인 안 함) 안 센다. 운영자 계정(user_profiles.is_internal)도 안 센다
--   · 허용된 이름 넷이 아니면 버린다
--   · 공고 숫자는 게시 중인 실제 공고 id만. 알림 숫자는 공고를 중복 막기에만 쓰고 표에는 null로 남긴다
--   · 같은 학생·같은 무엇·같은 공고는 하루 한 번(위 가림값). 계정 id는 저장하지 않는다
--   · 한 번 부르면 언제나 +1, 하루 상한에 닿으면 더 올리지 않는다(lib/metrics.ts DAILY_CAP과 같은 값)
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
    else null
  end;
  if v_cap is null then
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

  -- 지난날의 소금·가림값은 지운다(그날이 끝나면 계정과 이을 길이 없어진다)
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
