import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { loadLabConfig } from './load';
import { validateLab } from './checks';
import type { Finding } from './types';

const LAB = fileURLToPath(new URL('../../lab', import.meta.url));
const read = (rel: string) => readFileSync(path.join(LAB, rel), 'utf8').replace(/\r\n/g, '\n');
const only = (fs: Finding[], check: Finding['check']) => fs.filter((f) => f.check === check);
const runReal = (o?: Record<string, string>) => validateLab(loadLabConfig(LAB, o));

const NODES = ['hq-r', 'br1-r', 'br2-r', 'isp-r', 'hq-sw', 'br1-sw', 'br2-sw', 'hq-h10', 'hq-h20', 'hq-srv30', 'br1-h10', 'br1-h20', 'br2-h10', 'br2-h20'];

describe('real lab passes static validation', () => {
  it('validateLab(loadLabConfig("lab")) has no findings', () => {
    expect(validateLab(loadLabConfig(LAB))).toEqual([]);
  });
});

describe('watchtek.clab.yml', () => {
  const clab = () => read('watchtek.clab.yml');
  const nodeNames = () => {
    const block = /^ {2}nodes:\n([\s\S]*?)^ {2}links:/m.exec(clab())?.[1] ?? '';
    return [...block.matchAll(/^ {4}([a-z0-9-]+):\s*$/gm)].map((m) => m[1]);
  };
  const links = () => [...clab().matchAll(/endpoints:\s*\[\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\]/g)].map((m) => [m[1], m[2]]);

  it('is named watchtek', () => {
    expect(clab()).toMatch(/^name: watchtek$/m);
  });
  it('defines the 14 nodes of ipplan.json plus the mon service node', () => {
    const plan = loadLabConfig(LAB).ipplan.devices.map((d) => d.name);
    expect([...nodeNames()].filter((n) => n !== 'mon').sort()).toEqual([...NODES].sort());
    expect([...nodeNames()].filter((n) => n !== 'mon').sort()).toEqual([...plan].sort());
    expect(nodeNames()).toContain('mon');
  });
  it('uses the built node image for routers/switches and alpine for hosts', () => {
    const c = clab();
    expect(c).toContain('watchtek-node:latest');
    expect(c).toContain('alpine:3.20');
    expect(c).toMatch(/cap-add:[\s\S]*NET_ADMIN[\s\S]*NET_RAW/);
  });
  it('wires WAN links to router eth1 and isp-r eth1..3', () => {
    const l = links().map((e) => e.join(' '));
    expect(l).toContain('hq-r:eth1 isp-r:eth1');
    expect(l).toContain('br1-r:eth1 isp-r:eth2');
    expect(l).toContain('br2-r:eth1 isp-r:eth3');
  });
  it('wires LAN trunks router eth2 <-> switch eth1 and hosts to switch ports eth2..', () => {
    const l = links().map((e) => e.join(' '));
    for (const s of ['hq', 'br1', 'br2']) expect(l).toContain(`${s}-r:eth2 ${s}-sw:eth1`);
    expect(l).toContain('hq-sw:eth2 hq-h10:eth1');
    expect(l).toContain('hq-sw:eth3 hq-h20:eth1');
    expect(l).toContain('hq-sw:eth4 hq-srv30:eth1');
    expect(l).toContain('br1-sw:eth2 br1-h10:eth1');
    expect(l).toContain('br1-sw:eth3 br1-h20:eth1');
    expect(l).toContain('br2-sw:eth2 br2-h10:eth1');
    expect(l).toContain('br2-sw:eth3 br2-h20:eth1');
    expect(links()).toHaveLength(3 + 3 + 7);
  });
  it('every link endpoint is a known node', () => {
    for (const [a, b] of links()) for (const e of [a, b]) expect(NODES).toContain(e.split(':')[0]);
  });
  it('mounts per-node config that exists on disk', () => {
    for (const m of clab().matchAll(/\[((?:devices|monitor)\/[^:\]]+):/g)) expect(existsSync(path.join(LAB, m[1])), m[1]).toBe(true);
  });
});

describe('lab file layout', () => {
  const routers = ['hq-r', 'br1-r', 'br2-r', 'isp-r'];
  it('has setup.sh for every router, bridge.sh for switches, hosts/setup.sh, Dockerfile', () => {
    for (const r of routers) expect(existsSync(path.join(LAB, 'devices', r, 'setup.sh')), r).toBe(true);
    for (const s of ['hq-sw', 'br1-sw', 'br2-sw']) expect(existsSync(path.join(LAB, 'devices', s, 'bridge.sh')), s).toBe(true);
    expect(existsSync(path.join(LAB, 'devices/hosts/setup.sh'))).toBe(true);
    expect(read('Dockerfile')).toMatch(/^FROM quay\.io\/frrouting\/frr:10\.2\.6/m);
  });
});

