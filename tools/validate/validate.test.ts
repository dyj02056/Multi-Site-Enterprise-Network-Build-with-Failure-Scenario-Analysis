import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadLabConfig } from './load';
import { validateLab } from './checks';
import { CHECK_IDS, type Finding, type IpPlan, type LabConfig } from './types';

const GOOD = fileURLToPath(new URL('./__fixtures__/good', import.meta.url));
const REAL_PLAN = fileURLToPath(new URL('../../lab', import.meta.url));

const load = (o?: Record<string, string>) => loadLabConfig(GOOD, o);
const run = (o?: Record<string, string>) => validateLab(load(o));
const read = (rel: string) => readFileSync(path.join(GOOD, rel), 'utf8').replace(/\r\n/g, '\n');
const edit = (rel: string, from: string | RegExp, to: string) => {
  const src = read(rel);
  const out = src.replace(from, to);
  if (out === src) throw new Error(`edit no-op: ${rel} ${String(from)}`);
  return { [rel]: out };
};
const planWith = (fn: (p: IpPlan) => void) => {
  const p = JSON.parse(read('ipplan.json')) as IpPlan;
  fn(p);
  return { 'ipplan.json': JSON.stringify(p) };
};
const only = (fs: Finding[], check: Finding['check']) => fs.filter((f) => f.check === check);

describe('good fixture', () => {
  it('passes with no findings', () => {
    expect(run()).toEqual([]);
  });
  it('real lab/ipplan.json has the fixed plan and no plan-level conflicts', () => {
    const cfg = loadLabConfig(REAL_PLAN);
    expect(cfg.ipplan.devices.map((d) => d.name)).toEqual([
      'hq-r', 'br1-r', 'br2-r', 'isp-r', 'hq-sw', 'br1-sw', 'br2-sw',
      'hq-h10', 'hq-h20', 'hq-srv30', 'br1-h10', 'br1-h20', 'br2-h10', 'br2-h20',
    ]);
    expect(cfg.ipplan.vlans.map((v) => v.id)).toEqual([10, 20, 30, 99]);
    expect(cfg.ipplan.wan.map((w) => w.subnet)).toEqual(['198.51.100.0/30', '198.51.100.4/30', '198.51.100.8/30']);
    expect(cfg.ipplan.tunnels.map((t) => t.subnet)).toEqual(['172.16.1.0/30', '172.16.2.0/30']);
    const lo = cfg.ipplan.devices.filter((d) => d.role === 'router' && d.site !== 'isp').map((d) => d.interfaces.find((i) => i.name === 'lo')?.ip);
    expect(lo).toEqual(['10.255.0.1/32', '10.255.0.2/32', '10.255.0.3/32']);
    const fs = validateLab({ ...cfg, files: {} });
    expect(only(fs, 'ipUnique')).toEqual([]);
    expect(only(fs, 'subnetOverlap')).toEqual([]);
  });
});

describe('ipUnique', () => {
  it('flags a duplicate IP on two devices (frr.conf)', () => {
    const fs = run(edit('devices/hq-r/frr.conf', 'ip address 10.1.20.1/24', 'ip address 10.1.10.10/24'));
    const f = only(fs, 'ipUnique');
    expect(f.length).toBeGreaterThan(0);
    expect(f.some((x) => x.severity === 'error')).toBe(true);
  });
  it('flags a duplicate IP in ipplan.json', () => {
    const fs = run(planWith((p) => { p.devices.find((d) => d.name === 'br1-h10')!.interfaces[0].ip = '10.1.10.10/24'; }));
    expect(only(fs, 'ipUnique').map((x) => x.device)).toContain('br1-h10');
  });
});

describe('subnetOverlap', () => {
  it('flags overlapping VLAN subnets', () => {
    const fs = run(planWith((p) => { p.vlans.find((v) => v.id === 20)!.subnets.hq = '10.1.10.0/25'; }));
    expect(only(fs, 'subnetOverlap').length).toBeGreaterThan(0);
  });
  it('flags overlapping subnets on one router (frr.conf)', () => {
    const fs = run(edit('devices/hq-r/frr.conf', 'ip address 10.1.20.1/24', 'ip address 10.1.10.129/25'));
    expect(only(fs, 'subnetOverlap').map((x) => x.device)).toContain('hq-r');
  });
});

