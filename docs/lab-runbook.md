# 랩 운영 가이드 (Runbook)

실제 랩을 Codespaces(또는 리눅스 Docker 환경)에서 띄우고 증거를 수집하는 절차입니다. 이 문서 작성 시점에는 실제 구동 증거가 없습니다. 증거는 아래 절차(`make all-evidence`)로 생성됩니다.

## 1. 준비

1. GitHub 저장소에서 Codespaces를 만듭니다(최소 2 CPU, `.devcontainer/devcontainer.json`이 자동 적용).
2. 컨테이너는 `"privileged": true`로 생성됩니다(IPsec/GRE/nftables 커널 기능에 필요). 생성 시 `postCreateCommand`가 먼저 `npm ci`를 수행하고, 이어서 `https://containerlab.dev/setup`의 설치 스크립트를 containerlab 전용 모드(`install-containerlab`)로 실행합니다(외부 다운로드, docker는 docker-in-docker 기능이 제공). containerlab은 버전을 고정하지 않은 최신판이며 버전/무결성을 검증하지 않습니다. 설치가 실패해도 `npm ci`는 이미 수행됩니다.
3. 생성 후 반드시 `containerlab version`으로 설치를 확인합니다. 그리고 터미널에서 `docker info`, `containerlab version`, `node -v`(24.x)로 확인합니다.

## 2. 한 번에 실행 (권장)

```
make all-evidence
git add evidence && git commit -m "evidence: codespaces run" && git push
```

순서: `make up`(preflight, 이미지 빌드, 배포) -> `make scenarios` -> `make down`. 중간에 실패해도 `make down`은 항상 실행됩니다. 종료 코드는 첫 실패의 코드입니다.

## 3. 단계별 수동 실행

```
make preflight     # 환경 점검만 (배포 안 함)
make up            # preflight -> docker build -t watchtek-node:latest lab -> containerlab deploy --reconfigure
make scenarios     # F1~F5 전부 실행, evidence/F*.json 기록
make down          # containerlab destroy --cleanup
```

### 시나리오 하나만 다시 실행

랩이 떠 있는 상태에서:

```
npm run scenarios -- F3 --env codespaces:$(git rev-parse --short HEAD)
```

`F1`~`F5` 중 하나를 지정합니다. 해당 `evidence/<id>.json`만 덮어씁니다. 랩이 실행 중이 아니면 종료 코드 2로 끝나고 증거를 쓰지 않습니다. 환경 라벨은 `make scenarios ENV_LABEL=<문자열>`로 바꿀 수 있습니다.

### 시나리오 목록

| ID | 내용 |
|---|---|
| F1 | 본사 WAN 링크 다운 |
| F2 | OSPF 타이머 불일치 (dead 40초 대기 포함) |
| F3 | IPsec PSK 불일치 |
| F4 | ACL 규칙 순서 오류 |
| F5 | NAT 예외 규칙 누락 |

## 4. 증거 읽는 법

`evidence/<id>.json`에는 환경 라벨(`codespaces:<git sha>`), 기준선 프로브, 장애 주입 후 증상, 복구 후 재검증 결과가 단계별로 들어 있습니다. 포털의 시나리오 상세 페이지가 같은 내용을 보여줍니다.

- `injectOk` / `recoverOk`가 둘 다 true여야 정상 수행입니다.
- 한 프로브 출력이 20,000자를 넘으면 잘리고 잘렸다는 표시가 남습니다.
- 프로브가 예외나 타임아웃이어도 복구 명령은 실행되며 오류가 증거에 기록됩니다.
- 기대한 증상이 관찰되지 않으면 "관찰되지 않음"으로 기록됩니다(예: F5). 손으로 고쳐 쓰지 마세요.
- 깨지거나 스키마에 맞지 않는 JSON은 포털에서 "미실행"으로 취급됩니다.

## 5. 문제 해결 (preflight 메시지별)

preflight는 실패하면 `검증 불가:`로 시작하는 메시지를 출력하고 종료 코드 3으로 끝납니다. 배포는 시작되지 않고 증거도 만들어지지 않습니다.

| 메시지 요지 | 원인 | 조치 |
|---|---|---|
| docker 명령이 없습니다 | Docker 미설치 | Codespaces devcontainer를 사용하거나 Docker 설치 |
| Docker 데몬에 연결할 수 없습니다 | 데몬 미기동/권한 | 데몬 시작, `sudo` 또는 docker 그룹 권한 확인. Codespaces는 컨테이너를 Rebuild |
| containerlab 이 설치되어 있지 않습니다 | 설치 스크립트 실패 | `curl -sL https://containerlab.dev/setup \| sudo -E bash -s "install-containerlab"` 재실행 |
| GRE 터널을 만들 수 없습니다 | `ip_gre` 모듈 없음/권한 없음 | 아래 6절 |
| `ip xfrm state` 를 읽을 수 없습니다 | xfrm(IPsec) 커널 지원/권한 없음 | 아래 6절 |
| nft 를 사용할 수 없습니다 | `nf_tables` 모듈 또는 nft 없음 | 아래 6절 |

기타:

- `랩이 실행 중이 아닙니다: make up 먼저` (종료 코드 2): `make up`을 먼저 실행하세요.
- 이전 배포가 남아 있으면 `make up`이 `--reconfigure`로 다시 만듭니다. 그래도 꼬이면 `make down` 후 재시도하세요.

## 6. 커널 모듈이 없을 때

1. 리눅스 호스트라면 `sudo modprobe ip_gre nf_tables xfrm_user`를 시도하세요.
2. 그래도 실패하면(Codespaces 기본 이미지가 모듈을 막는 경우 등) 이 환경에서는 해당 시나리오를 실행할 수 없습니다. **증거를 만들거나 손으로 쓰지 마세요.** 포털은 "미실행"으로 남고, 테스트 리포트에는 "검증 불가"로 기록합니다.
3. 대안: 모듈을 허용하는 다른 리눅스 VM이나 로컬 리눅스 Docker에서 같은 명령(`make all-evidence`)을 실행합니다.

## 7. 비용과 정리

- Codespaces는 월 무료 사용 시간이 정해져 있습니다. 랩은 이미지 1개로 구성하고 한 번에 수집(`make all-evidence`)해서 시간을 줄입니다.
- 작업이 끝나면 반드시 `make down`을 실행하고, 쓰지 않는 Codespace는 중지/삭제하세요.
- `postCreateCommand`는 containerlab.dev에서 스크립트를 내려받습니다. 외부 다운로드를 원치 않으면 devcontainer에서 해당 단계를 제거하고 직접 설치하세요.
