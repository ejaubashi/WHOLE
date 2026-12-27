import Image from 'next/image';
import Link from 'next/link';
import { useRef } from 'react';
import { STUDIES, type Study } from '@/core/film';
import { Icon } from './Icons';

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
                <Image width={512} height={320} unoptimized alt=""
                  src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/scenes/${study.word.toLowerCase()}.webp`} />
                <span className="details">
                  <span className="scene-name"><small>0{index + 1}</small>{study.word}</span>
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
