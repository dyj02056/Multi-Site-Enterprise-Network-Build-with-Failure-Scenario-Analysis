#!/bin/sh
# 랩 배포 전 환경 점검. 하나라도 실패하면 "검증 불가:" 를 출력하고 종료 코드 3 으로 끝난다(배포하지 않음).
# 멱등: 몇 번을 실행해도 같은 결과이며 pf-gre0 인터페이스를 남기지 않는다.
# sudo 는 -n(비대화형)만 쓴다: 암호를 물어보며 멈추지 않는다.

if [ "$(id -u)" = "0" ]; then SUDO=""; else SUDO="sudo -n"; fi

cleanup() { $SUDO ip link delete pf-gre0 >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

fail() {
  echo "$1" >&2
  exit 3
}

# 1. Docker CLI / 데몬 (sudo 없이 `docker info` 가 되어야 한다: make/시나리오 도구도 sudo 없이 docker 를 호출)
command -v docker >/dev/null 2>&1 || fail "검증 불가: docker 명령이 없습니다. Docker(또는 docker-in-docker 기능)를 설치하세요."
docker info >/dev/null 2>&1 \
  || fail "검증 불가: sudo 없이 Docker 데몬에 연결할 수 없습니다. 데몬을 실행하고, 현재 사용자를 docker 그룹에 추가하거나(sudo usermod -aG docker \$USER 후 재로그인) root 로 실행하세요."

# 2. containerlab
command -v containerlab >/dev/null 2>&1 || fail "검증 불가: containerlab 이 설치되어 있지 않습니다. 'curl -sL https://containerlab.dev/setup | sudo -E bash -s \"install-containerlab\"' 로 설치하세요."

# 3. 커널 기능: GRE (ip_gre 모듈)
cleanup
$SUDO ip link add pf-gre0 type gre local 127.0.0.1 remote 127.0.0.2 >/dev/null 2>&1 \
  || fail "검증 불가: GRE 터널을 만들 수 없습니다. 커널 모듈 ip_gre 가 없거나, 비밀번호 없는 sudo/root 권한이 없어 IPsec+GRE 시나리오를 실행할 수 없습니다."
cleanup

# 4. 커널 기능: xfrm (IPsec)
$SUDO ip xfrm state >/dev/null 2>&1 \
  || fail "검증 불가: 'ip xfrm state' 를 읽을 수 없습니다. 커널 xfrm(IPsec) 지원이 없거나 비밀번호 없는 sudo/root 권한이 없어 IPsec 검증을 할 수 없습니다."

# 5. 커널 기능: nftables
if ! { $SUDO nft --version >/dev/null 2>&1 && $SUDO nft list tables >/dev/null 2>&1; }; then
  fail "검증 불가: nft 를 사용할 수 없습니다. nf_tables 커널 모듈/nft 명령이 없거나 비밀번호 없는 sudo/root 권한이 없어 NAT/ACL 검증을 할 수 없습니다."
fi

echo "preflight OK: docker, containerlab, gre, xfrm, nftables 사용 가능"
