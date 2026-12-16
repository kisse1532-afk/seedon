-- 읽기만 한다. 아무것도 바꾸지 않는다.

-- 1) 상태별 건수. published가 47이어야 다음으로 간다
select status, count(*) from public.programs group by status order by status;

-- 2) 공고를 가리키는 표와, 공고를 지우면 그 기록이 어떻게 되는지
--    c = 같이 지워짐 · n = 연결만 끊김 · a/r = 지울 수 없음
select conrelid::regclass as child_table, conname, confdeltype as on_delete, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f' and confrelid = 'public.programs'::regclass
order by 1;
