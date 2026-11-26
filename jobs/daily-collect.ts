import {createCollector,type SourceCode,CollectionError,WEB_SOURCES,WebCollectionError} from '@withbiz/collectors';
import {normalize} from '@withbiz/normalizer';
import {backend,check} from './backend';
import {collectTipsInSeoul} from './tips-regional';
const db=backend();const source=(process.env.COLLECTION_SOURCE||'mss') as SourceCode;
// These two registry entries use exactly the same official index. Fetch it once.
const sources:SourceCode[]=source==='sbiz24'||source==='semas'?['sbiz24','semas']:[source];
if(!['mss','bizinfo','kstartup',...Object.keys(WEB_SOURCES)].includes(source))throw Error('INVALID_SOURCE');
const key=process.env[source==='mss'?'MSS_API_KEY':source==='bizinfo'?'BIZINFO_API_KEY':'KSTARTUP_API_KEY'];
if(!key&&!(source in WEB_SOURCES)){console.log('Collection skipped: provider key not configured');process.exit(0);}
try{
 if(source==='tips'&&process.env.TIPS_COLLECTION_MODE!=='direct'){
  console.log(await collectTipsInSeoul(process.env.SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!));
 }else{
 const collector=createCollector(source,key??'');let total=0;
 for(let page=1;page<=100;page++){
  const batch=await collector.fetchList(page,100);if(!batch.records.length)break;
  for(const target of sources){
   const records=batch.records.map(raw=>normalize(target,raw));
   const result=await db.rpc('ingest_catalog',{records,p_source:target});check(result.error);
   console.log({source:target,page,received:records.length,result:result.data});
  }
  total+=batch.records.length;if(page*100>=batch.total)break;
 }
 if(!total)throw new CollectionError('ZERO_RECORDS');
 }
 for(const target of sources)check((await db.rpc('finish_collection_requests',{p_source:target,p_success:true})).error);
}catch(e){const code=e instanceof CollectionError||e instanceof WebCollectionError?e.code:'COLLECTION_FAILED';for(const target of sources){await db.rpc('record_collection_failure',{p_source:target,p_code:code});await db.rpc('finish_collection_requests',{p_source:target,p_success:false});}console.error(code);process.exitCode=1;}
