import Link from 'next/link';

export default function NotFound() {
  return (
    <>
      <h1>페이지를 찾을 수 없습니다</h1>
      <p className="lede">주소가 잘못되었거나 존재하지 않는 장비·시나리오입니다.</p>
      <p><Link href="/">개요로 돌아가기</Link></p>
    </>
  );
}
