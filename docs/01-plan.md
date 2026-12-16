# 3개 거점 가상망 + 장애 분석 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** containerlab 기반 3거점 가상망(VLAN/OSPF/NAT/ACL/IPsec)과 장애 5개 시나리오, 정적 설정 검증기, 실제 실행 증거를 보여주는 Vercel 포털을 만든다.

**Architecture:** 설정 파일(`lab/`)과 시나리오 정의(`scenarios/*.json`)가 단일 원본이다. 검증기(`tools/validate`)와 하네스(`harness/`)와 포털(`src/`)이 같은 원본을 읽는다. 실제 실행 결과는 `evidence/*.json`으로 저장하고 포털은 이 파일이 없으면 "미실행"으로 표시한다. 포털은 빌드 시 파일을 읽는 정적 페이지다(DB 없음).

**Tech Stack:** Node 24, TypeScript(strict), Next.js 16.5.x(App Router), Vitest 5.x, Playwright 1.66, containerlab, FRRouting, strongSwan, nftables, Docker(Codespaces).

**Spec:** `docs/01-prd.md`, 스택은 `docs/01-tech-stack.md`.

## Global Constraints

- 저장소 루트에 Next.js 앱을 둔다(`src/app`). PRD의 `web/` 대신 루트 배치는 Vercel이 `lab/`·`scenarios/`·`evidence/`를 빌드에서 읽기 위한 계획 단계 결정이다.
- DB 없음, 로그인 없음, 서버 측 상태 없음.
- 시크릿 금지. PSK는 랩 전용 더미값(`labonly-psk-*`)이며 `.env.example`에 설명만 둔다.
- UI 문구는 한국어. 실행하지 않은 출력은 반드시 "미실행"으로 표시하고 예상값을 실제처럼 쓰지 않는다.
- 장애 시나리오 ID는 `F1`~`F5`, 검사 ID는 `ipUnique | subnetOverlap | ospfCoverage | ospfTimers | ipsecPeerMatch | aclOrder | natExemption | vlanTrunk`.
- IP 계획(고정값): 본사 `10.1.<vlan>.0/24`(10,20,30,99), 지사1 `10.2.<vlan>.0/24`(10,20,99), 지사2 `10.3.<vlan>.0/24`(10,20,99), WAN `198.51.100.0/30`(hq-isp), `198.51.100.4/30`(br1-isp), `198.51.100.8/30`(br2-isp), 터널 `172.16.1.0/30`(hq-br1), `172.16.2.0/30`(hq-br2), 루프백 `10.255.0.1`(hq) `.2`(br1) `.3`(br2).
- 노드 이름: `hq-r br1-r br2-r isp-r hq-sw br1-sw br2-sw hq-h10 hq-h20 hq-srv30 br1-h10 br1-h20 br2-h10 br2-h20`. 랩 이름 `watchtek`(컨테이너 `clab-watchtek-<node>`).
- 허용 외 서비스 금지: Neon 사용 안 함. Vercel 배포와 GitHub push는 자격증명이 있을 때만(Task 11).

## Review Focus

1. `evidence/<id>.json`이 없을 때 포털이 에러 없이 "미실행"을 보여준다. (Task 6)
2. 프로브 명령이 예외·타임아웃이어도 복구 명령은 반드시 실행되고 증거에 오류가 기록된다. (Task 5)
3. 비어 있거나 깨진 설정 파일이 와도 검증기가 크래시하지 않고 오류 Finding을 낸다. (Task 2)
4. 존재하지 않는 시나리오 ID URL은 404를 낸다. (Task 6)
5. 매우 긴 프로브 출력은 증거 저장 시 20,000자로 잘리고 잘렸음이 표시된다. (Task 5)

---

