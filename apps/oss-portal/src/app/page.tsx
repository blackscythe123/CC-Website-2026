import {VerticalPortalHome,postsToBlogs,type VerticalSlug} from '@coding-club/scrapbook-ui';
import portalConfig from '../../portal.config.json';
import {getSections} from '@/lib/sections';
import {getPortalPosts} from '@/lib/posts';
export default function HomePage(){return <VerticalPortalHome slug={portalConfig.verticalSlug as VerticalSlug} blogs={postsToBlogs(getPortalPosts(),post=>`/posts/${post.slug}`)} sections={getSections()} liveLeaderboardUrl="/api/leaderboard"/>}
