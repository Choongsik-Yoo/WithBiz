import type {Announcement} from './index';
import {matchesKeyword} from './text-match';

// JSON arrays keep multi-selection unambiguous in URL values; accept old single-value links.
export function filterValues(value:string):string[]{
 let values:unknown=value;
 if(value.startsWith('[')){try{values=JSON.parse(value);}catch{values=value;}}
 return [...new Set((Array.isArray(values)?values:[values]).filter((v):v is string=>typeof v==='string').map(v=>v.trim()).filter(Boolean))].slice(0,30);
}
export function encodeFilter(values:string[]):string{const unique=[...new Set(values.map(v=>v.trim()).filter(Boolean))].slice(0,30);return unique.length?JSON.stringify(unique):'';}
export function toggleFilter(value:string,item:string):string{const values=filterValues(value);return encodeFilter(values.includes(item)?values.filter(v=>v!==item):[...values,item]);}
export function createMultiFilterMatcher(filters:{q:string;field:string;region:string},ignoreRegion=false){
 const words=filterValues(filters.q).map(word=>word.toLocaleLowerCase()),fields=filterValues(filters.field),regions=filterValues(filters.region);
 const includeNational=regions.some(region=>region!=='전국');
 return (a:Pick<Announcement,'title'|'agency'|'operator'|'fields'|'regions'>):boolean=>{
  const text=words.length?`${a.title} ${a.agency} ${a.operator??''} ${a.fields.join(' ')}`.toLocaleLowerCase():'';
  return (!words.length||words.some(word=>matchesKeyword(text,word)))&&(!fields.length||fields.some(field=>a.fields.includes(field)))&&(ignoreRegion||!regions.length||regions.some(region=>a.regions.includes(region))||includeNational&&a.regions.includes('전국'));
 };
}
export function matchesMultiFilters(a:Pick<Announcement,'title'|'agency'|'operator'|'fields'|'regions'>,filters:{q:string;field:string;region:string},ignoreRegion=false):boolean{
 return createMultiFilterMatcher(filters,ignoreRegion)(a);
}
export function countAnnouncementRegions(list:Pick<Announcement,'regions'>[]):Record<string,number>{
 const counts:Record<string,number>={};
 for(const a of list)for(const region of new Set(a.regions))counts[region]=(counts[region]??0)+1;
 return counts;
}
