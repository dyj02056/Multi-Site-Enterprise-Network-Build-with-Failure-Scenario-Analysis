import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadMonitorEvidence, loadMonitorScenarios } from './monitor-fs';

describe('monitor loaders', () => {
  it('loads M1..M3 in numeric order', () => {
    expect(loadMonitorScenarios().map((s) => s.id)).toEqual(['M1', 'M2', 'M3']);
  });
  it('returns null (미실행) when evidence is missing or malformed, never a made-up value', () => {
    expect(loadMonitorEvidence('M9')).toBeNull();
    const tmp = fs.mkdtempSync(path.join(process.cwd(), 'tmp-mon-'));
    try {
      fs.writeFileSync(path.join(tmp, 'M1.json'), '{"scenarioId":"M1"}');
      fs.writeFileSync(path.join(tmp, 'M2.json'), 'not json');
      expect(loadMonitorEvidence('M1', tmp)).toBeNull();
      expect(loadMonitorEvidence('M2', tmp)).toBeNull();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
  it('simulated fixtures are labelled and never live in monitor-evidence/', () => {
    const fx = path.join(process.cwd(), 'e2e', 'fixtures', 'monitor-evidence');
    for (const f of fs.readdirSync(fx)) expect(JSON.parse(fs.readFileSync(path.join(fx, f), 'utf8')).env).toMatch(/^test-fixture/);
    const real = path.join(process.cwd(), 'monitor-evidence');
    for (const f of fs.readdirSync(real).filter((x) => x.endsWith('.json'))) {
      expect(JSON.parse(fs.readFileSync(path.join(real, f), 'utf8')).env, f).not.toMatch(/^test-fixture/);
    }
  });
});
