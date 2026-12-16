import { describe, expect, it } from 'vitest';
import { runScenario, type Exec } from './runner';
import { dockerExec } from './docker';
import { parseArgs } from './args';
import type { Scenario } from '../src/lib/scenario';

const base: Scenario = {
  id: 'F1', title: 't', summary: 's',
  inject: [{ node: 'hq-r', cmd: 'INJ' }],
  recover: [{ node: 'hq-r', cmd: 'REC' }],
  probes: [{ name: 'p', node: 'hq-r', cmd: 'PROBE', expectContains: 'OK' }],
  staticFault: null, rootCause: 'r', fix: 'f', prevention: 'p',
};

function fake(handler: (cmd: string, n: number) => { code: number; stdout: string } | Error = () => ({ code: 0, stdout: 'OK' })) {
  const log: string[] = [];
  const exec: Exec = async (_node, cmd) => {
    log.push(cmd);
    const r = handler(cmd, log.length);
    if (r instanceof Error) throw r;
    return r;
  };
  return { exec, log };
}

describe('runScenario', () => {
  it('runs baseline, inject, fault, recover, recovered in order', async () => {
    const { exec, log } = fake();
    const ev = await runScenario(base, exec);
    expect(log).toEqual(['PROBE', 'INJ', 'PROBE', 'REC', 'PROBE']);
    expect(ev.injectOk).toBe(true);
    expect(ev.recoverOk).toBe(true);
    expect(ev.phases.baseline).toHaveLength(1);
    expect(ev.phases.fault).toHaveLength(1);
    expect(ev.phases.recovered).toHaveLength(1);
  });

  it('judges expectContains / expectNotContains on stdout only', async () => {
    const s: Scenario = { ...base, probes: [
      { name: 'a', node: 'hq-r', cmd: 'A', expectContains: 'OK' },
      { name: 'b', node: 'hq-r', cmd: 'B', expectContains: 'NOPE' },
      { name: 'c', node: 'hq-r', cmd: 'C', expectNotContains: 'OK' },
      { name: 'd', node: 'hq-r', cmd: 'D', expectNotContains: 'ZZZ' },
      { name: 'e', node: 'hq-r', cmd: 'E' },
    ] };
    const { exec } = fake();
    const r = (await runScenario(s, exec)).phases.baseline.map((x) => x.passed);
    expect(r).toEqual([true, false, false, true, null]);
  });

  it('non-zero exit code does not decide passed', async () => {
    const { exec } = fake((cmd) => (cmd === 'PROBE' ? { code: 124, stdout: 'OK' } : { code: 0, stdout: '' }));
    const ev = await runScenario(base, exec);
    expect(ev.phases.baseline[0]).toMatchObject({ code: 124, passed: true });
  });

  it('probe throw is recorded and recover still runs', async () => {
    const { exec, log } = fake((cmd) => (cmd === 'PROBE' ? new Error('boom timeout') : { code: 0, stdout: '' }));
    const ev = await runScenario(base, exec);
    expect(ev.phases.fault[0]).toMatchObject({ code: null, passed: false, error: 'boom timeout' });
    expect(log).toContain('REC');
    expect(ev.recoverOk).toBe(true);
  });

  it('passed is null when probe throws and has no expectation', async () => {
    const s: Scenario = { ...base, probes: [{ name: 'x', node: 'hq-r', cmd: 'PROBE' }] };
    const { exec } = fake((cmd) => (cmd === 'PROBE' ? new Error('t') : { code: 0, stdout: '' }));
    expect((await runScenario(s, exec)).phases.baseline[0]).toMatchObject({ passed: null, error: 't' });
  });

  it('truncates output over maxOutput', async () => {
    const { exec } = fake(() => ({ code: 0, stdout: 'OK' + 'x'.repeat(50) }));
    const ev = await runScenario(base, exec, { maxOutput: 10 });
    const p = ev.phases.baseline[0];
    expect(p.output).toHaveLength(10);
    expect(p.truncated).toBe(true);
    expect(p.passed).toBe(true);
  });

  it('defaults maxOutput to 20000 and leaves short output untouched', async () => {
    const { exec } = fake(() => ({ code: 0, stdout: 'OK' + 'x'.repeat(30000) }));
    const p = (await runScenario(base, exec)).phases.baseline[0];
    expect(p.output).toHaveLength(20000);
    expect(p.truncated).toBe(true);
    const { exec: e2 } = fake();
    expect((await runScenario(base, e2)).phases.baseline[0].truncated).toBe(false);
  });

  it('inject failure (throw) sets injectOk false, still faults and recovers', async () => {
    const { exec, log } = fake((cmd) => (cmd === 'INJ' ? new Error('inj') : { code: 0, stdout: 'OK' }));
    const ev = await runScenario(base, exec);
    expect(ev.injectOk).toBe(false);
    expect(log).toEqual(['PROBE', 'INJ', 'PROBE', 'REC', 'PROBE']);
  });

  it('non-zero inject exit code counts as not ok', async () => {
    const { exec } = fake((cmd) => (cmd === 'INJ' ? { code: 1, stdout: '' } : { code: 0, stdout: 'OK' }));
    expect((await runScenario(base, exec)).injectOk).toBe(false);
  });

  it('recover failure sets recoverOk false', async () => {
    const { exec } = fake((cmd) => (cmd === 'REC' ? { code: 2, stdout: '' } : { code: 0, stdout: 'OK' }));
    const ev = await runScenario(base, exec);
    expect(ev.recoverOk).toBe(false);
    expect(ev.phases.recovered).toHaveLength(1);
  });

  it('uses injected now and env for deterministic evidence', async () => {
    const { exec } = fake();
    const ev = await runScenario(base, exec, { now: () => new Date('2026-01-02T03:04:05.000Z'), env: 'test' });
    expect(ev.ranAt).toBe('2026-01-02T03:04:05.000Z');
    expect(ev.env).toBe('test');
    expect(ev.scenarioId).toBe('F1');
  });
});

