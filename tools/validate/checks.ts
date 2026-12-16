import { cidrList, contains, networkOf, overlaps, parseCidr, type Cidr } from './net';
import {
  parseBridge, parseFrr, parseNft, parseSwan,
  type BridgeConf, type FrrConf, type NftConf, type NftRule, type Parsed, type SwanConf,
} from './parse';
import type { CheckId, Finding, IpDevice, LabConfig } from './types';

interface Ctx {
  cfg: LabConfig;
  out: Finding[];
  frr: Map<string, FrrConf>;
  swan: Map<string, SwanConf>;
  nft: Map<string, NftConf>;
  bridge: Map<string, BridgeConf>;
}

const OSPF_DEFAULT = { hello: 10, dead: 40 };
const VPN_RANGES = ['10.0.0.0/8', '172.16.0.0/12'];

function add(ctx: Ctx, check: Finding['check'], device: string, message: string, severity: Finding['severity'] = 'error') {
  ctx.out.push({ check, severity, device, message });
}

function bare(cidr: string) {
  return cidr.split('/')[0];
}

function loadFile<T>(ctx: Ctx, device: string, file: string, parser: (t: string) => Parsed<T>, into: Map<string, T>) {
  const text = ctx.cfg.files[file];
  if (text === undefined) return add(ctx, 'parse', device, `필수 설정 파일 없음: ${file}`);
  if (!text.trim()) return add(ctx, 'parse', device, `${file} 가 비어 있음`);
  const r = parser(text);
  for (const e of r.errors) add(ctx, 'parse', device, `${file}: ${e}`);
  if (r.value) into.set(device, r.value);
}

function parseAll(ctx: Ctx) {
  for (const d of ctx.cfg.ipplan.devices) {
    const dir = `devices/${d.name}`;
    if (d.role === 'router' && d.site !== 'isp') {
      loadFile(ctx, d.name, `${dir}/frr.conf`, parseFrr, ctx.frr);
      loadFile(ctx, d.name, `${dir}/swanctl.conf`, parseSwan, ctx.swan);
      loadFile(ctx, d.name, `${dir}/nftables.conf`, parseNft, ctx.nft);
    } else if (d.role === 'switch') loadFile(ctx, d.name, `${dir}/bridge.sh`, parseBridge, ctx.bridge);
  }
}

const device = (ctx: Ctx, name: string): IpDevice | undefined => ctx.cfg.ipplan.devices.find((d) => d.name === name);

// ---- ipUnique ----
function checkIpUnique(ctx: Ctx) {
  const seen = new Map<string, { dev: string; ifname: string }[]>();
  const put = (dev: string, ifname: string, cidr: string) => {
    const ip = bare(cidr);
    const list = seen.get(ip) ?? [];
    if (!list.some((e) => e.dev === dev && e.ifname === ifname)) {
      list.push({ dev, ifname });
      seen.set(ip, list);
    }
  };
  for (const d of ctx.cfg.ipplan.devices) for (const i of d.interfaces ?? []) if (i.ip) put(d.name, i.name, i.ip);
  for (const [dev, f] of ctx.frr) for (const i of f.interfaces) for (const a of i.addrs) put(dev, i.name, a);
  for (const [ip, list] of seen) {
    for (const e of list.slice(1)) add(ctx, 'ipUnique', e.dev, `IP ${ip} 중복: ${list[0].dev}/${list[0].ifname} 와 ${e.dev}/${e.ifname}`);
  }
}

