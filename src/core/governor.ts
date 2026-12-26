export interface GovernorConfig {
  levels: readonly number[];
  startLevel: number;
  budgetMs: number;
  dropFactor: number;
  downLoad: number;
  upLoad: number;
  downFrames: number;
  probationFrames: number;
  probationMs: number;
  forgive: number;
  settleFrames: number;
  upAfterMs: number;
  probeBackoff: number;
  maxUpAfterMs: number;
  idleGapMs: number;
}

export interface GovernorSample {
  dtMs: number;
  gpuMs?: number | null;
}

export const DEFAULT_GOVERNOR: Omit<GovernorConfig, 'levels' | 'startLevel'> = {
  budgetMs: 1000 / 60,
  dropFactor: 1.4,
  downLoad: 0.88,
  upLoad: 0.8,
  downFrames: 4,
  probationFrames: 2,
  probationMs: 3000,
  forgive: 0.05,
  settleFrames: 6,
  upAfterMs: 2500,
  probeBackoff: 2,
  maxUpAfterMs: 60000,
  idleGapMs: 250,
};

export class Governor {
  private readonly config: GovernorConfig;
  private current: number;
  private slow = 0;
  private settle = 0;
  private stableMs = 0;
  private upWaitMs: number;
  private sinceUpMs = Number.POSITIVE_INFINITY;
  private gpuEma: number | null = null;

  constructor(config: GovernorConfig) {
    if (config.levels.length === 0) throw new RangeError('levels must not be empty');
    for (let i = 1; i < config.levels.length; i += 1) {
      if ((config.levels[i] ?? 0) <= (config.levels[i - 1] ?? 0)) throw new RangeError('levels must ascend');
    }
    this.config = config;
    this.current = Math.min(Math.max(Math.trunc(config.startLevel), 0), config.levels.length - 1);
    this.upWaitMs = config.upAfterMs;
  }

  get level(): number {
    return this.current;
  }

  get scale(): number {
    return this.config.levels[this.current] ?? 1;
  }

  get gpuLoad(): number | null {
    return this.gpuEma === null ? null : this.gpuEma / this.config.budgetMs;
  }

  pause(frames: number): void {
    this.slow = 0;
    this.stableMs = 0;
    this.settle = Math.max(this.settle, Math.trunc(frames));
  }

  sample(sample: GovernorSample): number {
    const c = this.config;
    const { dtMs } = sample;
    if (!Number.isFinite(dtMs) || dtMs <= 0) return this.current;

    if (dtMs > c.idleGapMs) {
      this.pause(c.settleFrames);
      return this.current;
    }

    const gpuMs = typeof sample.gpuMs === 'number' && Number.isFinite(sample.gpuMs) ? sample.gpuMs : null;
    if (gpuMs !== null) this.gpuEma = this.gpuEma === null ? gpuMs : this.gpuEma * 0.8 + gpuMs * 0.2;

    if (this.settle > 0) {
      this.settle -= 1;
      return this.current;
    }

    this.sinceUpMs += dtMs;
    const inProbation = this.sinceUpMs < c.probationMs;
    if (!inProbation && Number.isFinite(this.sinceUpMs)) {
      this.sinceUpMs = Number.POSITIVE_INFINITY;
      this.upWaitMs = c.upAfterMs;
    }

    const dropped = dtMs > c.budgetMs * c.dropFactor;
    const hot = this.gpuEma !== null && this.gpuEma > c.budgetMs * c.downLoad;

    if (dropped || hot) {
      this.slow += 1;
      this.stableMs = 0;
    } else {
      this.slow = Math.max(0, this.slow - c.forgive);
      this.stableMs += dtMs;
    }

    if (this.slow >= (inProbation ? c.probationFrames : c.downFrames)) {
      if (inProbation) this.upWaitMs = Math.min(this.upWaitMs * c.probeBackoff, c.maxUpAfterMs);
      this.sinceUpMs = Number.POSITIVE_INFINITY;
      if (this.current > 0) this.change(this.current - 1);
      else this.pause(0);
      return this.current;
    }

    if (this.stableMs >= this.upWaitMs && this.current < c.levels.length - 1) {
      if (this.predictedLoad(this.current + 1) <= c.upLoad) {
        this.change(this.current + 1);
        this.sinceUpMs = 0;
      } else {
        this.stableMs = 0;
      }
    }

    return this.current;
  }

  private predictedLoad(next: number): number {
    if (this.gpuEma === null) return 0;
    const ratio = (this.config.levels[next] ?? 1) / this.scale;
    return (this.gpuEma * ratio * ratio) / this.config.budgetMs;
  }

  private change(level: number): void {
    this.current = level;
    this.slow = 0;
    this.stableMs = 0;
    this.settle = this.config.settleFrames;
    this.gpuEma = null;
  }
}
