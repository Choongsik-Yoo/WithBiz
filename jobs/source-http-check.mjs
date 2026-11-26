// Public endpoint diagnostics only: no API keys, cookies, or response bodies are logged.
for (const url of ['https://jointips.or.kr/contents/news/partner','https://jointips.or.kr/api/cms/bbs/1321/board/public/2evxEE','https://www.semas.or.kr/web/main/index.kmdc']) {
 const started=Date.now();try {const r=await fetch(url,{headers:{'User-Agent':'WithBizAI/0.1 (+https://github.com/Choongsik-Yoo/WithBiz)'},signal:AbortSignal.timeout(45000)});const body=await r.text();console.log({url,status:r.status,elapsedMs:Date.now()-started,server:r.headers.get('server'),contentType:r.headers.get('content-type'),bytes:body.length,reason:r.ok?'OK':body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,500)});}catch(e){console.log({url,elapsedMs:Date.now()-started,error:e.name,cause:e.cause?.code});}
}
