import { CENTRE_Y, smooth, type Study } from './film';
import { framing, neighbour, poolGeometry, POUR_SECONDS, StudioMotion, type StudioSettings } from './studio';

// Both the shader and the accessible drag target use the camera's world units.
// Tall screens have a little more room for the reflected silhouette.
export function reflectionFrame(width: number, height: number) {
  const { spanX, spanY } = framing(width, height);
  const scale = height / spanY;
  const { floor, compression } = poolGeometry(width, height);
  return {
    spanX, spanY, floor, compression,
    centre: height * CENTRE_Y + floor * scale,
    width: scale * 1.53,
    height: Math.max(44, scale * compression * 1.86),
    travel: scale * floor * .91,
  };
}

const LIFT_SECONDS = 1.38;
const COMMIT = .36;
type Phase = 'idle' | 'held' | 'returning' | 'pending' | 'lifting';

function preview(settings: StudioSettings, study: Study) {
  return new StudioMotion({ ...settings, study, frozen: true, word: '', cue: null });
}

// The reflected study has its own clock and pose. Promote that exact pose on
// landing, so neither the simulation nor the opening pour needs to restart.
export class Reflection {
  current: StudioMotion;
  next: StudioMotion;
  progress = 0;
  phase: Phase = 'idle';
  private fade = 1;

  constructor(private settings: StudioSettings) {
    this.current = new StudioMotion(settings);
    this.next = preview(settings, neighbour(settings.study, 1));
  }

  get visibility() {
    const m = this.current;
    if (m.settings.cue || m.dive || m.rise || m.passage || m.study !== m.settings.study) return 0;
    return smooth(1.38, POUR_SECONDS, m.seconds) * smooth(0, 1, this.fade);
  }

  get available() {
    return this.visibility > .5 && (this.phase === 'idle' || this.phase === 'held' || this.phase === 'returning');
  }

  begin() {
    if (!this.available || this.phase === 'held') return false;
    this.current.touch(0, 0, false);
    this.phase = 'held';
    return true;
  }

  pull(fraction: number) {
    if (this.phase === 'held' && !this.settings.frozen) {
      this.progress = Math.max(0, Math.min(.95, fraction));
    }
  }

  release(tap = false) {
    if (this.phase !== 'held') return null;
    if (tap || this.progress >= COMMIT) {
      // Hold the pose until the router has adopted the new URL.
      this.phase = 'pending';
      return this.next.study;
    }
    this.cancel();
    return null;
  }

  cancel() {
    if (this.phase === 'held') this.phase = this.progress ? 'returning' : 'idle';
  }

  configure(settings: StudioSettings) {
    const previous = this.settings;
    const { study, frozen, cue, replay } = settings;
    this.settings = settings;
    const from = this.current.study;
    const special = (from.word === 'Storm' && study.word === 'Abyss') ||
      (from.word === 'Abyss' && study.word === 'Aurora');
    const manual = (this.phase === 'pending' || this.phase === 'lifting') && study === this.next.study;
    const reset = frozen || !!cue || !!previous.cue || replay !== previous.replay;
    if (!reset && study !== from && this.visibility > 0 && (!special || manual)) {
      if (this.next.study !== study) {
        this.progress = 0;
        this.next = preview(settings, study);
      }
      this.current.touch(0, 0, false);
      this.phase = 'lifting';
      return;
    }
    if (reset || previous.study !== study) {
      this.phase = 'idle';
      this.progress = 0;
      this.fade = 1;
    }
    this.current.configure(settings);
    const following = neighbour(study, 1);
    if (this.next.study !== following || this.next.settings.angle !== settings.angle ||
        this.next.settings.replay !== replay) {
      this.next = preview(settings, following);
    }
  }

  advance(dt: number) {
    this.current.advance(this.settings.cue ? dt : Math.min(.16, dt));
    const step = Math.min(.24, dt);
    this.fade = Math.min(1, this.fade + step / .48);
    if (this.phase === 'lifting') this.progress = Math.min(1, this.progress + step / LIFT_SECONDS);
    if (this.phase === 'returning') {
      this.progress = Math.max(0, this.progress - step / .48);
      if (!this.progress) this.phase = 'idle';
    }
    const p = this.progress;
    // The incoming rotation follows the hand in both directions.
    const arc = Math.sin(p * Math.PI);
    const pose = this.next;
    pose.seconds = pose.study.word === 'Storm' ? 4.65 + p : POUR_SECONDS + p * 1.65;
    pose.lookX = arc * 1.52;
    pose.lookY = -.94 * arc;
    pose.opening = arc * .42;
    pose.tilt = -.29 + arc * .62;
    pose.sunOffset = -.54 * arc;
    if (p === 1) {
      this.current = pose;
      this.current.configure(this.settings);
      this.next = preview(this.settings, neighbour(pose.study, 1));
      this.progress = this.fade = 0;
      this.phase = 'idle';
    }
  }
}
