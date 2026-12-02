import {VerticalPortalHome, postsToBlogs, type VerticalSlug} from '@coding-club/scrapbook-ui';
import {getSections} from '@/lib/sections';
import {getPortalPosts} from '@/lib/posts';
import portalConfig from '../../portal.config.json';
import {CUSTOM_SECTIONS} from '@/custom-sections';

// The AR and VR viewers are this portal's own blocks (custom-sections.json): the Head switches them on/off and orders
// them with the CMS sections in CMS Studio → Sections. Full-page versions stay at /viewers/ar and /viewers/vr.
export default function HomePage() {
  return (
    <VerticalPortalHome
      slug={portalConfig.verticalSlug as VerticalSlug}
      blogs={postsToBlogs(getPortalPosts(), post => `/posts/${post.slug}`)}
      sections={getSections()}
      liveLeaderboardUrl="/api/leaderboard"
      custom={CUSTOM_SECTIONS}
    />
  );
}
