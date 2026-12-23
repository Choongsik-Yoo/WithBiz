alter table public.team_bookmarks add column is_saved boolean not null default true;
revoke delete on public.team_bookmarks from authenticated;
grant update(is_saved) on public.team_bookmarks to authenticated;
create function public.set_team_bookmark(p_announcement uuid,p_saved boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not private.can_access() then raise exception 'ACCESS_DENIED';end if;
 if p_saved then
  insert into public.team_bookmarks(announcement_id,added_by) values(p_announcement,auth.uid()) on conflict(announcement_id) do update set is_saved=true;
 else
  update public.team_bookmarks set is_saved=false where announcement_id=p_announcement;
 end if;
end $$;
revoke all on function public.set_team_bookmark(uuid,boolean) from public,anon;
grant execute on function public.set_team_bookmark(uuid,boolean) to authenticated;
