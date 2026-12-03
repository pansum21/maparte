import { themeOptions } from "@/features/theme/infrastructure/themeRepository";
import { layoutOptions } from "@/features/layout/infrastructure/layoutRepository";

export type PosterOrientation = "portrait" | "landscape" | "square";

export type Poster = {
  id: string;
  src: string;
  city: string;
  country: string;
  theme: string;
  themeId: string;
  font: string;
  layout: string;
  layoutId: string;
  dimensions: string;
  coords: string;
  lat: number;
  lon: number;
  distance: string;
  dpi?: string;
  orientation: PosterOrientation | "auto";
  paletteColors?: string[];
  borderName?: string;
  borderId?: string;
  borderLayers?: string;
  borderColorMode?: "Single" | "Gradient";
  borderColors?: string[];
  editorUrl: string;
};

const themeById = new Map(themeOptions.map((t) => [t.id, t]));
const layoutById = new Map(layoutOptions.map((l) => [l.id, l]));

function formatCoords(lat: number, lon: number): string {
  const latStr = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;
  return `${latStr} · ${lonStr}`;
}

function buildEditorUrl(params: {
  city: string;
  country: string;
  lat: number;
  lon: number;
  distance: string;
  themeId: string;
  layoutId: string;
  font: string;
}): string {
  const q = new URLSearchParams({
    editor: "true",
    city: params.city,
    country: params.country,
    lat: String(params.lat),
    lon: String(params.lon),
    dist: params.distance,
    theme: params.themeId,
    layout: params.layoutId,
    font: params.font,
  });
  return `/?${q.toString()}`;
}

function makeItem(input: {
  id: string;
  src: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  distance: string;
  themeId: string;
  font: string;
  layoutId: string;
  orientation: PosterOrientation;
  borderName?: string;
  borderId?: string;
  borderLayers?: string;
  borderColorMode?: "Single" | "Gradient";
  borderColors?: string[];
}): Poster {
  const t = themeById.get(input.themeId);
  const l = layoutById.get(input.layoutId);
  const dimensions = l
    ? `${l.width} × ${l.height} ${l.unit}`
    : input.orientation === "landscape"
      ? "29.7 × 21 cm"
      : "21 × 29.7 cm";

  return {
    id: input.id,
    src: input.src,
    city: input.city,
    country: input.country,
    theme: t?.name || input.themeId,
    themeId: input.themeId,
    font: input.font,
    layout: l?.name || (input.orientation === "landscape" ? "A4 Landscape" : "A4 Portrait"),
    layoutId: input.layoutId,
    dimensions,
    coords: formatCoords(input.lat, input.lon),
    lat: input.lat,
    lon: input.lon,
    distance: input.distance,
    dpi: "300 DPI",
    orientation: input.orientation,
    paletteColors: t?.palette ?? [],
    borderName: input.borderName,
    borderId: input.borderId,
    borderLayers: input.borderLayers,
    borderColorMode: input.borderColorMode,
    borderColors: input.borderColors,
    editorUrl: buildEditorUrl({
      city: input.city,
      country: input.country,
      lat: input.lat,
      lon: input.lon,
      distance: input.distance,
      themeId: input.themeId,
      layoutId: input.layoutId,
      font: input.font,
    }),
  };
}

/* ----------------------------------------------------- 1. Map Gallery (20) */

