'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { STUDIES, timecode } from '@/core/film';
import { START_ANGLE, STUDY_DURATION } from '@/core/turn';
import { Icon, Mark } from '@/studio/Icons';
import { mountTurn } from './player';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function Arrow() {
  return (
    <svg
      aria-hidden="true"
      width="27"
      height="24"
      viewBox="0 0 28 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
    >
      <path d="M1 12h25M17.5 3.5 26 12l-8.5 8.5" />
    </svg>
  );
}

export function QuarterTurn() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => mountTurn(root.current!, base), []);
  return (
    <main className="quarter" ref={root}>
      <header>
        <button type="button" className="home" aria-label="Reset sculpture" title="Reset sculpture">
          <Mark />
          WHOLE
        </button>
        <nav>
          <button type="button" id="play">
            <span className="reel">
              <Icon name="play" size={15} />
            </span>
            <b>Play study</b>
            <span className="runtime">{timecode(STUDY_DURATION)}</span>
          </button>
          <button type="button" id="menu" aria-haspopup="dialog" aria-label="Menu">
            <span>Menu</span>
            <i />
          </button>
        </nav>
      </header>
      <h1 className="sr">WHOLE</h1>
      <section className="hero" aria-label="A Quarter Turn">
        <div id="glass" aria-hidden="true">
          <div className="light" />
          <svg id="wh" viewBox="0 0 1800 1000" overflow="visible">
            <text x="0" y="750" fontSize="1000" fill="currentColor">
              WH
            </text>
          </svg>
          <svg id="le" viewBox="0 0 1300 1000" overflow="visible">
            <text x="0" y="750" fontSize="1000" fill="currentColor">
              LE
            </text>
          </svg>
          <div id="plate">
            <Image
              src={`${base}/turn/${START_ANGLE}.webp`}
              alt=""
              width={768}
              height={768}
              unoptimized
              loading="eager"
              fetchPriority="high"
            />
            <canvas id="body" hidden />
          </div>
        </div>
        <div className="hit" />
      </section>
      <footer>
        <button type="button" className="turn-scenes" aria-haspopup="dialog" aria-label="Scenes">
          <Icon name="scenes" size={20} />
          <span>Scenes</span>
          <span className="number">
            01
            <span />
            08
          </span>
        </button>
        <div className="turn-track">
          <div id="dial">
            <button type="button" id="word" aria-label="Show the letter O">
              O
            </button>
            <label className="rail">
              <span id="ticks">
                {Array.from({ length: 41 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              <span id="point" />
              <input
                id="angle"
                aria-label="Turn the sculpture"
                type="range"
                min="0"
                max="90"
                defaultValue={START_ANGLE}
              />
            </label>
            <button type="button" id="sign" aria-label="Show the WHOLE mark">
              <Mark />
            </button>
          </div>
          <button type="button" id="cue" aria-label="Turn to the next view">
            Drag to turn
          </button>
        </div>
        <a className="next" aria-label="Next scene, Light" href={base + STUDIES[1].path}>
          <span className="sun" />
          Light
          <Arrow />
        </a>
      </footer>
      <button type="button" id="stop" hidden>
        Exit study <span aria-hidden="true">×</span>
      </button>
      <progress hidden value={0} max={STUDY_DURATION} aria-label="Study playback" />
      <dialog id="contents" aria-labelledby="gallerylabel">
        <article>
          <div className="heading">
            <span id="gallerylabel">Scenes</span>
            <button type="button" id="leave" aria-label="Close menu">
              Close <span aria-hidden="true">×</span>
            </button>
          </div>
          <div id="note" hidden>
            <p>
              Thirteen glass ribbons form one letter. Turn the sculpture a quarter turn and seven rings appear.
            </p>
            <p>
              Drag the glass or select either end of the dial. With the dial focused, use the arrow keys to turn,
              Home for the letter and End for the mark.
            </p>
            <button type="button" id="backglass">
              Return to the glass <Arrow />
            </button>
          </div>
          <nav id="list" aria-label="Choose a scene">
            {STUDIES.map((study, i) => (
              <a key={study.path} href={base + study.path}>
                <Image
                  src={`${base}/scenes/${study.word.toLowerCase()}.webp`}
                  width={512}
                  height={320}
                  unoptimized
                  alt=""
                />
                <small>{String(i + 1).padStart(2, '0')}</small>
                {study.word}
              </a>
            ))}
          </nav>
          <div className="elsewhere">
            <a href={`${base}/the-ninth/`}>
              The Ninth <Icon name="diagonal" size={16} />
            </a>
            <a href={`${base}/between-us/`}>
              Between Us <Icon name="diagonal" size={16} />
            </a>
            <a href={base + STUDIES[0].path}>
              Full gallery <Icon name="diagonal" size={16} />
            </a>
          </div>
        </article>
      </dialog>
    </main>
  );
}
