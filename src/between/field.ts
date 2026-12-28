import { clamp, section, smooth, type Mark } from '@/core/between';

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

export function createField(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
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

  let left: ReturnType<typeof readWord> | undefined;
  let right: ReturnType<typeof readWord> | undefined;

  function assemble(first: Mark, reply: Mark) {
    const a = first.word || reply.word || 'O';
    const b = reply.word || a;
    if (left?.label !== a) left = readWord(a);
    if (right?.label !== b) right = readWord(b);

    // Sweep each row across the width of the band. The half twist reverses
    // both the profile and the pigment at the seam.
    for (let j = 0; j < columns; j++) {
      const curve = section((j + 0.5) / columns, first.stroke, reply.stroke, left.ink, right.ink);
      const { q, twist, width, radius, wave, sheen } = curve;
      const sf = sin(twist), cf = cos(twist), cq = cos(q), sq = sin(q);
      const arch = 0.48 * sin(q * 0.5), hue = 0.46 * sin(q * 2 + 2), tint = 0.78 * cos(q * 0.5);
      for (let i = 0; i < rows; i++) {
        const k = i * columns + j, h = (i + 0.5) / rows * 2 - 1;
        const w = width * h, bow = width * (1 - h * h) * arch;
        const r = radius + w * cf - bow * sf;
        x[k] = r * (cq * 0.82 + sq * 0.57);
        y[k] = r * (sq * 0.82 - cq * 0.57);
        z[k] = wave + w * sf + bow * cf;
        const fine = i % 9 === 0 ? 2.9 : 0.53;
        mass[k] = fine * (Math.abs(h) > 0.98 ? 8.7 : 1) * (0.43 + 0.58 * sheen);
        copper[k] = clamp(0.29 + tint * h + hue);
      }
    }
    for (let row = 0; row < rows; row++) {
      const t = (row + 0.5) / rows;
      const lineA = left.lines[Math.floor(t * left.lines.length)] ?? [];
      const lineB = right.lines[Math.floor(t * right.lines.length)] ?? [];
      const { phase } = section(t, first.stroke, reply.stroke, left.ink, right.ink);
      for (let col = 0; col < columns; col++) {
        const k = row * columns + col, u = (col + 0.5) / columns;
        firstX[k] = lineA[Math.floor(lineA.length * u)] ?? 0;
        replyX[k] = lineB[Math.floor(lineB.length * ((phase - u) % 1))] ?? 0;
        textY[k] = (t - 0.5) * 0.24;
      }
    }
  }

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
  }

  function paint(degrees: number) {
    if (!buffer) return;
    const { width, height, data } = buffer;
    const angle = degrees * PI / 180;
    const blend = smooth(clamp(Math.min(degrees, 90 - degrees) / 24));
    const ca = cos(angle), sa = sin(angle), cp = cos(0.76), sp = sin(0.76);
    const scale = Math.min(width * 0.83, height * 1.7), band = Math.min(width * 0.94, height * 0.95);
    const textScale = scale * (1 - blend) / (ca + sa), size = band * blend;
    const turn = (degrees - 45) * 0.041, sn = sin(turn), cs = cos(turn);
    const scatter = 4 * (1 - blend) * blend;
    const wind = scatter * band;
    canvas.parentElement!.style.setProperty('--strength', String(blend * 0.92));
    canvas.parentElement!.style.setProperty('--base', Math.max(3, 47 - 44 * band / height) + '%');

    density.fill(0);
    warm.fill(0);
    for (let i = 0; i < total; i++) {
      const rotatedX = x[i]! * cs + z[i]! * sn, depth = z[i]! * cs - x[i]! * sn;
      const u = width * 0.5 + (firstX[i]! * ca + replyX[i]! * sa) * textScale + rotatedX * size + windX[i]! * wind;
      const v = height * 0.49 + textY[i]! * scale * (1 - blend) + (y[i]! * cp + depth * sp) * size + windY[i]! * wind;
      if (u < 0 || u >= width - 1 || v < 0 || v >= height - 1) continue;
      // Distribute each point over four pixels for smooth, subpixel motion.
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
      const o = iy * width + ix, opacity = 1 + blend * (mass[i]! - 1);
      const p = (1 - fx) * opacity, r = fx * opacity, g = copper[i]!;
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
    const weight = (scale ** 2 * (1 - blend) * 0.82 + band ** 2 * blend * 0.22) / total;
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
  return { assemble, paint, resize };
}
