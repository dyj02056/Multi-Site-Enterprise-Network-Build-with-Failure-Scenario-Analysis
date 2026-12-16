# 3개 거점 가상 네트워크 구축 + 장애 시나리오 분석

본사(HQ)와 지사 2곳(BR1, BR2)을 가상 네트워크로 만들고, VLAN · OSPF · NAT · ACL · IPsec VPN을 설정한 뒤, 장애 5개(F1~F5)를 일부러 일으켜 원인과 복구 과정을 분석합니다. 산출물은 구성도, 설정 파일, 장애 분석 리포트(포털)입니다.

## 목적

- 설정 파일(`lab/`)과 시나리오 정의(`scenarios/*.json`)를 단일 원본으로 둡니다.
- 정적 검증기, 실행 하네스, 웹 포털이 같은 원본을 읽습니다.
- 실제 실행 결과는 `evidence/*.json`에 저장됩니다. 이 파일이 없으면 포털은 해당 시나리오를 "미실행"으로 표시합니다.

## 구성도

```
                         [ isp-r ]  (198.51.100.0/24 WAN)
                        /    |     \
       hq-isp 198.51.100.0/30  br1-isp .4/30   br2-isp .8/30
                      /      |                                 \
               [ hq-r ]==GRE/IPsec==[ br1-r ]       [ br2-r ]==GRE/IPsec== hq-r
              lo 10.255.0.1   172.16.1.0/30  lo .2     lo .3    172.16.2.0/30
                  |                           |                    |
              [ hq-sw ]                   [ br1-sw ]           [ br2-sw ]
        VLAN10/20/30/99                VLAN10/20/99          VLAN10/20/99
        10.1.<vlan>.0/24               10.2.<vlan>.0/24      10.3.<vlan>.0/24
        hq-h10 hq-h20 hq-srv30         br1-h10 br1-h20       br2-h10 br2-h20
```

노드 14개: `hq-r br1-r br2-r isp-r hq-sw br1-sw br2-sw hq-h10 hq-h20 hq-srv30 br1-h10 br1-h20 br2-h10 br2-h20`. 랩 이름은 `watchtek`입니다(컨테이너 `clab-watchtek-<node>`).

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

설정 파일을 읽어 검사 8종(`ipUnique`, `subnetOverlap`, `ospfCoverage`, `ospfTimers`, `ipsecPeerMatch`, `aclOrder`, `natExemption`, `vlanTrunk`)을 수행합니다. Docker 없이 동작합니다.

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
- **GNS3/EVE-NG, Cisco IOS를 쓰지 않았습니다.** 설치와 라이선스 부담 없이 브라우저/Codespaces에서 실제로 구동하기 위해 containerlab + FRRouting + strongSwan + nftables를 선택했습니다. 설정 문법은 Cisco IOS가 아닙니다.
- **런타임은 증거가 생기기 전까지 검증되지 않았습니다.** `lab/`의 장비 설정은 정적 검증과 단위 테스트만 거쳤습니다. 실제 구동 결과는 `make all-evidence`가 `evidence/`를 만들어야 확인됩니다.
- 포털은 저장된 증거를 보여주는 정적 페이지이며 실시간 랩 상태는 보여주지 않습니다.

## 프로젝트 구조

| 경로 | 설명 |
|---|---|
| `lab/` | Dockerfile, `watchtek.clab.yml`, 장비별 설정(`devices/`), `ipplan.json`, `preflight.sh` |
| `scenarios/` | 장애 시나리오 F1~F5 정의(JSON) |
| `tools/validate/` | 정적 설정 검증기(8종) |
| `harness/` | 기준선, 장애 주입, 증상, 복구, 재검증, 증거 기록 |
| `evidence/` | 실제 실행 결과 JSON (`make all-evidence`로 생성) |
| `src/` | Next.js 포털(App Router) |
| `e2e/` | Playwright E2E 테스트 |
| `scripts/` | 빌드 보조 스크립트, 환경 설정 테스트 |
| `.devcontainer/` | Codespaces 환경(docker-in-docker, Node 24, containerlab) |
| `docs/` | PRD, 설계, 구현 로그, 랩 운영 가이드 |

## 테스트

```
npm test                              # Vitest 단위 테스트
npm run test:cov                      # 커버리지
PW_CHANNEL=msedge npx playwright test # E2E (Edge 채널 사용 시)
```

Windows PowerShell에서는 `$env:PW_CHANNEL='msedge'; npx playwright test`를 사용하세요.
