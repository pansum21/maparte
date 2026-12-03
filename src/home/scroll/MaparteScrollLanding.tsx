import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import CityMap, { PALETTES } from "./CityMap";
import { getOsm } from "./osm";
import Poster from "./Poster";
import { Steps, Ticker, ToolsBento } from "./Extras";
import Globe from "./Globe";
import WallProof, { WallSets } from "./WallProof";
import { Magnetic, RevealMask } from "./motionFx";
import "./fonts";
import "./landing.css";
import "@/styles/uiTheme.css";
import UiThemeSwitcher from "@/shared/ui/UiThemeSwitcher";
import { setStaircase } from "./motion";
import { clamp01, ramp, useScrollScene } from "./useScrollScene";
import { GalleryShowcaseSection } from "@/home/MotionLab";
import {
  BORDERS_CATALOG,
  FEATURED_LAYOUTS_CATALOG,
  MAPS_CATALOG,
  THEMES_CATALOG,
} from "@/home/galleryCatalog";
import { PRESET_GALLERY } from "./galleryData";

/* ------------------------------------------------------------------ data */

const HERO_CITY = getOsm("jaipur");
const EXPORT_CITY = getOsm("lisbon");

const STATEMENT = [
  {
    head: "Real geometry",
    body: "Streets, rivers, parks and blocks come straight from OpenStreetMap — clipped to the frame you choose, never redrawn by hand.",
  },
  {
    head: "Your rules",
    body: "Chase the typeface, the paper tone, the border width. Every layer is separate, so nothing is baked in.",
  },
  {
    head: "Print first",
    body: "Vector PDF with bleed and crop marks, a 300 dpi PNG, or the layered SVG if you want to keep editing.",
  },
];

const CITIES = [
  "Kyoto",
  "Lisbon",
  "Jaipur",
  "Portland",
  "Reykjavík",
  "Buenos Aires",
  "Nairobi",
  "Osaka",
  "Tbilisi",
  "Valparaíso",
  "Hanoi",
  "Marrakesh",
  "Montréal",
  "Seoul",
  "Bristol",
];

/* ---------------------------------------------------------------- pieces */

const Mark = () => (
  <svg className="mark" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M2 2h16v16H2z" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M2 8.5h16M2 14h16M8.5 2v16M14 2v16"
      stroke="currentColor"
      strokeWidth="0.85"
      opacity="0.55"
    />
  </svg>
);

const Corners = () => (
  <>
    <span className="poster__mark poster__mark--tl" aria-hidden="true" />
    <span className="poster__mark poster__mark--tr" aria-hidden="true" />
    <span className="poster__mark poster__mark--bl" aria-hidden="true" />
    <span className="poster__mark poster__mark--br" aria-hidden="true" />
  </>
);

/* ------------------------------------------------------------------ page */

const NAV_SECTIONS = [
  { id: "maps", label: "Maps" },
  { id: "themes", label: "Themes" },
  { id: "layouts", label: "Layouts" },
  { id: "borders", label: "Borders" },
  { id: "how", label: "How it works" },
];

