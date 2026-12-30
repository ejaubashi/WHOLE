import { smooth } from '@/core/film';
import { START_ANGLE, STUDY_DURATION, dragAngle, turnLayout, turnShot } from '@/core/turn';
import type { createDisplay } from './display';
import views from './views.json';

function place(
  node: Element,
  box: { left: number; top: number; width: number; height?: number; opacity?: number },
) {
  const style = (node as HTMLElement | SVGElement).style;
  style.left = box.left + 'px';
  style.top = box.top + 'px';
  style.width = box.width + 'px';
  if (box.height !== undefined) style.height = box.height + 'px';
  if (box.opacity !== undefined) style.opacity = String(box.opacity);
}

export function mountTurn(root: HTMLElement, base: string) {
  const { min, abs, round } = Math;
  const controller = new AbortController();
  const { signal } = controller;
  const select = <T extends Element = HTMLElement>(query: string) => root.querySelector<T>(query)!;
  const glass = select('#glass'),
    hit = select('.hit'),
    plate = select('#plate');
  const wh = select<SVGElement>('#wh'),
    le = select<SVGElement>('#le'),
    shadow = select('.light');
  const canvas = select<HTMLCanvasElement>('canvas'),
    still = select<HTMLImageElement>('#plate img');
  const dial = select<HTMLInputElement>('#angle'),
    point = select('#point');
  const cue = select('#cue'),
    word = select('#word'),
    sign = select('#sign');
  const play = select('#play'),
    stop = select('#stop'),
    progress = select<HTMLProgressElement>('progress');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let display: ReturnType<typeof createDisplay> = null;
  let current = START_ANGLE;
  let width = root.clientWidth,
    height = root.clientHeight;
  let animation = 0,
    pointerFrame = 0;
  let drag: { x: number; from: number; distance: number; angle: number } | null = null;
  let playback: { from: number; start: number; paused: number | null } | null = null;

  function show(angle: number, light = 0, moving = false) {
    current = angle;
    // Show one lightweight pose immediately. Only browsers without WebGL
    // need the remaining views, which load on demand as the dial moves.
    const pose = views.reduce((a, b) => (abs(angle - a.angle) < abs(angle - b.angle) ? a : b));
    const bounds = display?.orient(angle) ?? pose;
    const frame = turnLayout(width, height, angle, bounds);
    place(wh, frame.wh);
    place(le, frame.le);
    place(plate, frame.plate);
    place(shadow, frame.shadow);
    if (display) display.draw(frame.resolution, light);
    else {
      const src = base + '/turn/' + pose.angle + '.webp';
      if (still.getAttribute('src') !== src) still.src = src;
    }
    still.hidden = !!display;
    canvas.hidden = !display;
    glass.dataset.ready = display ? 'webgl' : 'still';
    point.style.left = (angle / 90) * 100 + '%';
    const value = String(round(angle));
    if (dial.value !== value) dial.value = value;
    const letter = angle < 0.1,
      mark = angle > 89.9;
    dial.setAttribute('aria-valuetext', letter ? 'Letter O' : mark ? 'WHOLE mark' : value + ' degrees');
    word.setAttribute('aria-pressed', String(letter));
    sign.setAttribute('aria-pressed', String(mark));
    const label = letter ? 'The letter  ·  0°' : mark ? 'The mark  ·  90°' : moving ? value + '°' : 'Drag to turn';
    if (cue.textContent !== label) cue.textContent = label;
  }

  function cancel() {
    cancelAnimationFrame(animation);
    cancelAnimationFrame(pointerFrame);
    animation = pointerFrame = 0;
  }
  function move(goal: number) {
    cancel();
    if (reduced.matches || !display || current === goal) {
      show(goal);
      return;
    }
    const from = current,
      start = performance.now(),
      duration = 420 + abs(goal - from) * 10;
    function tick(now: number) {
      const t = min(1, (now - start) / duration);
      const v = smooth(0, 1, (smooth(0, 1, t) + t) / 2);
      show(from + (goal - from) * v, 0.5 * Math.sin(2 * Math.PI * t), t < 1);
      animation = t < 1 ? requestAnimationFrame(tick) : 0;
    }
    animation = requestAnimationFrame(tick);
  }
  function step() {
    move(current < 0.1 ? 90 : current > 89.9 ? START_ANGLE : 0);
  }
  function click(selector: string, handler: () => void) {
    select(selector).addEventListener('click', handler, { signal });
  }
  click('#word', () => move(0));
  click('#sign', () => move(90));
  click('.home', () => move(START_ANGLE));
  click('#cue', step);
  dial.addEventListener(
    'input',
    () => {
      cancel();
      show(dial.valueAsNumber, 0, true);
    },
    { signal },
  );
  dial.addEventListener('change', () => show(current), { signal });
  dial.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        move(e.key === 'Home' ? 0 : 90);
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        step();
      }
    },
    { signal },
  );

  hit.addEventListener(
    'pointerdown',
    e => {
      if (!e.isPrimary || e.button !== 0 || playback) return;
      cancel();
      hit.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, from: current, distance: 0, angle: current };
    },
    { signal },
  );
  hit.addEventListener(
    'pointermove',
    e => {
      if (playback || !e.isPrimary) return;
      cancelAnimationFrame(pointerFrame);
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.distance = Math.max(drag.distance, abs(dx));
        drag.angle = dragAngle(drag.from, dx, width);
        pointerFrame = requestAnimationFrame(() => {
          if (drag) show(drag.angle, 0, true);
        });
      } else if (display && e.pointerType === 'mouse' && !reduced.matches && !animation) {
        const light = 0.48 * (e.clientX / width - 0.5) + 0.74 * (e.clientY / height - 0.5);
        pointerFrame = requestAnimationFrame(() => show(current, light));
      }
    },
    { signal },
  );
  hit.addEventListener(
    'pointerup',
    e => {
      if (!drag || !e.isPrimary) return;
      const { distance, angle } = drag;
      drag = null;
      cancel();
      if (distance < 4) {
        step();
        return;
      }
      show(angle);
      if (angle < 8 || angle > 81) move(angle < 8 ? 0 : 90);
    },
    { signal },
  );
  hit.addEventListener(
    'lostpointercapture',
    () => {
      drag = null;
    },
    { signal },
  );

  function end() {
    if (!playback) return;
    cancel();
    root.classList.remove('film');
    show(playback.from);
    playback = null;
    stop.hidden = progress.hidden = true;
    play.focus({ preventScroll: true });
  }
  function run(now: number) {
    if (!playback) return;
    const seconds = Math.max(0, now - playback.start) / 1000;
    if (seconds >= STUDY_DURATION) {
      end();
      return;
    }
    const { angle, light } = turnShot(seconds);
    show(angle, light);
    progress.value = seconds;
    animation = requestAnimationFrame(run);
  }
  click('#play', () => {
    cancel();
    drag = null;
    playback = { from: current, start: performance.now(), paused: null };
    root.classList.add('film');
    stop.hidden = progress.hidden = false;
    stop.focus({ preventScroll: true });
    run(playback.start);
  });
  click('#stop', end);
  document.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape') end();
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!playback) return;
      if (document.hidden) {
        playback.paused = performance.now();
        cancel();
      } else if (playback.paused !== null) {
        playback.start += performance.now() - playback.paused;
        playback.paused = null;
        animation = requestAnimationFrame(run);
      }
    },
    { signal },
  );

  const menu = select<HTMLDialogElement>('#contents');
  function open(scenes: boolean) {
    cancel();
    drag = null;
    select('#list').hidden = !scenes;
    select('#note').hidden = scenes;
    select('#gallerylabel').textContent = scenes ? 'Scenes' : 'A Quarter Turn';
    menu.showModal();
    menu.scrollTop = 0;
  }
  click('.turn-scenes', () => open(true));
  click('#menu', () => open(false));
  click('#leave', () => menu.close());
  click('#backglass', () => menu.close());
  menu.addEventListener(
    'click',
    e => {
      if (e.target === menu) menu.close();
    },
    { signal },
  );

  const observer = new ResizeObserver(() => {
    width = root.clientWidth;
    height = root.clientHeight;
    show(current);
  });
  observer.observe(root);
  function fallback() {
    display?.dispose();
    display = null;
    show(current);
  }
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  show(current);
  import('./display')
    .then(({ createDisplay }) => {
      if (signal.aborted) return;
      display = createDisplay(canvas);
      show(current);
    })
    .catch(() => {
      if (!signal.aborted) fallback();
    });
  return () => {
    controller.abort();
    observer.disconnect();
    cancel();
    display?.dispose();
  };
}
