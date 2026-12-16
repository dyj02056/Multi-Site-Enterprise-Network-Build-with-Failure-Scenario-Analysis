// Small IPv4 helpers. Pure, no Node imports.

export interface Cidr {
  ip: number;
  len: number;
}

export function parseIp(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return null;
  return ((o[0] * 256 + o[1]) * 256 + o[2]) * 256 + o[3];
}

/** "a.b.c.d/len" or a bare address (treated as /32). */
export function parseCidr(s: string): Cidr | null {
  const [addr, l, extra] = s.trim().split('/');
  if (extra !== undefined) return null;
  const ip = parseIp(addr ?? '');
  if (ip === null) return null;
  if (l === undefined) return { ip, len: 32 };
  if (!/^\d{1,2}$/.test(l) || Number(l) > 32) return null;
  return { ip, len: Number(l) };
}

const mask = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const networkOf = (c: Cidr) => (c.ip & mask(c.len)) >>> 0;

export function contains(outer: Cidr, inner: Cidr): boolean {
  return outer.len <= inner.len && networkOf({ ip: inner.ip, len: outer.len }) === networkOf(outer);
}

export function overlaps(a: Cidr, b: Cidr): boolean {
  return contains(a, b) || contains(b, a);
}

/** Splits "{ a, b }" set syntax or a single value into CIDRs; null if any element is invalid. */
export function cidrList(v: string): Cidr[] | null {
  const parts = v.replace(/[{}]/g, '').split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const out: Cidr[] = [];
  for (const p of parts) {
    const c = parseCidr(p);
    if (!c) return null;
    out.push(c);
  }
  return out;
}
