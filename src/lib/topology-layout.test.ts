import { describe, expect, it } from 'vitest';
import { getLab } from './content';
import { computeLayout } from './topology-layout';

describe('computeLayout', () => {
  const plan = getLab().ipplan;
  const l = computeLayout(plan);
  it('places every device exactly once', () => {
    const ids = l.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(plan.devices.map((d) => d.name).sort());
  });
  it('keeps nodes inside the canvas and not overlapping within a row', () => {
    for (const n of l.nodes) {
      expect(n.x - n.w / 2).toBeGreaterThanOrEqual(0);
      expect(n.x + n.w / 2).toBeLessThanOrEqual(l.width);
    }
    const rows = new Map<number, typeof l.nodes>();
    for (const n of l.nodes) rows.set(n.y, [...(rows.get(n.y) ?? []), n]);
    for (const row of rows.values()) {
      row.sort((a, b) => a.x - b.x);
      for (let i = 1; i < row.length; i++) expect(row[i].x - row[i].w / 2).toBeGreaterThan(row[i - 1].x + row[i - 1].w / 2);
    }
  });
  it('has links only between known nodes, 2 tunnels, 3 wan', () => {
    const ids = new Set(l.nodes.map((n) => n.id));
    for (const k of l.links) {
      expect(ids.has(k.a)).toBe(true);
      expect(ids.has(k.b)).toBe(true);
    }
    expect(l.links.filter((k) => k.kind === 'tunnel')).toHaveLength(2);
    expect(l.links.filter((k) => k.kind === 'wan')).toHaveLength(3);
  });
  it('lists site subnets', () => {
    expect(l.sites.find((s) => s.site === 'hq')?.subnets).toHaveLength(4);
    expect(l.sites.find((s) => s.site === 'br1')?.subnets).toHaveLength(3);
  });
});
