import type { NextConfig } from 'next';

// 정적 열람 포털이라 인증·입력이 없다. 기본 보안 헤더만 둔다.
// CSP는 Next 하이드레이션용 인라인 스크립트 때문에 nonce 없이 엄격하게 둘 수 없어 제외했다(04-review 참고).
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
