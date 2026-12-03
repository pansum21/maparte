/**
 * Generates real zoomed-in street-map PNGs (zero globe) via MapArte's own
 * exportPoster renderer for the Landing Page & dedicated Gallery pages:
 *   - public/gallery/maps/     (20 items: 10 Portrait + 10 Landscape)
 *   - public/gallery/themes/   (22 items: all 22 built-in themes)
 *   - public/gallery/borders/  (26 items: all 13 borders x Light + Dark/Gradient)
 *
 * Usage:
 *   node scripts/generate_gallery_assets.mjs [baseUrl] [--only maps|themes|borders] [--limit N] [--force]
 */
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const BASE = args.find((a) => a.startsWith("http")) || "http://127.0.0.1:5184";
const onlyIdx = args.indexOf("--only");
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
const limitIdx = args.indexOf("--limit");
const LIMIT = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 0;
const FORCE = args.includes("--force");

const OUT_ROOT = path.join(process.cwd(), "public", "gallery");

const MAPS_ITEMS = [
  // 10 Portrait
  { file: "01-tokyo-bold-night-portrait.png", city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, zoom: 11.7, dist: "5200", theme: "bold_night", font: "Anton", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "02-paris-carrara-portrait.png", city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, zoom: 12.1, dist: "4500", theme: "carrara", font: "DM Serif Display", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "03-lisbon-terracotta-portrait.png", city: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393, zoom: 12.3, dist: "4000", theme: "terracotta", font: "Playfair Display", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "04-new-york-noir-portrait.png", city: "New York", country: "United States", lat: 40.7128, lon: -74.006, zoom: 11.8, dist: "5400", theme: "noir", font: "Cinzel", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "05-san-francisco-blueprint-portrait.png", city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, zoom: 12.0, dist: "4800", theme: "blueprint", font: "Spline Sans Mono", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "06-jaipur-sandstone-portrait.png", city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, zoom: 12.2, dist: "4300", theme: "sandstone", font: "Merriweather", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "07-venice-blue-water-portrait.png", city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, zoom: 12.6, dist: "3400", theme: "blue_water", font: "Libre Baskerville", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "08-kyoto-watercolor-portrait.png", city: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681, zoom: 12.1, dist: "4500", theme: "watercolor_wash", font: "Bebas Neue", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "09-london-pencil-portrait.png", city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, zoom: 11.9, dist: "5000", theme: "pencil_sketch", font: "Lora", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  { file: "10-seoul-japanese-ink-portrait.png", city: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978, zoom: 11.8, dist: "5300", theme: "japanese_ink", font: "Noto Sans JP", layoutId: "print_a4_portrait", widthCm: 21, heightCm: 29.7, orientation: "portrait" },
  // 10 Landscape
  { file: "11-amsterdam-sage-landscape.png", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041, zoom: 12.3, dist: "4000", theme: "sage", font: "Josefin Sans", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "12-barcelona-ruby-landscape.png", city: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734, zoom: 12.2, dist: "4400", theme: "ruby", font: "Montserrat", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "13-dubai-neon-landscape.png", city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, zoom: 11.8, dist: "5600", theme: "neon", font: "Bebas Neue", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "14-sydney-ocean-landscape.png", city: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, zoom: 12.0, dist: "5000", theme: "ocean", font: "Outfit", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "15-rome-retro-landscape.png", city: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964, zoom: 12.1, dist: "4500", theme: "retro_vintage", font: "Cormorant Garamond", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "16-berlin-chalkboard-landscape.png", city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, zoom: 11.9, dist: "5100", theme: "chalkboard", font: "IBM Plex Mono", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "17-vienna-blush-landscape.png", city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, zoom: 12.2, dist: "4200", theme: "blush", font: "Raleway", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "18-zurich-midnight-landscape.png", city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, zoom: 12.3, dist: "4000", theme: "midnight_blue", font: "Inter", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "19-rio-sunset-landscape.png", city: "Rio de Janeiro", country: "Brazil", lat: -22.9068, lon: -43.1729, zoom: 11.8, dist: "5500", theme: "sunset", font: "Poppins", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
  { file: "20-mumbai-aurora-landscape.png", city: "Mumbai", country: "India", lat: 18.922, lon: 72.8347, zoom: 11.9, dist: "5200", theme: "aurora", font: "Space Grotesk", layoutId: "print_a4_landscape", widthCm: 29.7, heightCm: 21, orientation: "landscape" },
];

const THEMES_ITEMS = [
  { file: "01-midnight_blue.png", theme: "midnight_blue", city: "New York", country: "United States", lat: 40.7128, lon: -74.006, zoom: 11.8, font: "Cinzel", orientation: "portrait" },
  { file: "02-carrara.png", theme: "carrara", city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, zoom: 12.1, font: "Playfair Display", orientation: "portrait" },
  { file: "03-noir.png", theme: "noir", city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, zoom: 11.9, font: "DM Serif Display", orientation: "landscape" },
  { file: "04-blue_water.png", theme: "blue_water", city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, zoom: 12.5, font: "Libre Baskerville", orientation: "portrait" },
  { file: "05-pencil_sketch.png", theme: "pencil_sketch", city: "Prague", country: "Czechia", lat: 50.0755, lon: 14.4378, zoom: 12.3, font: "Lora", orientation: "landscape" },
  { file: "06-crayon_art.png", theme: "crayon_art", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041, zoom: 12.3, font: "Josefin Sans", orientation: "portrait" },
  { file: "07-comic_pop.png", theme: "comic_pop", city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, zoom: 11.8, font: "Anton", orientation: "landscape" },
  { file: "08-watercolor_wash.png", theme: "watercolor_wash", city: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681, zoom: 12.1, font: "Cormorant Garamond", orientation: "portrait" },
  { file: "09-chalkboard.png", theme: "chalkboard", city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, zoom: 11.9, font: "IBM Plex Mono", orientation: "landscape" },
  { file: "10-sage.png", theme: "sage", city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, zoom: 12.3, font: "Inter", orientation: "portrait" },
  { file: "11-terracotta.png", theme: "terracotta", city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, zoom: 12.2, font: "Merriweather", orientation: "portrait" },
  { file: "12-sandstone.png", theme: "sandstone", city: "Cairo", country: "Egypt", lat: 30.0444, lon: 31.2357, zoom: 12.0, font: "Oswald", orientation: "landscape" },
  { file: "13-blueprint.png", theme: "blueprint", city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, zoom: 12.0, font: "Spline Sans Mono", orientation: "landscape" },
  { file: "14-ruby.png", theme: "ruby", city: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734, zoom: 12.2, font: "Montserrat", orientation: "portrait" },
  { file: "15-sunset.png", theme: "sunset", city: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, zoom: 12.0, font: "Outfit", orientation: "landscape" },
  { file: "16-blush.png", theme: "blush", city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, zoom: 12.2, font: "Raleway", orientation: "portrait" },
  { file: "17-ocean.png", theme: "ocean", city: "Rio de Janeiro", country: "Brazil", lat: -22.9068, lon: -43.1729, zoom: 11.8, font: "Poppins", orientation: "landscape" },
  { file: "18-neon.png", theme: "neon", city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, zoom: 11.8, font: "Bebas Neue", orientation: "portrait" },
  { file: "19-japanese_ink.png", theme: "japanese_ink", city: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978, zoom: 11.9, font: "Noto Sans JP", orientation: "portrait" },
  { file: "20-retro_vintage.png", theme: "retro_vintage", city: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964, zoom: 12.1, font: "Lora", orientation: "landscape" },
  { file: "21-bold_night.png", theme: "bold_night", city: "Chicago", country: "United States", lat: 41.8781, lon: -87.6298, zoom: 11.9, font: "Oswald", orientation: "portrait" },
  { file: "22-aurora.png", theme: "aurora", city: "Reykjavik", country: "Iceland", lat: 64.1466, lon: -21.9426, zoom: 12.4, font: "Space Grotesk", orientation: "landscape" },
];

const BORDER_PATTERNS = [
  { id: "neatline-single", pattern: "single", name: "Single Line", widths: [0.12] },
  { id: "neatline-double", pattern: "double", name: "Double Line", widths: [0.10, 0.06] },
  { id: "neatline-thick-thin", pattern: "thick-thin", name: "Thick-Thin", widths: [0.16, 0.06] },
  { id: "neatline-thin-thick", pattern: "thin-thick", name: "Thin-Thick", widths: [0.06, 0.16] },
  { id: "neatline-dashed", pattern: "dashed", name: "Modern Dashed", widths: [0.10, 0.06] },
  { id: "neatline-dotted", pattern: "dotted", name: "Fine Dotted", widths: [0.07, 0.14] },
  { id: "neatline-dash-dot", pattern: "dash-dot", name: "Dash-Dot", widths: [0.10, 0.06] },
  { id: "neatline-corner-crosshairs", pattern: "corner-crosshairs", name: "Corner Crosshairs", widths: [0.10, 0.05] },
  { id: "neatline-wide-gallery", pattern: "wide-gallery", name: "Wide Gallery", widths: [0.04, 0.18] },
  { id: "neatline-triple", pattern: "triple", name: "Triple Line", widths: [0.10, 0.06, 0.05] },
  { id: "neatline-triple-sandwich", pattern: "triple-sandwich", name: "Thin-Thick-Thin", widths: [0.06, 0.14, 0.06] },
  { id: "neatline-line-dash-dot", pattern: "line-dash-dot", name: "Line-Dash-Dot", widths: [0.08, 0.08, 0.10] },
  { id: "neatline-dot-dash-line", pattern: "dot-dash-line", name: "Dot-Dash-Line", widths: [0.10, 0.08, 0.08] },
];

const BORDER_LIGHT_CITIES = [
  { city: "Paris", country: "France", lat: 48.8566, lon: 2.3522, zoom: 12.1, theme: "carrara", color: "#14110d" },
  { city: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393, zoom: 12.3, theme: "terracotta", color: "#542004" },
  { city: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417, zoom: 12.3, theme: "sage", color: "#1f3528" },
  { city: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873, zoom: 12.2, theme: "sandstone", color: "#4a2c16" },
  { city: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, zoom: 11.9, theme: "pencil_sketch", color: "#1a1a1a" },
  { city: "Vienna", country: "Austria", lat: 48.2082, lon: 16.3738, zoom: 12.2, theme: "blush", color: "#4d1f2d" },
  { city: "Venice", country: "Italy", lat: 45.4408, lon: 12.3155, zoom: 12.5, theme: "blue_water", color: "#12324f" },
];

const BORDER_DARK_GRADIENTS = [
  { city: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194, zoom: 12.0, theme: "blueprint", from: "#e0f2fe", to: "#38bdf8" },
  { city: "New York", country: "United States", lat: 40.7128, lon: -74.006, zoom: 11.8, theme: "noir", from: "#f8fafc", to: "#d4af37" },
  { city: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, zoom: 11.8, theme: "bold_night", from: "#f8fafc", to: "#94a3b8" },
  { city: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, zoom: 11.8, theme: "neon", from: "#22d3ee", to: "#f472b6" },
  { city: "Berlin", country: "Germany", lat: 52.52, lon: 13.405, zoom: 11.9, theme: "chalkboard", from: "#ffffff", to: "#cbd5e1" },
  { city: "Chicago", country: "United States", lat: 41.8781, lon: -87.6298, zoom: 11.9, theme: "midnight_blue", from: "#fef3c7", to: "#60a5fa" },
];

const BORDERS_ITEMS = BORDER_PATTERNS.flatMap((bp, idx) => {
  const light = BORDER_LIGHT_CITIES[idx % BORDER_LIGHT_CITIES.length];
  const dark = BORDER_DARK_GRADIENTS[idx % BORDER_DARK_GRADIENTS.length];
  return [
    {
      file: `${String(idx * 2 + 1).padStart(2, "0")}-${bp.pattern}-light.png`,
      city: light.city,
      country: light.country,
      lat: light.lat,
      lon: light.lon,
      zoom: light.zoom,
      theme: light.theme,
      font: "DM Serif Display",
      layoutId: "print_a4_portrait",
      widthCm: 21,
      heightCm: 29.7,
      orientation: "portrait",
      neatline: {
        lineId: bp.id,
        cornerId: "",
        frameId: "",
        cornerPosition: "all",
        thicknesses: { [bp.id]: bp.widths },
        lineVariant: "plain",
        cornerVariant: "plain",
        mapGapCm: 0.45,
        colorMode: "single",
        singleColor: light.color,
        gradientFrom: light.color,
        gradientTo: "#475569",
        designScale: 1,
        showWhiteMat: true,
      },
    },
    {
      file: `${String(idx * 2 + 2).padStart(2, "0")}-${bp.pattern}-gradient.png`,
      city: dark.city,
      country: dark.country,
      lat: dark.lat,
      lon: dark.lon,
      zoom: dark.zoom,
      theme: dark.theme,
      font: "Spline Sans Mono",
      layoutId: "print_a4_landscape",
      widthCm: 29.7,
      heightCm: 21,
      orientation: "landscape",
      neatline: {
        lineId: bp.id,
        cornerId: "",
        frameId: "",
        cornerPosition: "all",
        thicknesses: { [bp.id]: bp.widths },
        lineVariant: "plain",
        cornerVariant: "plain",
        mapGapCm: 0.45,
        colorMode: "mix",
        singleColor: dark.from,
        gradientFrom: dark.from,
        gradientTo: dark.to,
        designScale: 1,
        showWhiteMat: true,
      },
    },
  ];
});

function clearNeatline() {
  return {
    lineId: "",
    cornerId: "",
    frameId: "",
    cornerPosition: "all",
    thicknesses: {},
    lineVariant: "plain",
    cornerVariant: "plain",
    mapGapCm: 0,
    colorMode: "single",
    singleColor: "#000000",
    gradientFrom: "#000000",
    gradientTo: "#475569",
    designScale: 1,
    showWhiteMat: false,
  };
}

async function applyJobState(page, job) {
  const layoutId = job.layoutId || (job.orientation === "landscape" ? "print_a4_landscape" : "print_a4_portrait");
  const widthCm = job.widthCm || (job.orientation === "landscape" ? 29.7 : 21);
  const heightCm = job.heightCm || (job.orientation === "landscape" ? 21 : 29.7);
  const neatline = job.neatline || clearNeatline();

  await page.evaluate(
    ({ job, layoutId, widthCm, heightCm, neatline }) => {
      localStorage.setItem("maparte_neatline_layers", JSON.stringify(neatline));
      window.dispatchEvent(new CustomEvent("maparte:neatline:change", { detail: neatline }));

      window.posterDispatch({ type: "SET_THEME", theme: job.theme });
      window.posterDispatch({ type: "SET_LAYOUT", layoutId, widthCm, heightCm });
      window.posterDispatch({
        type: "SET_FORM_FIELDS",
        fields: {
          theme: job.theme,
          fontFamily: job.font,
          latitude: String(job.lat),
          longitude: String(job.lon),
          distance: job.dist || "4800",
          displayCity: job.city,
          displayCountry: job.country,
          location: `${job.city}, ${job.country}`,
          showPosterText: true,
          overlayTop: true,
          overlayBottom: true,
        },
      });
    },
    { job, layoutId, widthCm, heightCm, neatline },
  );

  // Snap map immediately to city street zoom (no globe!) and wait for map tiles idle
  await page.evaluate(({ lon, lat, zoom }) => {
    if (window.map) {
      window.map.jumpTo({ center: [lon, lat], zoom: zoom || 12.0, pitch: 0, bearing: 0 });
    }
  }, job);

  await page.waitForTimeout(450);
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        if (!window.map) return resolve();
        if (!window.map.isMoving() && window.map.loaded()) return setTimeout(resolve, 500);
        const timer = setTimeout(resolve, 5000);
        window.map.once("idle", () => {
          clearTimeout(timer);
          setTimeout(resolve, 400);
        });
      }),
  );
}

