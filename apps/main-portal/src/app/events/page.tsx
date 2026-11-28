import EventsBooks from '../../components/EventsBooks';
import {getAllEvents} from '../../lib/sections';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Events', description: 'Workshops, talks and hackathons run by SSN Coding Club.' };
export default function Page(){const events=getAllEvents();return events.length?<EventsBooks events={events}/>:<main className="community-extra section-empty-panel"><header className="extra-heading"><h2><em>//</em> EVENTS</h2></header><div className="extra-empty" role="status"><p className="extra-handwritten">No events scheduled yet. Check back soon.</p></div></main>;}
