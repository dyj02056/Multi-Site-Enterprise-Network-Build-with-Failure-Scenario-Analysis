import { execFile as nodeExecFile } from 'node:child_process';
import { promisify } from 'node:util';
import { NODES } from '../src/lib/scenario';
import type { Exec } from './types';

/** Lab nodes plus the monitoring service node (not part of ipplan.json). */
const ALLOWED: readonly string[] = [...NODES, 'mon'];

type ExecFileFn = (
  file: string,
  args: string[],
  opts: { timeout: number; maxBuffer: number },
) => Promise<{ stdout: string }>;

export interface DockerOpts {
  timeoutMs?: number;
  /** Injectable for tests. */
  execFile?: ExecFileFn;
}

/** Default 120 s per command: some probes contain `sleep 45`. */
export function dockerExec(lab: string, opts: DockerOpts = {}): Exec {
  const timeout = opts.timeoutMs ?? 120_000;
  const run = opts.execFile ?? (promisify(nodeExecFile) as unknown as ExecFileFn);
  return async (node, cmd) => {
    if (!ALLOWED.includes(node)) throw new Error(`unknown node "${node}"`);
    try {
      // argv array, never a shell string: node/cmd cannot inject into the host shell.
      const { stdout } = await run('docker', ['exec', `clab-${lab}-${node}`, 'sh', '-c', cmd], {
        timeout,
        maxBuffer: 10 * 1024 * 1024,
      });
      return { code: 0, stdout: String(stdout) };
    } catch (e) {
      const err = e as { code?: unknown; killed?: boolean; signal?: string | null; stdout?: unknown; message?: string };
      // Timeout / spawn failure -> throw (recorded as error). Non-zero exit -> result.
      if (err.killed || err.signal || typeof err.code !== 'number') throw e;
      return { code: err.code, stdout: String(err.stdout ?? '') };
    }
  };
}
