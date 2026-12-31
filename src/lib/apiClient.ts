/**
 * Barakah Frontend -> Django Backend Axios Client & Cookie-Only Auth Session Manager.
 *
 * Route & Payload Architecture:
 * - Calls the Django backend directly:
 *   - Local dev (`NODE_ENV !== "production"`): defaults to `http://localhost:8000/api/v1`
 *   - Production (`NODE_ENV === "production"`): defaults to Railway production backend
 *   - Can always be overridden via `NEXT_PUBLIC_API_URL`.
 * - Tokens and session data are stored strictly inside First-Party/HttpOnly Cookies (never `localStorage`).
 */
import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { showErrorToast } from "./errorToast";

const DEFAULT_DEV_BACKEND_ORIGIN = "http://localhost:8000";
const DEFAULT_PROD_BACKEND_ORIGIN =
  "https://barakah-backend-production-dd0fbcfa.up.railway.app";

function normalizeBackendOrigin(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/i, "");
}

function resolveApiBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? "").trim();
  if (raw && raw.startsWith("http")) {
    return `${normalizeBackendOrigin(raw)}/api/v1`;
  }
  const defaultOrigin =
    process.env.NODE_ENV === "production"
      ? DEFAULT_PROD_BACKEND_ORIGIN
      : DEFAULT_DEV_BACKEND_ORIGIN;
  return `${defaultOrigin}/api/v1`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export const BACKEND_ORIGIN = normalizeBackendOrigin(API_BASE_URL);

/**
 * NOTE: `barakah_http_token` is the backend's HttpOnly cookie.
 * `barakah_client_token` is the client-readable cookie so `document.cookie` never collides with HttpOnly!
 */
const ACCESS_TOKEN_COOKIE = "barakah_client_token";
const LEGACY_HTTPONLY_COLLISION_COOKIE = "barakah_access_token";
const USER_META_COOKIE = "barakah_user_meta";
const GUEST_MODE_COOKIE = "barakah_guest_mode";
const COOKIE_MAX_AGE_SECONDS = 14 * 24 * 60 * 60; // 14 days

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  email: string;
  country_code: string;
  role?: "USER" | "SCHOLAR" | "MODERATOR";
  is_staff?: boolean;
  avatar_url?: string;
  bio?: string;
  badge_title?: string;
  specialty?: string;
  institution?: string;
  is_email_verified?: boolean;
  notifications_enabled?: boolean;
  onboarding_completed: boolean;
  selected_topic_slugs: string[];
  daily_watch_limit: number;
}

export interface AuthResponse {
  status: string;
  next_step: string;
  access_token?: string;
  user: AuthUser;
}

export interface BackendErrorResponse {
  status?: "error";
  code?: string;
  message?: string;
  detail?: string;
  field_errors?: Record<string, string>;
}

/**
 * Custom Error class preserving the backend's structured `code`, `statusCode`, and `fieldErrors`
 * so forms can highlight the exact input field that caused an error.
 */
export class ApiClientError extends Error {
  statusCode: number;
  code: string;
  fieldErrors: Record<string, string>;
  isRetryable: boolean;
  alreadyToasted: boolean;

  constructor(
    message: string,
    statusCode = 400,
    code = "API_ERROR",
    fieldErrors: Record<string, string> = {},
    isRetryable = false
  ) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.isRetryable = isRetryable;
    this.alreadyToasted = false;
  }
}

export function isTransientApiError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.isRetryable;
  }
  return false;
}