describe('fixed rule lines (Task 4 substitutes on these)', () => {
  const hq = () => read('devices/hq-r/nftables.conf');
  it('hq-r forward: policy drop, ct state first, F4 allow-then-drop consecutive, F2-F5 lines', () => {
    const src = hq();
    expect(src).toMatch(/hook forward[^\n]*policy drop;/);
    const rules = src.split('\n').map((l) => l.trim());
    const fwd = rules.slice(rules.findIndex((l) => l.includes('hook forward')) + 1);
    expect(fwd[0]).toBe('ct state established,related accept');
    const allow = 'iifname "vlan10" ip daddr 10.1.30.0/24 tcp dport { 80, 443 } accept';
    const drop = 'iifname "vlan10" ip daddr 10.1.30.0/24 drop';
    expect(fwd.indexOf(drop)).toBe(fwd.indexOf(allow) + 1);
    expect(fwd).toContain('iifname "vlan20" ip daddr 10.1.99.0/24 drop');
  });
  it('NAT: exemption return before masquerade on every router', () => {
    for (const r of ['hq-r', 'br1-r', 'br2-r']) {
      const src = read(`devices/${r}/nftables.conf`);
      const ret = 'oifname "eth1" ip daddr { 10.0.0.0/8, 172.16.0.0/12 } return';
      const masq = 'oifname "eth1" masquerade';
      expect(src.indexOf(ret), r).toBeGreaterThan(-1);
      expect(src.indexOf(masq), r).toBeGreaterThan(src.indexOf(ret));
    }
  });
  it('every gre interface states hello 10 / dead 40 explicitly, MTU applied in setup', () => {
    const counts = { 'hq-r': 2, 'br1-r': 1, 'br2-r': 1 } as const;
    for (const [r, n] of Object.entries(counts)) {
      const src = read(`devices/${r}/frr.conf`);
      expect(src.match(/ip ospf hello-interval 10$/gm), r).toHaveLength(n);
      expect(src.match(/ip ospf dead-interval 40$/gm), r).toHaveLength(n);
      expect(read(`devices/${r}/setup.sh`), r).toMatch(/mtu 1400/);
    }
  });
  it('swanctl: transport mode, dynamic[gre] selectors, dummy PSK per pair', () => {
    for (const r of ['hq-r', 'br1-r', 'br2-r']) {
      const src = read(`devices/${r}/swanctl.conf`);
      expect(src).toMatch(/mode = transport/);
      expect(src).toMatch(/local_ts = dynamic\[gre\]/);
      expect(src).toMatch(/remote_ts = dynamic\[gre\]/);
    }
    const hq = read('devices/hq-r/swanctl.conf');
    expect(hq).toContain('labonly-psk-hq-br1');
    expect(hq).toContain('labonly-psk-hq-br2');
  });
});

describe('runtime-safety pins', () => {
  it('hosts/setup.sh is busybox-safe (no "addr replace")', () => {
    const src = read('devices/hosts/setup.sh');
    expect(src).not.toMatch(/addr replace/);
    expect(src).toMatch(/ip addr flush dev eth1/);
  });
  it('hq-r swanctl has keyingtries = 0 in both connections', () => {
    expect(read('devices/hq-r/swanctl.conf').match(/^\s*keyingtries = 0$/gm)).toHaveLength(2);
  });
});

describe('final-review fixes', () => {
  it('hq-r initiate calls both carry --timeout', () => {
    const calls = read('devices/hq-r/setup.sh').split('\n').filter((l) => l.includes('swanctl --initiate'));
    expect(calls).toHaveLength(2);
    for (const l of calls) expect(l).toMatch(/--timeout \d+/);
  });
  it('FRR starts before the IPsec block in every router that runs IPsec', () => {
    for (const r of ['hq-r', 'br1-r', 'br2-r']) {
      const s = read(`devices/${r}/setup.sh`);
      const frr = s.indexOf('/usr/lib/frr/frrinit.sh restart');
      const load = s.indexOf('swanctl --load-all');
      expect(frr, r).toBeGreaterThan(-1);
      expect(load, r).toBeGreaterThan(frr);
      expect(s, r).toContain('IPSEC SETUP FAILED');
      expect(s, r).toMatch(/\[ -n "\$CH" \]/);
    }
  });
  it('dpd_delay is set on every IPsec connection', () => {
    expect(read('devices/hq-r/swanctl.conf').match(/^\s*dpd_delay = 10s$/gm)).toHaveLength(2);
    for (const r of ['br1-r', 'br2-r']) expect(read(`devices/${r}/swanctl.conf`)).toMatch(/^\s*dpd_delay = 10s$/m);
  });
});

describe('Task 2 review follow-ups against the real lab', () => {
  it('ospfTimers: a single bad gre interface among four is flagged on the right side', () => {
    // hq-r gre-br2 hello 10 -> 5: tunnel hq-br2 mismatches; the other three interfaces are the 10/40 majority.
    const hqFrr = read('devices/hq-r/frr.conf');
    const bad = hqFrr.replace(/(interface gre-br2\n(?: .*\n)*? ip ospf hello-interval )10/, '$15');
    expect(bad).not.toBe(hqFrr);
    const f = only(runReal({ 'devices/hq-r/frr.conf': bad }), 'ospfTimers');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('hq-r');
    expect(f[0].message).toContain('hq-r-br2-r');
    // the same deviation on the branch side is attributed to the branch
    const br2 = read('devices/br2-r/frr.conf');
    const bad2 = br2.replace('ip ospf dead-interval 40', 'ip ospf dead-interval 30');
    expect(bad2).not.toBe(br2);
    const g = only(runReal({ 'devices/br2-r/frr.conf': bad2 }), 'ospfTimers');
    expect(g).toHaveLength(1);
    expect(g[0].device).toBe('br2-r');
    expect(g[0].message).toMatch(/dead/);
  });
  it('aclOrder: swapping the F4 allow/drop pair (iifname+daddr form) is flagged', () => {
    const src = read('devices/hq-r/nftables.conf');
    const allow = '    iifname "vlan10" ip daddr 10.1.30.0/24 tcp dport { 80, 443 } accept\n';
    const drop = '    iifname "vlan10" ip daddr 10.1.30.0/24 drop\n';
    expect(src).toContain(allow + drop);
    const f = only(runReal({ 'devices/hq-r/nftables.conf': src.replace(allow + drop, drop + allow) }), 'aclOrder');
    expect(f).toHaveLength(1);
    expect(f[0].device).toBe('hq-r');
  });
});
