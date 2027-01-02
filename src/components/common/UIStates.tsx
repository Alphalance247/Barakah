"use client";

import { useEffect } from "react";
import Link from "next/link";
import { showErrorToast } from "@/lib/errorToast";
import { MaterialIcon } from "./MaterialIcon";

/* ============================================================================
 * 1. LOADING SPINNER STATE (Calm Emerald & Gold Sanctuary Spinner)
 * ========================================================================== */
export interface LoadingSpinnerStateProps {
  title?: string;
  description?: string;
  compact?: boolean;
}

export function LoadingSpinnerState({
  title = "Preparing your sanctuary...",
  description = "Loading verified reminders and reflections.",
  compact = false,
}: LoadingSpinnerStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full flex flex-col items-center justify-center text-center ${
        compact ? "py-6 px-4 gap-2" : "py-14 px-6 gap-3"
      }`}
    >
      <div className="relative flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-2 border-surface-container-highest border-t-primary-dark animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center text-secondary">
          <MaterialIcon name="spa" filled className="text-base" />
        </div>
      </div>
      <div className="flex flex-col gap-1 max-w-xs">
        <p className="text-base leading-6 font-semibold text-on-surface">
          {title}
        </p>
        {!compact && description && (
          <p className="text-base leading-6 text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. CARD SKELETON GRID (Reusable Shimmer Skeleton for Media & Topic Cards)
 * ========================================================================== */
export interface CardSkeletonGridProps {
  count?: number;
  columns?: 1 | 2 | 3;
  aspect?: "reel" | "video" | "compact";
}

export function CardSkeletonGrid({
  count = 4,
  columns = 2,
  aspect = "video",
}: CardSkeletonGridProps) {
  const gridColClass =
    columns === 3
      ? "grid-cols-3 gap-1.5"
      : columns === 1
        ? "grid-cols-1 gap-3"
        : "grid-cols-2 gap-3";

  const mediaHeightClass =
    aspect === "reel" ? "aspect-9/16" : aspect === "compact" ? "h-24" : "h-36";

  return (
    <div
      role="status"
      aria-label="Loading content cards"
      className={`grid ${gridColClass} w-full`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs flex flex-col animate-pulse"
        >
          <div
            className={`w-full ${mediaHeightClass} bg-surface-container-high relative`}
          >
            <div className="absolute top-2 left-2 w-12 h-4 rounded-full bg-surface-container-highest" />
            <div className="absolute bottom-2 right-2 w-10 h-4 rounded-xs bg-surface-container-highest" />
          </div>
          {aspect !== "reel" && (
            <div className="p-2.5 flex flex-col gap-2">
              <div className="h-3.5 w-4/5 rounded-full bg-surface-container-high" />
              <div className="flex items-center justify-between">
                <div className="h-3 w-1/3 rounded-full bg-surface-container" />
                <div className="h-4 w-12 rounded-full bg-surface-container" />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ============================================================================
 * 3. VIDEO STREAM NETWORK / BUFFERING OVERLAY (For Vertical Reels Player)
 * ========================================================================== */
export interface VideoStreamStatusOverlayProps {
  status: "buffering" | "network-error";
  isSlowNetwork?: boolean;
  isTimeout?: boolean;
  onRetry?: () => void;
  scholarName?: string;
}

export function VideoStreamStatusOverlay({
  status,
  isSlowNetwork = false,
  isTimeout = false,
  onRetry,
  scholarName,
}: VideoStreamStatusOverlayProps) {
  if (status === "buffering") {
    // Subtle, non-blocking translucent spinner — shows a calm hint only if buffering >8s
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={
          isSlowNetwork
            ? "Slow connection, still loading video"
            : "Buffering video"
        }
        className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 pointer-events-none px-6"
      >
        <div className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs border border-white/15 flex items-center justify-center shadow-lg">
          <div className="w-6 h-6 rounded-full border-2 border-white/25 border-t-secondary-container animate-spin" />
        </div>
        {isSlowNetwork && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-xs font-medium text-white/90 shadow-lg">
            <span>Slow connection — still loading...</span>
            {onRetry && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry();
                }}
                className="text-secondary-container font-semibold underline underline-offset-2 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
  const heading = isOffline
    ? "You're offline"
    : isTimeout
      ? "Connection timed out"
      : "Connection interrupted";
  const description = isOffline
    ? "Check your internet connection — playback will resume when you're back online."
    : isTimeout
      ? "This video took too long to load on your current connection. Tap below to try again."
      : scholarName
        ? `We had trouble streaming ${scholarName}'s reflection. Tap below to try again.`
        : "We had trouble streaming this clip on your current connection.";

  return (
    <div
      role="alert"
      className="absolute inset-0 z-25 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md px-6 text-center"
    >
      <div className="w-12 h-12 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-secondary-container mb-3 shadow-lg">
        <MaterialIcon
          name={
            isOffline
              ? "wifi_off"
              : isTimeout
                ? "schedule"
                : "progress_activity"
          }
          className="text-2xl"
        />
      </div>
      <h3 className="text-base leading-6 font-bold text-white">{heading}</h3>
      <p className="text-sm leading-5 text-white/80 mt-1 max-w-xs">
        {description}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
          className="mt-4 min-h-11 px-5 py-2 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary border border-primary-fixed/30 text-sm leading-5 font-semibold flex items-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
        >
          <MaterialIcon name="refresh" className="text-base" />
          <span>Retry Video</span>
        </button>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. REUSABLE ERROR STATE (Calm Sanctuary Error Card with Retry Action)
 * ========================================================================== */
export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
}

export function ErrorState({
  title = "Unable to load content",
  message = "We couldn't connect right now. Please check your internet connection and try again.",
  onRetry,
  retryLabel = "Try again",
  compact = false,
}: ErrorStateProps) {
  useEffect(() => {
    if (message) {
      showErrorToast(message);
    }
  }, [message]);

  /* Compact form-level errors surface cleanly via the global error toast. */
  if (compact) {
    if (!onRetry) return null;
    return (
      <div className="w-full flex justify-end">
        <button
          type="button"
          onClick={onRetry}
          className="min-h-12 px-4 rounded-full text-base leading-6 font-semibold text-primary-dark hover:bg-surface-container active:scale-95 transition-all cursor-pointer"
        >
          {retryLabel}
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="w-full rounded-2xl bg-surface-container-lowest border border-error/20 shadow-2xs flex flex-col items-center text-center p-6 gap-3"
    >
      <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center shrink-0">
        <MaterialIcon name="flag" className="text-xl" />
      </div>
      <div className="flex flex-col gap-1 max-w-xs">
        <h3 className="text-lg leading-7 font-semibold text-on-surface">
          {title}
        </h3>
        <p className="text-base leading-6 text-on-surface-variant">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 min-h-12 px-6 py-2.5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-base leading-6 font-semibold flex items-center gap-2 shadow-2xs active:scale-95 transition-all cursor-pointer"
        >
          <MaterialIcon name="progress_activity" className="text-lg" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. REUSABLE EMPTY STATE (Serene Sanctuary Empty Card with Optional CTA)
 * ========================================================================== */
export interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = "menu_book",
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="w-full rounded-2xl bg-surface-container-lowest border border-surface-container-high/60 p-6 shadow-2xs flex flex-col items-center justify-center text-center gap-3">
      <div className="w-12 h-12 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shadow-2xs">
        <MaterialIcon name={icon} className="text-2xl" />
      </div>
      <div className="flex flex-col gap-1 max-w-xs">
        <h3 className="text-lg leading-7 font-semibold text-on-surface">
          {title}
        </h3>
        <p className="text-base leading-6 text-on-surface-variant">
          {description}
        </p>
      </div>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-1 min-h-12 px-6 py-2.5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-base leading-6 font-semibold flex items-center gap-2 shadow-2xs transition-all"
        >
          <span>{actionLabel}</span>
          <MaterialIcon name="arrow_forward" className="text-lg" />
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 min-h-12 px-6 py-2.5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-base leading-6 font-semibold flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
        >
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}
