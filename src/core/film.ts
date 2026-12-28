export const STUDIES = [
  { path: '/', word: 'Whole', gesture: 'Drag to sculpt' },
  { path: '/light/', word: 'Light', gesture: 'Drag to move the sun' },
  { path: '/touch/', word: 'Touch', gesture: 'Tap to send ripples' },
  { path: '/orbit/', word: 'Orbit', gesture: 'Drag to tilt the rings' },
  { path: '/bloom/', word: 'Bloom', gesture: 'Hold to open the petals' },
  { path: '/storm/', word: 'Storm', gesture: 'Tap to summon lightning' },
] as const;

export type Study = (typeof STUDIES)[number];
export const SHOT_SECONDS = 9;
export const DURATION = SHOT_SECONDS * STUDIES.length;
export const CUT_SECONDS = 0.78;
export const HORIZON = 0.665;
export const CENTRE_Y = 0.415;

export function smooth(from: number, to: number, t: number) {
  const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

// The edit is at the deepest point of the camera move. Derive the entire
// shot from the playhead so dragging backwards has the same timing.
export function filmAt(time: number) {
  const seconds = Math.min(DURATION, Math.max(0, time));
  const index = Math.min(STUDIES.length - 1, Math.floor(seconds / SHOT_SECONDS));
  const local = seconds - index * SHOT_SECONDS;
  const phase = local / SHOT_SECONDS;
  const into = index > 0 ? 1 - smooth(0, CUT_SECONDS, local) : 0;
  const out = index < STUDIES.length - 1 ? smooth(SHOT_SECONDS - CUT_SECONDS, SHOT_SECONDS, local) : 0;
  const move = smooth(0.5, 8.5, local);
  const sweep = Math.sin(phase * Math.PI);
  return {
    study: STUDIES[index]!,
    index,
    local,
    passage: into + out,
    zoom: 1 + (index % 2 === 0 ? move : 1 - move) * 0.24,
    azimuth: 70 + 135 * move,
    pan: Math.sin(phase * Math.PI * 2) * 0.065,
    tilt: 0.6 - 1.2 * move,
    bloom: smooth(0.9, 6, local),
    pulse: sweep * sweep,
    complete: seconds === DURATION,
  };
}

export function timecode(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
