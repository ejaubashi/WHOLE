import { describe, expect, it } from 'vitest';
import { parseLabParams } from './labParams';

describe('parseLabParams', () => {
  it('has safe defaults', () => {
    expect(parseLabParams('')).toEqual({
      backend: 'auto',
      host: 'main',
      particles: null,
      scale: null,
      loadMs: 0,
      durationS: 0,
      report: null,
      hud: true,
      wideGamut: true,
    });
  });

  it('reads and clamps values', () => {
    const p = parseLabParams('?backend=webgl&host=worker&n=50000&scale=7&load=8&dur=12&hud=0&p3=0');
    expect(p).toMatchObject({ backend: 'webgl', host: 'worker', particles: 50000, scale: 1, loadMs: 8, durationS: 12, hud: false, wideGamut: false });
  });

  it('ignores junk', () => {
    const p = parseLabParams('?backend=metal&host=gpu&n=abc&scale=&load=-5');
    expect(p).toMatchObject({ backend: 'auto', host: 'main', particles: null, scale: null, loadMs: 0 });
  });

  it('only reports to this machine', () => {
    expect(parseLabParams('?report=http://localhost:4599/r').report).toBe('http://localhost:4599/r');
    expect(parseLabParams('?report=http://127.0.0.1:4599/r').report).toBe('http://127.0.0.1:4599/r');
    expect(parseLabParams('?report=https://example.com/r').report).toBeNull();
    expect(parseLabParams('?report=http://localhost.evil.com/r').report).toBeNull();
  });
});
