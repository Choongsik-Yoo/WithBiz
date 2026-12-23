'use client';
import {createContext,useContext,useState,type ReactNode} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {supabase} from '@/lib/supabase';

interface TeamMember{email:string;display_name:string;is_active:boolean}
const Context=createContext<{isAdmin:boolean;members:TeamMember[];error:string}>({isAdmin:false,members:[],error:''});
export function TeamProvider({userId,isAdmin,children}:{userId:string;isAdmin:boolean;children:ReactNode}){
 const q=useQuery({queryKey:['team-members',userId],enabled:!!userId,queryFn:async()=>{const r=await supabase.rpc('team_members');if(r.error)throw Error('담당자 목록을 불러오지 못했습니다.');return r.data as TeamMember[];},refetchInterval:30000,refetchOnWindowFocus:true});
 return <Context.Provider value={{isAdmin,members:q.data??[],error:q.error?.message??''}}>{children}</Context.Provider>;
}
export function useTeam(){return useContext(Context);}
export function AssigneeLabel({email}:{email:string|null|undefined}){const {members}=useTeam();const m=members.find(m=>m.email===email);return <span className="assignee-label">담당자 · {email?(m?.display_name||email)+(m&&!m.is_active?' (이용 중지)':''):'미지정'}</span>;}
export function AssignmentField({kind,id,email,version}:{kind:'project'|'bookmark';id:string;email:string|null|undefined;version:number}){
 const {isAdmin,members,error}=useTeam(),client=useQueryClient();const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function assign(value:string){setBusy(true);setMessage('');try{const table=kind==='project'?'work_projects':'team_bookmarks',column=kind==='project'?'id':'announcement_id';const r=await supabase.from(table).update({assignee_email:value||null}).eq(column,id).eq('version',version).select('version').maybeSingle();if(r.error)throw Error('담당자 변경 권한 또는 구성원 등록 상태를 확인하세요.');if(!r.data)throw Error('다른 구성원이 먼저 변경했습니다. 최신 내용을 확인한 뒤 다시 지정하세요.');setMessage('담당자를 변경했습니다.');}catch(e){setMessage((e as Error).message);}finally{await Promise.all([client.invalidateQueries({queryKey:['workbench']}),client.invalidateQueries({queryKey:['member']})]);setBusy(false);}}
 return <section className="team-assignment"><div><strong>업무 담당자</strong><AssigneeLabel email={email}/></div>{isAdmin?<label>담당자 지정·변경<select aria-label="업무 담당자" value={email??''} disabled={busy||!members.length} onChange={e=>assign(e.target.value)}><option value="">미지정</option>{members.filter(m=>m.is_active||m.email===email).map(m=><option key={m.email} value={m.email} disabled={!m.is_active}>{m.display_name||m.email}{m.display_name?` · ${m.email}`:''}{!m.is_active?' (이용 중지)':''}</option>)}</select></label>:<p className="small muted">담당자는 관리자가 지정·변경합니다.</p>}{error?<p role="alert">{error}</p>:null}{message?<p role="status">{message}</p>:null}</section>;
}
