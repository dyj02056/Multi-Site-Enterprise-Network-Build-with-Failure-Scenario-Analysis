import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  bitsPerSec, buildPollCommand, compare, computeSample, errPct, evaluateStep, firing, isMonitorEvidence,
  judgeScenario, metricValue, parseMonitorConfig, parseMonitorScenario, parseNfdumpTop, parsePoll, parseThresholds,
  unknownSample, utilPct, type Alert, type LinkSample, type MonitorEvidence, type MonitorScenario, type MonitorStep,
} from './monitor';

const j = (rel: string) => JSON.parse(readFileSync(path.join(process.cwd(), rel), 'utf8'));
const cfg = parseMonitorConfig(j('lab/monitor/monitor.json'));
const th = parseThresholds(j('lab/monitor/thresholds.json'));
const s = (id: string, o: Partial<LinkSample> = {}): LinkSample => ({ ...unknownSample(id), up: true, utilPct: 10, errPct: 0, ...o });

describe('numbers', () => {
  it('bitsPerSec', () => {
    expect(bitsPerSec(0, 1_250_000, 1)).toBe(10_000_000);
    expect(bitsPerSec(100, 50, 1)).toBeNull(); // counter reset
    expect(bitsPerSec(0, 10, 0)).toBeNull();
  });
  it('utilPct takes the busier direction and rounds to 0.1', () => {
    expect(utilPct(2_000_000, 9_500_000, 10_000_000)).toBe(95);
    expect(utilPct(null, null, 10_000_000)).toBeNull();
    expect(utilPct(7_049_999, 0, 10_000_000)).toBe(70.5);
  });
  it('errPct', () => {
    expect(errPct(0, 0)).toBe(0);
    expect(errPct(1, 99)).toBe(1);
    expect(errPct(-1, 5)).toBeNull();
  });
});

describe('compare is numeric (0% must never satisfy >= 100)', () => {
  it('numeric semantics', () => {
    expect(compare('>=', 0, 100)).toBe(false);
    expect(compare('>=', 100, 70)).toBe(true);
    expect(compare('>=', 9, 70)).toBe(false); // "9" >= "70" is true as strings
    expect(compare('==', 0, 0)).toBe(true);
  });
  it('rule thresholds are 70 / 90 and boundaries are inclusive', () => {
    const at = (u: number) => evaluateStep([], [s('hq-wan', { utilPct: u })], { ...th, forSamples: 1 }, cfg.links).map((a) => a.rule).sort();
    expect(at(69.9)).toEqual([]);
    expect(at(70)).toEqual(['util-warn']);
    expect(at(89.9)).toEqual(['util-warn']);
    expect(at(90)).toEqual(['util-crit', 'util-warn']);
  });
});

describe('evaluateStep state machine', () => {
  const links = cfg.links;
  it('needs forSamples consecutive samples, then fires, then clears once', () => {
    const bad = [s('br1-wan', { up: false })];
    const good = [s('br1-wan')];
    const a1 = evaluateStep([], bad, th, links);
    expect(a1).toEqual([{ rule: 'link-down', link: 'br1-wan', severity: 'critical', state: 'pending', n: 1 }]);
    const a2 = evaluateStep(a1, bad, th, links);
    expect(a2[0]).toMatchObject({ state: 'firing', n: 2 });
    const a3 = evaluateStep(a2, good, th, links);
    expect(a3).toEqual([{ rule: 'link-down', link: 'br1-wan', severity: 'critical', state: 'cleared', n: 0 }]);
    expect(evaluateStep(a3, good, th, links)).toEqual([]);
  });
  it('a pending alert that stops holding is dropped silently', () => {
    const a1 = evaluateStep([], [s('hq-wan', { up: false })], th, links);
    expect(evaluateStep(a1, [s('hq-wan')], th, links)).toEqual([]);
  });
  it('unknown metrics never alert', () => {
    expect(evaluateStep([], [unknownSample('hq-wan')], th, links)).toEqual([]);
  });
  it('ipsec-sa-missing applies to tunnels only', () => {
    const out = evaluateStep([], [s('hq-wan', { sa: false }), s('tun-br2', { sa: false })], { ...th, forSamples: 1 }, links);
    expect(out.map((a) => `${a.rule}@${a.link}`)).toEqual(['ipsec-sa-missing@tun-br2']);
  });
  it('metricValue maps booleans to 1/0', () => {
    expect(metricValue(s('x', { up: false }), 'up')).toBe(0);
    expect(metricValue(s('x', { sa: true }), 'sa')).toBe(1);
  });
});

