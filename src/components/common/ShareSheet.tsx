"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { MaterialIcon } from "@/components/common/MaterialIcon";

export interface SharePayload {
  /** Canonical shareable URL (e.g. `https://barakah-i.vercel.app/clip/<id>`). */
  url: string;
  /** Primary title shown in the preview card and shared text. */
  title: string;
  /** Short subtitle or creator/topic context. */
  subtitle?: string;
  /** Optional topic chip label (e.g. "Tafsir", "Daily Sunnah"). */
  topicLabel?: string;
  /** Optional creator display name. */
  creatorName?: string;
  /** Optional thumbnail/poster/avatar image URL for the overview card. */
  previewImageUrl?: string;
  /** Whether the shared item is a video clip, photo post, or profile. */
  kind?: "video" | "image" | "profile";
  /** Formatted duration string (e.g. "0:48") for video clips. */
  durationLabel?: string;
}

export interface ShareSheetProps {
  isOpen: boolean;
  payload: SharePayload | null;
  onClose: () => void;
  onShowToast?: (msg: string) => void;
}

function openUriScheme(uri: string): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = uri;
  link.click();
}

function legacyCopyText(text: string): boolean {
  if (typeof document === "undefined") return false;
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText =
    "position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0;pointer-events:none;";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to synchronous fallback
  }
  return legacyCopyText(text);
}

function buildDisplayHost(url: string): string {
  try {
    const parsed = new URL(url);
    const shortPath =
      parsed.pathname.length > 26
        ? `${parsed.pathname.slice(0, 24)}…`
        : parsed.pathname;
    return `${parsed.host}${shortPath}`;
  } catch {
    return url;
  }
}

function emptySubscribe(): () => void {
  return () => {};
}

function getClientCanNativeShare(): boolean {
  return (
    typeof navigator !== "undefined" && typeof navigator.share === "function"
  );
}

function getServerCanNativeShare(): boolean {
  return false;
}

