-- 읽기만 한다. 아무것도 바꾸지 않는다.

-- 1) 상태별 건수. published가 47이어야 다음으로 간다
select status, count(*) from public.programs group by status order by status;

-- 2) 공고를 가리키는 표와, 공고를 지우면 그 기록이 어떻게 되는지
--    on_delete: c = 같이 지워짐 · n = 연결만 끊김 · a/r = 지울 수 없음
--    is_composite: 열 두 개 이상으로 이어진 연결(복합 외래키)인지. true가 하나라도 있으면 멈춘다 (10·30·90도 스스로 멈춘다)
select conrelid::regclass as child_table, conname, confdeltype as on_delete,
  array_length(conkey, 1) > 1 as is_composite, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f' and confrelid = 'public.programs'::regclass
order by 1;
