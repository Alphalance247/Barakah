"use client";

import { apiRequest } from "@/lib/apiClient";

const GOOGLE_TX_STORAGE_KEY = "barakah_google_oauth_tx";
const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

export interface GoogleOAuthTransaction {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  nextPath: string | null;
  createdAt: number;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function generateRandomUrlSafeString(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function computePkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function sanitizeInternalNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/^\/[^/]*:/.test(trimmed)) return null;
  return trimmed;
}

async function resolveGoogleClientId(): Promise<string> {
  const envClientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
  if (envClientId) return envClientId;

  try {
    const cfg = await apiRequest<{ enabled: boolean; client_id: string }>(
      "/auth/google/config",
      {
        method: "GET",
        timeout: 20000,
        silentErrorToast: true,
      }
    );
    if (cfg.enabled && cfg.client_id) {
      return cfg.client_id.trim();
    }
  } catch {
    // Handled cleanly below
  }
  return "";
}

/**
 * Starts the standard Google OAuth 2.0 Authorization Code + PKCE redirect flow.
 * Works reliably on local (`http://localhost:3000`), dev/prod (`https://barakah-i.vercel.app`),
 * desktop browsers, mobile browsers, and installed Android/iOS PWAs (no popups).
 */
export async function startGoogleOAuthFlow(options?: {
  nextPath?: string | null;
}): Promise<void> {
  if (typeof window === "undefined") return;

  const clientId = await resolveGoogleClientId();
  if (!clientId) {
    throw new Error(
      "Continue with Google is not configured yet. Please add GOOGLE_OAUTH_CLIENT_ID on the backend (or NEXT_PUBLIC_GOOGLE_CLIENT_ID on the frontend)."
    );
  }

  const state = generateRandomUrlSafeString(24);
  const codeVerifier = generateRandomUrlSafeString(48); // 64 url-safe chars (>= 43 required by PKCE)
  const codeChallenge = await computePkceChallenge(codeVerifier);
  const redirectUri = `${window.location.origin}/auth/google/callback`;

  const tx: GoogleOAuthTransaction = {
    state,
    codeVerifier,
    redirectUri,
    nextPath: sanitizeInternalNextPath(options?.nextPath ?? null),
    createdAt: Date.now(),
  };

  try {
    window.sessionStorage.setItem(GOOGLE_TX_STORAGE_KEY, JSON.stringify(tx));
  } catch {
    throw new Error(
      "Browser storage is blocked. Please enable cookies/storage or sign in with email."
    );
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  window.location.assign(`${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`);
}

export function consumeGoogleOAuthTransaction(): GoogleOAuthTransaction | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(GOOGLE_TX_STORAGE_KEY);
    window.sessionStorage.removeItem(GOOGLE_TX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleOAuthTransaction;
    if (
      !parsed ||
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.redirectUri !== "string"
    ) {
      return null;
    }
    // Reject stale OAuth transactions older than 15 minutes
    if (Date.now() - Number(parsed.createdAt || 0) > 15 * 60 * 1000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
