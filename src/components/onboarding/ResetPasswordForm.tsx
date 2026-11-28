"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ErrorState } from "@/components/common/UIStates";
import { apiRequest } from "@/lib/apiClient";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialEmail = searchParams.get("email") || "";
  const initialDevCode = searchParams.get("code") || "";

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(initialDevCode);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(
    initialDevCode || null
  );

  const resetPasswordMutation = useMutation({
    mutationFn: async () =>
      apiRequest<{
        status: string;
        next_step: string;
        message: string;
      }>("/auth/reset-password", {
        method: "POST",
        data: {
          email: email.trim(),
          code: code.trim(),
          new_password: newPassword,
        },
      }),
    onSuccess: () => {
      setTimeout(() => {
        router.push("/auth");
      }, 1200);
    },
  });

  const resendMutation = useMutation({
    mutationFn: async () =>
      apiRequest<{
        status: string;
        message: string;
        verification_code_preview?: string | null;
      }>("/auth/resend-verification", {
        method: "POST",
        data: {
          email: email.trim(),
          purpose: "PASSWORD_RESET",
        },
      }),
    onSuccess: (res) => {
      if (res.verification_code_preview) {
        setDevCodeHint(res.verification_code_preview);
        setCode(res.verification_code_preview);
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !email.trim() ||
      code.trim().length < 6 ||
      newPassword.length < 8 ||
      resetPasswordMutation.isPending
    ) {
      return;
    }
    resetPasswordMutation.mutate();
  };

  const errorMsg =
    resetPasswordMutation.error instanceof Error
      ? resetPasswordMutation.error.message
      : resendMutation.error instanceof Error
        ? resendMutation.error.message
        : null;

  return (
    <main className="flex-1 flex flex-col relative w-full min-h-screen bg-surface text-on-surface">
      <div className="flex flex-col w-full max-w-107.5 mx-auto px-4 pb-8">
        {/* Top Bar */}
        <header className="flex items-center justify-between py-2">
          <Link
            href="/forgot-password"
            aria-label="Back to Forgot Password"
            className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary-dark transition-colors active:bg-surface-container-high"
          >
            <MaterialIcon name="arrow_back" className="text-xl" />
          </Link>
          <div className="flex items-center gap-1.5 opacity-80">
            <MaterialIcon
              name="lock"
              filled
              className="text-primary-container text-lg"
            />
            <span className="text-lg leading-6 font-semibold text-primary-dark tracking-wide">
              Set New Password
            </span>
          </div>
          <div aria-hidden="true" className="w-10 h-10" />
        </header>

        {/* Visual Emblem */}
        <div className="flex flex-col items-center mt-4 mb-6 text-center">
          <div className="relative flex items-center justify-center w-20 h-20 rounded-full bg-surface-container-low shadow-2xs mb-4">
            <div className="relative w-14 h-14 rounded-full bg-primary-container flex items-center justify-center shadow-md">
              <MaterialIcon
                name="key"
                filled
                className="text-secondary-fixed text-[28px]"
              />
            </div>
          </div>

          <h1 className="text-[26px] leading-8.5 font-bold tracking-[-0.01em] text-on-surface mb-1">
            Create new password
          </h1>
          <p className="text-sm leading-relaxed text-on-surface-variant max-w-xs">
            Enter the 6-digit reset code sent to your email along with your new
            sanctuary password.
          </p>
        </div>

        {/* Local Dev Reset Code Hint */}
        {devCodeHint && (
          <div className="mb-4 p-3.5 rounded-xl bg-secondary-fixed/60 border border-secondary/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <MaterialIcon
                name="auto_awesome"
                filled
                className="text-on-secondary-fixed-variant text-lg shrink-0"
              />
              <div className="flex flex-col text-left">
                <span className="text-[11px] leading-3.5 font-semibold uppercase tracking-wider text-on-secondary-fixed-variant">
                  Local Dev Reset Code
                </span>
                <span className="text-xs leading-4 text-on-surface font-medium mt-0.5">
                  Code:{" "}
                  <strong className="font-bold tracking-widest text-primary-dark">
                    {devCodeHint}
                  </strong>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCode(devCodeHint)}
              className="px-3 py-1 rounded-full bg-primary-dark text-on-primary text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Fill
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4">
            <ErrorState
              compact
              title="Password reset issue"
              message={errorMsg}
              onRetry={() => resetPasswordMutation.reset()}
              retryLabel="Try again"
            />
          </div>
        )}

        {resetPasswordMutation.isSuccess && (
          <div className="mb-4 p-4 rounded-xl bg-tertiary-fixed text-on-tertiary-fixed flex items-center gap-2.5 shadow-2xs">
            <MaterialIcon name="check_circle" filled className="text-xl" />
            <div className="flex flex-col text-left">
              <span className="text-xs font-bold">
                Alhamdulillah, password updated!
              </span>
              <span className="text-xs">Redirecting you to Log In...</span>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
          {/* Email Address */}
          <div className="flex flex-col gap-1.5 text-left">
            <label
              htmlFor="resetEmail"
              className="text-xs leading-4 font-medium text-on-surface-variant ml-1"
            >
              Email Address
            </label>
            <div className="relative flex items-center w-full bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5">
              <MaterialIcon name="mail" className="text-outline text-xl mr-3" />
              <input
                id="resetEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yusuf@example.com"
                className="w-full bg-transparent text-sm leading-5 text-on-surface focus:outline-none"
              />
            </div>
          </div>

          {/* 6-Digit Reset Code */}
          <div className="flex flex-col gap-1.5 text-left">
            <div className="flex items-center justify-between px-1">
              <label
                htmlFor="resetCode"
                className="text-xs leading-4 font-medium text-on-surface-variant"
              >
                6-Digit Reset Code
              </label>
              <button
                type="button"
                onClick={() => resendMutation.mutate()}
                disabled={!email.trim() || resendMutation.isPending}
                className="text-xs leading-4 font-semibold text-primary-container hover:underline cursor-pointer"
              >
                {resendMutation.isPending ? "Sending..." : "Resend code"}
              </button>
            </div>
            <div className="relative flex items-center w-full bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5">
              <MaterialIcon name="key" className="text-outline text-xl mr-3" />
              <input
                id="resetCode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                }
                placeholder="6-digit code"
                className="w-full bg-transparent text-base leading-6 font-bold tracking-[0.25em] text-on-surface placeholder:tracking-normal placeholder:font-normal focus:outline-none"
              />
            </div>
          </div>

          {/* New Password */}
          <div className="flex flex-col gap-1.5 text-left">
            <label
              htmlFor="newPassword"
              className="text-xs leading-4 font-medium text-on-surface-variant ml-1"
            >
              New Password (min. 8 characters)
            </label>
            <div className="relative flex items-center w-full bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5">
              <MaterialIcon name="lock" className="text-outline text-xl mr-3" />
              <input
                id="newPassword"
                type={showPassword ? "text" : "password"}
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Create a new password"
                className="w-full bg-transparent text-sm leading-5 text-on-surface pr-8 focus:outline-none"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-outline hover:text-on-surface transition-colors flex items-center justify-center cursor-pointer"
              >
                <MaterialIcon
                  name={showPassword ? "visibility" : "visibility_off"}
                  className="text-xl"
                />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              !email.trim() ||
              code.trim().length !== 6 ||
              newPassword.length < 8 ||
              resetPasswordMutation.isPending
            }
            className="w-full mt-2 py-3.5 px-6 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-sm leading-5 font-semibold flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
          >
            <span>
              {resetPasswordMutation.isPending
                ? "Updating Password..."
                : "Update Password & Log In"}
            </span>
            <MaterialIcon
              name={
                resetPasswordMutation.isPending
                  ? "progress_activity"
                  : "check_circle"
              }
              className={`text-lg ${
                resetPasswordMutation.isPending ? "animate-spin" : ""
              }`}
            />
          </button>
        </form>
      </div>
    </main>
  );
}
