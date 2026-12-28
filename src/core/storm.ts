import { smooth } from './film';

export const RECALL_END = 2.85;

// Time relative to the bolt. The shell can be scrubbed backwards or held
// mid-flight without preserving per-fragment physics between frames.
export function strikeAt(age: number, terminal = false) {
  const t = Math.max(0, Math.min(3, age));
  const recall = terminal ? 1 : 1 - smooth(0.86, RECALL_END, t);
  return {
    flight: (1 - Math.exp(-t * 2.6)) * recall,
    fall: t * t * 0.37 * recall,
    spin: t * recall,
    charge: smooth(-0.45, 0, age) * (1 - smooth(0.04, 0.95, age)),
    bolt: smooth(-0.08, 0.02, age) * Math.exp(-2.45 * t) * (1 - smooth(0.65, 1, t)),
  };
}
