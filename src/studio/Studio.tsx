'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { studyAt, SUN_START } from '@/core/studio';
import { DURATION, STUDIES, timecode } from '@/core/film';
import { Film } from './Film';
import { Caption, SceneNavigation, Scenes } from './Scenes';
import { Tools } from './Tools';
import { Icon, Mark } from './Icons';
import { Stage, type StageStatus } from './Stage';

const subscribeFullscreen = (callback: () => void) => {
  document.addEventListener('fullscreenchange', callback);
  return () => document.removeEventListener('fullscreenchange', callback);
};

export function Studio({ children }: { children: ReactNode }) {
  const study = studyAt(usePathname());
  const [words, setWords] = useState<Record<string, string>>({});
  const [lettering, setLettering] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [angle, setAngle] = useState(SUN_START);
  const [replay, setReplay] = useState(0);
  const [status, setStatus] = useState<StageStatus>('loading');
  const [cue, setCue] = useState<{ from: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(0);
  const play = useRef<HTMLButtonElement>(null);
  const [denied, setDenied] = useState(false);
  const fullscreen = useSyncExternalStore(subscribeFullscreen,
    () => document.fullscreenElement ? 'active' : document.fullscreenEnabled ? 'enabled' : 'off',
    () => 'off');
  const expanded = fullscreen === 'active';
  const about = useRef<HTMLDialogElement>(null);
  const word = words[study.path] ?? '';
  const replayLabel = study.word === 'Aurora' ? 'Replay rise' : study.word === 'Abyss' ? 'Replay dive' : 'Replay pour';
  const film = status === 'live' ? cue : null;
  const settings = useMemo(() => ({
    study, word: lettering ? word : '', frozen: film ? paused : frozen, angle, replay, cue: film,
  }), [study, word, lettering, frozen, angle, replay, film, paused]);

  function seek(from: number) {
    setTime(from);
    setCue({ from });
    if (from === DURATION) setPaused(true);
  }

  function playFilm() {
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

  const hint = status === 'poster' ? 'Still edition' : frozen ? 'Motion paused' : study.gesture;
  const fullscreenLabel = expanded ? 'Exit fullscreen' : 'Enter fullscreen';
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

  return (
    <main className="studio" data-scene={study.word} data-film={film ? 'playing' : undefined}>
      {children}
      <header className="mast" hidden={!!film}>
        <Link href="/" className="brand" aria-label="Whole home"><Mark />WHOLE</Link>
        <div className="utilities">
          <a href={`${base}/the-ninth/`} className="ninth-link">
            The Ninth <Icon name="diagonal" size={15} />
          </a>
          <Link href="/between-us/" className="between-link" aria-label="Between Us" title="Between Us">
            <Icon name="pair" size={22} /><span>Between Us</span>
          </Link>
          <Scenes current={study} still={status === 'poster'} />
          <button type="button" className="about-button" aria-label="About" aria-haspopup="dialog"
            onClick={() => about.current?.showModal()}>
            <span>About</span><Icon name="diagonal" size={15} /><Icon name="info" />
          </button>
          {status !== 'poster' && (
            <button ref={play} type="button" className="play-film" disabled={status !== 'live'} onClick={playFilm}>
              <Icon name="play" size={16} /> Play film <span>{timecode(DURATION)}</span>
            </button>
          )}
          {fullscreen !== 'off' && !denied && (
            <button type="button" className="round fullscreen" aria-label={fullscreenLabel} data-tip={fullscreenLabel}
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
        <Caption study={study} hint={hint} />
        <SceneNavigation current={study} live={status === 'live' && !frozen} />
        {status !== 'poster' && (
          <Tools key={study.path} angle={angle} onAngle={setAngle} word={word}
            lettering={lettering && !!word} onLettering={() => setLettering(!lettering)}
            onWord={(value) => { setWords({ ...words, [study.path]: value }); setLettering(true); }}
            frozen={frozen} onToggle={() => setFrozen(!frozen)} replayLabel={replayLabel}
            onReplay={() => { setReplay(replay + 1); setFrozen(false); }} />
        )}
      </footer>

      <dialog ref={about} aria-labelledby="about-title" className="about"
        onClick={(event) => { if (event.target === event.currentTarget) about.current?.close(); }}>
        <article>
          <div className="about-art">
            <Image src={`${base}/${study.word.toLowerCase()}-portrait.webp`} fill alt="" unoptimized />
          </div>
          <div className="about-copy">
            <div className="panel-row">
              <Mark />
              <button type="button" className="round" aria-label="Close" onClick={() => about.current?.close()}>
                <Icon name="close" />
              </button>
            </div>
            <h2 id="about-title">Whole</h2>
            <p>Liquid glass takes eight forms. Drag the first sculpture to turn it. Hold still and the seven rings of the WHOLE mark appear.</p>
            {status === 'poster' ? <p>This browser is showing stills from all {STUDIES.length} scenes.</p> : (
              <ul>
                <li><Icon name="drag" /><span>{study.gesture}. You can also focus the sculpture and hold an arrow key.</span></li>
                <li><Icon name="sun" /><span>Freeze a moment, adjust the light or use <b>Aa</b> to add your own lettering.</span></li>
                <li><Icon name="scenes" /><span>Slide across the small sculptures to preview them. Release to open a scene.</span></li>
              </ul>
            )}
            {status === 'live' && (
              <button type="button" className="play-film" onClick={() => { about.current?.close(); playFilm(); }}>
                <Icon name="play" size={16} /> Play film <span>{timecode(DURATION)}</span>
              </button>
            )}
          </div>
        </article>
      </dialog>
    </main>
  );
}
