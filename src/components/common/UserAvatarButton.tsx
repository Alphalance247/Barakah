"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  getCookieAuthUser,
  isUserAuthenticated,
} from "@/lib/apiClient";

function sanitizeAvatarUrl(url?: string | null): string {
  const trimmed = (url || "").trim();
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.includes("lh3.googleusercontent.com/aida-public")
  ) {
    return "";
  }
  return trimmed;
}

function subscribeAuthSnapshot(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("barakah-profile-updated", onStoreChange);
  return () => {
    window.removeEventListener("barakah-profile-updated", onStoreChange);
  };
}

function getClientAuthSnapshot(): string {
  if (typeof window === "undefined") return "";
  const authed = isUserAuthenticated();
  if (!authed) return "guest";
  const u = getCookieAuthUser();
  return JSON.stringify({
    authed: true,
    avatar: sanitizeAvatarUrl(u?.avatar_url),
    name: u?.full_name || u?.username || "",
  });
}

function getServerAuthSnapshot(): string {
  return "";
}

export interface UserAvatarButtonProps {
  /**
   * "light" for standard surface headers (/library, /saved, /library/popular)
   * "dark" for the floating dark glass header on /feed Reels
   */
  variant?: "light" | "dark";
  className?: string;
}

/**
 * Renders the user's live profile avatar when logged in,
 * or a clean Guest Mode icon badge (linking to Log In) when browsing as a guest.
 */
export function UserAvatarButton({
  variant = "light",
  className = "",
}: UserAvatarButtonProps) {
  const authSnapshot = useSyncExternalStore(
    subscribeAuthSnapshot,
    getClientAuthSnapshot,
    getServerAuthSnapshot
  );

  const mounted = authSnapshot !== "";
  let isAuthed = false;
  let cookieAvatar = "";
  let cookieName = "";
  if (authSnapshot && authSnapshot !== "guest") {
    try {
      const parsed = JSON.parse(authSnapshot) as {
        authed?: boolean;
        avatar?: string;
        name?: string;
      };
      isAuthed = Boolean(parsed.authed);
      cookieAvatar = parsed.avatar || "";
      cookieName = parsed.name || "";
    } catch {
      isAuthed = false;
    }
  }

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: () =>
      apiRequest<{ avatar_url: string; full_name: string }>("/profiles/me", {
        method: "GET",
      }),
    enabled: mounted && isAuthed,
  });

  // Guest Mode or Unauthenticated state -> show compact Guest Mode badge so it fits narrow mobile headers
  if (!mounted || !isAuthed) {
    return (
      <Link
        href="/auth?mode=login"
        aria-label="Guest Mode — Tap to Sign In"
        title="Guest Mode — Tap to Sign In"
        className={
          variant === "dark"
            ? `h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white/95 flex items-center gap-1 shrink-0 whitespace-nowrap hover:bg-black/60 active:scale-95 transition-all ${className}`
            : `h-9 sm:h-10 px-3 rounded-full bg-surface-container text-primary-dark border border-primary-dark/15 flex items-center gap-1.5 shrink-0 whitespace-nowrap hover:bg-surface-container-high active:scale-95 transition-all ${className}`
        }
      >
        <MaterialIcon
          name="person"
          className={variant === "dark" ? "text-base text-secondary-container" : "text-lg text-primary-dark"}
        />
        <span className="text-xs sm:text-sm leading-none font-semibold tracking-tight">
          Guest
        </span>
      </Link>
    );
  }

  const avatarSrc =
    sanitizeAvatarUrl(profileQuery.data?.avatar_url) || cookieAvatar;
  const displayName = profileQuery.data?.full_name || cookieName || "Profile";
  const initial = displayName.trim().charAt(0).toUpperCase() || "B";

  return (
    <Link
      href="/profile"
      aria-label="Your Profile"
      title={displayName}
      className={
        variant === "dark"
          ? `w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${className}`
          : `w-10 h-10 flex items-center justify-center rounded-full hover:opacity-90 transition-opacity shrink-0 ${className}`
      }
    >
      {avatarSrc ? (
        <img
          alt={displayName}
          className={
            variant === "dark"
              ? "w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-white/25"
              : "w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover"
          }
          src={avatarSrc}
        />
      ) : (
        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-primary-dark text-on-primary text-xs sm:text-sm font-bold flex items-center justify-center border border-white/25">
          {initial}
        </span>
      )}
    </Link>
  );
}
