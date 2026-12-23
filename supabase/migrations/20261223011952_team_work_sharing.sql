-- Single-company workspace: all currently approved Google members share work.
create table public.team_bookmarks (
 announcement_id uuid primary key references public.announcements(id) on delete cascade,
 added_by uuid not null references auth.users(id),memo text not null default '' check(length(memo)<=20000),
 assignee_email text references private.allowed_users(email),version integer not null default 1,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.team_bookmarks enable row level security;
revoke all on public.team_bookmarks from public,anon,authenticated;
grant select,insert,delete on public.team_bookmarks to authenticated;
grant update(memo,assignee_email) on public.team_bookmarks to authenticated;
grant all on public.team_bookmarks to service_role;
create policy team_read on public.team_bookmarks for select to authenticated using((select private.can_access()));
create policy team_add on public.team_bookmarks for insert to authenticated with check((select private.can_access()) and added_by=(select auth.uid()));
create policy team_edit on public.team_bookmarks for update to authenticated using((select private.can_access())) with check((select private.can_access()));
create policy team_remove on public.team_bookmarks for delete to authenticated using((select private.can_access()));
-- Preserve every original personal row as an archive; combine existing memos without deleting originals.
insert into public.team_bookmarks(announcement_id,added_by,memo,created_at,updated_at)
select announcement_id,(array_agg(user_id order by created_at,user_id))[1],coalesce(left(string_agg(nullif(memo,''),E'\n\n' order by created_at,user_id),20000),''),min(created_at),max(updated_at)
from public.bookmarks group by announcement_id;
update public.team_bookmarks set memo='' where memo is null;

create table private.team_assignment_log(id uuid primary key default gen_random_uuid(),kind text not null,item_id uuid not null,previous_email text,next_email text,actor_id uuid,created_at timestamptz not null default now());
alter table private.team_assignment_log enable row level security;
revoke all on private.team_assignment_log from public,anon,authenticated;
grant all on private.team_assignment_log to service_role;
create function private.check_team_assignment(p_kind text,p_id uuid,p_old text,p_new text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_new is not distinct from p_old then return;end if;
 if not private.is_admin() then raise exception 'ASSIGNMENT_ADMIN_ONLY';end if;
 if p_new is not null and not exists(select 1 from private.allowed_users where email=p_new and is_active) then raise exception 'ASSIGNEE_NOT_ACTIVE';end if;
 insert into private.team_assignment_log(kind,item_id,previous_email,next_email,actor_id) values(p_kind,p_id,p_old,p_new,auth.uid());
end $$;
revoke all on function private.check_team_assignment(text,uuid,text,text) from public,anon;
grant execute on function private.check_team_assignment(text,uuid,text,text) to authenticated;
create function private.team_bookmark_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.announcement_id<>old.announcement_id or new.added_by<>old.added_by or new.created_at<>old.created_at then raise exception 'BOOKMARK_IDENTITY_IMMUTABLE';end if;
  perform private.check_team_assignment('bookmark',new.announcement_id,old.assignee_email,new.assignee_email);
  new.version:=old.version+1;new.updated_at:=now();
 else
  perform private.check_team_assignment('bookmark',new.announcement_id,null,new.assignee_email);
  new.version:=1;
 end if;return new;
end $$;
revoke all on function private.team_bookmark_guard() from public,anon,authenticated;
create trigger team_bookmark_guard before insert or update on public.team_bookmarks for each row execute function private.team_bookmark_guard();
revoke insert,update,delete on public.bookmarks from authenticated;
revoke update(memo) on public.bookmarks from authenticated;

alter table public.work_projects add column assignee_email text references private.allowed_users(email);
drop policy owner_access on public.work_projects;
create policy team_projects_read on public.work_projects for select to authenticated using((select private.can_access()));
create policy team_projects_insert on public.work_projects for insert to authenticated with check((select private.can_access()) and owner_id=(select auth.uid()));
create policy team_projects_update on public.work_projects for update to authenticated using((select private.can_access())) with check((select private.can_access()));
create policy team_projects_delete on public.work_projects for delete to authenticated using((select private.can_access()) and (owner_id=(select auth.uid()) or (select private.is_admin())));
-- Project parent links may now reference a colleague's project.
alter table public.work_projects drop constraint work_projects_parent_project_id_owner_id_fkey;
alter table public.work_projects add foreign key(parent_project_id) references public.work_projects(id);
create or replace function private.work_project_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.company_id is not null and not exists(select 1 from public.companies where id=new.company_id and owner_id=new.owner_id) then raise exception 'COMPANY_NOT_OWNED';end if;
  perform private.check_team_assignment('project',new.id,null,new.assignee_email);
 else
  if new.owner_id<>old.owner_id or new.created_at<>old.created_at then raise exception 'OWNER_IMMUTABLE';end if;
  if new.company_id is distinct from old.company_id and new.company_id is not null and not exists(select 1 from public.companies where id=new.company_id and owner_id=auth.uid()) then raise exception 'COMPANY_NOT_OWNED';end if;
  perform private.check_team_assignment('project',new.id,old.assignee_email,new.assignee_email);
  new.version:=old.version+1;new.updated_at:=now();
 end if;return new;
end $$;
create or replace function private.work_project_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.work_events(owner_id,project_id,action,details) values(new.owner_id,new.id,case when tg_op='INSERT' then 'created' else 'updated' end,
 jsonb_build_object('status',new.status,'version',new.version,'deadline',new.deadline_at,'assignee_email',new.assignee_email,'actor',auth.uid()));return new;
end $$;
alter table public.work_tasks drop constraint work_tasks_project_id_owner_id_fkey;
alter table public.work_tasks add foreign key(project_id) references public.work_projects(id) on delete cascade;
drop policy owner_access on public.work_tasks;
create policy team_tasks_read on public.work_tasks for select to authenticated using((select private.can_access()));
create policy team_tasks_insert on public.work_tasks for insert to authenticated with check((select private.can_access()) and owner_id=(select auth.uid()));
create policy team_tasks_update on public.work_tasks for update to authenticated using((select private.can_access())) with check((select private.can_access()));
create policy team_tasks_delete on public.work_tasks for delete to authenticated using((select private.can_access()));
alter table public.work_documents drop constraint work_documents_project_id_owner_id_fkey;
alter table public.work_documents add foreign key(project_id) references public.work_projects(id) on delete cascade;
drop policy owner_access on public.work_documents;
create policy team_docs_read on public.work_documents for select to authenticated using((select private.can_access()) and (owner_id=(select auth.uid()) or project_id is not null));
create policy team_docs_insert on public.work_documents for insert to authenticated with check((select private.can_access()) and owner_id=(select auth.uid()));
create policy team_docs_update on public.work_documents for update to authenticated using((select private.can_access()) and (owner_id=(select auth.uid()) or project_id is not null)) with check((select private.can_access()) and (owner_id=(select auth.uid()) or project_id is not null));
create policy team_docs_delete on public.work_documents for delete to authenticated using((select private.can_access()) and (owner_id=(select auth.uid()) or (project_id is not null and (select private.is_admin()))));
-- Keep uploader identity/file path/project binding immutable, including for other members.
create function private.team_child_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.owner_id<>old.owner_id or new.project_id is distinct from old.project_id then raise exception 'CHILD_IDENTITY_IMMUTABLE';end if;
  if tg_table_name='work_documents' and (to_jsonb(new)->>'file_path') is distinct from (to_jsonb(old)->>'file_path') then raise exception 'FILE_PATH_IMMUTABLE';end if;
 end if;
 if tg_table_name='work_tasks' and (case when tg_op='INSERT' then coalesce(to_jsonb(new)->>'assignee','')<>'' else (to_jsonb(new)->>'assignee') is distinct from (to_jsonb(old)->>'assignee') end) and not private.is_admin() then raise exception 'ASSIGNMENT_ADMIN_ONLY';end if;
 return new;
end $$;
revoke all on function private.team_child_guard() from public,anon,authenticated;
create trigger team_task_guard before insert or update on public.work_tasks for each row execute function private.team_child_guard();
create trigger team_doc_guard before update on public.work_documents for each row execute function private.team_child_guard();
drop policy owner_history on public.work_events;
create policy team_history on public.work_events for select to authenticated using((select private.can_access()));
drop policy work_files_read on storage.objects;
drop policy work_files_insert on storage.objects;
drop policy work_files_delete on storage.objects;
create policy work_files_read on storage.objects for select to authenticated using(bucket_id='work-documents' and (select private.can_access()) and exists(select 1 from public.work_documents d where d.file_path=storage.objects.name));
create policy work_files_insert on storage.objects for insert to authenticated with check(bucket_id='work-documents' and (select private.can_access()) and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.work_documents d where d.file_path=storage.objects.name and d.owner_id=(select auth.uid())));
create policy work_files_delete on storage.objects for delete to authenticated using(bucket_id='work-documents' and (select private.can_access()) and exists(select 1 from public.work_documents d where d.file_path=storage.objects.name and (d.owner_id=(select auth.uid()) or (d.project_id is not null and (select private.is_admin())))));

-- Restricted directory and company projection; private tables never exposed directly.
create function private.team_members() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.can_access() then raise exception 'ACCESS_DENIED';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('email',email,'display_name',display_name,'is_active',is_active) order by display_name,email),'[]') from private.allowed_users);
end $$;
revoke all on function private.team_members() from public,anon;
grant execute on function private.team_members() to authenticated;
create function public.team_members() returns jsonb language sql stable security invoker set search_path='' as $$select private.team_members();$$;
revoke all on function public.team_members() from public,anon;
grant execute on function public.team_members() to authenticated;
create function private.project_company(p_project uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.can_access() then raise exception 'ACCESS_DENIED';end if;
 return (select to_jsonb(c) from public.work_projects p join public.companies c on c.id=p.company_id where p.id=p_project);
end $$;
revoke all on function private.project_company(uuid) from public,anon;
grant execute on function private.project_company(uuid) to authenticated;
create function public.project_company(p_project uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.project_company(p_project);$$;
revoke all on function public.project_company(uuid) from public,anon;
grant execute on function public.project_company(uuid) to authenticated;
create index work_documents_file_access on public.work_documents(file_path,project_id,owner_id);
