import { clamp, smooth, SAMPLES, type Mark } from './between';

const { cos, sin, PI } = Math;
export const CAMERA_Z = 2.35;
export type Point3 = [number, number, number];
export type Leaf = {
  side: -1 | 1;
  f: number;
  height: number;
  accent: number;
  curl: number;
};

// Each stroke sample owns a sheet. A short symmetric window limits abrupt
// folds but keeps a tap on a single sample visible, including the two ends.
function pages({ stroke, word }: Mark, side: -1 | 1): Leaf[] {
  const letters = Array.from(word || 'O', c => parseInt(c, 36) + 1);
  const amplitude = letters.reduce((sum, n, i) => sum + sin(n * (i + 1)), 0) / letters.length;
  return stroke.map((value, i) => {
    const f = i / (SAMPLES - 1);
    const at = (n: number) => stroke[clamp(i + n, 0, SAMPLES - 1)]!;
    const height = (.46 * value + .20 * (at(1) + at(-1)) + .07 * (at(2) + at(-2)));
    // Letter order sets the harmonics along this edge, so exchanging words
    // while leaving both drawings in place changes the shape, too.
    const texture = letters.reduce((sum, n, j) => sum + cos(2 * PI * (j + 1) * f + n), 0);
    return { side, f, height, accent: texture / letters.length, curl: amplitude };
  });
}

export function folio(first: Mark, reply: Mark) {
  const a = first.word ? first : reply;
  const b = reply.word ? reply : a;
  return [...pages(a, -1), ...pages(b, 1)];
}

// u runs from root to tip. v travels across the curved face from -1 to 1.
export function closedLeaf(leaf: Leaf, u: number, v: number): Point3 {
  const { side, height: g, accent, curl } = leaf;
  const f = side === 1 ? leaf.f : 1 - leaf.f;
  const h = .5 - .5 * cos(PI * u), bow = sin(PI * u), w = bow * v, spread = 2 * f - 1;
  const shift = .24 - .055 * spread + .096 * sin(6 * f + .1) + .055 * cos(12 * f + 1.6) + .014 * sin(27 * f);
  const radius = .14 + shift * (1 + .26 * g + .16 * accent) * h
    + .051 * bow * (1 - v * v) * sin(PI * h + f * 5.7 + .3)
    + .035 * h * sin(f * 8 + 9 * h + .3);
  const angle = 1.35 * spread + (1.55 + .33 * curl) * (h - .55) + (.2 + .26 * h) * g
    + .294 * w + .13 * sin(h * 5 + f * 6) + .092 * w * sin(f * 11)
    + .038 * sin(f * 38 + .7) * h + .13 * accent;
  const z = .094 * sin(f * PI * 2 + .6) + .203 * w + .057 * cos(f * 10 + 2 * h)
    + .13 * h * cos(f * 3 + 1) + .051 * spread * sin(12 * h + f * 3)
    + .036 * bow * (1 - v * v) * cos(5 * f) + .076 * g;
  return [side * radius * cos(angle), side * radius * sin(angle), side * z];
}

// When opened, each blade stands above its original sample. The bevel runs
// into the page, leaving a clear strip across the middle for both words.
export function openLeaf({ side, f, height, accent }: Leaf, u: number, v: number): Point3 {
  const h = .5 - .5 * cos(PI * u), w = sin(PI * u) * v;
  const envelope = sin(f * PI);
  const twist = 5 * f + 1.65 * height + 1.1 * h;
  const amplitude = height * (1 - .32 * height * height);
  const wave = .115 + .017 * accent - side * .081 * amplitude;
  const x = .76 * (f - .5) + .038 * w * cos(twist) + .067 * h * sin(5.2 * f + 1.4);
  const y = .217 + .027 * envelope - side * .029 * amplitude
    + (.45 + .55 * envelope) * h * wave + .018 * sin(PI * u) * (1 - v * v);
  const z = .08 * sin(7 * f - 2 * u) + .108 * w + .047 * accent
    + .059 * sin(PI * u) * (1 - v * v) * cos(twist) + .055 * h * sin(twist * 1.65);
  return [x, -side * y, side * z];
}

