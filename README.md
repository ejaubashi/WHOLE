# WHOLE

A continuous liquid sculpture in a daylight studio. The three studies at `/`, `/light/` and `/touch/` share one canvas. The separate `/lab/` route measures the rendering engine.

Drag the sculpture or focus it and hold an arrow key. **Freeze** stops the motion. **Light** moves the sun even when the shape is frozen. **Aa** puts a short phrase behind the lens. Text stays in memory in the current tab. The circular arrow replays the pour.

## Development

Use Node 24, then run `npm ci` and `npm run dev`.

The studio uses the main thread. Hardware WebGPU runs the particle simulation. WebGL 2 uses an analytic surface with the same studio lighting and typography. Reduced motion starts on a static WebGL frame. Browsers without a usable renderer get the landscape or portrait stills in `public/`.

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
