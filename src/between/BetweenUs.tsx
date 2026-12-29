'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { clamp, draw, filmAngle, filmOpening, gesture, PLAY_SECONDS, readPiece, SAMPLES, smooth, type Mark, type Point } from '@/core/between';
import { Icon, Mark as Logo } from '@/studio/Icons';
import { createField } from './field';
import { Share } from './Share';

const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
};
const readHash = () => window.location.hash;
const limitTilt = (pitch: number) => clamp(pitch, -.86, .86);

export function BetweenUs() {
  const hash = useSyncExternalStore(subscribe, readHash, () => '');
  return <Composer key={hash} hash={hash} />;
}

type ArtworkProps = { first: Mark; reply: Mark; angle: number; tilt: number; opening: number };

function Artwork({ first, reply, angle, tilt, opening }: ArtworkProps) {
  const silk = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof createField> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const paint = useEffectEvent(() => renderer.current?.paint(angle, tilt, opening));
  const prepare = useEffectEvent(() => renderer.current?.assemble(first, reply));

  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      if (renderer.current?.resize()) paint();
    });
    let disposed = false;
    document.fonts.load('500 500px "Bodoni Moda"').catch(() => []).then(() => {
      if (disposed) return;
      const ctx = element.getContext('2d', { alpha: false });
      if (!ctx) return;
      renderer.current = createField(element, ctx, silk.current!);
      renderer.current.resize();
      prepare();
      paint();
      setLoaded(true);
      observer.observe(element);
    });
    return () => {
      disposed = true;
      observer.disconnect();
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);
  useEffect(() => {
    renderer.current?.assemble(first, reply);
    paint();
  }, [first, reply]);
  useEffect(() => { renderer.current?.paint(angle, tilt, opening); }, [angle, tilt, opening]);
  return (
    <>
      {!loaded && <span className="bu-placeholder">{first.word}{reply.word && ' / ' + reply.word}</span>}
      <canvas ref={silk} className="bu-silk" aria-hidden="true" />
      <canvas ref={canvas} className="bu-particles" aria-label="Sculpture made from the two strokes" />
    </>
  );
}

type SideProps = {
  mark: Mark; second?: boolean; locked: boolean;
  onChange: (m: Mark) => void; onAngle: (n: number) => void;
};

function Side({ mark, second = false, locked, onChange, onAngle }: SideProps) {
  const last = useRef<Point | null>(null);
  const id = second ? 'reply-word' : 'first-word';
  const label = second ? 'Reply' : 'First word';
  function stroke(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = {
      index: Math.round(clamp((event.clientX - rect.left) / rect.width) * (SAMPLES - 1)),
      height: (0.5 - (event.clientY - rect.top) / rect.height) / 0.44,
    };
    onChange({ ...mark, stroke: draw(mark.stroke, point, last.current ?? point) });
    last.current = point;
    onAngle(45);
  }
  return (
    <div className="bu-end">
      <label htmlFor={id}>{label}</label>
      <span>{locked ? 'Stroke' : 'Draw'}</span>
      <input id={id} maxLength={6} value={mark.word} placeholder="Type" readOnly={locked} spellCheck={false}
        autoComplete="off" aria-describedby="word-help" title="Up to six letters A to Z or numbers"
        onFocus={e => { if (!locked) e.currentTarget.select(); onAngle(second ? 90 : 0); }}
        onChange={event => {
          onChange({ ...mark, word: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') });
          onAngle(second ? 90 : 0);
        }}
        onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur(); onAngle(45); } }} />
      <button disabled={locked} className="bu-stroke" aria-label={(second ? 'Reply' : 'First') + ' stroke'}
        aria-describedby={locked ? undefined : 'stroke-help'}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          last.current = null;
          event.currentTarget.setPointerCapture(event.pointerId);
          stroke(event);
        }}
        onPointerMove={stroke} onLostPointerCapture={() => { last.current = null; }}
        onClick={event => {
          if (event.detail === 0) {
            onChange({ ...mark, stroke: gesture(Math.random() * Math.PI * 2, second) });
            onAngle(45);
          }
        }}>
        <svg viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true">
          <polyline fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
            points={mark.stroke.map((height, i) => (100 * i / (SAMPLES - 1)) + ',' + (22 - height * 19)).join(' ')} />
        </svg>
      </button>
    </div>
  );
}

