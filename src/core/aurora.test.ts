import { describe, expect, it } from 'vitest';
import { CENTRE_Y, RISE_END, RISE_LEAD, RISE_TIME, filmAt } from './film';
import { SPARKS, Starlight } from './starlight';
import { StudioMotion, SUN_START, studyAt } from './studio';

const abyss = { study: studyAt('/abyss/'), word: 'Abyss', angle: SUN_START, frozen: false, replay: 0 };
const aurora = { ...abyss, study: studyAt('/aurora/'), word: 'Iris' };

describe('Aurora', () => {
  it('crosses at 1:03 with a continuous waterline, camera, light and no visible lettering', () => {
    expect(RISE_TIME).toBe(63);
    const before = filmAt(RISE_TIME - 0.001);
    const after = filmAt(RISE_TIME);
    expect(before.study).toBe(abyss.study);
    expect(after.study).toBe(aurora.study);
    expect(before.azimuth).toBeCloseTo(after.azimuth);
    expect(before.zoom).toBeCloseTo(after.zoom);
    expect(before.rise?.boundary).toBeLessThan(CENTRE_Y);
    expect(after.rise).toMatchObject({ boundary: CENTRE_Y, title: 0, phase: 'surface' });
    expect(filmAt(RISE_TIME + 1).rise?.phase).toBe('sky');
    expect(filmAt(RISE_TIME + RISE_END + 0.01).rise).toBeNull();
  });

  it('freezes and resumes during the ascent and replays on the same clock', () => {
    const m = new StudioMotion(abyss);
    m.advance(4);
    m.configure(aurora);
    m.advance(RISE_LEAD / 2);
    const held = m.rise;
    expect(held?.phase).toBe('ascend');
    m.configure({ ...aurora, frozen: true });
    m.advance(10);
    expect(m.rise).toEqual(held);
    expect(m.study).toBe(abyss.study);
    m.configure(aurora);
    m.advance(RISE_LEAD / 2);
    expect(m.rise?.phase).toBe('surface');
    expect(m.passage).toBe(0);
    expect(m.word).toBe('Iris');
    m.advance(RISE_END);
    expect(m.rise).toBeNull();
    m.configure({ ...aurora, replay: 1 });
    expect(m.study).toBe(abyss.study);
    expect(m.rise?.phase).toBe('ascend');
    m.advance(RISE_LEAD + 0.75);
    expect(m.rise?.phase).toBe('sky');
    expect(m.word).toBe('Iris');
  });

  it('lets a seek cancel manual ascent and scrub back into the dive', () => {
    const m = new StudioMotion(abyss);
    m.configure(aurora);
    m.advance(0.7);
    m.configure({ ...aurora, cue: { from: 63.1 }, frozen: true });
    expect(m.rise).toEqual(filmAt(63.1).rise);
    expect(m.dive).toBeNull();
    m.configure({ ...aurora, cue: { from: 54.1 }, frozen: true });
    expect(m.dive?.phase).toBe('surface');
    expect(m.rise).toBeNull();
    m.configure(aurora);
    expect(m.rise).toBeNull();
    expect(m.word).toBe('Iris');
  });

  it('skips the rise in still mode, responds to arrow positions and clears a stroke on replay', () => {
    const m = new StudioMotion({ ...abyss, frozen: true });
    m.configure({ ...aurora, frozen: true });
    expect(m.study).toBe(aurora.study);
    expect(m.rise).toBeNull();
    m.configure(aurora);
    m.touch(-0.24, 0, true);
    m.advance(0.2);
    expect(m.shiftX).toBeLessThan(-0.1);
    expect(m.stars.sparks.some(s => s.born > 0)).toBe(true);
    m.configure({ ...aurora, replay: 1 });
    expect(m.stars.sparks.every(s => s.born === -Infinity)).toBe(true);
  });

  it('resamples swipes, keeps strokes separate and bounds the number of stars', () => {
    const brush = new Starlight();
    brush.trace(-0.5, 0, 0);
    brush.trace(0.5, 0, 1);
    const segment = brush.sparks.filter(s => s.born >= 0);
    expect(segment.length).toBeGreaterThan(20);
    expect(segment.at(-1)).toMatchObject({ x: 0.5, born: 1 });
    brush.release();
    brush.trace(-0.9, 0.5, 1.1);
    expect(brush.sparks.filter(s => s.born > 1)).toHaveLength(1);
    for (let i = 0; i < 180; i++) brush.trace(Math.cos(i), 0.5, 2 + i / 30);
    expect(brush.sparks).toHaveLength(SPARKS);
    expect(brush.sparks.every(s => s.born >= 2)).toBe(true);
  });
});
