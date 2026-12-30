'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Openings } from '@/core/aperture';
import { start } from './player';

export function Ninth({ profiles, children }: { profiles: Openings; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => start(ref.current!, profiles), [profiles]);
  return (
    <div id="ninth" ref={ref}>
      {children}
    </div>
  );
}
