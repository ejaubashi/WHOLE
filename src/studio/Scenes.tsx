import Image from 'next/image';
import Link from 'next/link';
import { useRef, type KeyboardEvent } from 'react';
import { STUDIES, type Study } from '@/core/film';
import { neighbour } from '@/core/studio';
import { Icon } from './Icons';

const twoDigits = (n: number) => String(n).padStart(2, '0');

function Thumbnail({ study }: { study: Study }) {
  return (
    <Image width={512} height={320} unoptimized alt="" loading="eager" fetchPriority="low"
      src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/scenes/${study.word.toLowerCase()}.webp`} />
  );
}

export function ScenePreview({ study, label }: { study: Study; label: string }) {
  return (
    <span className="preview" aria-hidden="true">
      <Thumbnail study={study} />
      <span>{study.word}<small>{label}</small></span>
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
      <span className="hint">{hint}</span>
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

export function SceneNavigation({ current, live }: { current: Study; live: boolean }) {
  const previous = neighbour(current, -1);
  const next = neighbour(current, 1);
  const crossing = current.word === 'Storm' ? 'Dive' : current.word === 'Abyss' ? 'Rise' : null;
  const action = live ? crossing : null;

  return (
    <nav className="pager" aria-label="Studies">
      <Link href={previous.path} className="round previous" scroll={false}
        aria-label={`Previous study, ${previous.word}`} data-tip={previous.word}>
        <Icon name="prev" />
      </Link>
      <div className="strip" onKeyDown={browse}>
        {STUDIES.map((study, index) => (
          <Link key={study.path} href={study.path} scroll={false} aria-label={`Scene ${twoDigits(index + 1)}, ${study.word}`}
            aria-current={current === study ? 'page' : undefined}>
            <span className="frame"><Thumbnail study={study} /></span>
            <ScenePreview study={study} label={twoDigits(index + 1)} />
          </Link>
        ))}
      </div>
      <Link href={next.path} className={action ? 'crossing-button' : 'round next'} data-action={action} scroll={false}
        aria-label={`${action ? action + ', ' : ''}Next study, ${next.word}`} data-tip={next.word}>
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
                onClick={() => panel.current?.close()}>
                <span className="plate">
                  <Thumbnail study={study} />
                  <span><Icon name={current === study ? 'check' : 'diagonal'} size={17} /></span>
                </span>
                <span className="details">
                  <span className="scene-name"><small>{twoDigits(index + 1)}</small>{study.word}</span>
                  {!still && <span>{study.gesture}</span>}
                </span>
              </Link>
            ))}
          </nav>
        </article>
      </dialog>
    </>
  );
}