describe('ospfCoverage', () => {
  it('flags an interface not covered by any network statement', () => {
    const fs = run(edit('devices/hq-r/frr.conf', 'network 10.1.10.0/24 area 0', 'network 10.9.10.0/24 area 0'));
    const f = only(fs, 'ospfCoverage');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('hq-r');
    expect(f[0].message).toContain('vlan10');
  });
  it('flags a router without router ospf', () => {
    const fs = run(edit('devices/br1-r/frr.conf', /router ospf[\s\S]*/, '!\n'));
    expect(only(fs, 'ospfCoverage').map((x) => x.device)).toContain('br1-r');
  });
});

describe('ospfTimers', () => {
  it('flags the tunnel side whose hello/dead differs', () => {
    const o = edit('devices/br1-r/frr.conf', 'hello-interval 10', 'hello-interval 5');
    const f = only(run(o), 'ospfTimers');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('br1-r');
    expect(f[0].message).toMatch(/hello/);
  });
  it('flags dead-interval mismatch', () => {
    const f = only(run(edit('devices/br1-r/frr.conf', 'dead-interval 40', 'dead-interval 30')), 'ospfTimers');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('br1-r');
  });
});

describe('ipsecPeerMatch', () => {
  it('flags a differing secret', () => {
    const f = only(run(edit('devices/br1-r/swanctl.conf', 'labonly-psk-hq-br1', 'labonly-psk-wrong')), 'ipsecPeerMatch');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('br1-r');
    expect(f[0].message).toMatch(/secret/);
  });
  it('flags differing proposals', () => {
    const f = only(run(edit('devices/br1-r/swanctl.conf', 'aes256-sha256-modp2048', 'aes128-sha1-modp1024')), 'ipsecPeerMatch');
    expect(f).toHaveLength(1);
    expect(f[0].message).toMatch(/proposals/);
  });
  it('flags a missing connection for the peer', () => {
    const f = only(run(edit('devices/br1-r/swanctl.conf', 'remote_addrs = 198.51.100.1', 'remote_addrs = 198.51.100.99')), 'ipsecPeerMatch');
    expect(f.map((x) => x.device)).toContain('br1-r');
  });
});

describe('aclOrder', () => {
  it('flags a drop rule shadowing a later accept', () => {
    const src = read('devices/hq-r/nftables.conf');
    const accept = '    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 tcp dport 443 accept\n';
    const drop = '    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 drop\n';
    expect(src).toContain(accept + drop);
    const f = only(run({ 'devices/hq-r/nftables.conf': src.replace(accept + drop, drop + accept) }), 'aclOrder');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('hq-r');
  });
  it('does not flag a drop that does not cover a later accept', () => {
    expect(only(run(), 'aclOrder')).toEqual([]);
  });
});

describe('natExemption', () => {
  it('flags masquerade without VPN exemption before it', () => {
    const src = read('devices/hq-r/nftables.conf');
    const out = src.replace('    ip daddr 10.0.0.0/8 return\n', '').replace('    ip daddr 172.16.0.0/12 return\n', '');
    const f = only(run({ 'devices/hq-r/nftables.conf': out }), 'natExemption');
    expect(f).toHaveLength(2);
    expect(f.every((x) => x.device === 'hq-r')).toBe(true);
  });
  it('flags exemption placed after masquerade', () => {
    const src = read('devices/hq-r/nftables.conf');
    const out = src.replace('    ip daddr 10.0.0.0/8 return\n    ip daddr 172.16.0.0/12 return\n    oifname "eth1" masquerade\n', '    oifname "eth1" masquerade\n    ip daddr 10.0.0.0/8 return\n    ip daddr 172.16.0.0/12 return\n');
    expect(only(run({ 'devices/hq-r/nftables.conf': out }), 'natExemption').length).toBeGreaterThan(0);
  });
  it('flags a missing single range', () => {
    const f = only(run(edit('devices/br1-r/nftables.conf', '    ip daddr 172.16.0.0/12 return\n', '')), 'natExemption');
    expect(f).toHaveLength(1);
    expect(f[0].message).toContain('172.16.0.0/12');
  });
});

