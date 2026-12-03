import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useMemo,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import {
  posterReducer,
  type PosterState,
  type PosterAction,
  type PosterForm,
  type DoubleMapState,
  createEmptyDoubleSlot,
} from "../application/posterReducer";
import type { ResolvedTheme } from "@/features/theme/domain/types";
import { getTheme } from "@/features/theme/infrastructure/themeRepository";
import { applyThemeColorOverrides } from "@/features/theme/domain/colorPaths";
import { generateMapStyle } from "@/features/map/infrastructure/maplibreStyle";
import type { StyleSpecification } from "maplibre-gl";
import type { MapInstanceRef } from "@/features/map/domain/types";
import type { MarkerItem } from "@/features/markers/domain/types";
import type { Route } from "@/features/routes/domain/types";
import type { Coordinate } from "@/shared/geo/types";
import { createDefaultMarkerSettings } from "@/features/markers/infrastructure/helpers";
import {
  loadCustomMarkerIcons,
  saveCustomMarkerIcons,
} from "@/features/markers/infrastructure/customIconStorage";
import { createDefaultRouteSettings } from "@/features/routes/infrastructure/helpers";

/* ────── Default form (moved from appConfig) ────── */

import { getLayoutOption } from "@/features/layout/infrastructure/layoutRepository";
import { defaultThemeName } from "@/features/theme/infrastructure/themeRepository";
import {
  DEFAULT_POSTER_WIDTH_CM,
  DEFAULT_POSTER_HEIGHT_CM,
  DEFAULT_DISTANCE_METERS,
  DEFAULT_LAT,
  DEFAULT_LON,
  DEFAULT_CITY,
  DEFAULT_COUNTRY,
} from "@/core/config";

import { resolveCityFromUrl, findCityMatch } from "@/features/location/domain/cityRouteResolver";
import { parsePosterStateFromUrl, parseSecondMapFromUrl, serializePosterStateToUrl } from "@/features/poster/application/posterUrlSync";

const DEFAULT_LOCATION_LABEL = "";

export const DEFAULT_FORM: PosterForm = {
  location: "",
  latitude: DEFAULT_LAT.toFixed(6),
  longitude: DEFAULT_LON.toFixed(6),
  distance: "100000000", // Fixed permanent opening distance at 10 Crore meters (100 Million meters) on 3D Earth Globe view
  width: String(DEFAULT_POSTER_WIDTH_CM),
  height: String(DEFAULT_POSTER_HEIGHT_CM),
  theme: defaultThemeName,
  // Keep the globe/full map clean until the user explicitly chooses a frame.
  layout: "",
  displayCity: DEFAULT_CITY,
  displayTown: "",
  displayCountry: DEFAULT_COUNTRY,
  displayContinent: "",
  customDate: "",
  fontFamily: "",
  fontSize: "16",
  textAlign: "center",
  textPosition: "bottom",
  circleTextSide: "right",
  minimapRing: true,
  minimapRoute: false,
  navMarker: false,
  navMarkerSize: 1,
  navMarkerColor: "#2F7BFF",
  showPosterText: true,
  includeCredits: true,
  includeLandcover: true,
  includeForests: false,
  includeParks: false,
  includeMountains: false,
  includeBuildings: false,
  includeWater: true,
  includeAeroway: false,
  includeRail: true,
  includeBoundaries: true,
  includeRoads: true,
  includeRoadPath: true,
  includeRoadMinorLow: true,
  includeRoadOutline: true,
  includeRoadNames: false,
  includePlaceLabels: false,
  includeNeighborhoodLabels: false,
  includeWaterLabels: false,
  includePoiLabels: false,
  showMarkers: true,
  showRoutes: true,
};