export const MAPS_CATALOG: Poster[] = [
  makeItem({ id: "map-tokyo", src: "/gallery/maps/01-tokyo-bold-night-portrait.png", city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, distance: "5200", themeId: "bold_night", font: "Anton", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-amsterdam", src: "/gallery/maps/11-amsterdam-sage-landscape.png", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041, distance: "4000", themeId: "sage", font: "Josefin Sans", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-paris", src: "/gallery/maps/02-paris-carrara-portrait.png", city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, distance: "4500", themeId: "carrara", font: "DM Serif Display", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-barcelona", src: "/gallery/maps/12-barcelona-ruby-landscape.png", city: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734, distance: "4400", themeId: "ruby", font: "Montserrat", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-lisbon", src: "/gallery/maps/03-lisbon-terracotta-portrait.png", city: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393, distance: "4000", themeId: "terracotta", font: "Playfair Display", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-dubai", src: "/gallery/maps/13-dubai-neon-landscape.png", city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, distance: "5600", themeId: "neon", font: "Bebas Neue", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-newyork", src: "/gallery/maps/04-new-york-noir-portrait.png", city: "New York", country: "United States", lat: 40.7128, lon: -74.006, distance: "5400", themeId: "noir", font: "Cinzel", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-sydney", src: "/gallery/maps/14-sydney-ocean-landscape.png", city: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, distance: "5000", themeId: "ocean", font: "Outfit", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-sf", src: "/gallery/maps/05-san-francisco-blueprint-portrait.png", city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, distance: "4800", themeId: "blueprint", font: "Spline Sans Mono", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-rome", src: "/gallery/maps/15-rome-retro-landscape.png", city: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964, distance: "4500", themeId: "retro_vintage", font: "Cormorant Garamond", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-jaipur", src: "/gallery/maps/06-jaipur-sandstone-portrait.png", city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, distance: "4300", themeId: "sandstone", font: "Merriweather", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-berlin", src: "/gallery/maps/16-berlin-chalkboard-landscape.png", city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, distance: "5100", themeId: "chalkboard", font: "IBM Plex Mono", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-venice", src: "/gallery/maps/07-venice-blue-water-portrait.png", city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, distance: "3400", themeId: "blue_water", font: "Libre Baskerville", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-vienna", src: "/gallery/maps/17-vienna-blush-landscape.png", city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, distance: "4200", themeId: "blush", font: "Raleway", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-kyoto", src: "/gallery/maps/08-kyoto-watercolor-portrait.png", city: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681, distance: "4500", themeId: "watercolor_wash", font: "Bebas Neue", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-zurich", src: "/gallery/maps/18-zurich-midnight-landscape.png", city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, distance: "4000", themeId: "midnight_blue", font: "Inter", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-london", src: "/gallery/maps/09-london-pencil-portrait.png", city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, distance: "5000", themeId: "pencil_sketch", font: "Lora", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-rio", src: "/gallery/maps/19-rio-sunset-landscape.png", city: "Rio de Janeiro", country: "Brazil", lat: -22.9068, lon: -43.1729, distance: "5500", themeId: "sunset", font: "Poppins", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "map-seoul", src: "/gallery/maps/10-seoul-japanese-ink-portrait.png", city: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978, distance: "5300", themeId: "japanese_ink", font: "Noto Sans JP", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "map-mumbai", src: "/gallery/maps/20-mumbai-aurora-landscape.png", city: "Mumbai", country: "India", lat: 18.922, lon: 72.8347, distance: "5200", themeId: "aurora", font: "Space Grotesk", layoutId: "print_a4_landscape", orientation: "landscape" }),
];

export const MAPS_PORTRAIT = MAPS_CATALOG.filter((m) => m.orientation === "portrait");
export const MAPS_LANDSCAPE = MAPS_CATALOG.filter((m) => m.orientation === "landscape");

/* --------------------------------------------------- 2. Theme Gallery (22) */

export const THEMES_CATALOG: Poster[] = [
  makeItem({ id: "theme-midnight_blue", src: "/gallery/themes/01-midnight_blue.png", city: "New York", country: "United States", lat: 40.7128, lon: -74.006, distance: "5200", themeId: "midnight_blue", font: "Cinzel", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-carrara", src: "/gallery/themes/02-carrara.png", city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, distance: "4500", themeId: "carrara", font: "Playfair Display", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-noir", src: "/gallery/themes/03-noir.png", city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, distance: "5000", themeId: "noir", font: "DM Serif Display", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-blue_water", src: "/gallery/themes/04-blue_water.png", city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, distance: "3400", themeId: "blue_water", font: "Libre Baskerville", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-pencil_sketch", src: "/gallery/themes/05-pencil_sketch.png", city: "Prague", country: "Czechia", lat: 50.0755, lon: 14.4378, distance: "4200", themeId: "pencil_sketch", font: "Lora", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-crayon_art", src: "/gallery/themes/06-crayon_art.png", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041, distance: "4000", themeId: "crayon_art", font: "Josefin Sans", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-comic_pop", src: "/gallery/themes/07-comic_pop.png", city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, distance: "5200", themeId: "comic_pop", font: "Anton", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-watercolor_wash", src: "/gallery/themes/08-watercolor_wash.png", city: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681, distance: "4500", themeId: "watercolor_wash", font: "Cormorant Garamond", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-chalkboard", src: "/gallery/themes/09-chalkboard.png", city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, distance: "5100", themeId: "chalkboard", font: "IBM Plex Mono", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-sage", src: "/gallery/themes/10-sage.png", city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, distance: "4000", themeId: "sage", font: "Inter", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-terracotta", src: "/gallery/themes/11-terracotta.png", city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, distance: "4300", themeId: "terracotta", font: "Merriweather", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-sandstone", src: "/gallery/themes/12-sandstone.png", city: "Cairo", country: "Egypt", lat: 30.0444, lon: 31.2357, distance: "4800", themeId: "sandstone", font: "Oswald", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-blueprint", src: "/gallery/themes/13-blueprint.png", city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, distance: "4800", themeId: "blueprint", font: "Spline Sans Mono", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-ruby", src: "/gallery/themes/14-ruby.png", city: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734, distance: "4400", themeId: "ruby", font: "Montserrat", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-sunset", src: "/gallery/themes/15-sunset.png", city: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, distance: "5000", themeId: "sunset", font: "Outfit", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-blush", src: "/gallery/themes/16-blush.png", city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, distance: "4200", themeId: "blush", font: "Raleway", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-ocean", src: "/gallery/themes/17-ocean.png", city: "Rio de Janeiro", country: "Brazil", lat: -22.9068, lon: -43.1729, distance: "5500", themeId: "ocean", font: "Poppins", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-neon", src: "/gallery/themes/18-neon.png", city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, distance: "5600", themeId: "neon", font: "Bebas Neue", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-japanese_ink", src: "/gallery/themes/19-japanese_ink.png", city: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978, distance: "5300", themeId: "japanese_ink", font: "Noto Sans JP", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-retro_vintage", src: "/gallery/themes/20-retro_vintage.png", city: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964, distance: "4500", themeId: "retro_vintage", font: "Lora", layoutId: "print_a4_landscape", orientation: "landscape" }),
  makeItem({ id: "theme-bold_night", src: "/gallery/themes/21-bold_night.png", city: "Chicago", country: "United States", lat: 41.8781, lon: -87.6298, distance: "5000", themeId: "bold_night", font: "Oswald", layoutId: "print_a4_portrait", orientation: "portrait" }),
  makeItem({ id: "theme-aurora", src: "/gallery/themes/22-aurora.png", city: "Reykjavik", country: "Iceland", lat: 64.1466, lon: -21.9426, distance: "3800", themeId: "aurora", font: "Space Grotesk", layoutId: "print_a4_landscape", orientation: "landscape" }),
];

/* ------------------------------------------- 3. Featured Layout Gallery */

const PREVIEW_SLIDES = [
  { id: "blueprint", theme: "Blueprint" },
  { id: "terracotta", theme: "Terracotta" },
  { id: "noir", theme: "Noir" },
  { id: "sage", theme: "Sage" },
  { id: "neon", theme: "Neon" },
  { id: "watercolor_wash", theme: "Watercolour Wash" },
  { id: "retro_vintage", theme: "Retro Vintage" },
  { id: "carrara", theme: "Carrara" },
];

const FEATURED_LAYOUT_SEEDS = [
  { layoutId: "print_a4_portrait", city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, themeId: "carrara", font: "DM Serif Display", step: 0 },
  { layoutId: "print_a4_landscape", city: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734, themeId: "blueprint", font: "Montserrat", step: 1 },
  { layoutId: "frame_maparte_single_heart_a4_landscape", city: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393, themeId: "terracotta", font: "Playfair Display", step: 2 },
  { layoutId: "print_maparte_circle_poster_a4_portrait", city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, themeId: "noir", font: "Anton", step: 0 },
  { layoutId: "print_maparte_double_square_a4_landscape", city: "New York", country: "United States", lat: 40.7128, lon: -74.006, themeId: "midnight_blue", font: "Cinzel", step: 2 },
  { layoutId: "print_maparte_square_caption_a4_portrait", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041, themeId: "sage", font: "Josefin Sans", step: 3 },
  { layoutId: "frame_maparte_triple_circle_a4_landscape", city: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964, themeId: "retro_vintage", font: "Cormorant Garamond", step: 1 },
  { layoutId: "print_maparte_double_heart_a4_landscape", city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, themeId: "bold_night", font: "IBM Plex Mono", step: 0 },
  { layoutId: "print_a3_portrait", city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, themeId: "blue_water", font: "Libre Baskerville", step: 2 },
  { layoutId: "print_a3_landscape", city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, themeId: "blueprint", font: "Spline Sans Mono", step: 0 },
  { layoutId: "wallpaper_desktop_4k", city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, themeId: "neon", font: "Bebas Neue", step: 4 },
  { layoutId: "wallpaper_iphone_17_pro_max", city: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681, themeId: "watercolor_wash", font: "Cormorant Garamond", step: 1 },
  { layoutId: "print_maparte_circle_caption_a4_top", city: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978, themeId: "japanese_ink", font: "Noto Sans JP", step: 0 },
  { layoutId: "print_maparte_square_caption_a4_landscape_left", city: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, themeId: "ocean", font: "Outfit", step: 3 },
  { layoutId: "social_instagram_portrait", city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, themeId: "terracotta", font: "Merriweather", step: 1 },
  { layoutId: "web_hero_banner", city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, themeId: "noir", font: "Lora", step: 2 },
];

export const FEATURED_LAYOUTS_CATALOG: Poster[] = FEATURED_LAYOUT_SEEDS.map((seed) => {
  const layout = layoutById.get(seed.layoutId);
  const w = layout?.width ?? 21;
  const h = layout?.height ?? 29.7;
  const orientation: PosterOrientation = w > h * 1.06 ? "landscape" : h > w * 1.06 ? "portrait" : "square";
  const slideTheme = PREVIEW_SLIDES[seed.step]?.id || seed.themeId;

  return makeItem({
    id: `feat-${seed.layoutId}`,
    src: `/layout-previews/${seed.layoutId}-${seed.step}.webp`,
    city: seed.city,
    country: seed.country,
    lat: seed.lat,
    lon: seed.lon,
    distance: "4800",
    themeId: slideTheme,
    font: seed.font,
    layoutId: seed.layoutId,
    orientation,
  });
});

/* ------------------------------------------- 4. Border Gallery (13 x 2 = 26) */

export type BorderCatalogMeta = {
  id: string;
  pattern: string;
  name: string;
  layersLabel: string;
  description: string;
};

export const BORDER_STYLES_META: BorderCatalogMeta[] = [
  { id: "neatline-single", pattern: "single", name: "Single Line", layersLabel: "1 Layer", description: "Clean hairline frame with balanced white mat margin." },
  { id: "neatline-double", pattern: "double", name: "Double Line", layersLabel: "2 Layers", description: "Classic twin parallel gallery rules framing the street map." },
  { id: "neatline-thick-thin", pattern: "thick-thin", name: "Thick-Thin", layersLabel: "2 Layers", description: "Bold outer rule paired with a delicate inner hairline." },
  { id: "neatline-thin-thick", pattern: "thin-thick", name: "Thin-Thick", layersLabel: "2 Layers", description: "Fine outer hairline enclosing a strong architectural inner rule." },
  { id: "neatline-dashed", pattern: "dashed", name: "Modern Dashed", layersLabel: "2 Layers", description: "Precision segmented perimeter paired with an inner guide line." },
  { id: "neatline-dotted", pattern: "dotted", name: "Fine Dotted", layersLabel: "2 Layers", description: "Minimalist perforated-style dots anchored by a fine line." },
  { id: "neatline-dash-dot", pattern: "dash-dot", name: "Dash-Dot", layersLabel: "2 Layers", description: "Technical cartographer dash-and-dot drafting border." },
  { id: "neatline-corner-crosshairs", pattern: "corner-crosshairs", name: "Corner Crosshairs", layersLabel: "2 Layers", description: "Surveyor corner registration marks aligned to the print mat." },
  { id: "neatline-wide-gallery", pattern: "wide-gallery", name: "Wide Gallery", layersLabel: "2 Layers", description: "Generous architectural frame weight made for museum prints." },
  { id: "neatline-triple", pattern: "triple", name: "Triple Line", layersLabel: "3 Layers", description: "Three stepped hairline borders adding layered museum depth." },
  { id: "neatline-triple-sandwich", pattern: "triple-sandwich", name: "Thin-Thick-Thin", layersLabel: "3 Layers", description: "Balanced heavy center band framed by two outer hairlines." },
  { id: "neatline-line-dash-dot", pattern: "line-dash-dot", name: "Line-Dash-Dot", layersLabel: "3 Layers", description: "Mixed solid, dashed, and dotted three-rule atlas border." },
  { id: "neatline-dot-dash-line", pattern: "dot-dash-line", name: "Dot-Dash-Line", layersLabel: "3 Layers", description: "Inverted atlas perimeter with dotted outer band and crisp inner rule." },
];

const BORDER_LIGHT_SPECS = [
  { city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, themeId: "carrara", color: "#14110d" },
  { city: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393, themeId: "terracotta", color: "#542004" },
  { city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, themeId: "sage", color: "#1f3528" },
  { city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, themeId: "sandstone", color: "#4a2c16" },
  { city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, themeId: "pencil_sketch", color: "#1a1a1a" },
  { city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, themeId: "blush", color: "#4d1f2d" },
  { city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, themeId: "blue_water", color: "#12324f" },
];

const BORDER_DARK_SPECS = [
  { city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, themeId: "blueprint", from: "#e0f2fe", to: "#38bdf8" },
  { city: "New York", country: "United States", lat: 40.7128, lon: -74.006, themeId: "noir", from: "#f8fafc", to: "#d4af37" },
  { city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, themeId: "bold_night", from: "#f8fafc", to: "#94a3b8" },
  { city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, themeId: "neon", from: "#22d3ee", to: "#f472b6" },
  { city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, themeId: "chalkboard", from: "#ffffff", to: "#cbd5e1" },
  { city: "Chicago", country: "United States", lat: 41.8781, lon: -87.6298, themeId: "midnight_blue", from: "#fef3c7", to: "#60a5fa" },
];

export const BORDERS_CATALOG: Poster[] = BORDER_STYLES_META.flatMap((bm, idx) => {
  const light = BORDER_LIGHT_SPECS[idx % BORDER_LIGHT_SPECS.length];
  const dark = BORDER_DARK_SPECS[idx % BORDER_DARK_SPECS.length];
  return [
    makeItem({
      id: `border-${bm.pattern}-light`,
      src: `/gallery/borders/${String(idx * 2 + 1).padStart(2, "0")}-${bm.pattern}-light.png`,
      city: light.city,
      country: light.country,
      lat: light.lat,
      lon: light.lon,
      distance: "4500",
      themeId: light.themeId,
      font: "DM Serif Display",
      layoutId: "print_a4_portrait",
      orientation: "portrait",
      borderName: `${bm.name} · Classic`,
      borderId: bm.id,
      borderLayers: bm.layersLabel,
      borderColorMode: "Single",
      borderColors: [light.color],
    }),
    makeItem({
      id: `border-${bm.pattern}-gradient`,
      src: `/gallery/borders/${String(idx * 2 + 2).padStart(2, "0")}-${bm.pattern}-gradient.png`,
      city: dark.city,
      country: dark.country,
      lat: dark.lat,
      lon: dark.lon,
      distance: "4800",
      themeId: dark.themeId,
      font: "Spline Sans Mono",
      layoutId: "print_a4_landscape",
      orientation: "landscape",
      borderName: `${bm.name} · Gradient`,
      borderId: bm.id,
      borderLayers: bm.layersLabel,
      borderColorMode: "Gradient",
      borderColors: [dark.from, dark.to],
    }),
  ];
});
