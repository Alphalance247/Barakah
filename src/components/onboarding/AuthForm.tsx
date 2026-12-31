"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ErrorState } from "@/components/common/UIStates";
import {
  apiRequest,
  ApiClientError,
  clearAuthSession,
  enableGuestSession,
  isUserAuthenticated,
  saveAuthSession,
  type AuthResponse,
  type AuthUser,
} from "@/lib/apiClient";
import {
  fetchCountriesList,
  FALLBACK_COUNTRIES,
} from "@/lib/countriesApi";
import { showErrorToast } from "@/lib/errorToast";
import { startGoogleOAuthFlow } from "@/lib/googleAuth";

interface AuthFormProps {
  initialMode?: "signup" | "login";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Prevents open redirects via `?next=` by allowing ONLY relative internal paths
 * starting with a single `/` (rejecting `//evil.com`, `/\evil.com`, and external URLs).
 */
function sanitizeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/^\/[^/]*:/.test(trimmed)) return null;
  return trimmed;
}

function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Full name is required.";
  if (trimmed.length < 2) return "Full name must be at least 2 characters.";
  if (!/[a-zA-Z\u0600-\u06FF]/.test(trimmed)) {
    return "Full name must include letters.";
  }
  return null;
}

function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return "Email address is required.";
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Please enter a valid email address (e.g. yusuf@example.com).";
  }
  return null;
}

