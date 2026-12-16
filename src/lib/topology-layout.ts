import type { IpDevice, IpPlan, Site } from '../../tools/validate/types';

export interface LayoutNode {
  id: string;
  role: IpDevice['role'];
  site: Site;
  x: number; // center
  y: number; // top
  w: number;
  h: number;
  lines: string[]; // text lines inside the box
}
export interface LayoutLink {
  kind: 'wan' | 'tunnel' | 'access';
  a: string;
  b: string;
  label?: string;
}
export interface LayoutSite {
  site: Site;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  subnets: string[];
}
export interface Layout {
  width: number;
  height: number;
  nodes: LayoutNode[];
  links: LayoutLink[];
  sites: LayoutSite[];
}

export const SITE_TITLES: Record<Site, string> = { hq: '본사 (HQ)', br1: '지사 1 (BR1)', br2: '지사 2 (BR2)', isp: 'ISP' };
const COLS: Record<'hq' | 'br1' | 'br2', { x: number; w: number }> = {
  hq: { x: 20, w: 420 },
  br1: { x: 470, w: 240 },
  br2: { x: 740, w: 240 },
};
const ROW_Y = { isp: 60, router: 210, switch: 350, host: 460 };
const BLOCK_Y = 170;
const BLOCK_H = 440;

const ipOf = (d: IpDevice, prefer?: string): string | undefined => {
  const i = (prefer ? d.interfaces.find((x) => x.name === prefer) : undefined) ?? d.interfaces.find((x) => x.ip);
  return i?.ip?.split('/')[0];
};

/** Pure: derives positions from the IP plan. Every device gets exactly one node. */
export function computeLayout(plan: IpPlan): Layout {
  const nodes: LayoutNode[] = [];
  const bySite = (s: Site, role: IpDevice['role']) => plan.devices.filter((d) => d.site === s && d.role === role).sort((a, b) => a.name.localeCompare(b.name));

  for (const d of plan.devices.filter((x) => x.site === 'isp')) {
    nodes.push({ id: d.name, role: d.role, site: 'isp', x: 500, y: ROW_Y.isp, w: 150, h: 44, lines: [d.name, '인터넷(ISP)'] });
  }
  const sites: LayoutSite[] = [];
  for (const s of ['hq', 'br1', 'br2'] as const) {
    const col = COLS[s];
    const cx = col.x + col.w / 2;
    for (const d of bySite(s, 'router')) nodes.push({ id: d.name, role: 'router', site: s, x: cx, y: ROW_Y.router, w: 120, h: 44, lines: [d.name, `lo ${ipOf(d, 'lo') ?? '-'}`] });
    for (const d of bySite(s, 'switch')) nodes.push({ id: d.name, role: 'switch', site: s, x: cx, y: ROW_Y.switch, w: 120, h: 44, lines: [d.name, 'VLAN 스위치'] });
    const hosts = bySite(s, 'host');
    const hw = 104;
    hosts.forEach((d, i) => {
      const slot = col.w / hosts.length;
      const itf = d.interfaces[0];
      nodes.push({
        id: d.name,
        role: 'host',
        site: s,
        x: col.x + slot * i + slot / 2,
        y: ROW_Y.host,
        w: hw,
        h: 52,
        lines: [d.name, itf?.vlan ? `VLAN ${itf.vlan}` : '', ipOf(d) ?? ''].filter(Boolean),
      });
    });
    const subnets = plan.vlans.filter((v) => v.subnets[s]).map((v) => `VLAN ${v.id} ${v.name}  ${v.subnets[s]}`);
    sites.push({ site: s, title: SITE_TITLES[s], x: col.x, y: BLOCK_Y, w: col.w, h: BLOCK_H, subnets });
  }

  const links: LayoutLink[] = [];
  for (const w of plan.wan) links.push({ kind: 'wan', a: w.a, b: w.b, label: w.subnet });
  for (const t of plan.tunnels) links.push({ kind: 'tunnel', a: t.a, b: t.b, label: t.subnet });
  for (const s of ['hq', 'br1', 'br2'] as const) {
    const r = bySite(s, 'router')[0];
    const sw = bySite(s, 'switch')[0];
    if (r && sw) links.push({ kind: 'access', a: r.name, b: sw.name });
    if (sw) for (const h of bySite(s, 'host')) links.push({ kind: 'access', a: sw.name, b: h.name, label: h.interfaces[0]?.vlan ? `VLAN ${h.interfaces[0].vlan}` : undefined });
  }
  return { width: 1000, height: 640, nodes, links, sites };
}
