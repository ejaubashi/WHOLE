import { useEffect, useEffectEvent, useRef } from 'react';
import { DURATION, filmAt, SHOT_SECONDS, STUDIES, timecode } from '@/core/film';
import { Icon } from './Icons';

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

  return (
    <footer className="transport" aria-label="Film controls">
      <button ref={control} type="button" className="round" onClick={onToggle}
        aria-label={complete ? 'Replay film' : paused ? 'Resume film' : 'Pause film'}>
        <Icon name={complete ? 'replay' : paused ? 'play' : 'pause'} />
      </button>
      <span className="chapter" aria-live="polite">
        <span>0{index + 1}</span> {study.word}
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
            onChange={(event) => onSeek(event.target.valueAsNumber)} />
        </div>
        <span>{timecode(DURATION)}</span>
      </div>
      <button type="button" className="exit-film" onClick={onExit}>
        Exit film <Icon name="close" size={18} />
      </button>
    </footer>
  );
}
