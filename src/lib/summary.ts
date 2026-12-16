// Pure helpers that turn evidence into the numbers the portal charts and tables show.
import type { Evidence } from '../../harness/types';
import { firing, PHASES, type AlertState, type MonitorEvidence } from './monitor';

/** Fault scenario -> the monitor scenario that watches the same failure (and back). */
export const MONITOR_FOR_FAULT: Record<string, string> = { F1: 'M1', F3: 'M3' };
export const FAULT_FOR_MONITOR: Record<string, string> = Object.fromEntries(Object.entries(MONITOR_FOR_FAULT).map(([f, m]) => [m, f]));

export interface FaultSummary {
  baseline: { pass: number; total: number };
  /** failed probes in the fault phase = observed symptoms */
  symptoms: number;
  recovered: { pass: number; total: number };
  /** healthy before, symptomatic during, healthy after */
  ok: boolean;
}
export function faultSummary(ev: Evidence | null): FaultSummary | null {
  if (!ev) return null;
  const c = (ps: Evidence['phases']['baseline']) => ({ pass: ps.filter((p) => p.passed === true).length, total: ps.length, fail: ps.filter((p) => p.passed === false).length });
  const b = c(ev.phases.baseline);
  const f = c(ev.phases.fault);
  const r = c(ev.phases.recovered);
  return { baseline: { pass: b.pass, total: b.total }, symptoms: f.fail, recovered: { pass: r.pass, total: r.total }, ok: b.fail === 0 && f.fail > 0 && r.fail === 0 };
}

export interface MonitorSummary {
  baselineClean: boolean;
  fired: number;
  clearedOk: boolean;
  checksPassed: number;
  checksTotal: number;
  /** highest measured utilisation (%) over all links and steps, null if nothing was measured */
  peakUtil: number | null;
}
export function monitorSummary(ev: MonitorEvidence | null): MonitorSummary | null {
  if (!ev) return null;
  const at = (p: string) => ev.steps.find((s) => s.phase === p);
  const utils = ev.steps.flatMap((s) => s.links.map((l) => l.utilPct)).filter((v): v is number => v !== null);
  return {
    baselineClean: (at('baseline')?.alerts.length ?? 1) === 0,
    fired: firing(at('alert')?.alerts ?? []).length,
    clearedOk: !!at('cleared') && firing(at('cleared')!.alerts).length === 0,
    checksPassed: ev.checks.filter((c) => c.passed).length,
    checksTotal: ev.checks.length,
    peakUtil: utils.length ? Math.max(...utils) : null,
  };
}

/** utilisation per step for one link; null = not measured */
export function utilSeries(ev: MonitorEvidence, linkId: string): (number | null)[] {
  return ev.steps.map((s) => s.links.find((l) => l.id === linkId)?.utilPct ?? null);
}

export interface TimelineRow {
  key: string;
  rule: string;
  link: string;
  states: (AlertState | null)[];
}
/** one row per (rule, link) that was ever pending/firing/cleared, state per step */
export function alertTimeline(ev: MonitorEvidence): TimelineRow[] {
  const rows = new Map<string, TimelineRow>();
  ev.steps.forEach((s, i) => {
    for (const a of s.alerts) {
      const key = `${a.rule}|${a.link}`;
      const r = rows.get(key) ?? { key, rule: a.rule, link: a.link, states: ev.steps.map(() => null) };
      r.states[i] = a.state;
      rows.set(key, r);
    }
  });
  return [...rows.values()];
}

export const STEP_SHORT: Record<string, string> = { baseline: '정상', fault: '장애', alert: '알림', recovered: '복구', cleared: '해제' };
export const stepShort = (phase: string): string => STEP_SHORT[phase] ?? phase;
export const PHASE_ORDER = PHASES;
