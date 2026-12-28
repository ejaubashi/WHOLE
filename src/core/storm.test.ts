import { describe, expect, it } from 'vitest';
import { strikeAt } from './storm';
import { studyAt, StudioMotion, SUN_START } from './studio';

const settings = { study: studyAt('/storm/'), word: 'Storm', angle: SUN_START, frozen: false, replay: 0 };

describe('Storm', () => {
  it('charges the clouds, fractures the shell and returns every piece to rest', () => {
    expect(strikeAt(-1).bolt).toBe(0);
    expect(strikeAt(-0.2).charge).toBeGreaterThan(0);
    expect(strikeAt(0).bolt).toBeGreaterThan(0.8);
    expect(strikeAt(0.7).flight).toBeGreaterThan(0.8);
    expect(strikeAt(3)).toEqual({ flight: 0, fall: 0, spin: 0, charge: 0, bolt: 0 });
  });

  it('allows one strike per press and lets a drag turn the wind', () => {
    const m = new StudioMotion(settings);
    m.advance(5);
    m.touch(-1, 0, true);
    expect(m.strike.bolt).toBeGreaterThan(0.8);
    expect(m.wind).toBeLessThan(0);
    m.advance(1.3);
    m.touch(1, 0, true);
    expect(m.strike.bolt).toBe(0);
    expect(m.wind).toBeGreaterThan(0);
    m.touch(0, 0, false);
    m.touch(0, 0, true);
    expect(m.strike.bolt).toBeGreaterThan(0.8);
  });

  it('holds a frozen strike and reproduces it on a film seek', () => {
    const m = new StudioMotion(settings);
    m.configure({ ...settings, cue: { from: 48.5 }, frozen: true });
    const strike = m.strike;
    expect(strike.flight).toBeGreaterThan(0);
    m.advance(1);
    expect(m.strike).toEqual(strike);
    m.configure({ ...settings, cue: { from: 44 } });
    m.advance(4.5);
    expect(m.strike).toEqual(strike);
  });
});
