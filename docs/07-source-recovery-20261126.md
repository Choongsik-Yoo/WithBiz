# TIPS·SEMAS 수집 복구 (2026-11-26)

## 확인한 원인

- TIPS는 11월 18일까지 성공한 뒤 19일부터 GitHub Actions에서 HTTP 403을 반환했다. 26일 원격 진단 실행 `45787274187`에서 공식 공개 API가 `해외 IP에서는 접속할 수 없습니다.`라고 명시했다. 같은 URL은 국내 PC에서 HTTP 200이었다. 반복 재시도나 파서 변경으로 해결할 문제가 아니다.
- SEMAS는 25일 `NETWORK_OR_TIMEOUT`이 있었고, 26일 낮 12시 22분에는 이미 12건 수집에 성공했다. 기존 `/index.jsp`는 현재 `/web/main/index.kmdc`로 리다이렉트한다. 소상공인24와 SEMAS가 동일 페이지를 별도 작업에서 중복 요청하고 있었다.

## 변경

- TIPS의 실제 수집·정규화·저장을 Supabase 서울(`ap-northeast-2`) Edge Function `collect-tips`에서 실행한다. GitHub 일정은 그대로 두고 서버 비밀키로 이 함수를 호출한다. 서울 지역이 아니면 공식 사이트 요청 전에 실패한다. 해외 프록시나 캐시 공고로 성공을 대신 표시하지 않는다.
- 함수는 요청의 `apikey`가 플랫폼의 `SUPABASE_SECRET_KEYS`에 포함된 서버 비밀키인지 직접 검증한다. 새 비밀키는 JWT가 아니므로 플랫폼 JWT 검증 대신 이 인증을 사용한다. 익명·공개키·위조키를 허용하지 않는다. 고정 TIPS 출처만 처리하고 임의 URL이나 SQL을 입력받지 않는다.
- `scripts/prepare-tips-edge.mjs`가 저장소의 실제 수집기·정규화 코드를 배포 파일로 구성한다. 어댑터 사본을 따로 유지하지 않는다. 수집기/정규화 코드 변경 시 이 스크립트를 다시 실행하고 `.supabase/tips-edge-files.json`의 파일들을 MCP `deploy_edge_function`으로 재배포한다. 진입점 `handler.ts`, import map `deno.json`, 자체 인증 사용으로 `verify_jwt=false`를 설정한다. 생성 산출물과 비밀키는 커밋하지 않는다.
- SEMAS는 현재 공식 주소에 직접 요청한다. 이 출처만 요청 제한을 20초에서 45초로 늘리고 일시적 네트워크 오류에 1초·2초 간격 재시도를 적용한다. 403 같은 접근 거부는 반복 재시도하지 않는다.
- SEMAS/소상공인24는 한 번 읽은 목록으로 두 출처 이력을 저장한다. 같은 공고는 기존 `sbiz24` 정규 키로 통합한다. 실패하면 두 출처 모두 실패 상태로 기록한다.
- 수집 코드 변경 시 GitHub 수집 작업을 즉시 실행하도록 연결했다. 기존 일일 일정은 유지한다. 수동 HTTP 진단 워크플로도 추가했다(비밀키나 성공 응답 본문은 출력하지 않음).

## 검증

- 국내 PC 복구 수집 TIPS 17건 성공.
- 서울 Edge 실행도 TIPS 17건 수집·저장 성공, 응답 지역 `ap-northeast-2` 확인.
- SEMAS/소상공인24 각 12건 저장 성공(원천 요청은 한 번).
- 재수집 신규 0건·변경 0건으로 중복 생성 없음.
- 실제 함수에서 비밀키 없음/공개키/위조키 401, 서울 외 지역 503 확인.
- 회귀 테스트 21개 및 TypeScript 검사 통과. 기존 공고를 삭제하거나 권한 정책을 변경하지 않았다.
- GitHub 수집 실행 `45788689072`의 TIPS 작업 `139801918018`이 서울 지역에서 17건 저장에 성공했다. 소상공인24 통합 작업도 성공했다. 배포 실행 `45788688827` 성공 및 공개 앱의 세 출처 ‘수집 중’ 표시를 확인했다.
- 최종 출처 상태 증거: `docs/evidence/source-recovery-20261126.json`.

참고: [Supabase 지역 지정](https://supabase.com/docs/guides/functions/regional-invocation), [서버 키와 함수 인증](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).
