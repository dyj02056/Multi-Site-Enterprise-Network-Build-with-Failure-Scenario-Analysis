// Generates e2e/fixtures/monitor-evidence/*.json from the SIMULATED lab (harness/fake-lab.ts).
// These are test fixtures for the portal UI. They must never be copied into monitor-evidence/.
import fs from 'node:fs';
import path from 'node:path';
import { fakeLab } from '../harness/fake-lab';
import { runMonitorScenario } from '../harness/monitor-runner';
import { loadMonitorConfig, loadMonitorScenarios, loadThresholds } from '../src/lib/monitor-fs';

const out = path.join(process.cwd(), 'e2e', 'fixtures', 'monitor-evidence');
fs.mkdirSync(out, { recursive: true });
const cfg = loadMonitorConfig();
const th = loadThresholds();
for (const s of loadMonitorScenarios().filter((x) => x.id === 'M1' || x.id === 'M2')) { // M3 stays absent: tests the "미실행" state
  const ev = await runMonitorScenario(s, cfg, th, fakeLab({ down: false, flood: false, saBroken: false }, []), {
    sleep: async () => undefined,
    now: () => new Date('2026-01-01T00:00:00Z'),
    env: 'test-fixture (simulated lab, NOT real evidence)',
  });
  fs.writeFileSync(path.join(out, `${s.id}.json`), JSON.stringify(ev, null, 2) + '\n');
  console.log(`wrote ${s.id}`);
}
