# 05. 테스트 보고서 (회차 2: 실제 랩 실행 반영)

## 회차 2 요약 (2026-12-16, GitHub Codespaces, 커밋 8b5caf1)
실제 containerlab 랩(라우터 4, 스위치 3, 호스트 7)을 Codespaces에서 배포해 F1~F5를 모두 실행했고 `evidence/F1~F5.json`을 저장했다. 5개 모두 "정상 -> 장애 -> 복구" 흐름이 실제 출력으로 확인됐다.

| 시나리오 | 장애 주입/복구 | 관찰 결과 |
|---|---|---|
| F1 WAN 링크 다운 | 성공/성공 | 장애 중 핑 2개와 OSPF 인접이 실패, 복구 후 전부 정상. IPsec SA는 DPD(10초) 전이라 장애 중에도 남아 있음(rootCause에 명시) |
| F2 OSPF 타이머 | 성공/성공 | 타이머 불일치 감지, 지사1 경로 소실 및 핑 실패, 복구 후 정상 |
| F3 PSK 불일치 | 성공/성공 | IKE SA 양쪽 실패, 복구 후 재수립 |
| F4 ACL 순서 | 성공/성공 | 정상에서 웹(80) 통과, 장애에서 차단, 복구 후 통과 |
| F5 NAT 예외 | 성공/성공 | 예외 규칙 누락 시 규칙 확인과 패킷 출발지가 어긋남, 복구 후 정상 |

### 실제 실행에서 발견해 고친 결함 (정적 검증과 단위 테스트로는 못 잡던 것)
1. Codespaces 이미지가 새 Ubuntu 버전에서 Docker 설치 실패(moby 미지원) -> `ubuntu-24.04` 고정, `moby:false`, sshd 추가
2. FRR 이미지 태그가 Docker Hub에 없음 -> `quay.io/frrouting/frr:10.2.6`
3. Alpine 3.22에 `strongswan-swanctl` 패키지가 없음 -> `strongswan`
4. charon 경로가 `/usr/lib/strongswan/charon`이라 IPsec이 아예 안 뜸 -> 경로 추가 (이 결함 때문에 이전 실행에서는 IKE/ESP가 한 번도 안 맺어졌음)
5. 프로브 판정 버그: `100% packet loss`가 `0% packet loss`를 포함해 완전 실패도 통과로 기록됨 -> 앞 공백 포함으로 수정
6. F4 검사용 서버 시작 판정이 자기 자신을 검색해 서버를 못 띄움 -> 표식 파일 방식
7. 배포 직후 수렴 전에 시작해 F1 정상 상태 확인이 실패 -> `all-evidence`에 45초 대기

### 남은 알려진 사항
- F3의 정상 상태에서 `hq-r xfrm 상태(지사2 ESP)` 프로브가 미충족으로 기록됨(복구 후에는 충족). **원인(N-2 #0에서 `evidence/F3.json`으로 확인):** 부팅 직후 만들어진 SA는 관리망 주소(172.20.20.x)로 맺혔고, 복구 후 재협상한 SA만 설계대로 WAN 주소(198.51.100.x)였다. 프로브가 주소 `198.51.100.10`을 고정해 기대했기 때문에 건강한 터널이 미충족으로 판정됐다. 조치: 프로브를 주소 비의존(`swanctl --list-sas --child gre-br2 | grep INSTALLED`)으로 변경하고, IPsec 프로브에 IPv4 리터럴을 쓰지 못하게 하는 테스트를 추가했다. 기존 `evidence/F3.json`은 수정 전 기대값 기준의 실제 결과이므로 그대로 두며, Codespaces 재실행 시 갱신된다. 부팅 시 SA가 관리망 주소로 맺히는 이유(기동 순서 추정)는 미확인.
- F1에서 장애 중 IPsec SA 프로브가 통과하는 것은 DPD 지연 때문이며 의도된 서술과 일치.
- 라이트 모드·모바일·증거 화면은 일부만 눈으로 확인(F3 증거 화면, 이전 구성도/F2).
- Vercel 배포는 수행하지 않음.

---
# (아래는 회차 1 기록: 랩 실행 전 상태. 회차 2로 대체된 "검증 불가" 항목이 많다)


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
