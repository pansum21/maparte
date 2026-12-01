import * as maplibregl from "maplibre-gl";
import type { Map as MaplibreMap } from "maplibre-gl";
import "@/features/map/infrastructure/maplibreWorker";
import type {
  MarkerIconDefinition,
  MarkerItem,
} from "@/features/markers/domain/types";
import { drawMarkersOnCanvas } from "@/features/markers/infrastructure/rendering";
import type { Route } from "@/features/routes/domain/types";
import type { SquareCaptionGeometry } from "@/features/layout/domain/squareCaptionGeometry";
import {
  MINIMAP_GRID,
  buildMinimapOverlayInner,
  hasMinimapContent,
  type MinimapOverlayOptions,
} from "@/features/poster/domain/minimapOverlay";
import { drawRoutesOnCanvas } from "@/features/routes/infrastructure/rendering";
import { routeEndpointMarkerItems } from "@/features/routes/infrastructure/helpers";
import { applyFades } from "@/features/poster/infrastructure/renderer/layers";
import { formatCoordinates } from "@/shared/geo/posterBounds";
import { createCanvasMeasure, layoutCirclePosterCaption } from "@/features/poster/domain/circlePosterCaption";
import { APP_CREDIT_URL } from "@/core/config";
import {
  TEXT_DIMENSION_REFERENCE_PX,
  TEXT_CITY_Y_RATIO,
  TEXT_DIVIDER_Y_RATIO,
  TEXT_COUNTRY_Y_RATIO,
  TEXT_COORDS_Y_RATIO,
  TEXT_EDGE_MARGIN_RATIO,
  CITY_FONT_BASE_PX,
  COUNTRY_FONT_BASE_PX,
  COORDS_FONT_BASE_PX,
  ATTRIBUTION_FONT_BASE_PX,
  PHYSICAL_DIVIDER_GAP_MM,
  PHYSICAL_COUNTRY_GAP_MM,
  PHYSICAL_TAGLINE_GAP_MM,
  PHYSICAL_COORDS_GAP_MM,
  getPosterFontScale,
  formatCityLabel,
  resolveCityDisplay,
  computeCityFontScale,
  computeCityLetterSpacing,
  computeAttributionColor,
  ensureContrastTextColor,
} from "@/features/poster/domain/textLayout";
import type { ResolvedTheme } from "@/features/theme/domain/types";
import { blendHex } from "@/shared/utils/color";
import {
  waitForMapIdle,
  createOffscreenContainer,
  resolveExportRenderParams,
} from "./exportUtils";

interface LayeredSvgOptions {
  map: MaplibreMap;
  exportWidth: number;
  exportHeight: number;
  theme: ResolvedTheme;
  center: { lat: number; lon: number };
  displayCity: string;
  displayCountry: string;
  customDate?: string;
  fontFamily?: string;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  textPosition?: "top" | "center" | "bottom";
  showPosterText: boolean;
  showOverlay: boolean;
  overlayTop?: boolean;
  overlayBottom?: boolean;
  includeCredits: boolean;
  markers: MarkerItem[];
  markerIcons: MarkerIconDefinition[];
  routes?: Route[];
  neatlineSvg?: string;
  showWhiteMat?: boolean;
  matInsetXRatio?: number;
  matInsetYRatio?: number;
  mapInsetXRatio?: number;
  mapInsetYRatio?: number;
  squareCaptionGeometry?: SquareCaptionGeometry;
  frameLayoutGeometry?: any;
  /** Circle ring, route line and navigation arrow over the map window. */
  minimapOverlay?: MinimapOverlayOptions;
}

function renderMapCanvasToDataUrl(
  mapCanvas: HTMLCanvasElement,
  exportWidth: number,
  exportHeight: number,
): string {
  const layerCanvas = document.createElement("canvas");
  layerCanvas.width = exportWidth;
  layerCanvas.height = exportHeight;
  const ctx = layerCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create 2D context for SVG layer export.");
  }
  ctx.clearRect(0, 0, exportWidth, exportHeight);
  ctx.drawImage(mapCanvas, 0, 0, exportWidth, exportHeight);
  return layerCanvas.toDataURL("image/png");
}

/**
 * Collects the rendered features of the whole poster window in one query and
 * groups them by layer.
 *
 * Querying layer by layer was slow enough (one full-canvas pass per layer, ~25
 * of them) that the export stalled for minutes, and a map that had not painted
 * yet answered every one of those passes with an empty list — which silently
 * turned the whole map into a single bitmap. That bitmap is exactly what a
 * reader sees as blur when they zoom into the PDF. One query, retried while it
 * is still empty, keeps the map as vector geometry.
 */
