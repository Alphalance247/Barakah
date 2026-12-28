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
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;

    const ct = (res.headers.get("content-type") || "").toLowerCase();
    // Satori / next/og renders JPEG, PNG, and GIF reliably (WebP is not natively decoded)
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
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > 4_000_000) {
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

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "stretch",
          padding: "44px 52px",
          background:
            "linear-gradient(135deg, #07221C 0%, #0F5C4D 56%, #0A3C32 100%)",
          color: "#FAF6EC",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          position: "relative",
        }}
      >
        {/* Subtle Gold Top Accent */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "7px",
            background: "linear-gradient(90deg, #D4A843 0%, #4FB596 100%)",
            display: "flex",
          }}
        />

        {/* Left Column: Brand + Topic + Title + Caption + Creator */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "650px",
            paddingRight: "28px",
          }}
        >
          {/* Top Brand + Topic Row */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              {logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoSrc}
                  alt="Barakah"
                  width={52}
                  height={52}
                  style={{ borderRadius: "14px" }}
                />
              ) : (
                <div
                  style={{
                    width: "52px",
                    height: "52px",
                    borderRadius: "14px",
                    background: "#FAF6EC",
                    color: "#0F5C4D",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "28px",
                    fontWeight: 700,
                  }}
                >
                  B
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span
                  style={{
                    fontSize: "28px",
                    fontWeight: 700,
                    color: "#FAF6EC",
                    letterSpacing: "-0.01em",
                  }}
                >
                  Barakah
                </span>
                <span
                  style={{
                    fontSize: "15px",
                    color: "#A9D5C6",
                    fontWeight: 500,
                  }}
                >
                  barakah-i.vercel.app
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "8px 18px",
                borderRadius: "999px",
                background: "rgba(250, 246, 236, 0.14)",
                border: "1px solid rgba(171, 240, 220, 0.32)",
                color: "#ABF0DC",
                fontSize: "18px",
                fontWeight: 600,
              }}
            >
              {clampText(topic, 24)}
            </div>
          </div>

          {/* Center Title + Caption */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              marginTop: "12px",
              marginBottom: "12px",
            }}
          >
            <div
              style={{
                fontSize: "46px",
                fontWeight: 700,
                lineHeight: 1.15,
                color: "#FFFFFF",
                letterSpacing: "-0.02em",
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: "23px",
                lineHeight: 1.42,
                color: "#D3EBE2",
                fontWeight: 400,
              }}
            >
              {caption}
            </div>
          </div>

          {/* Bottom Creator Attribution */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255, 255, 255, 0.16)",
              paddingTop: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "999px",
                  background: "rgba(226, 190, 98, 0.2)",
                  border: "2px solid #E2BE62",
                  color: "#FAF6EC",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "20px",
                  fontWeight: 700,
                }}
              >
                {scholar.charAt(0).toUpperCase() || "B"}
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "22px",
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  <span>{clampText(scholar, 32)}</span>
                  <span
                    style={{
                      width: "22px",
                      height: "22px",
                      borderRadius: "999px",
                      background: "#E2BE62",
                      color: "#1B2A26",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "14px",
                      fontWeight: 700,
                    }}
                  >
                    ✓
                  </span>
                </div>
                <span style={{ fontSize: "16px", color: "#A9D5C6" }}>
                  Verified Islamic Reflection
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 20px",
                borderRadius: "999px",
                background: "#E2BE62",
                color: "#14211C",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              <span>{isVideo ? "▶ Watch" : "View"}</span>
            </div>
          </div>
        </div>

        {/* Right Column: Portrait Clip Preview Card (Instagram/WhatsApp-style) */}
        <div
          style={{
            width: "420px",
            height: "100%",
            borderRadius: "28px",
            overflow: "hidden",
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background:
              "linear-gradient(160deg, #0D3D33 0%, #071F19 65%, #123D32 100%)",
            border: "2px solid rgba(226, 190, 98, 0.35)",
            boxShadow: "0 20px 44px rgba(0, 0, 0, 0.36)",
          }}
        >
          {posterDataUri ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={posterDataUri}
              alt={title}
              width={420}
              height={542}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "18px",
                padding: "32px",
                textAlign: "center",
              }}
            >
              {logoSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoSrc}
                  alt="Barakah"
                  width={108}
                  height={108}
                  style={{ borderRadius: "26px" }}
                />
              )}
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 600,
                  color: "#FAF6EC",
                }}
              >
                Scroll with benefit
              </span>
            </div>
          )}

          {/* Subtle bottom gradient for duration legibility */}
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.02) 55%, rgba(0,0,0,0.58) 100%)",
              display: "flex",
            }}
          />

          {/* Centered Play Indicator for Video Clips */}
          {isVideo && (
            <div
              style={{
                position: "absolute",
                width: "84px",
                height: "84px",
                borderRadius: "999px",
                background: "rgba(12, 21, 18, 0.62)",
                border: "2px solid rgba(255, 255, 255, 0.72)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "34px",
                paddingLeft: "6px",
              }}
            >
              ▶
            </div>
          )}

          {/* Duration / Media Pill (bottom-left like WhatsApp/Instagram reel preview) */}
          <div
            style={{
              position: "absolute",
              bottom: "20px",
              left: "20px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 14px",
              borderRadius: "12px",
              background: "rgba(12, 21, 18, 0.78)",
              border: "1px solid rgba(255, 255, 255, 0.18)",
              color: "#FFFFFF",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            <span style={{ color: "#E2BE62" }}>{isVideo ? "▶" : "▣"}</span>
            <span>{durationLabel}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
    }
  );

  image.headers.set(
    "Cache-Control",
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
  );
  return image;
}
