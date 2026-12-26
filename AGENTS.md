# WHOLE: agent notes

Showpiece website, the counterpart and opposite of PATCHES (https://ejaubashi.github.io/PATCHES/).
One continuous body of liquid light in a daylight-white studio. Static export on GitHub Pages.
Light is the baseline here (overrides the owner's standing dark-mode rule).

## Status
- 2026-12-21: brief received, stack verified, concept proposal sent.
- 2026-12-23: owner approved WHOLE with moments 1 (pour), 2 (unbroken take), 3 (lens), 5 (touch),
  7 (say something), 10 (wink), plus Freeze, One sun, and sub-pages (so moment 9, seamless
  navigation, is back in). Sound (8) and hands (6) come later. Test phones not named yet.
- 2026-12-26: owner approved M1 (committed) and asked for a GitHub Pages deploy for phone testing.
  The deploy workflow is committed. The GitHub repo `ejaubashi/WHOLE` does not exist yet and cannot
  be created from here (no `gh` CLI, GitHub MCP server not responding): the owner creates it and
  sets Pages source to GitHub Actions, then push `main`.
- Next: push and verify the live site, then M2. Delete the worker host in M2 unless the owner objects.

## M1 results (this M1 MacBook, Chrome 159, 1440x800 at DPR 2, on battery in Low Power Mode)
- WebGPU fluid, 102,400 particles, 64^3 grid, main thread: 60.0 fps, p99 under 19 ms, 0 to 0.6%
  dropped across runs, surface climbs to the full 2880x1600. 160k particles drops frames; 220k
  runs at about 32 fps.
- Forced WebGL 2 fallback (glass body): 60.0 fps, 0% dropped, full resolution.
- Worker rendering: input reaches a frame about 16 ms later (p50 30 vs 14 ms; 24 vs 8 ms under
  8 ms of main-thread load), and with that load two of three worker runs dropped 5 to 7% of
  frames. Decision: render on the main thread.
- Safari 17.5 (fallback): macOS Low Power Mode caps it at 30 fps; it held that cap at full
  resolution with 0% dropped. 60 fps in Safari and Safari's actual pixels were not verified.
  The worker path did not report from Safari; not investigated.
- Display-P3: three does not set it. Reconfiguring the canvas context after `renderer.init()` works
  (Chrome reports `display-p3`). Shading is not colour-managed for P3 yet. HDR output not tested.
- Browsers cap the main-thread frame rate at 30 fps to save power: Safari in macOS Low Power Mode,
  and Chrome when the battery was at 13% (most likely its Energy Saver; not confirmed). The engine
  measures the cap at start and takes it as its budget. Chrome did not cap the worker in that
  state. Measure 60 fps targets on mains power.
- Two copies of the lab open at once (for example Chrome plus the Devin browser tab) share one GPU
  and both drop frames. Measure with one copy open.

Governor notes (`src/core/governor.ts`, `src/engine/createEngine.ts`):
- three's timestamp-query pass timers were not usable on this GPU: they summed to more than the
  frame time at a steady 60 fps. They are switched off.
- The GPU signal is the wall time from submitting a frame to `queue.onSubmittedWorkDone()`.
  It sits near 8 to 10 ms here at any resolution and rises when the GPU falls behind, so it is an
  early warning, not a precise cost. Samples taken while the event loop was blocked are discarded.
- Without that signal (WebGL 2) the governor reacts to dropped frames and probes upward with
  exponential backoff.
- The first 90 frames and 30 frames after a resize are ignored. The frame budget comes from the
  measured refresh interval, so a browser cap of 30 fps is accepted instead of fought, and
  120 Hz screens render every second frame.

## Deployment
- `.github/workflows/deploy.yml`: on push to `main`, three jobs in order: test (typecheck, lint,
  unit tests), build (`NEXT_PUBLIC_BASE_PATH=/WHOLE`, static export), deploy (GitHub Pages).
  Actions are pinned to commit SHAs. Playwright smoke tests join the test job in M2.
- The repo's Pages source must be set to "GitHub Actions" once, in Settings > Pages.
- Live URL: https://ejaubashi.github.io/WHOLE/ (lab at `/WHOLE/lab/`).
- The whole site is `noindex` until launch (`src/app/layout.tsx`). Remove that at launch.
- To check a Pages build locally: `NEXT_PUBLIC_BASE_PATH=/WHOLE npm run build`, then
  `NEXT_PUBLIC_BASE_PATH=/WHOLE npm run serve` and open http://localhost:4173/WHOLE/.
- Run status without credentials: https://api.github.com/repos/ejaubashi/WHOLE/actions/runs

## Working rules (from the owner)
- Small milestones, each stated as objective, scope, acceptance criteria. Commit after each approved
  milestone. Never push or deploy unless asked.
- Simulation and rules live apart from UI, with unit tests.
- Pin exact dependency versions; prefer releases at least 7 days old.
- Before calling a step done: typecheck, lint, tests, production build, and a real-browser check.
  Report plainly what was checked and what was not.
- Short reports, no exploratory detours, screenshots only for visual questions.
- Camera, motion sensors and sound are opt-in with a clear off state. Nothing recorded or sent.
- Targets: 60 fps recent laptop, 30+ fps mid-range phone, resolution steps down before frames drop,
  first paint under 2 s on 4G, keyboard operable, WCAG AA, calm non-simulated reduced-motion version.

## Verified stack (2026-12-21; npm registry, MDN compat data 8.1.14, gpuweb status wiki)
| Package | Pin | Note |
| --- | --- | --- |
| next | 16.5.2 | `output: 'export'`; `reactCompiler: true` is top-level and stable since 16.0. |
| react, react-dom | 19.3.1 | |
| babel-plugin-react-compiler | 1.0.0 | |
| typescript | 6.0.3 | 7.1.2 is latest, but eslint-config-next peers `<6.1.0`. |
| three, @types/three | 0.187.0 | 0.188.0 was published on 2026-12-21, too new. Import from `three/webgpu` and `three/tsl`. |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | Not installed yet; add with the design tokens. |
| vitest, vite | 5.1.2, 8.4.4 | Vitest needs Node ^22.12, ^24 or >=26. |
| @playwright/test | 1.66.0 | |
| eslint, eslint-config-next | 10.17.0, 16.5.2 | ESLint 10 needs Node ^20.19, ^22.13 or >=24. |
| @mediapipe/tasks-vision | 1.4.0 | Only if hand tracking is approved. |
| @chenglou/pretext | 1.0.0 | Only if text reflow is approved. API not yet reviewed. |

Decisions:
- Plain three.js, not React Three Fiber. R3F stable is 9.8.2; the WebGPU-first v10 is still beta.
- three's WebGL 2 backend emulates compute with transform feedback: a kernel can write only its own
  element, no atomics. A grid-based particle fluid (MLS-MPM) is WebGPU-only, so the fallback needs a
  different renderer, not a smaller copy of the simulation.
- three r187 sets canvas `toneMapping: extended` when `outputType` is `HalfFloatType` (HDR).
  Display-P3 output through three is not confirmed yet; prove it in M1.
- Reference examples in r187: webgpu_compute_particles_fluid, webgpu_caustics, webgpu_volume_caustics,
  webgpu_refraction, webgpu_backdrop_water, webgpu_hdr.

## Browser support (current: Chrome 159, Safari 27.3, Firefox 162)
- WebGPU, including in workers: Chrome desktop and Android 12+; Safari 26+ only on macOS/iOS 26+;
  Firefox on Windows (141) and Apple-silicon Macs (147). Not on Firefox Android/Linux or Intel-Mac Firefox.
- HDR canvas (`toneMapping`): Chrome/Edge only.
- Scroll-driven animations: Chrome 115, Firefox 159, Safari 26. Anchor positioning: 125, 147, 26.
  Same-document View Transitions: 111, 144, 18. Gate each with `@supports`.
- @property, container queries, linear(), OKLCH, OffscreenCanvas, AudioWorklet: all three engines.
- Vibration: Android Chrome only. None on iOS. DeviceOrientation on iOS needs a permission prompt
  from a user gesture, and HTTPS.

## Environment
- MacBook, Apple M1 (7-core GPU), macOS 14.5. Chrome 159 (WebGPU). Safari 17.5 (no WebGPU, no
  scroll-driven animations, no view transitions): use it as the old-Safari fallback test.
  No Firefox installed. No phones reachable from here.
- Node 24.24.0 is installed through nvm (`.nvmrc`). The default Node on PATH is 23.11.0, which
  ESLint 10 and Vitest 5 reject. In a fresh shell: `export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"`.
- `.npmrc` sets `save-exact=true` and `min-release-age=7`, so npm refuses releases under a week old.
- WHOLE is its own git repo (`main`). The owner's home directory is itself an unrelated git repo:
  never commit there.
- `rg` is not installed; use `grep`.
- Playwright starts Chrome with `--force-color-profile=srgb`; run measurements with `P3=1` to test wide gamut.

## Structure
- `src/core/`: pure logic with unit tests, no three.js and no DOM. Frame statistics, resolution
  governor, refresh-rate plan, quality tiers, camera maths, lab parameters, host/worker protocol.
- `src/engine/`: three.js WebGPURenderer and TSL, DOM-free. `createEngine.ts` owns the frame loop.
  `fluid.ts` is the WebGPU-only MLS-MPM simulation and density ray-march, `sdfBody.ts` the fallback
  glass body, `composite.ts` the shared full-resolution shading, `view.ts` shared camera uniforms.
- `src/host/`: main-thread and worker adapters around the engine. `src/lab/`: the `/lab` page.
- Both surface sources write normal and thickness into one half-float target at a governed
  resolution; the composite pass shades at full canvas resolution.
- `fluid.ts` uses an untyped view of TSL: @types/three 0.187 lacks struct buffers, atomics, node
  arrays and named loops. Everything else is strictly typed.
- The renderer runs with `NoToneMapping` and linear output so three adds no extra full-screen pass;
  tone mapping and the sRGB curve are applied in `composite.ts`.

## Commands
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (static export to `out/`).
- `npm run dev` for development; `npm run serve` serves `out/` at http://localhost:4173.
- `npm run measure` drives the installed Chrome through every lab scenario and prints frame
  statistics; needs `npm run serve` running. `ONLY=webgpu-main,webgl-main`, `DUR=10`, `SHOTS=1`
  (screenshots to `.measure/`), `STILL=1` (no pointer), `EXTRA="n=160000"`, `P3=1`.
  `npm run measure -- safari` opens Safari and collects its report.
- Lab URL parameters: `backend=webgpu|webgl`, `host=worker`, `n=<particles>`, `scale=<0.1-1>`,
  `load=<ms of main-thread work per frame>`, `dur=<seconds>`, `hud=0`, `p3=0`.
- For GitHub Pages builds set `NEXT_PUBLIC_BASE_PATH=/WHOLE`.
