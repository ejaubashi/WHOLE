import { describe, expect, it } from 'vitest';
import { CENTRE_Y, CUT_SECONDS, DIVE_END, DIVE_LEAD, DIVE_TIME, DURATION, RISE_TIME, filmAt, SHOT_SECONDS, STUDIES, timecode } from './film';
import { POUR_SECONDS, StudioMotion, SUN_START } from './studio';

const settings = { study: STUDIES[2], word: 'Rain', frozen: false, angle: SUN_START, replay: 0 };

describe('film', () => {
  it('starts on Whole, hides each cut at the peak of the move and finishes on Aurora', () => {
    expect(filmAt(-1)).toMatchObject({ study: STUDIES[0], local: 0, passage: 0 });
    for (let i = 1; i < STUDIES.length; i++) {
      const cut = SHOT_SECONDS * i;
      expect(filmAt(cut - 0.001).study).toBe(STUDIES[i - 1]);
      const passage = cut === DIVE_TIME || cut === RISE_TIME ? 0 : 1;
      expect(filmAt(cut - 0.001).passage).toBeCloseTo(passage);
      expect(filmAt(cut)).toMatchObject({ study: STUDIES[i], local: 0, passage });
      expect(filmAt(cut + CUT_SECONDS).passage).toBeCloseTo(0);
    }
    expect(filmAt(DURATION + 5)).toMatchObject({ study: STUDIES.at(-1), passage: 0, complete: true, bloom: 1 });
    expect(timecode(DURATION)).toBe('1:12');
    expect(timecode(6.99)).toBe('0:06');
  });

  it('pauses, seeks backwards, finishes and restores the manual scene and custom lettering', () => {
    const m = new StudioMotion(settings);
    const film = { ...settings, cue: { from: 0 } };
    m.configure(film);
    expect(m.study.word).toBe('Whole');
    expect(m.word).toBe('');
    m.advance(31);
    expect(m.study.word).toBe('Orbit');
    expect(m.word).toBe('');
    m.configure({ ...film, frozen: true });
    m.advance(6);
    expect(m.seconds).toBe(31);
    const seek = { ...film, cue: { from: 11 } };
    m.configure({ ...seek, frozen: true });
    expect(m.study.word).toBe('Light');
    expect(m.word).toBe('');
    m.configure(seek);
    m.advance(4);
    expect(m.seconds).toBe(15);
    m.advance(100);
    expect(m.seconds).toBe(DURATION);
    expect(m.study.word).toBe('Aurora');
    expect(m.word).toBe('');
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

describe('the dive', () => {
  const storm = { ...settings, study: STUDIES[5], word: 'Storm' };
  const abyss = { ...settings, study: STUDIES[6], word: 'Deep' };

  it('aligns the descending drop, lake and waterline at the chapter change', () => {
    expect(filmAt(DIVE_TIME - DIVE_LEAD - 0.01).dive).toBeNull();
    expect(filmAt(DIVE_TIME - 1.8).dive?.strikeAge).toBeCloseTo(0);
    expect(filmAt(DIVE_TIME - 1).dive?.lake).toBeGreaterThan(CENTRE_Y);
    expect(filmAt(DIVE_TIME - 0.001).azimuth).toBeCloseTo(filmAt(DIVE_TIME).azimuth);
    expect(filmAt(DIVE_TIME).dive).toMatchObject({
      lake: CENTRE_Y, boundary: CENTRE_Y, title: 0, fragments: 0, phase: 'surface',
    });
    expect(filmAt(DIVE_TIME + 1).dive).toMatchObject({ submerged: true, phase: 'below' });
    expect(filmAt(DIVE_TIME + DIVE_END + 0.01).dive).toBeNull();
  });

  it('freezes during freefall, crosses once and replays with the custom word', () => {
    const m = new StudioMotion(storm);
    m.advance(5);
    m.configure(abyss);
    m.advance(0.65);
    const held = m.dive;
    expect(held?.phase).toBe('fall');
    m.configure({ ...abyss, frozen: true });
    m.advance(5);
    expect(m.dive).toEqual(held);
    expect(m.study).toBe(storm.study);
    m.configure(abyss);
    m.advance(DIVE_LEAD - 0.65);
    expect(m.passage).toBe(0);
    expect(m.dive?.phase).toBe('surface');
    expect(m.word).toBe('Deep');
    m.advance(DIVE_END);
    expect(m.dive).toBeNull();
    m.configure({ ...abyss, replay: 1 });
    expect(m.study).toBe(storm.study);
    expect(m.dive?.phase).toBe('fall');
    m.advance(DIVE_LEAD + 1);
    expect(m.dive?.phase).toBe('below');
    expect(m.word).toBe('Deep');
  });

  it('preserves the position of airborne glass when Dive interrupts a strike', () => {
    const m = new StudioMotion(storm);
    m.advance(2.2);
    const inFlight = m.strike;
    expect(inFlight.flight).toBeGreaterThan(0.6);
    m.configure(abyss);
    expect(m.strike.flight).toBeCloseTo(inFlight.flight);
    expect(m.strike.fall).toBeCloseTo(inFlight.fall);
    m.advance(4.5);
    expect(m.study).toBe(abyss.study);
  });

  it('skips the dive in still mode and accepts directional input after resuming', () => {
    const m = new StudioMotion({ ...storm, frozen: true });
    m.configure({ ...abyss, frozen: true });
    expect(m.dive).toBeNull();
    expect(m.study).toBe(abyss.study);
    m.configure(abyss);
    m.touch(0.24, 0, true);
    m.advance(0.15);
    expect(m.shiftX).toBeGreaterThan(0.1);
    m.touch(0, 0, false);
    m.advance(4);
    expect(m.shiftX).toBeCloseTo(0, 4);
  });
});
