create function private.project_id_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin if new.id<>old.id then raise exception 'PROJECT_ID_IMMUTABLE';end if;return new;end $$;
revoke all on function private.project_id_guard() from public,anon,authenticated;
create trigger project_id_guard before update on public.work_projects for each row execute function private.project_id_guard();

create function public.save_document_decision(p_document uuid,p_finding text,p_verdict text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_verdict not in ('review','met','unmet','reference') or length(p_finding)>100 then raise exception 'INVALID_DECISION';end if;
 update public.work_documents set decisions=jsonb_set(decisions,array[p_finding],jsonb_build_object('verdict',p_verdict,'reviewed_at',now(),'reviewed_by',auth.uid()),true)
 where id=p_document and findings @> jsonb_build_array(jsonb_build_object('id',p_finding));
 if not found then raise exception 'DOCUMENT_OR_FINDING_NOT_AVAILABLE';end if;
end $$;
revoke all on function public.save_document_decision(uuid,text,text) from public,anon;
grant execute on function public.save_document_decision(uuid,text,text) to authenticated;
