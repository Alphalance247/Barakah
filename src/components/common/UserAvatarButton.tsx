"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  getCookieAuthUser,
  isUserAuthenticated,
} from "@/lib/apiClient";

const DEFAULT_AUTH_AVATAR =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCPYoKOKjG5dXlYYIr9sS6TQKSgFzdvaVx6MFKwKvD7g86Eo_ruS3W6OkcmEQYDqRWXJHMq3k9SjuB2YacENIJD6ugSRn0vNexCipfHHexs6JbyCYoSU0s3qcbZvxkEL9edtG9qy3KDbQf3yJAwOL9FhqcQl8ppQIXKJVNFmMbhw8Ckv7JjT2v_FGiCHsYD5bPfZql03b6AvOvl1bkV0trJgljdBohVT4cq3WH7kCs";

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
  const [mounted, setMounted] = useState(false);
  const [isAuthed, setIsAuthed] = useState(false);
  const [cookieAvatar, setCookieAvatar] = useState<string | null>(null);

  useEffect(() => {
    const syncAuth = () => {
      const authed = isUserAuthenticated();
      setIsAuthed(authed);
      const u = getCookieAuthUser();
      setCookieAvatar(u?.avatar_url || null);
    };
    syncAuth();
    setMounted(true);
    window.addEventListener("barakah-profile-updated", syncAuth);
    return () => {
      window.removeEventListener("barakah-profile-updated", syncAuth);
    };
  }, []);

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: () =>
      apiRequest<{ avatar_url: string; full_name: string }>("/profiles/me", {
        method: "GET",
      }),
    enabled: mounted && isAuthed,
  });

  // Guest Mode or Unauthenticated state -> show Guest Mode icon badge instead of a fake user photo
  if (!mounted || !isAuthed) {
    return (
      <Link
        href="/auth?mode=login"
        aria-label="Guest Mode — Tap to Sign In"
        title="Guest Mode — Tap to Sign In"
        className={
          variant === "dark"
            ? `h-8 px-2.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white/95 flex items-center gap-1.5 shrink-0 hover:bg-black/60 active:scale-95 transition-all ${className}`
            : `h-8 px-2.5 rounded-full bg-surface-container text-primary-dark border border-primary-dark/15 flex items-center gap-1 shrink-0 hover:bg-surface-container-high active:scale-95 transition-all ${className}`
        }
      >
        <MaterialIcon
          name="person"
          className={variant === "dark" ? "text-base text-secondary-container" : "text-base text-primary-dark"}
        />
        <span className="text-[11px] leading-3.5 font-semibold tracking-tight">
          Guest
        </span>
      </Link>
    );
  }

  const avatarSrc =
    profileQuery.data?.avatar_url || cookieAvatar || DEFAULT_AUTH_AVATAR;

  return (
    <Link
      href="/profile"
      aria-label="Your Profile"
      title={profileQuery.data?.full_name || "Your Profile"}
      className={
        variant === "dark"
          ? `w-8 h-8 rounded-full border border-white/25 overflow-hidden shrink-0 cursor-pointer active:scale-95 transition-transform ${className}`
          : `flex items-center justify-center p-0.5 rounded-full hover:opacity-90 transition-opacity shrink-0 ${className}`
      }
    >
      <img
        alt={profileQuery.data?.full_name || "Profile"}
        className="w-8 h-8 rounded-full object-cover"
        src={avatarSrc}
      />
    </Link>
  );
}
