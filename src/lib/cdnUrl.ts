/**
 * Barakah CDN Video & Backend Byte-Range Media Resolver.
 *
 * - Never falls back to hardcoded local Next.js `/videos/feed1.mp4` seed assets.
 * - Rewrites relative paths through `NEXT_PUBLIC_CDN_URL` when configured, or
 *   routes `/media/videos/...` / `/videos/...` to Django's HTTP 206 Partial Content
 *   streaming endpoint (`/api/v1/feed/stream/{filename}`).
 */
import { API_BASE_URL } from "./apiClient";

const DEFAULT_PROD_CDN_URL = "https://d3qryaehitae4n.cloudfront.net";

export const CDN_BASE_URL = (
  process.env.NEXT_PUBLIC_CDN_URL ||
  (process.env.NODE_ENV === "production" ? DEFAULT_PROD_CDN_URL : "")
).replace(/\/+$/, "");

export function resolveCdnMediaUrl(pathOrUrl: string): string {
  const clean = (pathOrUrl || "").trim();
  if (!clean) return "";
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("blob:") ||
    clean.startsWith("data:")
  ) {
    return clean;
  }
  const normalizedPath = clean.startsWith("/") ? clean : `/${clean}`;
  if (CDN_BASE_URL) {
    return `${CDN_BASE_URL}${normalizedPath}`;
  }
  const filename = normalizedPath.split("/").pop();
  if (filename && /\.(mp4|webm|mov)$/i.test(filename)) {
    return `${API_BASE_URL.replace(/\/+$/, "")}/feed/stream/${filename}`;
  }
  return normalizedPath;
}
