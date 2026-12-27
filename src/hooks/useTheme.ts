"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";
export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "barakah-theme";
const THEME_CHANGE_EVENT = "barakah-theme-change";

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage blocked (e.g. private mode); fall back to system
  }
  return "system";
}

function getSystemTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getClientPreferenceSnapshot(): ThemePreference {
  return readStoredPreference();
}

function getServerPreferenceSnapshot(): ThemePreference {
  return "system";
}

function getClientThemeSnapshot(): ThemeMode {
  const pref = readStoredPreference();
  if (pref === "light" || pref === "dark") return pref;
  return getSystemTheme();
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function applyThemeToDocument(pref: ThemePreference) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (pref === "light" || pref === "dark") {
    document.documentElement.setAttribute("data-theme", pref);
    if (meta) meta.setAttribute("content", pref);
  } else {
    document.documentElement.removeAttribute("data-theme");
    if (meta) meta.setAttribute("content", "light dark");
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  media.addEventListener("change", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    media.removeEventListener("change", onStoreChange);
  };
}

export function useTheme() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getClientPreferenceSnapshot,
    getServerPreferenceSnapshot
  );

  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    applyThemeToDocument(preference);
  }, [preference, theme]);

  const setThemePreference = useCallback((nextPref: ThemePreference) => {
    try {
      if (nextPref === "system") {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextPref);
      }
    } catch {
      // Apply in memory even when storage is blocked
    }
    applyThemeToDocument(nextPref);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setThemePreference(nextTheme);
    },
    [setThemePreference]
  );

  const toggleTheme = useCallback(() => {
    const target: ThemeMode = theme === "light" ? "dark" : "light";
    // Following Modern Web Guidance: if target matches current OS scheme, revert to system;
    // otherwise persist the explicit override so it survives OS schedule flips & reloads.
    const nextPref: ThemePreference =
      target === getSystemTheme() ? "system" : target;
    setThemePreference(nextPref);
  }, [theme, setThemePreference]);

  return {
    theme,
    preference,
    setTheme,
    setThemePreference,
    toggleTheme,
  };
}
