// Static checks for the N-2 monitoring configuration (SNMP community, collector address, NetFlow targets).
// Kept apart from validateLab(): those 8 checks and their tests stay untouched.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMonitorConfig, parseThresholds, type MonitorConfig, type Thresholds } from '../../src/lib/monitor';
import type { IpPlan } from './types';

export type MonitorCheckId = 'snmpCommunity' | 'collectorAddress' | 'flowTarget' | 'linkRefs' | 'thresholds' | 'config';
export interface MonitorFinding {
  check: MonitorCheckId;
  severity: 'error' | 'warn';
  device: string;
  message: string;
}
export const MONITOR_CHECK_COUNT = 5;

export interface MonitorInput {
  plan: IpPlan;
  /** keys relative to lab/: monitor/monitor.json, monitor/thresholds.json, monitor/mon-setup.sh, watchtek.clab.yml, devices/<n>/<file> */
  files: Record<string, string>;
}

const norm = (s: string) => s.replace(/\r\n?/g, '\n');
const ROUTERS = ['hq-r', 'br1-r', 'br2-r', 'isp-r'];
const EXPORTERS = ['hq-r', 'br1-r', 'br2-r'];
const MGMT_VLAN = 99;

export function loadMonitorInput(labDir: string, plan: IpPlan, files: Record<string, string>, overrides: Record<string, string> = {}): MonitorInput {
  const out: Record<string, string> = { ...files };
  for (const rel of ['monitor/monitor.json', 'monitor/thresholds.json', 'monitor/mon-setup.sh', 'watchtek.clab.yml']) {
    const p = path.join(labDir, rel);
    if (existsSync(p)) out[rel] = norm(readFileSync(p, 'utf8'));
  }
  for (const [k, v] of Object.entries(overrides)) out[k.replace(/\\/g, '/')] = norm(v);
  return { plan, files: out };
}

