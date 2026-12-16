// Line-based parsers for the lab config files the validator reads.
//
// FILE CONVENTIONS (Task 3 must write lab files in exactly this shape)
// --------------------------------------------------------------------
// lab/ipplan.json                  IpPlan (see types.ts). Interface ip is CIDR. Router LAN side: subinterfaces
//                                  `vlan<ID>` (gateway .1), WAN `eth1`, trunk `eth2`, GRE `gre-<peer-site>`
//                                  (hq-r: gre-br1, gre-br2; branches: gre-hq), loopback `lo` /32.
// Expected layout (missing file = 'parse' error): for every router whose site != 'isp':
//   devices/<router>/frr.conf, devices/<router>/swanctl.conf, devices/<router>/nftables.conf
// and for every switch: devices/<switch>/bridge.sh. isp-r and hosts have no checked files.
//
// frr.conf      Top-level (non-indented) lines open blocks, `!` closes them. Recognised:
//                 interface <name>            then indented: ip address A.B.C.D/N
//                                                            ip ospf hello-interval N   (default 10)
//                                                            ip ospf dead-interval N    (default 40)
//                 router ospf                 then indented: network A.B.C.D/N area X
//               OSPF must cover every vlan*, gre-* and lo interface address; eth1 (WAN) is not checked.
// swanctl.conf  strongSwan swanctl syntax (braces, `key = value`, `#` comments). Read:
//                 connections { <name> { remote_addrs, proposals, children { <child> { esp_proposals } } } }
//                 secrets { ike-<connection name> { secret = ... } }
//               Peer pairing: a router's connection whose remote_addrs equals the peer router's eth1 address
//               (peer pairs come from ipplan.tunnels).
// nftables.conf `table ip <name> {` / `chain <name> {` / `}` each on their own line (lines ending with `{`).
//               Inside a chain: `type ... policy X;` line, then one rule per line; the verdict
//               (accept|drop|reject|return|masquerade|snat|...) may be anywhere after the matchers.
//               Matchers read: iifname/oifname "x", ip saddr/daddr CIDR|{set}, ip protocol, meta l4proto,
//               tcp|udp dport|sport N, icmp type, ct state. Forward ACL = chain `forward`; NAT = any chain
//               holding a `masquerade`/`snat` rule (use table `nat`, chain `postrouting`).
// bridge.sh     Shell script; read only lines `bridge vlan add dev <port> vid N[-M] [pvid] [untagged]`.
//               Switch trunk port to the router is `eth1`; tagged entries (no pvid/untagged) are the allowed VLANs.

import { parseCidr } from './net';

export interface Parsed<T> {
  value?: T;
  errors: string[];
}

// ---- frr.conf ----
export interface FrrIface {
  name: string;
  addrs: string[];
  hello?: number;
  dead?: number;
}
export interface FrrConf {
  interfaces: FrrIface[];
  ospfPresent: boolean;
  networks: { prefix: string; area: string }[];
}

