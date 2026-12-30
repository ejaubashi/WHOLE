import type { Openings, Point } from './aperture';

export const duration = 4;
export const frameCount = 96;
type Triple = [number, number, number];
const half = 1.26;
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const blend = (a: number, b: number, t: number) => a + (b - a) * t;
export const example = Array.from({ length: frameCount }, (_, i): Point => {
  const p = (i / (frameCount - 1)) * Math.PI;
  return [
    0.7 * Math.cos(p * 2.84 + 0.5) - 0.24 * Math.sin(p * 4.1),
    -0.71 * Math.cos(p * 3.1 - 0.41) + 0.1 * Math.sin(p * 7.7),
  ];
});

export function smoothGesture(stroke: Point[]): Point[] {
  return stroke.map((_, i) => {
    let a = 0,
      b = 0,
      w = 0;
    for (let d = -3; d <= 3; d++) {
      const v = stroke[clamp(i + d, 0, stroke.length - 1)]!,
        f = 4 - Math.abs(d);
      a += v[0] * f;
      b += v[1] * f;
      w += f;
    }
    return [a / w, b / w];
  });
}

export function aperture({ radii }: Openings, [x, y]: Point) {
  const u = clamp(0.45 + 0.44 * x + 0.2 * y);
  const q = u * (radii.length - 1),
    lo = Math.min(radii.length - 2, Math.floor(q));
  const angle = x * 1.04 - y * 0.42 + 0.5,
    zoom = 1.62 + 0.23 * y - 0.13 * x;
  const center: Point = [0.47 * x, 0.55 * y];
  let r = radii[lo]!.map((v, i) => (blend(v, radii[lo + 1]![i]!, q - lo) * zoom) / 50000);
  const n = r.length;
  for (let j = 0; j < 4; j++) r = r.map((v, i) => (r[(i - 1 + n) % n]! + 2 * v + r[(i + 1) % n]!) * 0.25);
  const p = r.map((radius, i): Point => {
    const a = (i * 2 * Math.PI) / n + angle;
    return [center[0] + Math.cos(a) * radius, center[1] + Math.sin(a) * radius];
  });
  return { angle, zoom, center, u, p };
}

// The two readings both come from the same closed surface. X records time.
// A slice perpendicular to Z can produce several disjoint outlines.
export function makeCast(profiles: Openings, path: Point[]) {
  if (path.length !== frameCount) throw Error('Incomplete gesture');
  const frames = path.map((s, i) => {
    const t = i / (frameCount - 1);
    return { ...aperture(profiles, s), t, x: half * (2 * t - 1) };
  });
  const n = frames[0]!.p.length;
  const vertices = frames.flatMap(f => f.p.map(([z, y]): Triple => [f.x, y, z]));
  const tri: Triple[] = [];
  for (let i = 0; i < frameCount - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      tri.push([a, a + n, b], [b, a + n, b + n]);
    }
  for (const i of [0, frameCount - 1]) {
    const f = frames[i]!,
      mid = vertices.length;
    vertices.push([f.x, f.center[1], f.center[0]]);
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      tri.push(i ? [mid, b, a] : [mid, a, b]);
    }
  }
  const z = vertices.map(v => v[2]);
  const low = Math.min(...z),
    high = Math.max(...z),
    pad = 0.135 * (high - low);
  const off = (i: number) => blend(low + pad, high - pad, i / (frameCount - 1));
  const cuts = new Map<number, Point[][]>();
  function section(i: number) {
    const cached = cuts.get(i);
    if (cached) return cached;
    const level = off(i);
    const adj = new Map<number, number[]>(),
      intersections = new Map<number, Point>();
    // Index crossings by mesh edge, so adjacent triangles agree exactly.
    function edge(a: number, b: number) {
      const key = Math.min(a, b) * vertices.length + Math.max(a, b);
      if (!intersections.has(key)) {
        const u = (level - z[a]!) / (z[b]! - z[a]!),
          v = vertices[a]!,
          w = vertices[b]!;
        intersections.set(key, [blend(v[0], w[0], u), blend(v[1], w[1], u)]);
        adj.set(key, []);
      }
      return key;
    }
    for (const [a, b, c] of tri) {
      const la = z[a]! < level,
        lb = z[b]! < level,
        lc = z[c]! < level;
      if (la === lb && lb === lc) continue;
      const s = la !== lb ? edge(a, b) : edge(a, c),
        e = lb !== lc ? edge(b, c) : edge(a, c);
      adj.get(s)!.push(e);
      adj.get(e)!.push(s);
    }
    const loops: Point[][] = [];
    for (const start of adj.keys()) {
      const loop: Point[] = [];
      let pos = start,
        prev = -1;
      while (adj.has(pos)) {
        loop.push(intersections.get(pos)!);
        const [p, q] = adj.get(pos)!;
        adj.delete(pos);
        const next = p === prev ? q! : p!;
        prev = pos;
        pos = next;
      }
      if (loop.length > 2) loops.push(loop);
    }
    cuts.set(i, loops);
    return loops;
  }
  return { frames, vertices, tri, off, film: (axis: number, i: number) => (axis ? section(i) : [frames[i]!.p]) };
}
export type Cast = ReturnType<typeof makeCast>;
