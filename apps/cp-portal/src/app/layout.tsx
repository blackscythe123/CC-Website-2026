import VerticalArrivalBootstrap from '@coding-club/scrapbook-ui/VerticalArrivalBootstrap';
import { Analytics } from "@vercel/analytics/next";
import type {Metadata} from 'next';
import {VerticalNavbar} from '@coding-club/scrapbook-ui';
import {portalMetadata} from '@coding-club/scrapbook-ui/portal-seo';
import portalConfig from '../../portal.config.json';
import {getTracks} from '@/lib/tracks';
import {getSections} from '@/lib/sections';
import {loadPortalCustomTypes} from '@coding-club/content-render/sections';
import './globals.css';
import '@coding-club/content-render/styles/track-view.css';
import '@coding-club/scrapbook-ui/scrapbook.css';
import '@coding-club/scrapbook-ui/responsive.css';
import '@coding-club/scrapbook-ui/vertical-portal.css';
import '@coding-club/scrapbook-ui/article.css';
import 'katex/dist/katex.min.css';
import '@coding-club/content-render/styles/math.css';
export const metadata:Metadata=portalMetadata({portalId:portalConfig.portalId,name:portalConfig.name,description:portalConfig.description});
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><head><VerticalArrivalBootstrap/></head><body><a className="skip-link" href="#main-content">Skip to content</a><VerticalNavbar inlineTracks name={portalConfig.name} slug={portalConfig.verticalSlug} sections={getSections().sections} customTypes={loadPortalCustomTypes()} extraLinks={getTracks().length?[{href:'/tracks',label:'tracks'}]:[]}/><main id="main-content" tabIndex={-1}>{children}</main><footer className="vertical-footer">SSN Coding Club · {portalConfig.name}</footer><Analytics/></body></html>}
