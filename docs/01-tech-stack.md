# 01. 기술 스택 (조사일 2026-12-16)

## 조사 메모 (ecc:search-first)
- GNS3: 3.0.6 (2026-01 안정판, 3.x 라인), 2.2.x 라인 병행. 무료·노드 수 제한 없음. (출처: Wikipedia GNS3, newreleases.io)
- EVE-NG: Community 6.2.0-4는 2026-06 EOS/EOL. 무료 경로는 Freemium(Pro ISO 무라이선스, 7노드 제한). 최신 Pro 7.4.0-2. (출처: eve-ng.net download, cloudmylab, netpilot)
- npm 확인: next 16.5.2, @neondatabase/serverless 1.2.2, drizzle-orm 0.45.4, @xyflow/react 13.1.0(조회값), vitest 5.1.2, mermaid 12.4.1, @playwright/test 1.66.0. Node v24.21 / npm 12.0.2.
- 결정 원칙: 네트워크 랩 자체는 에이전트 샌드박스에서 실행 불가 -> 설정 파일/구성도/리포트를 "저장소 산출물"로 만들고 웹 포털(Vercel)로 열람.

## 확정 항목
| 항목 | 선택 | 선택 안 한 안과 이유 |
|---|---|---|
| 모드 | 전체 | 라이트: 설계·검토·피드백이 빠져 산출물 품질 추적 어려움 |
| 랩 플랫폼 | containerlab + FRRouting + strongSwan + nftables (컨테이너 기반, GitHub Codespaces 또는 Docker 호스트에서 실제 구동). 2026-12-16 사용자 변경 결정 | GNS3 3.0.x/EVE-NG: 로컬 설치 부담, Cisco 이미지 라이선스, 에이전트 구동 불가. Cisco IOS 문법 부록은 이번 범위 제외 |
| 포털 플랫폼 | 웹 (등급 A) | - |
| 프레임워크 | Next.js 16 + TypeScript | Astro(동적 기능 부족), 포털 없음(Vercel 배포 불가) |
| DB | 없음 (정적 파일 기반) | Neon Postgres: 산출물이 정적 파일이라 불필요. 필요 시 후속 도입 |
| 테스트 | Vitest(단위/통합) + Playwright(E2E) + 설정 파일 정적 검증 스크립트 | - |
| 계층 | 단일 Next.js 앱 (별도 서버 없음) -> 계층 분리 미적용 | - |

## 외부 서비스 허용
- 허용: Vercel 배포, GitHub push
- 비허용: Neon(DB 미사용), 유료 API, 결제, 그 외 계정 생성 서비스
- 허용했어도 실제 배포·push는 사용자 자격증명이 필요하다. 에이전트가 가용한 인증이 없으면 배포 설정만 만들고 최종 보고 맨 위에 질문으로 남긴다.

## 검증 불가 (문서 명시 예정)
- Codespaces 실행은 GitHub 계정 권한과 무료 사용 시간에 의존. 에이전트가 실행하지 못하면 사용자가 `make` 한 줄로 실행하는 절차를 제공하고 "검증 불가"로 기록.
- 이 PC에 Docker Desktop이 있으나 사용자가 로컬 설치를 원치 않아 기본 경로는 Codespaces.
- Vercel은 서버리스라 에뮬레이터 구동 불가 -> 포털은 실제 실행 결과(evidence)를 보여주는 용도.

