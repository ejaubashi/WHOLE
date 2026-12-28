type Point = [number, number];

// Bake once per canvas. The lake shader steers and reflects the same
// discharge, with separate falloff for the blue halo and white core.
export function createLightning() {
  const canvas = document.createElement('canvas');
  canvas.width = 1800;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  let seed = 794;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function branch(start: Point, end: Point, order: number) {
    let line = [start, end];
    for (let i = 0; i < 8 - order; i++) {
      const points: Point[] = [start];
      for (let j = 1; j < line.length; j++) {
        const [x, y] = line[j - 1]!;
        const [u, v] = line[j]!;
        const bend = (random() - 0.5) * 0.58;
        points.push([(x + u) / 2 - (v - y) * bend, (y + v) / 2 + (u - x) * bend], [u, v]);
      }
      line = points;
    }
    const path = new Path2D();
    path.moveTo(...start);
    for (const point of line) path.lineTo(...point);
    for (const [width, alpha] of [[37, 0.035], [13, 0.1], [5, 0.3], [2.4, 1]] as const) {
      ctx.lineWidth = width * 0.62 ** order;
      ctx.globalAlpha = alpha * 0.54 ** order;
      ctx.stroke(path);
    }
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const count = [13, 5, 2][order] ?? 0;
    for (let i = 0; i < count; i++) {
      const point = line[Math.floor((0.05 + random() * 0.86) * line.length)]!;
      const angle = (random() - 0.5) * 2.9;
      const r = length * (0.09 + random() * 0.32);
      branch(point, [point[0] + r * Math.sin(angle), point[1] + r * Math.cos(angle)], order + 1);
    }
  }

  branch([320, 38], [900, 800], 0);
  return canvas;
}
