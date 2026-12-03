"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import {
  MAPS_CATALOG,
  type Poster,
  type PosterOrientation,
} from "./galleryCatalog";
import "./motionLab.css";

export type { Poster, PosterOrientation };
export { MAPS_CATALOG as POSTERS };

const BOOK_PALETTES = [
  "#1e3a5f",
  "#26332d",
  "#4a2c24",
  "#1c1b18",
  "#2f3e52",
  "#5a3022",
  "#27362e",
  "#33293f",
  "#1c3f4d",
  "#3d3528",
];

function rotateList(items: Poster[], start: number, count = 12): Poster[] {
  if (items.length === 0) return [];
  const size = Math.min(count, items.length);
  return Array.from({ length: size }, (_, k) => items[(start + k) % items.length]);
}

function wrapOffset(index: number, active: number, length: number): number {
  let offset = index - active;
  if (offset > length / 2) offset -= length;
  if (offset < -length / 2) offset += length;
  return offset;
}

function resolveOrientation(
  poster: Poster,
  detectedMap: Record<string, PosterOrientation>,
): PosterOrientation {
  if (poster.orientation && poster.orientation !== "auto") return poster.orientation;
  return detectedMap[poster.src] ?? "portrait";
}

function orientationLabel(orientation: PosterOrientation): string {
  if (orientation === "landscape") return "Landscape · 16:10";
  if (orientation === "square") return "Square · 1:1";
  return "Portrait · 5:7";
}

function aspectRatioFor(orientation: PosterOrientation): string {
  if (orientation === "landscape") return "16 / 10";
  if (orientation === "square") return "1 / 1";
  return "1268 / 1788";
}

function PosterArt({
  poster,
  className = "",
  orientation = "portrait",
  onDetectOrientation,
}: {
  poster: Poster;
  className?: string;
  orientation?: PosterOrientation;
  onDetectOrientation?: (src: string, orientation: PosterOrientation) => void;
}) {
  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    if (!onDetectOrientation) return;
    if (poster.orientation && poster.orientation !== "auto") {
      onDetectOrientation(poster.src, poster.orientation);
      return;
    }
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const ratio = naturalWidth / naturalHeight;
    const next: PosterOrientation =
      ratio > 1.08 ? "landscape" : ratio < 0.92 ? "portrait" : "square";
    onDetectOrientation(poster.src, next);
  };

  return (
    <span className="ml-photo-frame" data-orientation={orientation}>
      <img
        className={`ml-photo ${className}`}
        src={poster.src}
        alt={`${poster.city} map print in ${poster.theme}`}
        draggable={false}
        loading="lazy"
        onLoad={handleLoad}
      />
    </span>
  );
}

/* ----------------------------------------------------------- auto-motion */

function useSectionVisible(ref: React.RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "180px 0px", threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  return visible;
}