describe('poll command / parser', () => {
  it('builds an snmpget command with the lab community and no shell metacharacters from config', () => {
    const c = buildPollCommand(cfg.links[0], cfg);
    expect(c).toContain('-c labonly-ro');
    expect(c).toContain('IF-MIB::ifHCInOctets.$IDX');
    expect(c).toContain('sysUpTimeInstance'); // time base comes from the agent, same request as the counters
    expect(c).not.toContain('/proc/uptime');
    expect(c).toContain('/sys/class/net/eth1/ifindex');
    expect(c).not.toContain('swanctl');
    expect(buildPollCommand(cfg.links.find((l) => l.id === 'tun-br2')!, cfg)).toContain('grep gre-br2 | grep -c INSTALLED');
  });
  it('rejects unsafe interface names', () => {
    expect(() => buildPollCommand({ ...cfg.links[0], ifName: 'eth1; rm -rf /' }, cfg)).toThrow(/unsafe/);
  });
  // V = sysUpTime(1/100 s) oper inOct outOct inErr outErr inPk outPk ; the two reads are 10.00 s apart
  const out = (o: { oper2?: number; out2?: number; err2?: number; sa?: number; ticks2?: number }) =>
    ['V1 10000 1 1000 1000 0 0 10 10', `V2 ${o.ticks2 ?? 11000} ${o.oper2 ?? 1} 1000 ${o.out2 ?? 1000} ${o.err2 ?? 0} 0 10 10`, ...(o.sa === undefined ? [] : [`S ${o.sa}`])].join('\n');
  it('computes utilisation from two counter reads', () => {
    // 12_500_000 bytes in 10 s = 10 Mbit/s = 100 % of 10 Mbit/s
    const smp = computeSample(cfg.links[0], parsePoll(out({ out2: 1000 + 12_500_000 })), cfg);
    expect(smp).toMatchObject({ id: 'hq-wan', up: true, utilPct: 100, errPct: 0, sa: null });
  });
  it('uses the agent time base: a 20 s gap halves the rate', () => {
    const smp = computeSample(cfg.links[0], parsePoll(out({ out2: 1000 + 12_500_000, ticks2: 12000 })), cfg);
    expect(smp.utilPct).toBe(50);
  });
  it('reports link down and SA state', () => {
    const smp = computeSample(cfg.links.find((l) => l.id === 'tun-br2')!, parsePoll(out({ oper2: 2, sa: 0 })), cfg);
    expect(smp).toMatchObject({ up: false, sa: false });
  });
  it('rejects garbage', () => {
    expect(() => parsePoll('V1 Timeout: No Response\nV2 1 2 3 4 5 6 7 8')).toThrow(/unparseable/);
    expect(() => parsePoll('nothing')).toThrow(/unparseable/);
  });
});

describe('nfdump top-N parser', () => {
  const csv = [
    'ts,te,td,pr,val,fl,flP,pkt,pktP,byt,bytP,pps,bps,bpp', // nfdump 1.7.6 header, as seen in the real lab
    '2026-01-01 00:00:00,2026-01-01 00:00:10,10,any,10.2.10.10,3,50,900,90,9000000,95,90,7200000,10000',
    '2026-01-01 00:00:00,2026-01-01 00:00:10,10,any,10.1.10.10,2,30,100,10,40000,5,10,32000,400',
    'Summary',
    'flows,bytes,packets',
    '5,9040000,1000',
  ].join('\n');
  it('sorts by bytes and ignores summary lines', () => {
    expect(parseNfdumpTop(csv, 5)).toEqual([{ ip: '10.2.10.10', bytes: 9_000_000 }, { ip: '10.1.10.10', bytes: 40_000 }]);
    expect(parseNfdumpTop(csv, 1)).toHaveLength(1);
  });
  it('still accepts the older ibyt column name', () => {
    expect(parseNfdumpTop('val,ibyt\n10.0.0.1,5', 5)).toEqual([{ ip: '10.0.0.1', bytes: 5 }]);
  });
  it('throws without a header', () => {
    expect(() => parseNfdumpTop('garbage', 5)).toThrow(/header/);
  });
});

