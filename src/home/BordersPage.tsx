import { useEffect, useMemo, useState } from "react";
import { BORDERS_CATALOG, BORDER_STYLES_META } from "./galleryCatalog";
import UiThemeSwitcher from "@/shared/ui/UiThemeSwitcher";
import "@/home/scroll/fonts";
import "./collections.css";

type BorderFilter = "all" | "1 Layer" | "2 Layers" | "3 Layers" | "Single" | "Gradient";

export default function BordersPage() {
  const [filter, setFilter] = useState<BorderFilter>("all");

  useEffect(() => {
    const previous = document.title;
    document.title = "Map Border & Frame Gallery — all 13 neatlines — MAPARTE";
    return () => {
      document.title = previous;
    };
  }, []);

  const items = useMemo(() => {
    if (filter === "all") return BORDERS_CATALOG;
    if (filter === "Single" || filter === "Gradient") {
      return BORDERS_CATALOG.filter((item) => item.borderColorMode === filter);
    }
    return BORDERS_CATALOG.filter((item) => item.borderLayers === filter);
  }, [filter]);

  return (
    <div className="cx">
      <header className="cx-head">
        <a className="cx-head__logo" href="/">
          <span className="cx-head__dot" aria-hidden="true" />
          Maparte
        </a>
        <nav className="cx-head__nav" aria-label="Collections">
          <a href="/maps">Maps</a>
          <a href="/themes">Themes</a>
          <a href="/layouts">Layouts</a>
          <a href="/borders" aria-current="page">Borders</a>
          <a href="/blog">Blog</a>
        </nav>
        <UiThemeSwitcher compact />
        <a className="cx-head__cta" href="/?editor=true">
          Create a map <span aria-hidden="true">↗</span>
        </a>
      </header>

      <main>
        <section className="cx-hero">
          <p className="cx-kicker">
            <i aria-hidden="true" /> 04 — The border gallery
          </p>
          <h1 className="cx-title">
            Thirteen neatlines,
            <br />
            <em>single rule to gradient mat.</em>
          </h1>
          <p className="cx-lead">
            Every Maparte border pattern rendered twice on real street maps: once in classic crisp
            ink on warm gallery paper (portrait), and once with a two-stop color gradient on dark
            night &amp; blueprint editions (landscape).
          </p>
          <div className="cx-stats">
            <span><b>{BORDER_STYLES_META.length}</b> border patterns</span>
            <span><b>{BORDERS_CATALOG.length}</b> real PNG renders</span>
            <span><b>1–3</b> rule layers</span>
            <span><b>5</b> gradient mixes</span>
          </div>
        </section>

        <section className="cx-sec" aria-labelledby="all-borders">
          <div className="cx-sec__head">
            <h2 className="cx-sec__title" id="all-borders">
              Border showcase
            </h2>
            <div className="cx-filter-bar" role="group" aria-label="Filter border rules">
              {(["all", "1 Layer", "2 Layers", "3 Layers", "Single", "Gradient"] as const).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`cx-filter-pill${filter === mode ? " is-active" : ""}`}
                    onClick={() => setFilter(mode)}
                  >
                    {mode === "all" ? `All (${BORDERS_CATALOG.length})` : mode}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="cx-grid">
            {items.map((item) => (
              <a className="cx-card" key={item.id} href={item.editorUrl}>
                <span
                  className={`cx-card__shot cx-card__shot--fill${
                    item.orientation === "landscape" ? " cx-card__shot--landscape" : ""
                  }`}
                >
                  <img
                    src={item.src}
                    alt={`${item.borderName} border around ${item.city} map in ${item.theme}`}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <span className="cx-card__meta">
                  {item.borderLayers} · {item.borderColorMode} · {item.orientation.toUpperCase()}
                </span>
                <span className="cx-card__name">{item.borderName}</span>
                <span className="cx-card__swatches">
                  {(item.borderColors || []).map((hex, i) => (
                    <i key={`${hex}-${i}`} style={{ backgroundColor: hex }} />
                  ))}
                  <em>
                    {item.city} · {item.theme}
                  </em>
                </span>
                <span className="cx-card__note">
                  White Mat · {item.dimensions} · {item.font}
                </span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="cx-foot">
        Maparte is digital only: you design in the browser and download a file.{" "}
        <a href="/maps">All 20 maps</a> · <a href="/themes">All 22 themes</a> ·{" "}
        <a href="/layouts">All 79 layouts</a>.
      </footer>
    </div>
  );
}
