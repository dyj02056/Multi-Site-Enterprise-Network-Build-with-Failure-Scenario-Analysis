import type { IpPlan } from '../../tools/validate/types';
import { computeLayout, type LayoutNode } from '../lib/topology-layout';

const bottom = (n: LayoutNode) => n.y + n.h;

export function TopologySvg({ plan }: { plan: IpPlan }) {
  const l = computeLayout(plan);
  const node = (id: string) => l.nodes.find((n) => n.id === id)!;
  const tunnels = l.links.filter((k) => k.kind === 'tunnel');
  return (
    <div className="topology scroll" tabIndex={0} role="region" aria-label="네트워크 구성도 (가로 스크롤 가능)">
      <svg
        data-testid="topology-svg"
        role="img"
        viewBox={`0 0 ${l.width} ${l.height}`}
        aria-labelledby="topo-title topo-desc"
      >
        <title id="topo-title">3개 거점 네트워크 구성도</title>
        <desc id="topo-desc">
          ISP 라우터를 중심으로 본사, 지사 1, 지사 2의 라우터가 WAN 링크로 연결되어 있고, 본사 라우터와 각 지사 라우터 사이에 GRE/IPsec 터널이 점선으로 연결됩니다. OSPF Area 0는 터널 위에서 동작합니다. 각 거점은 라우터, VLAN 스위치, 호스트로 구성됩니다.
        </desc>

        {l.sites.map((s) => (
          <g key={s.site} data-site={s.site}>
            <rect className="tp-site" x={s.x} y={s.y} width={s.w} height={s.h} rx="10" />
            {s.subnets.map((t, i) => (
              <text key={t} className="tp-sub" x={s.x + 14} y={s.y + s.h - 14 - (s.subnets.length - 1 - i) * 18}>{t}</text>
            ))}
          </g>
        ))}

        {/* access + WAN links first so nodes draw over them */}
        {l.links.filter((k) => k.kind === 'access').map((k) => {
          const a = node(k.a), b = node(k.b);
          return <line key={`${k.a}-${k.b}`} className="tp-access" x1={a.x} y1={bottom(a)} x2={b.x} y2={b.y} />;
        })}
        {l.links.filter((k) => k.kind === 'wan').map((k, idx) => {
          const isp = node(k.b), r = node(k.a);
          const left = r.x < isp.x;
          // spread labels along their lines so they never collide: left side at the middle, right side staggered
          const t = left ? 0.5 : 0.36 + 0.2 * (idx - 1);
          const lx = isp.x + (r.x - isp.x) * t, ly = bottom(isp) + (r.y - bottom(isp)) * t;
          return (
            <g key={`${k.a}-${k.b}`} data-link={`${k.a}-${k.b}`}>
              <line className="tp-wan" x1={isp.x} y1={bottom(isp)} x2={r.x} y2={r.y} />
              <text className="tp-sub" x={lx + (left ? -8 : 8)} y={ly} textAnchor={left ? 'end' : 'start'}>WAN {k.label}</text>
            </g>
          );
        })}

        {tunnels.map((k) => {
          const a = node(k.a), b = node(k.b);
          const direct = Math.abs(b.x - a.x) < 400;
          const midy = a.y + a.h / 2;
          if (direct) {
            const x1 = a.x + a.w / 2, x2 = b.x - b.w / 2;
            return (
              <g key={`${k.a}-${k.b}`} data-tunnel={`${k.a}-${k.b}`}>
                <line className="tp-tunnel" x1={x1} y1={midy} x2={x2} y2={midy} />
                <text className="tp-tunnel-label" x={(x1 + x2) / 2} y={midy - 22} textAnchor="middle">GRE/IPsec</text>
                <text className="tp-tunnel-label" x={(x1 + x2) / 2} y={midy - 8} textAnchor="middle">{k.label}</text>
              </g>
            );
          }
          // far tunnel: arc below the router row so it clears the intermediate router
          const x1 = a.x + 30, x2 = b.x - 30, yb = bottom(a);
          return (
            <g key={`${k.a}-${k.b}`} data-tunnel={`${k.a}-${k.b}`}>
              <path className="tp-tunnel" d={`M ${x1} ${yb} C ${x1} ${yb + 56}, ${x2} ${yb + 56}, ${x2} ${yb}`} />
              <text className="tp-tunnel-label" x={(x1 + x2) / 2} y={yb + 56} textAnchor="middle">GRE/IPsec {k.label}</text>
            </g>
          );
        })}

        {l.nodes.map((n) => (
          <g key={n.id} data-node={n.id} data-role={n.role}>
            <rect className={`tp-node ${n.role}`} x={n.x - n.w / 2} y={n.y} width={n.w} height={n.h} rx={n.role === 'host' ? 4 : 8} />
            {n.lines.map((t, i) => (
              <text
                key={t}
                className={`${i === 0 ? 'tp-text tp-mono' : 'tp-sub'} ${n.role === 'router' ? 'tp-on-accent' : ''}`}
                x={n.x}
                y={n.y + 18 + i * 15}
                textAnchor="middle"
                fontWeight={i === 0 ? 700 : 400}
              >
                {t}
              </text>
            ))}
          </g>
        ))}

        {l.sites.map((s) => (
          <text key={s.site} className="tp-site-title tp-halo" x={s.x + 14} y={s.y + 24}>{s.title}</text>
        ))}

        <g data-legend>
          <text className="tp-legend" x="20" y="30" fontWeight={700}>범례</text>
          <line className="tp-wan" x1="20" y1="46" x2="64" y2="46" />
          <text className="tp-legend" x="72" y="51">실선 = WAN 링크</text>
          <line className="tp-tunnel" x1="20" y1="70" x2="64" y2="70" />
          <text className="tp-legend" x="72" y="75">점선 = GRE/IPsec 터널</text>
          <text className="tp-legend" x="20" y="100">OSPF Area 0: 터널 인터페이스와 루프백에서 동작</text>
          <text className="tp-legend" x="20" y="120">진한 상자 = 라우터, 밝은 상자 = 스위치/호스트</text>
        </g>
      </svg>
    </div>
  );
}
