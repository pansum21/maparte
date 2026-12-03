import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { motion } from "motion/react";
import CityMap, { PALETTES } from "./CityMap";
import { getOsm } from "./osm";

/* ------------------------------------------------------------------ ticker */

/**
 * The thin band under the hero: one looping line of what the sheet is made of.
 * Two copies of the list, so the -50% keyframe lands on the same word.
 */
const TICKER = [
  "OpenStreetMap geometry",
  "20 street maps",
  "22 colour themes",
  "79 layouts",
  "13 border rules",
  "4 paper sizes",
  "Vector PDF with bleed",
  "300 dpi PNG",
  "Layered SVG",
];

export function Ticker() {
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker__track">
        {[0, 1].map((copy) =>
          TICKER.map((item) => (
            <span className="ticker__item" key={`${copy}-${item}`}>
              <i />
              {item}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- bento */

const SWATCH_KEYS = [
  "paper",
  "ink",
  "blueprint",
  "terracotta",
  "botanical",
  "midnight",
  "newsprint",
];

const BENTO_CITY = getOsm("kyoto");

const LAYERS = ["water", "parks", "blocks", "roads", "type"];

/**
 * The box of dials, set as a bento: one tall plate for the data, then the
 * palettes, the print rules and the size ladder. Every tile catches a warm
 * pool of light under the cursor.
 */
export function ToolsBento() {
  const spotlight = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tile = (event.target as HTMLElement).closest<HTMLElement>(".tile");
    if (!tile) return;
    const box = tile.getBoundingClientRect();
    tile.style.setProperty("--mx", `${event.clientX - box.left}px`);
    tile.style.setProperty("--my", `${event.clientY - box.top}px`);
  };

  return (
    <section className="tools" id="tools" aria-labelledby="tools-title">
      <div className="tools__inner">
        <div className="tools__head" data-reveal>
          <p className="kicker">
            <span className="dot" />
            07 — Everything in the box
          </p>
          <h2 className="tools__title" id="tools-title">
            One sheet. Every dial.
          </h2>
          <p className="tools__lead">
            Map data, palettes, borders and print rules all sit in the same
            editor. Nothing is flattened until you say so.
          </p>
        </div>

        <div className="bento" onPointerMove={spotlight}>
          <article className="tile tile--city" data-reveal style={{ "--n": 0 } as CSSProperties}>
            <div className="tile__map" aria-hidden="true">
              <CityMap data={BENTO_CITY} palette={PALETTES.ink} />
            </div>
            <div className="tile__copy">
              <p className="tile__label">Data</p>
              <h3 className="tile__head">
                Twenty cities,
                <br />
                every street kept.
              </h3>
              <p className="tile__body">
                Real streets, rivers, parks and building blocks, pulled from
                OpenStreetMap at build time and clipped to your frame.
              </p>
            </div>
          </article>

          <article className="tile tile--palettes" data-reveal style={{ "--n": 1 } as CSSProperties}>
            <p className="tile__label">Palettes</p>
            <h3 className="tile__head">Seven moods</h3>
            <p className="tile__body">
              Roads, water, parks and blocks recoloured independently, then
              saved as a palette you can lock.
            </p>
            <div className="swatches">
              {SWATCH_KEYS.map((key) => (
                <span
                  className="swatch"
                  key={key}
                  style={
                    {
                      "--sw": PALETTES[key].bg,
                      "--sw-ink": PALETTES[key].major,
                    } as CSSProperties
                  }
                >
                  <i aria-hidden="true" />
                  <em>{key}</em>
                </span>
              ))}
            </div>
          </article>

          <article className="tile tile--pdf" data-reveal style={{ "--n": 2 } as CSSProperties}>
            <p className="tile__label">Print</p>
            <h3 className="tile__head">Vector PDF</h3>
            <div className="trim" aria-hidden="true">
              <span />
            </div>
            <p className="tile__body">
              Type as outlines, 3 mm bleed, TrimBox and BleedBox set.
            </p>
          </article>

          <article className="tile tile--dpi" data-reveal style={{ "--n": 3 } as CSSProperties}>
            <p className="tile__label">Raster</p>
            <h3 className="tile__head">
              <b>300</b> dpi
            </h3>
            <p className="tile__body">PNG up to 24 × 36 in, at any size you pick.</p>
          </article>

          <article className="tile tile--svg" data-reveal style={{ "--n": 4 } as CSSProperties}>
            <p className="tile__label">Layers</p>
            <h3 className="tile__head">Layered SVG</h3>
            <ul className="layers">
              {LAYERS.map((layer) => (
                <li key={layer}>{layer}</li>
              ))}
            </ul>
          </article>

          <article className="tile tile--data" data-reveal style={{ "--n": 5 } as CSSProperties}>
            <p className="tile__label">Source</p>
            <h3 className="tile__head">OpenStreetMap</h3>
            <p className="tile__body">
              © contributors. Nothing traced, nothing redrawn.
            </p>
          </article>

          <article className="tile tile--sizes" data-reveal style={{ "--n": 6 } as CSSProperties}>
            <p className="tile__label">Paper</p>
            <h3 className="tile__head">Four stock sizes</h3>
            <div className="sheets" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </div>
            <p className="tile__body">Studio · Gallery · Desk · Oversize</p>
          </article>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- step stack */

const STEPS = [
  {
    step: "01",
    tag: "Location",
    head: "Pick any city or route",
    body: "Search 800+ preset cities, drop coordinates, or frame street-level detail at exact zoom without leaving your browser.",
    metric: "Zoom 15m – 200km",
  },
  {
    step: "02",
    tag: "Palette",
    head: "Apply 22 curated themes",
    body: "Switch between Blueprint, Noir, Terracotta, Japanese Ink, Neon, or build custom road, water, and park colours.",
    metric: "22 built-in themes",
  },
  {
    step: "03",
    tag: "Composition",
    head: "Choose layout & border",
    body: "Pick from 79 portrait, landscape, double/triple, or GTA-inspired layouts framed with 1–3 layer gradient neatlines.",
    metric: "79 layouts · 13 borders",
  },
  {
    step: "04",
    tag: "Press Export",
    head: "Download print-ready art",
    body: "Export 300 dpi PNGs, bleed-ready vector PDFs, or layered editable SVGs straight to your wall.",
    metric: "PNG · PDF · SVG",
  },
];

export function Steps() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setActive((prev) => (prev + 1) % STEPS.length);
      }
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="step-stack" id="how" aria-labelledby="steps-title">
      <div className="step-stack__inner">
        <div className="step-stack__head" data-reveal>
          <p className="kicker kicker--light">
            <span className="dot" />
            08 — How it works
          </p>
          <h2 className="step-stack__title" id="steps-title">
            Four steps,
            <br />
            <em>ready for press.</em>
          </h2>
          <p className="step-stack__lead">
            Every stage stays live and editable — click or hover any card in the stack to inspect
            what happens between picking a street and exporting at 300 dpi.
          </p>
          <a className="btn btn--primary" href="/?editor=true">
            Open the editor <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="step-stack__cards" role="tablist" aria-label="Workflow steps">
          {STEPS.map((item, i) => {
            const isActive = i === active;
            return (
              <motion.button
                key={item.step}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`step-stack__card${isActive ? " is-active" : ""}`}
                onClick={() => setActive(i)}
                onPointerEnter={() => setActive(i)}
                animate={{
                  y: isActive ? -6 : i * 2,
                  scale: isActive ? 1.01 : 0.985,
                }}
                transition={{ type: "spring", stiffness: 210, damping: 24 }}
              >
                <div className="step-stack__meta">
                  <span className="step-stack__num">{item.step}</span>
                  <span className="step-stack__tag">{item.tag}</span>
                  <span className="step-stack__metric">{item.metric}</span>
                </div>
                <h3>{item.head}</h3>
                <p>{item.body}</p>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
