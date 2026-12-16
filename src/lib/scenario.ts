import type { CheckId } from '../../tools/validate/types';

/**
 * Probe convention (shared by the harness in baseline / fault / recovered phases):
 * the SAME probes run in every phase, so `expectContains` / `expectNotContains` describe
 * the HEALTHY state. A probe passes in baseline and recovered, and is EXPECTED to fail in
 * the fault phase - that failure is the observable symptom.
 *
 * Commands (inject / recover / probe `cmd`) are shell strings run as `sh -c <cmd>` inside the
 * container of `node` (short name, e.g. `hq-r`; the harness maps it to `clab-watchtek-<node>`).
 * Waits (`sleep N`) live inside the command strings; the harness timeout must exceed them.
 */
export interface Probe {
  name: string;
  node: string;
  cmd: string;
  expectContains?: string;
  expectNotContains?: string;
}

export type ScenarioId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5';
export interface Step {
  node: string;
  cmd: string;
}
export interface StaticFault {
  edits: { file: string; find: string; replace: string }[];
  expectCheck: CheckId;
}
export interface Scenario {
  id: ScenarioId;
  title: string;
  summary: string;
  inject: Step[];
  recover: Step[];
  probes: Probe[];
  staticFault: StaticFault | null;
  rootCause: string;
  fix: string;
  prevention: string;
}

const IDS: readonly string[] = ['F1', 'F2', 'F3', 'F4', 'F5'];
const CHECKS: readonly string[] = ['ipUnique', 'subnetOverlap', 'ospfCoverage', 'ospfTimers', 'ipsecPeerMatch', 'aclOrder', 'natExemption', 'vlanTrunk'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Pure validator: throws Error naming the offending field. */
export function parseScenario(raw: unknown): Scenario {
  if (!isObj(raw)) throw new Error('scenario: must be an object');
  const id = raw.id;
  if (typeof id !== 'string' || !IDS.includes(id)) throw new Error(`scenario: id must be one of ${IDS.join(', ')}`);
  const p = `scenario ${id}`;
  const str = (o: Obj, k: string, where: string): string => {
    const v = o[k];
    if (typeof v !== 'string' || v === '') throw new Error(`${p}: ${where}${k} must be a non-empty string`);
    return v;
  };
  const arr = (k: string, min: number): unknown[] => {
    const v = raw[k];
    if (!Array.isArray(v)) throw new Error(`${p}: ${k} must be an array`);
    if (v.length < min) throw new Error(`${p}: ${k} must have at least ${min} entries`);
    return v;
  };
  const steps = (k: string): Step[] =>
    arr(k, 1).map((s, i) => {
      if (!isObj(s)) throw new Error(`${p}: ${k}[${i}] must be an object`);
      return { node: str(s, 'node', `${k}[${i}].`), cmd: str(s, 'cmd', `${k}[${i}].`) };
    });
  const probes: Probe[] = arr('probes', 3).map((s, i) => {
    if (!isObj(s)) throw new Error(`${p}: probes[${i}] must be an object`);
    const w = `probes[${i}].`;
    const probe: Probe = { name: str(s, 'name', w), node: str(s, 'node', w), cmd: str(s, 'cmd', w) };
    for (const k of ['expectContains', 'expectNotContains'] as const) {
      if (s[k] !== undefined) probe[k] = str(s, k, w);
    }
    return probe;
  });
  let staticFault: StaticFault | null = null;
  if (raw.staticFault !== null) {
    const sf = raw.staticFault;
    if (!isObj(sf)) throw new Error(`${p}: staticFault must be an object or null`);
    if (typeof sf.expectCheck !== 'string' || !CHECKS.includes(sf.expectCheck)) throw new Error(`${p}: staticFault.expectCheck must be a known check id`);
    if (!Array.isArray(sf.edits) || sf.edits.length < 1) throw new Error(`${p}: staticFault.edits must have at least 1 entries`);
    const edits = sf.edits.map((e: unknown, i: number) => {
      if (!isObj(e)) throw new Error(`${p}: staticFault.edits[${i}] must be an object`);
      const w = `staticFault.edits[${i}].`;
      if (typeof e.replace !== 'string') throw new Error(`${p}: ${w}replace must be a string`);
      return { file: str(e, 'file', w), find: str(e, 'find', w), replace: e.replace };
    });
    staticFault = { edits, expectCheck: sf.expectCheck as CheckId };
  }
  return {
    id: id as ScenarioId,
    title: str(raw, 'title', ''),
    summary: str(raw, 'summary', ''),
    inject: steps('inject'),
    recover: steps('recover'),
    probes,
    staticFault,
    rootCause: str(raw, 'rootCause', ''),
    fix: str(raw, 'fix', ''),
    prevention: str(raw, 'prevention', ''),
  };
}

// fs/path are resolved lazily so this module stays importable from any bundle context.
function nodeMods() {
  const fs = process.getBuiltinModule('node:fs');
  const path = process.getBuiltinModule('node:path');
  return { fs, path };
}

export function loadScenarios(dir?: string): Scenario[] {
  const { fs, path } = nodeMods();
  const d = dir ?? path.join(process.cwd(), 'scenarios');
  return fs
    .readdirSync(d)
    .filter((f) => /^F\d+\.json$/.test(f))
    .map((f) => parseScenario(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function getScenario(id: string): Scenario | undefined {
  return loadScenarios().find((s) => s.id === id);
}
