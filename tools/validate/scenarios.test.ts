import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadLabConfig } from './load';
import { validateLab } from './checks';
import type { Scenario } from '../../src/lib/scenario';
import { loadScenarios } from '../../src/lib/scenario-fs';

const LAB = fileURLToPath(new URL('../../lab', import.meta.url));
const read = (rel: string) => readFileSync(path.join(LAB, rel), 'utf8').replace(/\r\n/g, '\n');

function overridesFromEdits(s: Scenario): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of s.staticFault!.edits) {
    const src = out[e.file] ?? read(e.file);
    const n = src.split(e.find).length - 1;
    if (n !== 1) throw new Error(`${s.id}: find must match exactly once in ${e.file}, matched ${n}`);
    out[e.file] = src.replace(e.find, () => e.replace);
  }
  return out;
}

describe('scenario static faults', () => {
  const all = loadScenarios();
  it('unmodified lab is clean', () => {
    expect(validateLab(loadLabConfig(LAB))).toEqual([]);
  });
  it('F1 is runtime-only', () => {
    expect(all.find((s) => s.id === 'F1')!.staticFault).toBeNull();
  });
  for (const s of all.filter((x) => x.staticFault)) {
    it(`${s.id}: edits apply once each and yield ${s.staticFault!.expectCheck}`, () => {
      const findings = validateLab(loadLabConfig(LAB, overridesFromEdits(s)));
      expect(findings.some((f) => f.check === s.staticFault!.expectCheck)).toBe(true);
    });
  }
  it('expected checks are F2 ospfTimers, F3 ipsecPeerMatch, F4 aclOrder, F5 natExemption', () => {
    expect(all.filter((s) => s.staticFault).map((s) => [s.id, s.staticFault!.expectCheck])).toEqual([
      ['F2', 'ospfTimers'], ['F3', 'ipsecPeerMatch'], ['F4', 'aclOrder'], ['F5', 'natExemption'],
    ]);
  });
});

describe('scenario probe robustness', () => {
  // F3 regression: an IPsec probe pinned to a literal IPv4 judged a healthy tunnel as failed
  // because the live SA addresses differed from the planned ones.
  it('IPsec state probes do not pin an IPv4 literal', () => {
    const ipv4 = /\b\d{1,3}(\.\d{1,3}){3}\b/;
    for (const s of loadScenarios()) {
      for (const p of s.probes) {
        if (!/xfrm|swanctl/.test(p.cmd)) continue;
        expect(p.expectContains ?? '', `${s.id}: ${p.name}`).not.toMatch(ipv4);
        expect(p.expectNotContains ?? '', `${s.id}: ${p.name}`).not.toMatch(ipv4);
      }
    }
  });
});
