// Type-only module: NO runtime imports. The portal imports these with `import type`.

export type Exec = (node: string, cmd: string) => Promise<{ code: number; stdout: string }>;

export interface ProbeResult {
  name: string;
  node: string;
  cmd: string;
  code: number | null;
  output: string;
  truncated: boolean;
  error?: string;
  passed: boolean | null;
}

export interface Evidence {
  scenarioId: string;
  ranAt: string;
  env: string;
  phases: { baseline: ProbeResult[]; fault: ProbeResult[]; recovered: ProbeResult[] };
  injectOk: boolean;
  recoverOk: boolean;
}
