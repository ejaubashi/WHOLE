import { FOLD_RINGS, FOLD_SIDES, originalFold } from './sculpture';
import { MARK } from './mark';

export type Point = [number, number];
export interface Openings {
  radii: number[][];
  guide: Point[][][];
}

// Precompute the opening of the original Whole mesh at static export time.
// The browser interpolates between the resulting radial profiles.
export function sampleOpenings(): Openings {
  const { rest, flexed, held, indices } = originalFold();
  if (!held) throw Error('Missing aligned pose');
  const { sin, cos, PI, atan2, ceil, floor, min, max } = Math;
  const samples = 144, steps = 48, turn = 2 * PI;
  const angles = Array.from({ length: samples }, (_, i) => turn * i / samples);
  const cx = angles.map(cos), cy = angles.map(sin), n = rest.length / 3;
  const px = new Float64Array(n), py = new Float64Array(n), angle = new Float64Array(n);
  const radii: number[][] = [], guide: Point[][][] = [];
  for (let row = 0; row <= steps; row++) {
    const hold = row / steps;
    const t = 1.85 + 1.55 * hold, idle = 1 - hold, flex = (.5 + .5 * sin(t * .68 - 1.15)) * .66 * idle;
    const ax = (.17 + sin(t * .32) * .18) * idle, ay = .26 * cos(t * .42) * idle, az = .82 * sin(t * .25 - .97) * idle;
    const pos = (i: number) => rest[i]! * (idle - flex) + flexed[i]! * flex + held[i]! * hold;
    for (let j = 0; j < n; j++) {
      const x = pos(j * 3), y = pos(j * 3 + 1), z = pos(j * 3 + 2);
      const u = x * cos(az) - y * sin(az), v = x * sin(az) + y * cos(az), w = z * cos(ay) - u * sin(ay);
      px[j] = u * cos(ay) + z * sin(ay);
      py[j] = v * cos(ax) - w * sin(ax);
      angle[j] = atan2(py[j]!, px[j]!) * samples / turn;
    }

    // Visit each welded edge once. Only intersect rays within its angular
    // span, unwrapping edges that straddle the negative x axis.
    const r = new Array<number>(samples).fill(Infinity);
    for (let k = 0; k < indices.length; k++) {
      const a = indices[k]!, b = indices[k % 3 === 2 ? k - 2 : k + 1]!;
      if (a > b) continue;
      let start = angle[a]!, end = angle[b]!;
      if (end - start > samples / 2) start += samples;
      if (start - end > samples / 2) end += samples;
      const lo = ceil(min(start, end)), hi = floor(max(start, end));
      const dx = px[b]! - px[a]!, dy = py[b]! - py[a]!, num = px[a]! * dy - py[a]! * dx;
      for (let l = lo; l <= hi; l++) {
        const i = (l + samples) % samples;
        const d = num / (cx[i]! * dy - cy[i]! * dx);
        if (d > 0 && d < r[i]!) r[i] = d;
      }
    }
    if (!r.every(Number.isFinite)) throw Error('Unbounded aperture');
    radii.push(r.map(v => Math.round(v * 50000)));
    // A lower resolution outline for guiding the hand during capture.
    if (row % 4 === 0) {
      guide.push(Array.from({ length: 2 * MARK.angles.length - 1 }, (_, i) =>
        Array.from({ length: FOLD_RINGS / 4 }, (_, k): Point => {
          const j = (i * FOLD_RINGS + k * 4) * FOLD_SIDES;
          return [Math.round(px[j]! * 1000), Math.round(py[j]! * 1000)];
        })));
    }
  }
  return { radii, guide };
}