function getInitialState(readUrlState = true): PosterState {
  let form = { ...DEFAULT_FORM };
  let selectedLocation = null;

  if (readUrlState && typeof window !== "undefined") {
    const matched = resolveCityFromUrl(window.location.pathname, window.location.search);
    if (matched) {
      form = {
        ...DEFAULT_FORM,
        location: `${matched.city}, ${matched.country}`,
        displayCity: matched.city,
        displayCountry: matched.country,
        displayContinent: matched.continent,
        latitude: matched.lat.toFixed(6),
        longitude: matched.lon.toFixed(6),
        distance: String(matched.distanceMeters || 4900), // City map scale (shows small alleys & streets)
      };
      selectedLocation = {
        id: `city:${matched.slug}`,
        label: `${matched.city}, ${matched.country}`,
        lat: matched.lat,
        lon: matched.lon,
        city: matched.city,
        country: matched.country,
        continent: matched.continent,
      };
    }
    const urlOverrides = parsePosterStateFromUrl(window.location.search);
    if (Object.keys(urlOverrides).length > 0) {
      form = {
        ...form,
        ...urlOverrides,
      };
      if (urlOverrides.latitude && urlOverrides.longitude && !matched) {
        selectedLocation = {
          id: `custom:${urlOverrides.latitude},${urlOverrides.longitude}`,
          label: urlOverrides.displayCity || "Custom Location",
          lat: Number(urlOverrides.latitude),
          lon: Number(urlOverrides.longitude),
          city: urlOverrides.displayCity || "",
          country: urlOverrides.displayCountry || "",
          continent: "",
        };
      }
    }
  }

  const initialMarkers: MarkerItem[] = [];
  const initialRoutes: Route[] = [];

  if (readUrlState && typeof window !== "undefined") {
    const urlParams = new URLSearchParams(window.location.search);
    const markerParam = urlParams.get("marker");
    const routeParam = urlParams.get("route");
    const markerColor = urlParams.get("markerColor");

    if (markerParam) {
      const lat = Number(form.latitude) || 0;
      const lon = Number(form.longitude) || 0;
      const resolvedColor =
        markerColor ||
        (markerParam === "heart"
          ? "#e11d48"
          : markerParam === "ring"
            ? "#d97706"
            : markerParam === "runner"
              ? "#0284c7"
              : markerParam === "home"
                ? "#059669"
                : markerParam === "hospital"
                  ? "#ec4899"
                  : markerParam === "mountain"
                    ? "#4f46e5"
                    : markerParam === "plane"
                      ? "#d97706"
                      : "#e11d48");

      initialMarkers.push({
        id: "preset-marker-spot",
        lat,
        lon,
        iconId: markerParam,
        size: 38,
        color: resolvedColor,
      });
      form.showMarkers = true;
    }

    if (routeParam) {
      let coords: Coordinate[] = [];
      if (routeParam === "marathon") {
        coords = [
          { lon: -71.1800, lat: 42.3300 },
          { lon: -71.1550, lat: 42.3360 },
          { lon: -71.1350, lat: 42.3420 },
          { lon: -71.1100, lat: 42.3460 },
          { lon: -71.0920, lat: 42.3485 },
          { lon: -71.0825, lat: 42.3496 },
        ];
      } else if (routeParam === "travel" || routeParam === "kyoto") {
        coords = [
          { lon: 135.7350, lat: 35.0350 },
          { lon: 135.7520, lat: 35.0220 },
          { lon: 135.7681, lat: 35.0116 },
          { lon: 135.7760, lat: 34.9980 },
          { lon: 135.7720, lat: 34.9780 },
        ];
      } else if (routeParam === "hometown" || routeParam === "dehradun") {
        coords = [
          { lon: 78.0200, lat: 30.3050 },
          { lon: 78.0320, lat: 30.3160 },
          { lon: 78.0437, lat: 30.3256 },
          { lon: 78.0580, lat: 30.3420 },
          { lon: 78.0720, lat: 30.3650 },
        ];
      } else if (routeParam === "summit" || routeParam === "mountain") {
        coords = [
          { lon: 6.8694, lat: 45.9237 },
          { lon: 6.8580, lat: 45.9020 },
          { lon: 6.8450, lat: 45.8750 },
          { lon: 6.8520, lat: 45.8500 },
          { lon: 6.8643, lat: 45.8326 },
        ];
      }
      if (coords.length > 0) {
        initialRoutes.push({
          id: "preset-route-line",
          label: "Preset Route",
          source: "manual",
          segments: [coords],
          color:
            markerColor ||
            (routeParam === "marathon"
              ? "#0284c7"
              : routeParam === "travel" || routeParam === "kyoto"
                ? "#d97706"
                : routeParam === "hometown" || routeParam === "dehradun"
                  ? "#ea580c"
                  : "#4f46e5"),
          strokeWidth: 4,
          opacity: 0.95,
          lineStyle: "solid",
          visible: true,
          showEndpoints: true,
          startMarker: { iconId: "circle", color: "#ffffff", size: 14 },
          finishMarker: { iconId: "flag", color: "#e11d48", size: 18 },
        });
        form.showRoutes = true;
      }
    }
  }

  let doubleMap: DoubleMapState = { active: 0, slots: [createEmptyDoubleSlot(), createEmptyDoubleSlot(), createEmptyDoubleSlot()] };
  if (readUrlState && typeof window !== "undefined") {
    const second = parseSecondMapFromUrl(window.location.search);
    const other = { ...createEmptyDoubleSlot() };
    if (second.latitude && second.longitude) {
      other.latitude = second.latitude;
      other.longitude = second.longitude;
      other.location = second.displayCity || "Custom Location";
      other.displayCity = second.displayCity || "";
      other.displayCountry = second.displayCountry || "";
      if (second.distance) other.distance = second.distance;
      other.selectedLocation = {
        id: `custom:${second.latitude},${second.longitude}`,
        label: second.displayCity || "Custom Location",
        lat: Number(second.latitude),
        lon: Number(second.longitude),
        city: second.displayCity || "",
        country: second.displayCountry || "",
        continent: "",
      };
      other.displayNameOverrides = { city: Boolean(second.displayCity), country: false };
    }
    doubleMap = { active: 0, slots: [createEmptyDoubleSlot(), other, createEmptyDoubleSlot()] };
    if (second.active === 2) {
      // Start with the second map active: swap it into the form.
      const parked = {
        location: form.location,
        latitude: form.latitude,
        longitude: form.longitude,
        distance: form.distance,
        displayCity: form.displayCity,
        displayTown: form.displayTown,
        displayCountry: form.displayCountry,
        displayState: form.displayState,
        displayContinent: form.displayContinent,
        selectedLocation,
        displayNameOverrides: { city: Boolean(form.displayCity), country: false },
      };
      form = {
        ...form,
        location: other.location,
        latitude: other.latitude,
        longitude: other.longitude,
        distance: other.distance,
        displayCity: other.displayCity,
        displayTown: other.displayTown,
        displayCountry: other.displayCountry,
        displayState: other.displayState,
        displayContinent: other.displayContinent,
      };
      selectedLocation = other.selectedLocation;
      doubleMap = { active: 1, slots: [parked, other, createEmptyDoubleSlot()] };
    }
  }

  return {
    form,
    doubleMap,
    customColors: {},
    markers: initialMarkers,
    customMarkerIcons: [],
    markerDefaults: {
      ...createDefaultMarkerSettings(),
      color: getTheme(defaultThemeName).ui.text,
    },
    isMarkerEditorActive: false,
    activeMarkerId: null,
    routes: initialRoutes,
    routeDefaults: {
      ...createDefaultRouteSettings(),
      color: getTheme(defaultThemeName).ui.text,
    },
    error: "",
    isExporting: false,
    isLocationFocused: false,
    selectedLocation,
    userLocation: null,
    showGrid: false,
    displayNameOverrides: {
      city: Boolean(readUrlState && typeof window !== "undefined" && parsePosterStateFromUrl(window.location.search).displayCity),
      country: false,
    },
  };
}

