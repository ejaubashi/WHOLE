export const STUDIES = [
  { path: '/gallery/', word: 'Whole', gesture: 'Hold to align the rings' },
  { path: '/light/', word: 'Light', gesture: 'Drag to move the light' },
  { path: '/touch/', word: 'Touch', gesture: 'Tap to send ripples' },
  { path: '/orbit/', word: 'Orbit', gesture: 'Drag to tilt the rings' },
  { path: '/bloom/', word: 'Bloom', gesture: 'Hold to open the petals' },
  { path: '/storm/', word: 'Storm', gesture: 'Tap to summon lightning' },
  { path: '/abyss/', word: 'Abyss', gesture: 'Drag to guide the current' },
  { path: '/aurora/', word: 'Aurora', gesture: 'Drag to paint the sky' },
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

export const DIVE_LEAD = 2.25;
export const DIVE_END = 2.4;
export const DIVE_TIME = STUDIES.findIndex(study => study.word === 'Abyss') * SHOT_SECONDS;

// t = 0 is contact with the lake. Track the falling drop in the same
// coordinates used to reflect the sky, then lift the waterline past the lens.
export function diveAt(t: number) {
  const fall = Math.max(0, Math.min(1.38, 1 + t / 1.54));
  const tracking = fall * fall * (HORIZON - CENTRE_Y);
  const magnification = 1 + 1.62 * smooth(-1.82, -0.04, t);
  const boundary = CENTRE_Y - 1.65 * t;
  const submerged = t >= 0.48;
  return {
    t, tracking, magnification, boundary, submerged,
    lake: CENTRE_Y + (HORIZON - CENTRE_Y - tracking) * magnification,
    strikeAge: t + 1.8,
    fragments: 1 - smooth(-1.38, -0.52, t),
    title: 1 - smooth(-1.88, -1.02, t) + smooth(0.65, 1.95, t),
    reveal: smooth(0.2, DIVE_END, t),
    phase: t < -0.42 ? 'fall' : submerged ? 'below' : 'surface',
  };
}

export const RISE_LEAD = 2.1;
export const RISE_END = 2.25;
export const RISE_TIME = STUDIES.findIndex(study => study.word === 'Aurora') * SHOT_SECONDS;

// The camera swims past the bell, breaks the surface, then settles above
// the lake. Both passes use this same waterline when playing or scrubbing.
export function riseAt(t: number) {
  return {
    t,
    phase: t < -0.38 ? 'ascend' : t < 0.5 ? 'surface' : 'sky',
    boundary: CENTRE_Y + 1.65 * t,
    lift: smooth(-RISE_LEAD, 0.25, t),
    title: 1 - smooth(-1.97, -1.08, t) + smooth(0.62, 1.85, t),
    unfurl: smooth(0.06, 1.96, t),
    settle: smooth(-0.25, RISE_END, t),
  };
}

// The edit is at the deepest point of the camera move. Derive the entire
// shot from the playhead so dragging backwards has the same timing.
export function filmAt(time: number) {
  const seconds = Math.min(DURATION, Math.max(0, time));
  const index = Math.min(STUDIES.length - 1, Math.floor(seconds / SHOT_SECONDS));
  const local = seconds - index * SHOT_SECONDS;
  const phase = local / SHOT_SECONDS;
  const study = STUDIES[index]!;
  const offset = seconds - DIVE_TIME;
  const dive = offset >= -DIVE_LEAD && offset <= DIVE_END ? diveAt(offset) : null;
  const ascent = seconds - RISE_TIME;
  const rise = ascent >= -RISE_LEAD && ascent <= RISE_END ? riseAt(ascent) : null;
  const crossing = dive || rise;
  const into = index > 0 && !crossing ? 1 - smooth(0, CUT_SECONDS, local) : 0;
  const out = index < STUDIES.length - 1 && !crossing ? smooth(SHOT_SECONDS - CUT_SECONDS, SHOT_SECONDS, local) : 0;
  const move = smooth(0.5, 8.5, local);
  const sweep = Math.sin(phase * Math.PI);
  // Match the angle of the incoming underwater shafts before contact.
  const lightMove = dive && offset < 0 ? move * (1 - smooth(-DIVE_LEAD, 0, offset))
    : rise && ascent < 0 ? move * (1 - smooth(-RISE_LEAD, 0, ascent)) : move;
  return {
    study, dive, rise,
    index,
    local,
    passage: into + out,
    zoom: 1 + (index % 2 === 0 ? move : 1 - move) * 0.24,
    azimuth: 70 + 135 * lightMove,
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
