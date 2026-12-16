import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { IpPlan, LabConfig } from './types';

const norm = (s: string) => s.replace(/\r\n?/g, '\n');
const EMPTY_PLAN: IpPlan = { vlans: [], wan: [], tunnels: [], devices: [] };

function walk(dir: string, rel: string, out: Record<string, string>) {
  for (const name of readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const r = `${rel}/${name}`;
    if (statSync(abs).isDirectory()) walk(abs, r, out);
    else out[r] = norm(readFileSync(abs, 'utf8'));
  }
}

function parsePlan(text: string | undefined): { plan: IpPlan; error?: string } {
  if (text === undefined) return { plan: EMPTY_PLAN, error: 'ipplan.json 파일이 없음' };
  try {
    const p = JSON.parse(text) as Partial<IpPlan> | null;
    if (!p || typeof p !== 'object' || !Array.isArray(p.devices) || !Array.isArray(p.vlans) || !Array.isArray(p.wan) || !Array.isArray(p.tunnels)) {
      return { plan: EMPTY_PLAN, error: 'ipplan.json 구조가 올바르지 않음 (vlans/wan/tunnels/devices 필요)' };
    }
    return { plan: p as IpPlan };
  } catch (e) {
    return { plan: EMPTY_PLAN, error: `ipplan.json 파싱 실패: ${(e as Error).message}` };
  }
}

/** Reads lab/ipplan.json and lab/devices/** (CRLF -> LF). overrides: relative path -> replacement content. */
export function loadLabConfig(labDir: string, overrides: Record<string, string> = {}): LabConfig {
  const files: Record<string, string> = {};
  const devices = path.join(labDir, 'devices');
  if (existsSync(devices) && statSync(devices).isDirectory()) walk(devices, 'devices', files);
  const planPath = path.join(labDir, 'ipplan.json');
  let planText = existsSync(planPath) ? norm(readFileSync(planPath, 'utf8')) : undefined;
  for (const [k, v] of Object.entries(overrides)) {
    const key = k.replace(/\\/g, '/');
    if (key === 'ipplan.json') planText = norm(v);
    else files[key] = norm(v);
  }
  const { plan, error } = parsePlan(planText);
  return { ipplan: plan, files, ...(error ? { ipplanError: error } : {}) };
}
