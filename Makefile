# 실제 랩(containerlab)은 Linux + Docker 환경(예: GitHub Codespaces)에서만 동작한다.
SUDO := $(shell [ "$$(id -u)" = "0" ] || echo sudo -n)
ENV_LABEL ?= $(if $(CODESPACES),codespaces,linux):$(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)

up: preflight
	docker build -t watchtek-node:latest lab
	$(SUDO) containerlab deploy -t lab/watchtek.clab.yml --reconfigure

down:
	$(SUDO) containerlab destroy -t lab/watchtek.clab.yml --cleanup

scenarios:
	npm run scenarios -- all --env $(ENV_LABEL)

monitor:
	npm run monitor -- all --env $(ENV_LABEL)

validate:
	npm run validate

web:
	npm run build

preflight:
	sh lab/preflight.sh

# up -> scenarios 순서로 실행하고, 실패해도 항상 down 을 실행한 뒤 첫 실패 코드로 종료한다.
# 참고: preflight 가 실패해도 down 이 한 번 더 실행된다(배포된 것이 없으니 무해한 잡음).
all-evidence:
	@$(MAKE) up && sleep 45 && $(MAKE) scenarios; rc=$$?; $(MAKE) down; exit $$rc

# N-2: 관제 시나리오 M1~M3. all-evidence 와 같은 방식으로 실패해도 항상 down 을 실행한다.
monitor-evidence:
	@$(MAKE) up && sleep 45 && $(MAKE) monitor; rc=$$?; $(MAKE) down; exit $$rc

.PHONY: up down scenarios monitor monitor-evidence validate web preflight all-evidence
