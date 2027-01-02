// Browser entry for the offline scene picker. Sample the live meshes with
// a fixed clock, including the negative space between strands and droplets.
import { createEngine } from '@/engine/createEngine';
import { STUDIES } from '@/core/film';
import { StudioMotion, SUN_START, POUR_SECONDS } from '@/core/studio';
import { createLettering } from '@/studio/lettering';
import { createLightning } from '@/studio/lightning';

const size = 768;
const frames = 24;
const tile = 144;

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function pose(motion, amount) {
  const wave = Math.sin(amount * Math.PI);
  motion.seconds = POUR_SECONDS + amount * 1.5;
  motion.opening = amount;
  motion.lookX = wave;
  motion.lookY = .75 * wave;
  motion.tilt = -.29 + 1.1 * amount;
  motion.sunOffset = amount * .88;
  motion.wind = -.46 * amount;
  if (motion.study.word === 'Storm') motion.seconds = POUR_SECONDS - .36 + .46 * amount;
  if (motion.study.word === 'Touch') motion.waves[0].start = POUR_SECONDS;
}

// Fit the whole motion to a single square, avoiding a change in scale
// between poses. Nothing from the studio floor or sky enters these bounds.
function extend(box, pixels) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (pixels[4 * (y * size + x) + 3] < 4) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
  }
}

export async function render(names) {
  const studies = STUDIES.filter(study => !names.length || names.includes(study.word.toLowerCase()));
  const settings = { study: studies[0], word: '', frozen: true, replay: 0, angle: SUN_START };
  const motion = new StudioMotion(settings);
  const canvas = document.createElement('canvas');
  const capture = surface(size, size);
  const cover = surface(320, 320);
  const strip = surface(tile * frames, tile);
  let ready, fail;
  const engine = await createEngine({
    canvas, width: size, height: size, dpr: 1,
    options: { mobile: false, backend: 'webgl', wideGamut: false, fixedScale: 1, particles: null },
    studio: {
      settings, cutout: motion, lightning: createLightning(), lettering: createLettering(),
      onError: error => fail(error),
      onDraw() {
        capture.clearRect(0, 0, size, size);
        capture.drawImage(canvas, 0, 0);
        ready(capture.getImageData(0, 0, size, size));
      },
    },
  });
  try {
    for (const study of studies) {
      const poses = [];
      const box = { top: size, left: size, right: 0, bottom: 0 };
      for (let i = 0; i < frames; i++) {
        const image = await new Promise((resolve, reject) => {
          ready = resolve;
          fail = reject;
          motion.seconds = POUR_SECONDS;
          engine.configure({ ...settings, study });
          pose(motion, i / (frames - 1));
        });
        extend(box, image.data);
        poses.push(image);
      }
      const { left, right, top, bottom } = box;
      if (left <= 0 || top <= 0 || right === size - 1 || bottom === size - 1 || right <= left) {
        throw Error(study.word + ' has invalid alpha bounds ' + JSON.stringify(box));
      }
      const span = Math.ceil(1.065 * Math.max(right - left, bottom - top));
      const x = Math.round((left + right - span) / 2);
      const y = Math.round((top + bottom - span) / 2);
      cover.clearRect(0, 0, 320, 320);
      strip.clearRect(0, 0, tile * frames, tile);
      for (const [i, image] of poses.entries()) {
        capture.putImageData(image, 0, 0);
        if (!i) cover.drawImage(capture.canvas, x, y, span, span, 0, 0, 320, 320);
        strip.drawImage(capture.canvas, x, y, span, span, i * tile, 0, tile, tile);
      }
      const path = 'scenes/' + study.word.toLowerCase();
      await window.saveWebp(path, cover.canvas.toDataURL('image/webp', .92));
      await window.saveWebp(path + '-motion', strip.canvas.toDataURL('image/webp', .80));
    }
  } finally {
    engine.dispose();
  }
}
