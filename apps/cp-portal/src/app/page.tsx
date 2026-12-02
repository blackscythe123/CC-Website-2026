import {VerticalPortalHome,postsToBlogs,type VerticalSlug} from '@coding-club/scrapbook-ui';
import portalConfig from '../../portal.config.json';
import {getTracks} from '@/lib/tracks';
import {getSections} from '@/lib/sections';
import {getPortalPosts} from '@/lib/posts';
export default function HomePage(){return <VerticalPortalHome slug={portalConfig.verticalSlug as VerticalSlug} blogs={postsToBlogs(getPortalPosts(),post=>`/posts/${post.slug}`)} sections={getSections()} tracks={getTracks().map(({slug,track})=>({slug,title:track.title,summary:track.summary,topicCount:track.topics.length}))} liveLeaderboardUrl="/api/leaderboard"/>}
