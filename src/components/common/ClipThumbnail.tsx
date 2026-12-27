"use client";

import { useEffect, useRef, useState } from "react";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { resolveCdnMediaUrl } from "@/lib/cdnUrl";

interface ClipThumbnailProps {
  imageUrl?: string | null;
  videoUrl?: string | null;
  alt: string;
  className?: string;
  iconClassName?: string;
  eager?: boolean;
}

function appendPreviewTimestamp(url: string): string {
  if (!url) return "";
  if (url.includes("#")) return url;
  return `${url}#t=0.5`;
}

/**
 * High-performance grid thumbnail for Library, Saved, and Profile cards:
 * - Fast path (when WebP/JPEG `imageUrl` exists): renders ONLY a lazy `<img>` (zero `<video>`).
 * - Legacy fallback (when a clip has no generated thumbnail yet): uses `IntersectionObserver`
 *   so ONLY cards currently visible in the viewport mount a lightweight `preload="metadata"`
 *   video frame at `#t=0.5`, unmounting off-screen cards to keep scrolling smooth.
 */
export function ClipThumbnail({
  imageUrl,
  videoUrl,
  alt,
  className = "w-full h-full object-cover",
  iconClassName = "text-3xl",
  eager = false,
}: ClipThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isInView, setIsInView] = useState(eager);
  const [imgFailed, setImgFailed] = useState(false);

  const cleanImageUrl = (imageUrl || "").trim();
  const hasUsableImage = Boolean(cleanImageUrl) && !imgFailed;
  const resolvedVideo =
    !hasUsableImage && videoUrl
      ? appendPreviewTimestamp(resolveCdnMediaUrl(videoUrl))
      : "";

  useEffect(() => {
    if (eager || hasUsableImage || !resolvedVideo) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        setIsInView(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: "120px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, hasUsableImage, resolvedVideo]);

  if (hasUsableImage) {
    return (
      <img
        loading="lazy"
        decoding="async"
        alt={alt}
        src={cleanImageUrl}
        onError={() => setImgFailed(true)}
        className={className}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-linear-to-b from-[#163a30] via-[#0d241e] to-black flex items-center justify-center overflow-hidden"
    >
      {resolvedVideo && isInView ? (
        <video
          src={resolvedVideo}
          preload="metadata"
          muted
          playsInline
          aria-label={alt}
          className={className}
        />
      ) : (
        <MaterialIcon
          name="play_circle"
          className={`${iconClassName} text-white/75`}
        />
      )}
    </div>
  );
}
