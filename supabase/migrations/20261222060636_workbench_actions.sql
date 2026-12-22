alter table public.work_documents add column decisions jsonb not null default '{}' check(jsonb_typeof(decisions)='object' and octet_length(decisions::text)<=100000);
create function public.create_work_project(p_title text,p_company_id uuid default null,p_announcement_id uuid default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.work_projects; label text; position_value integer:=0;
begin
 insert into public.work_projects(title,company_id,announcement_id) values(trim(p_title),p_company_id,p_announcement_id) returning * into p;
 foreach label in array array['공고문과 세부사업 확인','신청 자격 검토','지원금·자부담 확인','평가항목·작성 양식 확인','사업계획서 작성','필수 서류 준비','내부 검토·보완','온라인 제출·접수 확인'] loop
  insert into public.work_tasks(owner_id,project_id,title,position) values(p.owner_id,p.id,label,position_value);position_value:=position_value+1;
 end loop;return to_jsonb(p);
end $$;
revoke all on function public.create_work_project(text,uuid,uuid) from public,anon;
grant execute on function public.create_work_project(text,uuid,uuid) to authenticated;
