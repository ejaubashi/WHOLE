import { clamp, type Mark } from '@/core/between';
import { arch, CAMERA_Z, framing, SECTIONS, section, view, type Frame } from '@/core/ribbon';
import { createSurface } from './surface';

const rows = 310;
const columns = 880;
const total = rows * columns;
const textWidth = 2220;
const { sin, cos, PI } = Math;

// Each horizontal slice holds the positions occupied by ink. Use the same
// number of particles per slice, regardless of the length of either word.
function readWord(label: string) {
  const text = document.createElement('canvas');
  text.width = textWidth;
  text.height = rows;
  const ctx = text.getContext('2d', { willReadFrequently: true })!;
  ctx.font = '500 500px "Bodoni Moda", Georgia, serif';
  ctx.letterSpacing = '7px';
  const m = ctx.measureText(label);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  ctx.scale(textWidth / w, rows / h);
  ctx.fillText(label, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  const mask = ctx.getImageData(0, 0, textWidth, rows).data;
  const width = Math.min(1, w / h / 3.2);
  const lines: number[][] = [];
  let ink = 0;
  for (let y = 0; y < rows; y++) {
    const line: number[] = [];
    for (let x = 0; x < textWidth; x++) {
      if (mask[(y * textWidth + x) * 4 + 3]! > 95) line.push(((x + 0.5) / textWidth - 0.5) * width);
    }
    ink += line.length;
    if (line.length) lines.push(line);
  }
  return { label, lines, ink: ink / (textWidth * rows) };
}

export function createField(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, silk: HTMLCanvasElement) {
  let lastAngle = 45, lastTilt = 0;
  const surface = createSurface(silk, () => paint(lastAngle, lastTilt));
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

  let frames: Frame[] = [];
  let left: ReturnType<typeof readWord>;
  let right: ReturnType<typeof readWord>;
  let prepareParticles: (() => void) | null = null;

  function assemble(first: Mark, reply: Mark) {
    const a = first.word || reply.word || 'O';
    const b = reply.word || a;
    if (left?.label !== a) left = readWord(a);
    if (right?.label !== b) right = readWord(b);

    const frame = (u: number) => section(u, first, reply, left.ink, right.ink);
    frames = Array.from({ length: SECTIONS }, (_, i) => frame(i / SECTIONS));
    surface?.update(frames);
    // Drawing over a stroke only needs the mesh until we turn back to a word.
    prepareParticles = () => weave(frame);
  }

  function weave(frame: (u: number) => Frame) {
    // Use two rows of lettering for each strand to double the sample density
    // along the silhouette, while keeping the particle count constant.
    for (let j = 0; j < columns * 2; j++) {
      const { center, across, up, width, hue } = frame((j + .5) / (columns * 2));
      for (let i = 0; i < rows / 2; i++) {
        const k = (i * 2 + j % 2) * columns + Math.floor(j / 2), h = (i + .5) / rows * 4 - 1;
        const w = width * h, bow = width * arch(h);
        x[k] = center[0] + w * across[0] + bow * up[0];
        y[k] = center[1] + w * across[1] + bow * up[1];
        z[k] = center[2] + w * across[2] + bow * up[2];
        mass[k] = (i % 5 === 0 ? 2.85 : .47) * (Math.abs(h) > .982 ? 6 : 1);
        copper[k] = clamp(.43 + 1.94 * x[k]! + .36 * h + .14 * hue);
      }
    }
    for (let row = 0; row < rows; row++) {
      const t = (row + 0.5) / rows;
      const lineA = left.lines[Math.floor(t * left.lines.length)] ?? [];
      const lineB = right.lines[Math.floor(t * right.lines.length)] ?? [];
      const { phase } = frame(t);
      for (let col = 0; col < columns; col++) {
        const k = row * columns + col, u = (col + 0.5) / columns;
        firstX[k] = lineA[Math.floor(lineA.length * u)] ?? 0;
        replyX[k] = lineB[Math.floor(lineB.length * ((phase - u) % 1))] ?? 0;
        textY[k] = (t - 0.5) * 0.24;
      }
    }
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
    band = Math.min(width * 1.1, height * .98);
    centerY = height * .5 - band * .046;
    stage.style.setProperty('--diameter', band / ratio + 'px');
    surface?.resize(Math.min(1550, Math.round(band / ratio * Math.max(2, devicePixelRatio))));
  }

  function paint(degrees: number, tilt: number) {
    if (!buffer) return;
    lastAngle = degrees;
    lastTilt = tilt;
    const { rotation, shape: blend, solid } = view(degrees, tilt);
    const bounds = framing(frames, rotation);
    const opacity = surface?.available() ? solid : 0;
    stage.style.setProperty('--strength', String(blend));
    silk.style.opacity = String(opacity);
    canvas.style.opacity = String(1 - opacity);
    if (opacity > 0) surface?.render(rotation, bounds);
    if (opacity === 1) return;
    if (prepareParticles) {
      prepareParticles();
      prepareParticles = null;
    }

    const { width, height, data } = buffer;
    const angle = degrees * PI / 180;
    const ca = cos(angle), sa = sin(angle);
    const scale = Math.min(width * .83, height * 1.7);
    const textScale = scale * (1 - blend) / (ca + sa), size = band * blend * bounds.scale;
    const originX = width * .5 - bounds.x * size;
    const originY = height * .49 * (1 - blend) + centerY * blend + bounds.y * size;
    const scatter = 4 * (1 - blend) * blend;
    const wind = scatter * band;
    density.fill(0);
    warm.fill(0);
    for (let i = 0; i < total; i++) {
      const px = x[i]!, py = y[i]!, pz = z[i]!;
      const rx = px * rotation[0]! + py * rotation[3]! + pz * rotation[6]!;
      const ry = px * rotation[1]! + py * rotation[4]! + pz * rotation[7]!;
      const depth = px * rotation[2]! + py * rotation[5]! + pz * rotation[8]!;
      const projection = size * CAMERA_Z / (CAMERA_Z - depth);
      const u = originX + (firstX[i]! * ca + replyX[i]! * sa) * textScale + rx * projection + windX[i]! * wind;
      const v = originY + textY[i]! * scale * (1 - blend) - ry * projection + windY[i]! * wind;
      if (u < 0 || u >= width - 1 || v < 0 || v >= height - 1) continue;
      // Distribute each point over four pixels for smooth, subpixel motion.
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
      const o = iy * width + ix, opacity = 1 + blend * (mass[i]! * (1 - .95 * depth) - 1);
      const p = (1 - fx) * opacity, r = fx * opacity;
      const g = clamp(.48 + 1.8 * rx + (copper[i]! - .5) * .54);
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
  }
  return { assemble, paint, resize, dispose: () => surface?.dispose() };
}
