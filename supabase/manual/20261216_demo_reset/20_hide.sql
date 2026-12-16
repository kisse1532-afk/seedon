-- [추천] 사본에 있는 공고만 숨긴다. 저장·신청 기록은 그대로 남는다. 로드 승인 뒤에만 돌린다.
begin;

update public.programs p
set status = 'rejected'
from demo_reset_20261216.programs b
where p.id = b.id and p.status = 'published';

do $$
begin
  if (select count(*) from public.programs p join demo_reset_20261216.programs b on b.id = p.id where p.status = 'rejected') <> 47 then
    raise exception '숨긴 공고가 47건이 아님. 중단';
  end if;
end $$;

commit;
