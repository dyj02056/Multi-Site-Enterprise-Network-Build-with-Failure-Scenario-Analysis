# 01. PRD / 설계: 3개 거점 엔터프라이즈 가상망 구축 및 장애 시나리오 분석

작성일 2026-12-16 · 모드 전체 · 상태: 승인됨(③, 2026-12-16)

## 1. 의도
본사 1곳 + 지사 2곳의 가상 기업망을 **실제로 구동**하고, VLAN·OSPF·NAT·ACL·IPsec VPN을 설정한 뒤 장애 5개를 일부러 일으켜 원인을 분석한다. 산출물은 구성도, 설정 파일, 장애 분석 리포트(포트폴리오/제출용으로 판단). 리포트의 명령 출력은 **실제 실행 결과**여야 한다는 점이 핵심 가치다.

## 2. 목표 / 비목표 / 안티골
- 목표: 코드로 재현 가능한 랩, 실제 출력 기반 리포트, 설정 정적 검증기, Vercel에 올릴 열람 포털.
- 비목표: GNS3/EVE-NG 구동(사용자 결정으로 containerlab 대체), Cisco IOS 문법 설정, 로그인·DB, 실시간 랩 제어 웹 UI.
- 안티골: 실행하지 않은 출력을 실제인 것처럼 쓰기. (실행 못 한 값은 "검증 불가"로 표기)

## 3. 접근 방식 (선택: B + 컨테이너 구동)
| 안 | 요지 | 결과 |
|---|---|---|
| A 파일만 | .cfg/문서만 | 기각: 전체 모드·배포 요청에 약함 |
| **B 랩 코드 + 정적 검증기 + 포털** | containerlab 토폴로지와 설정이 원본, 하네스가 장애 주입·증거 수집, 포털이 열람 | **채택** |
| C 브라우저 시뮬레이터 | 라우팅 직접 에뮬레이션 | 기각: 범위 과다·부정확 |
| 구동 환경 | GNS3 로컬 / 클라우드 VM / **Codespaces 컨테이너** | **Codespaces(또는 Docker 호스트)** 채택: 설치 없음, 이미지 라이선스 없음 |

## 4. 토폴로지
- 라우터 4: hq-r, br1-r, br2-r, isp-r. 공통 이미지(FRR + strongSwan + nftables + iproute2).
- 스위치 3: hq-sw, br1-sw, br2-sw (Linux VLAN-aware 브리지, 802.1Q 트렁크, router-on-a-stick).
- 호스트(alpine): hq-h10, hq-h20, hq-srv30, br1-h10, br1-h20, br2-h10, br2-h20.
- VLAN: 본사 10 영업, 20 개발, 30 서버/DMZ, 99 관리 · 지사 10, 20, 99.
- WAN: 각 거점-isp-r 점대점 링크(공인 대역 가정), isp-r은 거점 사설망을 모른다.
- VPN: hq↔br1, hq↔br2 GRE over IPsec(strongSwan, 전송 모드), 터널 위에 OSPF Area 0. 지사 간 통신은 본사 경유.
- NAT: 각 거점 nftables masquerade, VPN 대상 트래픽은 제외.
- ACL: nftables forward 체인으로 VLAN 간 정책(예: 영업→서버 일부 포트만, 개발→관리 차단), 관리 접속 제한.
- IP 계획표는 docs/와 포털에 제공.

## 5. 장애 시나리오 5개
각 시나리오: 주입, 증상 관찰, 진단 명령, 근본 원인, 복구, 재발 방지, **실제 출력(evidence)**.
1. F1 HQ-ISP WAN 링크 다운 (인터페이스 down, 전 터널 단절, OSPF 이웃 소실)
2. F2 OSPF hello/dead 타이머 불일치 (이웃 Init/Down 고착)
3. F3 IPsec PSK 또는 제안(proposal) 불일치 (SA 미수립, GRE 불통)
4. F4 ACL 규칙 순서 오류 (정상 트래픽 차단)
5. F5 NAT 제외 누락 (VPN 트래픽이 변환되어 터널 밖으로 새거나 응답 불가)

## 6. 구성요소
- `lab/`: Dockerfile, containerlab 토폴로지(*.clab.yml), 장비별 설정(frr.conf, swanctl.conf, nftables.conf, 호스트 스크립트)
- `scenarios/F1..F5/`: scenario.json(메타), inject.sh, verify.sh, recover.sh
- `harness/`: 시나리오 실행기. 정상 기준선 수집 → 주입 → 증상 수집 → 복구 → 재검증, 결과를 `evidence/`에 저장
- `evidence/`: 실제 실행 로그(JSON + txt). 없으면 포털에 "미실행" 표시
- `tools/validate`: 설정 정적 검증기(TypeScript): IP 중복·서브넷 겹침, OSPF network 포함 여부, IPsec 양단 파라미터 일치, nftables 참조 일관성, VLAN 트렁크/서브인터페이스 일치. 장애 시나리오의 "깨진 설정"이 어느 검사에 걸리는지도 확인
- `web/`: Next.js 16 + TypeScript 정적 포털. 개요, 구성도(직접 그린 SVG), 장비별 설정 뷰어·다운로드, IP 계획표, 장애 리포트 5건(증거 포함)
- 배포: Vercel 설정(vercel.json 등) 작성. 실제 배포/GitHub push는 허용됐으나 자격증명 의존, 불가 시 최종 보고에 질문으로 남김

## 7. 검증 계획
- 정적: Vitest(검증기, 포털 데이터 로더), 커버리지 80%+
- E2E: Playwright(포털 주요 페이지)
- 실제 구동: Codespaces에서 `make up && make scenarios` 한 줄. 에이전트가 gh 권한으로 실행할 수 있으면 실행, 못 하면 "검증 불가"와 사용자 확인 절차를 05-test-report.md에 기록하고 포털에 미실행 표시.
- 제약: 이 PC의 Docker Desktop은 사용자가 원치 않아 기본 경로로 쓰지 않는다(요청 시 로컬 실행도 동일 명령).

## 8. 제약과 가정(제가 정한 것)
- Cisco IOS가 아닌 FRR/Linux 문법. 구성도·IP 계획은 GNS3 이식 가능하게 공통 문서화만 한다.
- Linux 브리지/nftables는 실제 스위치·방화벽 ACL과 동작 차이가 있음을 리포트에 명시.
- Codespaces 무료 시간은 한도가 있으므로 랩은 가벼운 이미지 1개로 통일.
- 시크릿(PSK)은 랩용 더미 값이며 .env.example로 분리.
