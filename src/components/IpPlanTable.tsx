import type { IpPlan } from '../../tools/validate/types';

export function IpPlanTable({ plan }: { plan: IpPlan }) {
  const sites = ['hq', 'br1', 'br2'] as const;
  return (
    <>
      <h2 id="vlan">VLAN별 서브넷</h2>
      <div className="scroll" tabIndex={0} role="region" aria-label="VLAN 서브넷 표">
        <table>
          <thead>
            <tr><th scope="col">VLAN</th><th scope="col">용도</th><th scope="col">본사</th><th scope="col">지사 1</th><th scope="col">지사 2</th></tr>
          </thead>
          <tbody>
            {plan.vlans.map((v) => (
              <tr key={v.id}>
                <th scope="row">{v.id}</th>
                <td>{v.name}</td>
                {sites.map((s) => <td key={s} className="mono">{v.subnets[s] ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 id="links">WAN / 터널 링크</h2>
      <div className="scroll" tabIndex={0} role="region" aria-label="링크 서브넷 표">
        <table>
          <thead><tr><th scope="col">종류</th><th scope="col">양단</th><th scope="col">서브넷</th></tr></thead>
          <tbody>
            {plan.wan.map((l) => <tr key={l.subnet}><td>WAN</td><td className="mono">{l.a} ↔ {l.b}</td><td className="mono">{l.subnet}</td></tr>)}
            {plan.tunnels.map((l) => <tr key={l.subnet}><td>GRE/IPsec 터널</td><td className="mono">{l.a} ↔ {l.b}</td><td className="mono">{l.subnet}</td></tr>)}
          </tbody>
        </table>
      </div>
      <h2 id="devices">장비별 인터페이스</h2>
      <div className="scroll" tabIndex={0} role="region" aria-label="장비 인터페이스 표">
        <table>
          <thead><tr><th scope="col">장비</th><th scope="col">역할</th><th scope="col">인터페이스</th><th scope="col">IP</th><th scope="col">VLAN</th></tr></thead>
          <tbody>
            {plan.devices.flatMap((d) =>
              d.interfaces.map((i, n) => (
                <tr key={`${d.name}-${i.name}`}>
                  <td className="mono">{n === 0 ? d.name : ''}</td>
                  <td>{n === 0 ? d.role : ''}</td>
                  <td className="mono">{i.name}</td>
                  <td className="mono">{i.ip ?? '—'}</td>
                  <td>{i.vlan ?? '—'}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
