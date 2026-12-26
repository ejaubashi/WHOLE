import type { Metadata } from 'next';
import { Lab } from '@/lab/Lab';

export const metadata: Metadata = {
  title: 'WHOLE lab',
  robots: { index: false, follow: false },
};

export default function LabPage() {
  return <Lab />;
}
