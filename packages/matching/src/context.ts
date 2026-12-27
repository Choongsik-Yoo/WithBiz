import {REGIONS,type Announcement,type CompanyInput} from '@withbiz/shared';
import {interestKeywords,matchesKeyword} from '../../shared/src/text-match';
import {targetText} from './industry';
const aliases:Record<string,string>={서울특별시:'서울',부산광역시:'부산',대구광역시:'대구',인천광역시:'인천',광주광역시:'광주',대전광역시:'대전',울산광역시:'울산',세종특별자치시:'세종',경기도:'경기',강원특별자치도:'강원',강원도:'강원',충청북도:'충북',충청남도:'충남',전북특별자치도:'전북',전라북도:'전북',전라남도:'전남',경상북도:'경북',경상남도:'경남',제주특별자치도:'제주'};
const cities:Record<string,string>={시흥:'경기',수원:'경기',화성:'경기',용인:'경기',성남:'경기',안산:'경기',부천:'경기',고양:'경기',안양:'경기',파주:'경기',김포:'경기',평택:'경기',창원:'경남',김해:'경남',진주:'경남',양산:'경남',전주:'전북',군산:'전북',익산:'전북',여수:'전남',순천:'전남',목포:'전남',포항:'경북',구미:'경북',경주:'경북',천안:'충남',아산:'충남',청주:'충북',충주:'충북',춘천:'강원',원주:'강원',강릉:'강원'};
function mentionedRegions(text:string):string[]{let s=text;for(const [long,short]of Object.entries(aliases))s=s.replaceAll(long,short);return REGIONS.filter(r=>new RegExp(`(?:^|[^가-힣])${r}(?:$|[^가-힣]|시|지역|소재|이전)`).test(s));}
export interface RecommendationContext{otherRegion:boolean;regionReason:string;penalty:number;audienceReasons:string[];keywordMatches:string[];boost:number;boostReasons:string[]}
export function recommendationContext(c:CompanyInput,a:Announcement,now=new Date()):RecommendationContext{
 const title=a.title??'',target=targetText(a);let otherRegion=false,regionReason='',penalty=0;
 const head=title.match(/^\s*[\[【(]([^\]】)]+)[\]】)]/)?.[1]??'';
 let normalizedHead=head;for(const [long,short]of Object.entries(aliases))normalizedHead=normalizedHead.replaceAll(long,short);
 const headRegions=REGIONS.filter(r=>normalizedHead.includes(r));
 if(headRegions.length&&!headRegions.includes(c.sido)&&!head.includes('전국')){otherRegion=true;regionReason=`제목 머리말의 ${headRegions.join('·')} 지역 공고입니다. ${c.sido} 기업의 신청·이전 가능 여부를 확인하세요.`;}
 if(!otherRegion&&target&&!/전국|전\s*지역/.test(target)){
  const targetRegions=mentionedRegions(target).filter(r=>new RegExp(`${r}.{0,25}(?:소재|이전)|(?:소재|이전).{0,25}${r}`).test(target));
  if(targetRegions.length&&!targetRegions.includes(c.sido)){otherRegion=true;regionReason=`지원 대상에 ${targetRegions.join('·')} 소재·이전 조건이 있습니다.`;}
 }
 if(!otherRegion&&a.regions.length&&!a.region_estimated&&!a.regions.includes('전국')&&!a.regions.includes(c.sido)){otherRegion=true;regionReason='공고에 지정된 지역이 기업 소재지와 다릅니다.';}
 if(!otherRegion&&!headRegions.length){
  let hints=mentionedRegions(title);for(const [city,region]of Object.entries(cities))if(new RegExp(`${city}시|in\\s*${city}`,'i').test(title))hints.push(region);
  if(hints.length&&!hints.includes(c.sido)){penalty+=1200;regionReason=`제목에 ${[...new Set(hints)].join('·')} 지역 표시가 있어 순위를 낮췄습니다. 실제 대상 지역을 확인하세요.`;}
 }
 const audienceReasons:string[]=[];const supplier=/공급\s*기업|수행\s*기업|솔루션\s*기업/.test(title+' '+target);
 const smallOnly=/소상공인/.test(target||title)&&!/(?:중소기업|중견기업|소기업)/.test(target)&&!supplier;
 if(smallOnly&&c.size!=='소상공인'){penalty+=1800;audienceReasons.push(`소상공인 대상입니다. 등록 기업 규모(${c.size})${c.employees===null?'':`·근로자 ${c.employees}명`}와 달라 우선순위를 낮췄습니다.`);}
 const startup=/창업기업|초기\s*창업|예비\s*창업/.test(target||title);
 if(startup&&!supplier){const years=target.match(/(?:업력|설립|창업).{0,8}(\d{1,2})\s*년\s*이내/)?.[1];const limit=years?Number(years):7;const age=c.founded_on?(now.getTime()-Date.parse(c.founded_on))/(365.2425*86400000):null;if(age===null||age>limit){penalty+=1500;audienceReasons.push('창업기업 대상입니다. 등록 설립일과 공고의 업력 기준을 확인하도록 순위를 낮췄습니다.');}}
 const text=title+' '+target;const keywordMatches=interestKeywords(c).filter(word=>matchesKeyword(text,word));
 const rd=/중소기업.{0,15}기술\s*개발|기술\s*개발.{0,15}(?:지원|통합)|신성장.{0,15}혁신기업|연구\s*개발|\bR\s*&\s*D\b/i.test(title);
 const rdInterest=c.interests.includes('기술')||c.needs.includes('기술')||interestKeywords(c).some(k=>/R&D|연구개발|기술개발/i.test(k));
 const boostReasons:string[]=[];let boost=Math.min(keywordMatches.length,3)*3000;if(keywordMatches.length)boostReasons.push(`관심 키워드 일치: ${keywordMatches.join(' · ')}`);
 if(rd&&rdInterest){const generalSME=/중소기업.{0,15}기술\s*개발|신성장.{0,15}혁신기업/.test(title);boost+=generalSME?1800:300;boostReasons.push('기술·R&D 관심에 맞는 기술개발·혁신기업 공고를 우선 검토합니다.');}
 return {otherRegion,regionReason,penalty,audienceReasons,keywordMatches,boost,boostReasons};
}
