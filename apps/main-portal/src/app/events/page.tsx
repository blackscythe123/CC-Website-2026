import { notFound } from 'next/navigation';
import PlannedSectionPreview from '@coding-club/scrapbook-ui/PlannedSectionPreview';
import EventsBooks from '../../components/EventsBooks';
import {getAllEvents,isClubSectionOn} from '../../lib/sections';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Events', description: 'Workshops, talks and hackathons run by SSN Coding Club.' };
export default function Page(){if(!isClubSectionOn("events"))notFound();const events=getAllEvents();return events.length?<EventsBooks events={events}/>:<PlannedSectionPreview type="events" label="SSN Coding Club"/>;}
