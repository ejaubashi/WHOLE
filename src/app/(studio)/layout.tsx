import '@fontsource/bodoni-moda/latin-500.css';
import '@fontsource-variable/manrope';
import type { ReactNode } from 'react';
import { Studio } from '@/studio/Studio';
import './studio.css';
import './gallery.css';
import './film.css';

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <Studio>{children}</Studio>;
}
