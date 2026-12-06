-- 휴대폰 알림(웹 푸시) 받을 곳 — 조각 5, 이슈 #116, 2026.12.06 작성
--
-- ⚠️ 아직 운영에 적용하지 않았다. 로드 OK 후 적용한다.
--    먼저 20261207_alert_inbox.sql(조각 3)이 들어간 뒤, 이 파일 전체를
--    Supabase 대시보드 → SQL Editor에 붙여넣고 Run. 두 번 돌려도 괜찮다.
--
-- 담는 것: 학생이 「내 정보 → 알림 설정」에서 휴대폰 알림을 켠 폰의 "알림 받을 주소".
--   endpoint = 브라우저 회사(구글·애플 등)의 알림 중계 서버 주소. 폰마다 하나.
--   p256dh·auth = 폰이 함께 주는 열쇠. 우리는 내용 없는 빈 알림만 보내서 지금은 안 쓰지만,
--                 표준 구독 정보라 같이 둔다(나중에 지우려면 이 두 칸만 빼면 된다).
--   last_sent_at = 마지막으로 알림을 보낸 시각(하루 한 번 넘게 안 보내는지 확인용).
--   무슨 공고·무슨 알림을 보냈는지는 담지 않는다. 기기 이름·브라우저 이름도 담지 않는다.
-- 넣는 쪽: 서버(/api/push/subscribe)만. 로그인한 본인 확인 뒤 넣는다.
--   같은 폰에서 다른 계정이 켜면 그 폰 줄의 주인이 바뀐다(한 폰 = 한 계정).
-- 누가 읽나: 학생 본인만(RLS). 관리자 화면에는 나오지 않는다. 보내는 서버 작업은 service_role.
-- 언제 지워지나: 학생이 알림을 끄면 바로 · 로그아웃하면 그 폰 줄 · 계정을 지우면 같이(cascade)
--   · 중계 서버가 "이 주소는 없어졌다"(404/410)고 하면 보내는 작업이 지운다.
--
-- 되돌리는 법(로드 OK 후에만): drop table if exists public.push_subscriptions;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);

comment on table public.push_subscriptions is
  '휴대폰 알림 받을 곳(웹 푸시 구독). 본인만 읽고 지울 수 있다. 넣는 건 서버(service_role)만. 알림 내용은 저장하지 않는다.';

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- 권한 (2026.10.30부터 새 표에는 자동으로 안 주므로 여기서 직접 적는다)
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated, service_role;
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

drop policy if exists "본인 알림 받을 곳만 읽기" on public.push_subscriptions;
create policy "본인 알림 받을 곳만 읽기" on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "본인 알림 받을 곳만 지우기" on public.push_subscriptions;
create policy "본인 알림 받을 곳만 지우기" on public.push_subscriptions
  for delete to authenticated using (auth.uid() = user_id);
