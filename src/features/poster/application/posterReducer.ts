import type { SearchResult } from "@/features/location/domain/types";
import type {
  MarkerDefaults,
  MarkerIconDefinition,
  MarkerItem,
} from "@/features/markers/domain/types";
import {
  MAX_MARKER_SIZE,
  MIN_MARKER_SIZE,
} from "@/features/markers/domain/constants";
import { createDefaultMarkerSettings, createMarkerItem } from "@/features/markers/infrastructure/helpers";
import { featuredMarkerIcons } from "@/features/markers/infrastructure/iconRegistry";
import { clamp } from "@/shared/geo/math";
import { DEFAULT_DISTANCE_METERS, DEFAULT_LAT, DEFAULT_LON } from "@/core/config";
import type { Route, RouteDefaults } from "@/features/routes/domain/types";
import {
  MAX_ROUTE_OPACITY,
  MAX_ROUTE_STROKE_WIDTH,
  MIN_ROUTE_OPACITY,
  MIN_ROUTE_STROKE_WIDTH,
} from "@/features/routes/domain/constants";

/* ────── Form state ────── */

export interface PosterForm {
  location: string;
  latitude: string;
  longitude: string;
  distance: string;
  width: string;
  height: string;
  theme: string;
  layout: string;
  frameLayout?: string;
  displayCity: string;
  displayTown?: string;
  displayCountry: string;
  displayState?: string;
  displayContinent: string;
  customDate?: string;
  textMode?: "map" | "preset";
  presetTitle?: string;
  presetSubtitle?: string;
  presetExtra?: string;
  fontFamily: string;
  fontSize: string;
  headingFontFamily?: string;
  headingFontSize?: string;
  midlineFontFamily?: string;
  midlineFontSize?: string;
  bottomLineFontFamily?: string;
  bottomLineFontSize?: string;
  textAlign?: "left" | "center" | "right";
  textPosition?: "top" | "center" | "bottom";
  /** Circle layouts (landscape): which side the text column sits on. */
  circleTextSide?: "left" | "right";
  /** Minimap-style ring with tick marks and N/E/S/W letters around the map. */
  minimapRing?: boolean;
  /** Red route line drawn across the map. */
  minimapRoute?: boolean;
  /** Navigation-arrow marker on the chosen location. */
  navMarker?: boolean;
  navMarkerSize?: number;
  navMarkerColor?: string;
  showPosterText: boolean;
  includeCredits: boolean;
  includeLandcover: boolean;
  includeForests?: boolean;
  includeParks: boolean;
  includeMountains?: boolean;
  includeBuildings: boolean;
  includeWater: boolean;
  includeAeroway: boolean;
  includeRail: boolean;
  includeBoundaries?: boolean;
  includeRoads: boolean;
  includeRoadPath: boolean;
  includeRoadMinorLow: boolean;
  includeRoadOutline: boolean;
  includeRoadNames?: boolean;
  includePlaceLabels?: boolean;
  includeNeighborhoodLabels?: boolean;
  includeWaterLabels?: boolean;
  includePoiLabels?: boolean;
  showMarkers: boolean;
  overlayTop?: boolean;
  overlayBottom?: boolean;
  posterTextColor?: string;
  showRoutes: boolean;
}

/* ────── Double map layouts ────── */

/** Location data of one map of a double layout while that map is not the active one. */
export interface DoubleSlotData {
  location: string;
  latitude: string;
  longitude: string;
  distance: string;
  displayCity: string;
  displayTown?: string;
  displayCountry: string;
  displayState?: string;
  displayContinent: string;
  selectedLocation: SearchResult | null;
  displayNameOverrides: { city: boolean; country: boolean };
}

/**
 * Double layouts hold two maps. `form` always carries the active map, so search, zoom and
 * pan keep working as before. The other map is parked here until it is clicked.
 */
export interface DoubleMapState {
  active: number;
  slots: DoubleSlotData[];
}

export function createEmptyDoubleSlot(): DoubleSlotData {
  return {
    location: "",
    latitude: DEFAULT_LAT.toFixed(6),
    longitude: DEFAULT_LON.toFixed(6),
    distance: String(DEFAULT_DISTANCE_METERS),
    displayCity: "",
    displayTown: "",
    displayCountry: "",
    displayState: "",
    displayContinent: "",
    selectedLocation: null,
    displayNameOverrides: { city: false, country: false },
  };
}

