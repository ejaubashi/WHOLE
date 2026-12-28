import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DURATION, filmAt, SHOT_SECONDS, STUDIES, timecode } from '@/core/film';
import { Icon } from './Icons';
import { ScenePreview } from './Scenes';

interface Props {
  time: number;
  paused: boolean;
  onToggle(): void;
  onSeek(seconds: number): void;
  onExit(): void;
}

export function Film({ time, paused, onToggle, onSeek, onExit }: Props) {
  const { study, index, complete } = filmAt(time);
  const control = useRef<HTMLButtonElement>(null);
  const [idle, setIdle] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const keydown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') onExit();
    if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      if (!event.repeat) onToggle();
    }
  });

  useEffect(() => {
    control.current?.focus({ preventScroll: true });
    const handle = (event: KeyboardEvent) => keydown(event);
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, []);

  useEffect(() => {
    if (paused) return;
    const hide = () => setIdle(true);
    let timer = window.setTimeout(hide, 3200);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, 3200);
    };
    document.addEventListener('pointermove', wake);
    document.addEventListener('pointerdown', wake);
    document.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointermove', wake);
      document.removeEventListener('pointerdown', wake);
      document.removeEventListener('keydown', wake);
    };
  }, [paused]);

  function previewAt(event: PointerEvent<HTMLInputElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const progress = (event.clientX - left - 6) / (width - 12);
    setPreview(Math.min(DURATION, Math.max(0, Math.floor(progress * DURATION))));
  }

  return (
    <footer className="transport" aria-label="Film controls" data-idle={idle && !paused}>
      <button ref={control} type="button" className="round" onClick={onToggle}
        aria-label={complete ? 'Replay film' : paused ? 'Resume film' : 'Pause film'}>
        <Icon name={complete ? 'replay' : paused ? 'play' : 'pause'} />
      </button>
      <span className="chapter" aria-live="polite">
        <small>{String(index + 1).padStart(2, '0')}</small> {study.word}
      </span>
      <div className="timeline">
        <span>{timecode(time)}</span>
        <div className="track">
          <div className="elapsed" style={{ width: `${100 * time / DURATION}%` }} />
          {STUDIES.slice(1).map(({ path }, i) => (
            <i key={path} style={{ left: `${100 * (i + 1) * SHOT_SECONDS / DURATION}%` }} />
          ))}
          <input type="range" min={0} max={DURATION} step="0.1" value={time}
            aria-label="Film position" aria-valuetext={`${study.word}, ${timecode(time)}`}
            onPointerMove={previewAt} onPointerDown={previewAt} onPointerLeave={() => setPreview(null)}
            onChange={(event) => onSeek(event.target.valueAsNumber)} />
          {preview !== null && (
            <span className="seek-preview" style={{ '--position': `${100 * preview / DURATION}%` } as CSSProperties}>
              <ScenePreview study={filmAt(preview).study} label={timecode(preview)} />
            </span>
          )}
        </div>
        <span>{timecode(DURATION)}</span>
      </div>
      <button type="button" className="exit-film" onClick={onExit}>
        Exit film <Icon name="close" size={18} />
      </button>
    </footer>
  );
}
