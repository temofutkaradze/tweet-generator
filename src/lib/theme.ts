"use client";

import { useSyncExternalStore } from "react";
import { UI_THEME_CHANGE_EVENT, UI_THEME_MEDIA_QUERY, UI_THEME_STORAGE_KEY } from "@/lib/theme-constants";

export type UiTheme = "light" | "dark";

function isUiTheme(value: string | null | undefined): value is UiTheme {
  return value === "light" || value === "dark";
}

function getThemeSnapshot(): UiTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.uiTheme === "dark" ? "dark" : "light";
}

function getServerSnapshot(): UiTheme {
  return "light";
}

function applyTheme(theme: UiTheme, persist: boolean) {
  document.documentElement.dataset.uiTheme = theme;
  document.documentElement.style.colorScheme = theme;
  if (persist) {
    try { localStorage.setItem(UI_THEME_STORAGE_KEY, theme); }
    catch { /* The theme remains active for this tab when storage is unavailable. */ }
  }
  document.dispatchEvent(new Event(UI_THEME_CHANGE_EVENT));
}

function subscribeToTheme(onStoreChange: () => void) {
  const root = document.documentElement;
  const media = window.matchMedia(UI_THEME_MEDIA_QUERY);
  const onThemeChange = () => onStoreChange();
  const onSystemChange = (event: MediaQueryListEvent) => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(UI_THEME_STORAGE_KEY); }
    catch { /* Follow the system preference if local storage is unavailable. */ }
    if (!isUiTheme(saved)) applyTheme(event.matches ? "dark" : "light", false);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== UI_THEME_STORAGE_KEY) return;
    if (isUiTheme(event.newValue)) applyTheme(event.newValue, false);
    else applyTheme(media.matches ? "dark" : "light", false);
  };

  root.addEventListener(UI_THEME_CHANGE_EVENT, onThemeChange);
  window.addEventListener("storage", onStorage);
  media.addEventListener("change", onSystemChange);
  return () => {
    root.removeEventListener(UI_THEME_CHANGE_EVENT, onThemeChange);
    window.removeEventListener("storage", onStorage);
    media.removeEventListener("change", onSystemChange);
  };
}

export function useUiTheme(): UiTheme {
  return useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerSnapshot);
}

export function toggleUiTheme(current: UiTheme): UiTheme {
  const next = current === "dark" ? "light" : "dark";
  applyTheme(next, true);
  return next;
}
