import type {Announcement} from './index';
export const UNKNOWN_AGENCY='소관기관 확인 필요';
export function validAgency(value:string,title?:string):boolean{return !!value&&value!==UNKNOWN_AGENCY&&value.trim()!==title?.trim()&&value.length<=100&&!/공고|모집|지원사업|신청안내|선정결과|참가업체/.test(value);}
export function cleanCatalogAgency<T extends Pick<Announcement,'agency'|'operator'|'title'>>(a:T):T{return {...a,agency:validAgency(a.agency,a.title)?a.agency:UNKNOWN_AGENCY,operator:a.operator&&validAgency(a.operator,a.title)?a.operator:null};}
export function agencyOptions(rows:Pick<Announcement,'agency'|'title'>[]):string[]{return [...new Set(rows.filter(a=>validAgency(a.agency,a.title)).map(a=>a.agency))].sort((a,b)=>a.localeCompare(b,'ko'));}
