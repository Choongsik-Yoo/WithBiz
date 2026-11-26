import {timingSafeEqual} from 'node:crypto';
// Only configured server secret keys may start a collection; publishable/user keys are rejected.
export function authorizedCollector(provided:string|null,secretsJson:string|undefined):boolean {
 if(!provided?.startsWith('sb_secret_'))return false;
 let keys:unknown;try{keys=JSON.parse(secretsJson??'{}');}catch{return false;}
 if(!keys||typeof keys!=='object'||Array.isArray(keys))return false;
 const supplied=new TextEncoder().encode(provided);
 return Object.values(keys).some(key=>{if(typeof key!=='string'||!key.startsWith('sb_secret_'))return false;const expected=new TextEncoder().encode(key);return supplied.byteLength===expected.byteLength&&timingSafeEqual(supplied,expected);});
}
