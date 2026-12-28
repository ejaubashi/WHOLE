# WHOLE

A liquid sculpture suspended over an alpine lake. Eight scenes share a single canvas. The separate `/lab/` route measures the rendering engine.

## M6 · Aurora

The camera rises from the glacial canyon of Abyss into the northern lights. A knot of glass unfolds above the lake, weaving through the lettering. Drag across the sky to steer the curtains of light and leave a trail of drifting stars.

| Scene | Route | Interaction |
| --- | --- | --- |
| Whole | `/` | Drag the glass into a new shape. |
| Light | `/light/` | Move the sun through a molten ring. |
| Touch | `/touch/` | Tap to send ripples through the reflection. |
| Orbit | `/orbit/` | Drag to tilt the rings. |
| Bloom | `/bloom/` | Hold to unfold the petals. |
| Storm | `/storm/` | Tap to summon lightning or drag to turn the wind. |
| Abyss | `/abyss/` | Drag to guide the current and hold to brighten the jellyfish. |
| Aurora | `/aurora/` | Drag to paint the sky with stars. |

## Gallery controls

Choose **Scenes** to see all eight works with their gestures. The strip below the artwork links to each scene. Hover or focus a thumbnail for a larger preview on wide screens. With a thumbnail focused, use the left and right arrow keys to browse, Home and End to jump, and Enter to open. You can also scroll or use the navigation arrows.

Focus the sculpture and hold an arrow key to interact. **Freeze** stops the motion. **Light** changes the lighting angle even when frozen. **Aa** adds a word of up to ten characters. **Hide lettering** clears the glass across all scenes. **Show lettering** restores each scene’s custom text. These preferences stay in memory in the current tab.

In Storm, choose **Dive** to follow the last strike underwater. In Abyss, choose **Rise** to surface at night. The circular arrow replays the dive in Abyss, the rise in Aurora and the pour everywhere else.

**Play film** starts a silent 72-second film with eight nine-second shots. The camera dives at 0:54 and resurfaces at 1:03. Hover over the timeline to preview a chapter or drag to seek. Controls fade during uninterrupted playback and return on a tap, pointer movement or key press. The film uses its original titles. **Exit film** or Escape returns to the original scene and lettering. A hidden tab pauses playback. A visitor who prefers reduced motion starts on a still frame and can opt into either mode.

Acceptance checks cover a continuous canvas across all eight routes and browser history, keyboard browsing and timeline previews, lettering visibility, mobile scene selection, replaying both crossings, painting stars, reduced motion and a navigable fallback without graphics acceleration.

## Development

Use Node 24, then run `npm ci` and `npm run dev`.

The studio uses the main thread. Hardware WebGPU runs the particle simulation. WebGL 2 uses an analytic surface with the same studio lighting and typography. Reduced motion starts on a static WebGL frame. Browsers without a usable renderer get the landscape or portrait stills in `public/`.

The mountain views and underwater canyon use original generated scenery in `public/alpine.webp`, `public/tempest.webp`, `public/canyon.webp` and `public/midnight.webp`. The renderer calculates the water, reflections, glass, petals, rings, lightning, rain, jellyfish, aurora, stars and camera moves. During each crossing the two environments share a moving waterline. Abyss and Aurora skip the fluid simulation. The two typefaces, [Bodoni Moda](public/bodoni-moda-license.txt) and [Manrope](public/manrope-license.txt), are served locally under the SIL Open Font License.

To regenerate the stills and scene previews, run `node scripts/stills.mjs` with the development server running. To capture just the final three scenes, run `node scripts/stills.mjs storm abyss aurora`. To update only the thumbnails without lettering, run `node scripts/stills.mjs --previews`. Set `BASE_URL` to target a different server or base path. The script captures each scene directly from the settled WebGL canvas.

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
