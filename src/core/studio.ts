import { strikeAt } from './storm';
import { CENTRE_Y, CUT_SECONDS, DURATION, filmAt, smooth, STUDIES, type Study } from './film';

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
  // A new cue seeks the film. A null cue returns control to the visitor.
  cue?: { from: number } | null;
}

// The same units are used for the orthographic lens and pointer hit testing.
export function framing(width: number, height: number, zoom = 1) {
  const scale = Math.min(width * 0.465, height * 0.355);
  // Pull the camera back on narrow screens so the title survives the move.
  const cameraScale = 1 + (zoom - 1) * Math.min(1, width / height);
  return {
    cameraScale,
    spanX: width / scale,
    spanY: height / scale,
    wordWidth: Math.min(width * (width < height ? 0.93 : 0.79), height * 1.57, width * 0.94 / cameraScale) / scale,
  };
}

export const POUR_SECONDS = 1.85;

// A falling column feeds a growing drop. Cut the column at the top, then let its
// trailing end fall into the mass. Once it lands, the surface rings down.
export function pourAt(seconds: number, spanY: number) {
  const impact = 0.42;
  const fall = Math.min(1, seconds / impact);
  const tail = Math.max(0, Math.min(1, (seconds - 1) / 0.44));
  const top = spanY * CENTRE_Y + 0.16;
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
  study: Study;
  private crossing = CUT_SECONDS;
  private impact = -Infinity;
  private stormStart = 0;
  wind = 0;
  tilt = -0.29;
  sunOffset = 0;
  opening = 0;
  private aimX = 0;
  private aimY = 0;
  lookX = 0;
  lookY = 0;
  readonly waves = Array.from({ length: 3 }, () => ({ x: 0, y: 0, start: -10 }));

  get shot() {
    return this.settings.cue ? filmAt(this.seconds) : null;
  }

  get strike() {
    if (this.shot) return strikeAt(this.shot.local - 3.2);
    const origin = Number.isFinite(this.impact) ? this.impact : this.stormStart + 1.65;
    return strikeAt((this.seconds - origin) % 7);
  }

  get passage() {
    return this.shot?.passage ?? (1 - smooth(0, CUT_SECONDS, Math.abs(this.crossing)));
  }

  get warm() { return Number(this.study.word === 'Light'); }
  get touchMode() { return Number(this.study.word === 'Touch'); }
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
    this.seconds = settings.cue?.from ?? (settings.frozen ? POUR_SECONDS : 0);
    this.study = this.shot?.study ?? settings.study;
    this.word = this.shot?.study.word ?? settings.word;
  }

  configure(next: StudioSettings) {
    const seeking = next.cue !== this.settings.cue;
    const restart = this.settings.replay !== next.replay;
    if (seeking || restart) {
      this.seconds = next.cue?.from ?? (restart ? 0 : POUR_SECONDS);
      this.shiftX = this.shiftY = this.vx = this.vy = 0;
      this.opening = this.sunOffset = 0;
      this.tilt = -0.29;
      this.crossing = CUT_SECONDS;
      this.waves.forEach(wave => { wave.start = -10; });
    }
    const change = next.study !== this.settings.study;
    if (next.frozen || seeking || restart || change) this.touch(0, 0, false);
    if (change) this.crossing = -CUT_SECONDS;
    if (change || seeking || restart) {
      this.impact = -Infinity;
      this.wind = 0;
      this.stormStart = this.seconds - (next.frozen ? POUR_SECONDS : 0);
    }
    this.settings = next;
    if (next.frozen || seeking || restart) {
      this.study = this.shot?.study ?? next.study;
      this.word = this.shot?.study.word ?? next.word;
      this.crossing = CUT_SECONDS;
      this.ink = 1;
    }
  }

  look(x: number, y: number) {
    this.aimX = x;
    this.aimY = y;
  }

  touch(x: number, y: number, active: boolean) {
    if (!active) {
      this.origin = null;
      this.pullX = this.pullY = 0;
      return;
    }
    if (!this.origin) {
      this.waves.unshift({ x, y, start: this.seconds });
      this.waves.pop();
      this.origin = { x, y };
      if (this.study.word === 'Storm' && this.seconds - this.impact >= 1.2 && this.strike.bolt < 0.2) {
        this.impact = this.seconds;
      }
    }
    if (this.study.word === 'Storm') this.wind = Math.tanh(x * 2);
    if (this.study.word === 'Orbit') this.tilt = Math.atan2(y, Math.max(0.12, Math.abs(x))) * Math.sign(x || 1);
    if (this.study.word === 'Light') this.sunOffset = Math.tanh(x * 1.6);
    this.pullX = 0.32 * Math.tanh((x - this.origin.x) * 2.4);
    this.pullY = 0.16 * Math.tanh((y - this.origin.y) * 4);
  }

  advance(dt: number) {
    const { frozen, study, word } = this.settings;
    if (frozen) return;
    if (this.settings.cue) {
      this.seconds = Math.min(DURATION, this.seconds + dt);
      this.study = filmAt(this.seconds).study;
      this.word = this.study.word;
      return;
    }
    this.seconds += dt;
    this.crossing = Math.min(CUT_SECONDS, this.crossing + dt);
    if (this.crossing >= 0 && this.study !== study) {
      this.study = study;
      if (study.word === 'Storm') this.stormStart = this.seconds;
      this.word = word;
      this.ink = 1;
    }
    const ease = 1 - Math.exp(-dt * 3);
    this.lookX += (this.aimX - this.lookX) * ease;
    this.lookY += (this.aimY - this.lookY) * ease;
    this.opening += (Number(Boolean(this.origin)) - this.opening) * (1 - Math.exp(-dt * 1.8));
    if (this.study === study) this.transitionText(word, dt);
    this.integrate(dt);
  }

  private transitionText(word: string, dt: number) {
    if (word !== this.word) {
      this.ink = Math.max(0, this.ink - dt * 7);
      if (this.ink === 0) this.word = word;
    } else {
      this.ink = Math.min(1, this.ink + dt * 5);
    }
  }

  private integrate(dt: number) {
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