/* ────── App-level state ────── */

export interface PosterState {
  form: PosterForm;
  customColors: Record<string, string>;
  markers: MarkerItem[];
  customMarkerIcons: MarkerIconDefinition[];
  markerDefaults: MarkerDefaults;
  isMarkerEditorActive: boolean;
  activeMarkerId: string | null;
  routes: Route[];
  routeDefaults: RouteDefaults;
  error: string;
  isExporting: boolean;
  isLocationFocused: boolean;
  selectedLocation: SearchResult | null;
  userLocation: SearchResult | null;
  displayNameOverrides: {
    city: boolean;
    country: boolean;
  };
  showGrid?: boolean;
  doubleMap: DoubleMapState;
}

/* ────── Actions ────── */

export type PosterAction =
  | { type: "RESET_TO_DEFAULTS"; state: PosterState }
  | { type: "SET_FIELD"; name: string; value: string | boolean }
  | {
      type: "SET_FORM_FIELDS";
      fields: Partial<PosterForm>;
      resetDisplayNameOverrides?: boolean;
      selectedLocation?: SearchResult | null;
    }
  | { type: "SET_THEME"; themeId: string }
  | { type: "SET_LAYOUT"; layoutId: string; widthCm: string; heightCm: string }
  | { type: "SET_COLOR"; key: string; value: string }
  | { type: "RESET_COLORS" }
  | { type: "SELECT_LOCATION"; location: SearchResult }
  | { type: "SELECT_DOUBLE_SLOT"; slot: number }
  | { type: "SET_DOUBLE_SLOT"; slot: number; data: Partial<DoubleSlotData> }
  | { type: "SET_DOUBLE_OTHER"; data: Partial<DoubleSlotData> }
  | { type: "SET_USER_LOCATION"; location: SearchResult | null }
  | { type: "CLEAR_LOCATION" }
  | { type: "SET_LOCATION_FOCUSED"; focused: boolean }
  | { type: "SET_ERROR"; error: string }
  | { type: "SET_EXPORT_STATUS"; exporting: boolean; error?: string }
  | { type: "SET_MARKER_EDITOR_ACTIVE"; active: boolean }
  | { type: "SET_ACTIVE_MARKER"; markerId: string | null }
  | { type: "ADD_MARKER"; marker: MarkerItem }
  | { type: "UPDATE_MARKER"; markerId: string; changes: Partial<MarkerItem> }
  | { type: "REMOVE_MARKER"; markerId: string }
  | { type: "CLEAR_MARKERS" }
  | { type: "ADD_CUSTOM_MARKER_ICON"; icon: MarkerIconDefinition }
  | { type: "SET_CUSTOM_MARKER_ICONS"; icons: MarkerIconDefinition[] }
  | { type: "REMOVE_CUSTOM_MARKER_ICON"; iconId: string }
  | { type: "CLEAR_CUSTOM_MARKER_ICONS" }
  | {
      type: "SET_MARKER_DEFAULTS";
      defaults: Partial<MarkerDefaults>;
      applyToMarkers?: boolean;
    }
  | { type: "RESET_MARKER_DEFAULTS" }
  | { type: "ADD_ROUTE"; route: Route }
  | { type: "UPDATE_ROUTE"; routeId: string; changes: Partial<Route> }
  | { type: "REMOVE_ROUTE"; routeId: string }
  | { type: "REPLACE_ROUTES"; routes: Route[] }
  | { type: "CLEAR_ROUTES" }
  | { type: "TOGGLE_GRID" }
  | { type: "SET_GRID"; visible: boolean }
  | {
      type: "SET_ROUTE_DEFAULTS";
      defaults: Partial<RouteDefaults>;
      applyToRoutes?: boolean;
    }
  | { type: "UNDO" }
  | { type: "REDO" };

/* ────── Reducer ────── */

