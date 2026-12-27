'use client';

import Image from 'next/image';
import { useEffect, useEffectEvent, useRef, type PointerEvent } from 'react';
import { POUR_SECONDS, type StudioSettings } from '@/core/studio';
import type { Engine } from '@/engine/createEngine';
import { createLettering } from './lettering';

export type StageStatus = 'loading' | 'live' | 'poster';

interface Props {
  settings: StudioSettings;
  status: StageStatus;
  onStatus(status: StageStatus): void;
}

const keys = new Map<string, readonly [number, number]>([
  ['ArrowLeft', [-0.24, 0]], ['ArrowRight', [0.24, 0]],
  ['ArrowUp', [0, 0.24]], ['ArrowDown', [0, -0.24]],
]);

export function Stage({ settings, status, onStatus }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const current = useEffectEvent(() => settings);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    let cancelled = false;
    const canvas = document.createElement('canvas');
    const observer = new ResizeObserver(() => {
      engine.current?.resize(element.clientWidth, element.clientHeight, window.devicePixelRatio);
    });

    function stop() {
      cancelled = true;
      observer.disconnect();
      engine.current?.dispose();
      engine.current = null;
      canvas.remove();
    }

    function fail(error: unknown) {
      if (cancelled) return;
      console.warn('Using the still composition.', error);
      stop();
      onStatus('poster');
    }

    async function start(target: HTMLDivElement) {
      const { createEngine } = await import('@/engine/createEngine');
      if (cancelled) return;
      target.appendChild(canvas);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Running the particle grid on a software WebGPU adapter can stall or
      // lose the device. Keep the analytic surface for these machines.
      const adapter = reduced ? null : await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
      if (cancelled) return;
      const created = await createEngine({
        canvas,
        width: target.clientWidth,
        height: target.clientHeight,
        dpr: window.devicePixelRatio,
        options: {
          mobile: window.matchMedia('(pointer: coarse)').matches,
          backend: !adapter || adapter.info?.isFallbackAdapter ? 'webgl' : 'auto',
          wideGamut: false,
          fixedScale: reduced ? 1 : null,
          particles: null,
        },
        studio: {
          settings: current(),
          lettering: createLettering(),
          onError: fail,
          onDraw(seconds) {
            if (cancelled) return;
            if (!canvas.dataset.backend) {
              canvas.dataset.backend = created.info.backend;
              onStatus('live');
            }
            const phase = seconds < POUR_SECONDS ? 'pour' : 'settled';
            if (canvas.dataset.phase !== phase) canvas.dataset.phase = phase;
          },
        },
      });
      if (cancelled) {
        created.dispose();
        return;
      }
      engine.current = created;
      created.configure(current());
      observer.observe(target);
    }

    start(element).catch(fail);
    return stop;
  }, [onStatus]);

  useEffect(() => {
    engine.current?.configure(settings);
  }, [settings]);

  const poster = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/${settings.study.word.toLowerCase()}`;
  const interactive = status === 'live' && !settings.frozen;

  function point(x: number, y: number, active: boolean) {
    engine.current?.pointer({ x, y, active, epochMs: performance.timeOrigin + performance.now() });
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!interactive || !event.isPrimary || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    point(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2, true);
  }

  const release = () => point(0, 0, false);
  return (
    <div
      ref={stage}
      className="stage"
      data-status={status}
      role="group"
      aria-label={interactive ? `Liquid sculpture, ${settings.word}. Drag or hold an arrow key to sculpt.` : `Still liquid sculpture, ${status === 'poster' ? settings.study.word : settings.word}.`}
      tabIndex={interactive ? 0 : undefined}
      onPointerDown={(event) => {
        if (!interactive || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag(event);
      }}
      onPointerMove={drag}
      onLostPointerCapture={release}
      onBlur={release}
      onKeyDown={(event) => {
        const pos = keys.get(event.key);
        if (!interactive || !pos) return;
        event.preventDefault();
        point(pos[0], pos[1], true);
      }}
      onKeyUp={(event) => { if (keys.has(event.key)) release(); }}
    >
      {status === 'poster' ? (
        <picture>
          <source media="(orientation: portrait)" srcSet={`${poster}-portrait.webp`} />
          <Image className="poster" src={`${poster}.webp`} alt="" loading="eager" fill unoptimized />
        </picture>
      ) : null}
      {status === 'loading' ? <div aria-hidden="true" className="first-word">{settings.word}</div> : null}
    </div>
  );
}
