# 실제 랩(containerlab)은 Linux + Docker 환경(예: GitHub Codespaces)에서만 동작한다.
SUDO := $(shell [ "$$(id -u)" = "0" ] || echo sudo)
ENV_LABEL ?= codespaces:$(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)

up: preflight
	docker build -t watchtek-node:latest lab
	$(SUDO) containerlab deploy -t lab/watchtek.clab.yml --reconfigure

down:
	$(SUDO) containerlab destroy -t lab/watchtek.clab.yml --cleanup

scenarios:
	npm run scenarios -- all --env $(ENV_LABEL)

validate:
	npm run validate

web:
	npm run build

preflight:
	sh lab/preflight.sh

# up -> scenarios 순서로 실행하고, 실패해도 항상 down 을 실행한 뒤 첫 실패 코드로 종료한다.
all-evidence:
	@$(MAKE) up && $(MAKE) scenarios; rc=$$?; $(MAKE) down; exit $$rc

.PHONY: up down scenarios validate web preflight all-evidence
