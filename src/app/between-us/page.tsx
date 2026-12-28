import '@fontsource/bodoni-moda/latin-500.css';
import '@fontsource-variable/manrope';
import type { Metadata } from 'next';
import { BetweenUs } from '@/between/BetweenUs';
import './between.css';

export const metadata: Metadata = {
  title: 'Between Us — WHOLE',
  description: 'Leave a word and a stroke. Invite someone to reply and turn both gestures into one sculpture.',
};

export default function BetweenPage() {
  return <BetweenUs />;
}
