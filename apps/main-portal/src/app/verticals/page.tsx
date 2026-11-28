import {redirect} from 'next/navigation';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Verticals', description: 'The technical engineering wings of SSN Coding Club.' };
export default function Page(){redirect('/#section-verticals')}
