import VerticalArrivalBootstrap from '@coding-club/scrapbook-ui/VerticalArrivalBootstrap';
import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from 'next';
import SiteNavbar from '../components/SiteNavbar';
import {getHomeAvailability} from '../lib/sections';
import HeadingReveal from '../components/HeadingReveal';
import './globals.css';
import '@coding-club/content-render/styles/track-view.css';
import '@coding-club/scrapbook-ui/scrapbook.css';
import '@coding-club/scrapbook-ui/responsive.css';
import '@coding-club/scrapbook-ui/vertical-portal.css';
import './verticals-interaction.css';
import '@coding-club/scrapbook-ui/article.css';
import 'katex/dist/katex.min.css';
import '@coding-club/content-render/styles/math.css';

import {siteUrl} from '../lib/site';

const description = 'A community for curious minds who build.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'SSN Coding Club', template: '%s | SSN Coding Club' },
  description,
  openGraph: { url: siteUrl(), siteName: 'SSN Coding Club', type: 'website', title: 'SSN Coding Club', description, images: [{ url: '/branding/ssn-coding-club.png', width: 280, height: 280, alt: 'SSN Coding Club logo' }] },
  twitter: { card: 'summary', title: 'SSN Coding Club', description, images: ['/branding/ssn-coding-club.png'] },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning><head><VerticalArrivalBootstrap/></head>
      <body>
        <HeadingReveal />
        <SiteNavbar available={getHomeAvailability()} />
        {children}
      <Analytics/></body>
    </html>
  );
}
