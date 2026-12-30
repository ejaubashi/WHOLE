import { MARK } from './mark';

export type Form = 'fold' | 'solar' | 'wave' | 'orbit' | 'bloom' | 'silk';
const { sin, cos, PI } = Math;
const turn = PI * 2;

type Vector = [number, number, number];
type Profile = (u: number, v: number, flex: number) => Vector;
type Part = { rings: number; sides: number; cap: boolean; surface: Profile };

const polar = (a: number, r: number, z: number): Vector => [r * cos(a), r * sin(a), z];
const loop = (rings: number, sides: number, surface: Profile): Part => ({ rings, sides, cap: false, surface });
const blade = (rings: number, sides: number, surface: Profile): Part => ({ rings, sides, cap: true, surface });

// All poses use the same welded vertices. Loops close at both seams.
// Blades have one shared vertex at each tip to avoid coincident triangles.
function combine(parts: Part[], target?: (part: number, u: number, v: number) => Vector) {
  const count = parts.reduce((n, p) => n + p.rings * p.sides + (p.cap ? 2 : 0), 0);
  if (count > 65535) throw new RangeError('Sculpture exceeds 16-bit vertex budget');
  const indices = new Uint16Array(parts.reduce((n, p) => n + 6 * p.rings * p.sides, 0));
  const rest = new Float32Array(count * 3);
  const flexed = new Float32Array(count * 3);
  const held = target ? new Float32Array(count * 3) : undefined;
  let cursor = 0, index = 0;
  function triangle(a: number, b: number, c: number) {
    indices[index++] = a; indices[index++] = b; indices[index++] = c;
  }
  for (const [part, { rings, sides, surface, cap }] of parts.entries()) {
    function vertex(u: number, v: number) {
      rest.set(surface(u, v, 0), cursor * 3);
      flexed.set(surface(u, v, 1), cursor * 3);
      if (target) held!.set(target(part, u, v), cursor * 3);
      cursor++;
    }
    const start = cursor;
    if (cap) vertex(0, 0);
    const base = cursor;
    for (let i = 0; i < rings; i++) {
      const u = cap ? PI * (i + 1) / (rings + 1) : turn * i / rings;
      for (let j = 0; j < sides; j++) {
        const a = base + i * sides + j;
        const c = base + i * sides + (j + 1) % sides;
        if (cap && i === 0) triangle(start, a, c);
        if (cap && i === rings - 1) triangle(a, base + rings * sides, c);
        else {
          const next = base + (i + 1) % rings * sides;
          const b = next + j, d = next + (j + 1) % sides;
          triangle(a, b, c);
          triangle(c, b, d);
        }
        vertex(u, (cap ? -1 : 1) * turn * j / sides);
      }
    }
    if (cap) vertex(PI, 0);
  }
  return { indices, rest, flexed, held };
}

// Every other ribbon describes an ellipse from the mark. The remaining
// ribbons become fine inlays. Counter-rotate the parameter to keep points
// on the same side of the opening throughout the morph.
function signature(i: number, u: number, v: number): Vector {
  const centre = MARK.angles.length - 1;
  const row = i < centre ? Math.floor(i / 2) : Math.ceil(i / 2);
  const a = -MARK.angles[row]! * PI / 180;
  const t = u - a;
  const inlay = i % 2 === 1;
  const bevel = (inlay ? .007 : .029) * cos(v) - (inlay ? .046 : 0);
  const x = (.042 * MARK.rx + bevel) * cos(t);
  const y = (.042 * MARK.ry + bevel) * sin(t);
  const z = .17 * sin(2 * t) + (inlay ? .008 : .041) * sin(v);
  return [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), z];
}

export const FOLD_RINGS = 208, FOLD_SIDES = 16;

function shell() {
  // A fan of gradually widening ribbons winds twice around a three-lobed
  // curve. The outer edges separate in one direction and stack in the other.
  const count = 2 * MARK.angles.length - 1;
  return Array.from({ length: count }, (_, i) => {
    const q = 2 * i / (count - 1) - 1;
    const spread = q + .19 * (q * q - 1);
    return loop(FOLD_RINGS, FOLD_SIDES, (u, v, flex) => {
      const twist = 2 * u + .46 * sin(3 * u + .7) + .98 * flex + .09;
      const y = spread * (.328 + .043 * sin(3 * u)) + .023 * cos(v) * (1 + .38 * q);
      const z = .086 * sin(v) + .102 * (1 - q * q);
      const r = .515 + .06 * sin(3 * u) + .048 * sin(2 * u + .4) + y * cos(twist) - z * sin(twist);
      const h = .172 * sin(3 * u + q * .5 + .7 * flex) + .041 * sin(3 * u) + y * sin(twist) + z * cos(twist);
      return polar(u + q * (.24 + .24 * sin(2 * u)), r, h);
    });
  });
}

