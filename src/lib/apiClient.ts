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

  constructor(
    message: string,
    statusCode = 400,
    code = "API_ERROR",
    fieldErrors: Record<string, string> = {}
  ) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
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
  timeout: 15000,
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
 * Converts any Axios error into a structured `ApiClientError` with `message`, `code`, and `fieldErrors`.
 */
export function parseApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<BackendErrorResponse>;
    if (!axiosErr.response) {
      return new ApiClientError(
        "Unable to connect right now. Please check your internet connection and try again.",
        0,
        "NETWORK_ERROR"
      );
    }
    const status = axiosErr.response.status;
    const data = axiosErr.response.data;
    const message =
      (typeof data?.message === "string" && data.message) ||
      (typeof data?.detail === "string" && data.detail) ||
      (status >= 500
        ? "Something went wrong on our end. Please try again shortly."
        : "We couldn't complete that request. Please try again.");
    const code = data?.code || `HTTP_${status}`;
    const fieldErrors =
      data?.field_errors && typeof data.field_errors === "object"
        ? data.field_errors
        : {};

    return new ApiClientError(message, status, code, fieldErrors);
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
      showErrorToast(parsed.message);
    }
    throw parsed;
  }
}
