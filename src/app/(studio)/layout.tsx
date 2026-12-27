import '@fontsource/bodoni-moda/latin-500.css';
import type { ReactNode } from 'react';
import { Studio } from '@/studio/Studio';
import './studio.css';

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <Studio>{children}</Studio>;
}
