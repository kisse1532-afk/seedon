-- 20_hide 또는 30_delete를 되돌린다. 두 번 돌려도 결과가 같다.
begin;

-- 숨긴 것: 원래 상태로
update public.programs p
set status = b.status
from demo_reset_20261216.programs b
where p.id = b.id and p.status = 'rejected';

-- 지운 것: 사본에서 다시 넣는다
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
