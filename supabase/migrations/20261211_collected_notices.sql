-- 공고 자동 수집 → 운영자 검수 대기 (2026.12.10, 기능 지도 G2·K)
--
-- ⚠️ 아직 운영에 적용하지 않았다. 병합·검사 뒤 병준이 적용한다.
--    적용 방법: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여넣고 Run
--    (프로젝트 ssxxqiwlywcgmgkdgmtz). 두 번 돌려도 괜찮게 써뒀다.
--    적용 전에는 관리자 화면의 「자동으로 모은 공고」 칸이 안 보일 뿐 기존 화면은 그대로다.
--    수집기 자체도 환경변수 COLLECTOR_ENABLED=1을 넣기 전에는 돌지 않는다(docs/공고-자동수집.md).
--
-- 새로 만드는 것
--   collected_notices — 공식 기관 목록 페이지에서 모은 공고 한 줄(제목·링크·게시일·접수 기간).
--     · 사람 이름·연락처는 담지 않는다(게시판 작성자 칸도 버린다). 그래도 운영자 검수 전 자료라
--       학생 화면이 읽을 이유가 없으므로 서버(service_role)만 읽고 쓴다.
--     · 같은 출처의 같은 글은 (source, external_id)로 한 번만 들어온다.
--     · 지우지 않는다. 버린 것은 status='discarded'로 남겨 다음 수집 때 다시 안 올라오게 한다.
--
-- 학생에게 보이는 길: 운영자가 「카드로 만들기」를 누르면 programs에 status='pending'인
--   'auto-…' 카드가 생기고, 「게시」를 눌러야 'published'가 된다(선생님 안내문과 같은 흐름).
--
-- 되돌리는 법: docs/공고-자동수집.md 「되돌리기」를 따른다 (먼저 auto-… pending 카드를 rejected로, 그다음 표).
--   update public.programs set status = 'rejected' where id like 'auto-%' and status = 'pending';
--   drop table if exists public.collected_notices;
--   (이미 만든 'auto-…' 카드는 programs에 남는다. 게시 안 한 것은 status='pending'/'rejected'라 학생에게 안 보인다.)

create table if not exists public.collected_notices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source text not null check (char_length(source) <= 40),
  external_id text not null check (char_length(external_id) <= 200),
  title text not null check (char_length(title) <= 300),
  org text not null check (char_length(org) <= 100),
  url text not null check (url like 'https://%' and char_length(url) <= 1000),
  posted_on date,
  period_start date,
  period_end date,
  status text not null default 'new' check (status in ('new', 'drafted', 'published', 'discarded')),
  program_id text references public.programs (id) on delete set null,
  reviewed_at timestamptz,
  unique (source, external_id)
);

comment on table public.collected_notices is
  '공식 기관 목록 페이지에서 자동으로 모은 공고(제목·링크·날짜만). 운영자 검수 전 자료라 서버(service_role)만. 지우지 않고 status로 관리.';

create index if not exists collected_notices_status_idx on public.collected_notices (status, created_at desc);

alter table public.collected_notices enable row level security;
revoke all on public.collected_notices from anon, authenticated;
grant select, insert, update on public.collected_notices to service_role;
