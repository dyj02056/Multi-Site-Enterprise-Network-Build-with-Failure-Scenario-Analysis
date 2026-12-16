import Link from 'next/link';
import { getDevices, listDeviceFiles } from '@/lib/content';

export const metadata = { title: '장비·설정' };
const ROLE = { router: '라우터', switch: '스위치', host: '호스트' } as const;

export default function Devices() {
  return (
    <>
      <h1>장비·설정</h1>
      <p className="lede">장비 {getDevices().length}대의 설정 파일을 열람하고 내려받을 수 있습니다. 호스트는 공통 스크립트를 사용합니다.</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="장비 목록">
        <table>
          <thead><tr><th scope="col">장비</th><th scope="col">역할</th><th scope="col">거점</th><th scope="col">설정 파일</th></tr></thead>
          <tbody>
            {getDevices().map((d) => (
              <tr key={d.name}>
                <th scope="row"><Link href={`/devices/${d.name}`}>{d.name}</Link></th>
                <td>{ROLE[d.role]}</td>
                <td>{d.site}</td>
                <td className="mono">{listDeviceFiles(d.name).map((f) => f.file).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
