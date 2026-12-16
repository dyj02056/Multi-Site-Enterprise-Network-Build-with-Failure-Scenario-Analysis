import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDeviceNames, listDeviceFiles, loadEvidence } from './content';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const probe = { name: 'p', node: 'hq-r', cmd: 'x', code: 0, output: 'ok', truncated: false, passed: true };
const good = {
  scenarioId: 'F1',
  ranAt: '2026-01-01T00:00:00Z',
  env: 'codespaces',
  phases: { baseline: [probe], fault: [{ ...probe, passed: false }], recovered: [probe] },
  injectOk: true,
  recoverOk: true,
};

describe('loadEvidence', () => {
  it('returns null when the file is missing', () => {
    expect(loadEvidence('F1', dir)).toBeNull();
  });
  it('returns null for broken JSON', () => {
    fs.writeFileSync(path.join(dir, 'F1.json'), '{ not json');
    expect(loadEvidence('F1', dir)).toBeNull();
  });
  it('returns null for schema-invalid shapes', () => {
    const bad = [
      {},
      [],
      null,
      { ...good, env: 5 },
      { ...good, phases: { baseline: [], fault: [] } },
      { ...good, phases: { ...good.phases, fault: [{ name: 'x' }] } },
      { ...good, injectOk: 'yes' },
    ];
    for (const b of bad) {
      fs.writeFileSync(path.join(dir, 'F1.json'), JSON.stringify(b));
      expect(loadEvidence('F1', dir)).toBeNull();
    }
  });
  it('loads valid evidence', () => {
    fs.writeFileSync(path.join(dir, 'F1.json'), JSON.stringify(good));
    expect(loadEvidence('F1', dir)?.env).toBe('codespaces');
  });
  it('returns null when scenarioId does not match the requested id', () => {
    fs.writeFileSync(path.join(dir, 'F2.json'), JSON.stringify(good)); // copied F1 evidence under another name
    expect(loadEvidence('F2', dir)).toBeNull();
  });
  it('loads when scenarioId matches the requested id', () => {
    fs.writeFileSync(path.join(dir, 'F2.json'), JSON.stringify({ ...good, scenarioId: 'F2' }));
    expect(loadEvidence('F2', dir)?.scenarioId).toBe('F2');
  });
  it('never throws on odd ids', () => {
    expect(loadEvidence('../x', dir)).toBeNull();
    expect(loadEvidence('F1', path.join(dir, 'nope'))).toBeNull();
  });
});

describe('device content', () => {
  it('lists the 14 ipplan devices', () => {
    const n = getDeviceNames();
    expect(n).toHaveLength(14);
    expect(n).toContain('hq-r');
    expect(n).toContain('br2-h20');
  });
  it('lists LF-normalized files for a router', () => {
    const files = listDeviceFiles('hq-r');
    expect(files.map((f) => f.file)).toEqual(expect.arrayContaining(['frr.conf', 'swanctl.conf', 'nftables.conf']));
    for (const f of files) expect(f.content).not.toContain('\r');
  });
  it('hosts share the common host setup script', () => {
    expect(listDeviceFiles('hq-h10').map((f) => f.file)).toEqual(['setup.sh']);
  });
  it('returns [] for unknown devices', () => {
    expect(listDeviceFiles('nope')).toEqual([]);
  });
});
