import { describe, expect, it } from 'vitest';
import { getScenario, loadScenarios, parseScenario } from './scenario';

const valid = () => ({
  id: 'F1',
  title: 't',
  summary: 's',
  inject: [{ node: 'hq-r', cmd: 'true' }],
  recover: [{ node: 'hq-r', cmd: 'true' }],
  probes: [1, 2, 3].map((n) => ({ name: `p${n}`, node: 'hq-r', cmd: 'true', expectContains: 'x' })),
  staticFault: null,
  rootCause: 'r',
  fix: 'f',
  prevention: 'p',
});

describe('parseScenario', () => {
  it('throws on empty object', () => {
    expect(() => parseScenario({})).toThrow(Error);
  });
  it('accepts a valid scenario', () => {
    expect(parseScenario(valid()).id).toBe('F1');
  });
  it('names the field on errors', () => {
    const s = { ...valid(), id: 'F2', probes: valid().probes.slice(0, 2) };
    expect(() => parseScenario(s)).toThrow('scenario F2: probes must have at least 3 entries');
    expect(() => parseScenario({ ...valid(), id: 'F9' })).toThrow(/id/);
    expect(() => parseScenario({ ...valid(), inject: [{ node: 'hq-r' }] })).toThrow(/inject\[0\]\.cmd/);
    expect(() => parseScenario({ ...valid(), staticFault: { edits: [], expectCheck: 'nope' } })).toThrow(/staticFault\.expectCheck/);
    expect(() => parseScenario(null)).toThrow(Error);
  });
});

describe('loadScenarios', () => {
  it('loads F1..F5 in order with >= 3 probes each', () => {
    const all = loadScenarios();
    expect(all.map((s) => s.id)).toEqual(['F1', 'F2', 'F3', 'F4', 'F5']);
    for (const s of all) {
      expect(s.probes.length).toBeGreaterThanOrEqual(3);
      expect(s.inject.length).toBeGreaterThan(0);
      expect(s.recover.length).toBeGreaterThan(0);
      for (const c of [...s.inject, ...s.recover, ...s.probes]) expect(c.node).toMatch(/^(hq|br1|br2|isp)-[a-z0-9]+$/);
    }
  });
  it('getScenario', () => {
    expect(getScenario('F9')).toBeUndefined();
    expect(getScenario('F3')?.id).toBe('F3');
  });
  it('baseline probes show IPsec-protected traffic (F1)', () => {
    const cmds = getScenario('F1')!.probes.map((p) => p.cmd).join('\n');
    expect(cmds).toContain('swanctl --list-sas');
    expect(cmds).toContain('ip xfrm state');
  });
  it('F2 waits for the OSPF dead timer; F3 terminates the SA', () => {
    expect(getScenario('F2')!.inject.map((i) => i.cmd).join('\n')).toContain('sleep 45');
    expect(getScenario('F3')!.inject.map((i) => i.cmd).join('\n')).toContain('swanctl --terminate');
  });
  it("F4 probes avoid hq-h10 ICMP to hq-srv30", () => {
    for (const p of getScenario("F4")!.probes) expect(p.node === "hq-h10" && /ping/.test(p.cmd)).toBe(false);
  });
});
