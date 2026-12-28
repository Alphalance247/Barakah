import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchClipSharePreview } from "@/lib/shareMetadata";

export const runtime = "nodejs";

const WIDTH = 1200;
const HEIGHT = 630;

async function loadLogoDataUri(): Promise<string | null> {
  try {
    const filePath = path.join(
      process.cwd(),
      "public",
      "icons",
      "icon-512.png"
    );
    const buf = await readFile(filePath);
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

async function fetchSupportedImageDataUri(
  url: string
): Promise<string | null> {
  const clean = (url || "").trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return null;

  try {
    const res = await fetch(clean, {
      signal: AbortSignal.timeout(4500),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;

    const ct = (res.headers.get("content-type") || "").toLowerCase();
    let mime = "";
    if (ct.includes("image/jpeg") || ct.includes("image/jpg")) {
      mime = "image/jpeg";
    } else if (ct.includes("image/png")) {
      mime = "image/png";
    } else if (ct.includes("image/gif")) {
      mime = "image/gif";
    } else {
      return null;
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > 4_500_000) {
      return null;
    }
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    return `data:${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

function clampText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const [clip, logoSrc] = await Promise.all([
    fetchClipSharePreview(id),
    loadLogoDataUri(),
  ]);

  const rawPoster = clip ? clip.image_src || clip.poster_url || "" : "";
  const posterDataUri = rawPoster
    ? await fetchSupportedImageDataUri(rawPoster)
    : null;

  const title = clip
    ? clampText(clip.title || "Beneficial Islamic Reflection", 84)
    : "Verified Islamic Reflection";
  const caption = clip
    ? clampText(
        clip.caption && clip.caption.toLowerCase() !== clip.title.toLowerCase()
          ? clip.caption
          : "A calm, verified Islamic reminder shared from Barakah Sanctuary.",
        135
      )
    : "Verified Islamic reminders and lectures, nothing else. Watch on Barakah.";
  const topic = clip?.topic_label || "Islamic Reflection";
  const scholar = clip?.scholar || "Barakah Sanctuary";
  const durationLabel =
    clip?.media_type === "VIDEO" ? clip.duration_label || "1:00" : "Photo";
  const isVideo = !clip || clip.media_type === "VIDEO";

  // Primary layout: Full-bleed showcase of the actual Reel frame / Photo (Instagram/WhatsApp style)
  if (posterDataUri) {
    const mediaImage = new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#071C17",
            overflow: "hidden",
            fontFamily:
              "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          }}
        >
          {/* Ambient full-bleed background frame (fills side margins for portrait 9:16 reels) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={posterDataUri}
            alt=""
            width={WIDTH}
            height={HEIGHT}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.34,
              transform: "scale(1.08)",
            }}
          />

          {/* Soft dark emerald radial/linear vignette so the main frame pops crisply */}
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              background:
                "linear-gradient(180deg, rgba(7,28,23,0.42) 0%, rgba(7,28,23,0.22) 50%, rgba(7,28,23,0.72) 100%)",
              display: "flex",
            }}
          />

          {/* Main uncropped Reel frame or Photo centered cleanly */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={posterDataUri}
            alt={title}
            width={WIDTH}
            height={HEIGHT}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />

          {/* Subtle bottom gradient for badge legibility */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: "160px",
              background:
                "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.68) 100%)",
              display: "flex",
            }}
          />

          {/* Top-Right Compact Barakah Brand Badge */}
          <div
            style={{
              position: "absolute",
              top: "26px",
              right: "28px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 16px 8px 10px",
              borderRadius: "999px",
              background: "rgba(10, 32, 27, 0.78)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
            }}
          >
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt="Barakah"
                width={32}
                height={32}
                style={{ borderRadius: "8px" }}
              />
            )}
            <span
              style={{
                fontSize: "20px",
                fontWeight: 700,
                color: "#FAF6EC",
                letterSpacing: "-0.01em",
              }}
            >
              Barakah
            </span>
          </div>

          {/* Centered Translucent Play Circle (for Video Reels only) */}
          {isVideo && (
            <div
              style={{
                position: "absolute",
                width: "110px",
                height: "110px",
                borderRadius: "999px",
                background: "rgba(12, 21, 18, 0.56)",
                border: "3px solid rgba(255, 255, 255, 0.85)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "44px",
                paddingLeft: "8px",
                boxShadow: "0 12px 32px rgba(0,0,0,0.4)",
              }}
            >
              ▶
            </div>
          )}

          {/* Bottom-Left Duration + Topic Pills (like Instagram/WhatsApp reel preview) */}
          <div
            style={{
              position: "absolute",
              bottom: "26px",
              left: "28px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "9px 16px",
                borderRadius: "14px",
                background: "rgba(10, 22, 19, 0.82)",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                color: "#FFFFFF",
                fontSize: "22px",
                fontWeight: 700,
              }}
            >
              <span style={{ color: "#E2BE62" }}>{isVideo ? "▶" : "▣"}</span>
              <span>{durationLabel}</span>
            </div>

            {topic && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "9px 18px",
                  borderRadius: "14px",
                  background: "rgba(15, 92, 77, 0.86)",
                  border: "1px solid rgba(171, 240, 220, 0.35)",
                  color: "#FAF6EC",
                  fontSize: "20px",
                  fontWeight: 600,
                }}
              >
                {clampText(topic, 28)}
              </div>
            )}
          </div>
        </div>
      ),
      {
        width: WIDTH,
        height: HEIGHT,
      }
    );

    mediaImage.headers.set(
      "Cache-Control",
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
    );
    return mediaImage;
  }

  // Fallback layout: Branded reflection card only if no frame/image is reachable
  const fallbackImage = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 64px",
          background:
            "linear-gradient(135deg, #07221C 0%, #0F5C4D 56%, #0A3C32 100%)",
          color: "#FAF6EC",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "8px",
            background: "linear-gradient(90deg, #D4A843 0%, #4FB596 100%)",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt="Barakah"
                width={56}
                height={56}
                style={{ borderRadius: "14px" }}
              />
            )}
            <span style={{ fontSize: "32px", fontWeight: 700, color: "#FAF6EC" }}>
              Barakah
            </span>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(250, 246, 236, 0.14)",
              border: "1px solid rgba(171, 240, 220, 0.32)",
              color: "#ABF0DC",
              fontSize: "20px",
              fontWeight: 600,
            }}
          >
            {clampText(topic, 26)}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "52px",
              fontWeight: 700,
              lineHeight: 1.14,
              color: "#FFFFFF",
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: "26px", lineHeight: 1.4, color: "#D3EBE2" }}>
            {caption}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.18)",
            paddingTop: "22px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "24px", fontWeight: 700, color: "#FFFFFF" }}>
              {clampText(scholar, 36)}
            </span>
            <span
              style={{
                width: "24px",
                height: "24px",
                borderRadius: "999px",
                background: "#E2BE62",
                color: "#14211C",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "15px",
                fontWeight: 700,
              }}
            >
              ✓
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#E2BE62",
              color: "#14211C",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            <span>{isVideo ? `▶ ${durationLabel}` : "View on Barakah"}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
    }
  );

  fallbackImage.headers.set(
    "Cache-Control",
    "public, max-age=300, s-maxage=600"
  );
  return fallbackImage;
}
