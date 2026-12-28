# WHOLE

A liquid sculpture suspended over an alpine lake. Six scenes share a single canvas. The separate `/lab/` route measures the rendering engine.

## M4 · Storm

The objective is to let people direct the sculpture or watch six scenes as a continuous, silent 54-second film. Storm adds a lightning strike that breaks the glass into 180 independently moving pieces. Watch them fall and draw back together or freeze the action.

| Scene | Route | Interaction |
| --- | --- | --- |
| Whole | `/` | Drag the glass into a new shape. |
| Light | `/light/` | Move the sun through a molten ring. |
| Touch | `/touch/` | Tap to send ripples through the reflection. |
| Orbit | `/orbit/` | Drag to tilt the rings. |
| Bloom | `/bloom/` | Hold to unfold the petals. |
| Storm | `/storm/` | Tap to summon lightning or drag to turn the wind. |

Choose **Scenes**, use the navigation arrows or scroll. Keyboard users can focus the sculpture and hold an arrow key. **Freeze** stops the motion. **Light** moves the sun even when frozen. **Aa** puts a short phrase behind the lens. Text stays in memory in the current tab. The circular arrow replays the pour.

**Play film** starts a sequence of six nine-second shots. Pause or seek with the timeline. **Exit film** or Escape returns to the original scene and lettering. A hidden tab pauses playback. A visitor who prefers reduced motion starts on a still frame and can opt into either mode.

Acceptance checks cover a continuous canvas across all six routes and browser history, a keyboard-operable film timeline, mobile scene selection, reduced motion and a navigable fallback without graphics acceleration.

## Development

Use Node 24, then run `npm ci` and `npm run dev`.

The studio uses the main thread. Hardware WebGPU runs the particle simulation. WebGL 2 uses an analytic surface with the same studio lighting and typography. Reduced motion starts on a static WebGL frame. Browsers without a usable renderer get the landscape or portrait stills in `public/`.

The skies are original generated panoramas in `public/alpine.webp` and `public/tempest.webp`. The renderer calculates the water, reflections, glass, petals, rings, lightning, rain and camera moves. Bodoni Moda is served locally under the [SIL Open Font License](public/bodoni-moda-license.txt).

To regenerate the stills and scene previews, run `node scripts/stills.mjs` with the development server running. Set `BASE_URL` to target a different server or base path. The script captures each scene directly from the settled WebGL canvas.

## Check the Pages export

```sh
export NEXT_PUBLIC_BASE_PATH=/WHOLE
npm run typecheck
npm run lint
npm test
npm run build
npm run smoke
```

The smoke suite starts its own server on port 4174. Use `npx playwright install chromium` if Chromium is missing, or set `CHROMIUM_PATH` to an installed executable. Keep the same base path when running `npm run serve` to inspect the export under `/WHOLE/` on port 4173.

For hardware measurements, run `BASE_URL=http://localhost:4173/WHOLE npm run measure` with that server running and a single copy of the lab open. The results apply only to the lab renderer.
