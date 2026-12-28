import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  fetchCreatorSharePreview,
  getServerApiBaseUrl,
} from "@/lib/shareMetadata";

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

async function fetchAvatarDataUri(
  username: string,
  directAvatarUrl?: string
): Promise<string | null> {
  const candidates = [
    `${getServerApiBaseUrl()}/profiles/creators/${encodeURIComponent(username)}/og-avatar.jpg`,
    ...(directAvatarUrl && /^https?:\/\//i.test(directAvatarUrl)
      ? [directAvatarUrl]
      : []),
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        next: { revalidate: 3600 },
      });
      if (!res.ok) continue;

      const ct = (res.headers.get("content-type") || "").toLowerCase();
      let mime = "";
      if (ct.includes("image/jpeg") || ct.includes("image/jpg")) {
        mime = "image/jpeg";
      } else if (ct.includes("image/png")) {
        mime = "image/png";
      } else if (ct.includes("image/gif")) {
        mime = "image/gif";
      } else {
        continue;
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0 || buf.byteLength > 4_000_000) continue;
      return `data:${mime};base64,${Buffer.from(buf).toString("base64")}`;
    } catch {
      continue;
    }
  }
  return null;
}

function clampText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "B";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const cleanHandle = (username || "").trim().replace(/^@/, "");

  const [creator, logoSrc] = await Promise.all([
    fetchCreatorSharePreview(cleanHandle),
    loadLogoDataUri(),
  ]);

  const avatarDataUri = await fetchAvatarDataUri(
    creator?.username || cleanHandle,
    creator?.avatar_url
  );

  const displayName = clampText(creator?.name || cleanHandle || "Barakah Member", 34);
  const handle = `@${creator?.username || cleanHandle}`;
  const bio = clampText(
    creator?.bio ||
      "Sharing verified Islamic reminders, reflections, and beneficial knowledge on Barakah.",
    130
  );
  const clipsCount = creator?.clips_count ?? 0;
  const followersCount = creator?.followers_count ?? 0;
  const initials = getInitials(displayName);

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "48px 64px",
          background:
            "linear-gradient(135deg, #07221C 0%, #0F5C4D 54%, #0A3A30 100%)",
          color: "#FAF6EC",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          position: "relative",
        }}
      >
        {/* Top gold-to-emerald accent strip */}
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

        {/* Top Bar: Barakah Identity */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt="Barakah"
                width={50}
                height={50}
                style={{ borderRadius: "14px" }}
              />
            )}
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
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "9px 20px",
              borderRadius: "999px",
              background: "rgba(250, 246, 236, 0.14)",
              border: "1px solid rgba(226, 190, 98, 0.42)",
              color: "#FAF6EC",
              fontSize: "19px",
              fontWeight: 600,
            }}
          >
            Creator Profile
          </div>
        </div>

        {/* Center Main Profile Row */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: "48px",
            width: "100%",
          }}
        >
          {/* Prominent Profile Avatar Circle */}
          <div
            style={{
              width: "240px",
              height: "240px",
              borderRadius: "999px",
              padding: "6px",
              background: "linear-gradient(135deg, #E2BE62 0%, #4FB596 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 20px 44px rgba(0, 0, 0, 0.34)",
            }}
          >
            <div
              style={{
                width: "228px",
                height: "228px",
                borderRadius: "999px",
                overflow: "hidden",
                background: "#0B3A30",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {avatarDataUri ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarDataUri}
                  alt={displayName}
                  width={228}
                  height={228}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <span
                  style={{
                    fontSize: "88px",
                    fontWeight: 700,
                    color: "#FAF6EC",
                    letterSpacing: "-0.02em",
                  }}
                >
                  {initials}
                </span>
              )}
            </div>
          </div>

          {/* Profile Info Column */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              flex: 1,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
              }}
            >
              <span
                style={{
                  fontSize: "52px",
                  fontWeight: 700,
                  color: "#FFFFFF",
                  letterSpacing: "-0.02em",
                  lineHeight: 1.1,
                }}
              >
                {displayName}
              </span>
              <span
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "999px",
                  background: "#E2BE62",
                  color: "#14211C",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "20px",
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                ✓
              </span>
            </div>

            <div
              style={{
                fontSize: "26px",
                fontWeight: 600,
                color: "#ABF0DC",
              }}
            >
              {handle}
            </div>

            <div
              style={{
                fontSize: "24px",
                lineHeight: 1.42,
                color: "#D3EBE2",
              }}
            >
              {bio}
            </div>

            {/* Stats Pills */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
                marginTop: "6px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 18px",
                  borderRadius: "14px",
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  fontSize: "20px",
                  fontWeight: 600,
                  color: "#FFFFFF",
                }}
              >
                <span style={{ color: "#E2BE62", fontWeight: 700 }}>
                  {clipsCount}
                </span>
                <span>{clipsCount === 1 ? "Reflection" : "Reflections"}</span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 18px",
                  borderRadius: "14px",
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  fontSize: "20px",
                  fontWeight: 600,
                  color: "#FFFFFF",
                }}
              >
                <span style={{ color: "#E2BE62", fontWeight: 700 }}>
                  {followersCount}
                </span>
                <span>{followersCount === 1 ? "Follower" : "Followers"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.16)",
            paddingTop: "20px",
            width: "100%",
          }}
        >
          <span style={{ fontSize: "20px", color: "#A9D5C6", fontWeight: 500 }}>
            barakah-i.vercel.app/creator/{creator?.username || cleanHandle}
          </span>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#E2BE62",
              color: "#14211C",
              fontSize: "19px",
              fontWeight: 700,
            }}
          >
            View Profile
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
