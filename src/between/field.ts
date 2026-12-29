import { clamp, smooth, SAMPLES, type Mark } from '@/core/between';
import {
  CAMERA_Z, COLUMNS, LEAF_SIZE, ROWS, folio, framing, leafGrid, pageMotion, silhouette, view, type Leaf, type Point3,
} from '@/core/folio';
import { createSurface } from './surface';

const rows = 304;
const columns = SAMPLES * 2 * COLUMNS;
const total = rows * columns;
const textWidth = 2220;
const { sin, cos, PI } = Math;

// Each horizontal slice holds the positions occupied by ink. Use the same
// number of particles per slice, regardless of the length of either word.
function metrics(ctx: CanvasRenderingContext2D, label: string) {
  ctx.font = '500 500px "Bodoni Moda", Georgia, serif';
  ctx.letterSpacing = '7px';
  const m = ctx.measureText(label);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  return { m, w, h, width: Math.min(1, w / h / 3.2) };
}

function readWord(label: string) {
  const text = document.createElement('canvas');
  text.width = textWidth;
  text.height = rows;
  const ctx = text.getContext('2d', { willReadFrequently: true })!;
  const { w, h, m, width } = metrics(ctx, label);
  ctx.scale(textWidth / w, rows / h);
  ctx.fillText(label, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  const mask = ctx.getImageData(0, 0, textWidth, rows).data;
  const lines: number[][] = [];
  for (let y = 0; y < rows; y++) {
    const line: number[] = [];
    for (let x = 0; x < textWidth; x++) {
      if (mask[(y * textWidth + x) * 4 + 3]! > 95) line.push(((x + 0.5) / textWidth - 0.5) * width);
    }
    if (line.length) lines.push(line);
  }
  return { label, lines, unfoldedWidth: Math.min(.646, .1344 * w / h) / width };
}

// Bilinear samples keep the particle outline attached to each glass face.
function sample(data: Float32Array, k: number, u: number, v: number) {
  const next = k + (COLUMNS + 1) * 3;
  return (data[k]! * (1 - v) + data[k + 3]! * v) * (1 - u)
    + (data[next]! * (1 - v) + data[next + 3]! * v) * u;
}

export function createField(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, silk: HTMLCanvasElement) {
  let lastAngle = 45, lastTilt = 0, lastOpening = 0;
  const motion = pageMotion();
  const surface = createSurface(silk, motion, () => paint(lastAngle, lastTilt, lastOpening));
  const array = () => new Float32Array(total);
  const firstX = array(), replyX = array(), textY = array();
  const x = array(), y = array(), z = array();
  const mass = array(), copper = array(), windX = array(), windY = array();
  // Seed the scatter once so scrubbing back retraces each particle.
  let seed = 123456;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < total; i++) {
    const u = (i % columns) / columns, v = Math.floor(i / columns) / rows;
    const spread = random() ** 5;
    windX[i] = 0.046 * cos(11 * u - 2.7 * v) + 0.14 * (random() - 0.5) * spread;
    windY[i] = 0.055 * sin(13 * u + 3.1 * v) + 0.12 * (random() - 0.5) * spread;
  }

  let edges: Point3[] = [];
  let left: ReturnType<typeof readWord>, right: ReturnType<typeof readWord>;
  let leaves: Leaf[] = [];
  const grid = leafGrid();
  let firstWord = '', replyWord = '';
  let pending = true;
  const openX = array(), openY = array(), openZ = array();

  function assemble(first: Mark, reply: Mark) {
    firstWord = first.word || reply.word || 'O';
    replyWord = reply.word || firstWord;
    leaves = folio(first, reply);
    edges = [];
    pending = true;
  }

  function weave() {
    if (left?.label !== firstWord) left = readWord(firstWord);
    if (right?.label !== replyWord) right = readWord(replyWord);
    // Even and odd particles serve the two words separately when the pearl
    // opens. During the turn all particles take part in each single word.
    for (let row = 0; row < rows; row++) {
      const t = (row + .5) / rows;
      const r = Math.floor(t * ROWS), du = t * ROWS - r;
      const lineA = left.lines[Math.floor(t * left.lines.length)] ?? [];
      const lineB = right.lines[Math.floor(t * right.lines.length)] ?? [];
      for (let col = 0; col < columns; col++) {
        const k = row * columns + col, u = (col + .5) / columns;
        const id = Math.floor(col / 2) % SAMPLES + col % 2 * SAMPLES;
        const leaf = leaves[id]!;
        // Stagger the samples to keep the fine edges visible when tilted.
        const jitter = (row * .618034 + col * .754877) % 1;
        const c = Math.floor(col / (2 * SAMPLES));
        const start = 3 * (id * LEAF_SIZE + r * (COLUMNS + 1) + c);
        x[k] = sample(grid.closed, start, du, jitter);
        y[k] = sample(grid.closed, start + 1, du, jitter);
        z[k] = sample(grid.closed, start + 2, du, jitter);
        openX[k] = sample(grid.open, start, du, jitter);
        openY[k] = sample(grid.open, start + 1, du, jitter);
        openZ[k] = sample(grid.open, start + 2, du, jitter);
        mass[k] = Math.abs((c + jitter) * 2 / COLUMNS - 1) > .9 ? 4.5 : .6;
        copper[k] = leaf.side === 1 ? .99 : .025;
        firstX[k] = lineA[Math.floor(lineA.length * u)] ?? 0;
        replyX[k] = lineB[Math.floor(lineB.length * (1 - u))] ?? 0;
        textY[k] = (t - .5) * .24;
      }
    }
    pending = false;
  }

  const stage = canvas.parentElement!;
  let band = 0, centerY = 0;
  let buffer: ImageData;
  let density: Float32Array, warm: Float32Array;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio * 1.3, 2.2, 1590 / w, 1030 / h);
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    if (buffer && buffer.width === width && buffer.height === height) return;
    canvas.width = width;
    canvas.height = height;
    density = new Float32Array(width * height);
    warm = new Float32Array(width * height);
    buffer = ctx.createImageData(width, height);
    band = Math.min(width * 1.05, height * .975);
    centerY = height * .5;
    stage.style.setProperty('--diameter', band / ratio + 'px');
    surface?.resize(Math.min(1550, Math.round(band / ratio * Math.max(1.65, devicePixelRatio))));
    return true;
  }

  function paint(degrees: number, tilt: number, opening: number) {
    if (!buffer || !leaves.length) return;
    lastAngle = degrees;
    lastTilt = tilt;
    lastOpening = opening;
    const { rotation: m, shape: blend, solid } = view(degrees, tilt);
    const opacity = surface?.available() ? solid : 0;
    const reveal = smooth(clamp((opening - .23) / .77));
    stage.style.setProperty('--strength', String(blend * (1 - .63 * opening)));
    silk.style.opacity = String(opacity);
    canvas.style.opacity = String(Math.max(1 - opacity, reveal));
    const { width, height, data } = buffer;
    const scale = Math.min(width * .83, height * 1.7);
    // Keep editing immediate. At a word stop there is no glass to build
    // and no scatter to simulate. Draw the same glyphs at their final size.
    if (!blend) {
      const label = degrees === 0 ? firstWord : replyWord;
      ctx.save();
      const bounds = metrics(ctx, label);
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#0b0d18';
      ctx.translate(width * .5, height * .49);
      ctx.scale(scale * bounds.width / bounds.w, scale * .24 / bounds.h);
      ctx.fillText(label, bounds.m.actualBoundingBoxLeft - bounds.w * .5, bounds.m.actualBoundingBoxAscent - bounds.h * .5);
      ctx.restore();
      return;
    }
    if (!edges.length) {
      edges = silhouette(leaves);
      grid.update(leaves);
      surface?.update(leaves, grid);
    }
    const fit = framing(edges, m);
    motion.seek(opening);
    if (opacity > 0) surface?.render(m, fit);
    if (opacity === 1 && !reveal) return;
    if (pending) weave();

    const angle = degrees * PI / 180;
    const ca = cos(angle), sa = sin(angle);
    const textScale = scale * (1 - blend) / (ca + sa);
    const originY = height * .49 * (1 - blend) + centerY * blend;
    const scatter = 4 * (1 - blend) * blend + 4 * (1 - reveal) * reveal;
    const wind = scatter * band;
    const { phase, arc } = motion;
    density.fill(0);
    warm.fill(0);
    for (let i = 0; i < total; i++) {
      const px = x[i]!, py = y[i]!, pz = z[i]!;
      const second = i % 2 === 1;
      const sample = Math.floor(i / 2) % SAMPLES;
      const j = second ? sample : SAMPLES - 1 - sample;
      const t = phase[j]!, k = j * 4;
      const sx = (px*m[0]! + py*m[3]! + pz*m[6]!) * fit;
      const sy = (px*m[1]! + py*m[4]! + pz*m[7]!) * fit;
      const rx = sx*arc[k]! - sy*arc[k+1]! + openX[i]!*arc[k+2]! - openY[i]!*arc[k+3]!;
      const ry = sx*arc[k+1]! + sy*arc[k]! + openX[i]!*arc[k+3]! + openY[i]!*arc[k+2]!;
      const depth = (px*m[2]! + py*m[5]! + pz*m[8]!) * (1 - t) + openZ[i]! * t;
      // Without WebGL, half the points stay on the open glass leaves.
      const letters = opacity === 0 && (i & 2) ? 0 : reveal;
      const amount = blend * (1 - letters);
      const projection = band * amount * CAMERA_Z / (CAMERA_Z - depth);
      const tx = (firstX[i]! * ca + replyX[i]! * sa) * textScale;
      const ax = second ? replyX[i]! * right.unfoldedWidth : firstX[i]! * left.unfoldedWidth;
      const ay = textY[i]! * .56 + (second ? .097 : -.097);
      const u = width * .5 + tx + rx * projection + windX[i]! * wind + ax * band * letters;
      const v = originY + textY[i]! * scale * (1 - blend) - ry * projection + windY[i]! * wind + ay * band * letters;
      if (u < 0 || u >= width - 1 || v < 0 || v >= height - 1) continue;
      // Distribute each point over four pixels for smooth, subpixel motion.
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
      const o = iy * width + ix, weight = 1 + amount * (mass[i]! * (1 - .95 * depth) - 1);
      const p = (1 - fx) * weight, r = fx * weight;
      const g = clamp(.35 * rx + copper[i]!);
      const a = p * (1 - fy), b = r * (1 - fy), c = p * fy, d = r * fy;
      density[o]! += a;
      density[o + 1]! += b;
      density[o + width]! += c;
      density[o + width + 1]! += d;
      warm[o]! += a * g;
      warm[o + 1]! += b * g;
      warm[o + width]! += c * g;
      warm[o + width + 1]! += d * g;
    }
    const weight = (scale ** 2 * (1 - blend) * 0.82 + band ** 2 * blend * 0.27) / total;
    data.fill(255);
    for (let i = 0; i < density.length; i++) {
      if (!density[i]) continue;
      const k = i * 4, d = density[i]! * weight;
      const alpha = d / (d + 0.22 + scatter * 0.65);
      const heat = warm[i]! / (density[i]! + 0.00001);
      const shine = Math.min(1, blend + scatter) * alpha * (1 - alpha) * 3.95;
      data[k] = 255 - 244 * alpha + shine * (6 + heat * 137);
      data[k + 1] = 255 - 242 * alpha + shine * (2 + heat * 33);
      data[k + 2] = 255 - 231 * alpha + shine * (138 - heat * 121);
    }
    ctx.putImageData(buffer, 0, 0);
    if (opacity === 0 && blend > 0) {
      const radius = band * blend * (.073 - .055 * opening);
      const pearl = ctx.createRadialGradient(width*.5 - radius*.34, centerY - radius*.44, 0, width*.5, centerY, radius);
      pearl.addColorStop(0, 'white');
      pearl.addColorStop(.36, '#abcaff');
      pearl.addColorStop(.66, '#282393');
      pearl.addColorStop(.85, '#ff9261');
      pearl.addColorStop(1, '#28144a');
      ctx.fillStyle = pearl;
      ctx.beginPath();
      ctx.arc(width / 2, centerY, radius, 0, PI * 2);
      ctx.fill();
    }
  }
  return { assemble, paint, resize, dispose: () => surface?.dispose() };
}
