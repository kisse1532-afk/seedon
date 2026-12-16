-- 20_hide 또는 30_delete를 되돌린다. 두 번 돌려도 결과가 같다.
begin;

do $$
begin
  -- 열 두 개 이상으로 공고를 가리키는 연결(복합 외래키)은 이 키트가 다루지 못한다. 하나라도 있으면 바로 멈춘다
  if exists (
    select 1 from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass and array_length(c.conkey, 1) > 1
  ) then
    raise exception '복합 외래키가 있음. 00_check.sql을 보고 키트를 먼저 고쳐야 함. 중단';
  end if;
end $$;

-- 숨긴 것: 원래 상태로
update public.programs p
set status = b.status
from demo_reset_20261216.programs b
where p.id = b.id and p.status = 'rejected';

-- 지운 것: 사본에서 다시 넣는다.
-- on conflict (id) do nothing = 「삭제된 행 복구」 전용이다. 지워져서 없는 공고만 다시 넣고,
-- 아직 있는 공고는 건드리지 않는다 (사본을 만든 뒤 고친 내용도 사본으로 덮어쓰지 않는다)
insert into public.programs
select b.* from demo_reset_20261216.programs b
on conflict (id) do nothing;

-- 같이 지워진 기록을 다시 넣고, 끊긴 연결을 다시 잇는다 (이 표들은 모두 id 열이 있어야 한다)
do $$
declare fk record;
begin
  for fk in
    select cl.relname as tbl, a.attname as col
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass
  loop
    execute format('insert into public.%I overriding system value select * from demo_reset_20261216.%I on conflict do nothing', fk.tbl, 'link_' || fk.tbl);
    execute format('update public.%I t set %I = b.%I from demo_reset_20261216.%I b where t.id = b.id and t.%I is null',
      fk.tbl, fk.col, fk.col, 'link_' || fk.tbl, fk.col);
  end loop;
  if (select count(*) from public.programs p join demo_reset_20261216.programs b on b.id = p.id where p.status = 'published') <> 47 then
    raise exception '되돌린 공고가 47건이 아님. 중단';
  end if;
end $$;

commit;