### Task 1: 스켈레톤과 스모크

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/lib/smoke.test.ts`, `.env.example`, `Makefile`
- Modify: `.gitignore`(`.next/`, `playwright-report/`, `test-results/` 추가 확인)

**Interfaces:**
- Produces: npm 스크립트 `dev`, `build`, `test`(vitest run), `test:cov`, `e2e`(playwright test), `validate`(`tsx tools/validate/cli.ts`), `scenarios`(`tsx harness/cli.ts`), `typecheck`.

- [ ] Step 1: `src/lib/smoke.test.ts`에 `expect(1 + 1).toBe(2)` 테스트를 쓰고 `npm test`가 vitest 미설치로 실패함을 확인한다.
- [ ] Step 2: `npm init`, next@16.5, react, react-dom, typescript, vitest, @vitest/coverage-v8, @playwright/test, tsx, @types/node, @types/react 를 설치하고 위 스크립트를 정의한다. `layout.tsx`는 `<html lang="ko">`, `page.tsx`는 제목만 렌더한다. `.env.example`은 "시크릿 없음" 주석만 둔다. `Makefile`에는 빈 타깃 `up down scenarios validate`를 둔다.
- [ ] Step 3: `npm test`, `npm run typecheck`, `npm run build`가 모두 성공(exit 0)하는지 확인한다.
- [ ] Step 4: Commit `chore: project skeleton with smoke tests`

### Task 2: IP 계획 원본과 검증기

**Files:**
- Create: `lab/ipplan.json`, `tools/validate/types.ts`, `tools/validate/load.ts`, `tools/validate/parse.ts`, `tools/validate/checks.ts`, `tools/validate/cli.ts`, `tools/validate/__fixtures__/good/`(최소 랩 설정 세트), `tools/validate/validate.test.ts`

**Interfaces:**
- Produces(`types.ts`):
  - `type CheckId = 'ipUnique'|'subnetOverlap'|'ospfCoverage'|'ospfTimers'|'ipsecPeerMatch'|'aclOrder'|'natExemption'|'vlanTrunk'`
  - `interface Finding { check: CheckId | 'parse'; severity: 'error'|'warn'; device: string; message: string }`
  - `interface LabConfig { ipplan: IpPlan; files: Record<string, string> }` (`files` 키는 `lab/` 기준 상대경로, 예 `devices/hq-r/frr.conf`)
- Produces(`load.ts`): `loadLabConfig(labDir: string, overrides?: Record<string,string>): LabConfig` — overrides는 상대경로 -> 대체 내용이며 시나리오 정적 결함 테스트에 쓴다.
- Produces(`checks.ts`): `validateLab(cfg: LabConfig): Finding[]` — 빈 배열이면 통과.
- `ipplan.json` 스키마: `{ vlans:[{id,name,subnets:{hq?,br1?,br2?}}], wan:[{a,b,subnet}], tunnels:[{a,b,subnet}], devices:[{name,role:'router'|'switch'|'host',site,interfaces:[{name,ip?,vlan?}]}] }`, 값은 Global Constraints의 IP 계획 그대로.
- 파일 규약(검증기가 읽는 형식): `devices/<router>/frr.conf`(interface/ospf `network`/`ip ospf hello-interval N`/`dead-interval N`), `devices/<router>/swanctl.conf`(`connections`의 `remote_addrs`, `proposals`, `secrets`의 `secret =`), `devices/<router>/nftables.conf`(ip filter forward 체인 규칙 순서, ip nat postrouting 체인), `devices/<switch>/bridge.sh`(`bridge vlan add ... vid N`).

- [ ] Step 1: 테스트 작성(`validate.test.ts`, 모두 fixtures 기반, 정상 세트는 `[]`):
  - `ipUnique`: 같은 IP를 두 장비에 주면 Finding(check `ipUnique`).
  - `subnetOverlap`: 겹치는 두 VLAN 서브넷이면 Finding.
  - `ospfCoverage`: 인터페이스 IP를 덮지 않는 OSPF `network` 구문이면 Finding.
  - `ospfTimers`: 터널 양단 hello/dead 값이 다르면 Finding(device는 불일치 쪽).
  - `ipsecPeerMatch`: 양단 `secret` 또는 `proposals`가 다르면 Finding.
  - `aclOrder`: `drop` 규칙이 같은 조건의 뒤쪽 `accept` 규칙을 가리면 Finding.
  - `natExemption`: masquerade 규칙 앞에 VPN 대역(`10.0.0.0/8`, `172.16.0.0/12`) `return`/`accept`가 없으면 Finding.
  - `vlanTrunk`: 라우터 서브인터페이스 VLAN이 스위치 트렁크 허용 VLAN에 없으면 Finding.
  - 파손: 빈 파일·깨진 문법을 `overrides`로 넣어도 예외 없이 `check: 'parse'` 또는 해당 검사의 error Finding을 반환한다(Review Focus 3).
- [ ] Step 2: `npm test -- tools/validate`가 모듈 없음으로 실패하는지 확인한다.
- [ ] Step 3: 위 시그니처대로 구현한다. 파서는 라인 기반 정규식으로 충분하다(완전한 FRR/nft 문법 파서 불필요).
- [ ] Step 4: 테스트 통과 확인. `cli.ts`는 `loadLabConfig('lab')` 결과를 출력하고 error가 있으면 exit 1.
- [ ] Step 5: Commit `feat: lab config validator with ip plan`

### Task 3: 랩 설정 파일(실제 랩)

**Files:**
- Create: `lab/Dockerfile`, `lab/watchtek.clab.yml`, `lab/devices/{hq-r,br1-r,br2-r,isp-r}/{frr.conf,swanctl.conf,nftables.conf,setup.sh}`, `lab/devices/{hq-sw,br1-sw,br2-sw}/bridge.sh`, `lab/devices/hosts/setup.sh`
- Test: `tools/validate/lab.test.ts`

**Interfaces:**
- Consumes: `loadLabConfig`, `validateLab` (Task 2), `lab/ipplan.json`.
- Produces: 실제 랩이 `validateLab` 무결과로 통과. 이후 Task 4가 이 파일에 대한 결함 치환을 건다.

설정 값(고정):
- Dockerfile: `frrouting/frr` 기반 + strongswan + nftables + iproute2 + iputils-ping + tcpdump. 호스트는 `alpine`.
- clab 노드 `kind: linux`, 라우터는 `cap-add: NET_ADMIN, NET_RAW`, 링크는 ipplan과 동일(WAN eth1, LAN 트렁크 eth2).
- 각 지사 라우터: `ip ospf hello-interval 10`, `ip ospf dead-interval 40`을 GRE 터널 인터페이스에 **명시적으로** 쓴다(Task 4 F2가 치환 대상으로 삼는다). 본사도 터널별 동일.
- swanctl: hq↔br1 secret `labonly-psk-hq-br1`, hq↔br2 secret `labonly-psk-hq-br2`, proposals `aes256-sha256-modp2048`, 전송 모드, GRE(proto 47) 보호.
- nftables(hq-r): forward 체인에 `iifname "vlan10" ip daddr 10.1.30.0/24 tcp dport { 80, 443 } accept` 다음 줄에 `iifname "vlan10" ip daddr 10.1.30.0/24 drop`(연속 두 줄), `iifname "vlan20" ip daddr 10.1.99.0/24 drop`, `ct state established,related accept`. nat postrouting: `oifname "eth1" ip daddr { 10.0.0.0/8, 172.16.0.0/12 } return`을 masquerade 규칙 앞에, `oifname "eth1" masquerade`. 지사 라우터도 같은 NAT 패턴.
- 스위치: VLAN-aware 브리지, 트렁크 포트 허용 VLAN은 해당 거점 VLAN 전부, 액세스 포트 PVID 지정.

- [ ] Step 1: `lab.test.ts`에 `expect(validateLab(loadLabConfig('lab'))).toEqual([])`와 "모든 노드가 clab.yml과 ipplan에 존재" 테스트(노드 이름 14개 일치)를 쓴다. 실패 확인.
- [ ] Step 2: 설정 파일들을 작성한다.
- [ ] Step 3: `npm test`와 `npm run validate`(exit 0) 통과 확인. 실행 가능한 경우 `containerlab deploy --reconfigure --topo lab/watchtek.clab.yml` 구문 검증은 Task 10에서 한다.
- [ ] Step 4: Commit `feat: containerlab lab configs for three sites`

### Task 4: 장애 시나리오 정의

**Files:**
- Create: `scenarios/F1.json` ... `scenarios/F5.json`, `src/lib/scenario.ts`, `src/lib/scenario.test.ts`
- Test: `tools/validate/scenarios.test.ts`

**Interfaces:**
- Produces(`src/lib/scenario.ts`):
  - `interface Probe { name: string; node: string; cmd: string; expectContains?: string; expectNotContains?: string }`
  - `interface Scenario { id: 'F1'|'F2'|'F3'|'F4'|'F5'; title: string; summary: string; inject: {node:string; cmd:string}[]; recover: {node:string; cmd:string}[]; probes: Probe[]; staticFault: { edits: {file:string; find:string; replace:string}[]; expectCheck: CheckId } | null; rootCause: string; fix: string; prevention: string }`
  - `parseScenario(raw: unknown): Scenario`(스키마 위반 시 `Error`), `loadScenarios(dir?: string): Scenario[]`(ID 순), `getScenario(id: string): Scenario | undefined`.
- 시나리오(고정): F1 hq-r `ip link set eth1 down`/복구 `up`, staticFault null. F2 br1-r GRE 인터페이스 hello 5 dead 20 으로 변경, staticFault는 br1-r frr.conf의 hello 줄 치환, expectCheck `ospfTimers`. F3 br2-r PSK를 `labonly-psk-WRONG`로 바꾸고 `swanctl --load-all` 후 SA 종료, staticFault는 swanctl.conf secret 치환, expectCheck `ipsecPeerMatch`. F4 hq-r nftables의 allow/drop 두 줄 순서를 바꿔 적용, staticFault는 두 줄 swap, expectCheck `aclOrder`. F5 br1-r nat postrouting을 flush 후 masquerade만 추가, staticFault는 `return` 규칙 줄 삭제, expectCheck `natExemption`. 각 시나리오는 기준선/장애/복구 단계에서 쓰일 `probes`를 3개 이상 가진다(예: 거점 간 ping, `vtysh -c "show ip ospf neighbor"`, `swanctl --list-sas`, `nft list ruleset`).

- [ ] Step 1: `scenario.test.ts`: `parseScenario({})` throws, 5개 모두 로드·ID 순서 `F1..F5`, 각 probes ≥ 3, `getScenario('F9')` undefined. `scenarios.test.ts`: staticFault가 있는 시나리오(F2~F5)마다 `loadLabConfig('lab', overridesFromEdits)`로 치환 적용 시(각 edit의 `find`가 정확히 1회 일치해야 함) `validateLab` 결과에 `expectCheck` Finding이 있고, 복원 상태는 빈 배열.
- [ ] Step 2: 실패 확인 후 JSON과 로더를 작성한다.
- [ ] Step 3: 통과 확인. Commit `feat: five failure scenarios with static fault checks`

### Task 5: 시나리오 하네스

**Files:**
- Create: `harness/runner.ts`, `harness/docker.ts`, `harness/cli.ts`, `harness/runner.test.ts`, `evidence/.gitkeep`

**Interfaces:**
- Consumes: `Scenario`, `Probe` (Task 4).
- Produces:
  - `type Exec = (node: string, cmd: string) => Promise<{ code: number; stdout: string }>`
  - `interface ProbeResult { name: string; node: string; cmd: string; code: number | null; output: string; truncated: boolean; error?: string; passed: boolean | null }`
  - `interface Evidence { scenarioId: string; ranAt: string; env: string; phases: { baseline: ProbeResult[]; fault: ProbeResult[]; recovered: ProbeResult[] }; injectOk: boolean; recoverOk: boolean }`
  - `runScenario(s: Scenario, exec: Exec, opts?: { now?: () => Date; env?: string; maxOutput?: number }): Promise<Evidence>`. 기본 `maxOutput` 20000.
  - `dockerExec(lab: string): Exec`(`docker exec clab-<lab>-<node> sh -c <cmd>`), cli: `npm run scenarios -- F1|all`가 `evidence/<id>.json`을 쓴다.
- 규칙: 순서는 baseline -> inject -> fault -> recover -> recovered. `passed`는 expectContains/expectNotContains 기준(없으면 null). 프로브 예외·타임아웃은 `error`에 기록하고 계속. 어떤 경우에도 recover는 실행된다.

- [ ] Step 1: fake Exec로 테스트: 단계 순서, `expectContains` 판정, 프로브가 throw해도 `recover`가 호출됨(Review Focus 2), 출력이 `maxOutput` 초과면 잘리고 `truncated: true`(Review Focus 5), inject 실패 시 `injectOk=false`이고 복구는 실행됨.
- [ ] Step 2: 실패 확인 후 구현한다. Step 3: 통과 확인. Commit `feat: scenario harness with evidence capture`

### Task 6: 콘텐츠 로더와 포털 페이지

**Files:**
- Create: `src/lib/content.ts`, `src/lib/content.test.ts`, `src/components/{TopologySvg,IpPlanTable,EvidenceView,StatusBadge}.tsx`, `src/app/{topology,ip-plan}/page.tsx`, `src/app/devices/page.tsx`, `src/app/devices/[name]/page.tsx`, `src/app/scenarios/page.tsx`, `src/app/scenarios/[id]/page.tsx`, `src/app/not-found.tsx`, `scripts/sync-downloads.ts`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `loadLabConfig`, `loadScenarios`, `Evidence` (Task 2~5).
- Produces: `loadEvidence(id: string, dir?: string): Evidence | null`(파일 없음·JSON 깨짐 시 null), `listDeviceFiles(name: string): {file:string; content:string}[]`, `getDeviceNames(): string[]`. `generateStaticParams`로 장비 14개·시나리오 5개 정적 생성, 그 외는 404(Review Focus 4). `prebuild`에서 `sync-downloads.ts`가 `lab/devices`를 `public/downloads/`로 복사한다.
- 화면: 개요(요약, 실행 현황 5건 배지 "실행됨/미실행"), 구성도 SVG(ipplan에서 계산해 그린 계층도와 VPN 링크), IP 계획표, 장비별 설정 뷰어·다운로드, 시나리오 목록·상세(증상, 진단 명령, 단계별 실제 출력 또는 "미실행: `make scenarios`로 생성" 안내, 근본 원인, 복구, 재발 방지, "실제 스위치/방화벽과 차이" 주의 문구).

- [ ] Step 1: `content.test.ts`: 증거 파일 없음 -> `null`(Review Focus 1), 깨진 JSON -> `null`, 장비 14개, 임시 디렉터리에 증거 JSON을 두면 로드됨.
- [ ] Step 2: 실패 확인 후 로더와 페이지를 구현한다. 디자인은 `frontend-design` 원칙(차분한 기술 문서 톤, 다크/라이트 대비, 한국어 가독성)을 따른다.
- [ ] Step 3: `npm test`, `npm run build` 통과. Commit `feat: portal pages for topology, configs, scenario reports`

### Task 7: 포털 E2E

**Files:**
- Create: `e2e/portal.spec.ts`
- Modify: `playwright.config.ts`(webServer: `npm run build && npm run start`, baseURL `http://localhost:3000`)

