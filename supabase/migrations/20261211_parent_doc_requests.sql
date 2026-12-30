-- 부모님 서류 부탁 링크 (2026-12-10, 화면 1벌 시안 — 로드가 보고 정함)
--
-- 학생이 공고의 서류 체크리스트에서 「부모님께 부탁하기」를 누르면 링크가 하나 생긴다.
-- 학생이 그 링크를 자기 카톡·문자로 부모님께 직접 보낸다 — 씨드온은 아무것도 보내지 않는다.
-- 부모님이 링크를 열고 「다 했어요」를 누르면, 학생 폰의 체크리스트에 반영된다.
--
-- 이 표에 들어가는 것 (사람을 알아볼 수 있는 값은 없다)
--   - 공고 id, 부탁한 서류 키, 부모님이 「다 했어요」를 누른 서류 키
--   - 링크 글자(token)와 학생 폰이 갖는 관리 글자(manage)의 **해시만**. 원래 글자는 저장하지 않는다
--     — 이 표가 새어 나가도 링크를 다시 만들 수 없다
--   - 만든 시각, 끝나는 시각(14일 뒤), 학생이 끈 시각
-- 이 표에 넣지 않는 것: 학생 계정, 부모님 이름·연락처·주민등록번호, 서류 파일, IP.
--   학생 계정을 붙이지 않으니 로그인 안 한 학생도 쓸 수 있고, 운영자도 누가 만든 링크인지 모른다.
--
-- 지우기: purge_parent_doc_requests()가 끝나거나 꺼진 지 1일 지난 줄을 지운다.
--   /api/cron/purge-notices(하루 한 번)가 PARENT_LINK_ENABLED=1일 때 같이 부른다.
--
-- ⚠️ 운영 DB에 아직 적용하지 않았다 (병준 검사 뒤 적용). 적용 전에는 PARENT_LINK_ENABLED를 켜지 않는다.

create table if not exists public.parent_doc_requests (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  manage_hash text not null check (manage_hash ~ '^[0-9a-f]{64}$'),
  program_id text not null references public.programs (id) on delete cascade,
  doc_keys text[] not null check (cardinality(doc_keys) between 1 and 20),
  done_keys text[] not null default '{}' check (cardinality(done_keys) <= 20 and done_keys <@ doc_keys),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  check (expires_at <= created_at + interval '14 days')
);

create index if not exists parent_doc_requests_expires_idx on public.parent_doc_requests (expires_at);

-- 서버 전용 표: 화면(anon·authenticated)은 직접 못 읽는다. 서버가 service_role로만 읽고 쓴다.
alter table public.parent_doc_requests enable row level security;
revoke all on public.parent_doc_requests from anon, authenticated, service_role;
grant select, insert, update, delete on public.parent_doc_requests to service_role;  -- delete: 끝난 링크 지우기

-- 끝나거나 꺼진 지 1일 지난 링크를 지운다. 지운 줄 수를 돌려준다.
create or replace function public.purge_parent_doc_requests()
returns integer
language sql
security definer
set search_path = public
as $$
  with gone as (
    delete from public.parent_doc_requests
    where expires_at < now() - interval '1 day'
       or revoked_at < now() - interval '1 day'
    returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function public.purge_parent_doc_requests() from public, anon, authenticated;
grant execute on function public.purge_parent_doc_requests() to service_role;
