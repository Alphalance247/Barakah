"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

export type InstallPlatform =
  | "android"
  | "ios-safari"
  | "ios-chrome"
  | "ios-inapp"
  | "desktop";

interface PwaInstallState {
  isInstalled: boolean;
  canPromptNatively: boolean;
  isIos: boolean;
  platform: InstallPlatform;
  isGuideOpen: boolean;
  bannerDismissed: boolean;
}

const DISMISS_KEY = "barakah_pwa_banner_dismissed_at";
const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

let currentState: PwaInstallState = {
  isInstalled: false,
  canPromptNatively: false,
  isIos: false,
  platform: "desktop",
  isGuideOpen: false,
  bannerDismissed: true,
};

const SERVER_SNAPSHOT: PwaInstallState = {
  isInstalled: false,
  canPromptNatively: false,
  isIos: false,
  platform: "desktop",
  isGuideOpen: false,
  bannerDismissed: true,
};

function notifySubscribers() {
  for (const cb of subscribers) {
    cb();
  }
}

function updateState(partial: Partial<PwaInstallState>) {
  currentState = { ...currentState, ...partial };
  notifySubscribers();
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone = window.matchMedia(
    "(display-mode: standalone)"
  ).matches;
  const iosStandalone =
    typeof (window.navigator as Navigator & { standalone?: boolean })
      .standalone === "boolean" &&
    Boolean(
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    );
  return mediaStandalone || iosStandalone;
}

function detectIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isClassicIos = /iPad|iPhone|iPod/.test(ua);
  const isIpadOs =
    window.navigator.platform === "MacIntel" &&
    window.navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOs;
}

function detectPlatform(): InstallPlatform {
  if (typeof window === "undefined") return "desktop";
  const ua = window.navigator.userAgent || "";
  if (detectIos()) {
    if (/CriOS/i.test(ua)) return "ios-chrome";
    // In-app webviews (WhatsApp, Instagram, Facebook, TikTok, X/Twitter, LinkedIn, etc.)
    if (
      /FBAN|FBAV|Instagram|Line|MicroMessenger|Twitter|WhatsApp|Snapchat|LinkedIn/i.test(
        ua
      ) ||
      !/Safari/i.test(ua)
    ) {
      return "ios-inapp";
    }
    return "ios-safari";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

function isDismissedRecently(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

function initPwaListeners() {
  if (typeof window === "undefined" || listenersInitialized) return;
  listenersInitialized = true;

  currentState = {
    isInstalled: detectStandalone(),
    canPromptNatively: deferredPrompt !== null,
    isIos: detectIos(),
    platform: detectPlatform(),
    isGuideOpen: false,
    bannerDismissed: isDismissedRecently(),
  };

  // Register minimal Barakah Service Worker for reliable installability & clean WebAPK updates
  if ("serviceWorker" in navigator) {
    window.addEventListener(
      "load",
      () => {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .catch(() => {});
      },
      { once: true }
    );
    if (document.readyState === "complete") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    }
  }

  // Capture browser's native install prompt before Chrome hides it
  window.addEventListener("beforeinstallprompt", (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    updateState({
      canPromptNatively: true,
      isInstalled: false,
    });
  });

  // Immediately hide install prompts once the user installs Barakah
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    updateState({
      isInstalled: true,
      canPromptNatively: false,
      isGuideOpen: false,
    });
  });

  // Track display-mode switches (e.g. launching installed standalone app)
  const displayMedia = window.matchMedia("(display-mode: standalone)");
  const onDisplayChange = () => {
    updateState({ isInstalled: detectStandalone() });
  };
  displayMedia.addEventListener("change", onDisplayChange);
}

function subscribe(callback: () => void): () => void {
  initPwaListeners();
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function getSnapshot(): PwaInstallState {
  initPwaListeners();
  return currentState;
}

function getServerSnapshot(): PwaInstallState {
  return SERVER_SNAPSHOT;
}

export function usePwaInstall() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    initPwaListeners();
  }, []);

  const dismissBanner = useCallback(() => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
    updateState({ bannerDismissed: true });
  }, []);

  const openInstallGuide = useCallback(() => {
    updateState({ isGuideOpen: true });
  }, []);

  const closeInstallGuide = useCallback(() => {
    updateState({ isGuideOpen: false });
  }, []);

  const triggerInstall = useCallback(async (): Promise<
    "accepted" | "dismissed" | "guide"
  > => {
    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      deferredPrompt = null;
      updateState({ canPromptNatively: false });
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          updateState({ isInstalled: true, isGuideOpen: false });
          return "accepted";
        }
        return "dismissed";
      } catch {
        updateState({ isGuideOpen: true });
        return "guide";
      }
    }

    // Native prompt not queued (e.g. iOS Safari or previously dismissed): open calm 2-step guide
    updateState({ isGuideOpen: true });
    return "guide";
  }, []);

  return {
    ...state,
    triggerInstall,
    dismissBanner,
    openInstallGuide,
    closeInstallGuide,
  };
}
