import type { Cast } from './cast';
import type { Point } from './aperture';
export const slots = 4,
  cells = 72;
export const frames = [9, 32, 55, 80] as const;
function hit(loops: Point[][], x: number, y: number) {
  let inside = false;
  for (const p of loops)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i]!,
        b = p[j]!;
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  return inside;
}

export function card(cast: Cast) {
  const bits = new Uint8Array(cells * cells * 8);
  const counts = [];
  for (let a = 0; a < 2; a++)
    for (let f = 0; f < slots; f++) {
      const loops = cast.film(a, frames[f]!);
      let n = 0;
      for (let j = 0; j < cells; j++)
        for (let i = 0; i < cells; i++) {
          const x = ((i + 0.5) / cells - 0.5) * 2.85,
            y = (0.5 - (j + 0.5) / cells) * 2.85;
          const v = hit(loops, x, y);
          n += +v;
          bits[((j * cells + i) * 2 + a) * 4 + f] = +v;
        }
      counts.push(n);
    }
  return { bits, counts };
}
export type OpticalCard = ReturnType<typeof card>;
// Hundredths of a millimetre. Each 2.4 mm cell encodes two rows of four
// moments. The 0.44 by 0.96 mm opening leaves a margin for registration.
const rect = (x: number, y: number, w: number, h: number) => 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z';
export function printArt(data: OpticalCard, mask: boolean) {
  const p = 240;
  let d = mask ? rect(-360, -360, p * cells + 720, p * cells + 720) : '';
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      if (mask) d += rect(i * p + 8, j * p + 12, 44, 96);
      else
        for (let v = 0; v < 8; v++) {
          if (data.bits[(j * cells + i) * 8 + v])
            d += rect(i * p + 60 * (v % 4), j * p + Math.floor(v / 4) * 120, 60, 120);
        }
    }
  const ticks = [0, 1, 2, 3].map(i => rect(30 + 60 * i, -280, 7, 130)).join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="180mm" height="180mm" viewBox="-360 -360 18000 18000"><path fill="' +
    (mask ? '#000' : '#101125') +
    '" fill-rule="evenodd" d="' +
    d +
    '"/><path fill="' +
    (mask ? '#fff' : '#101125') +
    '" d="' +
    (mask ? rect(30, -280, 7, 130) : ticks) +
    '"/></svg>'
  );
}
