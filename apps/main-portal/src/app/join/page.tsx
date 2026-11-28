import {redirect} from 'next/navigation';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Join', description: 'Join SSN Coding Club and start building.' };
export default function JoinPage(){redirect('/#section-join')}
