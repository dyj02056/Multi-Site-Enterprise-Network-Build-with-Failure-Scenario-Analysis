import { getLab } from '@/lib/content';
import { TopologySvg } from '@/components/TopologySvg';

export const metadata = { title: '구성도' };

export default function Topology() {
  const plan = getLab().ipplan;
  return (
    <>
      <h1>구성도</h1>
      <p className="lede">ISP를 가운데 두고 본사와 지사 2곳이 WAN으로 붙고, 본사에서 각 지사로 GRE/IPsec 터널이 나갑니다. 구성도는 lab/ipplan.json에서 계산해 그립니다.</p>
      <TopologySvg plan={plan} />
      <ul className="legend">
        <li>실선: WAN 링크</li>
        <li>점선: GRE/IPsec 터널(서브넷 표기)</li>
        <li>OSPF Area 0는 터널 위에서 인접을 맺습니다</li>
      </ul>
    </>
  );
}
