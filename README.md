# WHOLE

[WHOLE](https://ejaubashi.github.io/WHOLE/) opens with **A Quarter Turn**. Drag the sculpture until its thirteen glass ribbons form the letter O at 0° or the seven-ring WHOLE mark at 90°. Choose either end of the dial to jump to that view. With the dial focused, use the arrows, Home or End. **Play study** turns the glass through both views in 12 seconds. Escape restores your angle.

The homepage uses two projections of one fixed mesh. The letter follows the sampled contours of Bodoni Moda 500, and the rings follow the same ellipse angles as the header mark. Browsers without WebGL 2 can turn through 15 rendered views.

Choose **Scenes** to enter any of the eight sculptures or **Menu → Full gallery** to start with [Whole](https://ejaubashi.github.io/WHOLE/gallery/). The gallery pieces and the 72-second film share a single canvas. The separate `/lab/` route measures the rendering engine.

## Sculptures

Each piece has its own material and silhouette. A soft shadow and a narrow spectrum of refracted light follow the sculpture across the studio floor. The gallery opens with the sculptures alone. Choose **Aa** to see lettering pass between the folds of glass. The film keeps its titles.

| Scene | Route | Interaction |
| --- | --- | --- |
| Whole | `/gallery/` | Drag to turn thirteen twisted panes of glass. Hold to align them with the seven ellipses of the WHOLE mark. |
| Light | `/light/` | Drag to rotate two stacks of golden lenses around a luminous pearl. |
| Touch | `/touch/` | Tap to send a wave through 265 glass pins beneath a floating drop. |
| Orbit | `/orbit/` | Drag to tilt two trains of copper moons around an eclipse. |
| Bloom | `/bloom/` | Hold to open two spirals of folded glass petals. |
| Storm | `/storm/` | Tap to scatter 180 crystal prisms with lightning or drag to turn the wind. |
| Abyss | `/abyss/` | Drag to guide the current and hold to light up the ribs of the jellyfish. |
| Aurora | `/aurora/` | Drag to paint stars around a pair of pleated wings. |

## The Ninth

[The Ninth](https://ejaubashi.github.io/WHOLE/the-ninth/) casts the opening of the original Whole sculpture in glass. Choose **Make yours** and move inside the rings for four seconds, or press Enter and steer with the arrow keys. Pause for a moment to leave a straight stretch of glass.

**In time** plays the 96 openings in order. **Across** slices the cast from front to back. **On paper** interlaces four frames of each film. Print at actual size on A4 paper and clear film. The printed mask is experimental and needs precise alignment.

## Between Us

[Between Us](https://ejaubashi.github.io/WHOLE/between-us/) folds two words and two drawn lines into a glass letter. Each point in a stroke shapes one of 57 curved sheets on its side. The letters set their twist. Type a word and draw over its line, or focus the line and press Enter to vary it.

Tap the sculpture or press Enter with it focused to unfold both words. For a slower reveal, pull the central pearl up or down. Move back toward the centre to rewind the gesture. Release to settle the folds.

Drag the glass sideways to turn from one word to the other, or vertically to tilt it. With the slider focused, use Shift and the up or down arrow to tilt. Choose **Between us** to reset the view or **Play** to watch the transformation. Browsers without WebGL 2 draw the folds with particles.

Choose **Invite** and copy the link to share your first word and stroke. The recipient can add a reply and send a new link back. **Include both words** shares the finished piece immediately. The words and strokes travel in the URL fragment. Anyone with the link can see its contents.

## Gallery controls

Choose **Scenes** to see all eight works with their gestures. The strip below the artwork links to each scene. Hover or focus a thumbnail for a larger preview on wide screens. With a thumbnail focused, use the left and right arrow keys to browse, Home and End to jump, and Enter to open. You can also scroll or use the navigation arrows.

Focus the sculpture and hold an arrow key to interact. **Freeze** stops the motion. **Light** changes the lighting angle even when frozen. **Aa** adds a word of up to ten characters. **Hide lettering** clears the glass across all scenes. **Show lettering** restores each scene’s custom text. These preferences stay in memory in the current tab.

In Storm, choose **Dive** to follow the last strike underwater. In Abyss, choose **Rise** to surface at night. The circular arrow replays the dive in Abyss, the rise in Aurora and the pour everywhere else.

**Play film** starts a silent 72-second film with eight nine-second shots. The camera dives at 0:54 and resurfaces at 1:03. Hover over the timeline to preview a chapter or drag to seek. Controls fade during uninterrupted playback and return on a tap, pointer movement or key press. The film uses its original titles. **Exit film** or Escape returns to the original scene and lettering. A hidden tab pauses playback. A visitor who prefers reduced motion starts on a still frame and can opt into either mode.

Acceptance checks cover a continuous canvas across all eight routes and browser history, keyboard browsing and timeline previews, lettering visibility, mobile scene selection, replaying both crossings, painting stars, reduced motion and a navigable fallback without graphics acceleration.

## Development

Use Node 24, then run `npm ci` and `npm run dev`.

The studio uses the main thread. Hardware WebGPU runs the particle simulation in Whole and Touch. WebGL 2 uses an analytic surface with the same studio lighting and typography. Reduced motion starts on a static WebGL frame. Browsers without a usable renderer get the landscape or portrait stills in `public/`.

The renderer builds the backdrop and light projections procedurally. The original scenery is archived in `assets/landscapes/` outside the static export. Each glass mesh shares a single set of triangle indices across its poses. The renderer blends positions and normals together to keep reflections moving with each surface. Whole has a third pose built from the same ellipses as the masthead. The six finer ribbons become inlays between the seven main rings.

Storm scatters 132 individually rotating crystals. Abyss shades two translucent bells and a skirt of rippling arms. Aurora interweaves 19 strands of glass. The two crossings share a moving waterline. The two typefaces, [Bodoni Moda](public/bodoni-moda-license.txt) and [Manrope](public/manrope-license.txt), are served locally under the SIL Open Font License.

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
