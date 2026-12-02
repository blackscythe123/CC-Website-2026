import {postsToBlogs,postUrl} from '@coding-club/scrapbook-ui';
import ScrollHome from '../components/ScrollHome';
import {getAllPosts} from '../lib/posts';
import {getAllEvents,getAllProjects,getClubData,getClubRoadmap,getClubSectionTypes,getPeopleTeams,getVerticalTaglines} from '../lib/sections';
export default function Home(){return <ScrollHome blogs={postsToBlogs(getAllPosts(),post=>postUrl(post.vertical,post.slug))} events={getAllEvents()} projects={getAllProjects()} teams={getPeopleTeams()} roadmap={getClubRoadmap()} club={getClubData()} clubSections={getClubSectionTypes()} taglines={getVerticalTaglines()}/>;}