export default function MaparteScrollLanding() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("maps");

  useEffect(() => {
    const sections = NAV_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (node): node is HTMLElement => Boolean(node),
    );
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveNav(visible[0].target.id);
      },
      { rootMargin: "-25% 0px -45% 0px", threshold: [0.1, 0.35, 0.6] },
    );
    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);
  const heroRef = useRef<HTMLElement>(null);
  const coordsRef = useRef<HTMLSpanElement>(null);

  const statementRef = useRef<HTMLElement>(null);
  const tagRef = useRef<HTMLElement>(null);

  const presetRef = useRef<HTMLElement>(null);
  const presetView = useRef<HTMLDivElement>(null);

  const exportRef = useRef<HTMLElement>(null);

  /* hero: scroll-out + cursor crosshair with a live coordinate readout */
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = -2;

    const update = () => {
      const p = reduce.matches ? 0 : clamp01(window.scrollY / (window.innerHeight * 0.85));
      if (Math.abs(p - last) > 0.001) {
        last = p;
        el.style.setProperty("--hp", p.toFixed(4));
      }
    };

    const tick = () => {
      update();
      raf = requestAnimationFrame(tick);
    };

    const onScroll = () => update();

    update();
    raf = requestAnimationFrame(tick);
    window.addEventListener("scroll", onScroll, { passive: true });

    const move = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      el.style.setProperty("--cx", `${((x / rect.width) * 100).toFixed(2)}%`);
      el.style.setProperty("--cy", `${((y / rect.height) * 100).toFixed(2)}%`);
      el.style.setProperty("--cxp", `${x.toFixed(0)}px`);
      el.style.setProperty("--cyp", `${y.toFixed(0)}px`);

      // the hero plate is a real crop of Jaipur, so the readout is the
      // coordinate under the cursor inside that crop
      const [cLat, cLon] = HERO_CITY.center;
      const spanLat = HERO_CITY.span / 111320;
      const spanLon = HERO_CITY.span / (111320 * Math.cos((cLat * Math.PI) / 180));
      const lat = cLat + (0.5 - y / rect.height) * spanLat;
      const lng = cLon + (x / rect.width - 0.5) * spanLon;
      if (coordsRef.current) {
        coordsRef.current.textContent = `${Math.abs(lat).toFixed(4)}° ${
          lat >= 0 ? "N" : "S"
        } · ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`;
      }
    };
    el.addEventListener("pointermove", move);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointermove", move);
    };
  }, []);

  /* 02 — the statement: hairline grid drifts behind the copy */
  useScrollScene(
    statementRef,
    useCallback((p, el) => {
      el.style.setProperty("--sp", p.toFixed(4));
    }, [])
  );

  /* 03 — the tagline: three rows of type sliding against the scroll */
  useScrollScene(
    tagRef,
    useCallback((p, el) => {
      el.style.setProperty("--kp", p.toFixed(4));
    }, [])
  );

  /* 05 — presets: the plates step down a staircase */
  useScrollScene(
    presetRef,
    useCallback((p, el) => {
      el.style.setProperty("--pp", p.toFixed(4));
      setStaircase(presetView.current, p);
    }, [])
  );

  /* 07 — export: poster turns to face you as the section arrives */
  useScrollScene(
    exportRef,
    useCallback((p, el) => {
      el.style.setProperty("--ep", ramp(p, 0.05, 0.85).toFixed(4));
    }, [])
  );

  /* small fade-ups for the static blocks */
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nodes.forEach((n) => n.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.18, rootMargin: "0px 0px -8% 0px" }
    );
    nodes.forEach((n) => io.observe(n));

    // Some embedded browsers defer intersection callbacks; this sweep makes
    // sure no copy is left invisible when its block is already on screen.
    const sweep = () => {
      const limit = window.innerHeight * 0.94;
      nodes.forEach((n) => {
        if (n.classList.contains("is-in")) return;
        const rect = n.getBoundingClientRect();
        if (rect.top < limit && rect.bottom > 0) n.classList.add("is-in");
      });
    };
    window.addEventListener("scroll", sweep, { passive: true });
    const timer = window.setTimeout(sweep, 600);

    return () => {
      io.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("scroll", sweep);
    };
  }, []);

  /* one number for the whole page: the nav rule fills as you travel, so no
     stretch of the scroll ever feels dead */
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;

    const update = () => {
      const max = root.scrollHeight - window.innerHeight;
      root.style.setProperty("--page", max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : "0");
    };

    const tick = () => {
      update();
      raf = requestAnimationFrame(tick);
    };

    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="page" id="maparte-landing">
      <header className="nav">
        <a className="nav__logo" href="#top">
          <Mark />
          Maparte
        </a>
        <nav className="nav__links" aria-label="Sections">
          {NAV_SECTIONS.map((sec) => {
            const isActive = activeNav === sec.id;
            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className={isActive ? "is-active" : undefined}
                onClick={() => setActiveNav(sec.id)}
              >
                {sec.label}
                {isActive && (
                  <motion.span
                    className="nav__contour"
                    layoutId="nav-contour"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
              </a>
            );
          })}
          <a href="/blog">Blog</a>
        </nav>
        <button
          className="nav__menu"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="nav-drawer"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
        <UiThemeSwitcher compact />
        <a className="nav__cta" href="/?editor=true">
          Open editor <span aria-hidden="true">↗</span>
        </a>
        <span className="nav__progress" aria-hidden="true" />
        {menuOpen && (
          <nav className="nav__drawer" id="nav-drawer" aria-label="Sections">
            <a href="#maps" onClick={() => setMenuOpen(false)}>
              Map gallery
            </a>
            <a href="#themes" onClick={() => setMenuOpen(false)}>
              Themes
            </a>
            <a href="#layouts" onClick={() => setMenuOpen(false)}>
              Layouts
            </a>
            <a href="#borders" onClick={() => setMenuOpen(false)}>
              Borders
            </a>
            <a href="#presets" onClick={() => setMenuOpen(false)}>
              Presets
            </a>
            <a href="/blog" onClick={() => setMenuOpen(false)}>
              Blog
            </a>
            <div className="nav__drawer-theme">
              <span>UI Theme</span>
              <UiThemeSwitcher compact />
            </div>
          </nav>
        )}
      </header>

      {/* ------------------------------------------------------------ hero */}
      <section className="hero" id="top" ref={heroRef}>
        <div className="hero__map" aria-hidden="true">
          <CityMap data={HERO_CITY} palette={PALETTES.paper} />
        </div>
        <div className="hero__grid" aria-hidden="true" />
        <div className="hero__veil" aria-hidden="true" />
        <div className="hero__spot" aria-hidden="true" />
        <Globe />
        <div className="hero__corners" aria-hidden="true">
          <span>Plate 001 — Jaipur</span>
          <span>OpenStreetMap · vector only</span>
        </div>
        <div className="hero__cross" aria-hidden="true">
          <span className="hero__cross-x" />
          <span className="hero__cross-y" />
          <span className="hero__coords" ref={coordsRef}>
            26.9124° N · 75.7873° E
          </span>
        </div>

        <div className="hero__content">
          <p className="kicker">
            <span className="dot" />
            Custom city posters · real OpenStreetMap data
          </p>
          <h1 className="hero__title">
            {/* The three spans are layout lines; the spaces between them keep
                the accessible name and the indexed text readable as sentences. */}
            <span>Your city,</span>{" "}
            <span>
              <em>drawn</em> line
            </span>{" "}
            <span>by line.</span>
          </h1>
          <p className="hero__lead">
            Every street, river and park of the place you love — plotted into a
            print-ready poster you style yourself.
          </p>
          <div className="hero__actions">
            <Magnetic>
              <a className="btn btn--primary" href="#maps">
                See the gallery <span aria-hidden="true">↗</span>
              </a>
            </Magnetic>
            <Magnetic strength={0.16} pull={8}>
              <a className="btn btn--ghost" href="#themes">
                Browse themes
              </a>
            </Magnetic>
          </div>
          <div className="hero__foot">
            <ul className="hero__facts">
              <li>22 themes</li>
              <li>79 layouts</li>
              <li>13 borders</li>
              <li>PNG · PDF · SVG</li>
            </ul>
            <a className="hero__cue" href="#maps">
              Scroll to explore
              <i aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <Ticker />

      {/* ----------------------------------------- 01 · map gallery (20 PNGs) */}
      <GalleryShowcaseSection
        id="maps"
        kicker="01 — The map gallery"
        title={
          <>
            Twenty cities, <em>real street-level maps.</em>
          </>
        }
        lead="Ten portrait and ten landscape street maps exported directly from OpenStreetMap vectors — switch between Portrait and Landscape views or pick any 21st.dev motion stage below."
        items={MAPS_CATALOG}
        styleIds={[
          "curved-3d",
          "arc-gallery",
          "image-stream",
          "spin-ring",
          "helix",
          "books-3d",
          "collapsing-cards",
          "endless",
        ]}
        defaultStyle="curved-3d"
        allowOrientationFilter={true}
        ctaHref="/maps"
        ctaLabel="Open all 20 maps ↗"
      />

      {/* --------------------------------------- 02 · theme gallery (22 PNGs) */}
      <GalleryShowcaseSection
        id="themes"
        kicker="02 — The theme gallery"
        title={
          <>
            Same streets, <em>twenty-two moods.</em>
          </>
        }
        lead="Every built-in colour theme rendered on iconic cities — view live road, water, and background palette swatches below each print as themes cycle automatically."
        items={THEMES_CATALOG}
        styleIds={[
          "glassy",
          "warp",
          "helix",
          "coverflow",
          "spin-ring",
          "chain-arc",
          "drum",
        ]}
        defaultStyle="glassy"
        ctaHref="/themes"
        ctaLabel="Explore all 22 themes ↗"
      />

      {/* -------------------------------------- 03 · layout gallery (featured) */}
      <GalleryShowcaseSection
        id="layouts"
        kicker="03 — The layout gallery"
        title={
          <>
            Seventy-nine formats, <em>from A0 wall prints to phones.</em>
          </>
        }
        lead="Compare single prints, double & triple city compositions, circular compass editions, wallpapers, and social crops — then browse all 79 layouts inside the full catalog."
        items={FEATURED_LAYOUTS_CATALOG}
        styleIds={[
          "collapsing-cards",
          "books-3d",
          "cascade",
          "deck",
          "folders",
          "staircase",
          "elastic",
        ]}
        defaultStyle="collapsing-cards"
        ctaHref="/layouts"
        ctaLabel="Browse all 79 layouts ↗"
      />

      {/* ------------------------------------- 04 · border gallery (13 x 2 PNGs) */}
      <GalleryShowcaseSection
        id="borders"
        kicker="04 — The border gallery"
        title={
          <>
            Thirteen neatlines, <em>classic ink &amp; gradient mats.</em>
          </>
        }
        lead="Single, double, triple, dashed, dotted, and crosshair cartographer rules paired with crisp white mats and two-stop colour gradients."
        items={BORDERS_CATALOG}
        styleIds={[
          "rail",
          "viewfinder",
          "helix",
          "coverflow",
          "arc",
          "wheel",
          "frosted-lookbook",
          "scroll-stack",
          "orbit",
        ]}
        defaultStyle="rail"
        showBorderDetails={true}
        ctaHref="/borders"
        ctaLabel="Explore all 13 borders ↗"
      />

      {/* ------------------------------------------------- 05 · preset gallery */}
      <section className="gal gal--presets" id="presets" ref={presetRef}>
        <div className="gal__pin">
          <div className="gal__head" data-reveal>
            <div>
              <p className="kicker">
                <span className="dot" />
                05 — The preset gallery
              </p>
              <h2 className="gal__title">
                Four sizes,
                <br />
                one wall each.
              </h2>
            </div>
            <div className="gal__meta">
              <p className="gal__note">
                Studio, gallery, desk and oversize — each with its own stock and
                finish. Same plate, four different walls.
              </p>
            </div>
          </div>

          <div className="gal__rows">
            <div className="gal__viewport" ref={presetView}>
              <div className="gal__track">
                {PRESET_GALLERY.map((poster, i) => (
                  <Poster key={poster.id} {...poster} index={i} className="card--preset" />
                ))}
              </div>
            </div>
          </div>

          <div className="gal__foot">
            <span className="gal__count">
              <b>4</b> stock sizes · six paper stocks
            </span>
            <div className="gal__bar" aria-hidden="true">
              <i />
            </div>
            <span className="gal__hint">scroll ↔ staircase</span>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- 06 · features */}
      <section className="statement" id="features" ref={statementRef}>
        <div className="statement__grid" aria-hidden="true" />
        <div className="statement__inner">
          <p className="kicker">06 — Features</p>
          <p className="statement__big" data-reveal>
            A poster of the place you <em>actually</em> live in — not a skyline
            pulled off a stock site.
          </p>
          <div className="statement__cols">
            {STATEMENT.map((item) => (
              <div key={item.head} data-reveal>
                <h3>{item.head}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ToolsBento />
      <Steps />

      {/* ---------------------------------------------------- 07 · tagline */}
      <section className="tagline" ref={tagRef} aria-label="Any city. Any mood. One sheet.">
        <div className="tagline__row" data-dir="1">
          Any city
        </div>
        <div className="tagline__row" data-dir="-1">
          Any mood
        </div>
        <div className="tagline__row" data-dir="1">
          One sheet
        </div>
        <div className="tagline__marquee" aria-hidden="true">
          <div className="tagline__marquee-track">
            {[...CITIES, ...CITIES].map((city, i) => (
              <span key={`${city}-${i}`}>{city}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ export */}
      <section className="export" id="export" ref={exportRef}>
        <div className="export__grid">
          <div className="export__copy" data-reveal>
            <p className="kicker">Export</p>
            <h2 className="export__title">
              Print-ready,
              <br />
              not screen-ready.
            </h2>
            <p className="export__lead">
              Layered SVG, vector PDF and a 300 dpi PNG at any dimension you
              choose — from a postcard to a gallery wall.
            </p>
            <ul className="export__formats">
              <li>
                <b>PNG</b>
                <span>up to 24 × 36 in at 300 dpi</span>
              </li>
              <li>
                <b>PDF</b>
                <span>vector, with bleed and crop marks</span>
              </li>
              <li>
                <b>SVG</b>
                <span>every layer, still editable</span>
              </li>
            </ul>
            <Magnetic>
              <a className="btn btn--primary" href="/?editor=true">
                Design yours <span aria-hidden="true">↗</span>
              </a>
            </Magnetic>
          </div>

          <div className="export__stage" data-reveal>
            <div className="poster poster--export">
              <Corners />
              <RevealMask className="poster__sheet">
                <CityMap data={EXPORT_CITY} palette={PALETTES.terracotta} />
                <div className="poster__caption">
                  <span className="poster__city">Lisbon</span>
                  <span className="poster__meta">Portugal</span>
                  <span className="poster__meta">38.7130° N · 9.1380° W</span>
                </div>
              </RevealMask>
            </div>
            <span className="export__tag">Plate no. 006 · 50 × 70 cm</span>
          </div>
        </div>
      </section>

      <WallProof />
      <WallSets />

      {/* ------------------------------------------------------------ footer */}
      <footer className="footer">
        <div className="footer__row">
          <p className="footer__mark">MAPARTE</p>
          <nav className="footer__links" aria-label="Footer">
            <a href="/maps">Maps (20)</a>
            <a href="/themes">Themes (22)</a>
            <a href="/layouts">Layouts (79)</a>
            <a href="/borders">Borders (13)</a>
            <a href="/?lab=motion">Motion Studio</a>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#export">Export</a>
            <a href="/blog">Blog</a>
          </nav>
        </div>
        <div className="footer__bottom">
          <span>© 2026 Maparte — map data © OpenStreetMap contributors</span>
          <span>Vector tiles by OpenFreeMap · baked at build time</span>
        </div>
      </footer>
    </div>
  );
}