const INITIAL_STATE: PosterState = getInitialState();

export function createDefaultPosterState(): PosterState {
  return getInitialState(false);
}

/* ────── Context shapes ────── */

interface PosterDispatchContextValue {
  dispatch: React.Dispatch<PosterAction>;
}

const PosterDispatchContext = createContext<PosterDispatchContextValue | null>(null);

interface PosterContextValue {
  state: PosterState;
  dispatch: React.Dispatch<PosterAction>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  selectedTheme: ResolvedTheme;
  effectiveTheme: ResolvedTheme;
  mapStyle: StyleSpecification;
  mapRef: MapInstanceRef;
  /** Double layouts: the map of each slot. `mapRef` points at the active one. */
  doubleMapRefs: [MapInstanceRef, MapInstanceRef, MapInstanceRef];
}

const PosterContext = createContext<PosterContextValue | null>(null);

/* ────── Provider ────── */

// Allowlist: only these actions are recorded in undo/redo history.
// Any new action type is excluded by default (safer than a denylist).
const TRACK_HISTORY = new Set([
  "RESET_TO_DEFAULTS",
  "SET_FIELD",
  "SET_FORM_FIELDS",
  "SET_THEME",
  "SET_LAYOUT",
  "SET_COLOR",
  "RESET_COLORS",
  "SELECT_LOCATION",
  "SELECT_DOUBLE_SLOT",
  "SET_DOUBLE_SLOT",
  "SET_DOUBLE_OTHER",
  "ADD_MARKER",
  "UPDATE_MARKER",
  "REMOVE_MARKER",
  "CLEAR_MARKERS",
  "RESET_MARKER_DEFAULTS",
  "ADD_CUSTOM_MARKER_ICON",
  "REMOVE_CUSTOM_MARKER_ICON",
  "CLEAR_CUSTOM_MARKER_ICONS",
  "SET_MARKER_DEFAULTS",
  "SET_ROUTE_DEFAULTS",
  "ADD_ROUTE",
  "UPDATE_ROUTE",
  "REMOVE_ROUTE",
  "REPLACE_ROUTES",
  "CLEAR_ROUTES",
  "TOGGLE_GRID",
  "SET_GRID",
]);

