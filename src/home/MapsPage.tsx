import { useEffect, useMemo, useState } from "react";
import { MAPS_CATALOG } from "./galleryCatalog";
import UiThemeSwitcher from "@/shared/ui/UiThemeSwitcher";
import "@/home/scroll/fonts";
import "./collections.css";

export default function MapsPage() {
  const [filter, setFilter] = useState<"all" | "portrait" | "landscape">("all");

  useEffect(() => {
    const previous = document.title;
    document.title = "Street Map Gallery — 20 cities in portrait & landscape — MAPARTE";
    return () => {
      document.title = previous;
    };
  }, []);

  const items = useMemo(() => {
    if (filter === "all") return MAPS_CATALOG;
    return MAPS_CATALOG.filter((item) => item.orientation === filter);
  }, [filter]);

  return (
    <div className="cx">
      <header className="cx-head">
        <a className="cx-head__logo" href="/">
          <span className="cx-head__dot" aria-hidden="true" />
          Maparte
        </a>
        <nav className="cx-head__nav" aria-label="Collections">
          <a href="/maps" aria-current="page">Maps</a>
          <a href="/themes">Themes</a>
          <a href="/layouts">Layouts</a>
          <a href="/borders">Borders</a>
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
            <i aria-hidden="true" /> 01 — The map gallery
          </p>
          <h1 className="cx-title">
            Twenty cities,
            <br />
            <em>street level</em> real exports.
          </h1>
          <p className="cx-lead">
            Ten vertical portrait prints and ten wide landscape prints — every city rendered directly
            at street zoom from OpenStreetMap vectors with zero globe view. Pick any plate to open it
            straight inside the editor.
          </p>
          <div className="cx-stats">
            <span><b>{MAPS_CATALOG.length}</b> cities</span>
            <span><b>10</b> portrait A4</span>
            <span><b>10</b> landscape A4</span>
            <span><b>300</b> dpi print ready</span>
          </div>
        </section>

        <section className="cx-sec" aria-labelledby="all-maps">
          <div className="cx-sec__head">
            <h2 className="cx-sec__title" id="all-maps">
              Street map plates
            </h2>
            <div className="cx-filter-bar" role="group" aria-label="Filter map orientation">
              {(["all", "portrait", "landscape"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`cx-filter-pill${filter === mode ? " is-active" : ""}`}
                  onClick={() => setFilter(mode)}
                >
                  {mode === "all" ? `All (${MAPS_CATALOG.length})` : mode === "portrait" ? "Portrait (10)" : "Landscape (10)"}
                </button>
              ))}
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
                    alt={`${item.city} ${item.orientation} street map in ${item.theme}`}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <span className="cx-card__meta">
                  {item.orientation.toUpperCase()} · {item.dimensions}
                </span>
                <span className="cx-card__name">
                  {item.city}, {item.country}
                </span>
                <span className="cx-card__swatches">
                  {(item.paletteColors || []).slice(0, 4).map((hex, i) => (
                    <i key={`${hex}-${i}`} style={{ backgroundColor: hex }} />
                  ))}
                  <em>
                    {item.theme} · {item.font}
                  </em>
                </span>
                <span className="cx-card__note">{item.coords}</span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="cx-foot">
        Maparte is digital only: you design in the browser and download a file.{" "}
        <a href="/themes">All 22 themes</a> · <a href="/layouts">All 79 layouts</a> ·{" "}
        <a href="/borders">All 13 borders</a>.
      </footer>
    </div>
  );
}
