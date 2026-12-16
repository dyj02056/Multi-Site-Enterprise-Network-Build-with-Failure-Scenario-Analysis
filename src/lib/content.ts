import fs from 'node:fs';
import path from 'node:path';
import { loadLabConfig } from '../../tools/validate/load';
import type { IpDevice, LabConfig } from '../../tools/validate/types';
import type { Evidence, ProbeResult } from '../../harness/types';

const root = () => process.cwd();
let labCache: LabConfig | undefined;

export function getLab(): LabConfig {
  return (labCache ??= loadLabConfig(path.join(root(), 'lab')));
}

export const getDevices = (): IpDevice[] => getLab().ipplan.devices;
export const getDeviceNames = (): string[] => getDevices().map((d) => d.name);
export const getDevice = (name: string): IpDevice | undefined => getDevices().find((d) => d.name === name);

/** Hosts have no per-host folder: they share lab/devices/hosts/. Returns the folder under devices/. */
export function deviceFolder(name: string): string | null {
  const d = getDevice(name);
  if (!d) return null;
  return d.role === 'host' ? 'hosts' : name;
}

export function listDeviceFiles(name: string): { file: string; content: string }[] {
  const folder = deviceFolder(name);
  if (!folder) return [];
  const prefix = `devices/${folder}/`;
  return Object.entries(getLab().files)
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, content]) => ({ file: k.slice(prefix.length), content }));
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function isProbe(v: unknown): v is ProbeResult {
  return (
    isObj(v) &&
    typeof v.name === 'string' &&
    typeof v.node === 'string' &&
    typeof v.cmd === 'string' &&
    (v.code === null || typeof v.code === 'number') &&
    typeof v.output === 'string' &&
    typeof v.truncated === 'boolean' &&
    (v.passed === null || typeof v.passed === 'boolean') &&
    (v.error === undefined || typeof v.error === 'string')
  );
}

function isEvidence(v: unknown): v is Evidence {
  if (!isObj(v) || !isObj(v.phases)) return false;
  const p = v.phases;
  return (
    typeof v.scenarioId === 'string' &&
    typeof v.ranAt === 'string' &&
    typeof v.env === 'string' &&
    typeof v.injectOk === 'boolean' &&
    typeof v.recoverOk === 'boolean' &&
    (['baseline', 'fault', 'recovered'] as const).every((k) => Array.isArray(p[k]) && (p[k] as unknown[]).every(isProbe))
  );
}

/** null for missing file, broken JSON or schema-invalid content. Never throws. */
export function loadEvidence(id: string, dir = 'evidence'): Evidence | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
    const base = path.isAbsolute(dir) ? dir : path.join(/*turbopackIgnore: true*/ root(), dir);
    const parsed: unknown = JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ base, `${id}.json`), 'utf8'));
    return isEvidence(parsed) && parsed.scenarioId === id ? parsed : null;
  } catch {
    return null;
  }
}
