'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { neighbour, studyAt, SUN_START } from '@/core/studio';
import { DURATION, STUDIES, timecode } from '@/core/film';
import { Film } from './Film';
import { Scenes } from './Scenes';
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
  const [cue, setCue] = useState<{ from: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(0);
  const play = useRef<HTMLButtonElement>(null);
  const [denied, setDenied] = useState(false);
  const fullscreen = useSyncExternalStore(subscribeFullscreen,
    () => document.fullscreenElement ? 'active' : document.fullscreenEnabled ? 'enabled' : 'off',
    () => 'off');
  const expanded = fullscreen === 'active';
  const dock = useRef<HTMLDivElement>(null);
  const about = useRef<HTMLDialogElement>(null);
  const word = words[study.path] || study.word;
  const replayLabel = study.word === 'Aurora' ? 'Replay rise' : study.word === 'Abyss' ? 'Replay dive' : 'Replay pour';
  const crossing = study.word === 'Storm' ? 'Dive' : study.word === 'Abyss' ? 'Rise' : null;
  const film = status === 'live' ? cue : null;
  const settings = useMemo(() => ({
    study, word, frozen: film ? paused : frozen, angle, replay, cue: film,
  }), [study, word, frozen, angle, replay, film, paused]);

  function seek(from: number) {
    setTime(from);
    setCue({ from });
    if (from === DURATION) setPaused(true);
  }

  function playFilm() {
    setPanel(null);
    setPaused(false);
    seek(0);
  }

  function exitFilm() {
    setCue(null);
    requestAnimationFrame(() => play.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    const hide = () => { if (document.hidden) setPaused(true); };
    const leave = () => setCue(null);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('popstate', leave);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('popstate', leave);
    };
  }, []);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      setFrozen(preference.matches);
      if (preference.matches) setPaused(true);
    };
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
    <main className="studio" data-scene={study.word} data-film={film ? 'playing' : undefined}>
      {children}
      <header className="mast" hidden={!!film}>
        <Link href="/" className="brand" aria-label="Whole home"><Mark />WHOLE</Link>
        {status !== 'poster' && (
          <button ref={play} type="button" className="play-film" disabled={status !== 'live'} onClick={playFilm}>
            <Icon name="play" size={16} /> Play film <span>{timecode(DURATION)}</span>
          </button>
        )}
        <div className="utilities">
          <Scenes current={study} still={status === 'poster'} />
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

      <Stage settings={settings} status={status} onStatus={setStatus} onTime={(seconds) => {
        setTime(Math.floor(seconds * 10) / 10);
        if (seconds >= DURATION) setPaused(true);
      }} />

      {film && (
        <Film time={time} paused={paused} onSeek={seek} onExit={exitFilm}
          onToggle={() => time >= DURATION ? playFilm() : setPaused(!paused)} />
      )}

      <footer className="controls" hidden={!!film}>
        {status !== 'poster' ? (
          <>
            <div className="hint" aria-live="polite">
              <Icon name={frozen ? 'pause' : 'drag'} size={19} />
              {frozen ? 'Motion paused' : study.gesture}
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
                <button type="button" title={replayLabel} aria-label={replayLabel}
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
            const action = step === 1 && !frozen && status === 'live' ? crossing : null;
            return (
              <Link key={step} href={next.path} className={action ? 'crossing-button' : 'round'} data-action={action} scroll={false}
                aria-label={`${action ? action + ', ' : ''}${step === 1 ? 'Next' : 'Previous'} study, ${next.word}`}>
                {action}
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
          <p>A drop falls over a mountain lake. Follow it as it catches the sun, gathers rings and blooms. When lightning breaks the glass, dive beneath the surface. Rise into the northern lights and paint the sky with stars.</p>
          {status === 'poster' ? <p>This browser is showing stills from all {STUDIES.length} scenes.</p> : (
            <p>Choose a scene or scroll to the next one. Drag the glass or focus it and hold an arrow key. Freeze a fold, move the sun or use Aa to set your own word. Play film takes you through all {STUDIES.length} scenes in {DURATION} seconds.</p>
          )}
        </article>
      </dialog>
    </main>
  );
}