export function posterReducer(
  state: PosterState,
  action: PosterAction,
): PosterState {
  switch (action.type) {
    case "UNDO":
    case "REDO":
      return state;
    case "RESET_TO_DEFAULTS":
      return action.state;
    case "SET_FIELD": {
      const nextForm = { ...state.form, [action.name]: action.value };
      const nextDisplayNameOverrides = { ...state.displayNameOverrides };

      if (action.name === "location" && typeof action.value === "string") {
        nextDisplayNameOverrides.city = false;
        nextDisplayNameOverrides.country = false;
      }

      if (action.name === "latitude" || action.name === "longitude") {
        nextDisplayNameOverrides.city = false;
        nextDisplayNameOverrides.country = false;
      }

      if (action.name === "displayCity") {
        nextDisplayNameOverrides.city = true;
      }

      if (action.name === "displayCountry") {
        nextDisplayNameOverrides.country = true;
      }

      return {
        ...state,
        form: nextForm,
        displayNameOverrides: nextDisplayNameOverrides,
        // Clear selected location when location/lat/lon field changes
        ...(["location", "latitude", "longitude"].includes(action.name)
          ? { selectedLocation: null }
          : {}),
      };
    }

    case "SET_FORM_FIELDS":
      return {
        ...state,
        ...(action.selectedLocation !== undefined
          ? { selectedLocation: action.selectedLocation }
          : {}),
        form: { ...state.form, ...action.fields },
        displayNameOverrides: action.resetDisplayNameOverrides
          ? { city: false, country: false }
          : state.displayNameOverrides,
      };

    case "SET_THEME":
      return {
        ...state,
        form: { ...state.form, theme: action.themeId, posterTextColor: undefined },
        customColors: {},
      };

    case "SET_LAYOUT":
      return {
        ...state,
        form: {
          ...state.form,
          layout: action.layoutId,
          width: action.widthCm,
          height: action.heightCm,
        },
      };

    case "SET_COLOR":
      return {
        ...state,
        customColors: { ...state.customColors, [action.key]: action.value },
      };

    case "RESET_COLORS":
      return { ...state, customColors: {} };

    case "SET_DOUBLE_SLOT":
      return {
        ...state,
        doubleMap: { ...state.doubleMap, slots: state.doubleMap.slots.map((slot, i) => i === action.slot ? { ...slot, ...action.data } : slot) },
      };

    case "SET_DOUBLE_OTHER":
      return {
        ...state,
        doubleMap: { ...state.doubleMap, slots: state.doubleMap.slots.map((slot, i) => i === (state.doubleMap.active === 0 ? 1 : 0) ? { ...slot, ...action.data } : slot) },
      };

    case "SELECT_DOUBLE_SLOT": {
      if (state.doubleMap.active === action.slot || !state.doubleMap.slots[action.slot]) return state;
      const f = state.form;
      const parked: DoubleSlotData = {
        location: f.location,
        latitude: f.latitude,
        longitude: f.longitude,
        distance: f.distance,
        displayCity: f.displayCity,
        displayTown: f.displayTown,
        displayCountry: f.displayCountry,
        displayState: f.displayState,
        displayContinent: f.displayContinent,
        selectedLocation: state.selectedLocation,
        displayNameOverrides: state.displayNameOverrides,
      };
      const next = state.doubleMap.slots[action.slot];
      const slots = state.doubleMap.slots.map((slot, i) => i === state.doubleMap.active ? parked : slot);
      return {
        ...state,
        selectedLocation: next.selectedLocation,
        displayNameOverrides: next.displayNameOverrides,
        isLocationFocused: false,
        doubleMap: { active: action.slot, slots },
        form: {
          ...f,
          location: next.location,
          latitude: next.latitude,
          longitude: next.longitude,
          distance: next.distance,
          displayCity: next.displayCity,
          displayTown: next.displayTown,
          displayCountry: next.displayCountry,
          displayState: next.displayState,
          displayContinent: next.displayContinent,
        },
      };
    }

    case "SELECT_LOCATION": {
      const isGmaps = Boolean(action.location.fromGoogleMaps);
      let nextMarkers = state.markers;
      let nextShowMarkers = state.form.showMarkers;

      if (isGmaps) {
        const pinMarker = createMarkerItem({
          lat: action.location.lat,
          lon: action.location.lon,
          defaults: state.markerDefaults,
          iconId: "pin",
        });
        const alreadyExists = state.markers.some(
          (m) =>
            Math.abs(m.lat - action.location.lat) < 0.00001 &&
            Math.abs(m.lon - action.location.lon) < 0.00001,
        );
        if (!alreadyExists) {
          nextMarkers = [...state.markers, pinMarker];
        }
        nextShowMarkers = true;
      }

      return {
        ...state,
        selectedLocation: action.location,
        isLocationFocused: false,
        displayNameOverrides: { city: false, country: false },
        markers: nextMarkers,
        form: {
          ...state.form,
          showMarkers: nextShowMarkers,
          location: action.location.label,
          latitude: action.location.lat.toFixed(6),
          longitude: action.location.lon.toFixed(6),
          displayCity: action.location.city,
          displayCountry: action.location.country,
          displayContinent: action.location.continent || "",
        },
      };
    }

    case "SET_USER_LOCATION":
      return {
        ...state,
        userLocation: action.location,
      };

    case "CLEAR_LOCATION":
      return {
        ...state,
        selectedLocation: null,
        displayNameOverrides: { city: false, country: false },
        form: {
          ...state.form,
          location: "",
          displayCity: "",
          displayCountry: "",
          displayContinent: "",
        },
      };

    case "TOGGLE_GRID":
      return { ...state, showGrid: !state.showGrid };

    case "SET_GRID":
      return { ...state, showGrid: action.visible };

    case "SET_LOCATION_FOCUSED":
      return { ...state, isLocationFocused: action.focused };

    case "SET_ERROR":
      return { ...state, error: action.error };

    case "SET_EXPORT_STATUS":
      return {
        ...state,
        isExporting: action.exporting,
        error: action.exporting ? "" : (action.error ?? state.error),
      };

    case "SET_MARKER_EDITOR_ACTIVE":
      return {
        ...state,
        isMarkerEditorActive: action.active,
        activeMarkerId: action.active ? state.activeMarkerId : null,
      };

    case "SET_ACTIVE_MARKER":
      return {
        ...state,
        activeMarkerId: action.markerId,
      };

    case "ADD_MARKER":
      return {
        ...state,
        markers: [...state.markers, action.marker],
      };

    case "UPDATE_MARKER":
      return {
        ...state,
        markers: state.markers.map((marker) =>
          marker.id === action.markerId
            ? {
                ...marker,
                ...action.changes,
                id: marker.id,
                size:
                  typeof action.changes.size === "number"
                    ? clamp(action.changes.size, MIN_MARKER_SIZE, MAX_MARKER_SIZE)
                    : marker.size,
              }
            : marker,
        ),
      };

    case "REMOVE_MARKER":
      return {
        ...state,
        markers: state.markers.filter((marker) => marker.id !== action.markerId),
        activeMarkerId:
          state.activeMarkerId === action.markerId ? null : state.activeMarkerId,
      };

    case "CLEAR_MARKERS":
      return {
        ...state,
        markers: [],
        activeMarkerId: null,
        isMarkerEditorActive: false,
      };

    case "ADD_CUSTOM_MARKER_ICON":
      return {
        ...state,
        customMarkerIcons: [...state.customMarkerIcons, action.icon],
      };

    case "SET_CUSTOM_MARKER_ICONS":
      return {
        ...state,
        customMarkerIcons: action.icons,
      };

    case "REMOVE_CUSTOM_MARKER_ICON": {
      const fallbackIconId = featuredMarkerIcons[0]?.id ?? state.markers[0]?.iconId ?? "pin";
      return {
        ...state,
        customMarkerIcons: state.customMarkerIcons.filter(
          (icon) => icon.id !== action.iconId,
        ),
        markers: state.markers.map((marker) =>
          marker.iconId === action.iconId
            ? { ...marker, iconId: fallbackIconId }
            : marker,
        ),
      };
    }

    case "CLEAR_CUSTOM_MARKER_ICONS": {
      const fallbackIconId = featuredMarkerIcons[0]?.id ?? state.markers[0]?.iconId ?? "pin";
      const customIconIdSet = new Set(state.customMarkerIcons.map((icon) => icon.id));
      return {
        ...state,
        customMarkerIcons: [],
        markers: state.markers.map((marker) =>
          customIconIdSet.has(marker.iconId)
            ? { ...marker, iconId: fallbackIconId }
            : marker,
        ),
      };
    }

    case "SET_MARKER_DEFAULTS": {
      const hasSizeUpdate =
        typeof action.defaults.size === "number" &&
        Number.isFinite(action.defaults.size);
      const hasColorUpdate =
        typeof action.defaults.color === "string" &&
        action.defaults.color.trim().length > 0;
      const nextDefaults = {
        ...state.markerDefaults,
        ...(hasSizeUpdate
          ? {
              size: clamp(
                Number(action.defaults.size),
                MIN_MARKER_SIZE,
                MAX_MARKER_SIZE,
              ),
            }
          : {}),
        ...(hasColorUpdate ? { color: String(action.defaults.color) } : {}),
      };

      return {
        ...state,
        markerDefaults: nextDefaults,
        markers: action.applyToMarkers
          ? state.markers.map((marker) => ({
              ...marker,
              ...(hasSizeUpdate ? { size: nextDefaults.size } : {}),
              ...(hasColorUpdate ? { color: nextDefaults.color } : {}),
            }))
          : state.markers,
      };
    }

    case "RESET_MARKER_DEFAULTS": {
      const defaults = createDefaultMarkerSettings();
      return {
        ...state,
        markerDefaults: defaults,
        markers: state.markers.map((marker) => ({
          ...marker,
          size: defaults.size,
          color: defaults.color,
        })),
      };
    }

    case "ADD_ROUTE":
      return {
        ...state,
        routes: [...state.routes, action.route],
      };

    case "UPDATE_ROUTE":
      return {
        ...state,
        routes: state.routes.map((route) =>
          route.id === action.routeId
            ? {
                ...route,
                ...action.changes,
                id: route.id,
                segments: route.segments,
                strokeWidth:
                  typeof action.changes.strokeWidth === "number"
                    ? clamp(
                        action.changes.strokeWidth,
                        MIN_ROUTE_STROKE_WIDTH,
                        MAX_ROUTE_STROKE_WIDTH,
                      )
                    : route.strokeWidth,
                opacity:
                  typeof action.changes.opacity === "number"
                    ? clamp(
                        action.changes.opacity,
                        MIN_ROUTE_OPACITY,
                        MAX_ROUTE_OPACITY,
                      )
                    : route.opacity,
              }
            : route,
        ),
      };

    case "REMOVE_ROUTE":
      return {
        ...state,
        routes: state.routes.filter((route) => route.id !== action.routeId),
      };

    case "REPLACE_ROUTES":
      return { ...state, routes: action.routes };

    case "CLEAR_ROUTES":
      return { ...state, routes: [] };

    case "SET_ROUTE_DEFAULTS": {
      const { defaults: partial } = action;
      const nextDefaults: RouteDefaults = {
        color: partial.color ?? state.routeDefaults.color,
        strokeWidth:
          typeof partial.strokeWidth === "number"
            ? clamp(
                partial.strokeWidth,
                MIN_ROUTE_STROKE_WIDTH,
                MAX_ROUTE_STROKE_WIDTH,
              )
            : state.routeDefaults.strokeWidth,
        opacity:
          typeof partial.opacity === "number"
            ? clamp(partial.opacity, MIN_ROUTE_OPACITY, MAX_ROUTE_OPACITY)
            : state.routeDefaults.opacity,
        lineStyle: partial.lineStyle ?? state.routeDefaults.lineStyle,
        startIconId: partial.startIconId ?? state.routeDefaults.startIconId,
        finishIconId: partial.finishIconId ?? state.routeDefaults.finishIconId,
      };

      return {
        ...state,
        routeDefaults: nextDefaults,
        routes: action.applyToRoutes
          ? state.routes.map((route) => ({
              ...route,
              color: nextDefaults.color,
              strokeWidth: nextDefaults.strokeWidth,
              opacity: nextDefaults.opacity,
              lineStyle: nextDefaults.lineStyle,
            }))
          : state.routes,
      };
    }

    default:
      return state;
  }
}