function setBrowserCookie(
  name: string,
  value: string,
  maxAgeSeconds: number
): void {
  if (typeof document === "undefined") return;
  const isSecure =
    typeof window !== "undefined" && window.location.protocol === "https:";
  const secureFlag = isSecure ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secureFlag}`;
}

function getBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie ? document.cookie.split("; ") : [];
  const prefix = `${name}=`;
  for (const cookie of cookies) {
    if (cookie.startsWith(prefix)) {
      return decodeURIComponent(cookie.slice(prefix.length));
    }
  }
  return null;
}

function removeBrowserCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function saveAuthSession(_token: string | null | undefined, user: AuthUser): void {
  removeBrowserCookie(GUEST_MODE_COOKIE);
  // Authentication JWTs live strictly inside the HttpOnly `barakah_http_token` cookie set by the backend.
  // Always clear legacy JS-readable token cookies so JS can never expose or send stale tokens.
  removeBrowserCookie(ACCESS_TOKEN_COOKIE);
  removeBrowserCookie(LEGACY_HTTPONLY_COLLISION_COOKIE);
  const safeUser: AuthUser = { ...user };
  if (safeUser.avatar_url && safeUser.avatar_url.startsWith("data:")) {
    delete safeUser.avatar_url;
  }
  setBrowserCookie(
    USER_META_COOKIE,
    JSON.stringify(safeUser),
    COOKIE_MAX_AGE_SECONDS
  );
}

export function enableGuestSession(): void {
  setBrowserCookie(GUEST_MODE_COOKIE, "true", 24 * 60 * 60);
}

export function isGuestSessionActive(): boolean {
  return getBrowserCookie(GUEST_MODE_COOKIE) === "true";
}

export function getCookieAccessToken(): string | null {
  // Tokens are strictly HttpOnly; remove any leftover JS-readable cookie if present.
  if (getBrowserCookie(ACCESS_TOKEN_COOKIE)) {
    removeBrowserCookie(ACCESS_TOKEN_COOKIE);
  }
  return null;
}

export function isUserAuthenticated(): boolean {
  const user = getCookieAuthUser();
  return Boolean(user && user.is_email_verified !== false);
}

export function getCookieAuthUser(): AuthUser | null {
  const raw = getBrowserCookie(USER_META_COOKIE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function updateCookieAuthUser(patch: Partial<AuthUser>): void {
  const current = getCookieAuthUser();
  if (!current) return;
  const next: AuthUser = { ...current, ...patch };
  // Never store huge base64 data URLs inside the 4KB browser cookie; keep HTTP URLs in cookie and full avatar in React Query cache
  if (next.avatar_url && next.avatar_url.startsWith("data:")) {
    delete next.avatar_url;
  }
  setBrowserCookie(
    USER_META_COOKIE,
    JSON.stringify(next),
    COOKIE_MAX_AGE_SECONDS
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("barakah-profile-updated"));
  }
}

export function clearAuthSession(): void {
  removeBrowserCookie(ACCESS_TOKEN_COOKIE);
  removeBrowserCookie(LEGACY_HTTPONLY_COLLISION_COOKIE);
  removeBrowserCookie(USER_META_COOKIE);
  removeBrowserCookie(GUEST_MODE_COOKIE);
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 35000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  if (
    typeof FormData !== "undefined" &&
    config.data instanceof FormData &&
    config.headers
  ) {
    // Let the browser set the exact multipart/form-data boundary automatically
    delete config.headers["Content-Type"];
  }
  const token = getCookieAccessToken();
  if (token && config.headers && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Converts any Axios error into a structured `ApiClientError` with accurate,
 * honest user-facing messages (offline vs timeout vs server busy vs validation).
 */
export function parseApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<BackendErrorResponse>;
    if (!axiosErr.response) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return new ApiClientError(
          "You're offline. Check your connection and try again.",
          0,
          "OFFLINE",
          {},
          true
        );
      }
      const isTimeout =
        axiosErr.code === "ECONNABORTED" ||
        axiosErr.code === "ETIMEDOUT" ||
        /timeout/i.test(axiosErr.message || "");
      if (isTimeout) {
        return new ApiClientError(
          "Request timed out — slow connection or busy server. Try again.",
          408,
          "TIMEOUT",
          {},
          true
        );
      }
      return new ApiClientError(
        "Couldn't reach the server right now. Please try again.",
        0,
        "NETWORK_ERROR",
        {},
        true
      );
    }
    const status = axiosErr.response.status;
    const data = axiosErr.response.data;
    const code = data?.code || `HTTP_${status}`;
    const rawBackendMsg =
      (typeof data?.message === "string" && data.message.trim()) ||
      (typeof data?.detail === "string" && data.detail.trim()) ||
      "";

    let message = rawBackendMsg;
    if (status === 401 && code === "AUTH_REQUIRED") {
      message = "Sign in to continue";
    } else if (!message) {
      if (status === 401) {
        message = "Sign in to continue";
      } else if (status === 403) {
        message = "You don't have permission for this action.";
      } else if (status === 404) {
        message = "That content couldn't be found.";
      } else if (status === 408) {
        message = "Request timed out. Please try again.";
      } else if (status === 413) {
        message = "File is too large. Please choose a smaller file.";
      } else if (status === 429) {
        message = "Too many requests. Wait a moment and try again.";
      } else if (status === 502 || status === 503 || status === 504) {
        message = "Server is taking a moment to respond. Please try again.";
      } else if (status >= 500) {
        message = "Server error. Please try again shortly.";
      } else {
        message = "We couldn't complete that request. Please try again.";
      }
    }

    const fieldErrors =
      data?.field_errors && typeof data.field_errors === "object"
        ? data.field_errors
        : {};
    const isRetryable =
      status === 408 || status === 502 || status === 503 || status === 504;

    return new ApiClientError(message, status, code, fieldErrors, isRetryable);
  }
  if (error instanceof Error) {
    return new ApiClientError(error.message);
  }
  return new ApiClientError(
    "An unexpected error occurred. Please try again."
  );
}

export interface ApiRequestConfig extends AxiosRequestConfig {
  /** Suppresses the automatic global error toast (used for silent background checks like `/auth/session`). */
  silentErrorToast?: boolean;
}

function buildSignInActionHref(): string {
  if (typeof window === "undefined") return "/auth?mode=login";
  const currentPath = `${window.location.pathname}${window.location.search}`;
  if (
    currentPath &&
    !currentPath.startsWith("/auth") &&
    !currentPath.startsWith("/verify-email")
  ) {
    return `/auth?mode=login&next=${encodeURIComponent(currentPath)}`;
  }
  return "/auth?mode=login";
}

export async function apiRequest<T>(
  endpoint: string,
  config: ApiRequestConfig = {}
): Promise<T> {
  const { silentErrorToast = false, ...axiosConfig } = config;
  try {
    const response = await apiClient.request<T>({
      url: endpoint,
      ...axiosConfig,
    });
    return response.data;
  } catch (error) {
    const parsed = parseApiError(error);
    if (!silentErrorToast) {
      parsed.alreadyToasted = true;
      const isAuthPrompt =
        parsed.statusCode === 401 &&
        (parsed.code === "AUTH_REQUIRED" || parsed.code === "HTTP_401");
      showErrorToast(
        isAuthPrompt ? "Sign in to continue" : parsed.message,
        isAuthPrompt
          ? {
              action: { label: "Sign in", href: buildSignInActionHref() },
            }
          : undefined
      );
    }
    throw parsed;
  }
}
