import People from '../../components/People';
import {getPeopleTeams} from '../../lib/sections';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'People', description: 'The people behind SSN Coding Club, by vertical.' };

export default function Page(){const teams=getPeopleTeams();return teams.length?<People teams={teams}/>:<main className="community-extra section-empty-panel"><header className="extra-heading"><h2><em>//</em> PEOPLE</h2></header><div className="extra-empty" role="status"><p className="extra-handwritten">The team will be listed here soon.</p></div></main>;}
