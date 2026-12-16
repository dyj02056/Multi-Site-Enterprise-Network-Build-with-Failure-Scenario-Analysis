# N-2 계획: 회선 상태·트래픽 관제 대시보드

N-1의 3개 거점 가상망에 관제를 붙이고, 포털에 `/monitor` 화면을 추가한다. 브랜치 `feat/n2-monitor`.

## 결정 사항

| 항목 | 결정 | 이유 |
|---|---|---|
| SNMP 관제 | 직접 만든 수집기(TypeScript) | LibreNMS(PHP, MariaDB, Redis)를 14대 랩과 같이 돌리면 2코어/8GB Codespace에 빠듯함 |
| 트래픽 분석 | NetFlow (softflowd + nfcapd + nfdump) | 가볍고 상위 N을 바로 뽑을 수 있음 |
| 포털 표시 | 실행 중 수집한 스냅샷 재생 | Vercel은 정적 호스팅이라 실시간 도구에 접속 불가. 실행하지 않은 값은 만들지 않음 |
| 같은 저장소 | 합침 | 하네스, 검증기, 증거 방식, 포털 컴포넌트를 재사용 |
| 선행 작업 | #0 F3 판정 수정 | M3가 F3를 재활용함 |

## 작업

0 F3 판정 수정 / 1 스켈레톤 / 2 스냅샷 스키마 / 3 snmpd / 4 NetFlow와 mon 노드 / 5 검증기 / 6 트래픽·용량 제한 / 7 임계치 JSON / 8 시나리오 M1~M3와 하네스 / 9 대시보드 / 10 E2E·문서·배포

세부 내용과 결과는 [N2-implementation-log.md](N2-implementation-log.md).
