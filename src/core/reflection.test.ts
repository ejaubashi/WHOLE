import { describe, expect, it } from 'vitest';
import { CENTRE_Y, STUDIES } from './film';
import { Reflection, reflectionFrame } from './reflection';
import { neighbour, POUR_SECONDS, SUN_START, type StudioSettings } from './studio';

const settings: StudioSettings = { study: STUDIES[0], word: '', frozen: false, angle: SUN_START, replay: 0, cue: null };

function settle(sequence: Reflection) {
  for (let i = 0; i < 21; i++) sequence.advance(.1);
}

describe('impossible reflections', () => {
  it.each([[390, 844], [900, 600], [1440, 900], [844, 390], [320, 568]])(
    'keeps the pool and hit area below the artwork at %i × %i', (width, height) => {
      const area = reflectionFrame(width, height);
      expect(area.width).toBeLessThan(width);
      expect(area.height).toBeGreaterThanOrEqual(44);
      expect(area.centre - area.height / 2).toBeGreaterThan(height * CENTRE_Y);
      expect(area.centre + area.height / 2).toBeLessThan(height - 54);
      expect(area.travel).toBeLessThan(area.centre);
    });

  it('only accepts a gesture once the floor is visible', () => {
    const sequence = new Reflection(settings);
    expect(sequence.begin()).toBe(false);
    settle(sequence);
    expect(sequence.visibility).toBe(1);
    expect(sequence.begin()).toBe(true);
    expect(sequence.begin()).toBe(false);
    sequence.pull(.18);
    sequence.advance(.1);
    expect(sequence.progress).toBe(.18);
    expect(sequence.next.lookX).toBeGreaterThan(0);
    expect(sequence.release()).toBeNull();
    settle(sequence);
    expect(sequence.next.lookX).toBe(0);
    expect(sequence.progress).toBe(0);
    expect(sequence.phase).toBe('idle');
    expect(sequence.current.study).toBe(STUDIES[0]);
  });

  it('can reverse a nearly completed lift and cancel without changing the route', () => {
    const sequence = new Reflection(settings);
    settle(sequence);
    sequence.begin();
    sequence.pull(2);
    expect(sequence.progress).toBeLessThan(1);
    sequence.pull(-1);
    expect(sequence.progress).toBe(0);
    sequence.pull(.9);
    sequence.cancel();
    expect(sequence.release(true)).toBeNull();
    settle(sequence);
    expect(sequence.current.study).toBe(STUDIES[0]);
    expect(sequence.available).toBe(true);
  });

  it('promotes the reflected pose once the URL changes and wraps all eight pieces', () => {
    const sequence = new Reflection(settings);
    settle(sequence);
    for (const study of STUDIES) {
      expect(sequence.current.study).toBe(study);
      const pose = sequence.next;
      const next = neighbour(study, 1);
      expect(pose.study).toBe(next);
      expect(sequence.begin()).toBe(true);
      sequence.pull(.43);
      expect(sequence.release()).toBe(next);
      sequence.advance(.16);
      expect(sequence.progress).toBe(.43);
      expect(sequence.release()).toBeNull();
      sequence.configure({ ...settings, study: next });
      expect(sequence.phase).toBe('lifting');
      settle(sequence);
      expect(sequence.current).toBe(pose);
      expect(sequence.current.seconds).toBeGreaterThan(POUR_SECONDS);
      expect(sequence.current.settings.frozen).toBe(false);
      expect(sequence.current.dive ?? sequence.current.rise).toBeNull();
    }
    expect(sequence.current.study).toBe(STUDIES[0]);
  });

  it('keeps the explicit Dive and Rise links and the film in control of their own waterlines', () => {
    for (const study of [STUDIES[5], STUDIES[6]]) {
      const sequence = new Reflection({ ...settings, study });
      settle(sequence);
      sequence.configure({ ...settings, study: neighbour(study, 1) });
      expect(sequence.current.dive ?? sequence.current.rise).not.toBeNull();
      expect(sequence.visibility).toBe(0);
    }
    const sequence = new Reflection(settings);
    settle(sequence);
    sequence.begin();
    sequence.pull(.3);
    sequence.configure({ ...settings, cue: { from: 30 } });
    expect(sequence.available).toBe(false);
    expect(sequence.progress).toBe(0);
    expect(sequence.current.shot?.study).toBe(STUDIES[3]);
  });

  it('retargets a quick selection and clears a lift on freeze, replay and history navigation', () => {
    const sequence = new Reflection(settings);
    settle(sequence);
    sequence.configure({ ...settings, study: STUDIES[3] });
    sequence.advance(.1);
    expect(sequence.progress).toBeGreaterThan(0);
    sequence.configure({ ...settings, study: STUDIES[2] });
    expect(sequence.next.study).toBe(STUDIES[2]);
    sequence.configure(settings);
    expect(sequence.progress).toBe(0);
    expect(sequence.current.study).toBe(settings.study);
    sequence.begin();
    expect(sequence.release(true)).toBe(STUDIES[1]);
    sequence.configure({ ...settings, study: STUDIES[1] });
    sequence.configure({ ...settings, study: STUDIES[1], frozen: true });
    expect(sequence.current.study).toBe(STUDIES[1]);
    expect(sequence.phase).toBe('idle');
    const replay = { ...settings, replay: 1 };
    sequence.configure(replay);
    expect(sequence.current.seconds).toBe(0);
    settle(sequence);
    sequence.configure({ ...replay, study: STUDIES[1] });
    settle(sequence);
    expect(sequence.current.seconds).toBeGreaterThan(POUR_SECONDS);
  });

  it('keeps reduced motion still and never puts personal lettering on the floor', () => {
    const frozen = { ...settings, word: 'Pearl', frozen: true };
    const sequence = new Reflection(frozen);
    settle(sequence);
    expect(sequence.next.word).toBe('');
    expect(sequence.current.seconds).toBe(POUR_SECONDS);
    sequence.begin();
    sequence.pull(.8);
    expect(sequence.progress).toBe(0);
    expect(sequence.release(true)).toBe(STUDIES[1]);
    sequence.configure({ ...frozen, study: STUDIES[1] });
    expect(sequence.current.study).toBe(STUDIES[1]);
    expect(sequence.current.passage).toBe(0);
    expect(sequence.visibility).toBe(1);
  });
});
