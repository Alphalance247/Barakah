"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { usePwaInstall } from "@/hooks/usePwaInstall";

const PROMPT_DELAY_MS = 5500;

const BANNER_HIDDEN_PREFIXES = [
  "/library/watch",
  "/saved/watch",
  "/creator/",
  "/auth",
  "/verify-email",
  "/onboarding",
  "/forgot-password",
  "/reset-password",
];

/**
 * Global Barakah PWA Install Manager:
 * - Captures `beforeinstallprompt` & registers `/sw.js` on every route.
 * - Shows a compact 1-tap "Install App" pill on `/feed` that triggers direct native install
 *   with no extra intermediate dialog on Android/Chrome/Edge.
 * - Shows a calm, dismissible install banner on browse/profile/welcome pages.
 * - Provides a native `<dialog>` 2-step install guide for iOS Safari & manual browser menus.
 */
export function PwaInstallPrompt() {
  const pathname = usePathname() || "/";
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [isDelayElapsed, setIsDelayElapsed] = useState(false);
  const {
    isInstalled,
    canPromptNatively,
    isIos,
    platform,
    isGuideOpen,
    bannerDismissed,
    triggerInstall,
    dismissBanner,
    closeInstallGuide,
  } = usePwaInstall();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsDelayElapsed(true);
    }, PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isGuideOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isGuideOpen && dialog.open) {
      dialog.close();
    }
  }, [isGuideOpen]);

  const isFeedRoute =
    pathname === "/" || pathname === "/feed" || pathname.startsWith("/feed/");
  const isWelcomeRoute = pathname.startsWith("/welcome");
  const isProfileRoute = pathname.startsWith("/profile");
  const isRouteEligibleForBanner =
    !isWelcomeRoute &&
    !isProfileRoute &&
    !BANNER_HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const isMobileBrowser = isIos || platform === "android";
  const shouldShowPrompt =
    isDelayElapsed &&
    !isInstalled &&
    !bannerDismissed &&
    isRouteEligibleForBanner &&
    (canPromptNatively || isMobileBrowser);

  const hasBottomNav =
    pathname.startsWith("/library") ||
    pathname.startsWith("/saved") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/submit");

  return (
    <>
      {/* Compact 1-tap "Install App" pill on the Home Feed (triggers direct download/install) */}
      {shouldShowPrompt && isFeedRoute && (
        <aside
          aria-label="Install Verinoor App"
          className="fixed top-13 inset-x-0 z-40 px-3 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 shadow-lg text-white">
            <button
              type="button"
              onClick={() => {
                void triggerInstall();
              }}
              className="inline-flex items-center gap-2 pl-0.5 pr-2 py-1 rounded-full hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            >
              <img
                src="/icons/icon-192.png?v=4"
                alt=""
                className="w-6 h-6 rounded-full shrink-0 object-cover"
              />
              <span className="text-xs leading-4 font-semibold tracking-wide whitespace-nowrap">
                Install App
              </span>
            </button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={dismissBanner}
              className="w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <MaterialIcon name="close" className="text-sm" />
            </button>
          </div>
        </aside>
      )}

      {/* Calm, non-intrusive Install Barakah banner on Library / Saved / Profile / Welcome */}
      {shouldShowPrompt && !isFeedRoute && (
        <aside
          aria-label="Install Verinoor App"
          className={`fixed inset-x-0 z-40 px-3 pointer-events-none ${
            hasBottomNav ? "bottom-16" : "bottom-4"
          }`}
        >
          <div className="pointer-events-auto max-w-112 mx-auto rounded-2xl bg-surface-container-lowest/96 backdrop-blur-md border border-surface-container-high shadow-lg px-3.5 py-2.5 flex items-center gap-3">
            <img
              src="/icons/icon-192.png?v=4"
              alt="Verinoor icon"
              className="w-10 h-10 rounded-xl shrink-0 border border-surface-container-high/60 object-cover"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm leading-5 font-semibold text-on-surface truncate">
                Install Verinoor App
              </p>
              <p className="text-xs leading-4 text-on-surface-variant truncate">
                Open directly from your home screen
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void triggerInstall();
              }}
              className="min-h-10 px-4 rounded-full bg-primary-dark text-on-primary text-xs leading-4 font-semibold shrink-0 hover:opacity-95 active:scale-95 transition-all cursor-pointer"
            >
              Install
            </button>
            <button
              type="button"
              aria-label="Dismiss install banner"
              onClick={dismissBanner}
              className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
            >
              <MaterialIcon name="close" className="text-lg" />
            </button>
          </div>
        </aside>
      )}

      {/* Native <dialog> guided install sheet for iOS Safari or manual browser menu */}
      <dialog
        ref={dialogRef}
        aria-labelledby="install-barakah-guide-title"
        onClose={() => {
          const dialog = dialogRef.current;
          if (dialog) dialog.returnValue = "";
          closeInstallGuide();
        }}
        onPointerDown={(e) => {
          const dialog = dialogRef.current;
          if (!dialog) return;
          const r = dialog.getBoundingClientRect();
          const outside =
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom;
          if (outside) dialog.dataset.backdropPress = "1";
          else delete dialog.dataset.backdropPress;
        }}
        onPointerUp={(e) => {
          const dialog = dialogRef.current;
          if (!dialog) return;
          const r = dialog.getBoundingClientRect();
          const outside =
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom;
          if (dialog.dataset.backdropPress === "1" && outside) {
            delete dialog.dataset.backdropPress;
            closeInstallGuide();
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-surface-container-lowest text-on-surface p-6 shadow-2xl border border-surface-container-high/70 backdrop:bg-black/65"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png?v=4"
              alt="Verinoor App Icon"
              className="w-12 h-12 rounded-2xl border border-surface-container-high/60 shrink-0"
            />
            <div className="min-w-0">
              <h1
                id="install-barakah-guide-title"
                className="text-lg leading-6 font-bold text-on-surface"
              >
                Install Verinoor App
              </h1>
              <p className="text-xs leading-4 text-on-surface-variant">
                Add to your home screen for a full-screen experience
              </p>
            </div>
          </div>

          {platform === "ios-inapp" ? (
            <ol className="flex flex-col gap-2.5 text-sm leading-5 text-on-surface">
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open this page in <strong>Safari</strong> first (tap the
                  browser/Safari icon in the corner).
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  In Safari, tap{" "}
                  <strong className="inline-flex items-center gap-0.5 align-bottom">
                    Share
                    <MaterialIcon
                      name="ios_share"
                      className="text-base text-primary-dark"
                    />
                  </strong>{" "}
                  then tap <strong>Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
          ) : platform === "ios-chrome" ? (
            <ol className="flex flex-col gap-2.5 text-sm leading-5 text-on-surface">
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Tap the{" "}
                  <strong className="inline-flex items-center gap-0.5 align-bottom">
                    Share
                    <MaterialIcon
                      name="ios_share"
                      className="text-base text-primary-dark"
                    />
                  </strong>{" "}
                  icon in Chrome&apos;s top-right address bar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then
                  tap <strong>Add</strong>.
                </span>
              </li>
            </ol>
          ) : isIos ? (
            <ol className="flex flex-col gap-2.5 text-sm leading-5 text-on-surface">
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Tap the{" "}
                  <strong className="inline-flex items-center gap-0.5 align-bottom">
                    Share
                    <MaterialIcon
                      name="ios_share"
                      className="text-base text-primary-dark"
                    />
                  </strong>{" "}
                  icon in Safari&apos;s bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then
                  tap <strong>Add</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="flex flex-col gap-2.5 text-sm leading-5 text-on-surface">
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open your browser&apos;s menu (<strong>⋮</strong> in Chrome or
                  the install icon in the address bar).
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low">
                <span className="w-6 h-6 rounded-full bg-primary-dark text-on-primary text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Tap <strong>Install app</strong> (or{" "}
                  <strong>Add to Home screen</strong>) to launch Verinoor like a
                  native app.
                </span>
              </li>
            </ol>
          )}

          <button
            type="button"
            autoFocus
            onClick={closeInstallGuide}
            className="w-full min-h-12 rounded-3xl bg-primary-dark text-on-primary text-sm leading-5 font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
          >
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