export function parseFrr(text: string): Parsed<FrrConf> {
  const errors: string[] = [];
  const conf: FrrConf = { interfaces: [], ospfPresent: false, networks: [] };
  let cur: 'iface' | 'ospf' | 'other' = 'other';
  let iface: FrrIface | undefined;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    const at = `line ${i + 1}`;
    if (!line || line.startsWith('#')) return;
    if (line === '!') {
      cur = 'other';
      return;
    }
    if (!/^\s/.test(raw)) {
      let m: RegExpExecArray | null;
      if ((m = /^interface\s+(\S+)$/.exec(line))) {
        iface = { name: m[1], addrs: [] };
        conf.interfaces.push(iface);
        cur = 'iface';
      } else if (/^router\s+ospf$/.test(line)) {
        conf.ospfPresent = true;
        cur = 'ospf';
      } else cur = 'other';
      return;
    }
    let m: RegExpExecArray | null;
    if (cur === 'iface' && iface) {
      if ((m = /^ip address\s+(\S+)$/.exec(line))) {
        if (parseCidr(m[1])) iface.addrs.push(m[1]);
        else errors.push(`${at}: invalid ip address '${m[1]}'`);
      } else if ((m = /^ip ospf (hello|dead)-interval\s+(\S+)$/.exec(line))) {
        if (/^\d+$/.test(m[2])) iface[m[1] === 'hello' ? 'hello' : 'dead'] = Number(m[2]);
        else errors.push(`${at}: invalid ospf ${m[1]}-interval '${m[2]}'`);
      }
    } else if (cur === 'ospf' && (m = /^network\s+(\S+)\s+area\s+(\S+)$/.exec(line))) {
      if (parseCidr(m[1])) conf.networks.push({ prefix: m[1], area: m[2] });
      else errors.push(`${at}: invalid ospf network '${m[1]}'`);
    }
  });
  if (conf.interfaces.length === 0 && !conf.ospfPresent) errors.push('interface/router ospf 블록을 찾지 못함 (FRR 구문 아님)');
  return { value: errors.length ? undefined : conf, errors };
}

// ---- swanctl.conf ----
export interface SwanConn {
  name: string;
  remoteAddrs: string[];
  proposals?: string;
  espProposals?: string;
}
export interface SwanConf {
  connections: SwanConn[];
  secrets: Record<string, string>;
}

export function parseSwan(text: string): Parsed<SwanConf> {
  const errors: string[] = [];
  const conf: SwanConf = { connections: [], secrets: {} };
  const stack: string[] = [];
  let conn: SwanConn | undefined;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const at = `line ${i + 1}`;
    let m: RegExpExecArray | null;
    if ((m = /^([^\s={}]+)\s*\{$/.exec(line))) {
      stack.push(m[1]);
      if (stack.length === 2 && stack[0] === 'connections') {
        conn = { name: m[1], remoteAddrs: [] };
        conf.connections.push(conn);
      }
    } else if (line === '}') {
      if (stack.length === 0) errors.push(`${at}: unbalanced '}'`);
      else {
        stack.pop();
        if (stack.length < 2) conn = undefined;
      }
    } else if ((m = /^([^\s=]+)\s*=\s*(.*)$/.exec(line))) {
      const [, k, v] = m;
      if (stack[0] === 'connections' && conn) {
        if (stack.length === 2 && k === 'remote_addrs') conn.remoteAddrs = v.split(',').map((x) => x.trim()).filter(Boolean);
        else if (stack.length === 2 && k === 'proposals') conn.proposals = v.trim();
        else if (stack.length === 4 && stack[2] === 'children' && k === 'esp_proposals') conn.espProposals = v.trim();
      } else if (stack[0] === 'secrets' && stack.length === 2 && k === 'secret') conf.secrets[stack[1]] = v.trim();
    } else errors.push(`${at}: unrecognised syntax '${line.slice(0, 40)}'`);
  });
  if (stack.length) errors.push("unbalanced '{' (닫히지 않은 블록)");
  if (!errors.length && conf.connections.length === 0) errors.push('connections 블록에 연결이 없음');
  return { value: errors.length ? undefined : conf, errors };
}

// ---- nftables.conf ----
export interface NftRule {
  raw: string;
  action?: string;
  conds: Record<string, string>;
}
export interface NftChain {
  table: string;
  name: string;
  policy?: string;
  rules: NftRule[];
}
export interface NftConf {
  chains: NftChain[];
}

const ACTIONS = new Set(['accept', 'drop', 'reject', 'return', 'masquerade', 'snat', 'dnat', 'jump', 'goto']);

