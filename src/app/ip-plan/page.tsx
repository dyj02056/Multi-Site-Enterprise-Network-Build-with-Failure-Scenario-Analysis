import { getLab } from '@/lib/content';
import { IpPlanTable } from '@/components/IpPlanTable';

export const metadata = { title: 'IP 계획' };

export default function IpPlan() {
  const plan = getLab().ipplan;
  return (
    <>
      <h1>IP 계획</h1>
      <p className="lede">본사 10.1.x.0/24, 지사 1 10.2.x.0/24, 지사 2 10.3.x.0/24. 루프백은 10.255.0.1~3, WAN은 198.51.100.0/24 안의 /30, 터널은 172.16.x.0/30입니다.</p>
      <IpPlanTable plan={plan} />
    </>
  );
}
