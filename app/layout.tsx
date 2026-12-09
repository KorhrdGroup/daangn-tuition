import type { Metadata, Viewport } from 'next';
import './globals.css';

/** 이 사이트의 실제 주소 — Vercel 프로젝트를 만든 뒤 정해진 주소로 바꾼다 */
const SITE_URL = 'https://daangn-tuition.vercel.app';
const TITLE = '한평생원격교육원 | 사회복지사 2급 기간·수강료 안내';
const DESCRIPTION = '사회복지사 2급, 최종학력만 고르면 학습 기간과 수강료를 바로 확인할 수 있어요.';

export const metadata: Metadata = {
  // og:image 는 절대 주소여야 한다 — 당근 채팅 미리보기는 og 태그만 읽는다. Vercel 주소가 정해지면 SITE_URL 을 맞춘다
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    siteName: '한평생원격교육원',
    url: '/',
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: '/assets/og-image.jpg', width: 1200, height: 630, alt: '사회복지사 2급 기간·수강료 안내' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/assets/og-image.jpg'],
  },
  robots: { index: false, follow: false },
  referrer: 'strict-origin-when-cross-origin',
  // 탭 아이콘 = app/favicon.ico (오피스와 같은 아이콘, 2026-10-12)
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

// 당근 비즈니스 전환 추적 코드 — 당근 안내대로 </head> 바로 위에 둔다.
// 이 사이트 주소로 당근 비즈니스에서 새로 받은 ID 를 넣는다 (문자랜딩 ID 는 daangn-message 주소용). 비어 있으면 넣지 않는다
const KARROT_PIXEL_ID = '';
const KARROT_PIXEL = `
  (function (w, d) {
    if (w.karrotPixel) return;
    var k = { stub: true, queue: [] };
    k.init = function () { k.queue.push(['init', arguments, Date.now()]); };
    k.track = function () { k.queue.push(['track', arguments, Date.now()]); };
    w.karrotPixel = k;
    var s = d.createElement('script');
    s.async = true;
    s.src = 'https://karrot-pixel.business.daangn.com/karrot-pixel.js';
    var f = d.getElementsByTagName('script')[0];
    f && f.parentNode ? f.parentNode.insertBefore(s, f) : d.head.appendChild(s);
  })(window, document);
  window.karrotPixel.init('${KARROT_PIXEL_ID}');
  window.karrotPixel.track('ViewPage');
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        {/* Danggeun Market Code */}
        {/* && 대신 ? : null — 빈 ID 면 '' 가 head 에 글자로 남아 화면 맞추기가 깨지고 CSS 가 빠진다(2026-12-09 QA) */}
        {KARROT_PIXEL_ID ? <script dangerouslySetInnerHTML={{ __html: KARROT_PIXEL }} /> : null}
        {/* End Danggeun Market Code */}
      </head>
      <body>{children}</body>
    </html>
  );
}