export function validateMonitor(inp: MonitorInput): MonitorFinding[] {
  const out: MonitorFinding[] = [];
  const add = (check: MonitorCheckId, device: string, message: string, severity: MonitorFinding['severity'] = 'error') =>
    out.push({ check, severity, device, message });
  const f = inp.files;

  let cfg: MonitorConfig | undefined;
  let th: Thresholds | undefined;
  try {
    cfg = parseMonitorConfig(JSON.parse(f['monitor/monitor.json'] ?? 'null'));
  } catch (e) {
    add('config', 'monitor.json', `읽을 수 없음: ${(e as Error).message}`);
  }
  try {
    th = parseThresholds(JSON.parse(f['monitor/thresholds.json'] ?? 'null'));
  } catch (e) {
    add('thresholds', 'thresholds.json', `읽을 수 없음: ${(e as Error).message}`);
  }

  if (cfg) {
    // snmpCommunity: every router's snmpd.conf uses the community from monitor.json, bound to loopback only.
    for (const r of ROUTERS) {
      const t = f[`devices/${r}/snmpd.conf`];
      if (t === undefined) { add('snmpCommunity', r, 'snmpd.conf 가 없음'); continue; }
      const comm = [...t.matchAll(/^\s*rocommunity\s+(\S+)(?:\s+(\S+))?/gm)];
      if (comm.length === 0) add('snmpCommunity', r, 'rocommunity 가 없음');
      for (const c of comm) {
        if (c[1] !== cfg.snmp.community) add('snmpCommunity', r, `커뮤니티 불일치: ${c[1]} (monitor.json: ${cfg.snmp.community})`);
        if (c[2] !== '127.0.0.1') add('snmpCommunity', r, `rocommunity 는 127.0.0.1 로 제한해야 함 (현재: ${c[2] ?? '제한 없음'})`);
      }
      if (/^\s*(rwcommunity|rwuser)\b/m.test(t)) add('snmpCommunity', r, '쓰기 권한(rwcommunity/rwuser)은 금지');
      const addr = /^\s*agentAddress\s+(\S+)/m.exec(t)?.[1];
      if (addr !== `udp:127.0.0.1:${cfg.snmp.port}`) add('snmpCommunity', r, `agentAddress 가 udp:127.0.0.1:${cfg.snmp.port} 이어야 함 (현재: ${addr ?? '없음'})`);
      if (!/\bsnmpd\b[^\n]*-c \/lab\/snmpd\.conf/.test(f[`devices/${r}/setup.sh`] ?? '')) add('snmpCommunity', r, 'setup.sh 가 /lab/snmpd.conf 로 snmpd 를 기동하지 않음');
    }

    // collectorAddress: clab mon node IP and nfcapd port match monitor.json.
    const clab = f['watchtek.clab.yml'] ?? '';
    const monBlock = /^ {4}mon:\n((?: {6}.*\n?)+)/m.exec(clab)?.[1] ?? '';
    const monIp = /mgmt-ipv4:\s*(\S+)/.exec(monBlock)?.[1];
    if (!monBlock) add('collectorAddress', 'mon', 'watchtek.clab.yml 에 mon 노드가 없음');
    else if (monIp !== cfg.collector.ip) add('collectorAddress', 'mon', `mon 의 mgmt-ipv4(${monIp ?? '없음'}) 가 monitor.json 수집기 주소(${cfg.collector.ip}) 와 다름`);
    const monSetup = f['monitor/mon-setup.sh'] ?? '';
    const ports = [...monSetup.matchAll(/nfcapd\b[^\n|]*?-p\s+(\d+)/g)].map((m) => Number(m[1]));
    if (ports.length === 0) add('collectorAddress', 'mon', 'mon-setup.sh 에 nfcapd -p <포트> 가 없음');
    for (const p of ports) if (p !== cfg.collector.port) add('collectorAddress', 'mon', `nfcapd 포트 ${p} 가 monitor.json(${cfg.collector.port}) 와 다름`);

    // flowTarget: exporters send NetFlow v9 to the collector for every LAN VLAN of their site.
    for (const r of EXPORTERS) {
      const t = f[`devices/${r}/setup.sh`] ?? '';
      const target = /^COLLECTOR=(\S+)$/m.exec(t)?.[1];
      if (target !== `${cfg.collector.ip}:${cfg.collector.port}`) add('flowTarget', r, `NetFlow 대상(${target ?? '없음'}) 이 수집기 ${cfg.collector.ip}:${cfg.collector.port} 와 다름`);
      if (!/softflowd[^\n]*-n \$COLLECTOR/.test(t)) add('flowTarget', r, 'softflowd 가 -n $COLLECTOR 로 기동되지 않음');
      if (!/softflowd[^\n]*-v 9\b/.test(t)) add('flowTarget', r, 'NetFlow v9(-v 9) 가 아님');
      const site = inp.plan.devices.find((d) => d.name === r)?.site;
      const want = inp.plan.vlans.filter((v) => v.id !== MGMT_VLAN && site && (v.subnets as Record<string, string | undefined>)[site]).map((v) => String(v.id));
      const got = /^for v in ([0-9 ]+); do$/m.exec(t.slice(t.indexOf('COLLECTOR=')))?.[1].trim().split(/\s+/) ?? [];
      for (const v of want) if (!got.includes(v)) add('flowTarget', r, `vlan${v} 의 플로우를 내보내지 않음`);
      for (const v of got) if (!want.includes(v)) add('flowTarget', r, `vlan${v} 는 이 거점의 LAN VLAN 이 아님`, 'warn');
    }

    // linkRefs: monitored links point at real devices/interfaces; ids unique (parse checks duplicates).
    for (const l of cfg.links) {
      const dev = inp.plan.devices.find((d) => d.name === l.node);
      if (!dev) { add('linkRefs', l.id, `노드 ${l.node} 가 ipplan.json 에 없음`); continue; }
      if (!dev.interfaces.some((i) => i.name === l.ifName)) add('linkRefs', l.id, `${l.node} 에 인터페이스 ${l.ifName} 가 없음`);
    }
  }

  if (cfg && th) {
    const warn = th.rules.find((r) => r.id === 'util-warn');
    const crit = th.rules.find((r) => r.id === 'util-crit');
    if (warn && crit && !(warn.value < crit.value)) add('thresholds', 'util', `경고 임계치(${warn.value}) 는 위험 임계치(${crit.value}) 보다 작아야 함`);
    for (const r of th.rules) {
      if (r.metric === 'utilPct' && (r.value <= 0 || r.value > 100)) add('thresholds', r.id, `이용률 임계치는 0 초과 100 이하여야 함 (현재 ${r.value})`);
      if (r.metric === 'sa' && !cfg.links.some((l) => l.kind === 'tunnel')) add('thresholds', r.id, 'SA 규칙이 있지만 터널 링크가 없음');
    }
  }
  return out;
}
