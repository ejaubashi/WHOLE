import { display } from './display';
import type { Openings, Point } from '@/core/aperture';
import {
  type Cast,
  makeCast,
  aperture,
  clamp,
  example,
  smoothGesture,
  frameCount as F,
  duration,
} from '@/core/cast';
import { card, type OpticalCard } from '@/core/optical';
import { raw, preview, printView } from './print';

function outline(loops: Point[][]) {
  const shape = new Path2D();
  for (const line of loops) {
    if (line.length === 0) continue;
    shape.moveTo(...line[0]!);
    for (let i = 1; i < line.length; i++) shape.lineTo(...line[i]!);
    shape.closePath();
  }
  return shape;
}

// Bind once per visit. Keep animation state out of the React render loop.
export function start(root: HTMLElement, profiles: Openings) {
  const { guide } = profiles;
  const abort = new AbortController();
  const { signal } = abort;
  const $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const el = (id: string) => $('#' + id);
  const show = (id: string, b: boolean) => (el(id).hidden = !b);
  const canvas = el('glass') as HTMLCanvasElement;
  const scene = display(canvas);
  const small = el('screen') as HTMLCanvasElement;
  const ctx = small.getContext('2d')!;
  const sheet = el('sheet') as HTMLCanvasElement;
  const capture = el('take') as HTMLCanvasElement;
  const pen = capture.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let cast: Cast,
    record: OpticalCard | null = null;
  let ink = false,
    axis = 0,
    mode = 0,
    editing = false,
    user = false,
    playing = false,
    progress = 0.405,
    sign = 1,
    angle = 0,
    pitch = 0;
  let down: [number, number, number, number] | null = null,
    dragMoved = false,
    epoch: number | null = null,
    stroke: Point[] = [],
    pointer: Point = [0, 0],
    last = 0,
    dirty = true;
  const scrub = el('scrub') as HTMLInputElement,
    go = el('play'),
    info = el('notes') as HTMLDialogElement;
  const beginButton = el('begin') as HTMLButtonElement;
  let request = 0;
  const desc = [
    'Move a blade of light through four seconds of empty space inside WHOLE.',
    'Turn the blade sideways. A new film appears inside the same piece of glass.',
    'Two films in one print. Slide the clear mask to play. Move down one row to switch films.',
    'Move inside the rings for four seconds. Hold still for a beat and see what it leaves.',
  ];
  function setPlay(b: boolean) {
    playing = b;
    if (b && mode === 2 && ink) mask(false);
    go.setAttribute('aria-label', b ? 'Pause' : 'Play');
    el('playicon').setAttribute('d', b ? 'M4 3h3v12H4zM11 3h3v12h-3z' : 'M4 2L16 9 4 16z');
    dirty = true;
  }
  function build(path: Point[], isUser: boolean) {
    cast = makeCast(profiles, path);
    scene.set(cast);
    record = null;
    el('sheets').replaceChildren();
    user = isUser;
    el('variant').textContent = isUser ? 'Your cast' : 'Example';
    dirty = true;
  }
  function ui(n: number) {
    mode = n;
    ink = false;
    el('veil').setAttribute('aria-label', 'Show interlaced print');
    el('veil').setAttribute('aria-pressed', 'false');
    if (n < 2) axis = n;
    if (n === 2 && !record) record = card(cast);
    el('eyebrow').textContent = editing ? 'Casting' : 'Study 09';
    el('variant').textContent = editing ? '04 s' : user ? 'Your cast' : 'Example';
    el('desc').textContent = desc[editing ? 3 : n]!;
    el('artlabel').textContent = editing
      ? 'Touch the rings to begin'
      : n === 2
        ? 'Tap the card to lift the mask'
        : 'Drag to turn';
    el('stage').toggleAttribute('data-making', editing);
    el('cliptitle').textContent = n === 0 ? 'The opening' : 'The cross section';
    el('caption').textContent =
      n === 0 ? 'Each outline holds one moment.' : 'Look for a pause in the straight edges.';
    show('screen', !editing && n !== 2);
    $('.detailcopy').hidden = editing || n === 2;
    show('glass', !editing && n !== 2);
    show('take', editing);
    show('paper', !editing && n === 2);
    show('recbuttons', editing);
    show('printtools', !editing && n === 2);
    show('create', !editing);
    $('.shadow').hidden = editing || n === 2;
    for (let i = 0; i < 3; i++) el('mode' + i).setAttribute('aria-pressed', String(i === n));
    for (let i = 0; i < 2; i++) el('row' + i).setAttribute('aria-pressed', String(i === axis));
    scrub.disabled = editing;
    dirty = true;
  }
  function toggle() {
    setPlay(!playing);
  }
  for (let i = 0; i < 3; i++) el('mode' + i).onclick = () => ui(i);
  for (let i = 0; i < 2; i++)
    el('row' + i).onclick = () => {
      axis = i;
      ui(2);
    };
  go.onclick = toggle;
  scrub.oninput = () => {
    setPlay(false);
    if (mode === 2 && ink) mask(false);
    progress = +scrub.value / (F - 1);
  };
  scrub.onpointerdown = () => setPlay(false);
  function mask(on: boolean) {
    ink = on;
    dirty = true;
    el('veil').setAttribute('aria-pressed', String(ink));
    el('veil').setAttribute('aria-label', ink ? 'Put mask back' : 'Show interlaced print');
    el('artlabel').textContent = ink ? 'Eight frames · Tap to replace the mask' : 'Tap the card to lift the mask';
  }
  el('veil').onclick = () => {
    setPlay(false);
    mask(!ink);
  };
  window.addEventListener(
    'beforeprint',
    () => {
      record ??= card(cast);
      printView(el('sheets'), record);
    },
    { signal },
  );
  el('print').onclick = () => {
    setPlay(false);
    window.print();
  };
  el('info').onclick = () => {
    if (epoch !== null) el('cancel').click();
    setPlay(false);
    info.showModal();
  };
  el('close').onclick = () => info.close();
  el('reset').onclick = () => {
    info.close();
    epoch = null;
    editing = false;
    angle = pitch = 0;
    progress = 0.405;
    sign = 1;
    build(example, false);
    ui(0);
    setPlay(!reduced.matches);
  };
  reduced.addEventListener('change', () => setPlay(false), { signal });
  el('create').onclick = () => {
    progress = 0;
    pointer = [0, 0];
    editing = true;
    epoch = null;
    beginButton.textContent = 'Start 4 seconds';
    beginButton.disabled = false;
    setPlay(false);
    ui(mode);
    capture.focus({ preventScroll: true });
  };
  el('cancel').onclick = () => {
    editing = false;
    epoch = null;
    progress = 0.4;
    ui(mode);
    el('create').focus();
  };
  function begin() {
    if (!editing || epoch !== null) return;
    epoch = performance.now();
    stroke = [];
    progress = 0;
    beginButton.disabled = true;
    beginButton.textContent = 'Casting…';
    el('artlabel').textContent = 'Move, then pause';
    capture.focus({ preventScroll: true });
    dirty = true;
  }
  beginButton.onclick = begin;
  function finish() {
    epoch = null;
    editing = false;
    build(smoothGesture(stroke), true);
    progress = 0;
    angle = 0;
    pitch = 0;
    sign = 1;
    ui(0);
    setPlay(!reduced.matches);
    el('notice').textContent = 'Cast ready. Use Across to see the second film.';
    el('mode0').focus({ preventScroll: true });
  }
  function watch(e: PointerEvent) {
    const b = capture.getBoundingClientRect();
    const s = Math.min(b.width, b.height);
    pointer = [
      clamp(((e.clientX - b.left - b.width / 2) * 3.2) / s, -1, 1),
      clamp(((b.top + b.height / 2 - e.clientY) * 3.2) / s, -1, 1),
    ];
    dirty = true;
  }
  capture.onpointerdown = e => {
    if (e.isPrimary) {
      capture.setPointerCapture(e.pointerId);
      watch(e);
      begin();
    }
  };
  capture.onpointermove = e => {
    if (e.isPrimary) watch(e);
  };
  const keys: Record<string, Point> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
  };
  capture.onkeydown = e => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      begin();
    }
    if (keys[e.key]) {
      e.preventDefault();
      const [dx, dy] = keys[e.key]!;
      pointer = [clamp(pointer[0] + 0.11 * dx, -1, 1), clamp(pointer[1] + 0.11 * dy, -1, 1)];
      dirty = true;
    }
  };
  document.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape' && editing && !info.open) el('cancel').click();
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        setPlay(false);
        if (editing && epoch !== null) el('cancel').click();
      }
    },
    { signal },
  );
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    down = [e.clientX, e.clientY, angle, pitch];
    dragMoved = false;
  };
  canvas.onpointermove = e => {
    if (!down || !e.isPrimary) return;
    const [x, y, a, p] = down,
      k = 4 / Math.min(canvas.clientWidth, canvas.clientHeight);
    angle = a + (e.clientX - x) * k;
    pitch = clamp(p + (e.clientY - y) * k, -1, 1);
    if (Math.hypot(e.clientX - x, e.clientY - y) > 5) dragMoved = true;
    dirty = true;
  };
  canvas.onpointerup = e => {
    if (e.isPrimary && down && !dragMoved) toggle();
    down = null;
  };
  canvas.onlostpointercapture = () => (down = null);
  canvas.onkeydown = e => {
    if (keys[e.key]) {
      e.preventDefault();
      angle += 0.14 * keys[e.key]![0];
      pitch = clamp(pitch - 0.14 * keys[e.key]![1], -1, 1);
      dirty = true;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      angle = pitch = 0;
      dirty = true;
    }
    if (e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };
  const observer = new ResizeObserver(() => (dirty = true));
  observer.observe(el('art'));
  canvas.addEventListener('webglcontextrestored', () => (dirty = true), { signal });
  function drawGuide() {
    const w = capture.clientWidth,
      h = capture.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (capture.width !== Math.round(w * d) || capture.height !== Math.round(h * d)) {
      capture.width = Math.round(w * d);
      capture.height = Math.round(h * d);
    }
    const f = aperture(profiles, pointer);
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.clearRect(0, 0, w, h);
    const s = Math.min(w, h) * 0.4;
    pen.translate(w * 0.5, h * 0.5);
    pen.scale(s, -s);
    pen.translate(f.center[0] * 0.39, f.center[1] * 0.39);
    pen.rotate(f.angle);
    pen.scale(f.zoom / 1.82, f.zoom / 1.82);
    const k = f.u * (guide.length - 1),
      lo = Math.min(guide.length - 2, Math.floor(k)),
      u = k - lo;
    const g = pen.createLinearGradient(-0.7, 0.6, 0.35, -0.73);
    for (const [a, b] of [
      [0, '#1a1569'],
      [0.21, '#2c53f4'],
      [0.4, '#67faff'],
      [0.57, '#453ed8'],
      [0.76, '#eb90bc'],
      [1, '#231360'],
    ] as const)
      g.addColorStop(a, b);
    guide[lo]!.forEach((line, i) => {
      pen.beginPath();
      line.forEach(([x, y], j) => {
        const q = guide[lo + 1]![i]![j]!;
        pen.lineTo((x * (1 - u) + q[0] * u) / 1000, (y * (1 - u) + q[1] * u) / 1000);
      });
      pen.closePath();
      pen.lineJoin = 'round';
      for (const [weight, hue] of [
        [0.046, '#0d1035'],
        [0.041, g],
        [0.004, '#ffffff8e'],
      ] as const) {
        pen.lineWidth = weight;
        pen.strokeStyle = hue;
        pen.stroke();
      }
    });
    pen.rotate(-f.angle);
    pen.scale(1 / f.zoom, 1 / f.zoom);
    pen.translate(-f.center[0], -f.center[1]);
    const path = outline([f.p]);
    pen.fillStyle = '#ff724338';
    pen.fill(path);
    pen.strokeStyle = '#ff561a';
    pen.lineWidth = 0.016;
    pen.stroke(path);
  }
  function showCut(i: number) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, small.width, small.height);
    const sx = 246,
      sy = 171,
      unit = axis ? 156 : 147;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(unit, -unit);
    const form = outline(cast.film(axis, i));
    ctx.fillStyle = '#17203f';
    ctx.fill(form, 'evenodd');
    ctx.restore();
    ctx.strokeStyle = '#11173047';
    ctx.lineWidth = 2;
    for (const x of [19, 484])
      for (const y of [15, 325]) {
        ctx.beginPath();
        ctx.moveTo(x - 9, y);
        ctx.lineTo(x + 9, y);
        ctx.moveTo(x, y - 9);
        ctx.lineTo(x, y + 9);
        ctx.stroke();
      }
  }
  function draw() {
    const i = Math.round(progress * (F - 1)),
      slot = clamp(Math.floor(progress * 4), 0, 3);
    scrub.value = String(i);
    if (editing) {
      drawGuide();
      el('time').textContent = (duration - duration * progress).toFixed(2) + ' s';
    } else if (mode === 2) {
      if (ink) raw(sheet, record!);
      else preview(sheet, record!, axis, slot);
      el('pagename').textContent = ink ? 'ALL FRAMES' : (axis ? 'ACROSS' : 'TIME') + '   /   0' + (slot + 1);
      el('time').textContent = '0' + (slot + 1) + ' / 04';
    } else {
      const drift = reduced.matches ? 0 : Math.sin(progress * Math.PI * 2) * 0.08;
      scene.render({ axis, idx: i, angle: angle + drift + (axis ? -0.39 : 0), pitch, spin: -0.118, scale: 0.91 });
      el('time').textContent = axis ? Math.round(progress * 100) + '%' : (progress * duration).toFixed(2) + ' / 4 s';
      showCut(i);
    }
    scrub.setAttribute('aria-valuetext', el('time').textContent!);
  }
  function animate(now: number) {
    const dt = last ? Math.min(0.45, (now - last) / 1000) : 0;
    last = now;
    if (epoch !== null) {
      progress = clamp((now - epoch) / (1000 * duration));
      while (stroke.length < F && stroke.length / F <= progress) stroke.push([...pointer]);
      if (progress >= 1) finish();
      dirty = true;
    } else if (playing && !document.hidden && !info.open) {
      progress += (dt * sign) / (mode === 2 ? 2.45 : duration);
      if (progress >= 1) {
        progress = 1;
        sign = -1;
      }
      if (progress <= 0) {
        progress = 0;
        sign = 1;
      }
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      draw();
    }
    request = requestAnimationFrame(animate);
  }
  build(example, false);
  ui(0);
  setPlay(!reduced.matches);
  request = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(request);
    observer.disconnect();
    abort.abort();
    scene.dispose();
  };
}
