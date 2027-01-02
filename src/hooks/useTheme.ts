"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";
export type ThemePreference = "light" | "dark";

const STORAGE_KEY = "barakah-theme";
const THEME_CHANGE_EVENT = "barakah-theme-change";

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "dark") return "dark";
  } catch {
    // Storage blocked (e.g. private mode); default to light
  }
  return "light";
}

function getClientThemeSnapshot(): ThemeMode {
  return readStoredPreference();
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function applyThemeToDocument(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const scheme = mode === "dark" ? "dark" : "only light";
  document.documentElement.setAttribute("data-theme", mode);
  document.documentElement.style.colorScheme = scheme;

  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta) meta.setAttribute("content", scheme);

  const supportedMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="supported-color-schemes"]'
  );
  if (supportedMeta) supportedMeta.setAttribute("content", scheme);

  const themeColorMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      "content",
      mode === "dark" ? "#0c1512" : "#ecfdf7"
    );
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setThemePreference = useCallback((nextPref: ThemePreference) => {
    try {
      localStorage.setItem(STORAGE_KEY, nextPref);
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
    setThemePreference(target);
  }, [theme, setThemePreference]);

  return {
    theme,
    preference: theme,
    setTheme,
    setThemePreference,
    toggleTheme,
  };
}
