import type { Probe, Scenario, Step } from '../src/lib/scenario';
import type { Evidence, Exec, ProbeResult } from './types';

export type { Evidence, Exec, ProbeResult } from './types';

export interface RunOpts {
  now?: () => Date;
  env?: string;
  maxOutput?: number;
}

const DEFAULT_MAX_OUTPUT = 20000;

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** passed is judged from stdout only (case-sensitive substring); exit code never decides it. */
function judge(p: Probe, output: string): boolean | null {
  if (p.expectContains === undefined && p.expectNotContains === undefined) return null;
  if (p.expectContains !== undefined && !output.includes(p.expectContains)) return false;
  if (p.expectNotContains !== undefined && output.includes(p.expectNotContains)) return false;
  return true;
}

async function runProbe(p: Probe, exec: Exec, maxOutput: number): Promise<ProbeResult> {
  const base = { name: p.name, node: p.node, cmd: p.cmd };
  const hasExpectation = p.expectContains !== undefined || p.expectNotContains !== undefined;
  try {
    const { code, stdout } = await exec(p.node, p.cmd);
    const truncated = stdout.length > maxOutput;
    const output = truncated ? stdout.slice(0, maxOutput) : stdout;
    // Judge the FULL stdout; slice only for storage, so a marker past the cut is never missed.
    return { ...base, code, output, truncated, passed: judge(p, stdout) };
  } catch (e) {
    return { ...base, code: null, output: '', truncated: false, error: msg(e), passed: hasExpectation ? false : null };
  }
}

async function runProbes(probes: Probe[], exec: Exec, maxOutput: number): Promise<ProbeResult[]> {
  const out: ProbeResult[] = [];
  for (const p of probes) out.push(await runProbe(p, exec, maxOutput)); // sequential: probes may sleep
  return out;
}

/**
 * A step is ok only if it returned without throwing AND exited 0. A non-zero exit is recorded
 * as not ok (inject/recover commands are written to succeed); later phases still run.
 */
async function runSteps(steps: Step[], exec: Exec): Promise<boolean> {
  let ok = true;
  for (const s of steps) {
    try {
      const { code } = await exec(s.node, s.cmd);
      if (code !== 0) ok = false;
    } catch {
      ok = false;
    }
  }
  return ok;
}

/** Order: baseline -> inject -> fault -> recover -> recovered. Recover ALWAYS runs. */
export async function runScenario(s: Scenario, exec: Exec, opts: RunOpts = {}): Promise<Evidence> {
  const max = opts.maxOutput ?? DEFAULT_MAX_OUTPUT;
  const now = opts.now ?? (() => new Date());
  const ranAt = now().toISOString();
  const baseline = await runProbes(s.probes, exec, max);
  const injectOk = await runSteps(s.inject, exec);
  let fault: ProbeResult[] = [];
  let recoverOk = false;
  let recovered: ProbeResult[] = [];
  try {
    fault = await runProbes(s.probes, exec, max);
  } finally {
    recoverOk = await runSteps(s.recover, exec);
  }
  recovered = await runProbes(s.probes, exec, max);
  return {
    scenarioId: s.id,
    ranAt,
    env: opts.env ?? 'unknown',
    phases: { baseline, fault, recovered },
    injectOk,
    recoverOk,
  };
}
