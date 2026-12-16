import { loadLabConfig } from './load';
import { validateLab } from './checks';
import { MONITOR_CHECK_COUNT, loadMonitorInput, validateMonitor } from './monitor';

const labDir = process.argv[2] ?? 'lab';
const cfg = loadLabConfig(labDir);
const findings = [...validateLab(cfg), ...validateMonitor(loadMonitorInput(labDir, cfg.ipplan, cfg.files))];
if (findings.length === 0) {
  console.log(`OK: ${labDir} 정적 검증 통과 (8개 검사 + 관제 ${MONITOR_CHECK_COUNT}개 검사)`);
} else {
  for (const f of findings) console.log(`[${f.severity}] ${f.check} ${f.device}: ${f.message}`);
  console.log(`${findings.length}건의 Finding`);
}
process.exit(findings.some((f) => f.severity === 'error') ? 1 : 0);
