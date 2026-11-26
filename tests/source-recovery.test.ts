import {afterEach,describe,it,expect,vi} from 'vitest';
import {createCollector} from '@withbiz/collectors';
import {authorizedCollector} from '../supabase/functions/collect-tips/authorize';
import {collectTipsInSeoul} from '../jobs/tips-regional';
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
describe('source collection recovery',()=>{
 it('retries a SEMAS timeout using the canonical address and a 45 second request budget',async()=>{
  vi.useFakeTimers();const timeout=vi.spyOn(AbortSignal,'timeout');const fetcher=vi.fn().mockRejectedValueOnce(new DOMException('timed out','TimeoutError')).mockResolvedValue(new Response('<a href="https://www.sbiz24.kr/#/pbanc/857">실제 소상공인 지원사업 모집</a>'));
  vi.stubGlobal('fetch',fetcher);const result=createCollector('semas','').fetchList(1,30);await vi.runAllTimersAsync();expect((await result).records).toHaveLength(1);expect(fetcher).toHaveBeenCalledTimes(2);expect(String(fetcher.mock.calls[0][0])).toBe('https://www.semas.or.kr/web/main/index.kmdc');expect(timeout).toHaveBeenCalledWith(45000);
 });
 it('does not retry an access denial or return stale successful records',async()=>{const f=vi.fn().mockResolvedValue(new Response('Access denied',{status:403}));vi.stubGlobal('fetch',f);await expect(createCollector('tips','').fetchList(1,30)).rejects.toMatchObject({code:'HTTP_403'});expect(f).toHaveBeenCalledTimes(1);});
 it('requires a configured server secret and rejects publishable, missing, or forged keys',()=>{const secrets=JSON.stringify({default:'sb_secret_test_server_only'});expect(authorizedCollector('sb_secret_test_server_only',secrets)).toBe(true);for(const key of [null,'sb_publishable_test','sb_secret_wrong'])expect(authorizedCollector(key,secrets)).toBe(false);expect(authorizedCollector('sb_secret_test_server_only','invalid json')).toBe(false);});
 it('invokes the Seoul worker with only a secret API header and validates actual region and ingest count',async()=>{const f=vi.fn().mockResolvedValue(new Response(JSON.stringify({source:'tips',region:'ap-northeast-2',received:17,result:{received:17,new:0}})));vi.stubGlobal('fetch',f);expect((await collectTipsInSeoul('https://example.supabase.co','sb_secret_test')).received).toBe(17);const headers=f.mock.calls[0][1].headers;expect(headers['x-region']).toBe('ap-northeast-2');expect(headers.apikey).toBe('sb_secret_test');expect(headers.Authorization).toBeUndefined();});
 it('rejects a regional response that did not execute in Seoul',async()=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({source:'tips',region:'us-west-2',received:17,result:{received:17}}))));await expect(collectTipsInSeoul('https://example.supabase.co','sb_secret_test')).rejects.toMatchObject({code:'INVALID_REGIONAL_RESPONSE'});});
});