- [ ] Step 1: 테스트: `/` 제목과 5개 시나리오 링크, `/topology`에 `svg`와 노드 `hq-r`, `/ip-plan`에 `10.1.10.0/24`, `/devices/hq-r`에 `frr.conf`, `/scenarios/F1`에 "미실행" 또는 증거 단계, `/scenarios/F9`가 404, 콘솔 에러 0건.
- [ ] Step 2: `npm run e2e` 통과(브라우저가 없으면 `npx playwright install chromium` 후). Commit `test: portal e2e`

### Task 8: Codespaces 환경, 문서, 배포 설정

**Files:**
- Create: `.devcontainer/devcontainer.json`, `vercel.json`, `README.md`, `docs/lab-runbook.md`
- Modify: `Makefile`

**Interfaces:**
- Makefile 타깃: `up`(`docker build -t watchtek-node lab` 후 `containerlab deploy -t lab/watchtek.clab.yml --reconfigure`), `down`, `scenarios`(`npm run scenarios -- all`), `validate`, `web`(`npm run build`).
- devcontainer: docker-in-docker 기능, containerlab 설치(`postCreateCommand`), Node 24. `vercel.json`은 `{"framework":"nextjs"}` 수준. README에 로컬/Codespaces 실행, 증거 생성, Vercel 배포 절차, 한계(Linux 브리지/nft와 실장비 차이).

