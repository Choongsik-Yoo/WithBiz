'use client';
import {useQuery} from '@tanstack/react-query';
import type {Announcement,Company} from '@withbiz/shared';
import {assessRules} from '@withbiz/matching';
import {getAnnouncement} from '@/lib/data';

export function ProjectNotice({id,initial,company}:{id:string|null;initial?:Announcement;company:Company|null}){
 const q=useQuery({queryKey:['announcement',id],queryFn:()=>getAnnouncement(id!),enabled:!!id});const a=q.data;
 if(!id)return <div className="notice soft">직접 등록한 사업입니다. 공고문·제출서류 탭에서 원문을 보관하고 조건을 확인하세요.</div>;
 if(q.isPending)return <p role="status">연결된 공고를 불러오는 중입니다.</p>;
 if(q.error||!a)return <div role="alert" className="notice warning">연결된 공고를 불러오지 못했습니다. 저장한 서류와 메모는 다른 탭에서 계속 확인할 수 있습니다.<button className="text-button" onClick={()=>q.refetch()}>다시 시도</button></div>;
 const rules=company?assessRules(company,a):null;
 return <div className="project-notice"><div className="notice-deadline"><strong>{a.deadline_text||'신청기간 확인 필요'}</strong><span>실제 세부사업 마감은 기본·일정에서 관리하세요.</span></div><div className="work-actions"><a className="button primary" href={a.source_url} target="_blank" rel="noopener noreferrer">공식 공고 원문 ↗</a></div><section><h3>공고 기본 정보</h3><dl className="notice-facts">{[['소관기관',a.agency],['수행기관',a.operator],['지원분야',a.fields.join(' · ')],['지원지역',a.regions.join(' · ')],['신청기간',a.deadline_text]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'원문 확인 필요'}</dd></div>)}</dl></section><section><h3>사업 개요</h3><div className="notice-overview">{a.summary_text||'사업 개요는 공식 원문을 확인하세요.'}</div></section><section><h3>첨부 파일 · 공고문과 양식</h3>{a.attachments?.length?a.attachments.map((f,i)=><a className="attachment-link" key={i} href={f.url} target="_blank" rel="noopener noreferrer">{f.name} ↗</a>):<p className="muted">수집된 첨부파일이 없습니다. 공식 공고 원문에서 확인하세요.</p>}<p className="small muted">공고문 파일은 공고문·제출서류 탭에 업로드하여 원문 근거를 검토할 수 있습니다.</p></section>{rules?<section><h3>우리 기업 조건 비교</h3><p className="small muted">요약 정보 기준 검토입니다. 실제 신청 자격은 공고문과 참여 역할을 확인하세요.</p><div className="eligibility-checks">{rules.checks.map(c=><div key={c.label}><strong>{c.label}</strong><span className={`badge ${c.state==='unmet'?'danger':'soft'}`}>{c.state==='met'?'요약 조건 일치':c.state==='unmet'?'불일치 · 검토':'확인 필요'}</span><p>{c.reason}</p></div>)}</div></section>:null}</div>;
}
