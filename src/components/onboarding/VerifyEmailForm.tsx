"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ErrorState } from "@/components/common/UIStates";
import {
  apiRequest,
  clearAuthSession,
  enableGuestSession,
  getCookieAuthUser,
  saveAuthSession,
  type AuthUser,
} from "@/lib/apiClient";

export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const storedUser = getCookieAuthUser();

  const initialEmail =
    searchParams.get("email") || storedUser?.email || "";
  const isResumedSignup = searchParams.get("resumed") === "1";

  const [email] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [resendMessage, setResendMessage] = useState<string | null>(
    isResumedSignup
      ? "Welcome back — your account is still waiting for verification. We sent a fresh 6-digit code to your inbox."
      : null,
  );

  const verifyMutation = useMutation({
    mutationFn: async () =>
      apiRequest<{
        status: string;
        is_email_verified: boolean;
        next_step: string;
        user: AuthUser;
      }>("/auth/verify-email", {
        method: "POST",
        data: {
          email: email || undefined,
          code: code.trim(),
        },
      }),
    onSuccess: (res) => {
      if (res.user) {
        saveAuthSession(null, res.user);
      }
      const nextRoute =
        res.next_step && res.next_step !== "/onboarding"
          ? res.next_step
          : "/feed";
      router.push(nextRoute);
    },
  });

  const resendMutation = useMutation({
    mutationFn: async () =>
      apiRequest<{
        status: string;
        message: string;
      }>("/auth/resend-verification", {
        method: "POST",
        data: {
          email: email || undefined,
          purpose: "SIGNUP_VERIFY",
        },
      }),
    onSuccess: (res) => {
      setResendMessage(res.message);
      setCode("");
    },
  });

  const handleBackToSignup = async () => {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
        silentErrorToast: true,
      });
    } catch {
      // Clear local session even if backend logout fails
    }
    clearAuthSession();
    router.push("/auth?mode=signup");
  };

  const handleExploreAsGuest = async () => {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
        silentErrorToast: true,
      });
    } catch {
      // Clear local session even if backend logout fails
    }
    clearAuthSession();
    enableGuestSession();
    router.push("/feed");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6 || verifyMutation.isPending) return;
    verifyMutation.mutate();
  };

  const errorMsg =
    verifyMutation.error instanceof Error
      ? verifyMutation.error.message
      : resendMutation.error instanceof Error
        ? resendMutation.error.message
        : null;

  return (
    <main className="flex-1 flex flex-col relative w-full min-h-screen bg-surface text-on-surface">
      <div className="flex flex-col w-full max-w-107.5 mx-auto px-4 pb-8">
        {/* Top Bar */}
        <header className="flex items-center justify-between py-2">
          <button
            type="button"
            onClick={handleBackToSignup}
            aria-label="Back to Sign Up"
            className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-primary-dark transition-colors active:bg-surface-container-high cursor-pointer"
          >
            <MaterialIcon name="arrow_back" className="text-xl" />
          </button>
          <div className="flex items-center gap-1.5 opacity-80">
            <MaterialIcon
              name="verified_user"
              filled
              className="text-primary-container text-lg"
            />
            <span className="text-lg leading-6 font-semibold text-primary-dark tracking-wide">
              Verify Email
            </span>
          </div>
          <div aria-hidden="true" className="w-12 h-12" />
        </header>

        {/* Visual Emblem */}
        <div className="flex flex-col items-center mt-4 mb-6 text-center">
          <div className="relative flex items-center justify-center w-20 h-20 rounded-full bg-surface-container-low shadow-2xs mb-4">
            <div className="absolute inset-0 rounded-full bg-primary-dark/5 animate-pulse" />
            <div className="relative w-14 h-14 rounded-full bg-primary-container flex items-center justify-center shadow-md">
              <MaterialIcon
                name="mark_email_read"
                filled
                className="text-secondary-fixed text-[28px]"
              />
            </div>
          </div>

          <h1 className="text-[26px] leading-8.5 font-bold tracking-[-0.01em] text-on-surface mb-1">
            Check your inbox
          </h1>
          <p className="text-sm leading-relaxed text-on-surface-variant max-w-xs">
            We sent a 6-digit verification code to{" "}
            <span className="font-semibold text-primary-dark">
              {email || "your email address"}
            </span>
            . Enter it below to confirm your sanctuary account.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4">
            <ErrorState
              compact
              message={errorMsg}
              onRetry={() => {
                verifyMutation.reset();
                resendMutation.reset();
              }}
              retryLabel="Dismiss"
            />
          </div>
        )}

        {resendMessage && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-tertiary-fixed/70 text-on-tertiary-fixed-variant text-xs leading-4.5 font-medium flex items-center gap-2">
            <MaterialIcon name="check_circle" filled className="text-base" />
            <span>{resendMessage}</span>
          </div>
        )}

        {/* Verification Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
          <div className="flex flex-col gap-1.5 text-left">
            <label
              htmlFor="otpCodeInput"
              className="text-xs leading-4 font-medium text-on-surface-variant ml-1"
            >
              6-Digit Verification Code
            </label>
            <div className="relative flex items-center w-full bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5">
              <MaterialIcon
                name="key"
                className="text-outline text-xl mr-3"
              />
              <input
                id="otpCodeInput"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                }
                placeholder="123456"
                required
                className="w-full bg-transparent text-lg leading-6 font-bold tracking-[0.35em] text-on-surface placeholder:text-outline-variant/60 placeholder:tracking-normal placeholder:font-normal focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={code.trim().length !== 6 || verifyMutation.isPending}
            className="w-full mt-1 py-3.5 px-6 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-sm leading-5 font-semibold flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
          >
            <span>
              {verifyMutation.isPending
                ? "Verifying Code..."
                : "Verify & Continue to Interests"}
            </span>
            <MaterialIcon
              name={
                verifyMutation.isPending ? "progress_activity" : "arrow_forward"
              }
              className={`text-lg ${
                verifyMutation.isPending ? "animate-spin" : ""
              }`}
            />
          </button>
        </form>

        {/* Resend & Escape Controls */}
        <div className="mt-6 flex flex-col items-center gap-3 text-center">
          <p className="text-sm leading-5 text-on-surface-variant">
            Didn&apos;t receive the code?
            <button
              type="button"
              disabled={resendMutation.isPending}
              onClick={() => resendMutation.mutate()}
              className="text-sm leading-5 text-primary-dark font-semibold hover:underline ml-1.5 cursor-pointer"
            >
              {resendMutation.isPending ? "Sending..." : "Resend 6-digit code"}
            </button>
          </p>

          <button
            type="button"
            onClick={handleBackToSignup}
            className="min-h-12 px-4 text-sm leading-5 font-medium text-primary-dark hover:underline transition-colors cursor-pointer"
          >
            Wrong email? Go back to Sign Up
          </button>

          <button
            type="button"
            onClick={handleExploreAsGuest}
            className="min-h-12 px-4 text-sm leading-5 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            Explore feed as guest for now
          </button>
        </div>
      </div>
    </main>
  );
}
