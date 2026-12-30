-- 시범 흐름: 선생님 요청 · 신청 뒤 기록 합계 · 교육급여 칸 잠금 · 공공데이터 초안 (2026.12.16 초안)
--
-- ⚠️ 운영에 적용하지 않았다. 검사·대표 확인 뒤 사람이 적용한다.
--    적용 전에는 화면이 「시연 모드」로 돈다(DB를 읽지도 쓰지도 않음).
-- 켜는 순서
--   ① 먼저 적용돼 있어야 하는 파일: 20261206_student_settings, 20261209_pilot_metrics,
--      20261210_teacher_notices, 20261211_collected_notices
--   ② 이 파일을 SQL Editor에서 Run (두 번 돌려도 괜찮다)
--   ③ Vercel 환경변수 PILOT_LIVE=1, SENSITIVE_FIELD_KEY=(32바이트 base64) 저장 → 재배포
--   ④ 학교마다 초대 코드 만들기(코드는 이때 한 번만 보인다):
--        select public.create_school_invite('학교 A', 30, 20);   -- 30일, 최대 20명
--
-- 되돌리는 법 (그동안의 요청·합계·선생님 자리도 같이 없어진다):
--   먼저 환경변수 PILOT_LIVE를 지우고 재배포한 다음
--   drop function if exists public.create_school_invite(text, integer, integer),
--     public.join_school(text, text, text, text, integer), public.count_outcome(text, text, uuid),
--     public.claim_pilot_ai_slot(text, integer), public.purge_pilot_flow();
--   alter table public.notices drop column if exists school_teacher_id;
--   drop table if exists public.teacher_requests, public.school_teachers, public.school_invites,
--     public.outcome_daily, public.pilot_ai_usage;
--   alter table public.collected_notices drop column if exists plain_draft;
--   alter table public.alert_settings drop column if exists edu_benefit_enc;  -- 잠가 둔 선택도 사라진다

-- ── 1. 교육급여 칸 잠금 ─────────────────────────────────────────────
-- 값은 서버(lib/field-crypto.ts)가 AES-256-GCM으로 잠근 글자만 들어온다. 열쇠는 DB에 없다.
-- 끄면 「꺼짐」을 잠근 글자로 덮어써서, 켰던 사실과 켠 시각이 남지 않는다.
alter table public.alert_settings
  add column if not exists edu_benefit_enc text check (edu_benefit_enc is null or char_length(edu_benefit_enc) <= 300);
comment on column public.alert_settings.edu_benefit_enc is
  '본인이 고른 교육급여 칸(잠근 글자). 서버만 열 수 있다. 다른 이용자·선생님·기관·보고서에 쓰지 않는다.';
grant select, insert, update on public.alert_settings to service_role;