async function exportPngBuffer(page, widthCm, heightCm) {
  const inches = Math.max(widthCm, heightCm) / 2.54;
  const targetDpi = Math.max(72, Math.min(200, Math.round(1250 / inches)));
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    page.evaluate((dpi) => window.exportPoster("png", { asPro: true, targetDpi: dpi }), targetDpi),
  ]);
  const tmpFile = path.join(os.tmpdir(), `maparte-gal-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
  await download.saveAs(tmpFile);
  const raw = fs.readFileSync(tmpFile);
  fs.unlinkSync(tmpFile);
  return sharp(raw)
    .resize({ width: 1250, height: 1250, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: true, quality: 92 })
    .toBuffer();
}

async function runGroup(page, folder, items) {
  const outDir = path.join(OUT_ROOT, folder);
  fs.mkdirSync(outDir, { recursive: true });
  const list = LIMIT > 0 ? items.slice(0, LIMIT) : items;

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const outPath = path.join(outDir, item.file);
    if (!FORCE && fs.existsSync(outPath) && fs.statSync(outPath).size > 20_000) {
      console.log(`[${folder}] skip existing ${item.file}`);
      continue;
    }

    process.stdout.write(`[${folder} ${i + 1}/${list.length}] ${item.file} ... `);
    try {
      await applyJobState(page, item);
      const w = item.widthCm || (item.orientation === "landscape" ? 29.7 : 21);
      const h = item.heightCm || (item.orientation === "landscape" ? 21 : 29.7);
      const pngBuf = await exportPngBuffer(page, w, h);
      fs.writeFileSync(outPath, pngBuf);
      console.log(`ok ${Math.round(pngBuf.length / 1024)}KB`);
    } catch (err) {
      console.log(`FAILED: ${err.message}`);
    }
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();

  console.log(`Opening editor on ${BASE}/?editor=true ...`);
  await page.goto(`${BASE}/?editor=true&layout=print_a4_portrait&theme=carrara`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".poster-frame", { timeout: 30000 });
  await page.waitForFunction(
    () => window.posterDispatch && window.map && typeof window.exportPoster === "function",
    { timeout: 35000 },
  );
  await page.waitForTimeout(1200);

  if (!ONLY || ONLY === "maps") await runGroup(page, "maps", MAPS_ITEMS);
  if (!ONLY || ONLY === "themes") {
    const themeJobs = THEMES_ITEMS.map((t) => ({
      ...t,
      layoutId: t.orientation === "landscape" ? "print_a4_landscape" : "print_a4_portrait",
      widthCm: t.orientation === "landscape" ? 29.7 : 21,
      heightCm: t.orientation === "landscape" ? 21 : 29.7,
    }));
    await runGroup(page, "themes", themeJobs);
  }
  if (!ONLY || ONLY === "borders") await runGroup(page, "borders", BORDERS_ITEMS);

  await browser.close();
  console.log("Gallery PNG generation finished.");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
