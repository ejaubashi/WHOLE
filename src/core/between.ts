export type Mark = { word: string; stroke: number[] };
export type Piece = { first: Mark; reply?: Mark };
export const SAMPLES = 57;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const quantize = (x: number) => Math.round((clamp(x, -1, 1) + 1) * 31);
const value = (index: number) => (index - 31) / 31;

export function gesture(phase: number, reply: boolean) {
  return Array.from({ length: SAMPLES }, (_, i) => {
    const height = reply
      ? 0.52 * Math.sin(i * 0.113 - 1.6 + phase) + 0.22 * Math.cos(i * 0.294 - phase)
      : 0.42 * Math.sin(i * 0.157 + phase) + 0.29 * Math.sin(i * 0.32 + 0.35 - phase);
    return value(quantize(height));
  });
}

export type Point = { index: number; height: number };

// Fill the gap between pointer samples even on a fast pass or a reverse stroke.
export function draw(stroke: number[], point: Point, from: Point = point) {
  const next = stroke.slice();
  const steps = Math.abs(point.index - from.index);
  for (let i = 0; i <= steps; i++) {
    const height = steps ? from.height + (point.height - from.height) * i / steps : point.height;
    next[from.index + Math.sign(point.index - from.index) * i] = value(quantize(height));
  }
  return next;
}

// The entire message lives in the URL fragment. A one-mark link invites a
// response. A two-mark link opens the finished piece on a different device.
export function fragment({ first, reply }: Piece) {
  const encode = (m: Mark) => m.word + '.' + m.stroke.map(x => alphabet[quantize(x)]).join('');
  return '#1.' + encode(first) + (reply ? '.' + encode(reply) : '');
}

export function readPiece(hash: string): Piece | null {
  if (hash.length > 140) return null;
  const parts = hash.split('.');
  if (parts[0] !== '#1' || (parts.length !== 3 && parts.length !== 5)) return null;
  function decode(word: string, line: string) {
    if (!/^[A-Z0-9]{1,6}$/.test(word) || line.length !== SAMPLES) return null;
    const samples = Array.from(line, c => alphabet.indexOf(c));
    if (samples.some(n => n < 0 || n > 62)) return null;
    return { word, stroke: samples.map(value) };
  }
  const first = decode(parts[1]!, parts[2]!);
  if (!first) return null;
  if (parts.length === 3) return { first };
  const reply = decode(parts[3]!, parts[4]!);
  return reply ? { first, reply } : null;
}

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const PLAY_SECONDS = 10.5;

export function filmAngle(time: number) {
  if (time < 0.82) return 0;
  if (time < 3.54) return 45 * smooth((time - 0.82) / 2.72);
  if (time < 4.2) return 45;
  if (time < 6.92) return 45 + 45 * smooth((time - 4.2) / 2.72);
  if (time < 8.05) return 90;
  return 90 - 45 * smooth(clamp((time - 8.05) / 2.45));
}

// Both hands bend the same ribbon, and each word changes its proportions.
export function section(u: number, first: number[], reply: number[], inkA: number, inkB: number) {
  const sample = (stroke: number[]) => {
    const p = u * (SAMPLES - 1);
    const i = Math.floor(p);
    return stroke[i]! + (stroke[Math.min(SAMPLES - 1, i + 1)]! - stroke[i]!) * (p - i);
  };
  const { sin, cos, PI } = Math;
  const q = u * 2 * PI, ease = sin(PI * u) ** 2;
  const a = sample(first), b = sample(reply);
  const twist = q * 1.5 + 0.69 * sin(2 * q - 0.6) + (a * 1.35 - b * 1.7) * ease;
  return {
    q, twist, phase: 2.06 + 0.14 * a + 0.12 * b,
    radius: 0.29 + 0.04 * cos(q * 3 - 0.4) + 0.097 * a * ease + 0.09 * (inkA - 0.23) * sin(q * 4),
    wave: 0.15 * sin(q * 2 - 0.55) + 0.096 * b * ease + 0.14 * (inkB - 0.21) * cos(q * 3),
    width: 0.131 + 0.026 * cos(3 * q + 0.2) + 0.04 * b * ease,
    sheen: 0.12 + 0.83 * (0.5 + 0.5 * cos(q * 3 - 0.35 + b * ease * 1.4)) ** 1.7,
  };
}
