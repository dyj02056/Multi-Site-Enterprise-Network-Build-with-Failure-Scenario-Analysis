import Link from 'next/link';
import { notFound } from 'next/navigation';
import { deviceFolder, getDevice, getDeviceNames, listDeviceFiles } from '@/lib/content';

export const dynamicParams = false;
export const generateStaticParams = () => getDeviceNames().map((name) => ({ name }));

type P = { params: Promise<{ name: string }> };
export async function generateMetadata({ params }: P) {
  return { title: (await params).name };
}

export default async function Device({ params }: P) {
  const { name } = await params;
  const dev = getDevice(name);
  if (!dev) notFound();
  const files = listDeviceFiles(name);
  const folder = deviceFolder(name);
  return (
    <>
      <p><Link href="/devices">← 장비 목록</Link></p>
      <h1 className="mono">{name}</h1>
      <p className="lede">역할 {dev.role}, 거점 {dev.site}{dev.role === 'host' ? '. 호스트 공통 스크립트(hosts/setup.sh)를 사용합니다.' : ''}</p>
      <h2>인터페이스</h2>
      <div className="scroll" tabIndex={0} role="region" aria-label="인터페이스 표">
        <table>
          <thead><tr><th scope="col">이름</th><th scope="col">IP</th><th scope="col">VLAN</th></tr></thead>
          <tbody>{dev.interfaces.map((i) => <tr key={i.name}><td className="mono">{i.name}</td><td className="mono">{i.ip ?? '—'}</td><td>{i.vlan ?? '—'}</td></tr>)}</tbody>
        </table>
      </div>
      <h2>설정 파일</h2>
      {files.length === 0 && <p>이 장비에는 설정 파일이 없습니다.</p>}
      {files.map((f) => (
        <section key={f.file} aria-labelledby={`f-${f.file}`}>
          <h3 id={`f-${f.file}`} className="mono">{f.file}</h3>
          <p><a href={`/downloads/${folder}/${f.file}`} download>{f.file} 내려받기</a></p>
          <pre tabIndex={0} aria-label={`${f.file} 내용`}>{f.content}</pre>
        </section>
      ))}
    </>
  );
}
