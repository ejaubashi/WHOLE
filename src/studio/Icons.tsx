import { MARK } from '@/core/mark';

export function Mark() {
  return (
    <svg aria-hidden="true" width="42" height="42" viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="1.55">
      {MARK.angles.map(angle => (
        <ellipse key={angle} cx="22" cy="22" rx={MARK.rx} ry={MARK.ry} transform={`rotate(${angle} 22 22)`} />
      ))}
    </svg>
  );
}

const icons = {
  check: <path d="m4 12 5 5L20 6" strokeWidth="2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.5" strokeWidth="2" /></>,
  pair: <><circle cx="8.5" cy="12" r="6.5" /><circle cx="15.5" cy="12" r="6.5" /></>,
  scenes: <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" />,
  expand: <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6" />,
  shrink: <path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4" />,
  diagonal: <path d="M5 19 19 5M6 5h13v13" />,
  next: <path d="M3 12h17m-7-7 7 7-7 7" />,
  prev: <path d="M21 12H4m7-7-7 7 7 7" />,
  pause: <path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none" />,
  play: <path d="M6 4.5a1 1 0 0 1 1.5-.85l13 7.5a1 1 0 0 1 0 1.7l-13 7.5a1 1 0 0 1-1.5-.85z" fill="currentColor" stroke="none" />,
  sun: <><circle cx="12" cy="12" r="4.25" /><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.2 2.2m11.2 11.2 2.2 2.2M4.2 19.8l2.2-2.2M17.6 6.4l2.2-2.2" /></>,
  replay: <path d="M3.3 10a8.6 8.6 0 1 1 1.2 7M3.3 4v6h6" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  drag: <path d="M8 12V5a1.6 1.6 0 0 1 3.2 0v6-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v6.6A7.4 7.4 0 0 1 13.4 22h-.7c-3.1 0-5.3-1.6-7-4.1l-3.4-5.1c-1.1-1.7.9-3.4 2.4-2.1L8 14z" />,
};

export function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>
  );
}
