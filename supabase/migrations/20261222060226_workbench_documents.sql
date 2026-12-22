create table public.work_projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 company_id uuid references public.companies(id) on delete set null, announcement_id uuid references public.announcements(id) on delete set null,
 parent_project_id uuid, title text not null check(length(trim(title)) between 1 and 300),
 status text not null default 'review' check(status in ('review','preparing','internal_review','submitted','supplement','selected','rejected','withdrawn')),
 participation_role text not null default 'beneficiary' check(participation_role in ('beneficiary','supplier','consortium')),
 deadline_at timestamptz, deadline_note text not null default '' check(length(deadline_note)<=2000), next_action text not null default '' check(length(next_action)<=500),
 notes text not null default '' check(length(notes)<=20000), submitted_at timestamptz,receipt_number text not null default '' check(length(receipt_number)<=300),
 plan_text text not null default '' check(length(plan_text)<=100000), version integer not null default 1,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(id,owner_id),
 foreign key(parent_project_id,owner_id) references public.work_projects(id,owner_id),check(parent_project_id is null or parent_project_id<>id),
 check(status not in ('submitted','supplement','selected','rejected') or (submitted_at is not null and length(trim(receipt_number))>0))
);
create table public.work_tasks (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid(),project_id uuid not null,
 title text not null check(length(trim(title)) between 1 and 300),done boolean not null default false,due_on date,assignee text not null default '' check(length(assignee)<=100),position integer not null default 0,
 foreign key(project_id,owner_id) references public.work_projects(id,owner_id) on delete cascade
);
create table public.work_documents (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,project_id uuid,
 name text not null check(length(name) between 1 and 300),file_path text not null unique,
 purpose text not null default 'notice' check(purpose in ('notice','plan','receipt','evidence','supplement')),
 file_size integer not null check(file_size between 1 and 20971520),version_label text not null default '' check(length(version_label)<=100),
 pages jsonb not null default '[]' check(jsonb_typeof(pages)='array' and jsonb_array_length(pages)<=60 and octet_length(pages::text)<=5000000),
 findings jsonb not null default '[]' check(jsonb_typeof(findings)='array' and jsonb_array_length(findings)<=150),warnings jsonb not null default '[]' check(jsonb_typeof(warnings)='array'),
 analysis_status text not null default 'stored' check(analysis_status in ('stored','ready','review','failed')),analysis_error text not null default '' check(length(analysis_error)<=500),engine_version text not null default '',
 created_at timestamptz not null default now(),
 foreign key(project_id,owner_id) references public.work_projects(id,owner_id) on delete cascade,
 check(split_part(file_path,'/',1)=owner_id::text and split_part(file_path,'/',2)=id::text)
);
create table public.work_events (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null,project_id uuid not null,action text not null,details jsonb not null default '{}',created_at timestamptz not null default now(),
 foreign key(project_id,owner_id) references public.work_projects(id,owner_id) on delete cascade
);
create index work_projects_owner_updated on public.work_projects(owner_id,updated_at desc);
create index work_projects_company on public.work_projects(company_id);
create index work_projects_announcement on public.work_projects(announcement_id);
create index work_projects_parent on public.work_projects(parent_project_id,owner_id);
create index work_tasks_project on public.work_tasks(project_id,owner_id,position);
create index work_tasks_owner_due on public.work_tasks(owner_id,due_on) where not done;
create index work_documents_project on public.work_documents(project_id,owner_id);
create index work_documents_owner on public.work_documents(owner_id,created_at desc);
create index work_events_project on public.work_events(project_id,owner_id,created_at desc);
do $$declare t text;begin
 foreach t in array array['work_projects','work_tasks','work_documents'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy owner_access on public.%I for all to authenticated using(owner_id=(select auth.uid()) and (select private.can_access())) with check(owner_id=(select auth.uid()) and (select private.can_access()))',t);
 execute format('revoke all on public.%I from anon',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
alter table public.work_events enable row level security;
create policy owner_history on public.work_events for select to authenticated using(owner_id=(select auth.uid()) and (select private.can_access()));
revoke all on public.work_events from anon,authenticated;
grant select on public.work_events to authenticated;
grant all on public.work_events to service_role;

create function private.work_project_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.company_id is not null and not exists(select 1 from public.companies where id=new.company_id and owner_id=new.owner_id) then raise exception 'COMPANY_NOT_OWNED';end if;
 if tg_op='UPDATE' then
  if new.owner_id<>old.owner_id then raise exception 'OWNER_IMMUTABLE';end if;
  new.version:=old.version+1;new.updated_at:=now();
 end if;
 return new;
end $$;
revoke all on function private.work_project_guard() from public,anon,authenticated;
create trigger work_project_guard before insert or update on public.work_projects for each row execute function private.work_project_guard();
create function private.work_project_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.work_events(owner_id,project_id,action,details) values(new.owner_id,new.id,case when tg_op='INSERT' then 'created' else 'updated' end,
 jsonb_build_object('status',new.status,'version',new.version,'deadline',new.deadline_at));return new;
end $$;
revoke all on function private.work_project_history() from public,anon,authenticated;
create trigger work_project_history after insert or update on public.work_projects for each row execute function private.work_project_history();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('work-documents','work-documents',false,20971520,array['application/pdf','application/zip','application/octet-stream','application/hwp+zip','application/vnd.hancom.hwpx','image/png','image/jpeg']) on conflict(id) do nothing;
create policy work_files_read on storage.objects for select to authenticated using(bucket_id='work-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select private.can_access()));
create policy work_files_insert on storage.objects for insert to authenticated with check(bucket_id='work-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select private.can_access()));
create policy work_files_delete on storage.objects for delete to authenticated using(bucket_id='work-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select private.can_access()));
