-- 휴대폰 알림(웹 푸시) 받을 곳 — 조각 5, 이슈 #116, 2026.12.06 작성 · 2026.12.07 PR #125 검사 반영
--
-- ⚠️ 아직 운영에 적용하지 않았다. 로드 OK 후 적용한다.
--    먼저 20261207_alert_inbox.sql(조각 3)이 들어간 뒤, 이 파일 전체를
--    Supabase 대시보드 → SQL Editor에 붙여넣고 Run. 두 번 돌려도 괜찮다.
--
-- 담는 것: 학생이 「내 정보 → 알림 설정」에서 휴대폰 알림을 켠 폰의 "알림 받을 주소".
--   endpoint = 브라우저 회사(구글·애플 등)의 알림 중계 서버 주소. 폰마다 하나.
--   created_at = 켠 시각. last_sent_at = 마지막으로 알림을 보낸 시각(하루 한 번 넘게 안 보내는 데 씀).
--   구독에 딸려 오는 열쇠 두 개(p256dh·auth)는 담지 않는다 — 빈 알림만 보내서 쓸 일이 없다(최소 수집).
--   무슨 공고·무슨 알림을 보냈는지는 담지 않는다. 기기 이름·브라우저 이름도 담지 않는다.
-- 넣고·읽고·지우는 쪽: **서버만**(service_role). 화면(브라우저)에는 이 표 권한이 아예 없다.
--   켜기 /api/push/subscribe · 상태 /api/push/status · 끄기 /api/push/unsubscribe 가
--   로그인한 본인인지 확인한 뒤 대신 한다. 화면에는 켜짐·꺼짐만 돌려준다(저장된 주소는 안 내보냄).
--   같은 폰에서 다른 계정이 로그인하면 그 폰 줄은 지워지고 폰 구독도 끊긴다(한 폰 = 한 계정).
--   이미 있는 주소의 주인은 바꾸지 않는다 — 다른 계정이 켜면 폰이 새 주소로 다시 구독한다(PR #129 재검사 P1).
-- 언제 지워지나: 학생이 알림을 끄면 바로 · 내 정보에서 로그아웃하면 그 폰 줄 · 그 폰에 다른 계정이 로그인하면
--   · 계정을 지우면 같이(cascade) · 중계 서버가 "이 주소는 없어졌다"(404/410)고 하면 보내는 작업이 지운다.
--
-- 되돌리는 법(로드 OK 후에만): drop table if exists public.push_subscriptions;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);

-- 검사 전 초안으로 표를 만든 적이 있다면 열쇠 두 칸을 없앤다(없으면 아무 일 없음).
alter table public.push_subscriptions drop column if exists p256dh;
alter table public.push_subscriptions drop column if exists auth;

comment on table public.push_subscriptions is
  '휴대폰 알림 받을 곳(웹 푸시 구독 주소). 서버(service_role)만 읽고 쓴다. 화면에는 권한이 없다. 알림 내용은 저장하지 않는다.';

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- 권한 (2026.10.30부터 새 표에는 자동으로 안 주므로 여기서 직접 적는다)
-- 화면(anon·authenticated)에는 하나도 주지 않는다. 본인 줄이라도 브라우저가 직접 읽으면
-- 다른 폰의 주소까지 꺼내 볼 수 있어서다(PR #125 검사 P1). 상태는 서버 API가 켜짐·꺼짐으로만 알려준다.
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated, service_role;
grant select, insert, update, delete on public.push_subscriptions to service_role;

-- 초안에 있던 화면용 정책은 없앤다(권한이 없어 쓰이지도 않지만 헷갈리지 않게).
drop policy if exists "본인 알림 받을 곳만 읽기" on public.push_subscriptions;
drop policy if exists "본인 알림 받을 곳만 지우기" on public.push_subscriptions;
