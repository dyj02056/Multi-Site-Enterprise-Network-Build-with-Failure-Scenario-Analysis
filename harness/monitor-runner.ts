import {
  buildPollCommand, computeSample, evaluateStep, judgeScenario, parseNfdumpTop, parsePoll, unknownSample,
  type Alert, type MonitorCmd, type MonitorConfig, type MonitorEvidence, type MonitorScenario, type MonitorStep,
  type Phase, type Thresholds, type TopTalker,
} from '../src/lib/monitor';
import type { Exec } from './types';

export interface MonitorRunOpts {
  now?: () => Date;
  env?: string;
  sleep?: (sec: number) => Promise<void>;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const defaultSleep = (sec: number) => new Promise<void>((r) => setTimeout(r, sec * 1000));

async function runCmds(cmds: MonitorCmd[], exec: Exec): Promise<boolean> {
  let ok = true;
  for (const c of cmds) {
    try {
      if ((await exec(c.node, c.cmd)).code !== 0) ok = false;
    } catch {
      ok = false;
    }
  }
  return ok;
}

/**
 * Order: setup -> baseline -> inject -> fault -> alert -> recover -> recovered -> cleared -> teardown.
 * recover and teardown ALWAYS run. Nothing is invented: a failed poll leaves the link "unknown" (null)
 * and the reason in step.errors.
 */
export async function runMonitorScenario(
  s: MonitorScenario, cfg: MonitorConfig, th: Thresholds, exec: Exec, opts: MonitorRunOpts = {},
): Promise<MonitorEvidence> {
  const now = opts.now ?? (() => new Date());
  const sleep = opts.sleep ?? defaultSleep;
  const ranAt = now().toISOString();
  const steps: MonitorStep[] = [];
  let prev: Alert[] = [];

  const sample = async (phase: Phase, label: string): Promise<void> => {
    const errors: string[] = [];
    await exec('mon', 'rm -f /var/nfcapd/nfcapd.2*').catch(() => undefined);
    const links = await Promise.all(
      cfg.links.map(async (l) => {
        try {
          const r = await exec(l.node, buildPollCommand(l, cfg));
          return computeSample(l, parsePoll(r.stdout), cfg);
        } catch (e) {
          errors.push(`${l.id}: ${msg(e)}`);
          return unknownSample(l.id);
        }
      }),
    );
    await sleep(cfg.flowWaitSec);
    let topTalkers: TopTalker[] = [];
    try {
      const r = await exec('mon', `nfdump -R /var/nfcapd -s srcip/bytes -n ${cfg.topN} -o csv 'src net 10.0.0.0/8' 2>&1`);
      topTalkers = parseNfdumpTop(r.stdout, cfg.topN);
    } catch (e) {
      if (s.expect.topTalker) errors.push(`top-N: ${msg(e)}`); // other scenarios do not depend on flows
    }
    prev = evaluateStep(prev, links, th, cfg.links);
    steps.push({ phase, label, at: now().toISOString(), links, topTalkers, alerts: prev, errors });
  };

  let injectOk = false;
  let recoverOk = false;
  try {
    await runCmds(s.setup, exec);
    await sleep(2);
    await sample('baseline', '정상');
    injectOk = await runCmds(s.inject, exec);
    await sleep(s.settleSec);
    await sample('fault', '장애 발생 (알림 대기)');
    await sample('alert', '알림 발생');
  } finally {
    recoverOk = await runCmds(s.recover, exec);
    await sleep(s.settleSec);
    await sample('recovered', '복구 직후');
    await sample('cleared', '알림 해제');
    await runCmds(s.teardown, exec);
  }
  return { scenarioId: s.id, ranAt, env: opts.env ?? 'unknown', capacityBps: cfg.capacityBps, steps, checks: judgeScenario(s, steps), injectOk, recoverOk };
}
