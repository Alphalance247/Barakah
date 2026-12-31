"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ErrorState, LoadingSpinnerState } from "@/components/common/UIStates";
import {
  ApiClientError,
  apiRequest,
  clearAuthSession,
  getCookieAuthUser,
  isUserAuthenticated,
} from "@/lib/apiClient";

const OPTIONAL_REASONS = [
  "Taking a quiet digital break",
  "Privacy preference",
  "Using another account",
  "Not using the app often",
  "Other",
] as const;

const WHAT_IS_REMOVED_ITEMS = [
  {
    icon: "person",
    title: "Profile & preferences",
    detail: "Your name, @handle, bio, topic interests, and daily watch limit.",
  },
  {
    icon: "collections_bookmark",
    title: "Saved clips & private collections",
    detail: "All bookmarked reflections, folders, and Fajr reminder schedules.",
  },
  {
    icon: "forum",
    title: "Community activity",
    detail: "Your comments, likes, re-shares, and creator follows.",
  },
  {
    icon: "video_library",
    title: "Uploaded media & avatar",
    detail: "Your submitted clips, cover images, and private profile photo.",
  },
] as const;

function subscribeAuth(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("barakah-profile-updated", onStoreChange);
  return () => {
    window.removeEventListener("barakah-profile-updated", onStoreChange);
  };
}

function getClientAuthState(): string {
  if (typeof window === "undefined") return "ssr";
  if (!isUserAuthenticated()) return "guest";
  const u = getCookieAuthUser();
  return JSON.stringify({
    authed: true,
    name: u?.full_name || u?.username || "Your Account",
    email: u?.email || "",
    username: u?.username || "",
  });
}

function getServerAuthState(): string {
  return "ssr";
}

