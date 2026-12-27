'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { neighbour, STUDIES, studyAt, SUN_START } from '@/core/studio';
import { Icon, Mark } from './Icons';
import { Stage, type StageStatus } from './Stage';

const subscribeFullscreen = (callback: () => void) => {
  document.addEventListener('fullscreenchange', callback);
  return () => document.removeEventListener('fullscreenchange', callback);
};

type Panel = 'light' | 'type';

export function Studio({ children }: { children: ReactNode }) {
  const study = studyAt(usePathname());
  const [words, setWords] = useState<Record<string, string>>({});
  const [frozen, setFrozen] = useState(false);
  const [angle, setAngle] = useState(SUN_START);
  const [replay, setReplay] = useState(0);
  const [status, setStatus] = useState<StageStatus>('loading');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [denied, setDenied] = useState(false);
  const fullscreen = useSyncExternalStore(subscribeFullscreen,
    () => document.fullscreenElement ? 'active' : document.fullscreenEnabled ? 'enabled' : 'off',
    () => 'off');
  const expanded = fullscreen === 'active';
  const dock = useRef<HTMLDivElement>(null);
  const about = useRef<HTMLDialogElement>(null);
  const word = words[study.path] || study.word;
  const settings = useMemo(() => ({ study, word, frozen, angle, replay }), [study, word, frozen, angle, replay]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setFrozen(preference.matches);
    syncMotion();
    preference.addEventListener('change', syncMotion);
    return () => {
      preference.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!panel) return;
    const toolbar = dock.current;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !toolbar?.contains(event.target)) setPanel(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPanel(null);
        toolbar?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
      }
    };
    const input = toolbar?.querySelector('input');
    if (panel === 'type') input?.select();
    input?.focus();
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [panel]);

  function changeWord(value: string) {
    setWords({ ...words, [study.path]: value.trim() });
    setPanel(null);
    dock.current?.querySelector<HTMLButtonElement>('.type-button')?.focus();
  }

  return (
    <main className="studio">
      {children}
      <header className="mast">
        <Link href="/" className="brand" aria-label="Whole home"><Mark />WHOLE</Link>
        <div className="utilities">
          <button type="button" className="about-button" onClick={() => about.current?.showModal()}>
            About <Icon name="diagonal" size={16} />
          </button>
          {fullscreen !== 'off' && !denied && (
            <button type="button" className="round" aria-label={expanded ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={async () => {
                if (expanded) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen().catch(() => setDenied(true));
              }}>
              <Icon name={expanded ? 'shrink' : 'expand'} size={19} />
            </button>
          )}
        </div>
      </header>

      <Stage settings={settings} status={status} onStatus={setStatus} />

      <footer className="controls">
        {status !== 'poster' ? (
          <>
            <div className="hint" aria-live="polite">
              <Icon name={frozen ? 'pause' : 'drag'} size={19} />
              {frozen ? 'Motion paused' : 'Drag to sculpt'}
            </div>
            <div className="dock" ref={dock}>
              <div className="tools" role="group" aria-label="Sculpture controls">
                <button type="button" onClick={() => { setFrozen(!frozen); setPanel(null); }}>
                  <Icon name={frozen ? 'play' : 'pause'} size={18} />
                  {frozen ? 'Resume' : 'Freeze'}
                </button>
                <span className="divider" />
                <button type="button" aria-expanded={panel === 'light'} onClick={() => setPanel(panel === 'light' ? null : 'light')}>
                  <Icon name="sun" />Light
                </button>
                <span className="divider" />
                <button type="button" className="type-button" title="Change text" aria-label="Change text, Aa" aria-expanded={panel === 'type'}
                  onClick={() => setPanel(panel === 'type' ? null : 'type')}>Aa</button>
                <span className="divider" />
                <button type="button" title="Replay pour" aria-label="Replay pour"
                  onClick={() => { setReplay(replay + 1); setFrozen(false); setPanel(null); }}>
                  <Icon name="replay" />
                </button>
              </div>

              {panel === 'light' && (
                <div className="popover">
                  <div className="panel-row">
                    <label htmlFor="angle">Sun angle</label>
                    <output htmlFor="angle">{angle}°</output>
                    <button type="button" onClick={() => setAngle(SUN_START)}>Reset</button>
                  </div>
                  <input id="angle" type="range" min="0" max="360" value={angle}
                    onChange={(event) => setAngle(event.target.valueAsNumber)} />
                </div>
              )}
              {panel === 'type' && (
                <form className="popover" onSubmit={(event) => {
                  event.preventDefault();
                  changeWord(String(new FormData(event.currentTarget).get('word')));
                }}>
                  <div className="panel-row">
                    <label htmlFor="word">Say something</label>
                    <button type="button" onClick={() => changeWord('')}>Reset</button>
                  </div>
                  <div className="panel-row">
                    <input key={study.path} id="word" name="word" maxLength={10} defaultValue={word} autoComplete="off" />
                    <button type="submit" className="apply">Apply</button>
                  </div>
                </form>
              )}
            </div>
          </>
        ) : <div className="hint">Still edition</div>}
        <nav className="pager" aria-label="Studies">
          <span className="count" aria-live="polite">
            <span className="sr-only">{study.word}, study </span>
            0{STUDIES.indexOf(study) + 1}<span className="slash">/</span><span className="total">0{STUDIES.length}</span>
          </span>
          {([-1, 1] as const).map((step) => {
            const next = neighbour(study, step);
            return (
              <Link key={step} href={next.path} className="round" scroll={false}
                aria-label={`${step === 1 ? 'Next' : 'Previous'} study, ${next.word}`}>
                <Icon name={step === 1 ? 'next' : 'prev'} />
              </Link>
            );
          })}
        </nav>
      </footer>

      <dialog ref={about} aria-labelledby="about-title"
        onClick={(event) => { if (event.target === event.currentTarget) about.current?.close(); }}>
        <article>
          <div className="panel-row">
            <Mark />
            <button type="button" className="round" aria-label="Close" onClick={() => about.current?.close()}><Icon name="close" /></button>
          </div>
          <h2 id="about-title">Whole</h2>
          <p>One body of liquid light, seen through three words. Move between them and the same drop keeps falling, folding and catching the sun.</p>
          {status === 'poster' ? <p>This browser is showing stills from the three studies.</p> : (
            <p>Drag the glass or focus it and hold an arrow key. Freeze a fold, move the light across it, or use Aa to put your own word behind the lens.</p>
          )}
        </article>
      </dialog>
    </main>
  );
}
