-- Synthetic Google identities only; all fixtures roll back.
begin;
do $$declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();begin
 perform set_config('withbiz.wa',a::text,true);perform set_config('withbiz.wb',b::text,true);
 insert into auth.users(id,email,email_confirmed_at) values(a,'withbiz-work-a-fixture@gmail.com',now()),(b,'withbiz-work-b-fixture@gmail.com',now());
 insert into auth.identities(user_id,provider_id,provider,identity_data) values(a,a::text,'google','{"email":"withbiz-work-a-fixture@gmail.com","email_verified":true}'),(b,b::text,'google','{"email":"withbiz-work-b-fixture@gmail.com","email_verified":true}');
 insert into auth.sessions(id,user_id,created_at,updated_at) values(a,a,now(),now()),(b,b,now(),now());
 insert into private.allowed_users(email) values('withbiz-work-a-fixture@gmail.com'),('withbiz-work-b-fixture@gmail.com');
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('withbiz.wa'),'session_id',current_setting('withbiz.wa'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$declare p jsonb;d uuid:=gen_random_uuid();begin
 p:=public.create_work_project('WORKBENCH-FIXTURE',null,null);perform set_config('withbiz.wp',p->>'id',true);perform set_config('withbiz.wd',d::text,true);
 if (select count(*) from public.work_tasks where project_id=(p->>'id')::uuid)<>8 then raise exception 'TASKS_NOT_ATOMIC';end if;
 if (select count(*) from public.work_events where project_id=(p->>'id')::uuid)<>1 then raise exception 'HISTORY_MISSING';end if;
 insert into public.work_documents(id,project_id,name,file_path,file_size) values(d,(p->>'id')::uuid,'fixture.pdf',current_setting('withbiz.wa')||'/'||d::text||'/fixture.pdf',10);
 begin update public.work_projects set status='submitted' where id=(p->>'id')::uuid;raise exception 'MISSING_RECEIPT_ACCEPTED';exception when check_violation then null;end;
 update public.work_projects set status='submitted',submitted_at=now(),receipt_number='fixture-receipt' where id=(p->>'id')::uuid;
 if (select version from public.work_projects where id=(p->>'id')::uuid)<>2 then raise exception 'VERSION_NOT_INCREMENTED';end if;
 begin insert into public.work_documents(name,file_path,file_size,owner_id) values('forged.pdf',current_setting('withbiz.wb')||'/x/forged.pdf',1,current_setting('withbiz.wb')::uuid);raise exception 'FORGED_OWNER_ACCEPTED';exception when insufficient_privilege then null;end;
end $$;
set local role postgres;
insert into storage.objects(bucket_id,name,owner_id) values('work-documents',current_setting('withbiz.wa')||'/'||current_setting('withbiz.wd')||'/fixture.pdf',current_setting('withbiz.wa'));
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('withbiz.wb'),'session_id',current_setting('withbiz.wb'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$begin
 if exists(select 1 from public.work_projects where id=current_setting('withbiz.wp')::uuid) or exists(select 1 from public.work_tasks where project_id=current_setting('withbiz.wp')::uuid) or exists(select 1 from public.work_documents where id=current_setting('withbiz.wd')::uuid) or exists(select 1 from public.work_events where project_id=current_setting('withbiz.wp')::uuid) then raise exception 'CROSS_ACCOUNT_DATA_LEAK';end if;
 if exists(select 1 from storage.objects where bucket_id='work-documents' and name like current_setting('withbiz.wa')||'/%') then raise exception 'CROSS_ACCOUNT_FILE_LEAK';end if;
 begin insert into public.work_tasks(project_id,title) values(current_setting('withbiz.wp')::uuid,'forged');raise exception 'CROSS_PROJECT_TASK_ACCEPTED';exception when foreign_key_violation then null;end;
end $$;
set local role postgres;
update private.allowed_users set is_active=false where email='withbiz-work-a-fixture@gmail.com';
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('withbiz.wa'),'session_id',current_setting('withbiz.wa'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$begin if exists(select 1 from public.work_documents where id=current_setting('withbiz.wd')::uuid) or exists(select 1 from storage.objects where bucket_id='work-documents' and name like current_setting('withbiz.wa')||'/%') then raise exception 'REVOKED_ACCESS';end if;end $$;
select 'PASS: own CRUD, atomic tasks, immutable audit, receipt validation, optimistic version, cross-account and file isolation, forged task denial, revocation' as result;
rollback;