type StageControlProps = {
  posters: Poster[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  paused: boolean;
  onPauseHover: (hovered: boolean) => void;
  inView: boolean;
  detectedOrientations: Record<string, PosterOrientation>;
  onDetectOrientation: (src: string, orientation: PosterOrientation) => void;
};

/** Continuous smooth auto-phase loop (RAF), advancing only while visible and unpaused. */
function useContinuousPhase(
  length: number,
  speedItemsPerSec: number,
  targetIndex: number,
  inView: boolean,
  paused: boolean,
  onIndexReach: (index: number) => void,
) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<number>(targetIndex);
  const phaseRef = useRef<number>(targetIndex);
  const lastReportedRef = useRef<number>(targetIndex);
  const manualTargetRef = useRef<number | null>(null);

  useEffect(() => {
    if (length === 0) return;
    if (targetIndex !== lastReportedRef.current) {
      manualTargetRef.current = targetIndex % length;
      lastReportedRef.current = targetIndex % length;
    }
  }, [targetIndex, length]);

  useEffect(() => {
    if (length === 0) return;
    let raf = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let current = phaseRef.current % length;

      if (manualTargetRef.current !== null) {
        const diff = wrapOffset(manualTargetRef.current, current, length);
        if (Math.abs(diff) < 0.015) {
          current = manualTargetRef.current;
          manualTargetRef.current = null;
        } else {
          current = (current + diff * Math.min(1, dt * 8) + length) % length;
        }
        phaseRef.current = current;
        setPhase(current);
      } else if (inView && !paused && !reduced && !document.hidden) {
        current = (current + dt * speedItemsPerSec) % length;
        phaseRef.current = current;
        setPhase(current);

        const rounded = Math.round(current) % length;
        if (rounded !== lastReportedRef.current) {
          lastReportedRef.current = rounded;
          onIndexReach(rounded);
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, paused, reduced, length, speedItemsPerSec, onIndexReach]);

  return phase;
}

/* ----------------------------------------------------- gallery components */

/** 01 · 3D Curved Carousel (@kedhareswer). */
function CurvedCarousel3D({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.34, activeIndex, inView, paused, onSelectIndex);
  const activePoster = posters[activeIndex % posters.length];

  return (
    <div
      className="ml-stage ml-curved-3d"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-hud ml-hud--dark">
        <div className="ml-hud__top">
          <span>FIELD ATLAS · MAPARTE</span>
          <span>AUTO ORBIT · CLICK CARD TO FOCUS</span>
        </div>
        <div className="ml-hud__bottom">
          <span>
            {activePoster.city.toUpperCase()} · {activePoster.theme.toUpperCase()}
          </span>
          <span>
            {String((activeIndex % posters.length) + 1).padStart(2, "0")} /{" "}
            {String(posters.length).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="ml-curved-3d__ring">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2.65) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const xStep = orient === "landscape" ? 78 : 88;
          const flareY = 1 + Math.min(dist, 2.5) * 0.055;
          const scale = Math.max(0.76, 1 - dist * 0.085);

          return (
            <div
              key={poster.id || poster.src}
              className="ml-curved-3d__slot"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${offset * xStep}%, 0, ${-dist * 115}px) rotateY(${offset * -22}deg) scale(${scale}) scaleY(${flareY})`,
                opacity: Math.max(0.2, 1 - Math.max(0, dist - 1.65) * 0.78),
                zIndex: Math.round(30 - dist * 6),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 02 · Arc Gallery (@reacthive — NEW 21st.dev bookmark): dark horizontal chromatic arc ideal for landscape. */
function ArcGallery({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.36, activeIndex, inView, paused, onSelectIndex);
  const activePoster = posters[activeIndex % posters.length];

  return (
    <div
      className="ml-stage ml-arc-webgl"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-hud ml-hud--dark">
        <div className="ml-hud__top">
          <span>SELECTED MAPS · ARC GALLERY</span>
          <span>CHROMATIC DEPTH · LANDSCAPE READY</span>
        </div>
        <div className="ml-hud__bottom">
          <span>
            {activePoster.city.toUpperCase()} · {activePoster.layout.toUpperCase()}
          </span>
          <span>
            {String((activeIndex % posters.length) + 1).padStart(2, "0")} /{" "}
            {String(posters.length).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="ml-arc-webgl__track">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2.55) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const archY = Math.pow(offset, 2) * -18 + 14;
          const xStep = orient === "landscape" ? 76 : 86;
          const scale = Math.max(0.72, 1.05 - dist * 0.14);

          return (
            <div
              key={poster.id || poster.src}
              className="ml-card ml-arc-webgl__card"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${offset * xStep}%, ${archY}px, ${-dist * 80}px) rotate(${offset * 4.5}deg) scale(${scale})`,
                opacity: Math.max(0.24, 1 - dist * 0.28),
                zIndex: Math.round(35 - dist * 6),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              <span className="ml-arc-webgl__chroma" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 03 · Spin Ring Stats (@systra-tools — NEW 21st.dev bookmark): 5-card wide-lens 3D ring. */
function SpinRingStats({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.32, activeIndex, inView, paused, onSelectIndex);

  return (
    <div
      className="ml-stage ml-spin-ring"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-spin-ring__track">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2.6) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const xStep = orient === "landscape" ? 74 : 84;
          const curveZ = -Math.pow(dist, 1.5) * 70;
          const lensY = 1 + dist * 0.08;

          return (
            <div
              key={poster.id || poster.src}
              className="ml-card ml-spin-ring__card"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${offset * xStep}%, ${Math.abs(offset) * -6}px, ${curveZ}px) rotateY(${offset * -28}deg) scale(${Math.max(0.75, 1 - dist * 0.09)}, ${Math.max(0.78, (1 - dist * 0.09) * lensY)})`,
                opacity: Math.max(0.22, 1 - Math.max(0, dist - 1.7) * 0.7),
                zIndex: Math.round(32 - dist * 6),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              <div className="ml-spin-ring__badge">
                <b>{poster.city}</b>
                <span>
                  {poster.theme} · {poster.dimensions}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 04 · Image Stream Hero (@ruixen.ui — NEW 21st.dev bookmark): twin outward perspective streams. */
function ImageStreamHero({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.35, activeIndex, inView, paused, onSelectIndex);
  const activePoster = posters[activeIndex % posters.length];
  const activeOrient = resolveOrientation(activePoster, detectedOrientations);

  const leftWing = posters.slice(0, Math.min(4, posters.length));
  const rightWing = posters.slice(Math.min(4, posters.length), Math.min(8, posters.length));

  return (
    <div
      className="ml-stage ml-stream"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-stream__wing ml-stream__wing--left">
        {leftWing.map((poster, i) => {
          const orient = resolveOrientation(poster, detectedOrientations);
          const shift = ((phase * 0.5 + i) % leftWing.length) / leftWing.length;
          return (
            <div
              key={`L-${poster.id || poster.src}`}
              className="ml-stream__tile"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${-shift * 220}px, ${(i - 1.5) * 48}px, ${-shift * 240}px) rotateY(22deg) scale(${1 - shift * 0.26})`,
                opacity: 0.9 - shift * 0.5,
              }}
              onClick={() => onSelectIndex(i)}
            >
              <PosterArt poster={poster} orientation={orient} onDetectOrientation={onDetectOrientation} />
            </div>
          );
        })}
      </div>

      <div
        className="ml-card ml-stream__center"
        data-orientation={activeOrient}
        style={{ ["--card-ar" as string]: aspectRatioFor(activeOrient) } as CSSProperties}
        onClick={() => onSelectIndex((activeIndex + 1) % posters.length)}
      >
        <PosterArt
          poster={activePoster}
          orientation={activeOrient}
          onDetectOrientation={onDetectOrientation}
        />
        <span className="ml-stream__label">
          {activePoster.city} · {activePoster.theme}
        </span>
      </div>

      <div className="ml-stream__wing ml-stream__wing--right">
        {(rightWing.length > 0 ? rightWing : leftWing).map((poster, i) => {
          const orient = resolveOrientation(poster, detectedOrientations);
          const wingLen = Math.max(1, rightWing.length || leftWing.length);
          const shift = ((phase * 0.5 + i) % wingLen) / wingLen;
          return (
            <div
              key={`R-${poster.id || poster.src}`}
              className="ml-stream__tile"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${shift * 220}px, ${(i - 1.5) * 48}px, ${-shift * 240}px) rotateY(-22deg) scale(${1 - shift * 0.26})`,
                opacity: 0.9 - shift * 0.5,
              }}
              onClick={() => onSelectIndex((i + 4) % posters.length)}
            >
              <PosterArt poster={poster} orientation={orient} onDetectOrientation={onDetectOrientation} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 05 · Dither Helix Carousel (@crafterui). */
function DitherHelix({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.42, activeIndex, inView, paused, onSelectIndex);
  const activePoster = posters[activeIndex % posters.length];

  return (
    <div
      className="ml-stage ml-helix"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-hud ml-hud--light">
        <div className="ml-hud__top">
          <span>MAPARTE STUDIO</span>
          <span>DITHER HELIX · AUTO SPIRAL</span>
        </div>
        <div className="ml-hud__bottom">
          <span>
            {activePoster.city} — {activePoster.theme}
          </span>
          <span>
            {String((activeIndex % posters.length) + 1).padStart(2, "0")} /{" "}
            {String(posters.length).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="ml-helix__spiral">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 3.8) return null;

          const orient = resolveOrientation(poster, detectedOrientations);
          const angleRad = offset * 0.62;
          const x = Math.sin(angleRad) * (orient === "landscape" ? 310 : 285);
          const z = Math.cos(angleRad) * 210 - 190;
          const y = offset * 52;
          const depthFactor = Math.min(1, dist / 3.4);
          const scale = 1.06 - depthFactor * 0.36;

          return (
            <div
              key={poster.id || poster.src}
              className="ml-helix__slot"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${x}px, ${y}px, ${z}px) rotateY(${-offset * 24}deg) scale(${scale})`,
                opacity: Math.max(0.14, 1 - depthFactor * 0.8),
                zIndex: Math.round(40 - dist * 8),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              <span
                className="ml-helix__dither"
                style={{ opacity: Math.min(0.9, Math.max(0, (dist - 0.35) * 0.36)) }}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 06 · Warp Carousel (@louisstudios). */
function WarpCarousel({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.38, activeIndex, inView, paused, onSelectIndex);

  return (
    <div
      className="ml-stage ml-warp"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-warp__ring">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2.75) return null;

          const orient = resolveOrientation(poster, detectedOrientations);
          const xStep = orient === "landscape" ? 72 : 84;
          const warpFlare = 1 + Math.pow(Math.min(dist, 2.6), 1.35) * 0.12;
          const scaleX = Math.max(0.7, 1 - dist * 0.08);
          const tiltY = offset * -32;

          return (
            <div
              key={poster.id || poster.src}
              className="ml-card ml-card--warp"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${offset * xStep}%, ${Math.abs(offset) * -10}px, ${-dist * 95}px) rotateY(${tiltY}deg) skewY(${offset * -2.2}deg) scale(${scaleX}, ${scaleX * warpFlare})`,
                opacity: Math.max(0.18, 1 - Math.max(0, dist - 1.7) * 0.78),
                zIndex: Math.round(30 - dist * 6),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              <span className="ml-warp__rim" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 07 · Collapsing Cards Accordion (@aloksivastava1025). */
function CollapsingCardsAccordion({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const rowCount = Math.min(5, posters.length);
  const windowStart = Math.floor(activeIndex / rowCount) * rowCount;
  const visibleItems = posters.slice(windowStart, windowStart + rowCount);
  const itemsToRender =
    visibleItems.length === rowCount ? visibleItems : posters.slice(0, rowCount);
  const activeSlot = activeIndex % itemsToRender.length;
  const leadOrient = resolveOrientation(itemsToRender[activeSlot], detectedOrientations);

  return (
    <div
      className="ml-stage ml-accordion"
      data-orientation={leadOrient}
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-accordion__row">
        {itemsToRender.map((poster, index) => {
          const isOpen = index === activeSlot;
          const orient = resolveOrientation(poster, detectedOrientations);
          const globalIndex = posters.indexOf(poster);

          return (
            <button
              key={poster.id || poster.src}
              type="button"
              className={`ml-accordion__card${isOpen ? " is-open" : ""}`}
              data-orientation={orient}
              onPointerEnter={() => onSelectIndex(globalIndex >= 0 ? globalIndex : index)}
              onClick={() => onSelectIndex(globalIndex >= 0 ? globalIndex : index)}
              aria-pressed={isOpen}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              <span className="ml-accordion__shade" aria-hidden="true" />
              <span className="ml-accordion__num">
                {String(index + 1).padStart(2, "0")} / 0{itemsToRender.length}
              </span>
              {isOpen ? (
                <span className="ml-accordion__meta">
                  <strong>{poster.city}</strong>
                  <span>
                    {poster.borderName || poster.layout} · {poster.theme}
                  </span>
                </span>
              ) : (
                <span className="ml-accordion__spine">{poster.city}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 08 · 3D Book Carousel Reading Mode (@aloksivastava1025). */
function BookCarousel3D({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const [readingOpen, setReadingOpen] = useState(false);
  const shelf = useMemo(() => posters.slice(0, Math.min(11, posters.length)), [posters]);
  const activeSlot = activeIndex % shelf.length;
  const activePoster = shelf[activeSlot];
  const activeOrient = resolveOrientation(activePoster, detectedOrientations);

  return (
    <div
      className="ml-stage ml-books"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-hud ml-hud--light">
        <div className="ml-hud__top">
          <span>MAPARTE EDITIONS</span>
          <span>CLICK CENTER BOOK FOR READING MODE</span>
        </div>
        <div className="ml-hud__bottom">
          <span>
            {activePoster.city.toUpperCase()} · {activePoster.theme.toUpperCase()}
          </span>
          <span>
            {String(activeSlot + 1).padStart(2, "0")} / {String(shelf.length).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="ml-books__shelf">
        {shelf.map((poster, index) => {
          const offset = wrapOffset(index, activeSlot, shelf.length);
          const dist = Math.abs(offset);
          if (dist > 3) return null;
          const isCenter = offset === 0;
          const orient = resolveOrientation(poster, detectedOrientations);
          const spineColor = BOOK_PALETTES[index % BOOK_PALETTES.length];
          const xPx =
            offset * (orient === "landscape" ? 185 : 148) +
            (offset !== 0 ? Math.sign(offset) * 72 : 0);

          return (
            <motion.button
              key={poster.id || poster.src}
              type="button"
              className={`ml-book${isCenter ? " is-center" : ""}`}
              data-orientation={orient}
              style={
                {
                  ["--spine-color" as string]: spineColor,
                  ["--card-ar" as string]: aspectRatioFor(orient),
                } as CSSProperties
              }
              animate={{
                x: xPx,
                z: isCenter ? 70 : -dist * 55,
                rotateY: isCenter ? 0 : offset < 0 ? 52 : -52,
                scale: isCenter ? 1 : Math.max(0.82, 0.94 - dist * 0.04),
                opacity: dist > 2 ? 0.55 : 1,
                zIndex: 30 - dist * 5,
              }}
              transition={{ type: "spring", stiffness: 150, damping: 21 }}
              onClick={() => {
                if (isCenter) setReadingOpen(true);
                else onSelectIndex(index);
              }}
              aria-label={`${poster.city} book edition`}
            >
              <span className="ml-book__spine">
                <span>{poster.city}</span>
              </span>
              <span className="ml-book__cover">
                <PosterArt
                  poster={poster}
                  orientation={orient}
                  onDetectOrientation={onDetectOrientation}
                />
              </span>
            </motion.button>
          );
        })}
      </div>

      {readingOpen && (
        <div className="ml-book-reader" role="dialog" aria-label={`${activePoster.city} Reading Mode`}>
          <button
            type="button"
            className="ml-book-reader__close"
            onClick={() => setReadingOpen(false)}
          >
            Close ×
          </button>
          <div className="ml-book-reader__spread">
            <div
              className="ml-book-reader__art"
              data-orientation={activeOrient}
              style={{ ["--card-ar" as string]: aspectRatioFor(activeOrient) } as CSSProperties}
            >
              <PosterArt
                poster={activePoster}
                orientation={activeOrient}
                onDetectOrientation={onDetectOrientation}
              />
            </div>
            <div className="ml-book-reader__notes">
              <p className="ml-book-reader__kicker">SELECTED EDITION</p>
              <h3>{activePoster.city}</h3>
              <p className="ml-book-reader__country">{activePoster.country}</p>
              <dl className="ml-book-reader__specs">
                <div><dt>Theme</dt><dd>{activePoster.theme}</dd></div>
                <div><dt>Layout</dt><dd>{activePoster.layout}</dd></div>
                <div><dt>Typography</dt><dd>{activePoster.font}</dd></div>
                <div><dt>Coordinates</dt><dd>{activePoster.coords}</dd></div>
                <div><dt>Format</dt><dd>{orientationLabel(activeOrient)}</dd></div>
              </dl>
              <a className="ml-book-reader__cta" href={activePoster.editorUrl}>
                Open in Editor ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 09 · Glassy Coverflow Carousel (@automateflows). */
function GlassyCoverflow({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;
  const activePoster = posters[active];

  return (
    <div
      className="ml-stage ml-glassy"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-glassy__backdrop" aria-hidden="true" />
      <div className="ml-glassy__deck">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, active, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const xStep = orient === "landscape" ? 62 : 76;

          return (
            <motion.div
              key={poster.id || poster.src}
              className={`ml-card ml-card--glassy${offset === 0 ? " is-active" : ""}`}
              data-orientation={orient}
              style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
              animate={{
                x: `${offset * xStep}%`,
                z: -dist * 90,
                rotateY: offset * -24,
                scale: offset === 0 ? 1 : Math.max(0.7, 0.88 - dist * 0.08),
                opacity: dist > 2 ? 0 : 1 - dist * 0.14,
                zIndex: 25 - dist * 5,
              }}
              transition={{ type: "spring", stiffness: 165, damping: 22 }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
              {offset === 0 && (
                <span className="ml-glassy__pill">
                  {activePoster.theme} · {activePoster.borderName || activePoster.layout}
                </span>
              )}
              <span className="ml-glassy__sheen" aria-hidden="true" />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** 10 · Cover Flow (@louisstudios). */
function CoverFlow({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const reduced = useReducedMotion();
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-coverflow"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-coverflow__theater">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, active, posters.length);
          const depth = Math.abs(offset);
          if (depth > 3) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const xStep = orient === "landscape" ? 48 : 56;

          return (
            <motion.div
              key={poster.id || poster.src}
              className="ml-card ml-card--flow"
              data-orientation={orient}
              style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
              animate={{
                x: `${offset * xStep}%`,
                z: reduced ? 0 : -depth * 85,
                rotateY: reduced ? 0 : offset === 0 ? 0 : Math.sign(offset) * -46,
                scale: offset === 0 ? 1 : Math.max(0.68, 0.86 - depth * 0.06),
                opacity: depth > 3 ? 0 : 1 - depth * 0.16,
                zIndex: 30 - depth * 5,
              }}
              transition={{ type: "spring", stiffness: 155, damping: 21 }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </motion.div>
          );
        })}
        <span className="ml-coverflow__floor" aria-hidden="true" />
      </div>
    </div>
  );
}

/** 11 · Chained Spring Arc Carousel (@aloksivastava1025). */
function ChainedSpringArc({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-chain-arc"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 2) return null;
        const orient = resolveOrientation(poster, detectedOrientations);
        const xStep = orient === "landscape" ? 76 : 92;

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--chain"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${offset * xStep}%`,
              y: dist * 18 + offset * offset * 3,
              rotate: offset * 6,
              scale: 1 - Math.min(dist, 3) * 0.08,
              opacity: dist > 2 ? 0 : 1 - dist * 0.12,
              zIndex: 20 - dist,
            }}
            transition={{ type: "spring", stiffness: 105, damping: 18, mass: 0.8 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 12 · 3D Carousel Panoramic Drum (@cult-ui). */
function DrumCarousel({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-drum"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 3) return null;
        const orient = resolveOrientation(poster, detectedOrientations);
        const xStep = orient === "landscape" ? 72 : 84;

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-drum__slot"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${offset * xStep}%`,
              rotateY: offset * -20,
              scale: offset === 0 ? 1 : Math.max(0.7, 0.9 - dist * 0.07),
              z: -dist * 58,
              opacity: dist > 3 ? 0 : 1 - dist * 0.18,
              zIndex: 25 - dist * 4,
            }}
            transition={{ type: "spring", stiffness: 145, damping: 21 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 13 · Stacked Card Carousel (@kedhareswer). */
function CardDeck({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-deck"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const slot = (index - active + posters.length) % posters.length;
        if (slot > 6) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--deck"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: slot === 0 ? 0 : (slot % 2 === 0 ? 1 : -1) * slot * 14,
              y: -Math.min(slot, 6) * 8,
              scale: 1 - Math.min(slot, 6) * 0.035,
              rotate: slot === 0 ? 0 : slot % 2 === 0 ? 3 : -3,
              zIndex: 20 - slot,
              opacity: 1 - slot * 0.08,
            }}
            transition={{ type: "spring", stiffness: 190, damping: 23 }}
            onClick={() => onSelectIndex((active + 1) % posters.length)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 14 · Tilted Card Carousel (@kedhareswer). */
function TiltCascade({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;
  const node = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(mx, { stiffness: 180, damping: 18 });
  const rotateX = useSpring(my, { stiffness: 180, damping: 18 });

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = node.current?.getBoundingClientRect();
    if (!box || reduced) return;
    mx.set(((event.clientX - box.left) / box.width - 0.5) * 20);
    my.set(((event.clientY - box.top) / box.height - 0.5) * -16);
  };

  return (
    <div
      className="ml-stage ml-cascade"
      ref={node}
      onPointerMove={move}
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
        onPauseHover(false);
      }}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 3) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--cascade"
            data-orientation={orient}
            style={{ rotateX, rotateY, ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${offset * 56}%`,
              y: dist * 16,
              rotate: offset * 3.2,
              scale: 1 - Math.min(dist, 4) * 0.07,
              opacity: dist > 3 ? 0 : 1 - dist * 0.14,
              zIndex: 20 - dist,
            }}
            transition={{ type: "spring", stiffness: 160, damping: 21 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 15 · Glass Folder Cards (@kedhareswer). */
function GlassFolderCards({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-folders"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 2) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-folder"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${offset * 76}%`,
              y: dist * 14 + (offset === 0 ? -8 : 0),
              scale: offset === 0 ? 1 : 0.85,
              rotate: offset * 2,
              zIndex: 20 - dist,
              opacity: dist > 2 ? 0 : 1,
            }}
            transition={{ type: "spring", stiffness: 150, damping: 22 }}
            onClick={() => onSelectIndex(index)}
          >
            <span className="ml-folder__tab">{poster.city}</span>
            <div className="ml-folder__body">
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

/** 16 · Frosted Folder Lookbook (@kedhareswer). */
function FrostedFolderLookbook({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;
  const node = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(mx, { stiffness: 150, damping: 18 });
  const rotateX = useSpring(my, { stiffness: 150, damping: 18 });

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = node.current?.getBoundingClientRect();
    if (!box || reduced) return;
    mx.set(((event.clientX - box.left) / box.width - 0.5) * 20);
    my.set(((event.clientY - box.top) / box.height - 0.5) * -16);
  };

  return (
    <div
      className="ml-stage ml-frosted-lookbook"
      ref={node}
      onPointerMove={move}
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
        onPauseHover(false);
      }}
    >
      <motion.div className="ml-frosted-lookbook__stack" style={{ rotateX, rotateY }}>
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, active, posters.length);
          const depth = Math.abs(offset);
          if (depth > 3) return null;
          const orient = resolveOrientation(poster, detectedOrientations);

          return (
            <motion.div
              key={poster.id || poster.src}
              className="ml-frosted-lookbook__folder"
              data-orientation={orient}
              style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
              animate={{
                x: `${offset * 52}%`,
                y: depth * 12,
                rotate: offset * 2.2,
                scale: 1 - Math.min(depth, 4) * 0.06,
                opacity: depth > 3 ? 0 : 1 - depth * 0.14,
                zIndex: 20 - depth,
              }}
              transition={{ type: "spring", stiffness: 135, damping: 20 }}
              onClick={() => onSelectIndex(index)}
            >
              <span className="ml-folder__tab">{poster.borderName || poster.theme}</span>
              <div className="ml-folder__body">
                <PosterArt
                  poster={poster}
                  orientation={orient}
                  onDetectOrientation={onDetectOrientation}
                />
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}

/** 17 · Picture Rail Image Gallery (@dhxwhy). */
function PictureRail({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-rail"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <span className="ml-rail__bar" />
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 2) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-rail__hang"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${offset * 92}%`,
              rotate: offset === 0 ? 0 : offset < 0 ? -2.2 : 2.2,
              y: offset === 0 ? 10 : 0,
              scale: offset === 0 ? 1 : 0.88,
              zIndex: 20 - dist,
              opacity: dist > 2 ? 0 : 1 - dist * 0.14,
            }}
            transition={{ type: "spring", stiffness: 105, damping: 14 }}
            onClick={() => onSelectIndex(index)}
          >
            <span className="ml-rail__wire" />
            <div className="ml-frame">
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

/** 18 · Staircase Image Carousel (@kedhareswer). */
function Staircase({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-staircase"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const step = wrapOffset(index, active, posters.length);
        const depth = Math.abs(step);
        if (depth > 3) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--stair"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              x: `${step * 52}%`,
              y: depth * 22,
              scale: 1 - Math.min(depth, 4) * 0.08,
              zIndex: 20 - depth,
              opacity: depth > 3 ? 0 : 1 - depth * 0.15,
            }}
            transition={{ type: "spring", stiffness: 170, damping: 22 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 19 · Elastic Gallery (@daiwiikharihar). */
function ElasticGallery({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const cols = Math.min(5, posters.length);
  const open = activeIndex % cols;
  const slice = posters.slice(0, cols);

  return (
    <div
      className="ml-stage ml-elastic"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {slice.map((poster, index) => {
        const orient = resolveOrientation(poster, detectedOrientations);
        const isOpen = index === open;
        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-elastic__column"
            data-orientation={orient}
            onPointerEnter={() => onSelectIndex(index)}
            onClick={() => onSelectIndex(index)}
            animate={{ flexGrow: isOpen ? 2.8 : 1, opacity: isOpen ? 1 : 0.72 }}
            transition={{ type: "spring", stiffness: 145, damping: 21 }}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 20 · Endless Gallery (@helloweblisy). */
function EndlessGallery({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className={`ml-stage ml-endless${paused ? " is-still" : ""}`}
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <div className="ml-endless__track">
        {[0, 1].map((dup) => (
          <div key={dup} className="ml-endless__set" aria-hidden={dup === 1}>
            {posters.map((poster, index) => {
              const orient = resolveOrientation(poster, detectedOrientations);
              const isFocus = index === active;
              return (
                <button
                  key={`${dup}-${poster.id || poster.src}`}
                  type="button"
                  className={`ml-card ml-card--endless${isFocus ? " is-active" : ""}`}
                  data-orientation={orient}
                  style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
                  onClick={() => onSelectIndex(index)}
                >
                  <PosterArt
                    poster={poster}
                    orientation={orient}
                    onDetectOrientation={onDetectOrientation}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 21 · 3D Flip Image Carousel (@kedhareswer). */
function ViewfinderFlip({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;
  const activeOrient = resolveOrientation(posters[active], detectedOrientations);
  const reduced = useReducedMotion();

  return (
    <div
      className="ml-stage ml-viewfinder"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
      onClick={() => onSelectIndex((active + 1) % posters.length)}
    >
      <div
        className="ml-viewfinder__frame"
        data-orientation={activeOrient}
        style={{ ["--card-ar" as string]: aspectRatioFor(activeOrient) } as CSSProperties}
      >
        {posters.map((poster, index) => {
          const orient = resolveOrientation(poster, detectedOrientations);
          return (
            <motion.div
              key={poster.id || poster.src}
              className="ml-viewfinder__face"
              animate={{
                rotateY: reduced ? 0 : index === active ? 0 : index < active ? -92 : 92,
                opacity: index === active ? 1 : 0,
                zIndex: index === active ? 2 : 1,
              }}
              transition={{ duration: 0.72, ease: [0.22, 0.61, 0.36, 1] }}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </motion.div>
          );
        })}
      </div>
      <i className="ml-viewfinder__corner ml-viewfinder__corner--tl" />
      <i className="ml-viewfinder__corner ml-viewfinder__corner--tr" />
      <i className="ml-viewfinder__corner ml-viewfinder__corner--bl" />
      <i className="ml-viewfinder__corner ml-viewfinder__corner--br" />
    </div>
  );
}

/** 22 · Curved Arc Carousel (@kedhareswer). */
function CurvedArc({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-arc"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 2) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--arc"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              rotate: offset * 8.5,
              x: `${offset * 84}%`,
              y: Math.abs(offset) * 16,
              scale: 1 - Math.min(dist, 4) * 0.08,
              opacity: dist > 2 ? 0 : 1 - dist * 0.12,
              zIndex: 20 - dist,
            }}
            transition={{ type: "spring", stiffness: 150, damping: 20 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 23 · Auto Stacking Cards (@kedhareswer). */
function AutoStackingCards({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-scroll-stack"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = (index - active + posters.length) % posters.length;
        if (offset > 6) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--scroll-stack"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              y: offset * -14,
              x: offset * 8,
              rotate: offset === 0 ? 0 : offset % 2 ? -1.8 : 1.8,
              scale: 1 - offset * 0.032,
              zIndex: posters.length - offset,
              opacity: 1 - offset * 0.09,
            }}
            transition={{ type: "spring", stiffness: 180, damping: 22 }}
            onClick={() => onSelectIndex((active + 1) % posters.length)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/** 24 · Works Wheel (@crafterui). */
function WorksWheel({
  posters,
  activeIndex,
  onSelectIndex,
  paused,
  onPauseHover,
  inView,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const phase = useContinuousPhase(posters.length, 0.36, activeIndex, inView, paused, onSelectIndex);

  return (
    <div
      className="ml-stage ml-orbit"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      <span className="ml-orbit__glow" aria-hidden="true" />
      <div className="ml-orbit__center">
        {posters.map((poster, index) => {
          const offset = wrapOffset(index, phase, posters.length);
          const dist = Math.abs(offset);
          if (dist > 2.6) return null;
          const orient = resolveOrientation(poster, detectedOrientations);
          const arcY = Math.pow(offset, 2) * 14;

          return (
            <div
              key={poster.id || poster.src}
              className="ml-card ml-card--orbit"
              data-orientation={orient}
              style={{
                ["--card-ar" as string]: aspectRatioFor(orient),
                transform: `translate3d(${offset * 86}%, ${arcY}px, ${-dist * 60}px) rotate(${offset * -5}deg) scale(${Math.max(0.75, 1 - dist * 0.1)})`,
                opacity: Math.max(0.18, 1 - Math.max(0, dist - 1.6) * 0.8),
                zIndex: Math.round(25 - dist * 5),
              }}
              onClick={() => onSelectIndex(index)}
            >
              <PosterArt
                poster={poster}
                orientation={orient}
                onDetectOrientation={onDetectOrientation}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 25 · Wheel Carousel (@harshjadhavconnect). */
function WheelCarousel({
  posters,
  activeIndex,
  onSelectIndex,
  onPauseHover,
  detectedOrientations,
  onDetectOrientation,
}: StageControlProps) {
  const active = activeIndex % posters.length;

  return (
    <div
      className="ml-stage ml-wheel"
      onPointerEnter={() => onPauseHover(true)}
      onPointerLeave={() => onPauseHover(false)}
    >
      {posters.map((poster, index) => {
        const offset = wrapOffset(index, active, posters.length);
        const dist = Math.abs(offset);
        if (dist > 4) return null;
        const orient = resolveOrientation(poster, detectedOrientations);

        return (
          <motion.div
            key={poster.id || poster.src}
            className="ml-card ml-card--wheel"
            data-orientation={orient}
            style={{ ["--card-ar" as string]: aspectRatioFor(orient) } as CSSProperties}
            animate={{
              rotate: offset * 7.5,
              y: dist * 8,
              scale: 1 - dist * 0.04,
              zIndex: 25 - dist,
              opacity: dist > 4 ? 0 : 1 - dist * 0.1,
            }}
            transition={{ type: "spring", stiffness: 125, damping: 18 }}
            onClick={() => onSelectIndex(index)}
          >
            <PosterArt
              poster={poster}
              orientation={orient}
              onDetectOrientation={onDetectOrientation}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- catalog */

export type GalleryStyleId =
  | "curved-3d"
  | "arc-gallery"
  | "spin-ring"
  | "image-stream"
  | "helix"
  | "warp"
  | "collapsing-cards"
  | "books-3d"
  | "glassy"
  | "coverflow"
  | "chain-arc"
  | "drum"
  | "deck"
  | "cascade"
  | "folders"
  | "frosted-lookbook"
  | "rail"
  | "staircase"
  | "elastic"
  | "endless"
  | "viewfinder"
  | "arc"
  | "scroll-stack"
  | "orbit"
  | "wheel";

type Part = {
  id: GalleryStyleId;
  name: string;
  origin: string;
  note: string;
  bestFor: "Portrait" | "Landscape" | "Both";
  startIndex: number;
  intervalMs?: number;
  render: (props: StageControlProps) => ReactNode;
};

const PARTS: Part[] = [
  { id: "curved-3d", name: "3D Curved Carousel", origin: "kedhareswer", bestFor: "Portrait", note: "Wide panoramic curved strip — flanking prints angle inward across a deep dark stage.", startIndex: 0, render: (p) => <CurvedCarousel3D {...p} /> },
  { id: "arc-gallery", name: "Arc Gallery", origin: "reacthive", bestFor: "Landscape", note: "Chromatic dark WebGL-inspired arc sweeping wide across landscape and portrait plates.", startIndex: 1, render: (p) => <ArcGallery {...p} /> },
  { id: "spin-ring", name: "Spin Ring", origin: "systra-tools", bestFor: "Landscape", note: "Wide-lens 5-card 3D ring carousel with curved edge perspective and live plate badge.", startIndex: 3, render: (p) => <SpinRingStats {...p} /> },
  { id: "image-stream", name: "Image Stream", origin: "ruixen.ui", bestFor: "Landscape", note: "Symmetric perspective rails streaming outward around the centered spotlight artwork.", startIndex: 5, render: (p) => <ImageStreamHero {...p} /> },
  { id: "helix", name: "Dither Helix Carousel", origin: "crafterui", bestFor: "Both", note: "Open 3D helical spiral on pure white paper with halftone dither fade on receding prints.", startIndex: 2, render: (p) => <DitherHelix {...p} /> },
  { id: "warp", name: "Warp Carousel", origin: "louisstudios", bestFor: "Both", note: "Continuous orbital ring with wide-angle peripheral flare and crisp chromatic edge rim.", startIndex: 4, render: (p) => <WarpCarousel {...p} /> },
  { id: "collapsing-cards", name: "Collapsing Cards Accordion", origin: "aloksivastava1025", bestFor: "Landscape", note: "Five-panel horizontal accordion where the active print expands wide while spines collapse cleanly.", startIndex: 6, intervalMs: 2800, render: (p) => <CollapsingCardsAccordion {...p} /> },
  { id: "books-3d", name: "3D Book Carousel", origin: "aloksivastava1025", bestFor: "Portrait", note: "Angled 3D hardcover spines flank the centered edition — click the front book for Reading Mode.", startIndex: 8, intervalMs: 3200, render: (p) => <BookCarousel3D {...p} /> },
  { id: "glassy", name: "Glassy Coverflow", origin: "automateflows", bestFor: "Both", note: "Five prints suspended across a frosted glass stage with active style pill and sheen.", startIndex: 10, render: (p) => <GlassyCoverflow {...p} /> },
  { id: "coverflow", name: "Cover Flow", origin: "louisstudios", bestFor: "Both", note: "Seven-card rounded theater stage with classic angled side covers and subtle floor reflection.", startIndex: 12, render: (p) => <CoverFlow {...p} /> },
  { id: "chain-arc", name: "Chained Spring Arc", origin: "aloksivastava1025", bestFor: "Both", note: "Linked spring motion guides five spacious prints smoothly across a wide gallery arc.", startIndex: 14, render: (p) => <ChainedSpringArc {...p} /> },
  { id: "drum", name: "3D Drum Carousel", origin: "cult-ui", bestFor: "Both", note: "Panoramic seven-print 3D cylinder turning smoothly through the MapArte collection.", startIndex: 16, render: (p) => <DrumCarousel {...p} /> },
  { id: "deck", name: "Stacked Card Carousel", origin: "kedhareswer", bestFor: "Portrait", note: "Spacious layered deck where the front print lifts cleanly and rotates into the stack.", startIndex: 18, render: (p) => <CardDeck {...p} /> },
  { id: "cascade", name: "Tilted Card Carousel", origin: "kedhareswer", bestFor: "Landscape", note: "Pointer-reactive 3D tilted cascade fanned wide across the stage with spring depth.", startIndex: 7, render: (p) => <TiltCascade {...p} /> },
  { id: "folders", name: "Glass Folder Cards", origin: "kedhareswer", bestFor: "Both", note: "Tabbed glass folder cards spread horizontally with the active city elevated in front.", startIndex: 9, render: (p) => <GlassFolderCards {...p} /> },
  { id: "frosted-lookbook", name: "Frosted Lookbook", origin: "kedhareswer", bestFor: "Both", note: "Translucent lookbook folders with interactive 3D pointer tilt and automatic rotation.", startIndex: 11, render: (p) => <FrostedFolderLookbook {...p} /> },
  { id: "rail", name: "Picture Rail Gallery", origin: "dhxwhy", bestFor: "Portrait", note: "Art-print shop hanging rail displaying five framed cities suspended evenly across the wall.", startIndex: 13, render: (p) => <PictureRail {...p} /> },
  { id: "staircase", name: "Staircase Carousel", origin: "kedhareswer", bestFor: "Portrait", note: "Stepped gallery showcase advancing automatically without tying movement to scroll.", startIndex: 15, render: (p) => <Staircase {...p} /> },
  { id: "elastic", name: "Elastic Gallery", origin: "daiwiikharihar", bestFor: "Both", note: "Five elastic columns breathing open smoothly — hover any strip to widen it immediately.", startIndex: 17, render: (p) => <ElasticGallery {...p} /> },
  { id: "endless", name: "Endless Gallery", origin: "helloweblisy", bestFor: "Landscape", note: "Seamless horizontal exhibition marquee that pauses cleanly when hovered.", startIndex: 19, render: (p) => <EndlessGallery {...p} /> },
  { id: "viewfinder", name: "3D Flip Carousel", origin: "kedhareswer", bestFor: "Portrait", note: "Crisp horizontal viewfinder flip framed by architectural corner marks.", startIndex: 2, render: (p) => <ViewfinderFlip {...p} /> },
  { id: "arc", name: "Curved Arc Carousel", origin: "kedhareswer", bestFor: "Both", note: "Five-card sweeping fan where outer prints curve gracefully away in perspective.", startIndex: 4, render: (p) => <CurvedArc {...p} /> },
  { id: "scroll-stack", name: "Auto Stacking Cards", origin: "kedhareswer", bestFor: "Portrait", note: "Spring-loaded vertical print stack cycling automatically through every theme.", startIndex: 6, render: (p) => <AutoStackingCards {...p} /> },
  { id: "orbit", name: "Works Wheel", origin: "crafterui", bestFor: "Both", note: "Centered orbital arc keeping every print upright as the carousel rotates smoothly.", startIndex: 8, render: (p) => <WorksWheel {...p} /> },
  { id: "wheel", name: "Wheel Carousel", origin: "harshjadhavconnect", bestFor: "Portrait", note: "Prints pivoted from a wide lower axis and fanned like an exhibition hand.", startIndex: 10, render: (p) => <WheelCarousel {...p} /> },
];

const PART_BY_ID = new Map(PARTS.map((p) => [p.id, p]));

const CONTINUOUS_IDS = new Set<GalleryStyleId>([
  "curved-3d",
  "arc-gallery",
  "spin-ring",
  "image-stream",
  "helix",
  "warp",
  "orbit",
]);

/* ------------------------------------------- reusable landing showcase */

export type GalleryShowcaseProps = {
  id: string;
  kicker: string;
  title: ReactNode;
  lead: string;
  items: Poster[];
  styleIds: GalleryStyleId[];
  defaultStyle?: GalleryStyleId;
  ctaHref: string;
  ctaLabel: string;
  allowOrientationFilter?: boolean;
  showBorderDetails?: boolean;
};

export function GalleryShowcaseSection({
  id,
  kicker,
  title,
  lead,
  items,
  styleIds,
  defaultStyle,
  ctaHref,
  ctaLabel,
  allowOrientationFilter = false,
  showBorderDetails = false,
}: GalleryShowcaseProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useSectionVisible(sectionRef);
  const reduced = useReducedMotion();

  const [selectedStyle, setSelectedStyle] = useState<GalleryStyleId>(
    defaultStyle || styleIds[0] || "curved-3d",
  );
  const [orientFilter, setOrientFilter] = useState<"all" | "portrait" | "landscape">("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [detectedOrientations, setDetectedOrientations] = useState<
    Record<string, PosterOrientation>
  >({});

  const filteredItems = useMemo(() => {
    if (!allowOrientationFilter || orientFilter === "all") return items;
    const next = items.filter((it) => it.orientation === orientFilter);
    return next.length > 0 ? next : items;
  }, [items, allowOrientationFilter, orientFilter]);

  useEffect(() => {
    setActiveIndex(0);
  }, [orientFilter, selectedStyle]);

  const activePart = PART_BY_ID.get(selectedStyle) || PARTS[0];
  const paused = userPaused || hoverPaused;
  const isContinuous = CONTINUOUS_IDS.has(activePart.id);
  const intervalMs = activePart.intervalMs ?? 2600;

  useEffect(() => {
    if (isContinuous || !inView || paused || reduced || filteredItems.length === 0) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isContinuous, inView, paused, reduced, filteredItems.length, intervalMs]);

  const handleDetectOrientation = useCallback(
    (src: string, orientation: PosterOrientation) => {
      setDetectedOrientations((prev) =>
        prev[src] === orientation ? prev : { ...prev, [src]: orientation },
      );
    },
    [],
  );

  const handleSelectIndex = useCallback(
    (idx: number) => {
      if (filteredItems.length === 0) return;
      setActiveIndex(((idx % filteredItems.length) + filteredItems.length) % filteredItems.length);
    },
    [filteredItems.length],
  );

  const safeIndex = filteredItems.length > 0 ? activeIndex % filteredItems.length : 0;
  const activePoster = filteredItems[safeIndex] || items[0];
  const activeOrient = resolveOrientation(activePoster, detectedOrientations);

  return (
    <section className="rl-part rl-showcase" ref={sectionRef} id={id} aria-label={kicker}>
      <div className="rl-pin">
        <header className="rl-showcase__top">
          <div className="rl-showcase__copy">
            <p className="rl-kicker">{kicker}</p>
            <h2 className="rl-showcase__heading">{title}</h2>
            <p className="rl-showcase__lead">{lead}</p>
          </div>
          <div className="rl-showcase__actions">
            {allowOrientationFilter && (
              <div className="rl-pill-group" role="group" aria-label="Filter orientation">
                {(["all", "portrait", "landscape"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`rl-pill${orientFilter === mode ? " is-active" : ""}`}
                    onClick={() => {
                      setOrientFilter(mode);
                      if (mode === "landscape" && styleIds.includes("collapsing-cards")) {
                        setSelectedStyle("collapsing-cards");
                      } else if (mode === "portrait" && styleIds.includes("curved-3d")) {
                        setSelectedStyle("curved-3d");
                      }
                    }}
                  >
                    {mode === "all" ? `All (${items.length})` : mode === "portrait" ? "Portrait (10)" : "Landscape (10)"}
                  </button>
                ))}
              </div>
            )}
            <a className="rl-btn rl-btn--solid" href={ctaHref}>
              {ctaLabel}
            </a>
          </div>
        </header>

        <div className="rl-style-bar" role="tablist" aria-label={`${kicker} motion treatments`}>
          <span className="rl-style-bar__label">Motion Style:</span>
          <div className="rl-style-bar__pills">
            {styleIds.map((sid) => {
              const part = PART_BY_ID.get(sid);
              if (!part) return null;
              const isSelected = sid === selectedStyle;
              return (
                <button
                  key={sid}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`rl-style-pill${isSelected ? " is-active" : ""}`}
                  onClick={() => setSelectedStyle(sid)}
                >
                  {part.name}
                  <small>{part.bestFor}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`rl-stage rl-stage--${activePart.id}${reduced ? " is-still" : ""}`}
          data-active-orientation={activeOrient}
        >
          {activePart.render({
            posters: filteredItems,
            activeIndex: safeIndex,
            onSelectIndex: handleSelectIndex,
            paused,
            onPauseHover: setHoverPaused,
            inView,
            detectedOrientations,
            onDetectOrientation: handleDetectOrientation,
          })}
        </div>

        <footer className="rl-inspector" aria-live="polite">
          <div className="rl-inspector__place">
            <span className="rl-inspector__step">
              {String(safeIndex + 1).padStart(2, "0")} /{" "}
              {String(filteredItems.length).padStart(2, "0")}
            </span>
            <div>
              <strong>{activePoster.city}</strong>
              <span>{activePoster.country}</span>
            </div>
          </div>

          <div className="rl-inspector__specs">
            <span className="rl-spec">
              <em>Theme</em>
              {activePoster.paletteColors && activePoster.paletteColors.length > 0 && (
                <span className="rl-swatches" aria-hidden="true">
                  {activePoster.paletteColors.slice(0, 4).map((hex, i) => (
                    <i key={`${hex}-${i}`} style={{ backgroundColor: hex }} />
                  ))}
                </span>
              )}
              <b>{activePoster.theme}</b>
            </span>

            <span className="rl-spec">
              <em>Layout</em>
              <b>{activePoster.layout}</b>
              <small>({activePoster.dimensions})</small>
            </span>

            {(showBorderDetails || activePoster.borderName) && (
              <span className="rl-spec">
                <em>Border</em>
                {activePoster.borderColors && activePoster.borderColors.length > 0 && (
                  <span className="rl-swatches" aria-hidden="true">
                    {activePoster.borderColors.map((hex, i) => (
                      <i key={`${hex}-${i}`} style={{ backgroundColor: hex }} />
                    ))}
                  </span>
                )}
                <b>{activePoster.borderName || "Single Hairline"}</b>
                {activePoster.borderLayers && (
                  <small>({activePoster.borderLayers} · {activePoster.borderColorMode})</small>
                )}
              </span>
            )}

            <span className="rl-spec">
              <em>Font</em>
              <b>{activePoster.font}</b>
            </span>

            <span className="rl-spec">
              <em>Frame</em>
              <b>{orientationLabel(activeOrient)}</b>
            </span>

            <span className="rl-spec rl-spec--coords">
              <em>Coords</em>
              <b>{activePoster.coords}</b>
            </span>
          </div>

          <div className="rl-inspector__controls">
            <a className="rl-ctrl-btn rl-ctrl-btn--edit" href={activePoster.editorUrl}>
              Edit ↗
            </a>
            <button
              type="button"
              className="rl-ctrl-btn"
              onClick={() => handleSelectIndex(safeIndex - 1)}
              aria-label="Previous artwork"
            >
              ‹
            </button>
            <button
              type="button"
              className={`rl-ctrl-btn rl-ctrl-btn--play${userPaused ? " is-paused" : ""}`}
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? "Resume auto motion" : "Pause auto motion"}
            >
              {userPaused ? "▶ Auto" : "❚❚ Pause"}
            </button>
            <button
              type="button"
              className="rl-ctrl-btn"
              onClick={() => handleSelectIndex(safeIndex + 1)}
              aria-label="Next artwork"
            >
              ›
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}

/* ------------------------------------------- standalone motion lab (?lab=motion) */

function PartSection({
  part,
  index,
  total,
}: {
  part: Part;
  index: number;
  total: number;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useSectionVisible(sectionRef);
  const reduced = useReducedMotion();
  const posters = useMemo(() => rotateList(MAPS_CATALOG, part.startIndex, 12), [part.startIndex]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [detectedOrientations, setDetectedOrientations] = useState<
    Record<string, PosterOrientation>
  >({});

  const paused = userPaused || hoverPaused;
  const intervalMs = part.intervalMs ?? 2500;
  const isContinuous = CONTINUOUS_IDS.has(part.id);

  useEffect(() => {
    if (isContinuous || !inView || paused || reduced) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % posters.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isContinuous, inView, paused, reduced, posters.length, intervalMs]);

  const handleDetectOrientation = useCallback(
    (src: string, orientation: PosterOrientation) => {
      setDetectedOrientations((prev) =>
        prev[src] === orientation ? prev : { ...prev, [src]: orientation },
      );
    },
    [],
  );

  const handleSelectIndex = useCallback(
    (idx: number) => {
      const normalized = ((idx % posters.length) + posters.length) % posters.length;
      setActiveIndex(normalized);
    },
    [posters.length],
  );

  const activePoster = posters[activeIndex % posters.length];
  const activeOrient = resolveOrientation(activePoster, detectedOrientations);
  const number = String(index + 1).padStart(2, "0");

  return (
    <section
      className="rl-part"
      ref={sectionRef}
      id={`part-${part.id}`}
      aria-label={part.name}
    >
      <div className="rl-pin">
        <header className="rl-head">
          <span className="rl-count">
            {number} <i>/ {String(total).padStart(2, "0")}</i>
          </span>
          <div className="rl-title">
            <h2>{part.name}</h2>
            <p>{part.note}</p>
          </div>
          <span className="rl-badge">@{part.origin} · {part.bestFor}</span>
        </header>

        <div
          className={`rl-stage rl-stage--${part.id}${reduced ? " is-still" : ""}`}
          data-active-orientation={activeOrient}
        >
          {part.render({
            posters,
            activeIndex,
            onSelectIndex: handleSelectIndex,
            paused,
            onPauseHover: setHoverPaused,
            inView,
            detectedOrientations,
            onDetectOrientation: handleDetectOrientation,
          })}
        </div>

        <footer className="rl-inspector" aria-live="polite">
          <div className="rl-inspector__place">
            <span className="rl-inspector__step">
              {String((activeIndex % posters.length) + 1).padStart(2, "0")} /{" "}
              {String(posters.length).padStart(2, "0")}
            </span>
            <div>
              <strong>{activePoster.city}</strong>
              <span>{activePoster.country}</span>
            </div>
          </div>

          <div className="rl-inspector__specs">
            <span className="rl-spec">
              <em>Theme</em>
              <b>{activePoster.theme}</b>
            </span>
            <span className="rl-spec">
              <em>Font</em>
              <b>{activePoster.font}</b>
            </span>
            <span className="rl-spec">
              <em>Frame</em>
              <b>{orientationLabel(activeOrient)}</b>
            </span>
            <span className="rl-spec rl-spec--coords">
              <em>Coords</em>
              <b>{activePoster.coords}</b>
            </span>
          </div>

          <div className="rl-inspector__controls">
            <button
              type="button"
              className="rl-ctrl-btn"
              onClick={() => handleSelectIndex(activeIndex - 1)}
              aria-label="Previous artwork"
            >
              ‹
            </button>
            <button
              type="button"
              className={`rl-ctrl-btn rl-ctrl-btn--play${userPaused ? " is-paused" : ""}`}
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? "Resume auto motion" : "Pause auto motion"}
            >
              {userPaused ? "▶ Auto" : "❚❚ Pause"}
            </button>
            <button
              type="button"
              className="rl-ctrl-btn"
              onClick={() => handleSelectIndex(activeIndex + 1)}
              aria-label="Next artwork"
            >
              ›
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}

export default function MotionLab({ embedded = false }: { embedded?: boolean }) {
  const [jumpOpen, setJumpOpen] = useState(false);

  const goTo = useCallback((id: string) => {
    const target = document.getElementById(`part-${id}`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    setJumpOpen(false);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setJumpOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={`rl-page${embedded ? " rl-page--embedded" : ""}`}>
      <header className={`rl-intro${embedded ? " rl-intro--embedded" : ""}`}>
        {!embedded && (
          <a className="rl-back" href="/">
            ← MAPARTE
          </a>
        )}
        <p className="rl-kicker">21st.dev gallery bookmarks · auto-motion studio</p>
        <h1>
          Spacious gallery motions, <em>auto-animated live.</em>
        </h1>
        <p className="rl-lede">
          {PARTS.length} curated gallery components including Arc Gallery, Image Stream, Spin Ring,
          3D Curved, Dither Helix, Warp, Collapsing Accordion, 3D Book &amp; Coverflow. Each stage
          adapts automatically to portrait or landscape prints and updates its live settings.
        </p>
        <div className="rl-actions">
          <button
            type="button"
            className="rl-btn rl-btn--solid"
            onClick={() => goTo(PARTS[0].id)}
          >
            Jump to top style ↓
          </button>
          <button
            type="button"
            className="rl-btn"
            onClick={() => setJumpOpen((v) => !v)}
            aria-expanded={jumpOpen}
          >
            {jumpOpen ? "Close index" : `Browse all · ${PARTS.length}`}
          </button>
        </div>
        {jumpOpen && (
          <ol className="rl-index">
            {PARTS.map((part, index) => (
              <li key={part.id}>
                <button type="button" onClick={() => goTo(part.id)}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  {part.name}
                  <i>@{part.origin}</i>
                </button>
              </li>
            ))}
          </ol>
        )}
      </header>

      <div className="rl-list">
        {PARTS.map((part, index) => (
          <PartSection key={part.id} part={part} index={index} total={PARTS.length} />
        ))}
      </div>

      <footer className="rl-outro">
        <p>All {PARTS.length} gallery treatments · orientation-aware · auto-motion active.</p>
        {!embedded && <a href="/">← Back to Maparte</a>}
      </footer>
    </div>
  );
}
