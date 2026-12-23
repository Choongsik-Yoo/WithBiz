export const PROJECT_STATUSES={review:'검토 중',preparing:'준비 중',internal_review:'내부 검토',submitted:'제출 완료',supplement:'보완 요청',selected:'선정',rejected:'미선정',withdrawn:'중단'} as const;
export const PARTICIPATION_ROLES={beneficiary:'지원받는 기업',supplier:'공급·수행 기업',consortium:'공동·컨소시엄 참여'} as const;
export const DOCUMENT_PURPOSES={notice:'공고문',plan:'사업계획서',receipt:'접수증',evidence:'증빙서류',supplement:'보완자료'} as const;
export const DEFAULT_TASKS=['공고문과 세부사업 확인','신청 자격 검토','지원금·자부담 확인','평가항목·작성 양식 확인','사업계획서 작성','필수 서류 준비','내부 검토·보완','온라인 제출·접수 확인'];
export interface WorkProject {id:string;owner_id:string;assignee_email:string|null;company_id:string|null;announcement_id:string|null;parent_project_id:string|null;title:string;status:keyof typeof PROJECT_STATUSES;participation_role:keyof typeof PARTICIPATION_ROLES;deadline_at:string|null;deadline_note:string;next_action:string;notes:string;submitted_at:string|null;receipt_number:string;plan_text:string;version:number;created_at:string;updated_at:string}
export interface WorkTask {id:string;owner_id:string;project_id:string;title:string;done:boolean;due_on:string|null;assignee:string;position:number}
export interface WorkEvent {id:string;project_id:string;action:string;created_at:string;details:Record<string,string>}
export interface DocumentPage {page:number;label:string;text:string;method:'text'|'ocr'}
export type FindingKind='required'|'preference'|'exclusion'|'documents'|'evaluation'|'funding'|'deadline';
export const FINDING_LABELS:Record<FindingKind,string>={required:'신청 자격',preference:'우대 조건',exclusion:'제외 대상',documents:'제출서류',evaluation:'평가항목',funding:'지원금·자부담',deadline:'접수 일정'};
export interface DocumentFinding {id:string;kind:FindingKind;page:number;label:string;quote:string;verdict:'review'|'reference';reason:string}
export interface WorkDocument {id:string;owner_id:string;project_id:string|null;name:string;file_path:string;purpose:keyof typeof DOCUMENT_PURPOSES;file_size:number;pages:DocumentPage[];findings:DocumentFinding[];decisions:Record<string,{verdict:string;reviewed_at:string}>;warnings:string[];analysis_status:'stored'|'ready'|'review'|'failed';analysis_error:string;engine_version:string;created_at:string;version_label:string}
export function deadlineInputToIso(value:string):string|null {if(!value)return null;if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('마감 날짜·시각을 확인하세요.');const d=new Date(value+':00+09:00');if(Number.isNaN(d.getTime())||new Date(d.getTime()+9*3600000).toISOString().slice(0,16)!==value)throw Error('유효하지 않은 날짜입니다.');return d.toISOString();}
export function isoToDeadlineInput(value:string|null){return value?new Date(Date.parse(value)+9*3600000).toISOString().slice(0,16):'';}
export function analyzeDocument(pages:DocumentPage[]):DocumentFinding[]{
 const rules:[FindingKind,RegExp][]=[['exclusion',/제외\s*대상|신청\s*불가|지원\s*제외|참여\s*제한|지원할 수 없/],['preference',/가점|우대|우선\s*지원/],['documents',/제출\s*서류|구비\s*서류|사업자등록증|납세\s*증명|재무제표|제출.*(?:증명서|확인서)/],['evaluation',/평가\s*항목|평가\s*기준|배점|선정\s*평가|심사\s*기준/],['funding',/자부담|지원\s*한도|지원\s*규모|정부\s*지원금|민간\s*부담|지원\s*금액/],['deadline',/접수\s*기간|신청\s*기간|접수\s*마감|제출\s*기한/],['required',/지원\s*대상|신청\s*자격|신청\s*대상|참여\s*자격|신청.*(?:소재|업력|매출|이내|이상)/]];
 const findings:DocumentFinding[]=[];
 for(const page of pages){const lines=page.text.split(/\n+/).map(s=>s.trim()).filter(Boolean);for(let i=0;i<lines.length;i++){
  const line=lines[i];const matches=rules.filter(([,re])=>re.test(line));
  for(const match of matches){if(match[0]==='required'&&matches.some(([kind])=>kind==='preference'||kind==='exclusion'))continue;
  // Capture adjacent source lines without interpreting table/form entries as confirmed eligibility.
  const quote=lines.slice(Math.max(0,i-1),Math.min(lines.length,i+3)).join('\n').slice(0,1200);if(findings.some(f=>f.page===page.page&&f.kind===match[0]&&f.quote===quote))continue;
  findings.push({id:`${page.page}-${i}-${match[0]}`,kind:match[0],page:page.page,label:page.label,quote,verdict:match[0]==='preference'?'reference':'review',reason:match[0]==='preference'?'우대·가점은 필수 신청 조건과 구분해 검토하세요.':'원문에서 찾은 검토 후보입니다. 참여 역할·기준일·표의 문맥을 확인하세요.'});if(findings.length>=150)return findings;
 }}}return findings;
}
export function planTemplate(title:string,companyName:string,findings:DocumentFinding[]):string {
 const evidence=(kind:FindingKind)=>findings.filter(f=>f.kind===kind).slice(0,4).map(f=>`- ${f.label}: ${f.quote.replace(/\n/g,' ').slice(0,250)}`).join('\n')||'- 공고문에서 확인 후 작성';
 return `# ${title}\n기업: ${companyName||'[기업 정보 입력]'}\n\n※ 작성용 틀입니다. 실적·수치·예산을 자동 생성하지 않았습니다. 공고의 지정 양식을 우선하세요.\n\n1. 사업 배경과 해결 과제\n[현재 문제, 고객·현장 근거]\n\n2. 신청 자격과 참여 역할\n${evidence('required')}\n[충족 근거와 증빙]\n\n3. 추진 목표와 성과지표\n[목표값, 산출 근거, 측정 방법]\n\n4. 실행 계획과 일정\n[단계별 수행내용, 담당자, 산출물]\n\n5. 사업비와 자부담\n${evidence('funding')}\n[항목별 금액, 견적, 지원 비율 확인]\n\n6. 역량과 기대 효과\n[실제 수행 이력, 증빙, 활용 계획]\n\n7. 평가항목 대응과 제출서류\n${evidence('evaluation')}\n${evidence('documents')}\n[평가항목별 근거·문서 위치, 누락 서류 확인]\n`;
}