export function parseNftRule(raw: string): NftRule {
  const line = raw.replace(/;$/, '').trim();
  const conds: Record<string, string> = {};
  let m: RegExpExecArray | null;
  const ifRe = /\b(iifname|oifname)\s+"?([^"\s]+)"?/g;
  while ((m = ifRe.exec(line))) conds[m[1]] = m[2];
  const ipRe = /\bip\s+(saddr|daddr)\s+(\{[^}]*\}|\S+)/g;
  while ((m = ipRe.exec(line))) conds[m[1]] = m[2];
  const portRe = /\b(tcp|udp)\s+(dport|sport)\s+(\{[^}]*\}|\S+)/g;
  while ((m = portRe.exec(line))) {
    conds[`${m[1]} ${m[2]}`] = m[3];
    conds.proto = m[1];
  }
  if ((m = /\b(?:ip\s+protocol|meta\s+l4proto)\s+(\w+)/.exec(line))) conds.proto = m[1];
  if ((m = /\bicmp\s+type\s+(\S+)/.exec(line))) {
    conds.proto = 'icmp';
    conds['icmp type'] = m[1];
  }
  if ((m = /\bct\s+state\s+(\S+)/.exec(line))) conds['ct state'] = m[1];
  const action = line.split(/\s+/).find((t) => ACTIONS.has(t));
  return { raw: line, action, conds };
}

export function parseNft(text: string): Parsed<NftConf> {
  const errors: string[] = [];
  const conf: NftConf = { chains: [] };
  let table: string | undefined;
  let chain: NftChain | undefined;
  let depth = 0;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const at = `line ${i + 1}`;
    let m: RegExpExecArray | null;
    if ((m = /^table\s+(\S+)\s+(\S+)\s*\{$/.exec(line))) {
      table = m[2];
      depth++;
    } else if ((m = /^chain\s+(\S+)\s*\{$/.exec(line))) {
      if (!table) errors.push(`${at}: chain outside table`);
      chain = { table: table ?? '', name: m[1], rules: [] };
      conf.chains.push(chain);
      depth++;
    } else if (line === '}') {
      if (depth === 0) errors.push(`${at}: unbalanced '}'`);
      else {
        depth--;
        if (depth === 1) chain = undefined;
        if (depth === 0) table = undefined;
      }
    } else if (chain) {
      if (/^type\s/.test(line)) chain.policy = /policy\s+(\w+)/.exec(line)?.[1];
      else chain.rules.push(parseNftRule(line));
    } else errors.push(`${at}: unrecognised syntax '${line.slice(0, 40)}'`);
  });
  if (depth !== 0) errors.push("unbalanced '{' (닫히지 않은 블록)");
  if (!errors.length && conf.chains.length === 0) errors.push('table/chain 블록을 찾지 못함 (nft 구문 아님)');
  return { value: errors.length ? undefined : conf, errors };
}

// ---- bridge.sh ----
export interface BridgeConf {
  /** port -> VIDs added as tagged (no pvid/untagged) */
  tagged: Record<string, Set<number>>;
}

export function parseBridge(text: string): Parsed<BridgeConf> {
  const errors: string[] = [];
  const conf: BridgeConf = { tagged: {} };
  let seen = 0;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    const m = /^bridge\s+vlan\s+add\b(.*)$/.exec(line);
    if (!m) return;
    seen++;
    const rest = m[1];
    const dev = /\bdev\s+(\S+)/.exec(rest)?.[1];
    const vid = /\bvid\s+(\d+)(?:-(\d+))?/.exec(rest);
    if (!dev || !vid) {
      errors.push(`line ${i + 1}: bridge vlan add 에 dev/vid 가 없음`);
      return;
    }
    const lo = Number(vid[1]);
    const hi = vid[2] ? Number(vid[2]) : lo;
    if (hi < lo || hi > 4094 || hi - lo > 4094) {
      errors.push(`line ${i + 1}: invalid vid range`);
      return;
    }
    if (/\b(pvid|untagged)\b/.test(rest)) return;
    const set = (conf.tagged[dev] ??= new Set());
    for (let v = lo; v <= hi; v++) set.add(v);
  });
  if (!errors.length && seen === 0) errors.push('bridge vlan add 구문을 찾지 못함');
  return { value: errors.length ? undefined : conf, errors };
}
