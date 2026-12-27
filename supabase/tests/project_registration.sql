-- Run with execute_sql; every fixture is rolled back.
begin;
select set_config('request.jwt.claims',(select jsonb_build_object('sub',u.id,'session_id',s.id,'amr',jsonb_build_array(jsonb_build_object('method','oauth')))::text from auth.users u join auth.sessions s on s.user_id=u.id where lower(u.email)='csyoo22@gmail.com' and (s.not_after is null or s.not_after>now()) order by s.created_at desc limit 1),true);
set local role authenticated;
do $$
declare first jsonb; again jsonb; fresh jsonb; test_title text:='QA rollback '||gen_random_uuid(); v_project_id uuid; doc_id uuid:=gen_random_uuid();
begin
 first:=public.create_work_project(test_title,null,null);again:=public.create_work_project('  '||test_title||'  ',null,null);v_project_id:=(first->>'id')::uuid;
 if first->>'id'<>again->>'id' then raise exception 'DEDUP_FAILED';end if;
 if (select count(*) from public.work_tasks where work_tasks.project_id=v_project_id)<>8 then raise exception 'TASKS_DUPLICATED';end if;
 insert into public.work_documents(id,project_id,name,file_path,file_size) values(doc_id,v_project_id,'QA.pdf',auth.uid()::text||'/'||doc_id::text||'/QA.pdf',1);
 begin perform public.delete_work_project(v_project_id,99999);raise exception 'STALE_DELETE_ACCEPTED';exception when raise_exception then if sqlerrm='STALE_DELETE_ACCEPTED' then raise;end if;end;
 perform public.delete_work_project(v_project_id,(first->>'version')::integer);
 if not exists(select 1 from public.work_projects where id=v_project_id and deleted_at is not null) then raise exception 'DELETE_FAILED';end if;
 if not exists(select 1 from public.work_documents where id=doc_id) or (select count(*) from public.work_tasks where work_tasks.project_id=v_project_id)<>8 then raise exception 'RECORDS_LOST';end if;
 fresh:=public.create_work_project(test_title,null,null);if fresh->>'id'=first->>'id' then raise exception 'REREGISTRATION_FAILED';end if;
end $$;
select 'PASS: duplicate registration, 8 tasks, version conflict, removal, document preservation, re-registration' as result;
rollback;
