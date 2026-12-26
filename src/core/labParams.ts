export interface LabParams {
  backend: 'auto' | 'webgpu' | 'webgl';
  host: 'main' | 'worker';
  particles: number | null;
  scale: number | null;
  loadMs: number;
  durationS: number;
  report: string | null;
  hud: boolean;
  wideGamut: boolean;
}

const num = (raw: string | null, min: number, max: number): number | null => {
  if (raw === null || raw.trim() === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.min(Math.max(v, min), max) : null;
};

export function parseLabParams(search: string): LabParams {
  const q = new URLSearchParams(search);
  const backend = q.get('backend');
  const report = q.get('report');
  return {
    backend: backend === 'webgpu' || backend === 'webgl' ? backend : 'auto',
    host: q.get('host') === 'worker' ? 'worker' : 'main',
    particles: num(q.get('n'), 1, 1e7),
    scale: num(q.get('scale'), 0.1, 1),
    loadMs: num(q.get('load'), 0, 100) ?? 0,
    durationS: num(q.get('dur'), 0, 600) ?? 0,
    report: report !== null && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(report) ? report : null,
    hud: q.get('hud') !== '0',
    wideGamut: q.get('p3') !== '0',
  };
}
