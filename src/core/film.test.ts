import { describe, expect, it } from 'vitest';
import { CUT_SECONDS, DURATION, filmAt, SHOT_SECONDS, STUDIES, timecode } from './film';
import { POUR_SECONDS, StudioMotion, SUN_START } from './studio';

const settings = { study: STUDIES[2], word: 'Rain', frozen: false, angle: SUN_START, replay: 0 };

describe('film', () => {
  it('starts on Whole, hides each cut at the peak of the move and finishes on Storm', () => {
    expect(filmAt(-1)).toMatchObject({ study: STUDIES[0], local: 0, passage: 0 });
    for (let i = 1; i < STUDIES.length; i++) {
      const cut = SHOT_SECONDS * i;
      expect(filmAt(cut - 0.001).study).toBe(STUDIES[i - 1]);
      expect(filmAt(cut - 0.001).passage).toBeCloseTo(1);
      expect(filmAt(cut)).toMatchObject({ study: STUDIES[i], local: 0, passage: 1 });
      expect(filmAt(cut + CUT_SECONDS).passage).toBeCloseTo(0);
    }
    expect(filmAt(DURATION + 5)).toMatchObject({ study: STUDIES.at(-1), passage: 0, complete: true, bloom: 1 });
    expect(timecode(DURATION)).toBe('0:54');
    expect(timecode(6.99)).toBe('0:06');
  });

  it('pauses, seeks backwards, finishes and restores the manual scene and custom lettering', () => {
    const m = new StudioMotion(settings);
    const film = { ...settings, cue: { from: 0 } };
    m.configure(film);
    expect(m.word).toBe('Whole');
    m.advance(31);
    expect(m.word).toBe('Orbit');
    m.configure({ ...film, frozen: true });
    m.advance(6);
    expect(m.seconds).toBe(31);
    const seek = { ...film, cue: { from: 11 } };
    m.configure({ ...seek, frozen: true });
    expect(m.word).toBe('Light');
    m.configure(seek);
    m.advance(4);
    expect(m.seconds).toBe(15);
    m.advance(100);
    expect(m.seconds).toBe(DURATION);
    expect(m.word).toBe('Storm');
    m.configure({ ...settings, frozen: true });
    expect(m.shot).toBeNull();
    expect(m.study).toBe(settings.study);
    expect(m.word).toBe('Rain');
    expect(m.seconds).toBe(POUR_SECONDS);
  });
});

describe('interactive scenes', () => {
  it('cuts once into the most recent destination even with quick navigation', () => {
    const m = new StudioMotion(settings);
    m.configure({ ...settings, study: STUDIES[1], word: 'Light' });
    m.advance(0.3);
    expect(m.study).toBe(STUDIES[2]);
    m.configure({ ...settings, study: STUDIES[3], word: 'Orbit' });
    m.advance(CUT_SECONDS);
    expect(m.passage).toBe(1);
    expect(m.study).toBe(STUDIES[3]);
    m.advance(CUT_SECONDS);
    expect(m.passage).toBe(0);
  });

  it('moves the sun, tilts the rings and opens the petals on a sustained press', () => {
    const m = new StudioMotion({ ...settings, study: STUDIES[1] });
    m.touch(0.6, 0, true);
    expect(m.sunOffset).toBeGreaterThan(0.5);
    m.configure({ ...settings, study: STUDIES[3] });
    m.advance(2);
    m.touch(0.6, 0.6, true);
    expect(m.tilt).toBeCloseTo(Math.PI / 4);
    m.configure({ ...settings, study: STUDIES[4] });
    m.advance(2);
    m.touch(0, 0, true);
    m.advance(2);
    expect(m.opening).toBeGreaterThan(0.95);
    m.touch(0, 0, false);
    m.advance(2);
    expect(m.opening).toBeLessThan(0.05);
  });

  it('tracks the last three taps independently without a new ripple on each move', () => {
    const m = new StudioMotion(settings);
    for (let tap = 0; tap < 4; tap++) {
      m.touch(tap, -0.5, true);
      m.touch(tap + 1, 0, true);
      m.touch(0, 0, false);
      m.advance(0.25);
    }
    expect(m.waves.map(({ x }) => x)).toEqual([3, 2, 1]);
    expect(m.waves.map(({ start }) => start)).toEqual([0.75, 0.5, 0.25]);
  });
});
