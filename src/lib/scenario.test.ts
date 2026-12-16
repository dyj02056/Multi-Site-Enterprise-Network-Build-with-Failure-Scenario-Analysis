import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NODES, parseScenario, type Scenario } from './scenario';
import { getScenario, loadScenarios } from './scenario-fs';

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
    expect(() => parseScenario({ ...valid(), id: 'F2', inject: [{ node: 'hq-foo', cmd: 'true' }] })).toThrow('scenario F2: inject[0].node "hq-foo" is not a lab node');
    expect(() => parseScenario({ ...valid(), probes: [...valid().probes.slice(0, 2), { name: 'x', node: 'nope', cmd: 'c' }] })).toThrow(/probes\[2\]\.node/);
    expect(() => parseScenario({ ...valid(), staticFault: { edits: 'x', expectCheck: 'aclOrder' } })).toThrow(/staticFault\.edits/);
    expect(() => parseScenario({ ...valid(), probes: valid().probes.map((p) => ({ ...p, expectContains: 5 })) })).toThrow(/probes\[0\]\.expectContains/);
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
      for (const c of [...s.inject, ...s.recover, ...s.probes]) expect(NODES).toContain(c.node);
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

describe('drift against lab files', () => {
  const lab = (rel: string) => readFileSync(new URL(`../../lab/${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  it('F3 sed pattern exists in br2-r swanctl.conf', () => {
    const f3 = getScenario('F3')!;
    expect(f3.inject[0].cmd).toContain('labonly-psk-hq-br2');
    expect(f3.recover[0].cmd).toContain('labonly-psk-hq-br2');
    expect(lab('devices/br2-r/swanctl.conf')).toContain('labonly-psk-hq-br2');
    for (const c of [f3.inject[2].cmd, f3.recover[1].cmd]) expect(c).toContain('--timeout 10');
  });
  it('F4 runtime inject swaps the same two rules as its staticFault', () => {
    const f4 = getScenario('F4') as Scenario;
    const cmd = f4.inject[0].cmd;
    const [allow, drop] = f4.staticFault!.edits[0].find.trim().split('\n').map((l) => l.trim());
    const [dropAfter, allowAfter] = f4.staticFault!.edits[0].replace.trim().split('\n').map((l) => l.trim());
    expect([dropAfter, allowAfter]).toEqual([drop, allow]);
    const norm = (l: string) => l.replace(/"/g, '');
    const iDrop = cmd.indexOf(norm(drop));
    const iAllow = cmd.indexOf(norm(allow));
    expect(iDrop).toBeGreaterThan(-1);
    expect(iAllow).toBeGreaterThan(iDrop);
  });
  it('F5 probe cleans its temporary route', () => {
    const f5 = getScenario('F5')!;
    expect(f5.probes[1].cmd.startsWith("trap 'ip route del 10.1.30.10/32")).toBe(true);
    expect(f5.recover[0].cmd.startsWith('ip route del 10.1.30.10/32')).toBe(true);
  });
});