export function ShareSheet({
  isOpen,
  payload,
  onClose,
  onShowToast,
}: ShareSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef("");
  const headingId = useId();

  const [copyFeedback, setCopyFeedback] = useState<{
    url: string;
    state: "idle" | "copied" | "failed";
    status: string;
  }>({ url: "", state: "idle", status: "" });

  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    getClientCanNativeShare,
    getServerCanNativeShare
  );

  // Open/close native <dialog> via showModal() so browser handles top layer, focus trap, Esc & inert background
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && payload) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, payload]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Light-dismiss fallback for Safari / browsers without native `closedby="any"` support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const shareUrl = payload?.url || "";
  const shareTitle = payload?.title || "Verinoor — Verified Islamic Reflection";
  const shareCreator = payload?.creatorName || "";
  const shareKind = payload?.kind ?? "video";
  const copyState =
    isOpen && copyFeedback.url === shareUrl ? copyFeedback.state : "idle";
  const liveStatus =
    isOpen && copyFeedback.url === shareUrl ? copyFeedback.status : "";

  const shareMessage =
    shareKind === "profile"
      ? `Explore ${shareTitle} on Verinoor — verified Islamic reminders and reflections.`
      : shareCreator
        ? `“${shareTitle}” — ${shareCreator} on Verinoor`
        : `${shareTitle} on Verinoor`;

  const shareMessageWithUrl = `${shareMessage}\n${shareUrl}`;

  const announceCopy = (ok: boolean) => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    let msg = ok ? "Link copied" : "Copy failed";
    if (msg === lastAnnouncementRef.current) msg += "\u00A0";
    lastAnnouncementRef.current = msg;
    const state = ok ? "copied" : "failed";
    setCopyFeedback({ url: shareUrl, state, status: "" });
    requestAnimationFrame(() =>
      setCopyFeedback({ url: shareUrl, state, status: msg })
    );

    if (onShowToast) {
      onShowToast(ok ? "Link copied to clipboard" : "Could not copy link");
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback({ url: "", state: "idle", status: "" });
    }, 2200);
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(shareUrl);
    announceCopy(ok);
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || !navigator.share || !shareUrl) {
      await handleCopyLink();
      return;
    }
    try {
      await navigator.share({
        title: shareTitle,
        text: shareMessage,
        url: shareUrl,
      });
      onClose();
    } catch (err) {
      // Ignore user-cancelled share sheet (`AbortError`)
      if (err instanceof Error && err.name === "AbortError") return;
      await handleCopyLink();
    }
  };

  const openExternalShare = (href: string) => {
    if (typeof window === "undefined") return;
    window.open(href, "_blank", "noopener,noreferrer");
    onClose();
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareMessage);
  const encodedFull = encodeURIComponent(shareMessageWithUrl);
  const encodedSubject = encodeURIComponent(
    shareKind === "profile"
      ? `${shareTitle} on Verinoor`
      : `Islamic Reflection: ${shareTitle}`
  );

  const handleDestinationClick = (destId: string) => {
    switch (destId) {
      case "copy":
        void handleCopyLink();
        break;
      case "whatsapp":
        openExternalShare(`https://wa.me/?text=${encodedFull}`);
        break;
      case "native":
        void handleNativeShare();
        break;
      case "telegram":
        openExternalShare(
          `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`
        );
        break;
      case "x":
        openExternalShare(
          `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`
        );
        break;
      case "facebook":
        openExternalShare(
          `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`
        );
        break;
      case "sms":
        openUriScheme(`sms:?&body=${encodedFull}`);
        onClose();
        break;
      case "email":
        openUriScheme(`mailto:?subject=${encodedSubject}&body=${encodedFull}`);
        onClose();
        break;
    }
  };

  const destinations = [
    {
      id: "copy",
      label: copyState === "copied" ? "Copied" : "Copy link",
      bgClass:
        copyState === "copied"
          ? "bg-primary-container text-white"
          : "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
      icon:
        copyState === "copied" ? (
          <MaterialIcon name="check" className="text-2xl" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        ),
    },
    {
      id: "whatsapp",
      label: "WhatsApp",
      bgClass: "bg-[#25D366] text-white hover:brightness-95",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-6 h-6 fill-current"
          aria-hidden="true"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 14.07c-.24.68-1.42 1.31-1.97 1.39-.51.08-1.16.11-1.87-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.95-4.3-5.1-4.5-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.2 1.04-2.5.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.05 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.13.65-.07.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.41Z" />
        </svg>
      ),
    },
    ...(canNativeShare
      ? [
          {
            id: "native",
            label: "More apps",
            bgClass: "bg-primary-dark text-on-primary hover:opacity-95",
            icon: <MaterialIcon name="ios_share" className="text-2xl" />,
          },
        ]
      : []),
    {
      id: "telegram",
      label: "Telegram",
      bgClass: "bg-[#229ED9] text-white hover:brightness-95",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-6 h-6 fill-current"
          aria-hidden="true"
        >
          <path d="M21.2 4.3a1.2 1.2 0 0 0-1.27-.18L3.16 10.6a1.15 1.15 0 0 0 .06 2.16l4.02 1.32 1.54 4.8a1.05 1.05 0 0 0 1.72.44l2.24-2.17 4.18 3.07a1.2 1.2 0 0 0 1.88-.72l2.8-13.97a1.2 1.2 0 0 0-.4-1.23ZM9.7 13.7l8.2-5.13-6.4 6.23-.24 2.72-1.1-3.44-3.25-1.06 2.79.68Z" />
        </svg>
      ),
    },
    {
      id: "x",
      label: "X",
      bgClass:
        "bg-[#14171A] text-white dark:bg-[#EAF2EE] dark:text-[#0C1512] hover:opacity-90",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-5 h-5 fill-current"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      id: "facebook",
      label: "Facebook",
      bgClass: "bg-[#1877F2] text-white hover:brightness-95",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-6 h-6 fill-current"
          aria-hidden="true"
        >
          <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.24-1.46 1.49-1.46h1.6V4.45c-.28-.04-1.22-.12-2.32-.12-2.3 0-3.87 1.4-3.87 3.98v2.19H8v3h2.4V21h3.1Z" />
        </svg>
      ),
    },
    {
      id: "sms",
      label: "Messages",
      bgClass: "bg-[#0F5C4D] text-white hover:brightness-105",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      id: "email",
      label: "Email",
      bgClass:
        "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      ),
    },
  ];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        if (isOpen) {
          onClose();
        }
      }}
      className="fixed inset-x-0 bottom-0 top-auto sm:inset-0 sm:m-auto m-0 w-full max-w-none sm:max-w-[440px] max-h-[88dvh] p-0 bg-transparent border-0 outline-none overflow-visible"
    >
      {payload && (
        <div className="w-full rounded-t-[24px] sm:rounded-[24px] bg-surface-container-lowest text-on-surface border-t sm:border border-outline-variant/25 shadow-2xl overflow-hidden flex flex-col">
          {/* Calm Mobile Drag Pill */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-outline-variant/60" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-3 pb-3 border-b border-outline-variant/15">
            <h1
              id={headingId}
              className="font-heading text-lg font-bold text-on-surface tracking-tight"
            >
              {shareKind === "profile" ? "Share profile" : "Share reflection"}
            </h1>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share sheet"
              className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
            >
              <MaterialIcon name="close" className="text-xl" />
            </button>
          </div>

          {/* Content Overview Preview Card */}
          <div className="px-5 pt-4 pb-3">
            <div className="flex items-center gap-3.5 p-3 rounded-[16px] bg-surface-container-low border border-outline-variant/20">
              <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-gradient-to-br from-[#0A4439] to-[#0F5C4D] shrink-0 flex items-center justify-center border border-outline-variant/15">
                {payload.previewImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={payload.previewImageUrl}
                    alt={shareTitle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/icons/icon-192.png?v=5"
                    alt="Verinoor"
                    className="w-10 h-10 rounded-lg object-cover"
                  />
                )}
                {shareKind === "video" && (
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <span className="w-7 h-7 rounded-full bg-black/55 border border-white/60 text-white flex items-center justify-center">
                      <MaterialIcon name="play_arrow" className="text-base" />
                    </span>
                  </div>
                )}
                {shareKind === "video" && payload.durationLabel && (
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white leading-none">
                    {payload.durationLabel}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 flex flex-col gap-1">
                {payload.topicLabel && (
                  <span className="self-start px-2 py-0.5 rounded-full bg-primary-fixed/80 text-on-primary-fixed text-[11px] font-semibold leading-3.5">
                    {payload.topicLabel}
                  </span>
                )}
                <p className="text-sm font-semibold text-on-surface line-clamp-2 leading-snug">
                  {shareTitle}
                </p>
                <div className="flex items-center gap-1 text-xs text-on-surface-variant truncate">
                  {shareCreator && (
                    <>
                      <span className="truncate font-medium">{shareCreator}</span>
                      <MaterialIcon
                        name="verified"
                        filled
                        className="text-[13px] text-accent shrink-0"
                      />
                      <span aria-hidden="true">•</span>
                    </>
                  )}
                  <span className="truncate opacity-80">
                    {buildDisplayHost(shareUrl)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Social Destinations Grid */}
          <div className="px-5 py-2">
            <div className="grid grid-cols-4 gap-y-4 gap-x-2">
              {destinations.map((dest) => (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => handleDestinationClick(dest.id)}
                  className="flex flex-col items-center gap-1.5 min-h-[76px] py-1 rounded-2xl focus-visible:outline-2 focus-visible:outline-primary transition-transform active:scale-95 cursor-pointer"
                >
                  <span
                    className={`w-13 h-13 rounded-full flex items-center justify-center shadow-xs transition-all duration-150 ${dest.bgClass}`}
                  >
                    {dest.icon}
                  </span>
                  <span className="text-xs font-medium text-on-surface-variant text-center leading-tight line-clamp-1">
                    {dest.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Direct Copy Link Bar + Accessible Live Region */}
          <div className="px-5 pt-2 pb-6 sm:pb-5">
            <div className="flex items-center gap-2 p-1.5 pl-3.5 rounded-full bg-surface-container border border-outline-variant/25">
              <span className="text-xs sm:text-sm text-on-surface-variant truncate flex-1 select-all">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                data-copied={copyState === "copied" ? "" : undefined}
                data-failed={copyState === "failed" ? "" : undefined}
                className={`min-h-10 px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors shrink-0 cursor-pointer ${
                  copyState === "copied"
                    ? "bg-success text-white"
                    : "bg-primary-dark text-on-primary hover:opacity-90"
                }`}
              >
                {copyState === "copied" ? "Copied" : "Copy"}
              </button>
            </div>
            <p
              role="status"
              aria-live="polite"
              className="sr-only"
            >
              {liveStatus}
            </p>
          </div>
        </div>
      )}
    </dialog>
  );
}
