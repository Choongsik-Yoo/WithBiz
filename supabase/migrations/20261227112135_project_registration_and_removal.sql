-- Keep shared documents and history when removing a project from active work.
alter table public.work_projects add column deleted_at timestamptz;
create function private.project_removal_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.deleted_at is distinct from old.deleted_at and not (private.can_access() and (old.owner_id=auth.uid() or private.is_admin())) then raise exception 'PROJECT_DELETE_DENIED';end if;
 return new;
end $$;
revoke all on function private.project_removal_guard() from public,anon,authenticated;
create trigger project_removal_guard before update on public.work_projects for each row execute function private.project_removal_guard();

create or replace function public.create_work_project(p_title text,p_company_id uuid default null,p_announcement_id uuid default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.work_projects; label text; position_value integer:=0; normalized_title text:=regexp_replace(trim(p_title),'\s+',' ','g');
begin
 if not private.can_access() then raise exception 'ACCESS_DENIED';end if;
 if normalized_title is null or length(normalized_title) not between 1 and 300 then raise exception 'INVALID_PROJECT_TITLE';end if;
 -- Serialize equivalent registrations across tabs and approved colleagues.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(jsonb_build_array(p_company_id,p_announcement_id,lower(normalized_title))::text,0));
 select * into p from public.work_projects where deleted_at is null and company_id is not distinct from p_company_id and announcement_id is not distinct from p_announcement_id and lower(regexp_replace(trim(title),'\s+',' ','g'))=lower(normalized_title) order by created_at,id limit 1;
 if found then return to_jsonb(p);end if;
 insert into public.work_projects(title,company_id,announcement_id) values(normalized_title,p_company_id,p_announcement_id) returning * into p;
 foreach label in array array['공고문과 세부사업 확인','신청 자격 검토','지원금·자부담 확인','평가항목·작성 양식 확인','사업계획서 작성','필수 서류 준비','내부 검토·보완','온라인 제출·접수 확인'] loop
  insert into public.work_tasks(owner_id,project_id,title,position) values(p.owner_id,p.id,label,position_value);position_value:=position_value+1;
 end loop;return to_jsonb(p);
end $$;
revoke all on function public.create_work_project(text,uuid,uuid) from public,anon;
grant execute on function public.create_work_project(text,uuid,uuid) to authenticated;

create function public.delete_work_project(p_id uuid,p_version integer) returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid;
begin
 if not private.can_access() then raise exception 'ACCESS_DENIED';end if;
 update public.work_projects set deleted_at=now() where id=p_id and version=p_version and deleted_at is null and (owner_id=auth.uid() or private.is_admin()) returning id into result;
 if result is null then raise exception 'PROJECT_DELETE_CONFLICT_OR_DENIED';end if;
 return result;
end $$;
revoke all on function public.delete_work_project(uuid,integer) from public,anon;
grant execute on function public.delete_work_project(uuid,integer) to authenticated;
