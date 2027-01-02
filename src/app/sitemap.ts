import type { MetadataRoute } from "next";
import {
  CORE_ISLAMIC_TOPICS,
  fetchPublicCatalogForSeo,
  getSiteUrl,
  isAbsoluteHttpUrl,
} from "@/lib/shareMetadata";

export const revalidate = 3600;

/**
 * Next.js's built-in sitemap serializer interpolates `url`, `images`, and `videos`
 * fields directly into XML without escaping. Escape XML entities (e.g. `&` in
 * categories like "Quran & Tafsir", titles, or signed URLs) and strip illegal
 * XML 1.0 control characters so Google Search Console always parses valid XML.
 */
function escapeXml(value: string): string {
  return (value || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeDate(iso?: string | null, fallback: Date = new Date()): Date {
  if (!iso) return fallback;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/library`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
    },
    ...CORE_ISLAMIC_TOPICS.map((topic) => ({
      url: `${siteUrl}/library/${encodeURIComponent(topic.slug)}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.85,
    })),
    {
      url: `${siteUrl}/guidelines`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/privacy-policy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  // Dynamically include verified public clips (with Google Video Sitemap tags) and creator profiles
  const clips = await fetchPublicCatalogForSeo({ limit: 100 });
  const seenCreators = new Set<string>();

  for (const clip of clips) {
    const clipUrl = `${siteUrl}/clip/${encodeURIComponent(clip.id)}`;
    const thumbnailLoc = isAbsoluteHttpUrl(clip.image_url)
      ? clip.image_url
      : `${siteUrl}/api/og/clip/${encodeURIComponent(clip.id)}`;
    const isVideo =
      isAbsoluteHttpUrl(clip.video_url) &&
      !/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(clip.video_url);
    const clipLastMod = safeDate(clip.created_at_iso, now);
    const safeTitle = (clip.title || "Islamic Reflection").trim().slice(0, 100);
    const safeCategory = (clip.category || "Islamic Reminder").trim().slice(0, 32);
    const safeSpeaker = (clip.speaker || "Verinoor Creator").trim();
    const safeDescription = `${safeTitle} — verified ${safeCategory} Islamic reflection by ${safeSpeaker} on Verinoor.`.slice(
      0,
      2048
    );

    entries.push({
      url: escapeXml(clipUrl),
      lastModified: clipLastMod,
      changeFrequency: "weekly",
      priority: 0.85,
      ...(isVideo
        ? {
            videos: [
              {
                title: escapeXml(safeTitle),
                thumbnail_loc: escapeXml(thumbnailLoc),
                description: escapeXml(safeDescription),
                content_loc: escapeXml(clip.video_url),
                duration: Math.min(
                  28800,
                  Math.max(1, Math.round(clip.duration_seconds || 60))
                ),
                view_count: Math.max(0, Math.round(clip.views_count || 0)),
                publication_date: clipLastMod.toISOString(),
                family_friendly: "yes",
                requires_subscription: "no",
                tag: escapeXml(safeCategory),
              },
            ],
          }
        : {
            images: [escapeXml(thumbnailLoc)],
          }),
    });

    if (clip.speaker_slug && !seenCreators.has(clip.speaker_slug)) {
      seenCreators.add(clip.speaker_slug);
      entries.push({
        url: escapeXml(`${siteUrl}/creator/${encodeURIComponent(clip.speaker_slug)}`),
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }
  }

  return entries;
}
