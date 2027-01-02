import { useEffect, useRef, useState } from 'react';
import { SUN_START } from '@/core/studio';
import { Icon } from './Icons';

interface Props {
  angle: number;
  onAngle(value: number): void;
  word: string;
  onWord(value: string): void;
  lettering: boolean;
  onLettering(): void;
  frozen: boolean;
  onToggle(): void;
  replayLabel: string;
  onReplay(): void;
}

export function Tools({ angle, onAngle, word, onWord, lettering, onLettering, frozen, onToggle, replayLabel, onReplay }: Props) {
  const [panel, setPanel] = useState<'light' | 'type' | null>(null);
  const dock = useRef<HTMLDivElement>(null);

  function close() {
    dock.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
    setPanel(null);
  }

  useEffect(() => {
    if (!panel) return;
    const toolbar = dock.current;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !toolbar?.contains(event.target)) setPanel(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const input = toolbar?.querySelector('input');
    input?.focus({ preventScroll: true });
    if (panel === 'type') input?.select();
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [panel]);

  return (
    <div className="dock" ref={dock}>
      <div className="tools" role="group" aria-label="Sculpture controls">
        <button type="button" aria-label={frozen ? 'Resume' : 'Freeze'} data-tip={frozen ? 'Resume' : 'Freeze'}
          onClick={() => { setPanel(null); onToggle(); }}>
          <Icon name={frozen ? 'play' : 'pause'} size={18} />
        </button>
        <span className="divider" />
        <button type="button" aria-label="Light" data-tip="Light" aria-expanded={panel === 'light'}
          aria-controls={panel === 'light' ? 'light-panel' : undefined}
          onClick={() => setPanel(panel === 'light' ? null : 'light')}>
          <Icon name="sun" size={21} />
        </button>
        <button type="button" className="type-button" aria-label="Change text, Aa" data-tip="Change text"
          data-lettering={lettering ? 'on' : 'off'}
          aria-expanded={panel === 'type'} aria-controls={panel === 'type' ? 'type-panel' : undefined}
          onClick={() => setPanel(panel === 'type' ? null : 'type')}>Aa</button>
        <button type="button" aria-label={replayLabel} data-tip={replayLabel}
          onClick={() => { setPanel(null); onReplay(); }}>
          <Icon name="replay" />
        </button>
      </div>
      {panel === 'light' && (
        <div className="popover" id="light-panel">
          <div className="panel-row">
            <label htmlFor="angle">Light angle</label>
            <output htmlFor="angle">{angle}°</output>
            <button type="button" onClick={() => onAngle(SUN_START)}>Reset</button>
          </div>
          <div className="panel-row angle-slider">
            <Icon name="sun" size={16} />
            <input id="angle" type="range" min={0} max={360} value={angle}
              aria-valuetext={`${angle} degrees`} onChange={(event) => onAngle(event.target.valueAsNumber)} />
            <span className="compass" style={{ transform: `rotate(${-angle}deg)` }}><Icon name="next" size={17} /></span>
          </div>
        </div>
      )}
      {panel === 'type' && (
        <form className="popover" id="type-panel" onSubmit={(event) => {
          event.preventDefault();
          onWord(String(new FormData(event.currentTarget).get('word')).trim());
          close();
        }}>
          <div className="panel-row">
            <label htmlFor="word">Change text</label>
            <button type="button" onClick={() => { onWord(''); close(); }}>Reset</button>
          </div>
          <div className="panel-row">
            <input id="word" name="word" maxLength={10} defaultValue={word} placeholder="Your text" autoComplete="off" aria-describedby="limit" />
            <button type="submit" className="apply">Apply</button>
          </div>
          <div className="panel-row">
            <small id="limit">Up to 10 characters</small>
            {word && <button type="button" onClick={() => { onLettering(); close(); }}>
              {lettering ? 'Hide lettering' : 'Show lettering'}
            </button>}
          </div>
        </form>
      )}
    </div>
  );
}