// A single grid supplies the GPU vertices and the much denser particle
// field. Reuse the storage across edits, including continuous pen strokes.
export const ROWS = 32, COLUMNS = 8;
export const LEAF_SIZE = (ROWS + 1) * (COLUMNS + 1);

export function leafGrid() {
  const closed = new Float32Array(SAMPLES * 2 * LEAF_SIZE * 3);
  const open = new Float32Array(closed.length);
  function update(leaves: Leaf[]) {
    let k = 0;
    for (const leaf of leaves) {
      for (let i = 0; i <= ROWS; i++) {
        for (let j = 0; j <= COLUMNS; j++) {
          const u = i / ROWS, v = 2 * j / COLUMNS - 1;
          closed.set(closedLeaf(leaf, u, v), k);
          open.set(openLeaf(leaf, u, v), k);
          k += 3;
        }
      }
    }
  }
  return { closed, open, update };
}

// Delay successive leaves along the sweep. The first and last poses are
// independent of direction, including when a second tap reverses the motion.
export function turnPage(opening: number, f: number) {
  return smooth(clamp((opening - f * .24) / .76));
}

// A clockwise arc connects the two poses. Moving one end of the arc
// backwards from its destination keeps the folds separated at halfway.
// The mesh and the particles share the same four coefficients per sheet.
export function pageMotion() {
  const phase = new Float32Array(SAMPLES), arc = new Float32Array(4 * SAMPLES);
  function seek(opening: number) {
    for (let j = 0; j < SAMPLES; j++) {
      const t = turnPage(opening, j / (SAMPLES - 1));
      const a = -2.46 * t, b = 2.46 * (1 - t);
      const zoom = 1 - .16 * sin(PI * t);
      phase[j] = t;
      arc[j * 4] = cos(a) * zoom * (1 - t);
      arc[j * 4 + 1] = sin(a) * zoom * (1 - t);
      arc[j * 4 + 2] = cos(b) * zoom * t;
      arc[j * 4 + 3] = sin(b) * zoom * t;
    }
  }
  return { phase, arc, seek };
}

export function view(degrees: number, tilt: number) {
  const angle = (degrees - 45) * .043;
  const pitch = -.095 + tilt + .19 * sin(1.7 * angle);
  const yaw = -.34 + angle;
  const roll = .32 - .15 * sin(angle);
  const sx = sin(pitch), cx = cos(pitch), sy = sin(yaw), cy = cos(yaw), sz = sin(roll), cz = cos(roll);
  const rotation = [
    cz * cy, sz * cy, -sy,
    cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx,
  ];
  const distance = Math.min(degrees, 90 - degrees);
  return { rotation, shape: smooth(clamp(distance / 19)), solid: smooth(clamp((distance - 19) / 5)) };
}

export function silhouette(leaves: Leaf[]) {
  const edges: Point3[] = [];
  for (const leaf of leaves) {
    for (let i = 0; i <= 8; i++) {
      for (let j = -1; j <= 1; j++) edges.push(closedLeaf(leaf, i / 8, j));
    }
  }
  return edges;
}

// Frame the whole pair around the pearl. Keeping the optical centre fixed
// also keeps the touch target still while the outer edges turn.
export function framing(edges: Point3[], m: number[]) {
  let extent = .39;
  for (const [x, y, z] of edges) {
    const depth = m[2]! * x + m[5]! * y + m[8]! * z;
    const p = CAMERA_Z / (CAMERA_Z - depth);
    const u = (m[0]! * x + m[3]! * y + m[6]! * z) * p;
    const v = (m[1]! * x + m[4]! * y + m[7]! * z) * p;
    extent = Math.max(extent, Math.abs(u), Math.abs(v));
  }
  return .429 / extent;
}