interface HistoryState {
  past: PosterState[];
  present: PosterState;
  future: PosterState[];
  lastAction: { type: string; field?: string } | null;
}

const MAX_HISTORY = 50;

function historyReducer(
  state: HistoryState,
  action: PosterAction,
): HistoryState {
  if (action.type === "UNDO") {
    if (state.past.length === 0) return state;
    const previous = state.past[state.past.length - 1];
    return {
      past: state.past.slice(0, -1),
      present: previous,
      future: [state.present, ...state.future],
      lastAction: null,
    };
  }
  if (action.type === "REDO") {
    if (state.future.length === 0) return state;
    const next = state.future[0];
    return {
      past: [...state.past, state.present],
      present: next,
      future: state.future.slice(1),
      lastAction: null,
    };
  }
  const nextPresent = posterReducer(state.present, action);
  if (nextPresent === state.present) return state;

  // Don't track default changes that only update defaults for future items
  // (not existing markers/routes) — these are triggered by theme changes.
  if (action.type === "SET_MARKER_DEFAULTS" && !action.applyToMarkers) {
    return { ...state, present: nextPresent, lastAction: null };
  }
  if (action.type === "SET_ROUTE_DEFAULTS" && !action.applyToRoutes) {
    return { ...state, present: nextPresent, lastAction: null };
  }

  if (!TRACK_HISTORY.has(action.type)) {
    return { ...state, present: nextPresent, lastAction: null };
  }

  // Debounce consecutive SET_FIELD actions for the same field:
  // merge them into a single undo step instead of one per keystroke.
  const isSameFieldEdit =
    action.type === "SET_FIELD" &&
    state.lastAction?.type === "SET_FIELD" &&
    state.lastAction?.field === action.name;

  if (isSameFieldEdit) {
    // Don't push to past; just update present (merges into previous step)
    return {
      ...state,
      present: nextPresent,
      lastAction: { type: action.type, field: action.name },
    };
  }

  return {
    past: [...state.past.slice(-(MAX_HISTORY - 1)), state.present],
    present: nextPresent,
    future: [],
    lastAction: {
      type: action.type,
      field: action.type === "SET_FIELD" ? action.name : undefined,
    },
  };
}

