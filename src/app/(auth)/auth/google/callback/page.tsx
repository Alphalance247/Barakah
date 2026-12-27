"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  saveAuthSession,
  type AuthResponse,
} from "@/lib/apiClient";
import {
  consumeGoogleOAuthTransaction,
  sanitizeInternalNextPath,
} from "@/lib/googleAuth";

export default function GoogleOAuthCallbackPage() {
  const router = useRouter();
  const hasStartedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    async function completeGoogleSignIn() {
      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get("error");
      const code = (params.get("code") || "").trim();
      const returnedState = (params.get("state") || "").trim();

      if (oauthError) {
        setErrorMsg(
          oauthError === "access_denied"
            ? "Google sign-in was cancelled. You can try again anytime or sign in with email."
            : "Google could not complete sign-in. Please try again."
        );
        return;
      }

      const tx = consumeGoogleOAuthTransaction();
      if (!code || !returnedState || !tx || tx.state !== returnedState) {
        setErrorMsg(
          "Your Google sign-in session expired or could not be verified. Please try signing in again."
        );
        return;
      }

      try {
        const res = await apiRequest<AuthResponse>("/auth/google", {
          method: "POST",
          data: {
            code,
            code_verifier: tx.codeVerifier,
            redirect_uri: tx.redirectUri,
          },
          timeout: 20000,
        });

        saveAuthSession(res.access_token ?? null, res.user);

        if (res.user?.onboarding_completed === false) {
          router.replace("/onboarding");
          return;
        }

        const safeNext = sanitizeInternalNextPath(tx.nextPath);
        router.replace(
          safeNext && safeNext !== "/onboarding"
            ? safeNext
            : res.next_step && res.next_step !== "/onboarding"
              ? res.next_step
              : "/feed"
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Could not complete Google sign-in. Please try again."
        );
      }
    }

    void completeGoogleSignIn();
  }, [router]);

  return (
    <main className="flex-1 flex flex-col items-center justify-center w-full min-h-screen bg-surface text-on-surface px-5">
      <div className="w-full max-w-sm rounded-3xl bg-surface-container-lowest p-6 shadow-md border border-surface-container-high/60 flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-full bg-surface-container-low shadow-2xs flex items-center justify-center p-2.5">
          <Image
            alt="Barakah App Logo"
            src="/images/barakah-logo.png"
            width={52}
            height={52}
            className="w-full h-full object-contain"
            priority
          />
        </div>

        {errorMsg ? (
          <>
            <div className="flex flex-col gap-1.5">
              <h1 className="text-lg leading-6 font-bold text-on-surface">
                Couldn&apos;t finish Google sign-in
              </h1>
              <p className="text-sm leading-5 text-on-surface-variant">
                {errorMsg}
              </p>
            </div>
            <div className="flex flex-col w-full gap-2 pt-1">
              <Link
                href="/auth?mode=login"
                className="w-full min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-sm leading-5 font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <MaterialIcon name="arrow_back" className="text-lg" />
                <span>Back to Sign In</span>
              </Link>
              <Link
                href="/welcome"
                className="w-full min-h-11 px-4 rounded-full bg-surface-container text-on-surface text-xs leading-4 font-semibold inline-flex items-center justify-center hover:bg-surface-container-high transition-colors"
              >
                Return to Welcome
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2">
              <div className="w-7 h-7 rounded-full border-2 border-primary-dark/25 border-t-primary-dark animate-spin" />
              <h1 className="text-lg leading-6 font-bold text-primary-dark">
                Signing you in with Google...
              </h1>
              <p className="text-sm leading-5 text-on-surface-variant">
                Preparing your Barakah sanctuary
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
