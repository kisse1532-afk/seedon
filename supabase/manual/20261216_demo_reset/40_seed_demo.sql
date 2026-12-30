-- [비추천 · 선택] 시연용 가상 제도 1건을 「숨긴 상태(pending)」로만 넣는다.
-- /demo는 DB를 읽지 않으므로 시연에는 필요 없다. 게시(published)로 바꾸는 것은 따로 승인받는다.
-- 링크와 전화번호는 일부러 넣지 않는다 — 실제로 있는 곳처럼 보이면 안 된다.
begin;

insert into public.programs (id, title, org, description, category, tags, link, org_type, apply_method, status, review_note)
values (
  'demo-v2-career',
  '[시연용 가상 제도] 2026 청소년 진로·자격증 도약 바우처 지원사업',
  '미래청소년진로진흥원 (가상 기관)',
  '시연하려고 만든 가상 제도예요. 실제로 신청할 수 없어요.',
  'career',
  '{}',
  '',
  'public',
  '시연용이라 신청할 수 없어요. 실제 지원은 공고 목록에서 찾아보세요.',
  'pending',
  '시연용 가상 자료. 게시 금지 (2026-12-16)'
)
on conflict (id) do nothing;

commit;
-- 되돌리기: delete from public.programs where id = 'demo-v2-career';
