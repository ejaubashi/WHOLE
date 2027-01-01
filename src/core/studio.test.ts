import { describe, expect, it } from 'vitest';
import { framing, neighbour, pourAt, POUR_SECONDS, studyAt, StudioMotion, SUN_START } from './studio';
import { CENTRE_Y, STUDIES } from './film';

const initial = { study: STUDIES[0], word: 'Whole', frozen: false, angle: SUN_START, replay: 0 };

describe('studio', () => {
  it('wraps in both directions and identifies deep links', () => {
    expect(studyAt('/light')).toBe(STUDIES[1]);
    expect(neighbour(studyAt('/aurora/'), 1)).toBe(STUDIES[0]);
    expect(neighbour(studyAt('/gallery/'), -1)).toBe(STUDIES.at(-1));
  });

  it('aligns the opening sculpture on a stationary hold and eases back on release', () => {
    const motion = new StudioMotion(initial);
    motion.advance(POUR_SECONDS);
    motion.touch(.3, -.1, true);
    motion.advance(.25);
    expect(motion.opening).toBeGreaterThan(0);
    expect(motion.opening).toBeLessThan(.5);
    motion.advance(2.5);
    expect(motion.opening).toBeGreaterThan(.99);
    expect(motion.shiftX).toBe(0);
    expect(motion.shiftY).toBe(0);
    motion.touch(0, 0, false);
    motion.advance(2.75);
    expect(motion.opening).toBeLessThan(.01);
  });

  it('keeps the gallery clear of the header without shrinking portrait views or film shots', () => {
    const { spanY } = framing(900, 600);
    expect((CENTRE_Y - .91 / spanY) * 600).toBeGreaterThan(76);
    expect(framing(900, 600, 1).spanY).toBeCloseTo(1 / .355);
    expect(framing(390, 844).spanX).toBeCloseTo(1 / .465);
  });

  it.each([[390, 844], [1920, 1080], [844, 390]])('frames the pour at %i × %i', (width, height) => {
    const { spanX, spanY, wordWidth } = framing(width, height);
    expect(wordWidth).toBeLessThan(spanX);
    const pushed = framing(width, height, 1.24);
    expect(pushed.wordWidth * pushed.cameraScale).toBeLessThan(pushed.spanX);
    expect(pourAt(0, spanY).head).toBeGreaterThan(spanY * CENTRE_Y);
    expect(pourAt(0.6, spanY).head).toBe(0);
    expect(pourAt(0.6, spanY).tail).toBeGreaterThan(spanY * CENTRE_Y);
    expect(pourAt(POUR_SECONDS, spanY)).toMatchObject({ stream: 0, size: 1, squash: 0, beads: 1 });
  });

  it('keeps time across studies and stops the entire gesture during freeze', () => {
    const m = new StudioMotion(initial);
    m.touch(0, 0, true);
    m.touch(1, 0, true);
    m.advance(0.1);
    const x = m.shiftX;
    expect(x).toBeGreaterThan(0);
    m.configure({ ...initial, frozen: true, study: STUDIES[1] });
    m.advance(1);
    expect(m.seconds).toBe(0.1);
    expect(m.shiftX).toBe(x);
    expect(m.warm).toBe(1);
    m.configure(initial);
    m.advance(3);
    expect(m.shiftX).toBeCloseTo(0, 3);
    expect(m.seconds).toBeCloseTo(3.1);
    m.configure({ ...initial, replay: 1 });
    expect(m.seconds).toBe(0);
  });

  it('respects hidden lettering throughout a crossing replay and restores it after the film', () => {
    const hidden = { ...initial, study: studyAt('/aurora/'), word: '', replay: 1 };
    const motion = new StudioMotion(initial);
    motion.configure(hidden);
    expect(motion.study.word).toBe('Abyss');
    expect(motion.word).toBe('');
    motion.advance(4.5);
    expect(motion.study.word).toBe('Aurora');
    expect(motion.word).toBe('');
    motion.configure({ ...hidden, cue: { from: 0 } });
    expect(motion.word).toBe('Whole');
    motion.configure(hidden);
    expect(motion.word).toBe('');
  });

  it('changes type only while the ink is clear and updates a paused study immediately', () => {
    const m = new StudioMotion(initial);
    m.configure({ ...initial, word: 'Glow' });
    m.advance(0.1);
    expect(m.word).toBe('Whole');
    m.advance(0.1);
    expect(m.ink).toBe(0);
    expect(m.word).toBe('Glow');
    m.advance(0.2);
    expect(m.ink).toBe(1);
    m.configure({ ...initial, frozen: true });
    expect(m.word).toBe('Whole');
    expect(m.ink).toBe(1);
  });

  it('keeps the requested word legible when frozen during a transition', () => {
    const m = new StudioMotion(initial);
    m.configure({ ...initial, word: 'Glow' });
    m.advance(0.15);
    m.configure({ ...initial, word: 'Glow', frozen: true });
    expect(m.word).toBe('Glow');
    expect(m.ink).toBe(1);
  });

  it('starts on the settled composition in still mode', () => {
    const m = new StudioMotion({ ...initial, frozen: true });
    m.advance(2);
    expect(m.seconds).toBe(POUR_SECONDS);
  });
});
