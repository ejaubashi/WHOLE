import { MARK } from './mark';

export type Form = 'fold' | 'orbit' | 'bloom' | 'mantle' | 'silk';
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
type Pose = (part: number, u: number, v: number) => Vector;
function combine(parts: Part[], target?: Pose, crossing?: Pose) {
  const count = parts.reduce((n, p) => n + p.rings * p.sides + (p.cap ? 2 : 0), 0);
  if (count > 65535) throw new RangeError('Sculpture exceeds 16-bit vertex budget');
  const indices = new Uint16Array(parts.reduce((n, p) => n + 6 * p.rings * p.sides, 0));
  const rest = new Float32Array(count * 3);
  const flexed = new Float32Array(count * 3);
  const held = target ? new Float32Array(count * 3) : undefined;
  const open = crossing ? new Float32Array(count * 3) : undefined;
  let cursor = 0, index = 0;
  function triangle(a: number, b: number, c: number) {
    indices[index++] = a; indices[index++] = b; indices[index++] = c;
  }
  for (const [part, { rings, sides, surface, cap }] of parts.entries()) {
    function vertex(u: number, v: number) {
      rest.set(surface(u, v, 0), cursor * 3);
      flexed.set(surface(u, v, 1), cursor * 3);
      if (target) held!.set(target(part, u, v), cursor * 3);
      if (crossing) open!.set(crossing(part, u, v), cursor * 3);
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
  return { indices, rest, flexed, held, open };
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

// Carry an elliptical bundle along a three-crossing knot. The in-plane
// normal and binormal give each strand a continuous frame around the loop.
function shell() {
  const count = 2 * MARK.angles.length - 1;
  return Array.from({ length: count }, (_, i) => {
    const q = 2 * i / (count - 1) - 1;
    const theta = turn * i / count;
    return loop(FOLD_RINGS, FOLD_SIDES, (u, v, flex) => {
      const t = flex - .28;
      const a = u + .08 * sin(3 * u + 2 * t);
      const b = -2 * a;
      const x = .253 * cos(a) + .465 * cos(b);
      const y = .253 * sin(a) + .465 * sin(b);
      const z = .385 * sin(3 * a + .36 * t) + .049 * sin(2 * a);
      const dx = -.253 * sin(a) + .93 * sin(b);
      const dy = .253 * cos(a) - .93 * cos(b);
      const dz = 1.155 * cos(3 * a + .36 * t) + .098 * cos(2 * a);
      const planar = Math.hypot(dx, dy), length = Math.hypot(planar, dz);
      const nx = dy / planar, ny = -dx / planar;
      const twist = 3 * a + t * 1.07 + .37 * sin(2 * a) + .61 * q;
      const swell = .5 + .5 * cos(3 * a + theta * 2 + t * 2);
      const fine = i % 3 === 2;
      const w = fine ? .011 : .027 + .047 * swell;
      const thick = fine ? .011 : .018 + .043 * swell;
      const radial = cos(theta) * (.188 + .049 * sin(a * 2)) + w * cos(v);
      const depth = sin(theta) * (.154 + .097 * sin(2 * a)) + thick * sin(v);
      const m = radial * cos(twist) - depth * sin(twist);
      const n = radial * sin(twist) + depth * cos(twist);
      return [x + nx * m + ny * dz / length * n, y + ny * m - nx * dz / length * n, z + n * planar / length];
    });
  });
}

// Let the three crossings open into a triangular fan before threading the mark.
function unfurl(i: number, u: number, v: number): Vector {
  const q = i / (MARK.angles.length - 1) - 1;
  const r = .607 + .176 * cos(3 * u) + .058 * cos(v);
  return polar(u + q * .46, r, .31 * q + .232 * sin(3 * u + .89 * q) + .023 * sin(v));
}

// The far side of the disk turns up towards the viewer. The near side
// dives almost edge-on, so one continuous surface draws two horizons.
function meridian() {
  const count = 24;
  const rails = Array.from({ length: count }, (_, i) => {
    const q = i / (count - 1);
    const fine = i % 4 === 3;
    return loop(168, 10, (a, v, flex) => {
      const r = .404 + .486 * q + (fine ? .004 : .013) * cos(v);
      const back = .5 + .5 * sin(a);
      const bend = -1.42 + 1.36 * back ** 2 * (1 - .63 * q) + .142 * cos(2 * a + flex * 3);
      const z = .083 * sin(2 * a + 5 * q + flex * 2) + (fine ? .003 : .017) * sin(v);
      const y = r * sin(a);
      return [r * cos(a), y * cos(bend) - z * sin(bend), y * sin(bend) + z * cos(bend)];
    });
  });
  const drops = Array.from({ length: 60 }, (_, i) => {
    const q = i / 59;
    const a = i * 2.4;
    return blade(8, 12, (u, v, flex) => {
      const r = .381 + .525 * q;
      const back = .5 + .5 * sin(a);
      const bend = -1.42 + 1.36 * back ** 2 * (1 - .63 * q) + .142 * cos(2 * a + flex * 3);
      const z = .129 * sin(2 * a + 5 * q + flex * 2) + .08;
      const y = r * sin(a);
      const radius = .008 + .022 * sin(11 * i) ** 6;
      return [r * cos(a) + radius * sin(u) * cos(v), y * cos(bend) - z * sin(bend)
        + radius * sin(u) * sin(v), y * sin(bend) + z * cos(bend) - radius * cos(u)];
    });
  });
  return [...rails, ...drops];
}

// The outer petals roll back first, leaving room for the second
// whorl. Each filament ends in a bulb just above its petal.
function petals() {
  const count = 13;
  const petals = Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    const tall = .084 * cos(5 * a);
    return blade(55, 36, (u, v, flex) => {
      const t = .5 - .5 * cos(u);
      const w = cos(v) * sin(u) ** 1.57;
      const crease = .128 * w * w + .008 * cos(13 * w + 3 * t) * sin(u);
      const r0 = .149 + .414 * sin(3.06 * t) + .164 * t;
      const r1 = .293 + (.473 + tall * .53) * sin(1.84 * t) + .024 * t;
      const z0 = -.54 + (1.164 + tall) * t;
      const z1 = -.236 + .413 * sin(3.54 * t) + (.186 + tall) * t;
      const twist = (1.51 - .76 * flex) * t + w * (.292 + .077 * t);
      const lean = (.89 + .96 * t) * (1 - flex) + flex * (1.01 - 2.56 * t);
      const sheet = sin(v) * sin(u) * .039 + crease + w * .146;
      return polar(a + twist, r0 + (r1 - r0) * flex - sheet * sin(lean),
        z0 + (z1 - z0) * flex + sheet * cos(lean));
    });
  });
  const filaments = Array.from({ length: count }, (_, i) => {
    const a = i * turn / count;
    return blade(38, 12, (u, v, flex) => {
      const t = .5 - .5 * cos(u);
      const radius = .008 * sin(u) + .107 * sin(u) * Math.exp(-((t - .963) ** 2) * 1460);
      const r = .167 + .12 * flex + t * (.055 + .237 * flex) + .064 * sin(u);
      const z = -.287 + t * (1.032 - .417 * flex + .071 * sin(4 * a));
      return polar(a + .856 * t + radius * sin(v) / r, r + radius * cos(v), z);
    });
  });
  return [...petals, ...filaments];
}

// A logarithmic coil made of individually bowed chambers, narrowing
// towards the luminous centre. The arms leave at the last chamber.
function mantle() {
  const count = 64;
  const chambers = Array.from({ length: count }, (_, i) => {
    const q = i / (count - 1);
    const a = PI + .27 + 8.86 * (q - 1);
    const centre = .081 * Math.exp(1.94 * q);
    return blade(10, 48, (u, v, flex) => {
      const flute = 1 + .057 * cos(13 * v + a * 2);
      const width = (.031 + .273 * q ** 2) * sin(u) * flute;
      const r = centre + width * cos(v);
      const bend = .18 * sin(4 * a + flex * 3);
      const lateral = (.009 + .019 * q) * cos(u) + width * (.38 + bend) * cos(v) + .106 * sin(u) ** 2 * q;
      const z = width * sin(v) + .087 * cos(a * 2 + flex);
      return [r * cos(a) - lateral * sin(a) + .073, r * sin(a) + lateral * cos(a) + .093, z];
    });
  });
  const arms = Array.from({ length: 19 }, (_, i) => {
    const a = turn * i / 19;
    return blade(94, 10, (u, v, flex) => {
      const t = u / PI;
      const wave = 6 * t + 2.7 * flex + a;
      const w = (.013 + .034 * sin(2 * a) ** 6) * sin(u) * (1 + .18 * sin(t * 27 + a));
      const x = -.48 + .137 * cos(a) + t * (.918 - .42 * cos(2 * a)) + .131 * sin(wave);
      const y = -.159 - (.426 + .258 * sin(a) ** 2) * sin(1.92 * t) + .116 * cos(wave);
      const z = .17 * sin(a + 3 * t) + .24 * t * cos(wave);
      return [x + w * cos(v), y + w * cos(v) * t, z + w * sin(v)];
    });
  });
  return [...chambers, ...arms];
}

// Two counter-wound sets of filaments carry a wave from pole to pole.
// The thinner inner winding runs backwards underneath the outer ribs.
function veil() {
  const count = 32;
  return Array.from({ length: count + 12 }, (_, i) => {
    const inner = i >= count;
    const q = inner ? (i - count) / 12 : i / count;
    return blade(136, 10, (u, v, flex) => {
      const t = -cos(u);
      const envelope = sin(u);
      const a = turn * q + (inner ? -3.2 : 2.98) * t + .74 * flex;
      const crest = 2 * a + t * 4.8 + flex;
      const width = (inner ? .009 : .034) * cos(v);
      const r = (inner ? .42 + .081 * sin(crest) : .59 + .192 * cos(crest)) + width;
      const tangent = (inner ? .008 : .019) * sin(v);
      const y = t * .807 + envelope * .159 * sin(3 * a + t * 4.3 + .8 * flex);
      return [envelope * (r * cos(a) + tangent * sin(a)), y,
        envelope * (r * sin(a) - tangent * cos(a))];
    });
  });
}

export function sweep(form: Form) {
  switch (form) {
    case 'fold': return combine(shell(), signature, unfurl);
    case 'orbit': return combine(meridian());
    case 'bloom': return combine(petals());
    case 'mantle': return combine(mantle());
    case 'silk': return combine(veil());
  }
}
