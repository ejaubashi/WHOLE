import { describe, expect, it } from 'vitest';
import { draw, filmAngle, filmOpening, fragment, gesture, PLAY_SECONDS, readPiece } from './between';

const first = { word: 'STILL', stroke: gesture(0, false) };
const reply = { word: 'HERE', stroke: gesture(0, true) };

describe('Between Us', () => {
  it('sends only the first mark in an invitation and both in the return link', () => {
    const invite = fragment({ first });
    expect(readPiece(invite)).toEqual({ first });
    const answer = fragment({ first, reply });
    expect(readPiece(answer)).toEqual({ first, reply });
    expect(fragment(readPiece(answer)!)).toBe(answer);
  });

  it('rejects unknown versions, oversized, malformed or partial marks', () => {
    const hash = fragment({ first });
    for (const bad of [hash.slice(0, -1), hash + '.', hash + '.HERE.a', hash + 'x'.repeat(200),
      hash.replace('#1', '#2'), hash.replace('STILL', 'TOOLONG'), hash.replace('STILL', '<a>'), hash.slice(0, -1) + '/']) {
      expect(readPiece(bad)).toBeNull();
    }
  });

  it('interpolates both directions and keeps every point when shared', () => {
    const a = { index: 4, height: -1 }, b = { index: 28, height: 1 };
    const stroke = draw(first.stroke, a, b);
    expect(stroke).toEqual(draw(first.stroke, b, a));
    expect([stroke[4], stroke[16], stroke[28]]).toEqual([-1, 0, 1]);
    expect(readPiece(fragment({ first: { ...first, stroke } }))?.first.stroke).toEqual(stroke);
  });

  it('plays through both words and returns to the sculpture', () => {
    expect([0, 4, 11, PLAY_SECONDS, 22].map(filmAngle)).toEqual([0, 45, 90, 45, 45]);
    expect([0, 3.54, 5.9, 8.2, PLAY_SECONDS].map(filmOpening)).toEqual([0, 0, 1, 0, 0]);
    for (let t = 0; t < PLAY_SECONDS; t += .05) {
      if (filmOpening(t) > 0) expect(filmAngle(t)).toBe(45);
    }
  });
});
