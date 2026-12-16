import fs from 'node:fs';
import path from 'node:path';
import { parseScenario, type Scenario } from './scenario';

const cache = new Map<string, Scenario[]>();

/**
 * Reads scenarios/F*.json. Default dir is process.cwd()/scenarios (resolved at build time
 * for the static portal; the repo root is the cwd for next build, vitest and the harness).
 * The parsed list is cached per dir. Filename must match the scenario id; ids must be unique.
 */
export function loadScenarios(dir?: string): Scenario[] {
  const d = dir ?? path.join(/*turbopackIgnore: true*/ process.cwd(), 'scenarios');
  const hit = cache.get(d);
  if (hit) return hit;
  const list = fs
    .readdirSync(d)
    .filter((f) => /^F\d+\.json$/.test(f))
    .map((f) => {
      const s = parseScenario(JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ d, f), 'utf8')));
      if (f !== `${s.id}.json`) throw new Error(`scenario file ${f} contains id ${s.id}`);
      return s;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set(list.map((s) => s.id));
  if (ids.size !== list.length) throw new Error('duplicate scenario ids');
  cache.set(d, list);
  return list;
}

export function getScenario(id: string): Scenario | undefined {
  return loadScenarios().find((s) => s.id === id);
}
