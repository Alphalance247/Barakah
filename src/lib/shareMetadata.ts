import type { Metadata } from "next";

const DEFAULT_PROD_SITE_URL = "https://verinoor.com";
const DEFAULT_DEV_SITE_URL = "http://localhost:3000";
const DEFAULT_DEV_BACKEND_ORIGIN = "http://localhost:8000";
const DEFAULT_PROD_BACKEND_ORIGIN =
  "https://barakah-backend-production-dd0fbcfa.up.railway.app";

export const CORE_ISLAMIC_TOPICS: Array<{
  slug: string;
  title: string;
  description: string;
}> = [
  {
    slug: "quran",
    title: "Qur'an & Tafsir",
    description:
      "Verified Qur'an recitations, short tafsir explanations, and daily tadabbur reflections on Verinoor.",
  },
  {
    slug: "duas",
    title: "Duas & Adhkar",
    description:
      "Authentic morning and evening adhkar, prophetic duas, and peaceful remembrance clips on Verinoor.",
  },
  {
    slug: "prayer",
    title: "Prayer & Khushu",
    description:
      "Short Islamic reminders on Salah, Fajr consistency, and finding stillness and khushu in prayer.",
  },
  {
    slug: "seerah",
    title: "Seerah & Islamic History",
    description:
      "Verified reflections from the Seerah of Prophet Muhammad (peace be upon him) and Islamic history.",
  },
  {
    slug: "tazkiyah",
    title: "Tazkiyah & Heart Purification",
    description:
      "Calm Islamic reminders on purifying the heart, gratitude, sabr, tawakkul, and inner peace.",
  },
  {
    slug: "akhlaq",
    title: "Akhlaq & Character",
    description:
      "Practical Islamic reminders on noble character, kindness, honesty, and prophetic etiquette.",
  },
  {
    slug: "family",
    title: "Family & Community",
    description:
      "Beneficial Islamic advice on marriage, parenting, honoring parents, and righteous companionship.",
  },
];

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
  video_url?: string;
  views_count?: number;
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

export interface SeoCatalogClip {
  id: string;
  title: string;
  category: string;
  filter_key: string;
  speaker: string;
  speaker_slug: string;
  duration_seconds: number;
  views_count: number;
  image_url: string;
  video_url: string;
  created_at_iso: string;
}

export function formatIso8601Duration(seconds: number): string {
  const safe = Math.max(1, Math.round(Number.isFinite(seconds) ? seconds : 60));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins > 0 && secs > 0) return `PT${mins}M${secs}S`;
  if (mins > 0) return `PT${mins}M`;
  return `PT${secs}S`;
}

