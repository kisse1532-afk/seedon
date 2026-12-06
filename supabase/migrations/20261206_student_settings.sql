-- 학생 맞춤 설정 (조각 2 학생용, 2026.12.06)
--
-- ⚠️ 아직 운영에 적용하지 않았다. 로드 OK 뒤에 적용한다.
--    적용 방법: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여넣고 Run
--    (프로젝트 ssxxqiwlywcgmgkdgmtz). 두 번 돌려도 괜찮게 써뒀다.
--    적용 전에는 새 화면(/alerts, /alerts/settings)이 "아직 준비 중이에요"라고 말할 뿐,
--    기존 화면은 그대로다.
--
-- 어디서 왔나: PR #103·#105의 20261128_custom_alerts.sql에서 학생 몫만 떼어 냈다.
--   선생님 몫(notices·teachers·notice-files 저장소, edu_benefit_priority·needs_recommendation 칸)은
--   이 파일에 없다. 학생 몫은 선생님 몫을 하나도 참조하지 않는다.
--
-- 원래 파일과 다른 점 (이유는 PR 설명과 work/app-build/slice2-ok-request.md)
--   - 교육급여 칸(edu_benefit, edu_benefit_consented_at)과 그 동의 시각 함수를 뺐다.
--     지금은 교육급여 학생을 먼저 뽑는 공고 표시가 하나도 없어 켜도 달라지는 게 없다.
--     쓰임이 없는 걸 먼저 모으지 않는다. 쓰일 때 따로 추가한다.
--   - 시·군·구(sigungu)를 뺐다. 시·도만으로 목적이 된다(lib/regions.ts의 원칙과 같다).
--   - 학년에 'out'(학교 안 다녀요)을 더했다. 공고 목록(/programs) 거르기에 이미 있는 선택지다.
--   - 본인 설정을 본인이 지울 수 있게 했다(지우기 규칙 하나 추가).
--
-- ⚠️ 이 파일을 적용한 뒤에는 #103의 20261128_custom_alerts.sql을 그대로 돌리면 안 된다.
--    그 파일의 alert_settings 함수가 이 표에 없는 교육급여 칸을 찾아 저장이 깨진다.
--    선생님 몫만 남긴 파일로 바꾼 뒤 돌린다.
--
-- 되돌리는 법 (그 사이 학생이 저장한 맞춤 설정도 같이 없어진다):
--   drop table if exists public.alert_settings;
--   drop function if exists public.touch_alert_settings();
--   alter table public.programs
--     drop column if exists target_grades, drop column if exists target_regions,
--     drop column if exists target_interests, drop column if exists who_text;

-- ── 1. 공고의 대상 칸 ───────────────────────────────────────────────
-- 비어 있으면(null) "모른다"는 뜻이다. 그때 화면은 공고 글을 읽어 짐작하고,
-- 짐작도 안 되면 보여준다(lib/program-filter.ts — 모르면 보여준다).
alter table public.programs
  -- 'm1'~'m3' 중1~중3, 'h1'~'h3' 고1~고3, 'out' 학교 안 다니는 청소년
  add column if not exists target_grades text[]
    check (target_grades is null or (
      cardinality(target_grades) > 0
      and target_grades <@ array['m1','m2','m3','h1','h2','h3','out']::text[]
    )),
  -- 비어 있으면 전국. 한 칸은 '경기' 또는 '경기 수원시' 모양(시·도가 앞).
  add column if not exists target_regions text[],
  -- 비어 있으면 공고의 category를 관심 분야로 본다.
  add column if not exists target_interests text[]
    check (target_interests is null or target_interests <@
      array['education','counseling','housing','living','career','culture','contest']::text[]),
  -- "누가 신청할 수 있나"를 쉬운 말로. 상세 화면 「신청 전 안내」에 기본 접힌 채로 나온다.
  add column if not exists who_text text;

-- programs 표는 이미 공개 읽기 권한이 있다(새 칸도 같이 읽힌다). 쓰기는 20261128_lock_public_writes.sql대로 서버만.

-- ── 2. 학생 맞춤 설정 ───────────────────────────────────────────────
-- 본인만 읽고 쓰고 지운다. 선생님·기관·관리자 화면 어디에도 한 명씩 보여주지 않는다.
-- 계정을 지우면 같이 지워진다(on delete cascade).
create table if not exists public.alert_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  grade text check (grade is null or grade in ('m1','m2','m3','h1','h2','h3','out')),
  sido text check (sido is null or sido in (
    '서울','경기','인천','부산','대구','광주','대전','울산','세종',
    '강원','충북','충남','전북','전남','경북','경남','제주'
  )),
  interests text[] not null default '{}'
    check (interests <@
      array['education','counseling','housing','living','career','culture','contest']::text[]),
  updated_at timestamptz not null default now()
);

comment on table public.alert_settings is
  '학생 본인의 맞춤 설정(학년·시도·관심 분야). 본인만 읽고 쓰고 지운다. 소득·지원 받는 여부는 담지 않는다.';

-- 고친 시각은 화면이 보낸 값을 믿지 않고 DB가 찍는다.
create or replace function public.touch_alert_settings()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.touch_alert_settings() from public, anon, authenticated;

drop trigger if exists trg_alert_settings_touch on public.alert_settings;
create trigger trg_alert_settings_touch
  before insert or update on public.alert_settings
  for each row execute function public.touch_alert_settings();

-- 2026.10.30부터 새 표는 권한이 자동으로 안 붙는다(CLAUDE.md). 여기서 직접 준다.
-- 로그인 안 한 방문자(anon)에게는 아무 권한도 주지 않는다.
alter table public.alert_settings enable row level security;
revoke all on public.alert_settings from anon, authenticated;
grant select, insert, update, delete on public.alert_settings to authenticated;

drop policy if exists "본인 설정만 읽기" on public.alert_settings;
create policy "본인 설정만 읽기" on public.alert_settings
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "본인 설정만 만들기" on public.alert_settings;
create policy "본인 설정만 만들기" on public.alert_settings
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "본인 설정만 고치기" on public.alert_settings;
create policy "본인 설정만 고치기" on public.alert_settings
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "본인 설정만 지우기" on public.alert_settings;
create policy "본인 설정만 지우기" on public.alert_settings
  for delete to authenticated using (auth.uid() = user_id);
