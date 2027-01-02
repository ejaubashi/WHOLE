# WHOLE

[WHOLE](https://ejaubashi.github.io/WHOLE/) opens with **A Quarter Turn**. Drag the sculpture until its thirteen glass ribbons form the letter O at 0° or the seven-ring WHOLE mark at 90°. Choose either end of the dial to jump to that view. With the dial focused, use the arrows, Home or End. **Play study** turns the glass through both views in 12 seconds. Escape restores your angle.

The homepage uses two projections of one fixed mesh. The letter follows the sampled contours of Bodoni Moda 500, and the rings follow the same ellipse angles as the header mark. Browsers without WebGL 2 can turn through 15 rendered views.

Choose **Scenes** to enter any of the eight sculptures or **Menu → Full gallery** to start with [Whole](https://ejaubashi.github.io/WHOLE/gallery/). The gallery pieces and the 72-second film share a single canvas. The separate `/lab/` route measures the rendering engine.

## Sculptures

Each piece has its own material and silhouette. A soft shadow and a narrow spectrum of refracted light follow the sculpture across the studio floor. The gallery, film and loading images all open without titles.

| Scene | Route | Interaction |
| --- | --- | --- |
| Whole | `/gallery/` | Hold to draw a thirteen-strand knot through a folded triangle into the seven ellipses of the WHOLE mark. |
| Light | `/light/` | Drag to wind or unwind a helix of 66 golden lenses. |
| Touch | `/touch/` | Tap to stretch two opposing waves of suspended droplets. |
| Orbit | `/orbit/` | Drag to tilt a folded disk of copper rings around an eclipse. |
| Bloom | `/bloom/` | Hold to roll back two layers of glass petals and reveal their filaments. |
| Storm | `/storm/` | Tap to scatter two fractured ridges of crystal with lightning or drag to turn the wind. |
| Abyss | `/abyss/` | Drag to guide the current and hold to light up the spiral shell. |
| Aurora | `/aurora/` | Drag to paint stars around two layers of light wound in opposite directions. |

## The Ninth

[The Ninth](https://ejaubashi.github.io/WHOLE/the-ninth/) casts the opening of the original Whole sculpture in glass. Choose **Make yours** and move inside the rings for four seconds, or press Enter and steer with the arrow keys. Pause for a moment to leave a straight stretch of glass.

**In time** plays the 96 openings in order. **Across** slices the cast from front to back. **On paper** interlaces four frames of each film. Print at actual size on A4 paper and clear film. The printed mask is experimental and needs precise alignment.

## Between Us

[Between Us](https://ejaubashi.github.io/WHOLE/between-us/) folds two words and two drawn lines into a glass letter. Each point in a stroke shapes one of 57 curved sheets on its side. The letters set their twist. Type a word and draw over its line, or focus the line and press Enter to vary it.

Tap the sculpture or press Enter with it focused to unfold both words. For a slower reveal, pull the central pearl up or down. Move back toward the centre to rewind the gesture. Release to settle the folds.

Drag the glass sideways to turn from one word to the other, or vertically to tilt it. With the slider focused, use Shift and the up or down arrow to tilt. Choose **Between us** to reset the view or **Play** to watch the transformation. Browsers without WebGL 2 draw the folds with particles.

Choose **Invite** and copy the link to share your first word and stroke. The recipient can add a reply and send a new link back. **Include both words** shares the finished piece immediately. The words and strokes travel in the URL fragment. Anyone with the link can see its contents.

## Gallery controls

Look beneath the first knot for the reflection of a golden helix. Each piece casts the next sculpture onto the floor. Drag the reflection up to raise it through the surface. Pull back or press Escape before releasing to stay. You can also tap the reflection or focus **Lift reflection** and press Enter or Space. When motion is paused, the change is immediate.

Choose **Scenes** to see all eight works. In the row below the artwork, hover or focus a miniature to see it move. On a touchscreen, slide along the row and release to choose a piece. With a miniature focused, use the left and right arrow keys to browse, Home and End to jump, and Enter to open. You can also scroll or use the navigation arrows.

Focus the sculpture and hold an arrow key to interact. **Freeze** stops the motion. **Light** changes the lighting angle even when frozen. **Aa** adds a word of up to ten characters. **Hide lettering** clears the glass across all scenes. **Show lettering** restores each scene’s custom text. These preferences stay in memory in the current tab.

In Storm, choose **Dive** to follow the last strike underwater. In Abyss, choose **Rise** to surface at night. The circular arrow replays the dive in Abyss, the rise in Aurora and the pour everywhere else.

**Play film** starts a silent 72-second film with eight nine-second shots. The camera dives at 0:54 and resurfaces at 1:03. Hover over the timeline to preview a chapter or drag to seek. Controls fade during uninterrupted playback and return on a tap, pointer movement or key press. **Exit film** or Escape returns to the original scene and any personal lettering. A hidden tab pauses playback. A visitor who prefers reduced motion starts on a still frame and can opt into either mode.

Acceptance checks cover a continuous canvas across all eight routes and browser history, keyboard browsing and timeline previews, lettering visibility, mobile scene selection, replaying both crossings, painting stars, reduced motion and a navigable fallback without graphics acceleration.

## Development

Use Node 24, then run `npm ci` and `npm run dev`.

The studio uses the main thread. Hardware WebGPU runs the particle simulation in Whole and Touch. WebGL 2 uses an analytic surface with the same studio lighting and typography. Reduced motion starts on a static WebGL frame. Browsers without a usable renderer get the landscape or portrait stills in `public/`.

The renderer builds the backdrop and light projections procedurally. The original scenery is archived in `assets/landscapes/` outside the static export. Each glass mesh shares a single set of triangle indices across its poses. The renderer blends positions and normals together to keep reflections moving with each surface. Whole has a third pose built from the same ellipses as the masthead. The six finer ribbons become inlays between the seven main rings.

The reflection uses the next sculpture’s actual geometry and lighting. The renderer caches its color and silhouette together while only the water ripples. During a lift the same pose turns with the drag and becomes the active sculpture when the transition finishes. The separate film retains its camera moves.

The miniatures use the same meshes as the full sculptures. Each preview has 24 poses rendered against transparency. The gallery fetches the motion strip only when a visitor pauses over a piece and allows motion. The two typefaces, [Bodoni Moda](public/bodoni-moda-license.txt) and [Manrope](public/manrope-license.txt), are served locally under the SIL Open Font License.

To regenerate the stills and scene previews, run `node scripts/stills.mjs` with the development server running. To capture just the final three scenes, run `node scripts/stills.mjs storm abyss aurora`. Use `--posters` for the landscape and portrait loading images, or `--previews` for the transparent miniatures and their motion strips. The latter runs without a server. Set `BASE_URL` to target a different server or base path for the loading images.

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
