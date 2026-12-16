-- 공고와 연결된 기록을 바깥에서 못 보는 스키마에 복사한다. 원래 표는 바꾸지 않는다.
-- 두 번 돌리면 「이미 있음」 오류로 멈춘다 (첫 사본을 덮어쓰지 않으려고 일부러 그렇게 뒀다).
begin;

create schema demo_reset_20261216;
revoke all on schema demo_reset_20261216 from public, anon, authenticated;

create table demo_reset_20261216.programs as
  select * from public.programs where status = 'published';

-- 공고를 가리키는 표마다, 이 47건에 연결된 기록만 복사한다 (표 이름: link_<원래 이름>)
do $$
declare fk record;
begin
  -- 열 두 개 이상으로 공고를 가리키는 연결(복합 외래키)은 이 키트가 다루지 못한다. 하나라도 있으면 바로 멈춘다
  if exists (
    select 1 from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass and array_length(c.conkey, 1) > 1
  ) then
    raise exception '복합 외래키가 있음. 00_check.sql을 보고 키트를 먼저 고쳐야 함. 중단';
  end if;
  if (select count(*) from demo_reset_20261216.programs) <> 47 then
    raise exception '게시 중인 공고가 47건이 아님. 중단';
  end if;
  for fk in
    select cl.relname as tbl, a.attname as col
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.programs'::regclass
  loop
    execute format(
      'create table demo_reset_20261216.%I as select t.* from public.%I t join demo_reset_20261216.programs b on b.id = t.%I',
      'link_' || fk.tbl, fk.tbl, fk.col);
  end loop;
end $$;

revoke all on all tables in schema demo_reset_20261216 from public, anon, authenticated;

commit;
