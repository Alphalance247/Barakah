"use client";

/**
 * Network-Aware Lookahead Video & Poster Prefetcher (Instagram Reels / YouTube Shorts pattern).
 * - Adapts prefetch depth automatically to `navigator.connection` (Wi-Fi/4G vs 3G/Save-Data).
 * - For HLS streams (`.m3u8`): warms `master.m3u8`, first 480p variant playlist, and first 2-second TS segment
 *   into browser HTTP cache so swiping to the next Reel paints frame 1 in < 200ms.
 * - For legacy progressive MP4s: warms the first 384 KB via HTTP Range request so the `moov` atom +
 *   initial GOP are ready before the user finishes swiping.
 * - Cancels stale in-flight prefetches immediately via `AbortController` when the user swipes rapidly.
 */

export interface PrefetchableClip {
  id: string;
  media_type?: "VIDEO" | "IMAGE";
  media_urls?: string[];
  hls_url?: string;
  cdn_video_src?: string;
  video_src?: string;
  poster_url?: string;
}

interface NetworkInfoLike {
  effectiveType?: string;
  saveData?: boolean;
}

const warmedUrls = new Set<string>();
const MAX_WARMED_CACHE = 80;
let activeController: AbortController | null = null;

function rememberWarmed(url: string) {
  if (warmedUrls.size >= MAX_WARMED_CACHE) {
    const oldest = warmedUrls.values().next().value;
    if (oldest) warmedUrls.delete(oldest);
  }
  warmedUrls.add(url);
}

function getNetworkProfile(): {
  isConstrained: boolean;
  lookaheadCount: number;
} {
  if (typeof navigator === "undefined") {
    return { isConstrained: false, lookaheadCount: 1 };
  }
  const conn = (navigator as Navigator & { connection?: NetworkInfoLike })
    .connection;
  if (!conn) return { isConstrained: false, lookaheadCount: 2 };
  if (conn.saveData) return { isConstrained: true, lookaheadCount: 1 };
  const eff = (conn.effectiveType || "").toLowerCase();
  if (eff === "slow-2g" || eff === "2g" || eff === "3g") {
    return { isConstrained: true, lookaheadCount: 1 };
  }
  return { isConstrained: false, lookaheadCount: 2 };
}

export function isConstrainedNetwork(): boolean {
  return getNetworkProfile().isConstrained;
}

function warmPosterImage(url?: string) {
  if (!url || warmedUrls.has(url) || typeof Image === "undefined") return;
  rememberWarmed(url);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
}

function resolveRelativeUrl(baseUrl: string, relativePath: string): string {
  try {
    return new URL(relativePath, baseUrl).toString();
  } catch {
    return relativePath;
  }
}

async function warmHlsFirstSegment(
  masterUrl: string,
  signal: AbortSignal
): Promise<void> {
  if (!masterUrl || warmedUrls.has(masterUrl)) return;
  rememberWarmed(masterUrl);
  try {
    const masterRes = await fetch(masterUrl, { signal, mode: "cors" });
    if (!masterRes.ok) return;
    const masterText = await masterRes.text();
    const variantLine = masterText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith("#"));
    if (!variantLine) return;

    const variantUrl = resolveRelativeUrl(masterUrl, variantLine);
    if (warmedUrls.has(variantUrl)) return;
    rememberWarmed(variantUrl);

    const varRes = await fetch(variantUrl, { signal, mode: "cors" });
    if (!varRes.ok) return;
    const varText = await varRes.text();
    const firstSegLine = varText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith("#"));
    if (!firstSegLine) return;

    const firstSegUrl = resolveRelativeUrl(variantUrl, firstSegLine);
    if (warmedUrls.has(firstSegUrl)) return;
    rememberWarmed(firstSegUrl);
    await fetch(firstSegUrl, { signal, mode: "cors" });
  } catch {
    // Aborted on swipe or CORS/offline — safe no-op
  }
}

async function warmMp4InitialChunk(
  videoUrl: string,
  signal: AbortSignal
): Promise<void> {
  if (!videoUrl || warmedUrls.has(videoUrl)) return;
  rememberWarmed(videoUrl);
  try {
    await fetch(videoUrl, {
      signal,
      headers: { Range: "bytes=0-393215" }, // First 384 KB (moov + initial GOP)
    });
  } catch {
    // Aborted on swipe or offline — safe no-op
  }
}

/**
 * Cancels any stale background prefetches and warms posters + first video chunks
 * for the upcoming 1–2 clips after `activeIndex`.
 */
export function prefetchUpcomingClips(
  clips: PrefetchableClip[],
  activeIndex: number,
  resolveUrl: (raw: string) => string
): void {
  if (typeof window === "undefined") return;
  if (activeController) {
    activeController.abort();
  }
  const controller = new AbortController();
  activeController = controller;

  const { isConstrained, lookaheadCount } = getNetworkProfile();

  for (let offset = 1; offset <= lookaheadCount; offset++) {
    const upcoming = clips[activeIndex + offset];
    if (!upcoming) break;

    // Always warm lightweight poster / carousel images first
    warmPosterImage(upcoming.poster_url ? resolveUrl(upcoming.poster_url) : undefined);
    if (upcoming.media_type === "IMAGE") {
      if (Array.isArray(upcoming.media_urls)) {
        for (const imgUrl of upcoming.media_urls.slice(0, 3)) {
          warmPosterImage(resolveUrl(imgUrl));
        }
      }
      continue;
    }

    // On constrained 3G/Save-Data, only warm poster + next 1 clip's HLS manifest
    if (isConstrained && offset > 1) continue;

    const hlsRaw = (upcoming.hls_url || "").trim();
    if (hlsRaw) {
      void warmHlsFirstSegment(resolveUrl(hlsRaw), controller.signal);
    } else if (!isConstrained && offset === 1) {
      const mp4Raw = (upcoming.cdn_video_src || upcoming.video_src || "").trim();
      if (mp4Raw) {
        void warmMp4InitialChunk(resolveUrl(mp4Raw), controller.signal);
      }
    }
  }
}