describe('vlanTrunk', () => {
  it('flags a router VLAN missing from the switch trunk', () => {
    const f = only(run(edit('devices/hq-sw/bridge.sh', 'bridge vlan add dev eth1 vid 20\n', '')), 'vlanTrunk');
    expect(f).toHaveLength(1);
    expect(f[0].message).toContain('20');
    expect(f[0].device).toBe('hq-r');
  });
  it('accepts vid ranges', () => {
    const o = edit('devices/hq-sw/bridge.sh', /bridge vlan add dev eth1 vid 10\nbridge vlan add dev eth1 vid 20\n/, 'bridge vlan add dev eth1 vid 10-20\n');
    expect(only(run(o), 'vlanTrunk')).toEqual([]);
  });
});

describe('broken input never throws', () => {
  const files = [
    'devices/hq-r/frr.conf',
    'devices/hq-r/swanctl.conf',
    'devices/hq-r/nftables.conf',
    'devices/hq-sw/bridge.sh',
  ];
  for (const f of files) {
    it(`empty ${f}`, () => {
      const fs = run({ [f]: '' });
      expect(fs.some((x) => x.severity === 'error' && (x.check === 'parse' || x.device === 'hq-r' || x.device === 'hq-sw'))).toBe(true);
    });
    it(`garbled ${f}`, () => {
      const fs = run({ [f]: '}}{{ @@@ \u0000 ??? \n{{{' });
      // garbled input must surface as an error finding on the affected device (parse or a check), not just "something"
      expect(fs.some((x) => x.severity === 'error' && (x.check === 'parse' || CHECK_IDS.includes(x.check as never)) && /hq-(r|sw)/.test(x.device))).toBe(true);
    });
  }
  it('missing expected file is a parse error', () => {
    const cfg: LabConfig = load();
    delete cfg.files['devices/br1-r/nftables.conf'];
    const f = validateLab(cfg).filter((x) => x.check === 'parse');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ severity: 'error', device: 'br1-r' });
  });
  it('missing ipplan.json does not throw', () => {
    const cfg = loadLabConfig(path.join(GOOD, 'does-not-exist'));
    const fs = validateLab(cfg);
    expect(fs.some((x) => x.check === 'parse' && x.severity === 'error')).toBe(true);
  });
  it('invalid ipplan.json override yields a parse finding', () => {
    const fs = run({ 'ipplan.json': '{ nope' });
    expect(fs.some((x) => x.check === 'parse')).toBe(true);
  });
  it('CRLF content is normalized', () => {
    const o = { 'devices/hq-r/frr.conf': read('devices/hq-r/frr.conf').replace(/\n/g, '\r\n') };
    expect(run(o)).toEqual([]);
  });
});

it('check ids are the documented set and every id has a check implementation that can fire', () => {
  expect([...CHECK_IDS]).toEqual(['ipUnique', 'subnetOverlap', 'ospfCoverage', 'ospfTimers', 'ipsecPeerMatch', 'aclOrder', 'natExemption', 'vlanTrunk']);
  const fired = new Set<string>();
  const cases: Record<string, string>[] = [
    edit('devices/hq-r/frr.conf', 'ip address 10.1.20.1/24', 'ip address 10.1.10.10/24'),
    planWith((p) => { p.vlans.find((v) => v.id === 20)!.subnets.hq = '10.1.10.0/25'; }),
    edit('devices/hq-r/frr.conf', 'network 10.1.10.0/24 area 0', 'network 10.9.10.0/24 area 0'),
    edit('devices/br1-r/frr.conf', 'hello-interval 10', 'hello-interval 5'),
    edit('devices/br1-r/swanctl.conf', 'labonly-psk-hq-br1', 'labonly-psk-wrong'),
    { 'devices/hq-r/nftables.conf': read('devices/hq-r/nftables.conf').replace('    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 tcp dport 443 accept\n    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 drop\n', '    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 drop\n    ip saddr 10.1.20.0/24 ip daddr 10.1.10.0/24 tcp dport 443 accept\n') },
    edit('devices/br1-r/nftables.conf', '    ip daddr 172.16.0.0/12 return\n', ''),
    edit('devices/hq-sw/bridge.sh', 'bridge vlan add dev eth1 vid 20\n', ''),
  ];
  for (const c of cases) for (const f of run(c)) fired.add(f.check);
  expect([...CHECK_IDS].filter((id) => !fired.has(id))).toEqual([]);
});
