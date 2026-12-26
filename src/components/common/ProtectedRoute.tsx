"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  apiRequest,
  getCookieAccessToken,
  getCookieAuthUser,
  isGuestSessionActive,
  isUserAuthenticated,
  saveAuthSession,
  type AuthUser,
} from "@/lib/apiClient";
import { LoadingSpinnerState } from "./UIStates";
import { MaterialIcon } from "./MaterialIcon";

export interface ProtectedRouteProps {
  children: React.ReactNode;
  allowGuest?: boolean;
  requireOnboarding?: boolean;
  requiredRole?: "USER" | "SCHOLAR" | "MODERATOR";
  fallbackMode?: "redirect" | "card";
  redirectTo?: string;
}

/**
 * Reusable Frontend Protected Route Guard for Barakah.
 * 1. Checks client-readable cookies (`barakah_client_token` / `barakah_user_meta`).
 * 2. If only the HttpOnly cookie (`barakah_http_token`) is present, transparently hydrates the
 *    session from `GET /api/v1/auth/session` before deciding to redirect—preventing false logouts!
 */
export function ProtectedRoute({
  children,
  allowGuest = false,
  requireOnboarding = false,
  requiredRole,
  fallbackMode = "redirect",
  redirectTo = "/auth?mode=login",
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isChecking, setIsChecking] = useState(true);
  const [isAuthed, setIsAuthed] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function verifySession() {
      const localAuthed = isUserAuthenticated();
      const localUser = getCookieAuthUser();
      const guestActive = isGuestSessionActive();

      if (localAuthed) {
        if (!isMounted) return;
        if (
          localUser &&
          localUser.is_email_verified === false &&
          pathname !== "/verify-email"
        ) {
          router.replace(
            `/verify-email?email=${encodeURIComponent(localUser.email)}`
          );
          return;
        }
        setIsAuthed(true);
        setUser(localUser);
        setIsGuest(false);
        setIsChecking(false);
        return;
      }

      // If client cookie is missing, check if Django has an active HttpOnly cookie session
      try {
        const res = await apiRequest<{
          authenticated: boolean;
          user: AuthUser | null;
        }>("/auth/session", { method: "GET", silentErrorToast: true });

        if (!isMounted) return;

        if (res.authenticated && res.user) {
          // Never store a fake placeholder token string; rely on the real HttpOnly cookie if no client JWT exists
          saveAuthSession(getCookieAccessToken(), res.user);
          if (
            res.user.is_email_verified === false &&
            pathname !== "/verify-email"
          ) {
            router.replace(
              `/verify-email?email=${encodeURIComponent(res.user.email)}`
            );
            return;
          }
          setIsAuthed(true);
          setUser(res.user);
          setIsGuest(false);
          setIsChecking(false);
          return;
        }
      } catch {
        // Fallback to local cookie decision
      }

      if (!isMounted) return;
      setIsAuthed(false);
      setUser(null);
      setIsGuest(guestActive);
      setIsChecking(false);

      const permitted = allowGuest && guestActive;
      if (!permitted && fallbackMode === "redirect") {
        const separator = redirectTo.includes("?") ? "&" : "?";
        const nextParam = pathname
          ? `${separator}next=${encodeURIComponent(pathname)}`
          : "";
        router.replace(`${redirectTo}${nextParam}`);
      }
    }

    verifySession();

    return () => {
      isMounted = false;
    };
  }, [
    allowGuest,
    fallbackMode,
    pathname,
    redirectTo,
    requireOnboarding,
    router,
  ]);

  if (isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface">
        <LoadingSpinnerState
          title="Verifying your sanctuary session..."
          description="Checking your secure credentials."
        />
      </div>
    );
  }

  const isPermitted = isAuthed || (allowGuest && isGuest);

  const hasRequiredRole = !requiredRole
    ? true
    : Boolean(
        user?.is_staff ||
          user?.role === "MODERATOR" ||
          user?.role === requiredRole
      );

  if (isAuthed && requiredRole && !hasRequiredRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface px-4">
        <div className="w-full max-w-sm rounded-2xl bg-surface-container-lowest p-6 shadow-xs border border-surface-container-high text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center">
            <MaterialIcon name="verified_user" filled className="text-2xl" />
          </div>
          <h2 className="text-lg leading-6 font-bold text-on-surface">
            Scholar or Moderator Access Required
          </h2>
          <p className="text-xs leading-4.5 text-on-surface-variant">
            This area of the sanctuary requires `{requiredRole}` permissions.
          </p>
          <Link
            href="/feed"
            className="mt-2 px-5 py-2.5 rounded-full bg-primary-container text-on-primary text-xs leading-4 font-semibold"
          >
            Return to Home Feed
          </Link>
        </div>
      </div>
    );
  }

  if (!isPermitted) {
    if (fallbackMode === "card") {
      return (
        <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface px-4">
          <div className="w-full max-w-sm rounded-2xl bg-surface-container-lowest p-6 shadow-xs border border-surface-container-high text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
              <MaterialIcon name="lock" filled className="text-2xl" />
            </div>
            <h2 className="text-lg leading-6 font-bold text-on-surface">
              Sign in to your Sanctuary
            </h2>
            <p className="text-xs leading-4.5 text-on-surface-variant">
              Create a free account or sign in to upload reflections, organize
              saved collections, and track your daily mindful watch limit.
            </p>
            <div className="w-full flex flex-col gap-2 mt-2">
              <Link
                href={`/auth?mode=login${
                  pathname ? `&next=${encodeURIComponent(pathname)}` : ""
                }`}
                className="w-full py-3 px-5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-xs leading-4 font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
              >
                <span>Sign In or Create Account</span>
                <MaterialIcon name="arrow_forward" className="text-base" />
              </Link>
              <Link
                href="/feed"
                className="w-full py-2.5 px-5 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface-variant text-xs leading-4 font-medium transition-colors"
              >
                Continue exploring feed
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface">
        <LoadingSpinnerState
          title="Redirecting to Sign In..."
          description="Taking you to your Barakah sanctuary login."
        />
      </div>
    );
  }

  return <>{children}</>;
}
