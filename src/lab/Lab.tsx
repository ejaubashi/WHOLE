'use client';

import { useEffect, useRef, useState } from 'react';
import { parseLabParams, type LabParams } from '@/core/labParams';
import type { EngineHost, EngineInfo, EngineOptions, EngineStats } from '@/core/protocol';
import { createMainHost } from '@/host/mainHost';
import { createWorkerHost, workerRenderingSupported } from '@/host/workerHost';

interface LabResult {
  params: LabParams;
  info: EngineInfo;
  mode: 'main' | 'worker';
  stats: EngineStats;
  userAgent: string;
}

declare global {
  interface Window {
    __wholeResult?: LabResult;
    __wholeError?: string;
  }
}

type Status =
  | { kind: 'starting' }
  | { kind: 'running'; info: EngineInfo; mode: 'main' | 'worker'; stats: EngineStats | null }
  | { kind: 'failed'; message: string };

const WARMUP_MS = 3000;

const isMobile = (): boolean =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

export function Lab() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'starting' });
  const [showHud, setShowHud] = useState(true);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;

    const params = parseLabParams(window.location.search);
    setShowHud(params.hud);
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    canvas.setAttribute('aria-label', 'Liquid simulation prototype');
    stage.appendChild(canvas);

    let host: EngineHost | null = null;
    let cancelled = false;
    const timers: number[] = [];
    let loadFrame = 0;

    const size = () => ({ width: stage.clientWidth, height: stage.clientHeight, dpr: window.devicePixelRatio || 1 });
    const options: EngineOptions = {
      backend: params.backend,
      particles: params.particles,
      fixedScale: params.scale,
      mobile: isMobile(),
      wideGamut: params.wideGamut && window.matchMedia('(color-gamut: p3)').matches,
    };

    const start = async (): Promise<EngineHost> => {
      const { width, height, dpr } = size();
      if (params.host === 'worker' && workerRenderingSupported()) {
        return createWorkerHost(canvas, width, height, dpr, options);
      }
      return createMainHost(canvas, width, height, dpr, options);
    };

    const onPointer = (event: PointerEvent): void => {
      if (host === null) return;
      const rect = canvas.getBoundingClientRect();
      const leaving = event.type === 'pointerleave' || event.type === 'pointercancel' || (event.type === 'pointerup' && event.pointerType !== 'mouse');
      host.pointer({
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
        active: !leaving,
        epochMs: performance.timeOrigin + event.timeStamp,
      });
    };
    const pointerEvents = ['pointermove', 'pointerdown', 'pointerup', 'pointerleave', 'pointercancel'] as const;
    for (const name of pointerEvents) canvas.addEventListener(name, onPointer);

    const observer = new ResizeObserver(() => {
      const { width, height, dpr } = size();
      host?.resize(width, height, dpr);
    });

    start()
      .then((created) => {
        if (cancelled) {
          created.dispose();
          return;
        }
        host = created;
        observer.observe(stage);
        setStatus({ kind: 'running', info: created.info, mode: created.mode, stats: null });
        timers.push(
          window.setInterval(() => {
            setStatus({ kind: 'running', info: created.info, mode: created.mode, stats: created.stats() });
          }, 250),
        );

        if (params.loadMs > 0) {
          const burn = (): void => {
            const until = performance.now() + params.loadMs;
            while (performance.now() < until);
            loadFrame = requestAnimationFrame(burn);
          };
          loadFrame = requestAnimationFrame(burn);
        }

        if (params.durationS > 0) {
          timers.push(window.setTimeout(() => created.resetStats(), WARMUP_MS));
          timers.push(
            window.setTimeout(() => {
              const stats = created.stats();
              if (stats === null) return;
              const result: LabResult = { params, info: created.info, mode: created.mode, stats, userAgent: navigator.userAgent };
              window.__wholeResult = result;
              if (params.report !== null) {
                navigator.sendBeacon(params.report, JSON.stringify(result));
                created.dispose();
                host = null;
              }
            }, WARMUP_MS + params.durationS * 1000 + 300),
          );
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        window.__wholeError = message;
        if (params.report !== null) navigator.sendBeacon(params.report, JSON.stringify({ error: message }));
        if (!cancelled) setStatus({ kind: 'failed', message });
      });

    return () => {
      cancelled = true;
      observer.disconnect();
      for (const id of timers) {
        window.clearInterval(id);
        window.clearTimeout(id);
      }
      cancelAnimationFrame(loadFrame);
      for (const name of pointerEvents) canvas.removeEventListener(name, onPointer);
      host?.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div ref={stageRef} style={{ position: 'fixed', inset: 0, background: '#fff', overflow: 'hidden' }}>
      {showHud ? <Hud status={status} /> : null}
    </div>
  );
}

const fmt = (value: number, digits = 1): string => value.toFixed(digits);

function Hud({ status }: { status: Status }) {
  const lines: string[] = [];
  if (status.kind === 'starting') lines.push('starting');
  if (status.kind === 'failed') lines.push(`failed: ${status.message}`);
  if (status.kind === 'running') {
    const { info, mode, stats } = status;
    lines.push(`${info.backend} / ${mode} thread / ${info.tier} / ${info.colorSpace}`);
    lines.push(info.particles > 0 ? `${info.particles.toLocaleString('en')} particles, grid ${info.grid}` : 'glass body, no particles');
    if (stats !== null) {
      const f = stats.frames;
      const cap = stats.budgetMs > 17 ? `   browser caps frames at ${fmt(1000 / stats.budgetMs, 0)} fps` : '';
      lines.push(`${fmt(f.fps)} fps   dropped ${fmt(f.droppedRatio * 100)}%${cap}`);
      lines.push(`frame ms  p50 ${fmt(f.frameMs.p50)}  p95 ${fmt(f.frameMs.p95)}  p99 ${fmt(f.frameMs.p99)}`);
      lines.push(`gpu ${stats.gpuMs === null ? 'n/a' : `${fmt(stats.gpuMs)} ms submit to done`}   cpu p95 ${fmt(stats.cpuMs.p95)} ms`);
      lines.push(`surface ${stats.surfaceWidth}x${stats.surfaceHeight} (x${fmt(stats.scale, 2)})  canvas ${stats.canvasWidth}x${stats.canvasHeight}`);
      lines.push(stats.latencyMs.count > 0 ? `input to frame  p50 ${fmt(stats.latencyMs.p50)}  p95 ${fmt(stats.latencyMs.p95)} ms` : 'input to frame  move the pointer');
    }
  }
  return (
    <pre
      style={{
        position: 'absolute',
        top: 12,
        left: 12,
        zIndex: 1,
        margin: 0,
        padding: '10px 12px',
        font: '12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace',
        color: '#111',
        background: 'rgba(255,255,255,0.86)',
        border: '1px solid rgba(0,0,0,0.12)',
        borderRadius: 6,
        pointerEvents: 'none',
      }}
    >
      {lines.join('\n')}
    </pre>
  );
}