describe('real config files parse', () => {
  it('lab/monitor/*.json and scenarios/M*.json', () => {
    expect(cfg.links).toHaveLength(5);
    expect(th.rules.map((r) => r.id)).toEqual(['link-down', 'util-warn', 'util-crit', 'err-rate', 'ipsec-sa-missing']);
    expect(() => parseThresholds({ forSamples: 0, rules: [] })).toThrow();
    expect(() => parseMonitorConfig({})).toThrow();
  });
});

const scen: MonitorScenario = parseMonitorScenario({
  id: 'M9', title: 't', summary: 's', setup: [], inject: [], recover: [], teardown: [], settleSec: 0,
  expect: { firing: [{ rule: 'link-down', link: 'br1-wan' }], topTalker: '10.2.10.10' }, rootCause: 'r', fix: 'f', prevention: 'p',
});
const step = (phase: MonitorStep['phase'], alerts: Alert[], top: string[] = []): MonitorStep => ({
  phase, label: phase, at: 'x', links: [], topTalkers: top.map((ip) => ({ ip, bytes: 1 })), alerts, errors: [],
});
const A = (state: Alert['state']): Alert => ({ rule: 'link-down', link: 'br1-wan', severity: 'critical', state, n: 2 });

describe('judgeScenario', () => {
  const good = [step('baseline', []), step('fault', [A('pending')]), step('alert', [A('firing')], ['10.2.10.10']), step('recovered', [A('cleared')]), step('cleared', [])];
  it('all checks pass for a healthy run', () => {
    expect(judgeScenario(scen, good).every((c) => c.passed)).toBe(true);
  });
  it('fails when the alert never fired / top talker wrong / still firing after recovery', () => {
    const noFire = good.map((x) => (x.phase === 'alert' ? { ...x, alerts: [A('pending')] } : x));
    expect(judgeScenario(scen, noFire).some((c) => !c.passed)).toBe(true);
    const wrongTop = good.map((x) => (x.phase === 'alert' ? { ...x, topTalkers: [{ ip: '9.9.9.9', bytes: 1 }] } : x));
    expect(judgeScenario(scen, wrongTop).filter((c) => !c.passed)).toHaveLength(1);
    const stuck = good.map((x) => (x.phase === 'cleared' ? { ...x, alerts: [A('firing')] } : x));
    expect(judgeScenario(scen, stuck).some((c) => !c.passed)).toBe(true);
  });
  it('missing steps fail every dependent check instead of throwing', () => {
    expect(judgeScenario(scen, []).every((c) => !c.passed)).toBe(true);
  });
  it('firing() filters', () => {
    expect(firing([A('pending'), A('firing')])).toHaveLength(1);
  });
});

describe('isMonitorEvidence', () => {
  const ev: MonitorEvidence = { scenarioId: 'M9', ranAt: 'x', env: 'e', capacityBps: 1, steps: [step('baseline', [])], checks: [{ name: 'n', passed: true }], injectOk: true, recoverOk: true };
  it('accepts well-formed and rejects malformed', () => {
    expect(isMonitorEvidence(ev)).toBe(true);
    expect(isMonitorEvidence({ ...ev, steps: [{ ...ev.steps[0], phase: 'nope' }] })).toBe(false);
    expect(isMonitorEvidence({ ...ev, capacityBps: 'x' })).toBe(false);
    expect(isMonitorEvidence(null)).toBe(false);
  });
});
