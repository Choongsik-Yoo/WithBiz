import type {Announcement} from './index';

// JSON arrays keep multi-selection unambiguous in URL values; accept old single-value links.
export function filterValues(value:string):string[]{
 let values:unknown=value;
 if(value.startsWith('[')){try{values=JSON.parse(value);}catch{values=value;}}
 return [...new Set((Array.isArray(values)?values:[values]).filter((v):v is string=>typeof v==='string').map(v=>v.trim()).filter(Boolean))].slice(0,30);
}
export function encodeFilter(values:string[]):string{const unique=[...new Set(values.map(v=>v.trim()).filter(Boolean))].slice(0,30);return unique.length?JSON.stringify(unique):'';}
export function toggleFilter(value:string,item:string):string{const values=filterValues(value);return encodeFilter(values.includes(item)?values.filter(v=>v!==item):[...values,item]);}
export function matchesMultiFilters(a:Pick<Announcement,'title'|'agency'|'operator'|'fields'|'regions'>,filters:{q:string;field:string;region:string},ignoreRegion=false):boolean{
 const words=filterValues(filters.q),fields=filterValues(filters.field),regions=filterValues(filters.region);
 const text=`${a.title} ${a.agency} ${a.operator??''} ${a.fields.join(' ')}`.toLocaleLowerCase();
 return (!words.length||words.some(word=>text.includes(word.toLocaleLowerCase())))&&(!fields.length||fields.some(field=>a.fields.includes(field)))&&(ignoreRegion||!regions.length||regions.some(region=>a.regions.includes(region))||regions.some(region=>region!=='전국')&&a.regions.includes('전국'));
}
