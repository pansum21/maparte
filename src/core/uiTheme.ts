import { useCallback, useEffect, useState } from "react";

export type UiThemeMode = "light" | "medium" | "dark";

export const UI_THEME_STORAGE_KEY = "maparte_ui_theme";
export const UI_THEME_CHANGE_EVENT = "maparte:ui-theme";
export const DEFAULT_UI_THEME: UiThemeMode = "light";

function normalizeMode(raw: unknown): UiThemeMode {
  if (raw === "medium" || raw === "dark" || raw === "light") return raw;
  return DEFAULT_UI_THEME;
}

export function applyUiThemeToDOM(mode: UiThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-ui-theme", mode);
  root.style.colorScheme = mode === "dark" ? "dark" : "light";
}

export function getUiTheme(): UiThemeMode {
  if (typeof window === "undefined") return DEFAULT_UI_THEME;
  try {
    return normalizeMode(localStorage.getItem(UI_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_UI_THEME;
  }
}

export function setUiTheme(mode: UiThemeMode) {
  const normalized = normalizeMode(mode);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(UI_THEME_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
    applyUiThemeToDOM(normalized);
    window.dispatchEvent(new CustomEvent<UiThemeMode>(UI_THEME_CHANGE_EVENT, { detail: normalized }));
  }
}

export function initUiTheme() {
  const mode = getUiTheme();
  applyUiThemeToDOM(mode);
  return mode;
}

if (typeof window !== "undefined") {
  initUiTheme();
}

export function useUiTheme(): [UiThemeMode, (mode: UiThemeMode) => void] {
  const [mode, setMode] = useState<UiThemeMode>(() => getUiTheme());

  useEffect(() => {
    applyUiThemeToDOM(mode);

    const onCustom = (event: Event) => {
      const next = normalizeMode((event as CustomEvent<UiThemeMode>).detail);
      setMode(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === UI_THEME_STORAGE_KEY) {
        const next = normalizeMode(event.newValue);
        applyUiThemeToDOM(next);
        setMode(next);
      }
    };

    window.addEventListener(UI_THEME_CHANGE_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(UI_THEME_CHANGE_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, [mode]);

  const update = useCallback((next: UiThemeMode) => {
    setUiTheme(next);
    setMode(normalizeMode(next));
  }, []);

  return [mode, update];
}
