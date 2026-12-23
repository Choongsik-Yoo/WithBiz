-- Synthetic member records and a temporary admin session; everything rolls back.
begin;
do $$declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();s uuid:=gen_random_uuid();admin_id uuid;ann uuid;begin
 select id into strict admin_id from auth.users where lower(email)='csyoo22@gmail.com';
 select id into strict ann from public.announcements where visibility='published' and id not in(select announcement_id from public.team_bookmarks) limit 1;
 perform set_config('team.a',a::text,true);perform set_config('team.b',b::text,true);perform set_config('team.admin',admin_id::text,true);perform set_config('team.session',s::text,true);perform set_config('team.ann',ann::text,true);
 insert into auth.users(id,email,email_confirmed_at) values(a,'withbiz-team-a-fixture@gmail.com',now()),(b,'withbiz-team-b-fixture@gmail.com',now());
 insert into auth.identities(user_id,provider_id,provider,identity_data) values(a,a::text,'google','{"email":"withbiz-team-a-fixture@gmail.com","email_verified":true}'),(b,b::text,'google','{"email":"withbiz-team-b-fixture@gmail.com","email_verified":true}');
 insert into auth.sessions(id,user_id,created_at,updated_at) values(a,a,now(),now()),(b,b,now(),now()),(s,admin_id,now(),now());
 insert into private.allowed_users(email,display_name) values('withbiz-team-a-fixture@gmail.com','검증 A'),('withbiz-team-b-fixture@gmail.com','검증 B');
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('team.a'),'session_id',current_setting('team.a'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$declare p jsonb;d uuid:=gen_random_uuid();priv uuid:=gen_random_uuid();begin
 p:=public.create_work_project('TEAM-SHARING-FIXTURE',null,current_setting('team.ann')::uuid);perform set_config('team.project',p->>'id',true);perform set_config('team.doc',d::text,true);perform set_config('team.private',priv::text,true);
 insert into public.team_bookmarks(announcement_id,added_by,memo) values(current_setting('team.ann')::uuid,auth.uid(),'original memo');
 insert into public.work_documents(id,project_id,name,file_path,file_size) values(d,(p->>'id')::uuid,'shared.pdf',auth.uid()::text||'/'||d||'/shared.pdf',10);
 insert into public.work_documents(id,name,file_path,file_size) values(priv,'private.pdf',auth.uid()::text||'/'||priv||'/private.pdf',10);
end $$;
set local role postgres;
insert into storage.objects(bucket_id,name,owner_id) values('work-documents',current_setting('team.a')||'/'||current_setting('team.doc')||'/shared.pdf',current_setting('team.a')),('work-documents',current_setting('team.a')||'/'||current_setting('team.private')||'/private.pdf',current_setting('team.a'));
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('team.b'),'session_id',current_setting('team.b'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$declare n integer;begin
 if not exists(select 1 from public.work_projects where id=current_setting('team.project')::uuid) then raise exception 'TEAM_PROJECT_NOT_SHARED';end if;
 if (select count(*) from public.work_tasks where project_id=current_setting('team.project')::uuid)<>8 then raise exception 'TEAM_TASKS_MISSING';end if;
 if not exists(select 1 from public.work_documents where id=current_setting('team.doc')::uuid) or exists(select 1 from public.work_documents where id=current_setting('team.private')::uuid) then raise exception 'DOCUMENT_SCOPE_ERROR';end if;
 if not exists(select 1 from storage.objects where name=current_setting('team.a')||'/'||current_setting('team.doc')||'/shared.pdf') or exists(select 1 from storage.objects where name=current_setting('team.a')||'/'||current_setting('team.private')||'/private.pdf') then raise exception 'FILE_SCOPE_ERROR';end if;
 update public.work_projects set notes='shared edit by B' where id=current_setting('team.project')::uuid and version=1;
 update public.work_projects set notes='stale overwrite' where id=current_setting('team.project')::uuid and version=1;get diagnostics n=row_count;if n<>0 then raise exception 'PROJECT_VERSION_CONFLICT_MISSED';end if;
 update public.work_tasks set done=true where project_id=current_setting('team.project')::uuid and position=0;
 insert into public.work_tasks(project_id,title) values(current_setting('team.project')::uuid,'colleague added task');
 update public.work_documents set warnings='["reviewed by colleague"]' where id=current_setting('team.doc')::uuid;
 update public.work_documents set findings='[{"id":"one"},{"id":"two"}]' where id=current_setting('team.doc')::uuid;
 perform public.save_document_decision(current_setting('team.doc')::uuid,'one','met');
 perform public.save_document_decision(current_setting('team.doc')::uuid,'two','review');
 if not (select decisions ?& array['one','two'] from public.work_documents where id=current_setting('team.doc')::uuid) then raise exception 'DECISION_MERGE_LOST';end if;
 update public.team_bookmarks set memo='shared memo by B' where announcement_id=current_setting('team.ann')::uuid and version=1;
 update public.team_bookmarks set memo='stale memo' where announcement_id=current_setting('team.ann')::uuid and version=1;get diagnostics n=row_count;if n<>0 then raise exception 'MEMO_VERSION_CONFLICT_MISSED';end if;
 perform public.set_team_bookmark(current_setting('team.ann')::uuid,false);
 if (select is_saved from public.team_bookmarks where announcement_id=current_setting('team.ann')::uuid) then raise exception 'SHARED_UNSAVE_FAILED';end if;
 perform public.set_team_bookmark(current_setting('team.ann')::uuid,true);
 if (select memo from public.team_bookmarks where announcement_id=current_setting('team.ann')::uuid)<>'shared memo by B' then raise exception 'SHARED_MEMO_LOST_ON_RESTORE';end if;
 begin update public.work_projects set assignee_email='withbiz-team-a-fixture@gmail.com' where id=current_setting('team.project')::uuid;raise exception 'MEMBER_ASSIGNED_PROJECT';exception when raise_exception then if sqlerrm<>'ASSIGNMENT_ADMIN_ONLY' then raise;end if;end;
 begin update public.team_bookmarks set assignee_email='withbiz-team-a-fixture@gmail.com' where announcement_id=current_setting('team.ann')::uuid;raise exception 'MEMBER_ASSIGNED_BOOKMARK';exception when raise_exception then if sqlerrm<>'ASSIGNMENT_ADMIN_ONLY' then raise;end if;end;
 begin update public.work_tasks set assignee='forged' where project_id=current_setting('team.project')::uuid;raise exception 'MEMBER_ASSIGNED_TASK';exception when raise_exception then if sqlerrm<>'ASSIGNMENT_ADMIN_ONLY' then raise;end if;end;
 begin update public.work_documents set owner_id=auth.uid() where id=current_setting('team.doc')::uuid;raise exception 'DOC_OWNER_FORGED';exception when raise_exception then if sqlerrm<>'CHILD_IDENTITY_IMMUTABLE' then raise;end if;end;
 begin insert into public.work_tasks(project_id,title,owner_id) values(current_setting('team.project')::uuid,'forged creator',current_setting('team.a')::uuid);raise exception 'FORGED_CREATOR';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.team_members())<2 then raise exception 'TEAM_DIRECTORY_MISSING';end if;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('team.admin'),'session_id',current_setting('team.session'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$begin
 update public.work_projects set assignee_email='withbiz-team-b-fixture@gmail.com' where id=current_setting('team.project')::uuid;
 update public.team_bookmarks set assignee_email='withbiz-team-a-fixture@gmail.com' where announcement_id=current_setting('team.ann')::uuid;
 if (select assignee_email from public.work_projects where id=current_setting('team.project')::uuid)<>'withbiz-team-b-fixture@gmail.com' then raise exception 'ADMIN_PROJECT_ASSIGN_FAILED';end if;
end $$;
set local role postgres;
update private.allowed_users set is_active=false where email='withbiz-team-b-fixture@gmail.com';
set local role authenticated;
do $$begin
 begin update public.team_bookmarks set assignee_email='withbiz-team-b-fixture@gmail.com' where announcement_id=current_setting('team.ann')::uuid;raise exception 'INACTIVE_ASSIGNEE_ACCEPTED';exception when raise_exception then if sqlerrm<>'ASSIGNEE_NOT_ACTIVE' then raise;end if;end;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('team.b'),'session_id',current_setting('team.b'),'role','authenticated','amr','[{"method":"oauth"}]'::jsonb)::text,true);
do $$begin
 if exists(select 1 from public.team_bookmarks) or exists(select 1 from public.work_projects) or exists(select 1 from public.work_documents) or exists(select 1 from public.work_tasks) or exists(select 1 from public.work_events) then raise exception 'REVOKED_TEAM_ACCESS';end if;
 if exists(select 1 from storage.objects where bucket_id='work-documents') then raise exception 'REVOKED_FILE_ACCESS';end if;
 begin perform public.team_members();raise exception 'REVOKED_DIRECTORY_ACCESS';exception when raise_exception then if sqlerrm<>'ACCESS_DENIED' then raise;end if;end;
end $$;
set local role anon;
do $$begin
 begin perform 1 from public.team_bookmarks;raise exception 'ANON_ACCESS';exception when insufficient_privilege then null;end;
end $$;
set local role postgres;
select 'PASS: approved-member sharing/edit, personal-file isolation, shared-file access, creator immutability, optimistic versions, admin-only assignment, inactive/revoked/anonymous denial; fixtures rolled back' as result;
rollback;
