import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { STUDIES, type Study } from '@/core/film';
import { neighbour } from '@/core/studio';
import { Icon } from './Icons';

const twoDigits = (n: number) => String(n).padStart(2, '0');
const source = (study: Study) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/scenes/${study.word.toLowerCase()}`;

function Thumbnail({ study }: { study: Study }) {
  return (
    <Image width={320} height={320} unoptimized alt="" draggable={false} loading="eager" fetchPriority="low"
      src={source(study) + '.webp'} />
  );
}

// Only the piece under inspection requests its 24 poses. Keep the still
// visible through a quick pass over the row, loading or a failed request.
function Motion({ study }: { study: Study }) {
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => setLoad(true), 120);
    return () => window.clearTimeout(timer);
  }, []);

  return load && (
    <Image className="poses" width={3456} height={144} unoptimized alt="" draggable={false}
      loading="eager" data-ready={ready} onLoad={() => setReady(true)} src={source(study) + '-motion.webp'} />
  );
}

export function ScenePreview({ study, label }: { study: Study; label: string }) {
  return (
    <span className="preview" aria-hidden="true">
      <Thumbnail study={study} />
      <span className="sr-only">{study.word}</span>
      <small>{label}</small>
    </span>
  );
}

export function Caption({ study, hint }: { study: Study; hint: string }) {
  return (
    <div className="caption" aria-live="polite" aria-atomic="true">
      <span className="count">
        Scene {twoDigits(STUDIES.indexOf(study) + 1)} <span aria-hidden="true" />
        <span className="sr-only">of </span>{twoDigits(STUDIES.length)}
        <span className="sr-only">, {study.word}</span>
      </span>
      <span className="hint">
        <span>{hint}</span>
        <span className="lift-hint" aria-hidden="true">Lift the reflection</span>
      </span>
    </div>
  );
}

function browse(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const links = Array.from(event.currentTarget.querySelectorAll('a'));
  const index = links.findIndex(link => link === event.target);
  if (index < 0) return;
  let to: number;
  switch (event.key) {
    case 'ArrowLeft': to = (index + links.length - 1) % links.length; break;
    case 'ArrowRight': to = (index + 1) % links.length; break;
    case 'Home': to = 0; break;
    case 'End': to = links.length - 1; break;
    default: return;
  }
  event.preventDefault();
  links[to]?.focus();
}

// The hit areas don't move when the sculptures rise. Sliding off the
// collection cancels the gesture without committing an intermediate scene.
function underFinger(event: PointerEvent<HTMLDivElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  if (x < 0 || x >= 1 || event.clientY < rect.top - 64 || event.clientY > rect.bottom + 16) return null;
  return Math.floor(x * STUDIES.length);
}

function Strip({ current }: { current: Study }) {
  const [active, setActive] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  return (
    <div className="strip" onKeyDown={browse} data-scrub={scrubbing || undefined}
      style={{ '--selected': STUDIES.indexOf(current) } as CSSProperties}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setActive(null); }}
      onPointerDown={event => {
        if (!event.isPrimary || event.pointerType === 'mouse' || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setScrubbing(true);
        setActive(underFinger(event));
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) setActive(underFinger(event));
      }}
      onPointerUp={event => {
        const strip = event.currentTarget;
        if (!strip.hasPointerCapture(event.pointerId)) return;
        const to = underFinger(event);
        if (to !== null) strip.querySelectorAll('a')[to]?.click();
      }}
      onLostPointerCapture={() => { setScrubbing(false); setActive(null); }}>
      {STUDIES.map((study, index) => (
        <Link key={study.path} href={study.path} scroll={false} draggable={false}
          aria-label={`Scene ${twoDigits(index + 1)}, ${study.word}`} aria-current={current === study ? 'page' : undefined}
          data-preview={index === active || undefined}
          onPointerEnter={event => { if (event.pointerType === 'mouse') setActive(index); }}
          onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setActive(index); }}
          onBlur={() => setActive(null)}>
          <span className="miniature">
            <Thumbnail study={study} />
            {index === active && <Motion study={study} />}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function SceneNavigation({ current, live }: { current: Study; live: boolean }) {
  const previous = neighbour(current, -1);
  const next = neighbour(current, 1);
  const crossing = current.word === 'Storm' ? 'Dive' : current.word === 'Abyss' ? 'Rise' : null;
  const action = live ? crossing : null;

  return (
    <nav className="pager" aria-label="Studies">
      <Link href={previous.path} className="round previous" scroll={false} aria-label={`Previous study, ${previous.word}`}>
        <Icon name="prev" />
      </Link>
      <Strip current={current} />
      <Link href={next.path} className={action ? 'crossing-button' : 'round next'} data-action={action} scroll={false}
        aria-label={`${action ? action + ', ' : ''}Next study, ${next.word}`}>
        {action}
        <Icon name="next" />
      </Link>
    </nav>
  );
}

export function Scenes({ current, still }: { current: Study; still: boolean }) {
  const panel = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className="scenes-button" aria-label="Scenes" aria-haspopup="dialog"
        onClick={() => panel.current?.showModal()}>
        <Icon name="scenes" size={17} /><span>Scenes</span>
      </button>
      <dialog ref={panel} aria-labelledby="scene-title" className="scenes"
        onClick={(event) => { if (event.target === event.currentTarget) panel.current?.close(); }}>
        <article>
          <div className="panel-row">
            <h2 id="scene-title">Scenes</h2>
            <button type="button" className="round" aria-label="Close" onClick={() => panel.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          <nav aria-label="Choose a scene">
            {STUDIES.map((study, index) => (
              <Link key={study.path} href={study.path} scroll={false} aria-current={current === study ? 'page' : undefined}
                aria-label={`${twoDigits(index + 1)} ${study.word}${still ? '' : ', ' + study.gesture}`}
                onClick={() => panel.current?.close()}>
                <span className="plate"><Thumbnail study={study} /></span>
              </Link>
            ))}
          </nav>
        </article>
      </dialog>
    </>
  );
}
