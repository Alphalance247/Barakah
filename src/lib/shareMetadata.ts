import type { Metadata } from "next";

const DEFAULT_PROD_SITE_URL = "https://barakah-i.vercel.app";
const DEFAULT_DEV_SITE_URL = "http://localhost:3000";
const DEFAULT_DEV_BACKEND_ORIGIN = "http://localhost:8000";
const DEFAULT_PROD_BACKEND_ORIGIN =
  "https://barakah-backend-production-dd0fbcfa.up.railway.app";

function normalizeOrigin(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/i, "");
}

export function getSiteUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return normalizeOrigin(explicit);
  }
  const prodHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  if (prodHost) {
    return `https://${prodHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }
  const vercelHost = (process.env.VERCEL_URL ?? "").trim();
  if (vercelHost && process.env.NODE_ENV === "production") {
    return `https://${vercelHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }
  return process.env.NODE_ENV === "production"
    ? DEFAULT_PROD_SITE_URL
    : DEFAULT_DEV_SITE_URL;
}

export function getServerApiBaseUrl(): string {
  const raw = (
    process.env.BACKEND_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    ""
  ).trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return `${normalizeOrigin(raw)}/api/v1`;
  }
  const origin =
    process.env.NODE_ENV === "production"
      ? DEFAULT_PROD_BACKEND_ORIGIN
      : DEFAULT_DEV_BACKEND_ORIGIN;
  return `${origin}/api/v1`;
}

export interface ClipSharePreview {
  id: string;
  title: string;
  caption: string;
  topic_label: string;
  filter_key: string;
  scholar: string;
  creator_username: string;
  creator_avatar_url: string;
  is_verified: boolean;
  media_type: "VIDEO" | "IMAGE";
  duration_seconds: number;
  duration_label: string;
  poster_url: string;
  thumbnail_url: string;
  image_src: string;
  likes_count: number;
  saves_count: number;
  created_at_iso: string;
}

export interface CreatorSharePreview {
  username: string;
  name: string;
  bio?: string;
  avatar_url?: string;
  followers_count?: number;
  clips_count?: number;
}

export async function fetchClipSharePreview(
  clipId: string
): Promise<ClipSharePreview | null> {
  const cleanId = (clipId || "").trim();
  if (!cleanId) return null;

  try {
    const res = await fetch(
      `${getServerApiBaseUrl()}/content/clips/${encodeURIComponent(cleanId)}/preview`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as ClipSharePreview;
  } catch {
    return null;
  }
}

export async function fetchCreatorSharePreview(
  username: string
): Promise<CreatorSharePreview | null> {
  const cleanHandle = (username || "").trim().replace(/^@/, "");
  if (!cleanHandle) return null;

  try {
    const res = await fetch(
      `${getServerApiBaseUrl()}/profiles/creators/${encodeURIComponent(cleanHandle)}?limit=1`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      slug?: string;
      username?: string;
      name?: string;
      bio?: string;
      avatar?: string;
      avatar_url?: string;
      followers_count?: number;
      uploads_count?: number;
      total_clips?: number;
    };
    return {
      username: data.username || data.slug || cleanHandle,
      name: data.name || cleanHandle,
      bio: data.bio || "",
      avatar_url: data.avatar || data.avatar_url || "",
      followers_count: data.followers_count,
      clips_count: data.uploads_count ?? data.total_clips,
    };
  } catch {
    return null;
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function buildClipMetadata(clipId: string): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const clip = await fetchClipSharePreview(clipId);

  if (!clip) {
    return {
      title: "Barakah — Verified Islamic Reflections",
      description:
        "Watch calm, verified Islamic reminders and reflections on Barakah.",
      openGraph: {
        title: "Barakah — Verified Islamic Reflections",
        description:
          "Watch calm, verified Islamic reminders and reflections on Barakah.",
        siteName: "Barakah",
        type: "website",
        images: [
          {
            url: `${siteUrl}/opengraph-image`,
            width: 1200,
            height: 630,
            alt: "Barakah — Scroll with benefit",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: "Barakah — Verified Islamic Reflections",
        description:
          "Watch calm, verified Islamic reminders and reflections on Barakah.",
        images: [`${siteUrl}/opengraph-image`],
      },
    };
  }

  const clipTitle = truncateText(clip.title || "Beneficial Reflection", 72);
  const ogTitle = `${clipTitle} — ${clip.scholar} on Barakah`;

  const metaParts: string[] = [];
  if (clip.media_type === "VIDEO" && clip.duration_label) {
    metaParts.push(clip.duration_label);
  }
  if (clip.topic_label) {
    metaParts.push(clip.topic_label);
  }
  const captionSnippet =
    clip.caption && clip.caption.toLowerCase() !== clip.title.toLowerCase()
      ? truncateText(clip.caption, 130)
      : "Watch this verified Islamic reflection on Barakah.";
  const ogDescription =
    metaParts.length > 0
      ? `${metaParts.join(" • ")} — ${captionSnippet}`
      : captionSnippet;

  const canonicalUrl = `${siteUrl}/clip/${encodeURIComponent(clip.id)}`;
  const ogImageUrl = `${siteUrl}/api/og/clip/${encodeURIComponent(clip.id)}?v=2`;

  return {
    title: `${clipTitle} | Barakah`,
    description: ogDescription,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonicalUrl,
      siteName: "Barakah",
      type: "article",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImageUrl],
    },
  };
}

export async function buildCreatorMetadata(
  username: string
): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const creator = await fetchCreatorSharePreview(username);

  if (!creator) {
    return {
      title: `@${username} | Barakah`,
      description: "Verified Islamic reminders and reflections on Barakah.",
    };
  }

  const title = `${creator.name} (@${creator.username}) on Barakah`;
  const description = truncateText(
    creator.bio ||
      `Explore verified Islamic reflections and reminders shared by ${creator.name} on Barakah.`,
    160
  );
  const canonicalUrl = `${siteUrl}/creator/${encodeURIComponent(creator.username)}`;
  const ogImageUrl = `${siteUrl}/api/og/creator/${encodeURIComponent(creator.username)}?v=2`;

  return {
    title: `${creator.name} (@${creator.username}) | Barakah`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Barakah",
      type: "profile",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}