async function queryFeaturesByLayer(
  map: MaplibreMap,
  bounds: [[number, number], [number, number]],
  layerIds: string[],
  timeoutMs = 30_000,
): Promise<Map<string, any[]>> {
  const deadline = performance.now() + timeoutMs;
  const options = layerIds.length > 0 ? { layers: layerIds } : undefined;

  for (;;) {
    let features: any[] = [];
    try {
      features = map.queryRenderedFeatures(bounds, options);
    } catch {
      try {
        features = map.queryRenderedFeatures(options);
      } catch {
        features = [];
      }
    }

    if (features.length > 0) {
      const byLayer = new Map<string, any[]>();
      for (const feature of features) {
        const id = feature?.layer?.id;
        if (!id) continue;
        const bucket = byLayer.get(id);
        if (bucket) bucket.push(feature);
        else byLayer.set(id, [feature]);
      }
      if (byLayer.size > 0) return byLayer;
    }

    if (performance.now() >= deadline) return new Map();
    if (typeof map.triggerRepaint === "function") map.triggerRepaint();
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

function sanitizeLayerId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "-");
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function interpolateWidth(stops: [number, number][], zoom: number): number {
  if (!stops || stops.length === 0) return 1;
  if (zoom <= stops[0][0]) return stops[0][1];
  if (zoom >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [z1, w1] = stops[i];
    const [z2, w2] = stops[i + 1];
    if (zoom >= z1 && zoom <= z2) {
      const t = (zoom - z1) / (z2 - z1);
      return w1 + t * (w2 - w1);
    }
  }
  return stops[stops.length - 1][1];
}

const ROAD_MAJOR_STOPS: [number, number][] = [
  [0, 0.36],
  [3, 0.52],
  [9, 1.1],
  [14, 2.05],
  [18, 3.6],
  [20, 7.2],
  [22, 14.0],
];

const ROAD_MINOR_HIGH_STOPS: [number, number][] = [
  [6, 0.46],
  [10, 0.8],
  [14, 1.48],
  [18, 2.8],
  [20, 5.6],
  [22, 11.0],
];

const ROAD_MINOR_MID_STOPS: [number, number][] = [
  [6, 0.34],
  [10, 0.62],
  [14, 1.2],
  [18, 2.4],
  [20, 4.8],
  [22, 9.5],
];

const ROAD_MINOR_LOW_STOPS: [number, number][] = [
  [6, 0.24],
  [10, 0.44],
  [14, 0.84],
  [18, 1.8],
  [20, 3.6],
  [22, 7.2],
];

const ROAD_PATH_STOPS: [number, number][] = [
  [8, 0.2],
  [12, 0.42],
  [16, 0.85],
  [18, 1.4],
  [20, 2.6],
  [22, 5.0],
];

const WATERWAY_STOPS: [number, number][] = [
  [0, 0.2],
  [6, 0.34],
  [12, 0.8],
  [18, 2.4],
  [20, 5.0],
  [22, 10.0],
];

const RAIL_STOPS: [number, number][] = [
  [3, 0.4],
  [6, 0.7],
  [10, 1.0],
  [18, 1.6],
  [20, 3.2],
  [22, 5.5],
];

function coordsToSvgPath(
  geometry: any,
  project: (lngLat: [number, number]) => { x: number; y: number },
): string {
  if (!geometry || !geometry.type || !geometry.coordinates) return "";

  const fmt = (c: [number, number]) => {
    const pt = project(c);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  };

  if (geometry.type === "LineString") {
    const coords = geometry.coordinates as [number, number][];
    if (coords.length < 2) return "";
    return `M ${coords.map(fmt).join(" L ")}`;
  }

  if (geometry.type === "MultiLineString") {
    const lines = geometry.coordinates as [number, number][][];
    return lines
      .filter((line) => line.length >= 2)
      .map((line) => `M ${line.map(fmt).join(" L ")}`)
      .join(" ");
  }

  if (geometry.type === "Polygon") {
    const rings = geometry.coordinates as [number, number][][];
    return rings
      .filter((ring) => ring.length >= 3)
      .map((ring) => `M ${ring.map(fmt).join(" L ")} Z`)
      .join(" ");
  }

  if (geometry.type === "MultiPolygon") {
    const polys = geometry.coordinates as [number, number][][][];
    return polys
      .map((rings) =>
        rings
          .filter((ring) => ring.length >= 3)
          .map((ring) => `M ${ring.map(fmt).join(" L ")} Z`)
          .join(" "),
      )
      .filter(Boolean)
      .join(" ");
  }

  return "";
}

export async function createLayeredSvgBlobFromMap({
  map,
  exportWidth,
  exportHeight,
  theme,
  center,
  displayCity,
  displayCountry,
  customDate,
  fontFamily,
  fontSize = 16,
  textAlign = "center",
  textPosition = "bottom",
  showPosterText,
  showOverlay,
  overlayTop = showOverlay,
  overlayBottom = showOverlay,
  includeCredits,
  markers,
  markerIcons,
  routes = [],
  neatlineSvg,
  showWhiteMat = false,
  matInsetXRatio,
  matInsetYRatio,
  mapInsetXRatio,
  mapInsetYRatio,
  squareCaptionGeometry,
  minimapOverlay,
}: LayeredSvgOptions): Promise<Blob> {
  await waitForMapIdle(map);

  const {
    center: mapCenter,
    zoom,
    pitch,
    bearing,
    style,
    renderWidth,
    renderHeight,
    pixelRatio,
    markerProjection,
    markerScaleX,
    markerScaleY,
    markerSizeScale,
  } = resolveExportRenderParams(map, exportWidth, exportHeight);

  const offscreenContainer = createOffscreenContainer(renderWidth, renderHeight);
  document.body.appendChild(offscreenContainer);

  const exportMap = new maplibregl.Map({
    container: offscreenContainer,
    style,
    center: [mapCenter.lng, mapCenter.lat],
    zoom,
    pitch,
    bearing,
    interactive: false,
    attributionControl: false,
    pixelRatio,
    canvasContextAttributes: { preserveDrawingBuffer: true },
  });

  try {
    await waitForMapIdle(exportMap);

    const projectCoord = (coord: [number, number]) => {
      const pt = exportMap.project(coord);
      return {
        x: pt.x * (exportWidth / renderWidth),
        y: pt.y * (exportHeight / renderHeight),
      };
    };

    const currentZoom = exportMap.getZoom();
    const scaleFactor = Math.min(exportWidth, exportHeight) / 1000;
    const buildingFill =
      theme.map.buildings ||
      blendHex(theme.map.land || "#ffffff", theme.ui.text || "#111111", 0.14);

    const exportStyle = exportMap.getStyle();
    const layerDefs = exportStyle.layers ?? [];

    // One query for the whole window, grouped by layer. Only the layers that
    // become path geometry are asked for: symbol layers cost a full label
    // layout pass and none of their output is used here.
    const vectorLayerIds = layerDefs
      .filter((layer) => layer.type === "fill" || layer.type === "line")
      .map((layer) => layer.id);

    // It also waits for the offscreen map to paint, so an unready map is never
    // read as an empty one.
    const featuresByLayer = await queryFeaturesByLayer(
      exportMap,
      [
        [0, 0],
        [renderWidth, renderHeight],
      ],
      vectorLayerIds,
    );

    let vectorLayersSvg = "";
    let totalVectorElements = 0;

    // 1. Pure Vector Background
    vectorLayersSvg += `<g id="map-background">\n  <rect width="${exportWidth}" height="${exportHeight}" fill="${theme.map.land}" />\n</g>\n`;

    // 2. Query features and extract mathematical vector paths
    for (const layer of layerDefs) {
      if (layer.id === "background") continue;

      // Skip layers whose zoom range does not include the current export zoom
      if (layer.minzoom !== undefined && currentZoom < layer.minzoom) continue;
      if (layer.maxzoom !== undefined && currentZoom >= layer.maxzoom) continue;

      const features = featuresByLayer.get(layer.id) ?? [];
      if (features.length === 0) continue;

      const pathChunks: string[] = [];
      for (const feat of features) {
        const d = coordsToSvgPath(feat.geometry, projectCoord);
        if (d) pathChunks.push(d);
      }

      if (pathChunks.length === 0) continue;

      totalVectorElements += pathChunks.length;
      const combinedD = pathChunks.join(" ");
      const layerIdSanitized = sanitizeLayerId(layer.id);

      // Determine layer styling
      if (layer.id === "landcover") {
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${theme.map.landcover}" fill-opacity="0.7" />\n</g>\n`;
      } else if (layer.id === "park") {
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${theme.map.parks}" />\n</g>\n`;
      } else if (layer.id === "water") {
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${theme.map.water}" />\n</g>\n`;
      } else if (layer.id === "aeroway") {
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${theme.map.aeroway}" fill-opacity="0.85" />\n</g>\n`;
      } else if (layer.id === "building") {
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${buildingFill}" fill-opacity="0.84" />\n</g>\n`;
      } else if (layer.id === "waterway") {
        const w = Math.max(0.5, interpolateWidth(WATERWAY_STOPS, currentZoom) * scaleFactor);
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="none" stroke="${theme.map.waterway}" stroke-width="${w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />\n</g>\n`;
      } else if (layer.id === "rail") {
        const w = Math.max(0.5, interpolateWidth(RAIL_STOPS, currentZoom) * scaleFactor);
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="none" stroke="${theme.map.rail}" stroke-width="${w.toFixed(2)}" stroke-dasharray="6,4" stroke-opacity="0.7" stroke-linecap="round" stroke-linejoin="round" />\n</g>\n`;
      } else if (layer.id.includes("casing")) {
        let baseWidth = interpolateWidth(ROAD_MINOR_MID_STOPS, currentZoom);
        let casingFactor = 1.25;
        if (layer.id.includes("major")) {
          baseWidth = interpolateWidth(ROAD_MAJOR_STOPS, currentZoom);
          casingFactor = 1.38;
        } else if (layer.id.includes("high")) {
          baseWidth = interpolateWidth(ROAD_MINOR_HIGH_STOPS, currentZoom);
          casingFactor = 1.45;
        } else if (layer.id.includes("path")) {
          baseWidth = interpolateWidth(ROAD_PATH_STOPS, currentZoom);
          casingFactor = 1.6;
        }
        const w = Math.max(1, baseWidth * casingFactor * scaleFactor);
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="none" stroke="${theme.map.roads.outline}" stroke-width="${w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.85" />\n</g>\n`;
      } else if (layer.id.includes("road")) {
        let roadColor = theme.map.roads.minor_mid;
        let w = interpolateWidth(ROAD_MINOR_MID_STOPS, currentZoom);
        let roadOpacity = 0.75;
        if (layer.id.includes("major")) {
          roadColor = theme.map.roads.major;
          w = interpolateWidth(ROAD_MAJOR_STOPS, currentZoom);
          roadOpacity = 1.0;
        } else if (layer.id.includes("high")) {
          roadColor = theme.map.roads.minor_high;
          w = interpolateWidth(ROAD_MINOR_HIGH_STOPS, currentZoom);
          roadOpacity = 0.92;
        } else if (layer.id.includes("low")) {
          roadColor = theme.map.roads.minor_low;
          w = interpolateWidth(ROAD_MINOR_LOW_STOPS, currentZoom);
          roadOpacity = 0.46;
        } else if (layer.id.includes("path")) {
          roadColor = theme.map.roads.path;
          w = interpolateWidth(ROAD_PATH_STOPS, currentZoom);
          roadOpacity = 0.82;
        }
        const strokeW = Math.max(0.4, w * scaleFactor);
        vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="none" stroke="${roadColor}" stroke-width="${strokeW.toFixed(2)}" stroke-opacity="${roadOpacity}" stroke-linecap="round" stroke-linejoin="round" />\n</g>\n`;
      } else {
        // Fallback for custom layers. MapLibre throws when asked for a paint
        // property the layer type does not declare — a fill-color lookup on a
        // line layer aborts the whole vector map — so only ask for the property
        // this layer can actually have, and keep the theme colour otherwise.
        let fillProp: unknown;
        let lineProp: unknown;
        try {
          if (layer.type === "fill") {
            fillProp = exportMap.getPaintProperty(layer.id, "fill-color");
          } else if (layer.type === "line") {
            lineProp = exportMap.getPaintProperty(layer.id, "line-color");
          }
        } catch {
          // Keep the theme colours below.
        }
        if (typeof fillProp === "string") {
          vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="${fillProp}" />\n</g>\n`;
        } else {
          const strokeColor = typeof lineProp === "string" ? lineProp : theme.map.roads.minor_mid;
          vectorLayersSvg += `<g id="map-layer-${layerIdSanitized}">\n  <path d="${combinedD}" fill="none" stroke="${strokeColor}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />\n</g>\n`;
        }
      }
    }

    // Safety fallback: if WebGL context didn't return vector features, fallback to canvas capture
    if (totalVectorElements === 0) {
      vectorLayersSvg = `<g id="map-layer-raster-fallback">\n  <image href="${renderMapCanvasToDataUrl(exportMap.getCanvas(), exportWidth, exportHeight)}" width="${exportWidth}" height="${exportHeight}" preserveAspectRatio="none" />\n</g>\n`;
    }

    // 3. Pure Vector Routes
    let routesSvg = "";
    if (routes.length > 0) {
      const routePaths: string[] = [];
      for (let rIdx = 0; rIdx < routes.length; rIdx++) {
        const route = routes[rIdx];
        if (!route.visible || !route.segments || route.segments.length === 0) continue;
        const segmentPaths: string[] = [];
        for (const seg of route.segments) {
          if (!seg || seg.length < 2) continue;
          const coords: [number, number][] = seg.map((pt) => [pt.lon, pt.lat]);
          const d = coordsToSvgPath({ type: "LineString", coordinates: coords }, projectCoord);
          if (d) segmentPaths.push(d);
        }
        if (segmentPaths.length > 0) {
          const routeColor = route.color || "#e63946";
          const routeWidth = Math.max(1, (route.strokeWidth || 3) * scaleFactor);
          const dash =
            route.lineStyle === "dashed" ? ' stroke-dasharray="8,6"' : "";
          const opacity = route.opacity ?? 1;
          routePaths.push(
            `<path id="route-${rIdx}" d="${segmentPaths.join(" ")}" fill="none" stroke="${routeColor}" stroke-width="${routeWidth.toFixed(2)}"${dash} stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round" />`,
          );
        }
      }
      if (routePaths.length > 0) {
        routesSvg = `<g id="overlay-routes">\n${routePaths.join("\n")}\n</g>\n`;
      }
    }

    // 4. Pure Vector Fades
    let fadesSvg = "";
    if (overlayTop || overlayBottom) {
      const topFadeHeight = exportHeight * 0.22;
      const bottomFadeHeight = exportHeight * 0.32;
      const bottomFadeY = exportHeight - bottomFadeHeight;
      fadesSvg = `
<defs>
  <linearGradient id="maparte-fade-top" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="${theme.ui.bg}" stop-opacity="0.96" />
    <stop offset="60%" stop-color="${theme.ui.bg}" stop-opacity="0.45" />
    <stop offset="100%" stop-color="${theme.ui.bg}" stop-opacity="0" />
  </linearGradient>
  <linearGradient id="maparte-fade-bottom" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="${theme.ui.bg}" stop-opacity="0" />
    <stop offset="40%" stop-color="${theme.ui.bg}" stop-opacity="0.5" />
    <stop offset="100%" stop-color="${theme.ui.bg}" stop-opacity="0.98" />
  </linearGradient>
</defs>
<g id="overlay-fades">
  ${overlayTop ? `<rect x="0" y="0" width="${exportWidth}" height="${topFadeHeight.toFixed(1)}" fill="url(#maparte-fade-top)" />` : ""}
  ${overlayBottom ? `<rect x="0" y="${bottomFadeY.toFixed(1)}" width="${exportWidth}" height="${bottomFadeHeight.toFixed(1)}" fill="url(#maparte-fade-bottom)" />` : ""}
</g>
`;
    }

    // 5. Pure Vector Markers
    let markersSvg = "";
    if (markers.length > 0) {
      const markerItemsSvg: string[] = [];
      for (const m of markers) {
        const pt = projectCoord([m.lon, m.lat]);
        const radius = Math.max(4, (m.size || 16) * 0.5 * scaleFactor);
        const definition = markerIcons.find(icon => icon.id === m.iconId);
        if (definition?.kind === "svg" && definition.svgMarkup) {
          const size = radius * 2;
          const svg = definition.svgMarkup.replace(/marker-(relief|volume)-/g, `${m.id.replace(/[^a-zA-Z0-9]/g, "")}-marker-$1-`).replace(/currentColor/g, m.color || theme.ui.text)
            .replace(/<svg\b[^>]*>/, root => root.replace(/\s(?:width|height)="[^"]*"/g, ""))
            .replace("<svg", `<svg x="${pt.x - radius}" y="${pt.y - radius}" width="${size}" height="${size}"`);
          markerItemsSvg.push(svg);
          continue;
        }
        const strokeW = Math.max(1.5, radius * 0.28);
        markerItemsSvg.push(`  <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${radius.toFixed(1)}" fill="${theme.ui.text}" stroke="${theme.ui.bg}" stroke-width="${strokeW.toFixed(1)}" />`);
        markerItemsSvg.push(`  <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${(radius * 0.35).toFixed(1)}" fill="${theme.ui.bg}" />`);
      }
      if (markerItemsSvg.length > 0) {
        markersSvg = `<g id="overlay-markers">\n${markerItemsSvg.join("\n")}\n</g>\n`;
      }
    }

    // 6. Vector Typography
    const landColor = theme.map?.land || theme.ui?.bg || "#808080";
    const rawTextColor = theme.ui?.text || "#111111";
    const textColor = ensureContrastTextColor(rawTextColor, landColor);
    const attributionColor = computeAttributionColor(textColor, landColor, overlayBottom);
    const attributionAlpha = overlayBottom ? 0.65 : 0.95;
    const cleanFont = (fontFamily || "Times New Roman").replace(/['"]/g, "").trim();
    const isSerif = /serif|times|cormorant|baskerville|lora|merriweather|playfair/i.test(cleanFont);
    const fontFallback = isSerif ? "'Times New Roman', Times, serif" : "'Space Grotesk', sans-serif";
    const titleFontFamily = cleanFont ? `'${cleanFont}', ${fontFallback}` : "'Times New Roman', Times, serif";
    const bodyFontFamily = isSerif ? `'${cleanFont}', 'Times New Roman', Times, serif` : "'IBM Plex Mono', 'Space Grotesk', monospace";

    const dimScale =
      Math.min(exportWidth, exportHeight) / TEXT_DIMENSION_REFERENCE_PX;
    const fontScale = getPosterFontScale(fontSize);
    const maxContentWidth = exportWidth * 0.88;

    const finalMatInsetXRatio = matInsetXRatio ?? (showWhiteMat ? 0.02 : 0.025);
    const finalMatInsetYRatio = matInsetYRatio ?? (showWhiteMat ? 0.02 : 0.025);
    const finalMapInsetXRatio = mapInsetXRatio ?? (showWhiteMat ? 0.055 : 0);
    const finalMapInsetYRatio = mapInsetYRatio ?? (showWhiteMat ? 0.055 : 0);

    let vectorTypographySvg = "";

    if (showPosterText && !squareCaptionGeometry) {
      const hasTagline = Boolean(customDate && customDate.trim().length > 0);
      const aspectRatio = exportWidth / Math.max(1, exportHeight);
      const cityLayout = resolveCityDisplay(displayCity, aspectRatio, false);
      const cityFontScale = computeCityFontScale(displayCity, cityLayout.lines, false);
      
      let cityFontSize = CITY_FONT_BASE_PX * dimScale * fontScale * cityFontScale;

      // SVG auto-fit: ensure city name never overflows export width
      const longestCityLine = cityLayout.lines.reduce((max, l) => l.length > max.length ? l : max, "");
      const approxCityWidth = longestCityLine.length * cityFontSize * 0.65;
      if (approxCityWidth > maxContentWidth && approxCityWidth > 0) {
        cityFontSize = Math.max(12 * dimScale * fontScale, cityFontSize * (maxContentWidth / approxCityWidth));
      }

      let countryFontSize = COUNTRY_FONT_BASE_PX * dimScale * fontScale;
      const approxCountryWidth = displayCountry.length * countryFontSize * 0.65;
      if (approxCountryWidth > maxContentWidth && approxCountryWidth > 0) {
        countryFontSize = Math.max(10 * dimScale * fontScale, countryFontSize * (maxContentWidth / approxCountryWidth));
      }

      const coordsText = formatCoordinates(center.lat, center.lon);
      let coordinateFontSize = COORDS_FONT_BASE_PX * dimScale * fontScale;
      const approxCoordsWidth = coordsText.length * coordinateFontSize * 0.6;
      if (approxCoordsWidth > maxContentWidth && approxCoordsWidth > 0) {
        coordinateFontSize = Math.max(8 * dimScale * fontScale, coordinateFontSize * (maxContentWidth / approxCoordsWidth));
      }

      const taglineFontSize = Math.max(12 * dimScale * fontScale, Math.round(countryFontSize * 0.88));
      const pxPerMm = exportHeight / (29.7 * 10);
      const gapDividerPx = PHYSICAL_DIVIDER_GAP_MM * pxPerMm; // Strictly 2.5 mm
      const gapCountryPx = PHYSICAL_COUNTRY_GAP_MM * pxPerMm; // Strictly 2.8 mm
      const gapTaglinePx = PHYSICAL_TAGLINE_GAP_MM * pxPerMm;
      const gapCoordsPx = PHYSICAL_COORDS_GAP_MM * pxPerMm;

      const lineW = Math.max(1, 3 * dimScale);
      const textX = textAlign === "left" ? exportWidth * 0.05 : textAlign === "right" ? exportWidth * 0.95 : exportWidth * 0.5;
      const textAnchor = textAlign === "left" ? "start" : textAlign === "right" ? "end" : "middle";
      const dividerWidth = Math.min(exportWidth * 0.92, Math.max(exportWidth * 0.08, approxCityWidth));
      const lineX1 = textAlign === "left" ? exportWidth * 0.05 : textAlign === "right" ? exportWidth * 0.95 - dividerWidth : exportWidth * 0.5 - dividerWidth / 2;
      const lineX2 = lineX1 + dividerWidth;

      const yRatio = textPosition === "top" ? 0.14 : textPosition === "center" ? 0.50 : TEXT_CITY_Y_RATIO;
      const cityStartY = exportHeight * (cityLayout.isMultiLine ? yRatio - 0.015 : yRatio);
      const lineSpacing = cityFontSize * 1.08;

      if (cityLayout.isMultiLine) {
        const y1 = cityStartY - (lineSpacing * 0.46);
        const y2 = cityStartY + (lineSpacing * 0.54);
        const isPrefix = cityLayout.lines[0].includes("CITY OF");
        const size1 = isPrefix ? Math.round(cityFontSize * 0.68) : cityFontSize;
        const weight1 = isPrefix ? "500" : "700";
        const letterSpacing1 = isPrefix ? "0.22em" : "0.14em";

        vectorTypographySvg += `
  <text x="${textX}" y="${y1}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${size1}" font-weight="${weight1}" letter-spacing="${letterSpacing1}" fill="${textColor}">${escapeXml(cityLayout.lines[0])}</text>
  <text x="${textX}" y="${y2}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${cityFontSize}" font-weight="700" letter-spacing="0.14em" fill="${textColor}">${escapeXml(cityLayout.lines[1])}</text>
`;
      } else {
        vectorTypographySvg += `
  <text x="${textX}" y="${cityStartY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${cityFontSize}" font-weight="700" letter-spacing="0.16em" fill="${textColor}">${escapeXml(cityLayout.lines[0])}</text>
`;
      }

      const cityBottomY = cityLayout.isMultiLine ? (cityStartY + lineSpacing * 0.54 + cityFontSize * 0.4) : (cityStartY + cityFontSize * 0.45);
      const dividerY = cityBottomY + gapDividerPx;

      if (displayCity && displayCountry) {
        vectorTypographySvg += `
  <line x1="${lineX1}" y1="${dividerY}" x2="${lineX2}" y2="${dividerY}" stroke="${textColor}" stroke-width="${lineW}" stroke-linecap="round" opacity="0.8" />
`;
      }

      const countryY = dividerY + gapCountryPx + countryFontSize * 0.45;
      vectorTypographySvg += `
  <text x="${textX}" y="${countryY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${countryFontSize}" font-weight="600" letter-spacing="0.22em" fill="${textColor}">${escapeXml(displayCountry.toUpperCase())}</text>
`;
      let nextY = countryY + countryFontSize * 0.5;

      if (hasTagline) {
        nextY += gapTaglinePx + taglineFontSize * 0.45;
        vectorTypographySvg += `
  <text x="${textX}" y="${nextY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${bodyFontFamily}" font-size="${taglineFontSize}" font-weight="500" letter-spacing="0.08em" opacity="0.88" fill="${textColor}">${escapeXml(customDate!.trim())}</text>
`;
        nextY += taglineFontSize * 0.5;
      }

      nextY += gapCoordsPx + coordinateFontSize * 0.45;
      vectorTypographySvg += `
  <text x="${textX}" y="${nextY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${bodyFontFamily}" font-size="${coordinateFontSize}" font-weight="500" letter-spacing="0.10em" opacity="0.95" fill="${textColor}">${escapeXml(coordsText)}</text>
`;
    }

    let attributionFontSize = ATTRIBUTION_FONT_BASE_PX * dimScale * fontScale;
    const osmText = "© OpenStreetMap contributors";
    const appText = APP_CREDIT_URL;
    const approxOsmWidth = osmText.length * attributionFontSize * 0.6;
    const approxAppWidth = includeCredits ? appText.length * attributionFontSize * 0.6 : 0;
    const edgeMargin = exportWidth * TEXT_EDGE_MARGIN_RATIO;
    const availableAttrWidth = exportWidth - (edgeMargin * 2) - (includeCredits ? exportWidth * 0.04 : 0);
    const requiredAttrWidth = approxOsmWidth + approxAppWidth;
    if (requiredAttrWidth > availableAttrWidth && requiredAttrWidth > 0) {
      attributionFontSize = Math.max(7 * dimScale * fontScale, attributionFontSize * (availableAttrWidth / requiredAttrWidth));
    }

    // Border clearance calculation: maparte.com is always kept exactly 0.2mm away from the inner border line
    const hasBorder = Boolean(neatlineSvg);
    const pointTwoMmPx = Math.max(3, Math.round((exportWidth / 210) * 0.2)); // 0.2 mm in pixels
    const borderInnerX = hasBorder ? Math.round(exportWidth * (finalMatInsetXRatio + 0.022)) : Math.round(exportWidth * 0.035);
    const borderInnerY = hasBorder ? Math.round(exportHeight * (finalMatInsetYRatio + 0.022)) : Math.round(exportHeight * 0.035);

    const credX = borderInnerX + pointTwoMmPx;
    const attrY = exportHeight - (borderInnerY + pointTwoMmPx);
    const osmX = exportWidth - (borderInnerX + pointTwoMmPx);

    if (!squareCaptionGeometry) vectorTypographySvg += `
  <text x="${osmX}" y="${attrY}" text-anchor="end" dominant-baseline="auto" font-family="${bodyFontFamily}" font-size="${attributionFontSize}" font-weight="300" opacity="${attributionAlpha}" fill="${attributionColor}">© OpenStreetMap contributors</text>
`;

    if (includeCredits && !squareCaptionGeometry) {
      // Dedicated MapArte branding font size: at least 18pt / visible on sheet
      const maparteFontSize = Math.max(attributionFontSize * 1.5, Math.round(55 * dimScale * fontScale));
      vectorTypographySvg += `
  <text x="${credX}" y="${attrY}" text-anchor="start" dominant-baseline="auto" font-family="${bodyFontFamily}" font-size="${maparteFontSize}" font-weight="600" letter-spacing="0.1em" opacity="${Math.min(1, attributionAlpha + 0.2)}" fill="${attributionColor}">${escapeXml(APP_CREDIT_URL)}</text>
`;
    }

    const pageWidth = squareCaptionGeometry?.posterWidth ?? exportWidth;
    const pageHeight = squareCaptionGeometry?.posterHeight ?? exportHeight;
    const neatlineX = pageWidth * finalMatInsetXRatio;
    const neatlineY = pageHeight * finalMatInsetYRatio;
    const neatlineW = pageWidth * (1 - finalMatInsetXRatio * 2);
    const neatlineH = pageHeight * (1 - finalMatInsetYRatio * 2);

    const neatlineLayerSvg = neatlineSvg
      ? `<svg x="${neatlineX}" y="${neatlineY}" width="${neatlineW}" height="${neatlineH}" viewBox="0 0 1000 ${(1000 * pageHeight) / pageWidth}" preserveAspectRatio="none">${neatlineSvg}</svg>`
      : "";

    const isPosterStyle = Boolean(squareCaptionGeometry?.posterStyle);
    const matRect = showWhiteMat && !isPosterStyle
      ? `<rect width="${pageWidth}" height="${pageHeight}" fill="#fff"/>`
      : squareCaptionGeometry
        ? `<rect width="${pageWidth}" height="${pageHeight}" fill="${theme.ui.bg}"/>`
        : "";
    const groupTransform = showWhiteMat && !squareCaptionGeometry
      ? `transform="translate(${exportWidth * finalMapInsetXRatio} ${exportHeight * finalMapInsetYRatio}) scale(${1 - finalMapInsetXRatio * 2} ${1 - finalMapInsetYRatio * 2})"`
      : "";
    const placementTransform = squareCaptionGeometry
      ? `transform="translate(${squareCaptionGeometry.x} ${squareCaptionGeometry.y}) scale(${squareCaptionGeometry.size / exportWidth} ${squareCaptionGeometry.size / exportHeight})"`
      : "";
    const captionBackdropSvg = "";
    const posterCaptionSvg = squareCaptionGeometry && isPosterStyle
      ? (() => {
          const layout = layoutCirclePosterCaption(
            {
              geometry: squareCaptionGeometry,
              city: displayCity || "",
              country: displayCountry || "",
              coords: formatCoordinates(center.lat, center.lon),
              customDate: customDate?.trim() || undefined,
              showText: Boolean(showPosterText),
              includeCredits: Boolean(includeCredits),
              creditUrl: APP_CREDIT_URL,
              headingFamily: titleFontFamily,
              midlineFamily: titleFontFamily,
              bottomFamily: bodyFontFamily,
              creditFamily: bodyFontFamily,
              headingScale: fontScale,
              midlineScale: fontScale,
              bottomScale: fontScale,
            },
            createCanvasMeasure(),
          );
          const rules = layout.rules
            .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${textColor}" fill-opacity="${r.opacity}"/>`)
            .join("\n");
          const runs = layout.runs
            .map((r) => `<text x="${r.xs.join(" ")}" y="${r.baselineY}" font-family="${r.family}" font-size="${r.size}" font-weight="${r.weight}" fill="${textColor}" fill-opacity="${r.opacity}">${escapeXml(r.chars)}</text>`)
            .join("\n");
          const credits = layout.credits
            .map((c) => `<text x="${c.x}" y="${c.y}" text-anchor="${c.anchor}" font-family="${c.family}" font-size="${c.size}" font-weight="300" fill="${attributionColor}" fill-opacity="${c.opacity}">${escapeXml(c.text)}</text>`)
            .join("\n");
          return `<g id="square-caption-typography">\n${rules}\n${runs}\n</g>\n<g id="square-caption-credits">\n${credits}\n</g>`;
        })()
      : "";
    const squareCaptionSvg = squareCaptionGeometry && !isPosterStyle
      ? (() => {
          const g = squareCaptionGeometry;
          const isLandscapeSquare = g.posterWidth > g.posterHeight;
          const anchorX = g.captionX;
          const textAnchor = g.captionAlign === "left" ? "start" : g.captionAlign === "right" ? "end" : "middle";
          const pxPerMm = pageHeight / (isLandscapeSquare ? 210 : 297);
          const gapDividerPx = PHYSICAL_DIVIDER_GAP_MM * pxPerMm; // Strictly 2.5 mm
          const gapCountryPx = PHYSICAL_COUNTRY_GAP_MM * pxPerMm; // Strictly 2.8 mm
          const gapTaglinePx = PHYSICAL_TAGLINE_GAP_MM * pxPerMm;
          const gapCoordsPx = PHYSICAL_COORDS_GAP_MM * pxPerMm;

          const base = Math.min(pageWidth, pageHeight) / 1000 * fontScale;
          const creditY = pageHeight - g.safeInsetY;

          // City resolution with multi-line wrap
          const cityLayout = resolveCityDisplay(displayCity, pageWidth / pageHeight, isLandscapeSquare);
          const cityFontScaleFactor = computeCityFontScale(displayCity, cityLayout.lines, isLandscapeSquare);
          const baseCityFontSize = Math.max(16, 48 * base) * cityFontScaleFactor;
          const maxLineLength = Math.max(...cityLayout.lines.map((l) => l.length), 1);
          const letterSpacingEm = computeCityLetterSpacing(maxLineLength, isLandscapeSquare);

          const countryFontSize = Math.max(13, 25 * base);
          const taglineFontSize = Math.max(11, 19 * base);
          const coordsFontSize = Math.max(10, 16 * base);
          const lineW = Math.max(1, pageWidth / 1000 * 2);

          // Divider width matching city text width
          const longestLine = cityLayout.lines.reduce((a, b) => a.length >= b.length ? a : b, "");
          const lsPx = parseFloat(letterSpacingEm) * baseCityFontSize;
          let measuredCityTextWidth = longestLine.length * baseCityFontSize * 0.6;
          try {
            const measureCtx = document.createElement("canvas").getContext("2d");
            if (measureCtx) {
              measureCtx.font = `600 ${baseCityFontSize}px ${titleFontFamily}`;
              // Visible width: glyphs plus the gaps between letters (no trailing gap).
              measuredCityTextWidth = measureCtx.measureText(longestLine).width + lsPx * Math.max(0, longestLine.length - 1);
            }
          } catch {
            // keep the character-count estimate
          }
          const dividerWidth = Math.min(g.captionWidth, Math.max(pageWidth * 0.02, measuredCityTextWidth));
          const dividerX1 = g.captionAlign === "left" ? anchorX : g.captionAlign === "right" ? anchorX - dividerWidth : anchorX - dividerWidth / 2;
          const dividerX2 = dividerX1 + dividerWidth;

          // Sequential Y flow starting around g.captionY
          const lineSpacing = baseCityFontSize * 1.15;
          const totalCityHeight = cityLayout.isMultiLine ? lineSpacing * 1.8 : baseCityFontSize;
          const cityStartY = g.captionY - totalCityHeight / 2;

          let citySvg = "";
          if (cityLayout.isMultiLine) {
            cityLayout.lines.forEach((line, idx) => {
              const y = cityStartY + (idx * lineSpacing);
              citySvg += `\n  <text x="${anchorX}" y="${y}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${baseCityFontSize}" font-weight="600" letter-spacing="${letterSpacingEm}" fill="${textColor}">${escapeXml(line)}</text>`;
            });
          } else {
            citySvg = `\n  <text x="${anchorX}" y="${cityStartY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${baseCityFontSize}" font-weight="600" letter-spacing="${letterSpacingEm}" fill="${textColor}">${escapeXml(cityLayout.lines[0] || displayCity)}</text>`;
          }

          const cityBottomY = cityLayout.isMultiLine ? (cityStartY + lineSpacing * 0.54 + baseCityFontSize * 0.4) : (cityStartY + baseCityFontSize * 0.45);
          const dividerY = cityBottomY + gapDividerPx;
          const countryY = dividerY + gapCountryPx + countryFontSize * 0.45;
          let nextY = countryY + countryFontSize * 0.5;

          let taglineSvg = "";
          if (customDate?.trim()) {
            nextY += gapTaglinePx + taglineFontSize * 0.45;
            taglineSvg = `\n  <text x="${anchorX}" y="${nextY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${bodyFontFamily}" font-size="${taglineFontSize}" fill="${textColor}">${escapeXml(customDate.trim())}</text>`;
            nextY += taglineFontSize * 0.5;
          }

          nextY += gapCoordsPx + coordsFontSize * 0.45;
          const coordsSvg = `\n  <text x="${anchorX}" y="${nextY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${bodyFontFamily}" font-size="${coordsFontSize}" opacity="0.72" fill="${textColor}">${escapeXml(formatCoordinates(center.lat, center.lon))}</text>`;

          const captionSvg = showPosterText ? `
  ${citySvg}
  ${displayCity && displayCountry ? `<line x1="${dividerX1}" y1="${dividerY}" x2="${dividerX2}" y2="${dividerY}" stroke="${textColor}" stroke-opacity="0.8" stroke-width="${lineW}" stroke-linecap="round" />` : ""}
  ${displayCountry ? `<text x="${anchorX}" y="${countryY}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${titleFontFamily}" font-size="${countryFontSize}" font-weight="400" letter-spacing="0.1em" fill="${textColor}">${escapeXml(displayCountry.toUpperCase())}</text>` : ""}
  ${taglineSvg}
  ${coordsSvg}` : "";

          const isLand = pageWidth > pageHeight;
          const credAppX = isLand ? g.x + Math.max(8, g.size * 0.025) : g.safeInsetX;
          const credAppY = isLand ? g.y + g.size - Math.max(6, g.size * 0.02) : creditY;

          return `<g id="square-caption-typography">${captionSvg}</g>
<g id="square-caption-credits" font-family="${bodyFontFamily}" font-size="${Math.max(9, 13 * Math.min(pageWidth, pageHeight) / 1000)}" opacity="0.68">
<text x="${pageWidth - g.safeInsetX}" y="${creditY}" text-anchor="end" fill="${attributionColor}">© OpenStreetMap contributors</text>
${includeCredits ? `<text x="${credAppX}" y="${credAppY}" text-anchor="start" fill="${attributionColor}" font-size="${Math.max(18, Math.round(24 * Math.min(pageWidth, pageHeight) / 1000 * fontScale))}" font-weight="600" letter-spacing="0.1em">${escapeXml(APP_CREDIT_URL)}</text>` : ""}
</g>`;
        })()
      : "";

    const isCircleMap = squareCaptionGeometry?.shape === "circle";
    const circleClipDefs = isCircleMap
      ? `<defs><clipPath id="circle-map-clip"><ellipse cx="${exportWidth / 2}" cy="${exportHeight / 2}" rx="${exportWidth / 2}" ry="${exportHeight / 2}"/></clipPath></defs>\n`
      : "";
    const circleClipAttr = isCircleMap ? ` clip-path="url(#circle-map-clip)"` : "";
    const minimapLayerSvg =
      squareCaptionGeometry && minimapOverlay && hasMinimapContent(minimapOverlay)
        ? `<g id="minimap-overlay" transform="translate(${isPosterStyle ? (squareCaptionGeometry.overlayX ?? squareCaptionGeometry.x) : squareCaptionGeometry.x} ${isPosterStyle ? (squareCaptionGeometry.overlayY ?? squareCaptionGeometry.y) : squareCaptionGeometry.y}) scale(${(isPosterStyle ? (squareCaptionGeometry.overlaySize ?? squareCaptionGeometry.size) : squareCaptionGeometry.size) / MINIMAP_GRID})">${buildMinimapOverlayInner(minimapOverlay)}</g>`
        : "";

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}" viewBox="0 0 ${pageWidth} ${pageHeight}">
${matRect}
${captionBackdropSvg}
<g ${placementTransform}>
${circleClipDefs}<g ${groupTransform}${circleClipAttr}>
${vectorLayersSvg}
${routesSvg}
${fadesSvg}
${markersSvg}
${squareCaptionGeometry ? "" : `<g id="vector-typography">`}
${vectorTypographySvg}
${squareCaptionGeometry ? "" : `</g>`}
</g>
${squareCaptionGeometry ? `</g>${minimapLayerSvg}${isPosterStyle ? posterCaptionSvg : squareCaptionSvg}` : ""}
${neatlineLayerSvg}
</svg>`;

    return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  } finally {
    exportMap.remove();
    offscreenContainer.remove();
  }
}

