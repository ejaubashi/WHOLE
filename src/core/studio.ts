export const STUDIES = [
  { path: '/', word: 'Whole' },
  { path: '/light/', word: 'Light' },
  { path: '/touch/', word: 'Touch' },
] as const;

export type Study = (typeof STUDIES)[number];

export function studyAt(path: string) {
  return STUDIES.find((study) => study.path === path || study.path === path + '/') ?? STUDIES[0];
}

export function neighbour(study: Study, step: 1 | -1) {
  return STUDIES[(STUDIES.indexOf(study) + step + STUDIES.length) % STUDIES.length]!;
}

export const SUN_START = 125;

export interface StudioSettings {
  study: Study;
  word: string;
  frozen: boolean;
  angle: number;
  replay: number;
}

// The same units are used for the orthographic lens and pointer hit testing.
export function framing(width: number, height: number) {
  const scale = Math.min(width * 0.54, height * 0.49);
  return {
    spanX: width / scale,
    spanY: height / scale,
    wordWidth: Math.min(width * (width < height ? 0.94 : 0.84), height * 1.57) / scale,
  };
}

function smooth(from: number, to: number, t: number) {
  const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

export const POUR_SECONDS = 1.85;

// A falling column feeds a growing drop. Cut the column at the top, then let its
// trailing end fall into the mass. Once it lands, the surface rings down.
export function pourAt(seconds: number, spanY: number) {
  const impact = 0.42;
  const fall = Math.min(1, seconds / impact);
  const tail = Math.max(0, Math.min(1, (seconds - 1) / 0.44));
  const top = spanY * 0.5 + 0.25;
  const fill = smooth(impact - 0.09, 1.45, seconds);
  return {
    head: top * (1 - fall * fall),
    tail: top * (1 - tail * tail),
    stream: (1 - smooth(1.1, 1.44, seconds)) * 0.071,
    size: Math.max(0.001, Math.cbrt(fill)),
    squash: seconds >= POUR_SECONDS ? 0 : 0.13 * Math.sin((seconds - impact) * 11) * fill * (1 - smooth(1.1, POUR_SECONDS, seconds)),
    beads: smooth(1.18, POUR_SECONDS, seconds),
  };
}

export class StudioMotion {
  seconds: number;
  warm: number;
  rose: number;
  shiftX = 0;
  shiftY = 0;
  word: string;
  ink = 1;
  private origin: { x: number; y: number } | null = null;
  private pullX = 0;
  private pullY = 0;
  private vx = 0;
  private vy = 0;

  constructor(public settings: StudioSettings) {
    this.word = settings.word;
    this.seconds = settings.frozen ? POUR_SECONDS : 0;
    this.warm = Number(settings.study === STUDIES[1]);
    this.rose = Number(settings.study === STUDIES[2]);
  }

  configure(next: StudioSettings) {
    if (this.settings.replay !== next.replay) {
      this.seconds = 0;
      this.shiftX = this.shiftY = this.vx = this.vy = 0;
    }
    if (next.frozen || this.settings.replay !== next.replay) this.touch(0, 0, false);
    if (next.frozen && next.study !== this.settings.study) {
      this.warm = Number(next.study === STUDIES[1]);
      this.rose = Number(next.study === STUDIES[2]);
    }
    if (next.frozen) {
      this.word = next.word;
      this.ink = 1;
    }
    this.settings = next;
  }

  touch(x: number, y: number, active: boolean) {
    if (!active) {
      this.origin = null;
      this.pullX = this.pullY = 0;
      return;
    }
    this.origin ??= { x, y };
    this.pullX = 0.32 * Math.tanh((x - this.origin.x) * 2.4);
    this.pullY = 0.16 * Math.tanh((y - this.origin.y) * 4);
  }

  advance(dt: number) {
    const { frozen, study, word } = this.settings;
    if (frozen) return;
    const blend = 1 - Math.exp(-dt * 4);
    this.warm += (Number(study === STUDIES[1]) - this.warm) * blend;
    this.rose += (Number(study === STUDIES[2]) - this.rose) * blend;
    if (word !== this.word) {
      this.ink = Math.max(0, this.ink - dt * 7);
      if (this.ink === 0) this.word = word;
    } else {
      this.ink = Math.min(1, this.ink + dt * 5);
    }
    this.seconds += dt;

    // Integrate the tether in short steps even on a throttled display.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const stiffness = this.origin ? 180 : 50;
    const drag = this.origin ? 20 : 6;
    for (let i = 0; i < steps; i++) {
      this.vx += ((this.pullX - this.shiftX) * stiffness - this.vx * drag) * h;
      this.vy += ((this.pullY - this.shiftY) * stiffness - this.vy * drag) * h;
      this.shiftX += this.vx * h;
      this.shiftY += this.vy * h;
    }
  }
}
