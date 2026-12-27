import type {Announcement,CompanyInput} from '@withbiz/shared';

interface Sector{id:string;label:string;codes:(code:string)=>boolean;words:RegExp}
const prefix=(...values:string[])=>(code:string)=>values.some(p=>code.startsWith(p));
const sectors:Sector[]=[
 {id:'it',label:'컴퓨터·전자·소프트웨어',codes:prefix('26','582','62','63','46510','47311'),words:/컴퓨터|소프트웨어|정보통신|정보기술|시스템\s*통합|전자\s*부품|반도체|통신장비|\b(?:ICT|IT|SW)\b/i},
 {id:'agriculture',label:'농림·축산',codes:prefix('01','02'),words:/농업|농가|농림|축산|임업|농산물|농식품|스마트팜/},
 {id:'fishery',label:'수산·어업',codes:prefix('03'),words:/어업|어가|수산|양식업|수산물/},
 {id:'food',label:'식품·음료',codes:prefix('10','11','4632','4721'),words:/식품|음료|식료품|식음료|식품가공|\bF&B\b|FOODEX/i},
 {id:'fashion',label:'섬유·의류·가죽',codes:prefix('13','14','15'),words:/섬유|의류|패션|가죽|봉제|신발/},
 {id:'beauty',label:'화장품',codes:prefix('2042'),words:/화장품|뷰티|코스메틱/},
 {id:'tourism',label:'숙박·여행',codes:prefix('55','79'),words:/숙박|관광|여행업|호텔|여행사/},
 {id:'restaurant',label:'음식점·외식',codes:prefix('56'),words:/음식점|외식|식당|카페|제과점/},
 {id:'content',label:'출판·영상·콘텐츠',codes:c=>(c.startsWith('58')&&!c.startsWith('582'))||prefix('5821','59','60','90','91')(c),words:/방송콘텐츠|콘텐츠(?:해외유통|수출)|콘텐츠.{0,8}(?:기업|업체|제작사|스타트업)|출판|방송사|영상\s*제작|애니메이션|영화\s*제작|공연\s*기획|게임\s*기업/},
 {id:'medical',label:'의약·의료',codes:prefix('21','27','86'),words:/의약|의료|병원|제약|바이오/},
 {id:'construction',label:'건설',codes:prefix('41','42'),words:/건설업|건설기업|건설업체|건설\s*공사/},
 {id:'logistics',label:'운송·물류',codes:prefix('49','50','51','52','53'),words:/물류\s*(?:기업|업체|사업자)|운송업|운수업|해운업|택배업/},
];
export interface IndustryRelevance{tier:number;label:string;reason:string;evidence:string;excluded:boolean;companyIndustries:string[]}
export function companyIndustries(company:Pick<CompanyInput,'ksic_codes'>):string[]{
 const result=sectors.filter(s=>company.ksic_codes.some(s.codes)).map(s=>s.label);
 if(company.ksic_codes.some(c=>Number(c.slice(0,2))>=10&&Number(c.slice(0,2))<=34))result.push('제조업');
 return [...new Set(result)];
}
const digital=/컴퓨터|소프트웨어|디지털|스마트|인공지능|데이터|클라우드|정보화|자동화|\b(?:AI|AX|ICT|IT|SW|IoT)\b/i;
const supplier=/공급\s*(?:기업|업체|기관|사)|수행\s*(?:기업|업체|기관|사)|솔루션\s*(?:기업|업체)|솔루션.{0,15}(?:보유|개발|공급).{0,10}기업|개발\s*(?:기업|업체)|컨소시엄/i;
const general=/전\s*업종|업종\s*무관|업종\s*제한\s*없|모든\s*(?:업종|기업)|전\s*산업/;
const clean=(value:string)=>value.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
export function targetText(a:Pick<Announcement,'summary_text'>):string{
 const summary=(a.summary_text??'').replace(/<br\s*\/?>|<\/p>/gi,'\n').replace(/<[^>]*>/g,' ');
 return summary.match(/(?:지원\s*대상|신청\s*대상|모집\s*대상|참여\s*대상|신청\s*자격)\s*[:：]?\s*([^☞\n]{5,300})/)?.[1]??summary.match(/☞\s*([^☞\n]{5,300})/)?.[1]??'';
}
export function assessIndustry(company:CompanyInput,a:Pick<Announcement,'title'|'summary_text'>):IndustryRelevance{
 const title=clean(a.title??''),target=targetText(a);
 const own=sectors.filter(s=>company.ksic_codes.some(s.codes)),labels=companyIndustries(company),manufacturing=labels.includes('제조업');
 const result=(tier:number,label:string,reason:string,evidence=''):IndustryRelevance=>({tier,label,reason,evidence,excluded:tier<0,companyIndustries:labels});
 if(!company.ksic_codes.length)return result(0,'업종 확인 필요','등록된 KSIC 코드가 없어 업종 제외를 적용하지 않습니다.');
 if(!labels.length)return result(0,'업종 확인 필요','현재 분류표로 확정할 수 없는 업종입니다. 관심 분야를 기준으로 검토하세요.');
 const targetSectors=sectors.filter(s=>s.words.test(target)),titleSectors=sectors.filter(s=>s.words.test(title));
 const broadTarget=/중소\s*기업|수출\s*기업|수출\s*중소기업|일반\s*기업|전\s*업종|모든\s*기업/.test(target);
 const audience=targetSectors.length?targetSectors:broadTarget?[]:titleSectors;
 const shared=(audience.length?audience:titleSectors).filter(s=>own.some(o=>o.id===s.id));
 const supplierContext=supplier.test(title+' '+target)&&digital.test(title+' '+target)&&own.some(s=>s.id==='it');
 const allIndustries=general.test(title+' '+target);
 // Explicit, incompatible industry audience. Generic manufacturing alone is not a narrow sector.
 // With coarse/multi-sector codes or supplier opportunities, keep a review candidate.
 const mixedExclusion=/(?:제외|불가|아닌|미해당)/.test(target);
 if(audience.length&&!shared.length&&!allIndustries&&!supplierContext&&own.length&&!mixedExclusion){
  return result(-1,'업종 무관 · 제외',`공고의 ${audience.map(s=>s.label).join('·')} 주제가 등록 업종(${labels.join('·')})과 다릅니다.`,targetSectors.length?target:title);
 }
 const specialist=/양자|\bquantum\b/i.test(title)?'양자':/반도체/.test(title)&&!company.ksic_codes.some(prefix('261'))?'반도체':'';
 if(specialist&&![...company.interests,...company.needs].some(word=>word.includes(specialist))){
  return result(0,'전문 분야 확인',`${specialist} 전문 분야는 현재 프로필에 없어 우선순위를 낮췄습니다. 수행 역량 확인 후 검토할 후보로 유지합니다.`,title);
 }
 if(shared.length){
  if(shared.every(s=>s.id==='it')){
   const hardware=company.ksic_codes.some(prefix('263','46510','47311'));
   const software=company.ksic_codes.some(prefix('582','62','63'));
   const ownText=title+' '+target;
   const direct=(hardware&&/컴퓨터|주변\s*(?:장치|기기)|전산\s*장비|하드웨어|서버|\bPC\b/i.test(ownText))||(software&&/소프트웨어|프로그래밍|정보\s*시스템|시스템\s*통합|\b(?:SW|IT|ICT)\b/i.test(ownText));
   if(!direct)return result(2,'전자·디지털 연관','컴퓨터 업종과 연관된 전자·ICT 주제입니다. 세부 대상 업종과 수행 역량을 확인하세요.',targetSectors.length?target:title);
  }
  return result(3,'업종 직접 관련',`${shared.map(s=>s.label).join('·')} 관련 공고입니다. 등록 KSIC ${company.ksic_codes.join(', ')} 기준입니다.`,targetSectors.length?target:title);
 }
 if(supplierContext)return result(2,'공급·수행 기회',`타 산업의 디지털 공급·수행 기업 모집입니다. 참여 역할을 확인하세요.`,title);
 if(digital.test(title)&&own.some(s=>s.id==='it'))return result(2,'디지털 연관',`컴퓨터·전자·소프트웨어 업종과 연결되는 디지털·기술 공고입니다.`,title);
 if(/제조업|제조\s*기업|제조\s*중소기업/.test(title+' '+target)&&manufacturing)return result(2,'제조업 연관','등록된 제조업 코드에 해당하는 공통 제조 지원 후보입니다.',target||title);
 if(audience.length&&!shared.length)return result(0,'대상 업종 검토','업종 범위가 불명확하여 제외하지 않았습니다. 대상과 참여 역할을 확인하세요.',target||title);
 return result(1,'공통 지원','특정 타 업종으로 제한된 근거가 없어 공통 지원 후보로 유지합니다.',target);
}