-- ── 2. 학교 초대 코드 ───────────────────────────────────────────────
-- 학교 이름은 적지 않는다(pilot_schools의 별칭). 코드는 해시만 둔다.
create table if not exists public.school_invites (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.pilot_schools (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  max_uses integer not null check (max_uses between 1 and 200),
  used_count integer not null default 0 check (used_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.school_invites is '학교 초대 코드(해시). 기간·횟수가 정해져 있고 revoked_at으로 끈다. 서버만.';

-- ── 3. 선생님 자리 ──────────────────────────────────────────────────
-- 이름·연락처는 받지 않는다. 역할은 화면 구분일 뿐 다른 선생님 요청을 여는 근거가 아니다.
create table if not exists public.school_teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.pilot_schools (id) on delete cascade,
  role text not null check (role in ('homeroom', 'wee', 'welfare', 'career', 'other')),
  teacher_no text not null unique check (teacher_no ~ '^[A-Z0-9-]{4,24}$'),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
comment on table public.school_teachers is
  '초대 코드로 만든 선생님 자리. token_hash(그 브라우저 열쇠의 해시)로만 열린다. 학생은 teacher_no를 선생님에게 직접 받아 적는다.';

-- ── 4. 학생이 직접 누른 요청 ────────────────────────────────────────
-- 교육급여 칸·학년·지역·다른 신청은 넣을 칸이 없다.
create table if not exists public.teacher_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users (id) on delete cascade,
  teacher_id uuid not null references public.school_teachers (id) on delete cascade,
  program_id text not null references public.programs (id) on delete cascade,
  name_tag text not null check (char_length(name_tag) between 1 and 12),
  kinds text[] not null check (cardinality(kinds) between 1 and 3 and kinds <@ array['ask', 'recommend', 'school-doc']::text[]),
  status text not null default 'new' check (status in ('new', 'doing', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, teacher_id, program_id)
);
comment on table public.teacher_requests is
  '학생이 「선생님께 요청하기」를 눌러 고른 선생님 한 명에게만 보이는 요청. 90일 뒤 지운다. 서버만.';
create index if not exists teacher_requests_teacher_idx on public.teacher_requests (teacher_id, created_at desc);

-- ── 5. 신청 뒤 기록 합계 ────────────────────────────────────────────
-- 날짜·종류·횟수만. 계정·공고는 남기지 않는다.
create table if not exists public.outcome_daily (
  day date not null,
  kind text not null check (kind in (
    'not_yet_docs', 'not_yet_parent', 'not_yet_time', 'not_yet_unsure', 'not_yet_other', 'result_passed', 'result_missed')),
  count integer not null default 0 check (count >= 0),
  primary key (day, kind)
);
comment on table public.outcome_daily is '「아직 못 했어요」 이유와 결과의 하루 합계. 누가·어느 공고인지는 없다. 보고서는 5 미만을 가린다.';

-- ── 6. AI 하루 횟수 (학생 도우미·추천서 초안) ───────────────────────
create table if not exists public.pilot_ai_usage (
  day date not null,
  kind text not null check (kind in ('ask', 'letter')),
  used integer not null default 0 check (used >= 0),
  primary key (day, kind)
);

-- ── 7. 기존 표에 칸 더하기 ──────────────────────────────────────────
alter table public.notices
  add column if not exists school_teacher_id uuid references public.school_teachers (id) on delete set null;
alter table public.collected_notices
  add column if not exists plain_draft jsonb;
comment on column public.collected_notices.plain_draft is '공공데이터에서 옮긴 초안 재료(요약·대상·방법 원문). 운영자가 고치기 전에는 학생에게 안 보인다.';

-- ── 권한: 새 표는 전부 서버(service_role)만 (CLAUDE.md 「새 표를 만들 때」) ──
do $$
declare t text;
begin
  foreach t in array array['school_invites', 'school_teachers', 'teacher_requests', 'outcome_daily', 'pilot_ai_usage'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- ── 함수 ────────────────────────────────────────────────────────────

-- 학교 초대 코드 만들기. 돌려주는 글자가 코드다(DB에는 해시만 남아 다시 볼 수 없다).
create or replace function public.create_school_invite(p_alias text, p_days integer, p_max integer)
returns text language plpgsql security definer set search_path = '' as $$
declare v_school uuid; v_code text;
begin
  insert into public.pilot_schools (alias) values (p_alias) on conflict (alias) do nothing;
  select id into v_school from public.pilot_schools where alias = p_alias;
  -- 새 코드를 만들면 그 학교의 예전 코드는 닫는다(이미 들어온 선생님 자리는 그대로)
  update public.school_invites set revoked_at = now() where school_id = v_school and revoked_at is null;
  v_code := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  insert into public.school_invites (school_id, code_hash, expires_at, max_uses)
  values (v_school, encode(extensions.digest(v_code, 'sha256'), 'hex'), now() + make_interval(days => p_days), p_max);
  return v_code;
end $$;

-- 코드로 들어오기: 횟수 세기와 자리 만들기를 한 번에. 코드가 안 맞으면 null.
create or replace function public.join_school(
  p_code_hash text, p_role text, p_teacher_no text, p_token_hash text, p_days integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_school uuid; v_id uuid;
begin
  update public.school_invites set used_count = used_count + 1
   where code_hash = p_code_hash and revoked_at is null and expires_at > now() and used_count < max_uses
  returning school_id into v_school;
  if v_school is null then return null; end if;
  insert into public.school_teachers (school_id, role, teacher_no, token_hash, expires_at)
  values (v_school, p_role, p_teacher_no, p_token_hash, now() + make_interval(days => p_days))
  returning id into v_id;
  return v_id;
end $$;

-- 합계 +1. count_metric과 같은 방식(그날만 쓰는 소금)으로 같은 학생·같은 공고·같은 종류는 하루 한 번.
create or replace function public.count_outcome(p_kind text, p_program_id text, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date; v_salt bytea; v_h text;
begin
  if p_user is null or p_kind is null or p_kind not in (
    'not_yet_docs', 'not_yet_parent', 'not_yet_time', 'not_yet_unsure', 'not_yet_other', 'result_passed', 'result_missed') then
    return;
  end if;
  if exists (select 1 from public.user_profiles where user_id = p_user and is_internal) then return; end if;
  if not exists (select 1 from public.programs where id = p_program_id and status = 'published') then return; end if;

  delete from public.metric_seen where day < v_day;
  delete from public.metric_day_salt where day < v_day;
  insert into public.metric_day_salt (day, salt) values (v_day, extensions.gen_random_bytes(32)) on conflict (day) do nothing;
  select salt into v_salt from public.metric_day_salt where day = v_day;
  v_h := encode(extensions.hmac(convert_to(p_user::text || '|' || p_kind || '|' || p_program_id, 'UTF8'), v_salt, 'sha256'), 'hex');
  insert into public.metric_seen (day, h) values (v_day, v_h) on conflict do nothing;
  if not found then return; end if;

  insert into public.outcome_daily as o (day, kind, count) values (v_day, p_kind, 1)
  on conflict (day, kind) do update set count = o.count + 1 where o.count < 300;
end $$;

create or replace function public.claim_pilot_ai_slot(p_kind text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare claimed integer;
begin
  insert into public.pilot_ai_usage as u (day, kind, used)
  values ((now() at time zone 'Asia/Seoul')::date, p_kind, 1)
  on conflict (day, kind) do update set used = u.used + 1 where u.used < p_limit
  returning u.used into claimed;
  return claimed is not null;
end $$;

-- 하루 한 번 정리: 90일 지난 요청, 기한이 끝난 선생님 자리
create or replace function public.purge_pilot_flow()
returns void language sql security definer set search_path = '' as $$
  delete from public.teacher_requests where created_at < now() - interval '90 days';
  delete from public.school_teachers where expires_at < now();
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_school_invite(text, integer, integer)', 'join_school(text, text, text, text, integer)',
    'count_outcome(text, text, uuid)', 'claim_pilot_ai_slot(text, integer)', 'purge_pilot_flow()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