function Composer({ hash }: { hash: string }) {
  const piece = readPiece(hash);
  const invited = !!piece && !piece.reply;
  const finished = !!piece?.reply;
  const [first, setFirst] = useState<Mark>(() => piece?.first ?? { word: 'STILL', stroke: gesture(0, false) });
  const [reply, setReply] = useState<Mark>(() => piece?.reply ?? { word: invited ? '' : 'HERE', stroke: gesture(0, true) });
  const [angle, setAngle] = useState(invited ? 0 : 45);
  const [tilt, setTilt] = useState(0);
  const [opening, setOpening] = useState(0);
  const expanded = useRef(false);
  const moved = useRef(false);
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);
  const clock = useRef(0);
  const drag = useRef<{
    x: number; y: number; angle: number; tilt: number; diameter: number;
    pearl: boolean; initial: number; progress: number;
  } | null>(null);
  const complete = !!(first.word && reply.word);
  const view = !first.word ? 90 : !reply.word ? 0 : angle;
  const centered = Math.abs(view - 45) < .8 && Math.abs(tilt) < .1;

  function stop() {
    cancelAnimationFrame(frame.current);
    clock.current = 0;
    setPlaying(false);
  }
  function position(n: number) {
    stop();
    expanded.current = false;
    setOpening(0);
    setAngle(n);
  }
  function seek(target: number, resetTilt = true, open = false) {
    stop();
    expanded.current = open;
    const goal = open ? 1 : 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (resetTilt) setTilt(0);
      setOpening(goal);
      setAngle(target);
      return;
    }
    const start = performance.now();
    // Approach the shared view before unfolding. Fold before turning away.
    const turn = angle === target && (!resetTilt || !tilt) ? 0 : 820;
    const fold = Math.abs(goal - opening) * 1180;
    function advance(now: number) {
      const elapsed = now - start;
      const rotation = turn ? smooth(clamp((elapsed - (open ? 0 : fold)) / turn)) : 1;
      const reveal = fold ? smooth(clamp((elapsed - (open ? turn : 0)) / fold)) : 1;
      setOpening(opening + (goal - opening) * reveal);
      if (resetTilt) setTilt(tilt * (1 - rotation));
      setAngle(angle + (target - angle) * rotation);
      if (elapsed < turn + fold) frame.current = requestAnimationFrame(advance);
    }
    frame.current = requestAnimationFrame(advance);
  }
  function play() {
    cancelAnimationFrame(frame.current);
    setPlaying(!playing);
    if (playing) return;
    setTilt(0);
    const start = performance.now() - clock.current * 1000;
    function advance(now: number) {
      clock.current = Math.max(0, (now - start) / 1000);
      setAngle(filmAngle(clock.current));
      const amount = filmOpening(clock.current);
      expanded.current = amount >= .5;
      setOpening(amount);
      if (clock.current < PLAY_SECONDS) frame.current = requestAnimationFrame(advance);
      else stop();
    }
    frame.current = requestAnimationFrame(advance);
  }
  useEffect(() => {
    const pause = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame.current);
        setPlaying(false);
      }
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      cancelAnimationFrame(frame.current);
      document.removeEventListener('visibilitychange', pause);
    };
  }, []);
  const prompt = !first.word ? 'Enter a first word' : !reply.word ? 'Type your reply and draw a stroke'
    : opening >= .5 ? 'Tap or drag to fold'
    : centered ? 'Drag to turn · Tap or pull the pearl' : 'Drag to turn · Tap to unfold';
  return (
    <main className="between">
      <header>
        <div className="bu-name">
          <Link className="bu-brand" href="/" aria-label="Whole gallery"><Logo /><span>WHOLE</span></Link>
          <h1>Between Us</h1>
        </div>
        <div className="bu-tools">
          <span className="bu-degrees">{String(Math.round(view)).padStart(2, '0')}°</span>
          <Share first={first} reply={reply} invited={invited} finished={finished} onOpen={stop} />
          <button className="bu-play" disabled={!complete} onClick={play} aria-label={playing ? 'Pause' : 'Play'}>
            <Icon name={playing ? 'pause' : 'play'} size={16} /><span>{playing ? 'Pause' : 'Play'}</span>
          </button>
        </div>
      </header>
      <button type="button" className="bu-turn" aria-label="Reveal both words" aria-pressed={opening >= .5}
        disabled={!complete} onClick={e => {
          if (e.detail === 0 || !moved.current) seek(45, true, !expanded.current);
        }}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0 || !complete) return;
          stop();
          moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
          const box = e.currentTarget.getBoundingClientRect();
          const diameter = parseFloat(e.currentTarget.style.getPropertyValue('--diameter')) || box.height;
          const distance = Math.hypot(e.clientX - box.x - box.width / 2, e.clientY - box.y - box.height / 2);
          const pearl = centered && distance < Math.max(24, diameter * .078);
          drag.current = {
            x: e.clientX, y: e.clientY, angle, tilt, diameter, pearl, initial: opening, progress: opening,
          };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!e.isPrimary || !start) return;
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          const distance = Math.hypot(dx, dy);
          if (!moved.current) {
            if (distance < 5) return;
            start.pearl &&= Math.abs(dy) > Math.abs(dx);
            moved.current = true;
          }
          if (start.initial > 0 || start.pearl) {
            // Moving back toward the starting point rewinds the same leaves.
            const direction = start.initial >= .5 ? -1 : 1;
            start.progress = clamp(start.initial + direction * distance / (start.diameter * .34));
            setOpening(start.progress);
            return;
          }
          position(clamp(start.angle + dx * 105 / e.currentTarget.clientWidth, 0, 90));
          setTilt(limitTilt(start.tilt + dy * 3 / e.currentTarget.clientHeight));
        }}
        onLostPointerCapture={() => {
          const start = drag.current;
          drag.current = null;
          if (!moved.current || !start) return;
          if (start.initial > 0 || start.pearl) {
            seek(45, true, start.progress >= .5);
            return;
          }
          const close = Math.round(angle / 45) * 45;
          if (close !== angle && Math.abs(close - angle) < 5) seek(close, false);
        }}>
        <Artwork first={first} reply={reply} angle={view} tilt={tilt} opening={complete ? opening : 0} />
      </button>
      <span hidden id="word-help">Up to six letters A to Z or numbers.</span>
      <span hidden id="stroke-help">Draw across the line or press Enter to vary it.</span>
      <footer>
        <Side mark={first} locked={!!piece} onChange={setFirst} onAngle={position} />
        <div className="bu-turner">
          {hash && !piece && <span role="alert">This link is incomplete. Showing the example.</span>}
          <label htmlFor="rotation">{prompt}</label>
          <span hidden id="tilt-help">Shift and Up or Down tilt the glass. Choose Between us to reset the view.</span>
          <input type="range" min="0" max="90" value={view} step="0.1" id="rotation" aria-label="Angle of view"
            aria-describedby="tilt-help" aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown"
            aria-valuetext={Math.round(view) + ' degrees' + (tilt ? ', tilt ' + Math.round(tilt * 180 / Math.PI) + ' degrees' : '')}
            disabled={!complete} onChange={e => position(+e.target.value)}
            onKeyDown={event => {
              if (!event.shiftKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              position(angle);
              setTilt(limitTilt(tilt + (event.key === 'ArrowUp' ? -.1 : .1)));
            }} />
          <nav aria-label="Views">
            {['First word', 'Between us', 'Reply'].map((name, i) => (
              <button key={name} disabled={!complete} aria-pressed={Math.abs(view - i * 45) < 0.8}
                onClick={() => seek(i * 45)}>{name}</button>
            ))}
          </nav>
          {piece && <a href="./" className="bu-new">Start a new piece</a>}
        </div>
        <Side mark={reply} second locked={finished} onChange={setReply} onAngle={position} />
      </footer>
    </main>
  );
}
