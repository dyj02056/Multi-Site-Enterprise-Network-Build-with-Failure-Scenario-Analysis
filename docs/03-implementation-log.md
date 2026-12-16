# 03. 구현 로그

- 2026-12-16 워크트리 `feat-network-lab`(브랜치 worktree-feat-network-lab) 생성: 질문 없이 추천값 적용.
- 판단: Exec/ProbeResult/Evidence 는 `harness/types.ts`(타입 전용)로 분리(02-analysis-design).
- 판단: `.gitattributes` `* text=auto eol=lf`, loadLabConfig는 CRLF를 LF로 정규화(Windows에서 다중행 치환 안정화).
- Task 1 완료: 스켈레톤+스모크 (6c99469), 리뷰 통과. 남은 사항: Playwright 브라우저 미설치(Task 7에서 설치).
- Task 2 완료: 검증기 (afb410c), 리뷰 통과. Minor는 Task 3에 병합.
- Task 3 완료: 랩 설정(ee66305) + 수정 1회(4fc6c0c). 실제 구동 검증은 Task 9. 이연 Minor: Alpine 패키지명, charon 경로, frrinit.sh 경로 등 런타임 미검증.
- Task 4 완료: 시나리오 5개 (bbb864f) + 수정 1회(13ec928). scenario.ts(순수)/scenario-fs.ts 분리.
- Task 5 완료: 하네스 (ce6aa62) + 수정 1회(8ee4641: 전체 stdout 기준 판정, parseArgs). 이연: 실패한 inject/recover 단계의 오류 상세 미기록.
- Task 6 완료: 포털 페이지 (ef24c09), 리뷰 통과. 이연 Minor: scenarioId==id 가드 등(최종 리뷰에서 분류).
- Task 7 완료: E2E 29개 통과(Edge) (e253076..683a077). 파비콘 404 결함 수정 포함. 기본 chromium 경로는 로컬 미검증.
- Task 8 완료: Makefile/preflight/devcontainer/README/runbook/vercel.json (526e796) + 수정 1회(61ccbe3). 런타임 미검증.
- Task 9: 실제 구동·증거 수집은 이 환경에서 불가(gh codespace 권한 없음, 로컬 Docker는 사용자가 원치 않음). 증거 미생성, 검증 불가로 기록. push/배포는 하지 않음.
