# 04. 검토 (보안·코드)

검토일 2026-12-16 · 회차 1 · 대상: main (f41b483 병합 이후)

## 결과 요약
| 등급 | 건수 | 비고 |
|---|---|---|
| CRITICAL | 0 | |
| HIGH | 0 | |
| MEDIUM | 1 | 보안 헤더 없음 -> 이번 회차에 해결 |
| LOW/정보 | 3 | 아래 참고 |

게이트(CRITICAL·HIGH 0건): **통과**.

## 보안 점검 (ecc:security-review 체크리스트 적용)
| 항목 | 결과 | 근거 |
|---|---|---|
| 하드코딩 시크릿 | 통과 | `git grep` 로 key/secret/token/password 대입 패턴 0건. 저장소의 PSK는 `labonly-psk-*` 랩 전용 더미이며 README·.env.example에 명시 |
| 입력 검증 | 해당 없음(정적 포털, 사용자 입력 없음). 라우트 파라미터는 `generateStaticParams`+`dynamicParams=false`, 증거 ID는 `^[A-Za-z0-9_-]+$` 검증 |
| SQL 주입 | 해당 없음 (DB 없음) |
| 인증·인가·CSRF·레이트리밋 | 해당 없음 (인증·API 라우트 없음) |
| XSS | 통과 | `dangerouslySetInnerHTML` 0건, 증거/설정 텍스트는 React 텍스트 노드(<pre>)로만 렌더 |
| 명령 주입 | 통과 | `harness/docker.ts`는 `execFile` argv 배열만 사용, 노드 14종 허용목록 검증(테스트: `evil; rm -rf /` 거부). `shell: true` 없음 |
| 경로 조작 | 통과 | `loadEvidence` ID 정규식, `listDeviceFiles`는 메모리 맵 조회, `sync-downloads`는 고정 디렉터리만 복사 |
| 의존성 | 통과 | `npm audit --omit=dev`: 0 vulnerabilities. 락 파일 커밋됨 |
| 민감정보 노출 | 통과 | 오류 상세는 증거에 기록되나 시크릿 없음. 포털 오류 페이지는 한국어 일반 문구 |
| 보안 헤더 | **MEDIUM → 해결** | `next.config.ts`에 nosniff / X-Frame-Options DENY / Referrer-Policy / Permissions-Policy 추가, E2E 테스트로 검증 |
| 컨테이너 권한 | 정보 | `.devcontainer`는 `privileged: true`(컨테이너랩 필수). 런북에 명시. 외부 설치 스크립트(containerlab.dev)는 미고정 |

## 코드 리뷰
- 태스크마다 스펙·품질 리뷰를 수행했고(수정 라운드 포함), 최종 전체 브랜치 리뷰(opus)에서 Important 4건과 병합 전 수정 대상 마이너 3건이 나와 한 번의 수정 웨이브로 해결, 범위 한정 재리뷰 승인.
- 3단계 리뷰에서 다루지 않은 항목은 `ecc:code-review` 대신 위 보안 점검과 병합 후 재실행(typecheck/테스트/빌드/E2E)으로 보완.

## 남은 LOW/정보 항목
1. CSP 미적용: Next 하이드레이션 인라인 스크립트 때문에 nonce 없이 엄격한 CSP를 둘 수 없다. 정적 열람용이고 사용자 입력이 없어 위험이 낮아 이연.
2. 랩 런타임 동작은 실행 전이라 보안·기능 모두 미검증(05-test-report 참고).
3. `sync-downloads`가 더미 PSK가 든 설정을 공개 다운로드로 노출(랩 전용 더미, 문서화됨). 실제 키로 바꾸면 안 된다.