export function isAbsoluteHttpUrl(value: string | undefined | null): boolean {
  return Boolean(value && /^https?:\/\//i.test(value.trim()));
}

export async function fetchPublicCatalogForSeo(options?: {
  limit?: number;
  topic?: string;
}): Promise<SeoCatalogClip[]> {
  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 100);
  const topicParam = options?.topic
    ? `&topic=${encodeURIComponent(options.topic)}`
    : "";

  try {
    const res = await fetch(
      `${getServerApiBaseUrl()}/library/?limit=${limit}${topicParam}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      popular_clips?: Partial<SeoCatalogClip>[];
      explore_clips?: Partial<SeoCatalogClip>[];
    };
    const merged = [
      ...(data.popular_clips ?? []),
      ...(data.explore_clips ?? []),
    ];
    const seen = new Set<string>();
    const results: SeoCatalogClip[] = [];
    for (const item of merged) {
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      results.push({
        id: item.id,
        title: (item.title || "Verified Islamic Reflection").trim(),
        category: (item.category || "Islamic Reminders").trim(),
        filter_key: (item.filter_key || "quran").trim(),
        speaker: (item.speaker || "Verinoor Creator").trim(),
        speaker_slug: (item.speaker_slug || "").trim(),
        duration_seconds: Number(item.duration_seconds || 0),
        views_count: Number(item.views_count || 0),
        image_url: (item.image_url || "").trim(),
        video_url: (item.video_url || "").trim(),
        created_at_iso: (item.created_at_iso || "").trim(),
      });
    }
    return results;
  } catch {
    return [];
  }
}

export function buildClipVideoObjectJsonLd(
  clip: ClipSharePreview,
  siteUrl: string
): Record<string, unknown> {
  const canonicalUrl = `${siteUrl}/clip/${encodeURIComponent(clip.id)}`;
  const ogImageUrl = `${siteUrl}/api/og/clip/${encodeURIComponent(clip.id)}?v=3`;
  const thumbnails: string[] = [];
  if (isAbsoluteHttpUrl(clip.poster_url)) thumbnails.push(clip.poster_url);
  if (
    isAbsoluteHttpUrl(clip.thumbnail_url) &&
    !thumbnails.includes(clip.thumbnail_url)
  ) {
    thumbnails.push(clip.thumbnail_url);
  }
  if (!thumbnails.includes(ogImageUrl)) thumbnails.push(ogImageUrl);

  const creatorUrl = clip.creator_username
    ? `${siteUrl}/creator/${encodeURIComponent(clip.creator_username)}`
    : siteUrl;
  const uploadDate = clip.created_at_iso || new Date().toISOString();
  const description =
    (clip.caption || "").trim() ||
    `${clip.title} — verified Islamic reflection by ${clip.scholar} on Verinoor.`;

  if (clip.media_type === "IMAGE") {
    return {
      "@context": "https://schema.org",
      "@type": "SocialMediaPosting",
      "@id": canonicalUrl,
      url: canonicalUrl,
      headline: clip.title,
      articleBody: description,
      image: thumbnails,
      datePublished: uploadDate,
      inLanguage: "en",
      isFamilyFriendly: true,
      keywords: [clip.topic_label, "Islamic reminder", "Verinoor"].filter(
        Boolean
      ),
      author: {
        "@type": "Person",
        name: clip.scholar,
        url: creatorUrl,
      },
      publisher: {
        "@type": "Organization",
        name: "Verinoor",
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/icons/icon-512.png`,
        },
      },
    };
  }

  const videoSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": canonicalUrl,
    name: clip.title,
    description,
    thumbnailUrl: thumbnails,
    uploadDate,
    duration: formatIso8601Duration(clip.duration_seconds),
    embedUrl: canonicalUrl,
    url: canonicalUrl,
    inLanguage: "en",
    isFamilyFriendly: true,
    keywords: [
      clip.topic_label,
      "Islamic short video",
      "Islamic reminder",
      "Verinoor",
    ].filter(Boolean),
    author: {
      "@type": "Person",
      name: clip.scholar,
      url: creatorUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "Verinoor",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icons/icon-512.png`,
      },
    },
    interactionStatistic: [
      {
        "@type": "InteractionCounter",
        interactionType: { "@type": "WatchAction" },
        userInteractionCount: Math.max(0, Number(clip.views_count || 0)),
      },
      {
        "@type": "InteractionCounter",
        interactionType: { "@type": "LikeAction" },
        userInteractionCount: Math.max(0, Number(clip.likes_count || 0)),
      },
    ],
  };

  if (isAbsoluteHttpUrl(clip.video_url)) {
    videoSchema.contentUrl = clip.video_url;
  }

  return videoSchema;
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
      title: "Verinoor — Verified Islamic Reflections",
      description:
        "Watch calm, verified Islamic reminders and reflections on Verinoor.",
      openGraph: {
        title: "Verinoor — Verified Islamic Reflections",
        description:
          "Watch calm, verified Islamic reminders and reflections on Verinoor.",
        siteName: "Verinoor",
        type: "website",
        images: [
          {
            url: `${siteUrl}/opengraph-image`,
            width: 1200,
            height: 630,
            alt: "Verinoor — Scroll with benefit",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: "Verinoor — Verified Islamic Reflections",
        description:
          "Watch calm, verified Islamic reminders and reflections on Verinoor.",
        images: [`${siteUrl}/opengraph-image`],
      },
    };
  }

  const clipTitle = truncateText(clip.title || "Beneficial Reflection", 72);
  const ogTitle = `${clipTitle} — ${clip.scholar} on Verinoor`;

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
      : "Watch this verified Islamic reflection on Verinoor.";
  const ogDescription =
    metaParts.length > 0
      ? `${metaParts.join(" • ")} — ${captionSnippet}`
      : captionSnippet;

  const canonicalUrl = `${siteUrl}/clip/${encodeURIComponent(clip.id)}`;
  const ogImageUrl = `${siteUrl}/api/og/clip/${encodeURIComponent(clip.id)}?v=3`;

  return {
    title: clipTitle,
    description: ogDescription,
    keywords: [
      clip.topic_label,
      clip.scholar,
      "Verinoor",
      "Islamic short videos",
      "Islamic reminders",
      "Quran reflections",
    ].filter(Boolean),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonicalUrl,
      siteName: "Verinoor",
      type: clip.media_type === "VIDEO" ? "video.other" : "article",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
      ...(clip.media_type === "VIDEO" && isAbsoluteHttpUrl(clip.video_url)
        ? {
            videos: [
              {
                url: clip.video_url!,
                type: "video/mp4",
              },
            ],
          }
        : {}),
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
      title: `@${username}`,
      description: "Verified Islamic reminders and reflections on Verinoor.",
    };
  }

  const title = `${creator.name} (@${creator.username}) on Verinoor`;
  const description = truncateText(
    creator.bio ||
      `Explore verified Islamic reflections and reminders shared by ${creator.name} on Verinoor.`,
    160
  );
  const canonicalUrl = `${siteUrl}/creator/${encodeURIComponent(creator.username)}`;
  const ogImageUrl = `${siteUrl}/api/og/creator/${encodeURIComponent(creator.username)}?v=3`;

  return {
    title: `${creator.name} (@${creator.username})`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Verinoor",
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
