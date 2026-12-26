export const TARGET_MS = 1000 / 60;

export interface FramePlan {
  stride: number;
  budgetMs: number;
}

export function refreshIntervalMs(intervals: readonly number[]): number {
  const valid = intervals.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (valid.length === 0) return TARGET_MS;
  const picked = valid[Math.floor((valid.length - 1) * 0.25)] ?? TARGET_MS;
  return Math.min(Math.max(picked, 4), 100);
}

export function framePlan(refreshMs: number): FramePlan {
  const stride = Math.max(1, Math.floor(TARGET_MS / refreshMs + 0.25));
  const paced = refreshMs * stride;
  return { stride, budgetMs: paced <= TARGET_MS * 1.06 ? TARGET_MS : paced };
}
