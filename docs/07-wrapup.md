# 07. 마무리

## 업데이트 (회차 2)
Codespaces에서 실제 랩을 실행해 `evidence/F1~F5.json`을 생성했고, 그 과정에서 실행해야만 드러나는 결함 7건을 고쳤다(05-test-report 참고). "검증 불가" 항목 중 랩 실행 관련은 해소됐다. 남은 것은 Vercel 배포뿐이다.

## 결과 요약
3개 거점(본사 + 지사 2) 가상망을 containerlab(FRR, strongSwan, nftables, VLAN 브리지)으로 정의하고, 설정 파일 4대 라우터·스위치 3대·호스트 7대, 정적 검증기(8개 검사), 장애 시나리오 F1~F5, 자동 실행 하네스, 증거 기반 열람 포털(Next.js 정적, 27페이지)을 만들었다. 검증된 것: 단위 112 tests, 커버리지 93%, typecheck, 빌드, E2E 30 tests, `npm audit` 0건.

## 사용자가 원래 요청과 달라진 점
- GNS3/EVE-NG와 Cisco IOS 문법 대신 containerlab + FRR/strongSwan/nftables를 썼다. 사용자가 "로컬 설치가 무겁다"며 Codespaces 방식(A안)을 선택했다.
- DB(Neon)는 필요하지 않아 쓰지 않았다.

## finishing 기록
`superpowers:finishing-a-development-branch`는 project-core-flow 규정대로 묻지 않고 **로컬 병합**(`worktree-feat-network-lab` -> `main`, no-ff, 병합 후 테스트 112 통과)으로 처리했다. **push·PR·Vercel 배포는 하지 않았다.** 작업 트리 `.claude/worktrees/feat-network-lab`는 앱이 관리하는 위치라 그대로 두었다(브랜치는 병합됨).

## 남은 과제
1. 가상망을 실제로 실행해 `evidence/F1~F5.json` 생성 (아래 사용자 작업). 첫 실행에서 Alpine 패키지명, charon/frrinit 경로, clab 옵션이 어긋나면 수정 루프가 필요하다.
2. 실행 후 시각 확인(증거 있는 화면), 필요 시 구성도 라벨 겹침 정리.
3. 이연: 실패 단계 오류 상세 기록, containerlab 설치 버전 고정, CSP 도입.

## 검증 불가 항목
05-test-report.md의 "검증하지 못한 것" 표 참고 (랩 런타임 전반, Codespace 자동 생성, Vercel 배포).

## 사용자 작업
1. `gh auth refresh -h github.com -s codespace` 로 권한 추가 후 Codespace 생성(또는 로컬 Docker 허용), `make all-evidence` 실행.
2. `evidence/*.json`을 커밋하면 포털의 장애 리포트가 "미실행"에서 실제 출력으로 바뀐다.
3. push와 Vercel 배포 여부 결정 (README (d) 절).
