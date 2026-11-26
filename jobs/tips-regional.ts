import {WebCollectionError} from '@withbiz/collectors';
export async function collectTipsInSeoul(url:string,key:string){
 const r=await fetch(new URL('/functions/v1/collect-tips',url),{method:'POST',headers:{apikey:key,'x-region':'ap-northeast-2','Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(140000)});
 let data:any;try{data=await r.json();}catch{throw new WebCollectionError('INVALID_REGIONAL_RESPONSE');}
 if(!r.ok)throw new WebCollectionError(typeof data.code==='string'&&/^[A-Z_0-9]+$/.test(data.code)?data.code:'REGIONAL_HTTP_'+r.status);
 if(data.region!=='ap-northeast-2'||data.source!=='tips'||!Number.isInteger(data.received)||data.received<1||data.result?.received!==data.received)throw new WebCollectionError('INVALID_REGIONAL_RESPONSE');
 return data;
}
