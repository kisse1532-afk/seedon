-- [선택 · 따로 한 번 더 승인] 사본에 있고 이미 숨긴 공고만 지운다.
-- 연결된 기록이 같이 지워질 수 있다. 00_check.sql의 on_delete를 먼저 본다.
begin;

do $$
declare fk record; live bigint; saved bigint;
begin
  -- 열 두 개 이상으로 공고를 가리키는 연결(복합 외래키)은 이 키트가 다루지 못한다. 하나라도 있으면 바로 멈춘다
  if exists (
    select 1 from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass and array_length(c.conkey, 1) > 1
  ) then
    raise exception '복합 외래키가 있음. 00_check.sql을 보고 키트를 먼저 고쳐야 함. 중단';
  end if;
  if (select count(*) from public.programs p join demo_reset_20261216.programs b on b.id = p.id where p.status = 'rejected') <> 47 then
    raise exception '먼저 20_hide.sql로 47건을 숨겨야 함. 중단';
  end if;
  -- 사본을 만든 뒤 새로 생긴 기록이 있으면 되돌릴 수 없으므로 멈춘다
  for fk in
    select cl.relname as tbl, a.attname as col
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass
  loop
    execute format('select count(*) from public.%I t join demo_reset_20261216.programs b on b.id = t.%I', fk.tbl, fk.col) into live;
    execute format('select count(*) from demo_reset_20261216.%I', 'link_' || fk.tbl) into saved;
    if live <> saved then
      raise exception '% 기록이 사본(%)과 다름(%). 사본을 다시 만들어야 함. 중단', fk.tbl, saved, live;
    end if;
  end loop;
end $$;

delete from public.programs p
using demo_reset_20261216.programs b
where p.id = b.id and p.status = 'rejected';

commit;
