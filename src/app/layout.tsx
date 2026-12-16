import type { ReactNode } from 'react';

export const metadata = { title: '3개 거점 가상망 랩' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
