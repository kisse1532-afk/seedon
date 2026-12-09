-- 선생님이 올린 공개 모집 안내문 → 쉬운 안내 초안 → 운영자 확인 → 게시 (조각 1, 2026.12.09)
--
-- ⚠️ 아직 운영에 적용하지 않았다. 병합·검사 뒤 병준이 적용한다.
--    적용 방법: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여넣고 Run
--    (프로젝트 ssxxqiwlywcgmgkdgmtz). 두 번 돌려도 괜찮게 써뒀다.
--    적용 전에는 /notices가 "아직 준비 중"으로 실패할 뿐 기존 화면은 그대로다.
--
-- 먼저 적용돼 있어야 하는 것: 20261206_student_settings.sql
--   (programs의 target_grades·target_regions·target_interests·who_text·edu_benefit_priority 칸)
--   이 파일은 학생 몫(alert_settings)을 다시 만들지 않는다. 선생님 몫만 있다.
--
-- 새로 만드는 것
--   1. programs.needs_recommendation — 어른의 추천이 있어야 하는 공고인지
--   2. notices  — 올린 안내문 원문(글·PDF 경로)과 초안. 서버(service_role)만 읽고 쓴다.
--   3. teachers — 운영자가 초대한 선생님 계정. 서버(service_role)만.
--   4. 저장소 notice-files — 올린 PDF·사진. 비공개(정책 없음 → 서버만).
--
-- 원본 30일 삭제: notices.source_purged_at 칸 + /api/cron/purge-notices (docs/맞춤알림-원문삭제.md).
--   서버 작업을 켜기 전에는 아무것도 지워지지 않는다.
--
-- 되돌리는 법 (올린 안내문 기록도 같이 없어진다. 이미 게시된 카드는 programs에 남는다):
--   drop table if exists public.notices, public.teachers;
--   delete from storage.objects where bucket_id = 'notice-files';
--   delete from storage.buckets where id = 'notice-files';
--   alter table public.programs drop column if exists needs_recommendation;

-- ── 1. 어른의 추천이 필요한 공고 ───────────────────────────────────
alter table public.programs
  add column if not exists needs_recommendation boolean not null default false;

-- ── 2. 올린 안내문 ─────────────────────────────────────────────────
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 선생님이면 그 계정. 운영자(비밀번호 로그인)는 계정이 없어 비어 있다.
  created_by uuid references auth.users (id) on delete set null,
  uploader_role text not null check (uploader_role in ('operator', 'teacher')),
  source_text text check (source_text is null or char_length(source_text) <= 30000),
  file_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  -- 사람이 고치던 초안 / 보낸 순간의 내용
  draft jsonb,
  program_id text references public.programs (id) on delete set null,
  published_at timestamptz,
  -- 원문 글·초안·PDF를 비운 시각 (30일 삭제)
  source_purged_at timestamptz
);

comment on table public.notices is
  '선생님·운영자가 올린 공개 모집 안내문 원문과 초안. 선생님 이름·연락처가 섞일 수 있어 서버(service_role)만 읽고 쓴다. 30일 뒤 원문을 비운다.';
comment on column public.notices.source_purged_at is
  '원문 글·초안·PDF를 비운 시각. 게시한 것은 게시 후 30일, 게시 안 한 것은 올린 후 30일.';

create index if not exists notices_created_at_idx on public.notices (created_at desc);

alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
grant select, insert, update on public.notices to service_role;

-- ── 3. 초대받은 선생님 ─────────────────────────────────────────────
-- user_profiles.role = 'adult'는 본인이 고르는 값이라 권한 근거가 못 된다.
-- 운영자가 초대한 계정만 여기 들어온다. 초대를 거둘 땐 지우지 않고 revoked_at을 채운다.
create table if not exists public.teachers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  login_id text not null,
  invited_at timestamptz not null default now(),
  revoked_at timestamptz
);

comment on table public.teachers is
  '운영자가 초대한 선생님 계정. 안내문을 올려 운영자 확인을 거쳐 카드로 만들 수 있다. 서버(service_role)만.';

alter table public.teachers enable row level security;
revoke all on public.teachers from anon, authenticated;
grant select, insert, update on public.teachers to service_role;

-- ── 4. 올린 PDF·사진 보관함 ─────────────────────────────────────────────
-- 비공개. 정책을 만들지 않으므로 서버(service_role)만 넣고 꺼낸다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notice-files', 'notice-files', false, 4194304, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set allowed_mime_types = excluded.allowed_mime_types;
