import { MARK } from './mark';

export type Form = 'fold' | 'solar' | 'orbit' | 'bloom' | 'mantle' | 'silk';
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

// The Ninth casts the original 13 ribbons. Keep its print plates stable
// when the interactive edition of Whole changes.
export function originalFold() {
  // A fan of gradually widening ribbons winds twice around a three-lobed
  // curve. The outer edges separate in one direction and stack in the other.
  const count = 2 * MARK.angles.length - 1;
  const parts = Array.from({ length: count }, (_, i) => {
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
  return combine(parts, signature);
}

// Sweep a rounded square in polar coordinates. Keeping the parameter angle
// continuous lets each pane unwind into its ellipse without crossing the axis.
function shell() {
  const count = 2 * MARK.angles.length - 1;
  return Array.from({ length: count }, (_, i) => {
    const q = 2 * i / (count - 1) - 1;
    return loop(FOLD_RINGS, FOLD_SIDES, (u, v, flex) => {
      const t = flex - .28;
      const a = u + q * (.76 + t * .6) + .06 * sin(2 * u);
      const square = (cos(u) ** 6 + sin(u) ** 6) ** (-1 / 6);
      const r = (.56 + .09 * cos(q * 3 + t) + .096 * cos(v)) * square;
      const roll = .149 * sin(2 * u + 1.6 * q);
      const bevel = .034 * sin(v) + .018 * cos(2 * v) + .033 * cos(v) * cos(3 * u + 2 * q);
      const z = .432 * q + bevel + roll;
      return polar(a, r, z);
    });
  });
}

// Sections of a lens separate at the equator and slide past each other.
// Each plate is slightly convex on both faces to catch a moving highlight.
function splitSun() {
  const layers = 13;
  return Array.from({ length: layers * 2 }, (_, i) => {
    const side = i < layers ? 1 : -1;
    const h = (i % layers) / (layers - 1);
    const radius = .713 * Math.sqrt(1 - (.12 + .863 * h) ** 2);
    return blade(13, 96, (u, v, flex) => {
      const r = radius * sin(u);
      const shift = side * (.052 + .14 * flex) * cos(PI * h);
      const z = side * (.207 + .553 * h + .052 * flex) - .018 * cos(u);
      return [r * cos(v) + shift, r * sin(v), z + r * cos(v) * side * .11 * flex * h];
    });
  });
}

// Two rails carry a train of lenticular moons. Parameterise their centres
// by cumulative diameter, keeping the gap as their sizes fall away.
function meridian() {
  const rails = [-1, 1].map(side => loop(240, 10, (a, v, flex) =>
    polar(a, .735 + side * .047 + .005 * cos(v), .073 * sin(2 * a + flex) + .005 * sin(v))));
  let angle = .16;
  const moons = Array.from({ length: 60 }, (_, i) => {
    const q = i / 59;
    const w = .012 + .057 * (1 - q) ** 2;
    const h = .018 + .156 * (1 - q) ** 1.6;
    const a = angle + w / .735;
    angle += (2 * w + .013) / .735;
    return blade(11, 24, (u, v, flex) => {
      const twist = 2 * a + flex * 1.56;
      const x = h * sin(u) * cos(v);
      const z = (.038 + .041 * (1 - q)) * sin(u) * sin(v);
      const r = .735 + x * cos(twist) - z * sin(twist);
      const y = .073 * sin(2 * a + flex) + x * sin(twist) + z * cos(twist);
      return polar(a + w * cos(u) / .735, r, y);
    });
  });
  return [...rails, ...moons];
}

function petals() {
  const count = 17;
  return Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    const reach = .576 + .052 * sin(5 * a) + .035 * cos(3 * a);
    return blade(43, 36, (u, v, flex) => {
      const t = .5 - .5 * cos(u);
      const bow = sin(u) ** 1.47;
      const w = cos(v) * bow;
      const r = .138 + .106 * flex + (reach + .069 * flex) * t + .017 * sin(v) * bow;
      const phi = a + t * (1.11 - .39 * flex) + w * (.266 + .121 * t);
      const crease = .088 * Math.abs(w) + .012 * sin(13 * w + t * 5) * bow;
      const z = (.284 - .112 * flex) * sin(u) + (.17 - .38 * flex) * t
        + .129 * t * sin(3 * a + t) + .142 * w + .032 * sin(v) * bow + crease;
      return polar(phi, r, z);
    });
  });
}

// Flute the radial canals around the outside of the bell. Both
// poses lift the crown as the trailing ends sweep in and out.
function mantle() {
  const count = 32;
  return Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    const fin = i % 4 === 0;
    return blade(65, 12, (u, v, flex) => {
      const t = u / PI;
      const bow = sin(u);
      const flare = (.31 + .094 * sin(a * 4)) * t ** 5;
      const r = .062 + (.542 + .139 * flex) * sin(t * 2.26) + flare
        - .046 * sin(v) * bow + .052 * sin(9 * t + 4 * a) * t;
      const y = (.792 - .118 * flex) * cos(t * 1.82)
        - (.24 + .194 * sin(a * 4 + .93) - .158 * flex) * t ** 3;
      const phi = a + .77 * bow + .59 * t * flex + (.077 + (fin ? .039 : 0)) * cos(v) * bow;
      return [r * cos(phi), y, r * sin(phi)];
    });
  });
}

// Each wing is a fan of tapered strands. Sweep from the keel outwards,
// using a different phase along the trailing edge so the tips curl over.
function veil() {
  const count = 23;
  return Array.from({ length: 2 * count }, (_, i) => {
    const side = i < count ? 1 : -1;
    const q = (i % count) / (count - 1);
    return blade(99, 12, (u, v, flex) => {
      const t = .5 - .5 * cos(u);
      const a = 5.2 * t - flex * 1.78 + q * 1.48;
      const bow = sin(u);
      const tip = .28 + .66 * sin(q * 1.76);
      const edge = .752 * cos(PI * (q - 1)) + .074 * side;
      const x = t * tip + .084 * sin(a) * bow;
      const y = (.19 - .36 * q) * (1 - t) + edge * t
        + .296 * sin(a) * bow + .038 * cos(v) * bow;
      const z = .31 * cos(a) + .29 * q - .161 + side * .011 * sin(v) * bow;
      return [side * x, y, z * (.49 + .51 * t) + side * t * .09];
    });
  });
}

export function sweep(form: Form) {
  switch (form) {
    case 'fold': return combine(shell(), signature);
    case 'solar': return combine(splitSun());
    case 'orbit': return combine(meridian());
    case 'bloom': return combine(petals());
    case 'mantle': return combine(mantle());
    case 'silk': return combine(veil());
  }
}
