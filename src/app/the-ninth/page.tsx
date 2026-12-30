import type { Metadata } from 'next';
import '@fontsource/bodoni-moda/latin-500.css';
import '@fontsource-variable/manrope';
import { sampleOpenings } from '@/core/aperture';
import { Mark } from '@/studio/Icons';
import { Ninth } from '@/ninth/Ninth';
import './ninth.css';

export const metadata: Metadata = {
  title: 'The Ninth — WHOLE',
  description: 'Cast four seconds of empty space in glass and play two films from one print.',
};

export default function Page() {
  const home = (process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/';
  return (
    <Ninth profiles={sampleOpenings()}>
      <main id="stage">
        <header className="mast">
          <a className="brand" href={home} aria-label="Return to WHOLE">
            <Mark />
            WHOLE
          </a>
          <div className="toplinks">
            <button id="info" aria-haspopup="dialog">
              The idea{' '}
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 13 13 3M3 3h10v10" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <button id="create" className="pill">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="7" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="9" cy="9" r="3.2" fill="currentColor" />
              </svg>
              <span>Make yours</span>
            </button>
          </div>
        </header>
        <div className="hero">
          <div className="intro">
            <div className="overline">
              <span className="dot"></span>
              <span id="eyebrow">Study 09</span>
              <i></i>
              <span id="variant">Example</span>
            </div>
            <h1>The Ninth</h1>
            <p id="desc">Move a blade of light through four seconds of empty space inside WHOLE.</p>
          </div>
          <div className="art" id="art">
            <div className="shadow"></div>
            <canvas
              aria-label="Glass sculpture. Drag or use arrow keys to turn it."
              tabIndex={0}
              role="group"
              id="glass"
            ></canvas>
            <canvas
              aria-label="Shape the opening with the pointer or arrow keys."
              tabIndex={0}
              role="group"
              id="take"
              hidden
            ></canvas>
            <div id="paper" hidden>
              <button id="veil" aria-label="Show interlaced print" aria-pressed="false">
                <canvas
                  id="sheet"
                  width="864"
                  height="864"
                  aria-label="Enlarged preview of a decoded frame of the print."
                ></canvas>
              </button>
              <span className="paperlabel">
                <span>WHOLE</span>
                <span id="pagename">01 / 04</span>
              </span>
            </div>
            <span id="artlabel">Drag to turn</span>
          </div>
          <div className="detail">
            <canvas id="screen" width="504" height="340" aria-hidden="true"></canvas>
            <div className="detailcopy">
              <b id="cliptitle">The opening</b>
              <span id="caption">Each outline holds one moment.</span>
            </div>
            <div id="printtools" hidden>
              <div className="choose">
                <button id="row0" aria-pressed="true">
                  Time
                </button>
                <button id="row1" aria-pressed="false">
                  Across
                </button>
              </div>
              <button id="print" className="pill">
                Print both sheets{' '}
                <svg width="15" height="15" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M9 1v12m-5-5 5 5 5-5M2 16h14" fill="none" stroke="currentColor" strokeWidth="1.7" />
                </svg>
              </button>
            </div>
            <div id="recbuttons" hidden>
              <button className="pill" id="begin">
                Start 4 seconds
              </button>
              <button id="cancel">Cancel</button>
            </div>
          </div>
        </div>
        <footer className="toolbar">
          <nav aria-label="Studies">
            <button id="mode0" aria-pressed="true">
              <small>01</small>In time
            </button>
            <button id="mode1" aria-pressed="false">
              <small>02</small>Across
            </button>
            <button id="mode2" aria-pressed="false">
              <small>03</small>On paper
            </button>
          </nav>
          <div className="transport">
            <button id="play" aria-label="Pause">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
                <path id="playicon" d="M4 3h3v12H4zM11 3h3v12h-3z" />
              </svg>
            </button>
            <div className="ruler">
              <div className="steps"></div>
              <input
                id="scrub"
                aria-label="Section of the sculpture"
                type="range"
                min="0"
                max="95"
                step="1"
                defaultValue={38}
              />
            </div>
            <output id="time" htmlFor="scrub"></output>
          </div>
        </footer>
        <div id="notice" role="status" aria-live="polite"></div>
      </main>
      <dialog id="notes" aria-labelledby="origin">
        <button className="close" id="close" aria-label="Close">
          ×
        </button>
        <div className="overline">
          <span className="dot"></span>WHOLE &nbsp; / &nbsp; Study 09
        </div>
        <h2 id="origin">Why the air?</h2>
        <p>
          WHOLE begins with eight sculptures. The ninth is the part you could put a finger through. Here you can cast
          the opening inside the first sculpture.
        </p>
        <ol>
          <li>
            <b>Hold still for a beat.</b> Choose Make yours and move for four seconds. The outline follows your hand.
            A pause repeats the same opening along the cast.
          </li>
          <li>
            <b>Watch twice.</b> In time follows the 96 openings in order. Across cuts from front to back. You see the
            same volume turn into a different film.
          </li>
          <li>
            <b>Take it off-screen.</b> On paper packs four frames from each film into one print. Move a clear mask
            across it to play. Move down one row to change films.
          </li>
        </ol>
        <p className="fine">
          The Ninth samples 49 poses from WHOLE’s opening sculpture. The hand controls its outline, position and
          angle. The print preview enlarges the pixels seen through the mask. Tap the card to see all eight frames
          interlaced. Only movement inside this study is used. It stays in this page until you leave or make another
          cast. No camera, microphone or account.
        </p>
        <button className="pill" id="reset">
          Restore example
        </button>
      </dialog>
      <div id="sheets"></div>
    </Ninth>
  );
}