describe('truncation judging', () => {
  it('expectContains marker past the cut still passes (judged on full stdout)', async () => {
    const { exec } = fake(() => ({ code: 0, stdout: 'x'.repeat(30000) + 'OK' }));
    const p = (await runScenario(base, exec, { maxOutput: 20000 })).phases.baseline[0];
    expect(p).toMatchObject({ passed: true, truncated: true });
    expect(p.output).toHaveLength(20000);
  });
  it('expectNotContains marker past the cut is not a false pass', async () => {
    const s: Scenario = { ...base, probes: [{ name: 'n', node: 'hq-r', cmd: 'N', expectNotContains: 'BAD' }] };
    const { exec } = fake(() => ({ code: 0, stdout: 'x'.repeat(30000) + 'BAD' }));
    expect((await runScenario(s, exec)).phases.baseline[0]).toMatchObject({ passed: false, truncated: true });
  });
});

describe('parseArgs', () => {
  it('parses target with defaults and flags', () => {
    expect(parseArgs(['F1'])).toEqual({ target: 'F1', lab: 'watchtek', env: undefined });
    expect(parseArgs(['all', '--lab', 'x', '--env', 'ci'])).toEqual({ target: 'all', lab: 'x', env: 'ci' });
  });
  it('rejects bad usage', () => {
    expect(parseArgs([])).toBeNull();
    expect(parseArgs(['F1', '--lab'])).toBeNull();
    expect(parseArgs(['F1', '--env'])).toBeNull();
    expect(parseArgs(['F1', '--lab', '--env', 'a'])).toBeNull();
    expect(parseArgs(['F1', '--bogus'])).toBeNull();
    expect(parseArgs(['F1', 'F2'])).toBeNull();
  });
});

describe('dockerExec', () => {
  it('rejects unknown node before spawning', async () => {
    const calls: unknown[][] = [];
    const exec = dockerExec('watchtek', { execFile: (async (...a: unknown[]) => { calls.push(a); return { stdout: '' }; }) as never });
    await expect(exec('evil; rm -rf /', 'id')).rejects.toThrow(/unknown node/);
    expect(calls).toHaveLength(0);
  });

  it('builds argv without a shell string and returns stdout', async () => {
    const calls: unknown[][] = [];
    const exec = dockerExec('watchtek', { timeoutMs: 5000, execFile: (async (...a: unknown[]) => { calls.push(a); return { stdout: 'hi' }; }) as never });
    const r = await exec('hq-r', 'vtysh -c "x; y"');
    expect(r).toEqual({ code: 0, stdout: 'hi' });
    expect(calls[0][0]).toBe('docker');
    expect(calls[0][1]).toEqual(['exec', 'clab-watchtek-hq-r', 'sh', '-c', 'vtysh -c "x; y"']);
    expect(calls[0][2]).toMatchObject({ timeout: 5000 });
  });

  it('maps non-zero exit to code + stdout, and timeout to throw', async () => {
    const e1 = dockerExec('watchtek', { execFile: (async () => { throw Object.assign(new Error('x'), { code: 3, stdout: 'out' }); }) as never });
    expect(await e1('hq-r', 'c')).toEqual({ code: 3, stdout: 'out' });
    const e2 = dockerExec('watchtek', { execFile: (async () => { throw Object.assign(new Error('timed out'), { killed: true, code: null, signal: 'SIGTERM', stdout: '' }); }) as never });
    await expect(e2('hq-r', 'c')).rejects.toThrow(/timed out/);
  });
});
