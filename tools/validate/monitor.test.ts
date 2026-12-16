import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadLabConfig } from './load';
import { loadMonitorInput, validateMonitor } from './monitor';

const LAB = fileURLToPath(new URL('../../lab', import.meta.url));
const rd = (rel: string) => readFileSync(path.join(LAB, rel), 'utf8').replace(/\r\n/g, '\n');
const run = (o: Record<string, string> = {}) => {
  const cfg = loadLabConfig(LAB);
  return validateMonitor(loadMonitorInput(LAB, cfg.ipplan, cfg.files, o));
};
const edit = (rel: string, from: string | RegExp, to: string) => {
  const src = rd(rel);
  const out = src.replace(from, to);
  if (out === src) throw new Error(`no-op edit ${rel}`);
  return { [rel]: out };
};
const checks = (o: Record<string, string>) => run(o).map((f) => f.check);

describe('monitor static validation', () => {
  it('real lab is clean', () => {
    expect(run()).toEqual([]);
  });
  it('snmpCommunity: mismatched, unrestricted or writable communities are flagged', () => {
    expect(checks(edit('devices/br1-r/snmpd.conf', 'rocommunity labonly-ro', 'rocommunity other'))).toContain('snmpCommunity');
    expect(checks(edit('devices/br1-r/snmpd.conf', 'rocommunity labonly-ro 127.0.0.1', 'rocommunity labonly-ro'))).toContain('snmpCommunity');
    expect(checks(edit('devices/br1-r/snmpd.conf', 'sysName', 'rwcommunity x 127.0.0.1\nsysName'))).toContain('snmpCommunity');
    expect(checks(edit('devices/hq-r/snmpd.conf', 'udp:127.0.0.1:161', 'udp:0.0.0.0:161'))).toContain('snmpCommunity');
  });
  it('snmpCommunity: monitor.json community change breaks every router', () => {
    const f = run(edit('monitor/monitor.json', '"labonly-ro"', '"changed"'));
    expect(f.filter((x) => x.check === 'snmpCommunity').map((x) => x.device).sort()).toEqual(['br1-r', 'br2-r', 'hq-r', 'isp-r']);
  });
  it('collectorAddress: clab mgmt IP or nfcapd port drift is flagged', () => {
    expect(checks(edit('watchtek.clab.yml', 'mgmt-ipv4: 172.20.20.100', 'mgmt-ipv4: 172.20.20.101'))).toContain('collectorAddress');
    expect(checks(edit('monitor/mon-setup.sh', /-p 2055/g, '-p 9995'))).toContain('collectorAddress');
  });
  it('flowTarget: wrong collector, missing VLAN or wrong version is flagged', () => {
    expect(checks(edit('devices/br2-r/setup.sh', 'COLLECTOR=172.20.20.100:2055', 'COLLECTOR=172.20.20.99:2055'))).toContain('flowTarget');
    expect(checks(edit('devices/hq-r/setup.sh', 'for v in 10 20 30; do', 'for v in 10 20; do'))).toContain('flowTarget');
    expect(checks(edit('devices/br1-r/setup.sh', '-v 9', '-v 5'))).toContain('flowTarget');
  });
  it('linkRefs: unknown interface is flagged', () => {
    expect(checks(edit('monitor/monitor.json', '"ifName": "gre-br2"', '"ifName": "gre-br9"'))).toContain('linkRefs');
  });
  it('thresholds: warn must stay below crit; utilisation within (0,100]', () => {
    expect(checks(edit('monitor/thresholds.json', '"value": 70', '"value": 95'))).toContain('thresholds');
    expect(checks(edit('monitor/thresholds.json', '"value": 90', '"value": 190'))).toContain('thresholds');
  });
  it('unreadable config is a finding, not a crash', () => {
    expect(checks({ 'monitor/monitor.json': '{not json' })).toContain('config');
    expect(checks({ 'monitor/thresholds.json': '{}' })).toContain('thresholds');
  });
});
