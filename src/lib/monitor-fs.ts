import fs from 'node:fs';
import path from 'node:path';
import {
  isMonitorEvidence, parseMonitorConfig, parseMonitorScenario, parseThresholds,
  type MonitorConfig, type MonitorEvidence, type MonitorScenario, type Thresholds,
} from './monitor';

const root = () => path.join(/*turbopackIgnore: true*/ process.cwd());
const readJson = (...p: string[]): unknown => JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ root(), ...p), 'utf8'));

export const loadMonitorConfig = (): MonitorConfig => parseMonitorConfig(readJson('lab', 'monitor', 'monitor.json'));
export const loadThresholds = (): Thresholds => parseThresholds(readJson('lab', 'monitor', 'thresholds.json'));

/** scenarios/M<n>.json; filename must match the id. */
export function loadMonitorScenarios(dir = path.join(/*turbopackIgnore: true*/ root(), 'scenarios')): MonitorScenario[] {
  return fs
    .readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => /^M\d+\.json$/.test(f))
    .map((f) => {
      const s = parseMonitorScenario(JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), 'utf8')));
      if (f !== `${s.id}.json`) throw new Error(`monitor scenario file ${f} contains id ${s.id}`);
      return s;
    })
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** null = not run (missing or malformed file). The portal never fabricates values. */
export function loadMonitorEvidence(id: string, dirOverride?: string): MonitorEvidence | null {
  const dir = dirOverride ? path.resolve(/*turbopackIgnore: true*/ root(), dirOverride) : path.join(/*turbopackIgnore: true*/ root(), 'monitor-evidence');
  const f = path.join(/*turbopackIgnore: true*/ dir, `${id}.json`);
  if (!fs.existsSync(/*turbopackIgnore: true*/ f)) return null;
  try {
    const v = JSON.parse(fs.readFileSync(f, 'utf8'));
    return isMonitorEvidence(v) ? v : null;
  } catch {
    return null;
  }
}
