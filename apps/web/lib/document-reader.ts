import type {DocumentPage} from '../../../packages/shared/src/workbench';
import {config} from './config';
export async function readDocument(blob:Blob,name:string,progress:(message:string)=>void,signal:AbortSignal,allowOcr=true):Promise<{pages:DocumentPage[];warnings:string[]}>{
 const base=config.basePath+'/vendor',pages:DocumentPage[]=[],warnings:string[]=[];let ocr:any;
 const cancelled=()=>{if(signal.aborted)throw Error('분석을 취소했습니다. 원본 파일은 문서함에 보관됩니다.');};
 async function recognize(image:any){cancelled();if(!ocr){progress('한글·영문 OCR 엔진을 준비합니다. 첫 실행은 시간이 걸릴 수 있습니다.');const {createWorker}=await import('tesseract.js');ocr=await createWorker(['kor','eng'],1,{workerPath:base+'/ocr-worker.min.js',corePath:base+'/ocr-core',langPath:'https://tessdata.projectnaptha.com/4.0.0',logger:m=>{if(m.status==='recognizing text')progress(`이미지 글자 인식 ${Math.round(m.progress*100)}%`);}});signal.addEventListener('abort',()=>{void ocr?.terminate();},{once:true});}const {data}=await ocr.recognize(image);return String(data.text??'');}
 try{
  cancelled();if(/\.hwpx$/i.test(name)){
   progress('HWPX 본문을 읽고 있습니다.');const {unzipSync,strFromU8}=await import('fflate');let total=0;const files=unzipSync(new Uint8Array(await blob.arrayBuffer()),{filter:f=>{if(!/^Contents\/section\d+\.xml$/i.test(f.name))return false;total+=f.originalSize;if(total>16000000||f.originalSize>4000000)throw Error('HWPX 압축 해제 크기가 너무 큽니다. PDF로 변환해 주세요.');return true;}});
   const names=Object.keys(files).sort((a,b)=>Number(a.match(/\d+/)?.[0])-Number(b.match(/\d+/)?.[0]));if(!names.length)throw Error('HWPX 본문을 찾지 못했습니다. PDF로 변환해 주세요.');if(names.length>60)throw Error('60개 구역 이하의 문서를 사용하세요.');
   for(let i=0;i<names.length;i++){cancelled();const xml=strFromU8(files[names[i]]);if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('지원하지 않는 XML 선언입니다.');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('HWPX 본문 형식 오류입니다.');const lines=[...doc.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent??'').join(' ')).filter(Boolean);pages.push({page:i+1,label:`HWPX 구역 ${i+1} (인쇄 쪽수 아님)`,text:lines.join('\n').slice(0,50000),method:'text'});}
   warnings.push('HWPX는 구역 단위 근거입니다. 실제 인쇄 쪽수와 다를 수 있으며 이미지·복잡한 표는 원문을 확인하세요.');
  }else if(/\.pdf$/i.test(name)){
   const pdfjs=await import('pdfjs-dist');pdfjs.GlobalWorkerOptions.workerSrc=base+'/pdf.worker.min.mjs';const loading=pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),cMapUrl:base+'/cmaps/',cMapPacked:true,standardFontDataUrl:base+'/standard_fonts/'});
   const abort=()=>{void loading.destroy();};signal.addEventListener('abort',abort,{once:true});const pdf=await loading.promise;let scans=0;
   try{if(pdf.numPages>60)throw Error('60쪽 이하의 PDF를 사용하세요. 긴 문서는 나누어 올려 주세요.');for(let n=1;n<=pdf.numPages;n++){cancelled();progress(`PDF ${n}/${pdf.numPages}쪽을 읽고 있습니다.`);const page=await pdf.getPage(n),textContent=await page.getTextContent();let text='',lastY:number|null=null;
     for(const item of textContent.items){if(!('str'in item))continue;const y=item.transform[5];if(lastY!==null&&Math.abs(lastY-y)>3)text+='\n';text+=item.str+' ';if(item.hasEOL)text+='\n';lastY=y;}
     let method:'text'|'ocr'='text';if(text.trim().length<40){if(allowOcr&&scans<10){scans++;const viewport=page.getViewport({scale:Math.min(2,2200/page.getViewport({scale:1}).width,3000/page.getViewport({scale:1}).height)}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);try{await page.render({canvas,canvasContext:canvas.getContext('2d')!,viewport}).promise;text=await recognize(canvas);method='ocr';warnings.push(`${n}쪽은 OCR 결과입니다. 숫자·표·마감 시각을 원문과 대조하세요.`);}catch(e){cancelled();warnings.push(`${n}쪽 OCR 실패: 직접 원문 확인이 필요합니다.`);}finally{canvas.width=0;canvas.height=0;}}else warnings.push(`${n}쪽은 이미지 또는 글자가 적은 페이지입니다. OCR 한도(10쪽) 초과 또는 OCR 꺼짐으로 확인이 필요합니다.`);}
     if(text.trim().length<20)warnings.push(`${n}쪽에서 충분한 글자를 읽지 못했습니다.`);pages.push({page:n,label:`PDF ${n}쪽`,text:text.slice(0,50000),method});page.cleanup();}
   }finally{signal.removeEventListener('abort',abort);await loading.destroy();}
  }else if(/\.(png|jpe?g)$/i.test(name)){if(!allowOcr)throw Error('이미지 문서는 OCR을 켜 주세요.');const url=URL.createObjectURL(blob);try{pages.push({page:1,label:'이미지 1',text:(await recognize(url)).slice(0,50000),method:'ocr'});}finally{URL.revokeObjectURL(url);}warnings.push('이미지 OCR 결과입니다. 원문과 대조하세요.');}
  else throw Error('PDF·HWPX·PNG·JPG 분석만 지원합니다.');
  if(!pages.some(p=>p.text.trim().length>=20))throw Error('읽을 수 있는 본문이 없습니다. OCR 또는 PDF 변환 후 다시 시도하세요.');cancelled();return {pages,warnings};
 }finally{if(ocr)await ocr.terminate().catch(()=>{});}
}