function sunburst() {
  const count = 108;
  const rays = Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    const long = i % 4 === 0;
    return blade(17, 12, (u, v, flex) => {
      const t = .5 - .5 * cos(u);
      const envelope = sin(u) ** .68;
      const sway = a * 4 + flex * 1.31;
      const foot = .264 + .046 * cos(4 * a + flex);
      const reach = .365 + .085 * cos(sway) + .038 * sin(7 * a) + (long ? .18 : .041 * (i % 3));
      const radius = foot + t * reach;
      const slant = .72 + .65 * sin(sway + t * 1.6) + flex * .43;
      const w = (.014 + t * .017) * cos(v) * envelope;
      const h = (long ? .009 : .036) * sin(v) * envelope;
      const phi = a + t * (.1 + flex * .31) + (w * cos(slant) - h * sin(slant)) / radius;
      const z = .107 * sin(2 * a) + .133 * t * sin(sway + .6) + w * sin(slant) + h * cos(slant);
      return polar(phi, radius, z);
    });
  });
  return [...rays, loop(156, 12, (a, v, flex) =>
    polar(a, .211 + .009 * cos(v), .047 * sin(a * 2 + flex) + .009 * sin(v)))];
}

function ripple() {
  // A crest rolls out through successive concentric capillaries.
  return Array.from({ length: 4 }, (_, i) => {
    const q = i / 3;
    return loop(192, 16, (a, v, flex) => {
      const sway = a * 4 - q * .39 + flex * 1.15;
      const r = .558 + .167 * q + .024 * sin(a * 2 + q) + (.006 + .024 * q) * cos(v);
      const z = .046 * sin(sway) + (.022 + .026 * flex) * cos(5 * a + q * .49)
        + .036 * sin(q * 3.8 - flex * 3.6) + (.011 + .032 * q) * sin(v);
      return polar(a, r, z);
    });
  });
}

function meridian() {
  const trails = [0, 1, 2].map(i => loop(240, 14, (a, v, flex) => {
    const turn = .48 + .71 * sin(a * 2 + flex) + flex * .84;
    const k = .5 + .5 * cos(a - flex);
    const w = i === 1 ? .018 + .096 * k ** 3 : .005;
    const y = (i - 1) * (.038 + .124 * k ** 3) + w * cos(v);
    const z = (i === 1 ? .019 : .006) * sin(v);
    return polar(a, .665 + y * cos(turn) - z * sin(turn), y * sin(turn) + z * cos(turn));
  }));
  const moons = Array.from({ length: 5 }, (_, i) => {
    const a = i * .145 + 1.26;
    return blade(10, 16, (u, v) => {
      const r = .062 / (1 + i * .75);
      return polar(a + r * cos(u) / .665, .665 + r * sin(u) * cos(v), r * sin(u) * sin(v));
    });
  });
  return [...trails, ...moons];
}

function petals() {
  const count = 11;
  return Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    const length = .54 + .069 * cos(a * 3) + .046 * sin(a * 5);
    return blade(39, 38, (u, v, flex) => {
      const t = .5 - .5 * cos(u), bow = sin(u);
      const w = cos(v) * bow;
      const vein = .009 * sin(18 * w + t * 7) * bow;
      const cup = .154 * w * w + .082 * w * (1 - .5 * flex);
      const r = .157 + .085 * flex + (length + .101 * flex) * t + .025 * sin(v) * bow;
      const phi = a + .253 * t + w * (.215 + .21 * t) + flex * .20 * t;
      const z = .15 * sin(3 * a + t) * t + .233 * bow - .097 * t
        + .035 * sin(v) * bow + cup + vein + (.128 - .28 * flex) * t;
      return polar(phi, r, z);
    });
  });
}

function veil() {
  return Array.from({ length: 19 }, (_, i) => {
    const q = (i - 9) / 9;
    return loop(192, 10, (u, v, flex) => {
      const fold = 2 * u + .84 * sin(3 * u + flex) + .77 * flex;
      const drift = q * .265 + .012 * cos(v);
      const thickness = .049 * sin(v) * (1 - .67 * q * q);
      const a = u + .138 * q + .07 * q * sin(5 * u);
      const x = .727 * sin(a) + .091 * q * sin(2 * a + flex);
      const y = (.288 + .083 * flex) * sin(2 * a) + drift * cos(fold) - thickness * sin(fold);
      const z = .28 * cos(u) + .123 * sin(3 * u + flex) + drift * sin(fold) + thickness * cos(fold);
      return [x, y, z];
    });
  });
}

export function sweep(form: Form) {
  switch (form) {
    case 'fold': return combine(shell(), signature);
    case 'solar': return combine(sunburst());
    case 'wave': return combine(ripple());
    case 'orbit': return combine(meridian());
    case 'bloom': return combine(petals());
    case 'silk': return combine(veil());
  }
}
