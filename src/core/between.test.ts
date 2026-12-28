import { describe, expect, it } from 'vitest';
import { draw, filmAngle, fragment, gesture, PLAY_SECONDS, readPiece, section } from './between';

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

  it('responds to each hand separately and plays through both words', () => {
    const form = (a: number[], b: number[]) => section(0.47, a, b, 0.2, 0.25);
    const original = form(first.stroke, reply.stroke);
    expect(form(gesture(1, false), reply.stroke).radius).not.toBe(original.radius);
    expect(form(first.stroke, gesture(1, true)).wave).not.toBe(original.wave);
    expect([0, 4, 7, PLAY_SECONDS, 12].map(filmAngle)).toEqual([0, 45, 90, 45, 45]);
  });
});
