<p align="center">
  <img src="public/images/logo.svg" alt="3개 거점 가상망 랩 로고" width="140" />
</p>

<h1 align="center">3개 거점 가상망 랩</h1>
<p align="center"><b>본사 1 + 지사 2를 가상으로 만들고, 장애를 일부러 일으켜 원인과 복구를 기록한 네트워크 실습 프로젝트</b></p>

<p align="center">
  <a href="https://watchtek-network-lab.vercel.app/"><b>🌐 웹 포털 바로가기</b></a>
  &nbsp;·&nbsp; VLAN &nbsp;·&nbsp; OSPF &nbsp;·&nbsp; NAT &nbsp;·&nbsp; ACL &nbsp;·&nbsp; IPsec VPN
</p>

<p align="center">
  <img src="public/images/hero.svg" alt="본사와 지사 2곳이 인터넷을 거쳐 IPsec 암호화 터널로 연결된 구성 그림" width="100%" />
</p>

## 🔗 바로가기 (배포된 웹 포털)

| 화면 | 링크 | 한눈에 보이는 것 |
|---|---|---|
| 🏠 메인 | [https://watchtek-network-lab.vercel.app/](https://watchtek-network-lab.vercel.app/) | 실행 결과 표(장애 5 + 관제 3), 관제 요약, 구성 그림 |
| 📡 **관제 대시보드** | [https://watchtek-network-lab.vercel.app/monitor](https://watchtek-network-lab.vercel.app/monitor) | 회선 상태, 트래픽 상위 N, 알림, 이용률 그래프, 알림 타임라인 |
| 　↳ M1 회선 다운 | [https://watchtek-network-lab.vercel.app/monitor#M1](https://watchtek-network-lab.vercel.app/monitor#M1) | 회선 다운 알림 발생 → 해제 |
| 　↳ M2 트래픽 폭주 | [https://watchtek-network-lab.vercel.app/monitor#M2](https://watchtek-network-lab.vercel.app/monitor#M2) | 이용률 90% 이상, 상위 송신자 1위 |
| 　↳ M3 터널 이상 | [https://watchtek-network-lab.vercel.app/monitor#M3](https://watchtek-network-lab.vercel.app/monitor#M3) | IPsec SA 없음 알림 |
| 💥 장애 시나리오 | [https://watchtek-network-lab.vercel.app/scenarios](https://watchtek-network-lab.vercel.app/scenarios) | 결과 표와 장애 5건 카드 |
| 　↳ F1 · F3 | [F1](https://watchtek-network-lab.vercel.app/scenarios/F1) · [F3](https://watchtek-network-lab.vercel.app/scenarios/F3) | 같은 장애를 관제가 어떻게 봤는지 (M1, M3로 연결) |
| 🗺️ 구성도 | [https://watchtek-network-lab.vercel.app/topology](https://watchtek-network-lab.vercel.app/topology) | 거점, WAN, 터널 구조 |
| 🔢 IP 계획 · 🖧 장비 | [/ip-plan](https://watchtek-network-lab.vercel.app/ip-plan) · [/devices](https://watchtek-network-lab.vercel.app/devices) | 서브넷, 설정 파일 |

> 장애(F)와 관제(M)는 서로 연결됩니다. **F1 ↔ M1**(링크 다운), **F3 ↔ M3**(IPsec 키 불일치). 장애 페이지에는 "관제에서는?" 카드가, 관제 화면에는 "같은 장애" 링크가 있습니다.

## 🎯 이 프로젝트는 무엇인가요?

회사 네트워크는 평소에는 잘 보이지 않다가, 장애가 나면 한꺼번에 문제가 드러납니다. 하지만 실제 장비로 장애를 일부러 일으켜 보기는 어렵습니다.

그래서 **컴퓨터 안에 본사와 지사 2곳으로 이루어진 가상 회사망을 통째로 만들고**, 거기서 장애 5가지를 일부러 일으켜 **증상 → 원인 → 복구 → 재발 방지**를 실제 실행 결과로 기록했습니다. 결과는 웹 포털에서 누구나 볼 수 있습니다.

> 한 줄 요약: **"망가뜨려 보고, 왜 망가졌는지 확인하고, 고쳐 보는" 네트워크 실습 환경 + 결과 리포트**

## ✨ 무엇을 할 수 있나요?

| | 기능 | 설명 |
|---|---|---|
| 🏢 | **3개 거점 가상망** | 본사 + 지사 2곳, 라우터 4대·스위치 3대·PC/서버 7대(총 14대)를 컨테이너로 구동 |
| 🔐 | **암호화 터널(IPsec VPN)** | 본사와 지사 사이 통신을 암호화 터널로 보호 |
| 🧭 | **자동 경로 찾기(OSPF)** | 회선이 끊기면 경로가 바뀌고, 복구되면 돌아오는 과정을 관찰 |
| 🧱 | **망 분리와 접근 통제(VLAN · ACL)** | 부서별로 망을 나누고 허용·차단 규칙을 적용 |
| 🔁 | **주소 변환(NAT)** | 내부 주소를 공인 주소로 바꿔 인터넷에 연결 |
| 💥 | **장애 5가지 자동 재현** | 링크 다운, OSPF 타이머 불일치, IPsec 키 불일치, ACL 순서 오류, NAT 예외 누락 |
| ✅ | **설정 정적 검증기** | 설정 파일의 흔한 실수 8종(IP 중복, 타이머 불일치, 키 불일치 등)을 실행 전에 검사 |
| 📡 | **관제 대시보드 (N-2)** | 회선 상태(SNMP), 트래픽 상위 송신자(NetFlow), 임계치 알림을 한 화면에서 단계별로 재생 |
| 📊 | **결과 웹 포털** | 구성도, IP 계획, 설정 파일, 장애별 정상→장애→복구 결과를 표와 그래프로 확인 |

<p align="center">
  <img src="public/images/features.svg" alt="사용한 기술 5가지: VLAN, OSPF, NAT, ACL, IPsec" width="100%" />
</p>

## 💥 일부러 일으킨 장애 5가지

<p align="center">
  <img src="public/images/faults.svg" alt="장애 5가지: 링크 다운, OSPF 타이머 불일치, IPsec 키 불일치, ACL 순서 오류, NAT 예외 누락" width="100%" />
</p>

| 번호 | 장애 | 관찰한 결과 (실제 실행) |
|---|---|---|
| F1 | 본사 WAN 링크 다운 | OSPF 인접과 지사 간 통신이 끊기고, 복구 후 정상 |
| F2 | OSPF 타이머 불일치 | 불일치 감지, 지사1 경로 소실, 복구 후 정상 |
| F3 | IPsec 키(PSK) 불일치 | 양쪽 IKE 연결 실패, 복구 후 재수립 |
| F4 | ACL 규칙 순서 오류 | 웹(80) 접속이 정상 때 통과, 장애 때 차단, 복구 후 통과 |
| F5 | NAT 예외 규칙 누락 | 예외 규칙이 빠지면 터널 트래픽 출발지가 어긋남, 복구 후 정상 |

## 🗺️ 프로젝트 구조도

<p align="center">
  <img src="public/images/structure.svg" alt="프로젝트 구조도: 설정과 시나리오가 검증기와 하네스를 거쳐 증거와 웹 포털로 이어지는 흐름" width="100%" />
</p>

```text
📦 Multi-Site-Enterprise-Network-Build-with-Failure-Scenario-Analysis
├── 🧪 lab/            네트워크 설정 원본 (라우터 4 · 스위치 3 · 호스트 7 + 관제 노드, Dockerfile, 토폴로지)
│   └── monitor/       관제 설정 (수집 대상, 임계치 JSON, 수집기 기동)
├── 💥 scenarios/      장애 시나리오 F1 ~ F5, 관제 시나리오 M1 ~ M3
├── ✅ tools/validate/ 설정 정적 검증기 (오류 8종 + 관제 설정 5종)
├── 🏃 harness/        실행기: 정상 확인 → 장애 주입 → 증상 관찰 → 복구 → 재확인
├── 📊 evidence/       실제 실행 결과 JSON (F1 ~ F5)
├── 📡 monitor-evidence/ 관제 실행 결과 JSON (M1 ~ M3, 실제 실행 후 생성)
├── 🖥️ src/            웹 포털 (Next.js) → Vercel 배포
├── 🎨 public/images/  포털과 README에 쓰는 그림 (SVG)
├── 🧭 e2e/            화면 자동 테스트 (Playwright)
├── 🛠️ scripts/        빌드 보조 스크립트
├── ☁️ .devcontainer/  Codespaces 실행 환경
└── 📚 docs/           계획 · 설계 · 검토 · 테스트 보고서
```

## 📡 관제 대시보드 (N-2)

장애를 일으키는 것에서 한 걸음 더 나아가, **장애가 났을 때 관제 도구가 그것을 어떻게 알아채는지**를 같은 가상망에서 재현했습니다. 포털의 [/monitor](https://watchtek-network-lab.vercel.app/monitor) 화면에서 회선 상태, 트래픽 상위 송신자, 알림을 한 화면에 보고 단계 슬라이더로 재생할 수 있습니다.

<p align="center">
  <img src="public/images/monitor.svg" alt="관제 구성도: 라우터의 SNMP 카운터와 NetFlow가 수집기로 모이고, 임계치 JSON으로 알림을 판정해 증거 파일로 저장하며, 포털의 관제 화면이 이를 재생한다" width="100%" />
</p>

| 시나리오 | 일으키는 일 | 관제에서 보이는 것 |
|---|---|---|
| M1 회선 다운 | 지사1 WAN 인터페이스를 내림 | 회선 다운 알림 발생, 복구 후 해제 |
| M2 트래픽 폭주 | 10Mbps 회선에 지사1 PC가 본사 서버로 대량 전송 | 이용률 90% 이상 알림, 상위 N 1위가 그 PC |
| M3 터널 이상 | IPsec 키를 틀리게 바꿈 | GRE 터널은 up이라 이용률은 정상이지만 IPsec SA 없음 알림 |

- 화면 구성: 회선 상태 카드, 트래픽 상위 N 막대, 알림 목록, **이용률 추이 그래프**(70% 경고선, 90% 위험선), **알림 타임라인**(대기 → 발생 → 해제), 단계 슬라이더. 메인 페이지의 **결과 표**에서 장애 5건과 관제 3건의 결과를 한 번에 봅니다.
- 알림 기준은 [`lab/monitor/thresholds.json`](lab/monitor/thresholds.json) 한 곳에만 있고, 수집기와 포털이 같은 판정 코드를 씁니다. 조건이 2회 연속 확인되어야 알림이 발생합니다.
- Vercel은 정적 호스팅이라 실시간 관제 도구에 접속할 수 없습니다. 그래서 포털은 **실제 랩 실행 중에 수집한 스냅샷**(`monitor-evidence/*.json`)만 보여주고, 실행하지 않은 시나리오는 "미실행"으로 표시합니다.
- 자체 수집기(TypeScript)를 썼고 LibreNMS는 쓰지 않았습니다. 2코어/8GB Codespace에서 14대 랩과 함께 돌리기 위해서입니다.

### 관제 화면 바로가기

- [https://watchtek-network-lab.vercel.app/monitor](https://watchtek-network-lab.vercel.app/monitor): 전체 대시보드
- [M1](https://watchtek-network-lab.vercel.app/monitor#M1) · [M2](https://watchtek-network-lab.vercel.app/monitor#M2) · [M3](https://watchtek-network-lab.vercel.app/monitor#M3): 시나리오를 바로 여는 링크

### 관제 실행

```
make monitor-evidence   # 랩 배포 -> M1~M3 -> 랩 삭제 (실패해도 항상 삭제)
git add monitor-evidence && git commit -m "monitor-evidence: codespaces run"
```

## 🔄 진행 순서

<p align="center">
  <img src="public/images/flow.svg" alt="진행 순서: 설정 작성, 자동 검증, 가상망 실행, 장애 주입, 결과 포털" width="100%" />
</p>

## 🧱 사용 기술 · 오픈소스

| 구분 | 기술 |
|---|---|
| **🖥️ 웹 포털** | <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" /> <img src="https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=white" alt="React" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" /> |
| **🧪 테스트·도구** | <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright" /> <img src="https://img.shields.io/badge/tsx-3178C6?style=for-the-badge&logo=tsnode&logoColor=white" alt="tsx" /> <img src="https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" /> |
| **🌐 가상망 랩** | <img src="https://img.shields.io/badge/containerlab-0B6EFD?style=for-the-badge&logo=containerlab&logoColor=white" alt="containerlab" /> <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" /> <img src="https://img.shields.io/badge/Alpine_Linux-0D597F?style=for-the-badge&logo=alpinelinux&logoColor=white" alt="Alpine Linux" /> <img src="https://img.shields.io/badge/GitHub_Codespaces-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Codespaces" /> |
| **🔧 오픈소스 네트워크 스택** | <img src="https://img.shields.io/badge/FRRouting_(OSPF)-E6522C?style=for-the-badge&logo=linux&logoColor=white" alt="FRRouting" /> <img src="https://img.shields.io/badge/strongSwan_(IPsec)-E8453C?style=for-the-badge&logo=strongswan&logoColor=white" alt="strongSwan" /> <img src="https://img.shields.io/badge/nftables_(NAT·ACL)-FCC624?style=for-the-badge&logo=linux&logoColor=white" alt="nftables" /> <img src="https://img.shields.io/badge/iproute2-FCC624?style=for-the-badge&logo=linux&logoColor=white" alt="iproute2" /> |
| **📡 관제** | <img src="https://img.shields.io/badge/net--snmp-555555?style=for-the-badge&logo=linux&logoColor=white" alt="net-snmp" /> <img src="https://img.shields.io/badge/softflowd_(NetFlow)-555555?style=for-the-badge&logo=linux&logoColor=white" alt="softflowd" /> <img src="https://img.shields.io/badge/nfdump-555555?style=for-the-badge&logo=linux&logoColor=white" alt="nfdump" /> <img src="https://img.shields.io/badge/tcpdump-555555?style=for-the-badge&logo=linux&logoColor=white" alt="tcpdump" /> |

> 모두 오픈소스이며 별도 라이선스 비용이 없습니다. 장비 설정 문법은 Cisco IOS가 아니라 FRRouting(vtysh)·swanctl·nftables 기준입니다.

## 빠른 시작

### (a) 포털만 보기

```
npm ci && npm run dev
```

`http://localhost:3000`에서 구성도, IP 계획, 설정, 시나리오를 볼 수 있습니다. DB와 환경변수는 필요 없습니다.

### (b) 정적 검증

```
npm run validate
```

설정 파일을 읽어 검사 8종과 관제 설정 검사 5종(SNMP 커뮤니티, 수집기 주소, NetFlow 대상, 회선 참조, 임계치)을 수행합니다. 기본 검사 8종(`ipUnique`, `subnetOverlap`, `ospfCoverage`, `ospfTimers`, `ipsecPeerMatch`, `aclOrder`, `natExemption`, `vlanTrunk`)은 아래와 같습니다. Docker 없이 동작합니다.

### (c) 실제 랩 실행 (GitHub Codespaces)

실제 랩은 Linux 커널 기능(GRE, xfrm, nf_tables)과 Docker가 필요합니다. Windows/macOS 로컬이 아니라 Codespaces(`.devcontainer/`) 또는 리눅스 Docker 환경에서 실행합니다.

```
make all-evidence      # preflight -> 이미지 빌드 -> 랩 배포 -> 시나리오 F1~F5 -> 랩 삭제
git add evidence && git commit -m "evidence: codespaces run"
```

`make all-evidence`는 중간에 실패해도 반드시 `make down`을 실행하므로 Codespaces 시간이 낭비되지 않습니다. 환경 점검에 실패하면 `검증 불가:` 메시지를 출력하고 배포하지 않으며 증거도 만들지 않습니다. 단계별 수동 실행과 문제 해결은 [docs/lab-runbook.md](docs/lab-runbook.md)를 보세요.

### (d) Vercel 배포

1. `evidence/*.json`을 커밋해서 GitHub에 push합니다. 증거가 없으면 포털은 "미실행"으로 표시됩니다.
2. Vercel에서 이 저장소를 Import 합니다. 프레임워크는 `vercel.json`에 따라 Next.js로 인식됩니다.
3. 환경변수는 필요 없습니다. 빌드 명령은 `npm run build`이며, `prebuild`에서 다운로드 파일을 동기화합니다.
4. Deploy를 누릅니다. DB와 로그인은 없는 정적 포털입니다.

## 한계 (솔직하게)

- **Linux 브리지 + nftables는 실제 스위치 ACL이 아닙니다.** 802.1Q와 first-match 동작은 재현하지만 실제 스위치의 ACL, STP, TCAM 동작과는 차이가 있습니다.
- **GNS3/EVE-NG, Cisco IOS를 쓰지 않았습니다.** 설치와 라이선스 부담 없이 Codespaces에서 실제로 구동하기 위해 containerlab + FRRouting + strongSwan + nftables를 선택했습니다. 설정 문법은 Cisco IOS가 아닙니다.
- 포털은 저장된 증거를 보여주는 정적 페이지이며 실시간 랩 상태는 보여주지 않습니다.
- 관제(N-2)는 Codespaces에서 실제로 실행해 M1~M3 모두 알림 발생과 해제를 확인했습니다. 다만 속도 제한(tc tbf 10Mbps) 회선의 이용률이 공칭 대비 약 119%로 측정되는 현상이 있으며 원인은 확정하지 못했습니다(docs/N2-implementation-log.md).
- 관제 수집기는 각 라우터 안에서 루프백으로 SNMP를 조회합니다(네트워크를 건너는 SNMP 폴링이 아닙니다).
- F1에서 장애 중에도 IPsec 연결 정보(SA)가 남아 있는 것은 연결 끊김 감지(DPD, 10초) 지연 때문입니다. F3 정상 상태의 ESP 확인 1건이 미충족이던 원인은 주소를 고정한 프로브가 부팅 직후 관리망 주소로 맺힌 SA와 어긋난 것이었고, 프로브를 주소 비의존으로 고쳐 재실행한 결과 통과했습니다(부팅 시 SA가 관리망 주소로 맺히던 이유는 미확인).

## 프로젝트 구조 (상세)

| 경로 | 설명 |
|---|---|
| `lab/` | Dockerfile, `watchtek.clab.yml`, 장비별 설정(`devices/`), `ipplan.json`, `preflight.sh` |
| `scenarios/` | 장애 시나리오 F1~F5, 관제 시나리오 M1~M3 정의(JSON) |
| `lab/monitor/` | 관제 설정: `monitor.json`(수집 대상), `thresholds.json`(알림 임계치), `mon-setup.sh` |
| `monitor-evidence/` | 관제 실제 실행 결과 JSON (`make monitor-evidence`로 생성) |
| `tools/validate/` | 정적 설정 검증기(8종) |
| `harness/` | 기준선, 장애 주입, 증상, 복구, 재검증, 증거 기록 |
| `evidence/` | 실제 실행 결과 JSON (`make all-evidence`로 생성) |
| `src/` | Next.js 포털(App Router) |
| `e2e/` | Playwright E2E 테스트 |
| `.devcontainer/` | Codespaces 환경(docker-in-docker, Node 24, sshd) |
| `docs/` | PRD, 설계, 구현 로그, 테스트 보고서, 랩 운영 가이드 |

## 테스트

```
npm test                              # Vitest 단위 테스트
npm run test:cov                      # 커버리지
PW_CHANNEL=msedge npx playwright test # E2E (Edge 채널 사용 시)
```

Windows PowerShell에서는 `$env:PW_CHANNEL='msedge'; npx playwright test`를 사용하세요.
