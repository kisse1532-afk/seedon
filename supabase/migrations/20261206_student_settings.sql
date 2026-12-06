-- 학생 맞춤 설정 (조각 2 학생용, 2026.12.06)
--
-- ⚠️ 아직 운영에 적용하지 않았다. 로드 OK 뒤에 적용한다.
--    적용 방법: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여넣고 Run
--    (프로젝트 ssxxqiwlywcgmgkdgmtz). 두 번 돌려도 괜찮게 써뒀다.
--    적용 전에는 새 화면(/alerts, /alerts/settings)이 "아직 준비 중이에요"라고 말할 뿐,
--    기존 화면은 그대로다.
--
-- 어디서 왔나: PR #103·#105의 20261128_custom_alerts.sql에서 학생 몫만 떼어 냈다.
--   선생님 몫(notices·teachers·notice-files 저장소, needs_recommendation 칸)은
--   이 파일에 없다. 학생 몫은 선생님 몫을 하나도 참조하지 않는다.
--
-- 교육급여 칸 (로드 결정 2026.11.28·12.06): 선택 칸, 기본 꺼짐. 켤 때 따로 동의를 받고
--   DB가 동의 시각을 찍는다. 끄면 값과 동의 시각을 그 자리에서 지운다. 「나에게 맞는 공고」에서
--   교육급여 받는 학생을 먼저 뽑는 공고(programs.edu_benefit_priority)를 위로 올리는 데만 쓴다.
--   다른 이용자·선생님·기관·관리자 화면, 잠금화면·알림·메일 제목 어디에도 드러내지 않는다.
--
-- 원래 파일과 다른 점 (이유는 PR 설명과 work/app-build/slice2-ok-request.md)
--   - 시·군·구(sigungu)를 뺐다. 시·도만으로 목적이 된다(lib/regions.ts의 원칙과 같다).
--   - 학년에 'out'(학교 안 다녀요)을 더했다. 공고 목록(/programs) 거르기에 이미 있는 선택지다.
--   - 본인 설정을 본인이 지울 수 있게 했다(지우기 규칙 하나 추가).
--
-- ⚠️ 이 파일을 적용한 뒤에는 #103의 20261128_custom_alerts.sql을 그대로 돌리지 않는다.
--    같은 표·칸을 다시 만들려 하고(학생 몫 중복), 학년 'out'이 빠진 옛 함수가 남는다.
--    선생님 몫만 남긴 파일(work/app-build/slice1-teacher-migration-draft.sql)로 바꿔 돌린다.
--
-- 되돌리는 법 (그 사이 학생이 저장한 맞춤 설정도 같이 없어진다):
--   drop table if exists public.alert_settings;
--   drop function if exists public.stamp_alert_settings();
--   alter table public.programs
--     drop column if exists target_grades, drop column if exists target_regions,
--     drop column if exists target_interests, drop column if exists who_text,
--     drop column if exists edu_benefit_priority;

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
  add column if not exists who_text text,
  -- 교육급여를 받는 학생을 먼저 뽑는 공고인지. 제도의 성질이지 학생 정보가 아니다.
  -- 카드·목록에 라벨로 보여주지 않는다(절대규칙 1·2). 목록 순서에만 쓴다.
  add column if not exists edu_benefit_priority boolean not null default false;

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
  -- 선택 칸, 기본 꺼짐. 켤 때 따로 동의 — 동의 시각은 DB가 찍는다(아래 함수).
  edu_benefit boolean not null default false,
  edu_benefit_consented_at timestamptz,
  updated_at timestamptz not null default now(),
  check (edu_benefit = (edu_benefit_consented_at is not null))
);

comment on table public.alert_settings is
  '학생 본인의 맞춤 설정(학년·시도·관심 분야, 선택: 교육급여). 본인만 읽고 쓰고 지운다. edu_benefit은 별도 선택 동의 — 목록 순서에만 쓰고 누구에게도 보여주지 않는다. 소득 금액·증명서는 담지 않는다.';

-- 고친 시각과 교육급여 동의 시각은 화면이 보낸 값을 믿지 않고 DB가 찍는다.
-- 끄면 동의 시각을 지우고, 켜져 있던 걸 다시 저장하면 처음 동의한 시각을 지킨다.
create or replace function public.stamp_alert_settings()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if not new.edu_benefit then
    new.edu_benefit_consented_at := null;
  elsif tg_op = 'UPDATE' and old.edu_benefit then
    new.edu_benefit_consented_at := old.edu_benefit_consented_at;
  else
    new.edu_benefit_consented_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.stamp_alert_settings() from public, anon, authenticated;

drop trigger if exists trg_alert_settings_stamp on public.alert_settings;
create trigger trg_alert_settings_stamp
  before insert or update on public.alert_settings
  for each row execute function public.stamp_alert_settings();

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
