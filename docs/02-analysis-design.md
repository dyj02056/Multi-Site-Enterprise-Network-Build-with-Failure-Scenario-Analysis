# 02. 분석·설계: 3개 거점 가상망 + 장애 시나리오 분석

작성일 2026-12-16 · 기준: 01-prd / 01-tech-stack / 01-plan (ecc:architect 결과를 반영)

## 1. 설계 원칙
- 단일 원본: `lab/`, `scenarios/`가 원본. 검증기·하네스·포털은 읽기만 한다.
- 증거 우선: 포털의 명령 출력은 `evidence/*.json`에서만 온다. 없으면 "미실행".
- 정적 배포: DB·로그인·서버 상태 없음. 외부 서비스는 GitHub(Codespaces, push)와 Vercel뿐.

## 2. 모듈 경계
| 모듈 | 책임 | 실행 위치 |
|---|---|---|
| lab/ | 토폴로지·장비 설정 원본, ipplan.json | Codespaces(containerlab) |
| scenarios/ | F1~F5 선언적 정의 | 데이터 |
| tools/validate/ | 설정 정적 검증 8종 + parse | 로컬, Vitest |
| harness/ | 기준선→주입→증상→복구→재검증, evidence 기록 | Codespaces(docker exec) |
| evidence/ | 실제 실행 결과 JSON(커밋 보관) | 데이터 |
| src/ | 열람 전용 Next.js 포털 | Vercel, 로컬 |

의존 방향: `tools/validate/types.ts` ← `src/lib/scenario.ts` ← `harness/types.ts`(타입 전용) ← `harness/runner.ts, docker.ts`, `src/lib/content.ts`.
- **계획 보강**: `Exec`, `ProbeResult`, `Evidence`는 `harness/types.ts`(타입 전용)로 분리하고 `src/`는 `import type`만 사용한다(docker.ts의 child_process가 Next 번들에 들어가지 않게).
- 하네스는 lab 파일을 읽지 않고 Exec로만 장비 상태를 바꾼다.

## 3. 데이터 모델
ipplan.json, Scenario, Probe, Evidence, ProbeResult, Finding, LabConfig는 01-plan.md 각 Task의 Interfaces 절과 동일. `Evidence.env`는 `"codespaces:<git short sha>"` 형태 문자열 규약.

## 4. 데이터 흐름
(A) 정적 검증 `loadLabConfig -> validateLab` · (B) staticFault overrides로 결함 재현 확인 · (C) 실제 구동 `make up && make scenarios` -> evidence -> git · (D) 포털 빌드 시 `loadScenarios + loadEvidence`. (C)와 (D)의 연결은 git뿐.

## 5. 핵심 결정
| 결정 | 근거 | 대가 |
|---|---|---|
| containerlab+FRR+strongSwan+nftables | 설치·라이선스 없이 실제 구동 | Cisco IOS 문법 아님, GNS3/EVE-NG 요구와 다름(리포트에 사유 명시) |
| GRE over IPsec(전송 모드) + 터널 위 OSPF | OSPF 멀티캐스트 통과, 엔터프라이즈 관행 | 2겹 구조로 원인 분리 어려움, MTU 오버헤드 |
| Linux bridge + nftables | 이미지 1개, 802.1Q·first-match 동작 | 실제 스위치 ACL/STP와 차이(주의 문구) |
| 증거 기반 정적 포털 | Vercel에서 에뮬레이터 불가, 감사 가능 | 실시간 상태 불가 |
| 루트 Next.js | Vercel 빌드에서 lab/·evidence/ 읽기 쉬움 | 루트 혼재 |
| 라인 정규식 파서 | 검사 8종에 충분 | 비정형 설정은 parse Finding |

## 6. 리스크와 완화
- Codespaces 무료 시간 한도: 이미지 1개, 한 번에 수집(`up && scenarios && down`), 로컬 Docker 동일 명령.
- 커널 모듈(ip_gre, xfrm, nf_tables) 의존: `make up` 전 프리플라이트, 실패 시 "검증 불가" 기록, 증거 날조 금지.
- strongSwan+GRE: `local_ts/remote_ts = dynamic[gre]`, transport 모드. 기준선에 `swanctl --list-sas`(bytes)와 `ip xfrm state`로 암호화 확인.
- 타이밍: F2 dead 40초(`sleep 45` 명시), F3 기존 SA 종료 후 재시도 포함. 대기값은 scenario JSON에 기록.
- F5 증상 재현성: 터널 장애 시 사설 대역이 eth1으로 나가 변환되는 것을 `nft list ruleset` 카운터·tcpdump로 관찰, 관찰 안 되면 "관찰되지 않음"으로 기록.
- F4: forward 정책 drop, 규칙 순서 고정, `nft -a list chain` 증거화, 정적 `aclOrder`와 런타임 프로브 병행.
- 증거 정직성: `loadEvidence` 스키마 위반/깨진 JSON은 null, 손수정 금지, 실행 못 하면 05-test-report에 "검증 불가".
- 번들 오염: 타입 전용 파일, 모든 페이지 정적(`dynamicParams = false`).
- 더미 PSK: `labonly-psk-*` 접두사.

## 7. 범위 밖
Cisco IOS 문법 설정, GNS3 프로젝트 파일, 실시간 랩 제어, DB·로그인, Neon.