// ---- subnetOverlap ----
function checkSubnetOverlap(ctx: Ctx) {
  const items: { label: string; cidr: Cidr }[] = [];
  const p = ctx.cfg.ipplan;
  const push = (label: string, s: string) => {
    const c = parseCidr(s);
    if (c) items.push({ label, cidr: c });
    else add(ctx, 'parse', 'ipplan', `${label}: 잘못된 서브넷 '${s}'`);
  };
  for (const v of p.vlans) for (const [site, s] of Object.entries(v.subnets ?? {})) if (s) push(`vlan${v.id}@${site}`, s);
  for (const w of p.wan) push(`wan ${w.a}-${w.b}`, w.subnet);
  for (const t of p.tunnels) push(`tunnel ${t.a}-${t.b}`, t.subnet);
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (overlaps(items[i].cidr, items[j].cidr)) add(ctx, 'subnetOverlap', 'ipplan', `서브넷 겹침: ${items[i].label} 와 ${items[j].label}`);

  const lans: { dev: string; label: string; cidr: Cidr }[] = [];
  for (const [dev, f] of ctx.frr) {
    const mine: { label: string; cidr: Cidr }[] = [];
    for (const i of f.interfaces) {
      if (i.name === 'lo') continue;
      for (const a of i.addrs) {
        const c = parseCidr(a)!;
        const net = { ip: networkOf(c), len: c.len };
        for (const o of mine) if (overlaps(o.cidr, net)) add(ctx, 'subnetOverlap', dev, `${dev}: ${i.name}(${a}) 가 ${o.label} 와 겹침`);
        mine.push({ label: i.name, cidr: net });
        if (i.name.startsWith('vlan')) lans.push({ dev, label: `${dev}/${i.name}`, cidr: net });
      }
    }
  }
  for (let i = 0; i < lans.length; i++)
    for (let j = i + 1; j < lans.length; j++)
      if (lans[i].dev !== lans[j].dev && overlaps(lans[i].cidr, lans[j].cidr)) add(ctx, 'subnetOverlap', lans[j].dev, `LAN 서브넷 겹침: ${lans[i].label} 와 ${lans[j].label}`);
}

// ---- ospfCoverage ----
const isOspfIface = (n: string) => n === 'lo' || n.startsWith('vlan') || n.startsWith('gre-');
function checkOspfCoverage(ctx: Ctx) {
  for (const [dev, f] of ctx.frr) {
    const nets = f.networks.map((n) => parseCidr(n.prefix)!);
    for (const i of f.interfaces.filter((x) => isOspfIface(x.name))) {
      for (const a of i.addrs) {
        const c = parseCidr(a)!;
        if (!f.ospfPresent) add(ctx, 'ospfCoverage', dev, `${dev}: router ospf 블록이 없어 ${i.name}(${a}) 가 OSPF에 포함되지 않음`);
        else if (!nets.some((n) => contains(n, { ip: c.ip, len: 32 }))) add(ctx, 'ospfCoverage', dev, `${dev}: ${i.name}(${a}) 를 덮는 OSPF network 구문이 없음`);
      }
    }
  }
}

// ---- ospfTimers ----
function tunnelIface(ctx: Ctx, dev: string, subnet: string) {
  const net = parseCidr(subnet);
  const ifc = device(ctx, dev)?.interfaces.find((i) => i.ip && net && parseCidr(i.ip) && contains(net, parseCidr(i.ip)!));
  return ifc?.name;
}
const timerKey = (t: { hello: number; dead: number }) => `${t.hello}/${t.dead}`;
function checkOspfTimers(ctx: Ctx) {
  const timers = (dev: string, ifname: string) => {
    const i = ctx.frr.get(dev)?.interfaces.find((x) => x.name === ifname);
    return i ? { hello: i.hello ?? OSPF_DEFAULT.hello, dead: i.dead ?? OSPF_DEFAULT.dead } : undefined;
  };
  // Reference value = most common timer pair across all gre-* interfaces (ties: no reference).
  const counts = new Map<string, number>();
  for (const f of ctx.frr.values())
    for (const i of f.interfaces.filter((x) => x.name.startsWith('gre-'))) {
      const k = timerKey({ hello: i.hello ?? OSPF_DEFAULT.hello, dead: i.dead ?? OSPF_DEFAULT.dead });
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const ref = ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) ? ranked[0][0] : undefined;
  const def = timerKey(OSPF_DEFAULT);
  for (const t of ctx.cfg.ipplan.tunnels) {
    if (!ctx.frr.has(t.a) || !ctx.frr.has(t.b)) continue; // missing/broken file already reported as parse
    const ia = tunnelIface(ctx, t.a, t.subnet);
    const ib = tunnelIface(ctx, t.b, t.subnet);
    const ta = ia && timers(t.a, ia);
    const tb = ib && timers(t.b, ib);
    if (!ta || !tb) {
      add(ctx, 'ospfTimers', !ta ? t.a : t.b, `터널 ${t.a}-${t.b}: frr.conf 에 터널 인터페이스(${!ta ? ia : ib})가 없음`);
      continue;
    }
    if (ta.hello === tb.hello && ta.dead === tb.dead) continue;
    const ka = timerKey(ta), kb = timerKey(tb);
    // Flag the side that deviates: from the lab-wide reference, else from the FRR default, else side b.
    const target = ref ?? def;
    const flagB = ka === target ? true : kb === target ? false : true;
    const bad = flagB ? t.b : t.a;
    const what = [ta.hello !== tb.hello ? 'hello-interval' : '', ta.dead !== tb.dead ? 'dead-interval' : ''].filter(Boolean).join('/');
    add(ctx, 'ospfTimers', bad, `터널 ${t.a}-${t.b}: ${what} 불일치 (${t.a} ${ka}, ${t.b} ${kb})`);
  }
}

