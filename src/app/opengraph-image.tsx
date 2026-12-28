import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const alt = "Barakah — Verified Islamic reminders and reflections";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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

export default async function OpenGraphImage() {
  const logoSrc = await loadLogoDataUri();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 72px",
          background:
            "linear-gradient(135deg, #FAF6EC 0%, #ECFDF7 52%, #E0F2EB 100%)",
          color: "#0F1E1B",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          position: "relative",
        }}
      >
        {/* Top emerald accent bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "10px",
            background: "linear-gradient(90deg, #0F5C4D 0%, #D4A843 100%)",
            display: "flex",
          }}
        />

        {/* Brand Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt="Barakah"
                width={76}
                height={76}
                style={{
                  borderRadius: "20px",
                  boxShadow: "0 10px 24px rgba(15, 92, 77, 0.16)",
                }}
              />
            ) : (
              <div
                style={{
                  width: "76px",
                  height: "76px",
                  borderRadius: "20px",
                  background: "#0F5C4D",
                  color: "#FAF6EC",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "40px",
                  fontWeight: 700,
                }}
              >
                B
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "40px",
                  fontWeight: 700,
                  color: "#0A4439",
                  letterSpacing: "-0.02em",
                }}
              >
                Barakah
              </span>
              <span
                style={{
                  fontSize: "20px",
                  color: "#5E6B66",
                  fontWeight: 500,
                }}
              >
                Verified Islamic Sanctuary
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "12px 22px",
              borderRadius: "999px",
              background: "#0F5C4D",
              color: "#FAF6EC",
              fontSize: "20px",
              fontWeight: 600,
            }}
          >
            <span style={{ color: "#E2BE62", fontSize: "22px" }}>★</span>
            <span>Verified Knowledge</span>
          </div>
        </div>

        {/* Center Hero Copy */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              lineHeight: 1.08,
              color: "#0A4439",
              letterSpacing: "-0.03em",
            }}
          >
            Scroll with benefit.
          </div>
          <div
            style={{
              fontSize: "30px",
              lineHeight: 1.4,
              color: "#3F4945",
              fontWeight: 400,
            }}
          >
            Verified Islamic reminders and short reflections — calm, finite, and
            built to leave your heart at peace.
          </div>
        </div>

        {/* Footer Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid rgba(15, 92, 77, 0.14)",
            paddingTop: "24px",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              fontSize: "22px",
              color: "#0F5C4D",
              fontWeight: 600,
            }}
          >
            <span>Quran &amp; Tafsir</span>
            <span style={{ color: "#D4A843" }}>•</span>
            <span>Daily Sunnah</span>
            <span style={{ color: "#D4A843" }}>•</span>
            <span>Tazkiyah</span>
          </div>
          <div
            style={{
              fontSize: "22px",
              color: "#5E6B66",
              fontWeight: 600,
            }}
          >
            barakah-i.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
