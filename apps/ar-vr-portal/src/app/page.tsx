import Link from 'next/link';
import {VerticalPortalHome, postsToBlogs, type VerticalSlug} from '@coding-club/scrapbook-ui';
import Viewer from '@/components/xr/Viewer';
import {getSections} from '@/lib/sections';
import {getPortalPosts} from '@/lib/posts';
import portalConfig from '../../portal.config.json';

export default function HomePage() {
  return (
    <>
      <VerticalPortalHome
        slug={portalConfig.verticalSlug as VerticalSlug}
        blogs={postsToBlogs(getPortalPosts(), post => `/posts/${post.slug}`)}
        sections={getSections()}
        liveLeaderboardUrl="/api/leaderboard"
      />
      <nav className="viewer-links" aria-label="AR and VR viewers">
        <Link href="/viewers/ar">AR Viewer</Link>
        <Link href="/viewers/vr">VR Viewer</Link>
      </nav>
      <Viewer mode="ar" title="AR Viewer"/>
      <Viewer mode="vr" title="VR Viewer"/>
    </>
  );
}