// ---- ipsecPeerMatch ----
function checkIpsec(ctx: Ctx) {
  const wan = (dev: string) => {
    const ip = device(ctx, dev)?.interfaces.find((i) => i.name === 'eth1')?.ip;
    return ip ? bare(ip) : undefined;
  };
  for (const t of ctx.cfg.ipplan.tunnels) {
    const sa = ctx.swan.get(t.a), sb = ctx.swan.get(t.b);
    if (!sa || !sb) continue;
    const peerA = wan(t.b), peerB = wan(t.a);
    const ca = sa.connections.find((c) => peerA !== undefined && c.remoteAddrs.includes(peerA));
    const cb = sb.connections.find((c) => peerB !== undefined && c.remoteAddrs.includes(peerB));
    if (!ca) add(ctx, 'ipsecPeerMatch', t.a, `${t.a}: 피어 ${t.b}(${peerA}) 로 향하는 swanctl 연결이 없음`);
    if (!cb) add(ctx, 'ipsecPeerMatch', t.b, `${t.b}: 피어 ${t.a}(${peerB}) 로 향하는 swanctl 연결이 없음`);
    if (!ca || !cb) continue;
    const secA = sa.secrets[`ike-${ca.name}`], secB = sb.secrets[`ike-${cb.name}`];
    if (secA === undefined) add(ctx, 'ipsecPeerMatch', t.a, `${t.a}: secrets 에 ike-${ca.name} 의 secret 이 없음`);
    if (secB === undefined) add(ctx, 'ipsecPeerMatch', t.b, `${t.b}: secrets 에 ike-${cb.name} 의 secret 이 없음`);
    const diffs: string[] = [];
    if (secA !== undefined && secB !== undefined && secA !== secB) diffs.push('secret');
    if (ca.proposals !== cb.proposals) diffs.push(`proposals (${ca.proposals ?? '-'} vs ${cb.proposals ?? '-'})`);
    if (ca.espProposals !== cb.espProposals) diffs.push(`esp_proposals (${ca.espProposals ?? '-'} vs ${cb.espProposals ?? '-'})`);
    if (diffs.length) add(ctx, 'ipsecPeerMatch', t.b, `IPsec ${t.a}-${t.b}: ${diffs.join(', ')} 불일치`);
  }
}

