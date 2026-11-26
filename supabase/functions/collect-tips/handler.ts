import {authorizedCollector} from './authorize.ts';
import {createWebCollector,WebCollectionError} from './web.ts';
import {normalize} from './normalizer.ts';

// Called by the scheduled backend, never by the browser. Fixed source and Seoul region.
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return Response.json({code:'METHOD_NOT_ALLOWED'},{status:405});
 const secretJson=Deno.env.get('SUPABASE_SECRET_KEYS');
 if(!authorizedCollector(req.headers.get('apikey'),secretJson))return Response.json({code:'UNAUTHORIZED'},{status:401});
 const region=Deno.env.get('SB_REGION');
 if(region!=='ap-northeast-2')return Response.json({code:'SEOUL_REGION_REQUIRED',region},{status:503});
 try{
  const batch=await createWebCollector('tips').fetchList(1,30);
  if(!batch.records.length)throw new WebCollectionError('ZERO_RECORDS');
  const records=batch.records.map(raw=>normalize('tips',raw));
  const key=JSON.parse(secretJson!)['default']??req.headers.get('apikey');
  const r=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/ingest_catalog',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_source:'tips',records}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error('DATABASE_OPERATION_FAILED');
  return Response.json({source:'tips',region,received:records.length,result:await r.json()});
 }catch(e){const code=e instanceof WebCollectionError?e.code:'REGIONAL_COLLECTION_FAILED';console.error(code);return Response.json({code,region},{status:502});}
});
