import JoinUs from '../../components/JoinUs';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Join', description: 'Join SSN Coding Club and start building. Find the community channels where our members hang out.', alternates: { canonical: '/join' } };
export default function JoinPage(){return <main id="section-join" className="ssn-scroll-panel"><JoinUs/></main>}
