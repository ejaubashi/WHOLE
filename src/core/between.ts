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
export const PLAY_SECONDS = 14.5;

// Pause over the shared view long enough for the letter to open and close.
export function filmOpening(time: number) {
  return smooth(clamp(Math.min(time - 3.65, 8.06 - time) / 1.14));
}

export function filmAngle(time: number) {
  if (time < 0.82) return 0;
  if (time < 3.54) return 45 * smooth((time - 0.82) / 2.72);
  if (time < 8.2) return 45;
  if (time < 10.92) return 45 + 45 * smooth((time - 8.2) / 2.72);
  if (time < 12.05) return 90;
  return 90 - 45 * smooth(clamp((time - 12.05) / 2.45));
}
