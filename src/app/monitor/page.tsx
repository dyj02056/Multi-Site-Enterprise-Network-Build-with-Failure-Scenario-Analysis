import { loadMonitorConfig, loadMonitorEvidence, loadMonitorScenarios, loadThresholds } from '@/lib/monitor-fs';
import { FAULT_FOR_MONITOR } from '@/lib/summary';
import { MonitorDashboard } from '@/components/monitor/MonitorDashboard';

export const metadata = { title: '관제' };

export default function Monitor() {
  const cfg = loadMonitorConfig();
  const th = loadThresholds();
  const scenarios = loadMonitorScenarios();
  // MONITOR_EVIDENCE_DIR is only set by the E2E config (simulated fixtures); production reads monitor-evidence/.
  const dir = process.env.MONITOR_EVIDENCE_DIR;
  const evidence = Object.fromEntries(scenarios.map((s) => [s.id, loadMonitorEvidence(s.id, dir)]));
  const ran = Object.values(evidence).filter(Boolean).length;
  return (
    <>
      <h1>관제 대시보드</h1>
      <p className="lede">회선 · 트래픽 · 알림을 한 화면에서. 실제 랩 실행 중 수집한 스냅샷을 단계별로 재생합니다.</p>
      <p className="notice">실행 {ran}/{scenarios.length}. 실행하지 않은 시나리오는 &quot;미실행&quot;으로 표시하며 값을 만들어 보여주지 않습니다.</p>
      <MonitorDashboard
        scenarios={scenarios.map(({ id, title, summary, rootCause, fix, prevention }) => ({ id, title, summary, rootCause, fix, prevention, faultId: FAULT_FOR_MONITOR[id] }))}
        evidence={evidence}
        links={cfg.links}
        rules={th.rules.map((r) => ({ id: r.id, title: r.title, severity: r.severity }))}
        topN={cfg.topN}
        capacityMbps={cfg.capacityBps / 1e6}
        warn={th.rules.find((r) => r.id === 'util-warn')?.value ?? 70}
        crit={th.rules.find((r) => r.id === 'util-crit')?.value ?? 90}
      />
      <h2>관제 구성도</h2>
      <figure className="figure"><img src="/images/monitor.svg" alt="관제 구성도: 라우터의 SNMP 카운터와 NetFlow가 수집기로 모이고, 임계치 JSON으로 알림을 판정해 증거 파일로 저장하며, 포털의 관제 화면이 이를 재생한다" width={1200} height={380} /></figure>
    </>
  );
}