// ---- aclOrder ----
function covers(drop: NftRule, acc: NftRule): boolean {
  for (const [k, v] of Object.entries(drop.conds)) {
    const av = acc.conds[k];
    if (av === undefined) return false;
    if (k === 'saddr' || k === 'daddr') {
      const d = cidrList(v), a = cidrList(av);
      if (!d || !a) return v === av;
      if (!a.every((x) => d.some((y) => contains(y, x)))) return false;
    } else if (v !== av) return false;
  }
  return true;
}
function checkAclOrder(ctx: Ctx) {
  for (const [dev, n] of ctx.nft) {
    for (const ch of n.chains.filter((c) => c.name === 'forward')) {
      ch.rules.forEach((r, i) => {
        if (r.action !== 'drop' && r.action !== 'reject') return;
        ch.rules.slice(i + 1).forEach((a, k) => {
          if (a.action === 'accept' && covers(r, a)) add(ctx, 'aclOrder', dev, `${dev}: forward 규칙 #${i + 1} (${r.raw}) 가 뒤의 규칙 #${i + k + 2} (${a.raw}) 를 가림`);
        });
      });
    }
  }
}

// ---- natExemption ----
function checkNatExemption(ctx: Ctx) {
  for (const [dev, n] of ctx.nft) {
    const chain = n.chains.find((c) => c.rules.some((r) => r.action === 'masquerade' || r.action === 'snat'));
    if (!chain) {
      add(ctx, 'natExemption', dev, `${dev}: masquerade/snat 규칙이 있는 NAT 체인이 없음`);
      continue;
    }
    const idx = chain.rules.findIndex((r) => r.action === 'masquerade' || r.action === 'snat');
    const before = chain.rules.slice(0, idx).filter((r) => (r.action === 'return' || r.action === 'accept') && r.conds.daddr);
    for (const range of VPN_RANGES) {
      const want = parseCidr(range)!;
      const ok = before.some((r) => cidrList(r.conds.daddr)?.some((c) => contains(c, want)));
      if (!ok) add(ctx, 'natExemption', dev, `${dev}: masquerade 앞에 ${range} 대상 return/accept 예외가 없음`);
    }
  }
}

// ---- vlanTrunk ----
function checkVlanTrunk(ctx: Ctx) {
  for (const [dev, f] of ctx.frr) {
    const site = device(ctx, dev)?.site;
    const sw = ctx.cfg.ipplan.devices.find((d) => d.role === 'switch' && d.site === site);
    const br = sw && ctx.bridge.get(sw.name);
    if (!sw || !br) continue;
    const allowed = br.tagged.eth1 ?? new Set<number>();
    for (const i of f.interfaces) {
      const m = /^vlan(\d+)$/.exec(i.name);
      if (m && !allowed.has(Number(m[1]))) add(ctx, 'vlanTrunk', dev, `${dev}: ${i.name} 의 VLAN ${m[1]} 이 ${sw.name} 트렁크(eth1) 허용 목록에 없음`);
    }
  }
}

const CHECKS: [CheckId, (c: Ctx) => void][] = [
  ['ipUnique', checkIpUnique],
  ['subnetOverlap', checkSubnetOverlap],
  ['ospfCoverage', checkOspfCoverage],
  ['ospfTimers', checkOspfTimers],
  ['ipsecPeerMatch', checkIpsec],
  ['aclOrder', checkAclOrder],
  ['natExemption', checkNatExemption],
  ['vlanTrunk', checkVlanTrunk],
];

/** Static validation of the lab config. Empty array = pass. Never throws. */
export function validateLab(cfg: LabConfig): Finding[] {
  const ctx: Ctx = { cfg, out: [], frr: new Map(), swan: new Map(), nft: new Map(), bridge: new Map() };
  if (cfg.ipplanError) add(ctx, 'parse', 'ipplan', cfg.ipplanError);
  try {
    parseAll(ctx);
  } catch (e) {
    add(ctx, 'parse', 'validator', `파싱 중 내부 오류: ${(e as Error).message}`);
  }
  for (const [id, fn] of CHECKS) {
    try {
      fn(ctx);
    } catch (e) {
      add(ctx, 'parse', 'validator', `${id} 검사 중 내부 오류: ${(e as Error).message}`);
    }
  }
  return ctx.out;
}