export function PosterProvider({ children }: { children: ReactNode }) {
  const [history, dispatchHistory] = useReducer(historyReducer, {
    past: [],
    present: INITIAL_STATE,
    future: [],
    lastAction: null,
  });

  const state = history.present;

  const dispatch = useCallback((action: PosterAction) => {
    dispatchHistory(action);
  }, []);

  const undo = useCallback(() => {
    dispatchHistory({ type: "UNDO" });
  }, []);

  const redo = useCallback(() => {
    dispatchHistory({ type: "REDO" });
  }, []);
  const mapRef = useRef(null) as MapInstanceRef;
  const doubleMapRefA = useRef(null) as MapInstanceRef;
  const doubleMapRefB = useRef(null) as MapInstanceRef;
  const doubleMapRefC = useRef(null) as MapInstanceRef;
  const lastSyncedMarkerThemeColorRef = useRef<string | null>(null);
  const lastSyncedRouteThemeColorRef = useRef<string | null>(null);
  const hasLoadedCustomIconsRef = useRef(false);

  // The map opens on the DEFAULT_FORM coordinates. Reading the visitor's
  // position here would raise a permission prompt nobody asked for, so
  // locating stays behind the "use my location" control.

  const selectedTheme = useMemo(
    () => getTheme(state.form.theme),
    [state.form.theme],
  );

  const effectiveTheme = useMemo(() => {
    return Object.keys(state.customColors).length
      ? applyThemeColorOverrides(selectedTheme, state.customColors)
      : selectedTheme;
  }, [selectedTheme, state.customColors]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleUrlChange = () => {
      const matched = resolveCityFromUrl(window.location.pathname, window.location.search);
      if (matched) {
        dispatch({
          type: "SELECT_LOCATION",
          location: {
            id: `city:${matched.slug}`,
            label: `${matched.city}, ${matched.country}`,
            lat: matched.lat,
            lon: matched.lon,
            city: matched.city,
            country: matched.country,
            continent: matched.continent,
          },
        });
        if (matched.distanceMeters) {
          dispatch({
            type: "SET_FORM_FIELDS",
            fields: { distance: String(matched.distanceMeters) },
          });
        }
      }
      const overrides = parsePosterStateFromUrl(window.location.search);
      if (Object.keys(overrides).length > 0) {
        if (overrides.theme) {
          dispatch({ type: "SET_THEME", themeId: overrides.theme });
        }
        dispatch({
          type: "SET_FORM_FIELDS",
          fields: overrides as Partial<PosterForm>,
        });
        if (overrides.latitude && overrides.longitude && !matched) {
          dispatch({
            type: "SELECT_LOCATION",
            location: {
              id: `custom:${overrides.latitude},${overrides.longitude}`,
              label: overrides.displayCity || "Custom Location",
              lat: Number(overrides.latitude),
              lon: Number(overrides.longitude),
              city: overrides.displayCity || "",
              country: overrides.displayCountry || "",
              continent: "",
            },
          });
        }
      }
    };

    window.addEventListener("popstate", handleUrlChange);
    return () => window.removeEventListener("popstate", handleUrlChange);
  }, [dispatch]);

  // Synchronize browser address bar URL and title when city or customization changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const isEditorPath =
      window.location.pathname === "/editor" ||
      window.location.pathname.startsWith("/editor/");

    const city = state.selectedLocation?.city || state.form.displayCity || state.form.location;
    const country = state.selectedLocation?.country || state.form.displayCountry;
    const matched = findCityMatch(city, country);

    if (isEditorPath) {
      // Keep the /editor path stable while still encoding the design into the
      // query string so the URL is shareable and restorable.
      const { search } = serializePosterStateToUrl(state.form, matched, {
        path: "/editor",
        includeCoords: true,
        doubleMap: state.doubleMap,
      });
      const fullUrl = `/editor${search}`;
      const currentFullUrl = `${window.location.pathname}${window.location.search}`;
      if (currentFullUrl !== fullUrl) {
        window.history.replaceState({ citySlug: matched?.slug }, "", fullUrl);
      }
      if (matched) {
        document.title = `${matched.city} Map Poster & Wall Art | MAPARTE`;
      } else {
        document.title = "MAPARTE | Custom Map Poster & Wallpaper Creator";
      }
      return;
    }

    const { fullUrl } = serializePosterStateToUrl(state.form, matched, {
      doubleMap: state.doubleMap,
    });
    const currentFullUrl = `${window.location.pathname}${window.location.search}`;

    if (currentFullUrl !== fullUrl) {
      window.history.replaceState({ citySlug: matched?.slug }, "", fullUrl);
    }

    if (matched) {
      document.title = `${matched.city} Map Poster & Wall Art | MAPARTE`;
    } else {
      document.title = "MAPARTE | Custom Map Poster & Wallpaper Creator";
    }
  }, [
    state.form.displayCity,
    state.form.displayCountry,
    state.form.displayState,
    state.form.location,
    state.form.theme,
    state.form.layout,
    state.form.fontFamily,
    state.form.customDate,
    state.form.distance,
    state.form.latitude,
    state.form.longitude,
    state.form.showPosterText,
    state.form.overlayTop,
    state.form.overlayBottom,
    state.form.posterTextColor,
    state.doubleMap,
  ]);

  useEffect(() => {
    const markerThemeColor = selectedTheme.ui.text;
    const previouslySynced = lastSyncedMarkerThemeColorRef.current;

    if (previouslySynced === markerThemeColor) {
      return;
    }

    lastSyncedMarkerThemeColorRef.current = markerThemeColor;
    dispatch({
      type: "SET_MARKER_DEFAULTS",
      defaults: { color: markerThemeColor },
      applyToMarkers: false,
    });
  }, [dispatch, selectedTheme.ui.text]);

  useEffect(() => {
    const routeThemeColor = selectedTheme.ui.text;
    if (lastSyncedRouteThemeColorRef.current === routeThemeColor) {
      return;
    }
    lastSyncedRouteThemeColorRef.current = routeThemeColor;
    dispatch({
      type: "SET_ROUTE_DEFAULTS",
      defaults: { color: routeThemeColor },
      applyToRoutes: false,
    });
  }, [dispatch, selectedTheme.ui.text]);

  useEffect(() => {
    let isCancelled = false;

    void loadCustomMarkerIcons()
      .then((icons) => {
        if (isCancelled) {
          return;
        }
        hasLoadedCustomIconsRef.current = true;
        dispatch({ type: "SET_CUSTOM_MARKER_ICONS", icons });
      })
      .catch(() => {
        hasLoadedCustomIconsRef.current = true;
        // Ignore storage read failures.
      });

    return () => {
      isCancelled = true;
    };
  }, [dispatch]);

  useEffect(() => {
    if (!hasLoadedCustomIconsRef.current) {
      return;
    }
    void saveCustomMarkerIcons(state.customMarkerIcons).catch(() => {
      // Ignore storage write failures.
    });
  }, [state.customMarkerIcons]);

  const mapStyle = useMemo(
    () =>
      generateMapStyle(effectiveTheme, {
        includeLandcover: state.form.includeLandcover,
        includeForests: state.form.includeForests ?? false,
        includeParks: state.form.includeParks ?? false,
        includeMountains: state.form.includeMountains ?? false,
        includeBuildings: state.form.includeBuildings,
        includeWater: state.form.includeWater,
        includeAeroway: state.form.includeAeroway,
        includeRail: state.form.includeRail,
        includeBoundaries: state.form.includeBoundaries ?? true,
        includeRoads: state.form.includeRoads,
        includeRoadPath: state.form.includeRoadPath,
        includeRoadMinorLow: state.form.includeRoadMinorLow,
        includeRoadOutline: state.form.includeRoadOutline,
        includeRoadNames: state.form.includeRoadNames ?? false,
        includePlaceLabels: state.form.includePlaceLabels ?? false,
        includeNeighborhoodLabels: state.form.includeNeighborhoodLabels ?? false,
        includeWaterLabels: state.form.includeWaterLabels ?? false,
        includePoiLabels: state.form.includePoiLabels ?? false,
        distanceMeters: Number(state.form.distance),
      }),
    [
      effectiveTheme,
      state.form.includeLandcover,
      state.form.includeForests,
      state.form.includeParks,
      state.form.includeMountains,
      state.form.includeBuildings,
      state.form.includeWater,
      state.form.includeAeroway,
      state.form.includeRail,
      state.form.includeBoundaries,
      state.form.includeRoads,
      state.form.includeRoadPath,
      state.form.includeRoadMinorLow,
      state.form.includeRoadOutline,
      state.form.includeRoadNames,
      state.form.includePlaceLabels,
      state.form.includeNeighborhoodLabels,
      state.form.includeWaterLabels,
      state.form.includePoiLabels,
      state.form.distance,
    ],
  );

  const dispatchValue = useMemo<PosterDispatchContextValue>(
    () => ({ dispatch }),
    [dispatch],
  );

  const value = useMemo<PosterContextValue>(
    () => ({
      state,
      dispatch,
      undo,
      redo,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      selectedTheme,
      effectiveTheme,
      mapStyle,
      mapRef,
      doubleMapRefs: [doubleMapRefA, doubleMapRefB, doubleMapRefC],
    }),
    [state, selectedTheme, effectiveTheme, mapStyle, undo, redo, history.past.length, history.future.length],
  );

  return (
    <PosterDispatchContext.Provider value={dispatchValue}>
      <PosterContext.Provider value={value}>{children}</PosterContext.Provider>
    </PosterDispatchContext.Provider>
  );
}

/* ────── Hook ────── */

export function usePosterContext(): PosterContextValue {
  const ctx = useContext(PosterContext);
  if (!ctx) {
    throw new Error("usePosterContext must be used within a PosterProvider");
  }
  return ctx;
}

export function usePosterDispatch(): PosterDispatchContextValue {
  const ctx = useContext(PosterDispatchContext);
  if (!ctx) {
    throw new Error("usePosterDispatch must be used within a PosterProvider");
  }
  return ctx;
}
