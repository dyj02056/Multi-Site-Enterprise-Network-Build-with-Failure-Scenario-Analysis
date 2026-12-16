export interface Args { target: string; lab: string; env?: string }

/** Pure CLI parser. Returns null on any usage error (missing value, unknown flag, extra/missing positional). */
export function parseArgs(argv: string[]): Args | null {
  let lab = 'watchtek';
  let env: string | undefined;
  const pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lab' || a === '--env') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) return null;
      if (a === '--lab') lab = v; else env = v;
    } else if (a.startsWith('--')) return null;
    else pos.push(a);
  }
  if (pos.length !== 1) return null;
  return { target: pos[0], lab, env };
}
