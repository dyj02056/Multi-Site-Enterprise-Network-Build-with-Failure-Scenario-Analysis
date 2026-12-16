import { describe, expect, it } from 'vitest';
import { loadMonitorConfig, loadMonitorScenarios, loadThresholds } from '../src/lib/monitor-fs';
import { NODES } from '../src/lib/scenario';
import { runMonitorScenario } from './monitor-runner';
import { fakeLab } from './fake-lab';
import type { Exec } from './types';

const cfg = loadMonitorConfig();
const th = loadThresholds();
const scenarios = loadMonitorScenarios();
const byId = (id: string) => scenarios.find((s) => s.id === id)!;

describe('monitor scenario definitions', () => {
  it('M1..M3 exist and only reference known rules, links and nodes', () => {
    expect(scenarios.map((s) => s.id)).toEqual(['M1', 'M2', 'M3']);
    const rules = new Set(th.rules.map((r) => r.id));
    const links = new Set(cfg.links.map((l) => l.id));
    for (const s of scenarios) {
      for (const e of s.expect.firing) {
        expect(rules.has(e.rule), `${s.id} rule ${e.rule}`).toBe(true);
        expect(links.has(e.link), `${s.id} link ${e.link}`).toBe(true);
      }
      for (const c of [...s.setup, ...s.inject, ...s.recover, ...s.teardown]) expect([...NODES, 'mon']).toContain(c.node);
      expect(s.inject.length).toBeGreaterThan(0);
      expect(s.recover.length).toBeGreaterThan(0);
    }
  });
  it('a rule scoped to tunnels is only expected on tunnel links', () => {
    for (const s of scenarios) for (const e of s.expect.firing) {
      const rule = th.rules.find((r) => r.id === e.rule)!;
      if (rule.appliesTo) expect(cfg.links.find((l) => l.id === e.link)!.kind).toBe(rule.appliesTo);
    }
  });
  it('M2 saturation can reach the util-crit threshold', () => {
    const crit = th.rules.find((r) => r.id === 'util-crit')!;
    expect(crit.value).toBeLessThanOrEqual(90);
    expect(byId('M2').setup.some((c) => /tbf rate 10mbit/.test(c.cmd))).toBe(true);
    expect(cfg.capacityBps).toBe(10_000_000);
  });
});

const opts = { sleep: async () => undefined, now: () => new Date('2026-01-01T00:00:00Z'), env: 'test' };

describe('runMonitorScenario with a fake lab', () => {
  it('M1: link down fires after two samples and clears after recovery', async () => {
    const log: string[] = [];
    const ev = await runMonitorScenario(byId('M1'), cfg, th, fakeLab({ down: false, flood: false, saBroken: false }, log), opts);
    expect(ev.steps.map((s) => s.phase)).toEqual(['baseline', 'fault', 'alert', 'recovered', 'cleared']);
    const states = ev.steps.map((s) => s.alerts.find((a) => a.rule === 'link-down')?.state ?? '-');
    expect(states).toEqual(['-', 'pending', 'firing', 'cleared', '-']);
    expect(ev.checks.every((c) => c.passed)).toBe(true);
    expect(ev.injectOk && ev.recoverOk).toBe(true);
    expect(log.some((l) => l.includes('tc qdisc'))).toBe(true); // setup ran
    expect(log.filter((l) => l.includes('tc qdisc del')).length).toBe(3); // teardown ran
  });
  it('M2: utilisation 100% fires util-crit and the flooding host is top talker', async () => {
    const ev = await runMonitorScenario(byId('M2'), cfg, th, fakeLab({ down: false, flood: false, saBroken: false }, []), opts);
    const alert = ev.steps.find((s) => s.phase === 'alert')!;
    expect(alert.links.find((l) => l.id === 'br1-wan')!.utilPct).toBe(100);
    expect(alert.alerts.some((a) => a.rule === 'util-crit' && a.link === 'br1-wan' && a.state === 'firing')).toBe(true);
    expect(alert.topTalkers[0]).toEqual({ ip: '10.2.10.10', bytes: 9_000_000 });
    expect(ev.checks.every((c) => c.passed)).toBe(true);
  });
  it('M3: SA loss fires ipsec-sa-missing on the tunnel only', async () => {
    const ev = await runMonitorScenario(byId('M3'), cfg, th, fakeLab({ down: false, flood: false, saBroken: false }, []), opts);
    const alert = ev.steps.find((s) => s.phase === 'alert')!;
    expect(alert.alerts.filter((a) => a.state === 'firing').map((a) => `${a.rule}@${a.link}`)).toEqual(['ipsec-sa-missing@tun-br2']);
    expect(ev.checks.every((c) => c.passed)).toBe(true);
  });
  it('a lab that never shows the symptom fails the checks instead of faking success', async () => {
    const noop: Exec = async (node, cmd) => {
      if (cmd.startsWith('IDX=')) return { code: 0, stdout: 'T1 1\nV1 1 0 0 0 0 0 0\nT2 11\nV2 1 0 0 0 0 0 0\nS 1\n' };
      return { code: 0, stdout: '' };
    };
    const ev = await runMonitorScenario(byId('M1'), cfg, th, noop, opts);
    expect(ev.checks.some((c) => !c.passed)).toBe(true);
  });
  it('failed polls become unknown samples with errors, never made-up numbers; recover still runs', async () => {
    const log: string[] = [];
    const broken: Exec = async (node, cmd) => {
      log.push(cmd.slice(0, 30));
      if (cmd.startsWith('IDX=')) throw new Error('docker exec failed');
      return { code: 0, stdout: '' };
    };
    const ev = await runMonitorScenario(byId('M1'), cfg, th, broken, opts);
    expect(ev.steps.every((s) => s.links.every((l) => l.up === null && l.utilPct === null))).toBe(true);
    expect(ev.steps[0].errors.length).toBe(cfg.links.length);
    expect(ev.steps.every((s) => s.alerts.length === 0)).toBe(true);
    expect(log.some((l) => l.includes('ip link set eth1 up'))).toBe(true);
  });
});
