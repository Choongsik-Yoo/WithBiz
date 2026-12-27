import {FIELDS,type CompanyInput} from './index';
const canonical=(s:string)=>s.normalize('NFKC').replace(/\bA\s*\/\s*S\b/gi,'AS').replace(/\s+/g,' ').trim().toLocaleLowerCase();
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function matchesKeyword(text:string,keyword:string):boolean{
 const term=canonical(keyword),body=canonical(text);if(!term)return false;
 if(term==='r&d')return /r\s*&\s*d|연구\s*개발|기술\s*개발/i.test(body);
 if(/^[a-z0-9& ]+$/i.test(term))return new RegExp('(?<![a-z0-9])'+term.split(' ').map(escape).join('\\s*')+'(?![a-z0-9])','i').test(body);
 return body.includes(term);
}
export function interestKeywords(c:Pick<CompanyInput,'interests'>):string[]{return c.interests.filter(s=>!(FIELDS as readonly string[]).includes(s));}
export function hasClosedTitle(title:string|undefined):boolean{return /^\s*(?:[\[(（【]\s*(?:접수\s*)?(?:조기\s*)?(?:마감|접수\s*종료|모집\s*완료)\s*[\])）】]|(?:조기|접수)\s*마감(?:\s|$))/.test(title??'');}