function validatePassword(password: string, isSignup: boolean): string | null {
  if (!password) return "Password is required.";
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (
    isSignup &&
    (!/[a-zA-Z]/.test(password) || !/[0-9!@#$%^&*._-]/.test(password))
  ) {
    return "Include at least one letter and one number or symbol.";
  }
  return null;
}

export function AuthForm({ initialMode = "signup" }: AuthFormProps) {
  const router = useRouter();
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isGoogleRedirecting, setIsGoogleRedirecting] = useState(false);

  const handleContinueWithGoogle = async () => {
    if (isGoogleRedirecting) return;
    setIsGoogleRedirecting(true);
    try {
      const rawNext =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      await startGoogleOAuthFlow({ nextPath: rawNext });
    } catch (err) {
      setIsGoogleRedirecting(false);
      showErrorToast(
        err instanceof Error
          ? err.message
          : "Could not start Google sign-in right now."
      );
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function redirectIfAlreadySignedIn() {
      try {
        const res = await apiRequest<{
          authenticated: boolean;
          user: AuthUser | null;
        }>("/auth/session", {
          method: "GET",
          timeout: 5000,
          silentErrorToast: true,
        });

        if (!isMounted) return;

        if (res.authenticated && res.user && res.user.is_email_verified !== false) {
          saveAuthSession(null, res.user);
          const rawNext =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("next")
              : null;
          const safeNext = sanitizeNextPath(rawNext);
          router.replace(
            safeNext && safeNext !== "/onboarding" ? safeNext : "/feed",
          );
          return;
        }

        if (!res.authenticated && isUserAuthenticated()) {
          clearAuthSession();
        }
      } catch {
        // Offline / server unreachable: allow the auth form to render
      }

      if (isMounted) {
        setIsCheckingSession(false);
      }
    }

    redirectIfAlreadySignedIn();

    return () => {
      isMounted = false;
    };
  }, [router]);

  const [isSignup, setIsSignup] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mode") === "login") return false;
      if (params.get("mode") === "signup") return true;
    }
    return initialMode === "signup";
  });

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("NG");
  const [showPassword, setShowPassword] = useState(false);

  // Fetch all world countries from REST Countries API via TanStack Query + Axios
  const countriesQuery = useQuery({
    queryKey: ["rest-countries-list"],
    queryFn: fetchCountriesList,
    initialData: FALLBACK_COUNTRIES,
    staleTime: 24 * 60 * 60 * 1000, // Cache for 24 hours
  });

  const countriesList = countriesQuery.data ?? FALLBACK_COUNTRIES;

  // Track which fields the user has interacted with so we don't show red errors before they type
  const [touched, setTouched] = useState<{
    fullName?: boolean;
    email?: boolean;
    password?: boolean;
  }>({});
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Record<string, string>
  >({});

  // Real-time client-side field validation
  const clientErrors = useMemo(() => {
    const errors: {
      fullName?: string | null;
      email?: string | null;
      password?: string | null;
      country?: string | null;
    } = {};

    if (isSignup) {
      errors.fullName = validateFullName(fullName);
      if (!country || country.trim().length < 2) {
        errors.country = "Please select a valid country or region.";
      }
    }
    errors.email = validateEmail(email);
    errors.password = validatePassword(password, isSignup);

    return errors;
  }, [fullName, email, password, country, isSignup]);

  const isFormValid = useMemo(() => {
    if (isSignup && (clientErrors.fullName || clientErrors.country)) {
      return false;
    }
    return !clientErrors.email && !clientErrors.password;
  }, [isSignup, clientErrors]);

  const authMutation = useMutation({
    mutationFn: async () => {
      const endpoint = isSignup ? "/auth/signup" : "/auth/login";
      const payload = isSignup
        ? {
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            password,
            country,
          }
        : {
            email: email.trim().toLowerCase(),
            password,
          };

      return apiRequest<AuthResponse>(endpoint, {
        method: "POST",
        data: payload,
      });
    },
    onSuccess: (res) => {
      saveAuthSession(res.access_token ?? null, res.user);
      const rawNext =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const safeNextQuery = sanitizeNextPath(rawNext);
      const mustVerifyEmail = res.user?.is_email_verified === false;
      const baseNextStep = mustVerifyEmail
        ? res.next_step ||
          `/verify-email?email=${encodeURIComponent(res.user.email)}`
        : (!isSignup && safeNextQuery && safeNextQuery !== "/onboarding"
            ? safeNextQuery
            : null) ||
          (res.next_step && res.next_step !== "/onboarding"
            ? res.next_step
            : null) ||
          (isSignup ? "/verify-email" : "/feed");
      router.push(baseNextStep);
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.fieldErrors) {
        setServerFieldErrors(err.fieldErrors);
      }
    },
  });

  const handleModeSwitch = (signupMode: boolean) => {
    setIsSignup(signupMode);
    setTouched({});
    setServerFieldErrors({});
    authMutation.reset();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ fullName: true, email: true, password: true });
    setServerFieldErrors({});
    authMutation.reset();

    // Block submission completely if frontend validation fails—never hit the server with invalid input
    if (!isFormValid) {
      return;
    }

    authMutation.mutate();
  };

  const isLoading = authMutation.isPending;
  const fullNameError =
    serverFieldErrors.full_name ||
    (touched.fullName ? clientErrors.fullName : null);
  const emailError =
    serverFieldErrors.email || (touched.email ? clientErrors.email : null);
  const passwordError =
    serverFieldErrors.password ||
    (touched.password ? clientErrors.password : null);

  const bannerErrorMsg =
    authMutation.error instanceof Error ? authMutation.error.message : null;
  const isEmailAlreadyExistsError =
    isSignup &&
    authMutation.error instanceof ApiClientError &&
    authMutation.error.code === "EMAIL_ALREADY_EXISTS";

  if (isCheckingSession) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center w-full min-h-screen bg-surface text-on-surface px-5">
        <p className="text-base leading-6 font-medium text-on-surface-variant">
          Checking your session...
        </p>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col relative w-full min-h-screen bg-surface text-on-surface">
      <div className="flex flex-col w-full max-w-107.5 mx-auto px-4 pb-8">
        {/* Top Bar */}
        <header className="flex items-center justify-between py-2">
          <Link
            href="/welcome"
            aria-label="Go back"
            className="w-12 h-12 rounded-full bg-surface-container-lowest shadow-2xs flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors"
          >
            <MaterialIcon name="arrow_back" className="text-xl" />
          </Link>
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-1.5 rounded-full bg-primary-container transition-all" />
              <span className="w-1.5 h-1.5 rounded-full bg-surface-container-highest" />
              <span className="w-1.5 h-1.5 rounded-full bg-surface-container-highest" />
            </div>
            <span className="text-xs leading-4 font-medium text-on-surface-variant">
              Step 1 of 3
            </span>
          </div>
          <div className="w-12 h-12" />
        </header>

        {/* Header & Emblem */}
        <div className="flex flex-col items-center text-center mt-4 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-primary-container flex items-center justify-center shadow-md mb-4 relative overflow-hidden">
            <svg
              className="w-7 h-7 text-secondary-container"
              fill="none"
              viewBox="0 0 32 32"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M16 3L19.5 12.5L29 16L19.5 19.5L16 29L12.5 19.5L3 16L12.5 12.5L16 3Z"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth="1.75"
              />
              <circle cx="16" cy="16" fill="currentColor" r="3" />
            </svg>
          </div>
          <h1 className="text-[26px] leading-8.5 font-bold tracking-[-0.01em] text-primary-dark mb-1">
            Begin your sanctuary
          </h1>
          <p className="text-sm leading-5 text-on-surface-variant max-w-xs">
            Sign up or log in to save clips, build collections, and track your
            daily 30-clip mindful feed.
          </p>
        </div>

        {/* One-Tap Continue with Google CTA */}
        <button
          type="button"
          disabled={isGoogleRedirecting}
          onClick={() => {
            void handleContinueWithGoogle();
          }}
          className="w-full min-h-12 mb-4 flex items-center justify-center gap-3 py-3 px-6 rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant/60 shadow-2xs hover:bg-surface-container transition-all duration-200 active:scale-[0.98] cursor-pointer disabled:opacity-70"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              fill="#EA4335"
            />
          </svg>
          <span className="text-sm leading-5 font-semibold">
            {isGoogleRedirecting
              ? "Connecting to Google..."
              : "Continue with Google"}
          </span>
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="h-px flex-1 bg-outline-variant/50" />
          <span className="text-xs leading-4 font-medium text-on-surface-variant">
            or continue with email
          </span>
          <div className="h-px flex-1 bg-outline-variant/50" />
        </div>

        {/* Segmented Toggle */}
        <div className="bg-surface-container p-1 rounded-full flex items-center mb-6 shadow-2xs">
          <button
            onClick={() => handleModeSwitch(true)}
            className={`flex-1 py-2.5 rounded-full text-sm leading-5 font-semibold transition-all cursor-pointer ${
              isSignup
                ? "bg-primary-container text-on-primary shadow-2xs"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            type="button"
          >
            Sign Up
          </button>
          <button
            onClick={() => handleModeSwitch(false)}
            className={`flex-1 py-2.5 rounded-full text-sm leading-5 font-semibold transition-all cursor-pointer ${
              !isSignup
                ? "bg-primary-container text-on-primary shadow-2xs"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            type="button"
          >
            Log In
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {bannerErrorMsg && (
            <ErrorState
              compact
              message={bannerErrorMsg}
              onRetry={() => {
                setServerFieldErrors({});
                authMutation.reset();
              }}
              retryLabel="Dismiss"
            />
          )}

          {/* Full Name Field (Sign Up only) */}
          {isSignup && (
            <div className="flex flex-col gap-1.5 transition-all">
              <label
                className="text-xs leading-4 font-medium text-on-surface-variant px-1"
                htmlFor="fullname"
              >
                Full Name
              </label>
              <div
                className={`relative flex items-center bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5 transition-all ${
                  fullNameError
                    ? "ring-1 ring-error"
                    : touched.fullName && !clientErrors.fullName
                      ? "ring-1 ring-primary-container/50"
                      : ""
                }`}
              >
                <MaterialIcon
                  name="person"
                  className="text-outline text-xl mr-3"
                />
                <input
                  id="fullname"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (serverFieldErrors.full_name) {
                      setServerFieldErrors((prev) => ({
                        ...prev,
                        full_name: "",
                      }));
                    }
                  }}
                  onBlur={() =>
                    setTouched((prev) => ({ ...prev, fullName: true }))
                  }
                  className="w-full bg-transparent text-sm leading-5 text-on-surface placeholder:text-outline/70 focus:outline-none"
                  placeholder="Yusuf Ahmad"
                  type="text"
                  autoComplete="name"
                />
                {touched.fullName && !clientErrors.fullName && (
                  <MaterialIcon
                    name="check_circle"
                    filled
                    className="text-primary-container text-base ml-2"
                  />
                )}
              </div>
              {fullNameError && (
                <p className="text-[11px] leading-3.5 text-error font-medium px-1">
                  {fullNameError}
                </p>
              )}
            </div>
          )}

          {/* Email Address Field */}
          <div className="flex flex-col gap-1.5">
            <label
              className="text-xs leading-4 font-medium text-on-surface-variant px-1"
              htmlFor="email"
            >
              Email Address
            </label>
            <div
              className={`relative flex items-center bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5 transition-all ${
                emailError
                  ? "ring-1 ring-error"
                  : touched.email && !clientErrors.email
                    ? "ring-1 ring-primary-container/50"
                    : ""
              }`}
            >
              <MaterialIcon name="mail" className="text-outline text-xl mr-3" />
              <input
                id="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (serverFieldErrors.email) {
                    setServerFieldErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                className="w-full bg-transparent text-sm leading-5 text-on-surface placeholder:text-outline/70 focus:outline-none"
                placeholder="yusuf@example.com"
                type="email"
                autoComplete="email"
              />
              {touched.email && !clientErrors.email && !serverFieldErrors.email && (
                <MaterialIcon
                  name="check_circle"
                  filled
                  className="text-primary-container text-base ml-2"
                />
              )}
            </div>
            {emailError && (
              <p className="text-[11px] leading-3.5 text-error font-medium px-1">
                {emailError}
              </p>
            )}
            {isEmailAlreadyExistsError && (
              <button
                type="button"
                onClick={() => handleModeSwitch(false)}
                className="mt-1 min-h-12 px-4 rounded-3xl bg-surface-container text-primary-dark text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span>Log in with this email instead</span>
                <MaterialIcon name="arrow_forward" className="text-base" />
              </button>
            )}
          </div>

          {/* Password Field */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-1">
              <label
                className="text-xs leading-4 font-medium text-on-surface-variant"
                htmlFor="password"
              >
                Password
              </label>
              {!isSignup && (
                <Link
                  href="/forgot-password"
                  className="text-xs leading-4 font-semibold text-primary-container hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <div
              className={`relative flex items-center bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5 transition-all ${
                passwordError
                  ? "ring-1 ring-error"
                  : touched.password && !clientErrors.password
                    ? "ring-1 ring-primary-container/50"
                    : ""
              }`}
            >
              <MaterialIcon name="lock" className="text-outline text-xl mr-3" />
              <input
                id="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (serverFieldErrors.password) {
                    setServerFieldErrors((prev) => ({
                      ...prev,
                      password: "",
                    }));
                  }
                }}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, password: true }))
                }
                className="w-full bg-transparent text-sm leading-5 text-on-surface placeholder:text-outline/70 focus:outline-none pr-8"
                placeholder={
                  isSignup
                    ? "Min. 8 chars with letter & number"
                    : "Enter your password"
                }
                type={showPassword ? "text" : "password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
              />
              <button
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-outline hover:text-on-surface transition-colors flex items-center justify-center cursor-pointer"
                type="button"
              >
                <MaterialIcon
                  name={showPassword ? "visibility" : "visibility_off"}
                  className="text-xl"
                />
              </button>
            </div>
            {passwordError ? (
              <p className="text-[11px] leading-3.5 text-error font-medium px-1">
                {passwordError}
              </p>
            ) : (
              isSignup && (
                <p className="text-[11px] leading-3.5 text-on-surface-variant px-1">
                  Use 8+ characters with at least one letter and one number.
                </p>
              )
            )}
          </div>

          {/* Country / Region Field from Stitch Sign Up Screen (Sign Up only) */}
          {isSignup && (
            <div
              className="flex flex-col gap-4 transition-all"
              id="signup-demographics"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  className="text-xs leading-4 font-medium text-on-surface-variant px-1"
                  htmlFor="country"
                >
                  Country / Region
                </label>
                <div className="relative flex items-center bg-surface-container-lowest rounded-2xl shadow-2xs px-4 py-3.5">
                  <MaterialIcon
                    name="public"
                    className="text-outline text-xl mr-3"
                  />
                  <select
                    id="country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full bg-transparent text-sm leading-5 text-on-surface focus:outline-none appearance-none cursor-pointer pr-6"
                  >
                    {countriesList.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.name} {item.flag}
                      </option>
                    ))}
                  </select>
                  <MaterialIcon
                    name="expand_more"
                    className="text-outline text-xl absolute right-4 pointer-events-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Primary CTA — Disabled until all required inputs pass client-side validation */}
          <button
            disabled={!isFormValid || isLoading}
            className="w-full mt-2 py-3.5 px-6 rounded-full bg-primary-container text-on-primary text-sm leading-5 font-semibold shadow-md hover:bg-primary-dark active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            type="submit"
          >
            <span>
              {isLoading
                ? isSignup
                  ? "Creating Sanctuary Account..."
                  : "Signing In..."
                : "Continue"}
            </span>
            <MaterialIcon
              name={isLoading ? "progress_activity" : "arrow_forward"}
              className={`text-lg ${isLoading ? "animate-spin" : ""}`}
            />
          </button>
        </form>

        {/* Bottom Reassurance, Guest CTA, Legal & Switch Link */}
        <div className="flex flex-col items-center text-center mt-6 gap-3">
          <button
            type="button"
            onClick={() => {
              enableGuestSession();
              router.push("/feed");
            }}
            className="w-full min-h-12 px-5 rounded-full bg-primary-fixed/35 border border-primary-container/40 text-primary-dark hover:bg-primary-fixed/55 text-sm leading-5 font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MaterialIcon name="explore" className="text-lg" />
            <span>Explore as Guest</span>
          </button>
          <div className="flex items-center gap-1.5 text-on-surface-variant">
            <MaterialIcon
              name="verified_user"
              className="text-base text-primary-container"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
            <p className="text-[11px] leading-3.5 font-medium">
              No spam, no streaks, no guilt. Your data stays private.
            </p>
          </div>
          <p className="text-[13px] leading-4.5 text-on-surface-variant">
            <span>
              {isSignup ? "Already have an account?" : "New to Verinoor?"}
            </span>
            <button
              onClick={() => handleModeSwitch(!isSignup)}
              className="text-sm leading-5 font-semibold text-primary-container ml-1 hover:underline cursor-pointer"
              type="button"
            >
              {isSignup ? "Log in" : "Sign up"}
            </button>
          </p>
          <p className="text-[11px] leading-4 text-outline max-w-xs">
            By continuing you agree to our{" "}
            <Link
              href="/terms"
              className="underline underline-offset-2 text-on-surface-variant hover:text-primary-dark transition-colors"
            >
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy-policy"
              className="underline underline-offset-2 text-on-surface-variant hover:text-primary-dark transition-colors"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
