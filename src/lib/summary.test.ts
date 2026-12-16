import { describe, expect, it } from 'vitest';
import { alertTimeline, faultSummary, monitorSummary, MONITOR_FOR_FAULT, FAULT_FOR_MONITOR, utilSeries } from './summary';
import { loadEvidence } from './content';
import { loadMonitorEvidence } from './monitor-fs';

describe('summary helpers on real evidence', () => {
  it('F1..F5 are healthy -> symptomatic -> healthy', () => {
    for (const id of ['F1', 'F2', 'F3', 'F4', 'F5']) {
      const s = faultSummary(loadEvidence(id));
      expect(s, id).not.toBeNull();
      expect(s!.ok, id).toBe(true);
      expect(s!.baseline.pass).toBe(s!.baseline.total);
    }
    expect(faultSummary(null)).toBeNull();
  });
  it('M1..M3 fired alerts and cleared them', () => {
    for (const id of ['M1', 'M2', 'M3']) {
      const s = monitorSummary(loadMonitorEvidence(id));
      expect(s, id).not.toBeNull();
      expect(s!.baselineClean && s!.clearedOk && s!.fired > 0).toBe(true);
      expect(s!.checksPassed).toBe(s!.checksTotal);
    }
    expect(monitorSummary(null)).toBeNull();
  });
  it('M2 peak utilisation and timeline come from the measurements', () => {
    const ev = loadMonitorEvidence('M2')!;
    expect(monitorSummary(ev)!.peakUtil).toBeGreaterThan(90);
    expect(utilSeries(ev, 'br1-wan')).toHaveLength(5);
    const row = alertTimeline(ev).find((r) => r.rule === 'util-crit' && r.link === 'br1-wan')!;
    expect(row.states).toEqual([null, 'pending', 'firing', 'cleared', null]);
  });
  it('fault <-> monitor mapping is symmetric', () => {
    for (const [f, m] of Object.entries(MONITOR_FOR_FAULT)) expect(FAULT_FOR_MONITOR[m]).toBe(f);
  });
});