export function DeleteAccountView() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const authSnapshot = useSyncExternalStore(
    subscribeAuth,
    getClientAuthState,
    getServerAuthState
  );

  const [step, setStep] = useState<"review" | "confirm" | "deleted">("review");
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);

  const isHydrated = authSnapshot !== "ssr";
  const isAuthed = authSnapshot !== "ssr" && authSnapshot !== "guest";

  let accountInfo = { name: "Your Account", email: "", username: "" };
  if (isAuthed) {
    try {
      const parsed = JSON.parse(authSnapshot) as {
        name?: string;
        email?: string;
        username?: string;
      };
      accountInfo = {
        name: parsed.name || "Your Account",
        email: parsed.email || "",
        username: parsed.username || "",
      };
    } catch {
      // Fallback to defaults
    }
  }

  // Redirect unauthenticated visitors to sign in, EXCEPT after deletion has completed
  useEffect(() => {
    if (isHydrated && !isAuthed && step !== "deleted") {
      router.replace("/auth?mode=login&next=/profile/delete-account");
    }
  }, [isHydrated, isAuthed, step, router]);

  const deleteMutation = useMutation({
    mutationFn: (payload: {
      password: string;
      confirm_text: string;
      reason: string;
    }) =>
      apiRequest<{ status: string; message: string }>("/profiles/me/delete", {
        method: "POST",
        data: payload,
      }),
    onSuccess: () => {
      setBannerError(null);
      setFieldErrors({});
      setStep("deleted");
      clearAuthSession();
      queryClient.clear();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setBannerError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else if (err instanceof Error) {
        setBannerError(err.message);
      } else {
        setBannerError("We couldn't delete your account right now. Please try again.");
      }
    },
  });

  const isConfirmPhraseValid = confirmText.trim().toUpperCase() === "DELETE";
  const canSubmitDeletion =
    password.length > 0 && isConfirmPhraseValid && !deleteMutation.isPending;

  const handleConfirmDelete = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!password) {
      nextErrors.password = "Please enter your current password.";
    }
    if (!isConfirmPhraseValid) {
      nextErrors.confirm_text = 'Please type "DELETE" to confirm.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setBannerError("Please complete both verification fields to continue.");
      return;
    }

    setFieldErrors({});
    setBannerError(null);
    deleteMutation.mutate({
      password,
      confirm_text: confirmText.trim().toUpperCase(),
      reason: selectedReason,
    });
  };

  // Step 3: Calm Farewell Screen (shown immediately after permanent deletion)
  if (step === "deleted") {
    return (
      <main className="min-h-screen w-full bg-surface text-on-surface flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-110 rounded-2xl bg-surface-container-lowest p-6 sm:p-8 shadow-xs border border-surface-container-high/60 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shadow-2xs">
            <MaterialIcon name="spa" filled className="text-3xl" />
          </div>

          <div className="flex flex-col items-center gap-2">
            <h1 className="text-2xl leading-8 font-bold text-on-surface tracking-tight">
              Your account has been deleted
            </h1>
            <span
              className="font-arabic text-xl leading-8 text-primary-dark font-bold px-4 py-1 rounded-full bg-surface-container"
              dir="rtl"
              lang="ar"
            >
              فِي أَمَانِ اللَّهِ
            </span>
            <p className="text-base leading-6 text-on-surface-variant max-w-sm mt-1">
              Your profile, saved collections, comments, and uploaded media have
              been permanently removed. May Allah grant you peace, clarity, and
              barakah wherever you go.
            </p>
          </div>

          <div className="w-full flex flex-col gap-3 pt-2">
            <Link
              href="/"
              className="w-full min-h-12 rounded-3xl bg-primary-container text-on-primary text-base leading-6 font-semibold flex items-center justify-center gap-2 shadow-2xs hover:bg-primary-dark transition-colors"
            >
              <MaterialIcon name="explore" className="text-xl" />
              <span>Explore Feed as Guest</span>
            </Link>
            <Link
              href="/auth?mode=signup"
              className="w-full min-h-12 rounded-3xl bg-surface-container-low text-primary-dark text-base leading-6 font-semibold flex items-center justify-center gap-2 hover:bg-surface-container transition-colors"
            >
              <span>Create a New Account</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Loading / Redirect Guard before hydration
  if (!isHydrated || !isAuthed) {
    return (
      <main className="min-h-screen w-full bg-surface text-on-surface flex items-center justify-center px-4">
        <LoadingSpinnerState
          title="Preparing account settings..."
          description="Verifying your session."
        />
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Calm Fixed Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,30,27,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between gap-2">
          {step === "confirm" ? (
            <button
              type="button"
              aria-label="Back to deletion summary"
              onClick={() => {
                setStep("review");
                setBannerError(null);
                setFieldErrors({});
              }}
              className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center transition-colors cursor-pointer"
            >
              <MaterialIcon name="arrow_back" className="text-xl" />
            </button>
          ) : (
            <Link
              href="/profile"
              aria-label="Back to Profile"
              className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center transition-colors"
            >
              <MaterialIcon name="arrow_back" className="text-xl" />
            </Link>
          )}

          <div className="flex flex-col items-center min-w-0">
            <h1 className="text-lg leading-6 font-bold text-on-surface tracking-tight truncate">
              Delete Account
            </h1>
            <span className="text-xs leading-4 text-on-surface-variant">
              Step {step === "review" ? "1" : "2"} of 2
            </span>
          </div>

          <div className="w-12 h-12" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-120 mx-auto pt-20 pb-12 px-4 flex flex-col gap-5">
        {step === "review" ? (
          <>
            {/* Clear, Zero-Guilt Permanent Deletion Summary */}
            <section className="rounded-2xl bg-surface-container-lowest border border-error/20 p-5 shadow-2xs flex flex-col gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                  <MaterialIcon name="warning" className="text-2xl" />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <h2 className="text-lg leading-6 font-bold text-on-surface">
                    This action is immediate and permanent
                  </h2>
                  <p className="text-base leading-6 text-on-surface-variant">
                    Once you confirm, your account cannot be restored. The
                    following data will be permanently deleted right away:
                  </p>
                </div>
              </div>

              <ul className="flex flex-col gap-3 pt-1">
                {WHAT_IS_REMOVED_ITEMS.map((item) => (
                  <li
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl bg-surface-container-low/70 p-3.5"
                  >
                    <div className="w-10 h-10 rounded-full bg-surface-container-lowest text-primary-dark flex items-center justify-center shrink-0">
                      <MaterialIcon name={item.icon} className="text-xl" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-base leading-6 font-semibold text-on-surface">
                        {item.title}
                      </span>
                      <span className="text-sm leading-5 text-on-surface-variant">
                        {item.detail}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* Helpful Calm Alternative (No Guilt-Tripping) */}
            <section className="rounded-2xl bg-surface-container p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-surface-container-lowest text-primary-dark flex items-center justify-center shrink-0 mt-0.5">
                  <MaterialIcon name="self_improvement" className="text-xl" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-base leading-6 font-semibold text-on-surface">
                    Just need a quiet pause?
                  </span>
                  <p className="text-sm leading-5 text-on-surface-variant">
                    You can log out or pause daily reminders anytime without
                    losing your saved collections.
                  </p>
                </div>
              </div>
            </section>

            {/* Optional Non-Blocking Feedback */}
            <section className="rounded-2xl bg-surface-container-lowest p-5 shadow-2xs border border-surface-container-high/50 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base leading-6 font-semibold text-on-surface">
                  Why are you leaving?
                </h2>
                <span className="text-xs leading-4 text-on-surface-variant font-medium">
                  Optional
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {OPTIONAL_REASONS.map((reason) => {
                  const isSelected = selectedReason === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() =>
                        setSelectedReason(isSelected ? "" : reason)
                      }
                      className={`min-h-12 px-4 rounded-3xl text-sm leading-5 font-medium transition-colors cursor-pointer border ${
                        isSelected
                          ? "bg-surface-container-high border-primary-dark text-primary-dark font-semibold"
                          : "bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 1 Actions */}
            <div className="flex flex-col gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStep("confirm")}
                className="w-full min-h-12 rounded-3xl bg-error text-on-error text-base leading-6 font-semibold flex items-center justify-center gap-2 shadow-2xs hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
              >
                <span>Continue to Verification</span>
                <MaterialIcon name="arrow_forward" className="text-xl" />
              </button>
              <Link
                href="/profile"
                className="w-full min-h-12 rounded-3xl bg-surface-container-low text-on-surface text-base leading-6 font-semibold flex items-center justify-center hover:bg-surface-container transition-colors"
              >
                Keep My Account
              </Link>
            </div>
          </>
        ) : (
          /* Step 2: Password + "DELETE" Verification Form */
          <form
            onSubmit={handleConfirmDelete}
            className="rounded-2xl bg-surface-container-lowest p-5 sm:p-6 shadow-2xs border border-error/20 flex flex-col gap-5"
          >
            {/* Signed-in Identity Summary */}
            <div className="rounded-2xl bg-surface-container-low px-4 py-3.5 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary flex items-center justify-center text-base font-bold shrink-0">
                {accountInfo.name.trim().charAt(0).toUpperCase() || "B"}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-base leading-6 font-semibold text-on-surface truncate">
                  {accountInfo.name}
                </span>
                <span className="text-sm leading-5 text-on-surface-variant truncate">
                  {accountInfo.email || (accountInfo.username ? `@${accountInfo.username}` : "")}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <h2 className="text-lg leading-6 font-bold text-on-surface">
                Verify your identity
              </h2>
              <p className="text-base leading-6 text-on-surface-variant">
                Enter your current password and type{" "}
                <strong className="text-on-surface font-semibold">DELETE</strong>{" "}
                to permanently remove your account.
              </p>
            </div>

            {bannerError && <ErrorState compact message={bannerError} />}

            {/* Current Password Field */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="delete-account-password"
                className="text-base leading-6 font-semibold text-on-surface"
              >
                Current Password
              </label>
              <div
                className={`relative flex items-center rounded-2xl bg-surface-container-low border transition-colors ${
                  fieldErrors.password
                    ? "border-error"
                    : "border-surface-container-high focus-within:border-primary-dark"
                }`}
              >
                <input
                  id="delete-account-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: "" }));
                    }
                  }}
                  placeholder="Enter your password"
                  className="w-full min-h-12 px-4 pr-12 bg-transparent text-base leading-6 text-on-surface placeholder:text-outline focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-0 w-12 h-12 flex items-center justify-center text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
                >
                  <MaterialIcon
                    name={showPassword ? "visibility_off" : "visibility"}
                    className="text-xl"
                  />
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-sm leading-5 text-error font-medium">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Type DELETE Confirmation Field */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="delete-account-confirm-text"
                className="text-base leading-6 font-semibold text-on-surface"
              >
                Type DELETE to confirm
              </label>
              <div
                className={`relative flex items-center rounded-2xl bg-surface-container-low border transition-colors ${
                  fieldErrors.confirm_text
                    ? "border-error"
                    : isConfirmPhraseValid
                      ? "border-primary-dark"
                      : "border-surface-container-high focus-within:border-primary-dark"
                }`}
              >
                <input
                  id="delete-account-confirm-text"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={confirmText}
                  onChange={(e) => {
                    setConfirmText(e.target.value);
                    if (fieldErrors.confirm_text) {
                      setFieldErrors((prev) => ({ ...prev, confirm_text: "" }));
                    }
                  }}
                  placeholder="DELETE"
                  className="w-full min-h-12 px-4 pr-12 bg-transparent text-base leading-6 text-on-surface placeholder:text-outline uppercase tracking-wider focus:outline-none"
                />
                {isConfirmPhraseValid && (
                  <span className="absolute right-3.5 text-primary-dark flex items-center justify-center">
                    <MaterialIcon name="check_circle" filled className="text-xl" />
                  </span>
                )}
              </div>
              {fieldErrors.confirm_text && (
                <p className="text-sm leading-5 text-error font-medium">
                  {fieldErrors.confirm_text}
                </p>
              )}
            </div>

            {/* Final Action Buttons */}
            <div className="flex flex-col gap-3 pt-2">
              <button
                type="submit"
                disabled={!canSubmitDeletion}
                className="w-full min-h-12 rounded-3xl bg-error text-on-error text-base leading-6 font-semibold flex items-center justify-center gap-2 shadow-2xs hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <MaterialIcon
                  name={
                    deleteMutation.isPending
                      ? "progress_activity"
                      : "delete_forever"
                  }
                  className={`text-xl ${
                    deleteMutation.isPending ? "animate-spin" : ""
                  }`}
                />
                <span>
                  {deleteMutation.isPending
                    ? "Deleting your account..."
                    : "Permanently Delete Account"}
                </span>
              </button>

              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  setStep("review");
                  setBannerError(null);
                  setFieldErrors({});
                }}
                className="w-full min-h-12 rounded-3xl bg-surface-container-low text-on-surface text-base leading-6 font-semibold flex items-center justify-center hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Go Back
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
