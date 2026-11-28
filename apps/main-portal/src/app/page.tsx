import {postsToBlogs} from '@coding-club/scrapbook-ui';
import ScrollHome from '../components/ScrollHome';
import {getAllPosts} from '../lib/posts';
import {getAllEvents,getAllProjects,getClubRoadmap,getPeopleTeams} from '../lib/sections';
export default function Home(){return <ScrollHome blogs={postsToBlogs(getAllPosts(),post=>`/blog/${post.vertical}/${post.slug}`)} events={getAllEvents()} projects={getAllProjects()} teams={getPeopleTeams()} roadmap={getClubRoadmap()}/>;}