- [ ] Step 1: devcontainer JSON 유효성, Makefile `make -n up` 출력으로 명령 확인. Step 2: README 작성. Step 3: Commit `docs: runbook, devcontainer and deploy config`

### Task 9: 실제 구동과 증거 수집(환경 의존)

**Files:**
- Create/Modify: `evidence/F1.json` ... `evidence/F5.json`, `docs/05-test-report.md`(실행 기록)

- [ ] Step 1: `gh auth status`로 Codespaces 사용 가능 여부 확인. 가능하면 사용자가 허용한 범위(GitHub push 허용)에서 비공개 저장소로 push 후 Codespace를 만들어 `make up && make scenarios`를 실행하고 `evidence/`를 가져온다.
- [ ] Step 2: 불가능하면 실행하지 않고 `docs/05-test-report.md`에 "검증 불가: 이유, 사용자가 실행할 명령"을 적는다. 증거 파일을 지어내지 않는다.
- [ ] Step 3: 증거가 있으면 포털 빌드와 E2E를 재실행한다. Commit `chore: collect lab evidence` (증거 있을 때만)

## 자체 점검 결과

- PRD 커버리지: 토폴로지(T3), 5개 장애(T4,T5), 검증기(T2), 포털(T6,T7), 배포·문서(T8), 실제 구동(T9). 구성도는 T6 SVG.
- 이름 일관성: `validateLab`, `loadLabConfig`, `Scenario`, `Evidence`, `runScenario`, `loadEvidence`를 Task 간 동일하게 사용.
- 비율: 코드 본문은 시그니처와 고정 값 위주로 제한.
