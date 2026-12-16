# 05. 테스트 보고서

실행일 2026-12-16 · 회차 1 · 환경: Windows 11, Node v24.21, 위 모든 수치는 이 보고서 작성 시점에 실제로 실행한 명령 출력이다.

## 검증한 것 (실제 출력)
| 항목 | 명령 | 결과 |
|---|---|---|
| 단위·통합 | `npm run test:cov` | 9 파일, **112 tests passed** |
| 커버리지 | 동일 | Statements **93.24%**, Branches 85.84%, Functions 100%, Lines 96.71% (게이트 80% 이상 충족) |
| 타입 검사 | `npm run typecheck` | exit 0 |
| 설정 정적 검증 | `npm run validate` | `OK: lab 정적 검증 통과 (8개 검사)` |
| 정적 빌드 | `npm run build` | exit 0, 27개 정적 페이지 생성 |
| E2E (Edge 채널) | `$env:PW_CHANNEL='msedge'; npx playwright test` | **30 passed** (페이지 렌더, 404, 다운로드 200, 접근성 스모크, 모바일 가로 넘침, 보안 헤더) |
| 보안 점검 | `npm audit --omit=dev` | 0 vulnerabilities (상세는 04-review.md) |
| 정적 결함 재현 | `tools/validate/scenarios.test.ts` | F2~F5의 결함 치환이 각각 예상 검사(ospfTimers, ipsecPeerMatch, aclOrder, natExemption)에 걸림. 정상 설정은 0건 |

커버리지 대상은 `harness/`, `src/lib/`, `tools/validate/`이다. 포털 `.tsx` 페이지는 단위 커버리지에 포함되지 않고 E2E로 검증했다.

## 눈으로 확인한 것 (앱 내 브라우저, `next start` 로컬)
- 라이트 모드 1280px `/topology`: 구성도, 범례, 실선(WAN)/점선(터널) 구분, 노드 라벨 정상. 사소한 점: WAN 서브넷 라벨이 선과 약간 겹치고, 본사-지사2 터널 호가 지사1 액세스 링크와 교차해 보임(기능 문제 없음).
- 모바일 375px `/scenarios/F2`: 미실행 배지, 요약, 주의 문구, 진단 명령 표 시작부 정상, 가로 넘침 없음.
- 색 대비는 토큰 검토로만 판단했고 측정하지 않음.

## 검증하지 못한 것 (검증 불가)
핵심 한계: **가상망을 실제로 띄우지 못했다.** 따라서 `evidence/`는 비어 있고 포털의 장애 리포트 5건은 모두 "미실행"으로 표시된다. 실행하지 않은 출력은 어디에도 만들어 넣지 않았다.

| 검증 불가 항목 | 이유 | 사용자가 확인하는 방법 |
|---|---|---|
| containerlab 배포, Dockerfile 빌드(Alpine 패키지명, charon 경로, `frrinit.sh` 경로) | 이 PC에서 containerlab 미실행, 사용자가 로컬 설치를 원치 않음 | Codespaces에서 `make all-evidence` |
| OSPF 이웃 형성(GRE 위), IPsec SA 수립, nftables 적재, VLAN 트렁크 동작 | 위와 동일 | 위 명령 후 `evidence/F*.json`과 포털 `/scenarios/F1~F5` |
| F1~F5 실제 증상·복구 출력 | 위와 동일. F5는 증상이 관찰되지 않을 수 있고 그 경우 "관찰되지 않음"으로 기록됨 | 위 명령 |
| 커널 모듈(ip_gre, xfrm, nf_tables) 가용성 | Codespaces 커널 의존 | `make preflight` (불가 시 "검증 불가:" 메시지) |
| Codespace 자동 생성·실행 | `gh` 토큰에 `codespace` 권한 없음(대화형 `gh auth refresh -s codespace` 필요) | 사용자가 직접 Codespace 생성 후 실행 |
| Vercel 배포, GitHub push | 이번 실행 범위에서 수행하지 않음 | README의 Vercel 절차 |
| 기본 번들 chromium 경로(CI/Codespaces) | 로컬은 Edge 채널로만 실행 | `npx playwright install chromium` 후 `npx playwright test` |
| 증거가 있는 페이지의 시각 확인, 색 대비 실측 | 증거 파일이 없어 해당 화면을 만들 수 없음 | 증거 생성 후 브라우저로 확인 |

## 이연된 사항 (최종 리뷰에서 분류, 병합 차단 아님)
- 실패한 inject/recover 단계의 오류 상세가 증거에 남지 않음
- 토폴로지 먼 터널 호가 br1 액세스 링크와 교차할 수 있음(시각 미확인)
- F1에서 IPsec SA 프로브는 DPD(10초) 전까지 통과할 수 있음(rootCause에 명시)
- `expectedNotFound` 집합이 모듈 수준에서 비워지지 않음(E2E 한정, 영향 좁음)
