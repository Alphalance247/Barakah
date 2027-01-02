import type { MetadataRoute } from "next";
import {
  CORE_ISLAMIC_TOPICS,
  fetchPublicCatalogForSeo,
  getSiteUrl,
  isAbsoluteHttpUrl,
} from "@/lib/shareMetadata";

export const revalidate = 3600;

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

    entries.push({
      url: clipUrl,
      lastModified: clip.created_at_iso ? new Date(clip.created_at_iso) : now,
      changeFrequency: "weekly",
      priority: 0.85,
      ...(isVideo
        ? {
            videos: [
              {
                title: clip.title.slice(0, 100),
                thumbnail_loc: thumbnailLoc,
                description: `${clip.title} — verified ${clip.category} Islamic reflection by ${clip.speaker} on Verinoor.`,
                content_loc: clip.video_url,
                player_loc: clipUrl,
                duration: Math.max(
                  1,
                  Math.round(clip.duration_seconds || 60)
                ),
                view_count: Math.max(0, Math.round(clip.views_count || 0)),
                publication_date: clip.created_at_iso || now.toISOString(),
                family_friendly: "yes",
                requires_subscription: "no",
                tag: clip.category,
              },
            ],
          }
        : {
            images: [thumbnailLoc],
          }),
    });

    if (clip.speaker_slug && !seenCreators.has(clip.speaker_slug)) {
      seenCreators.add(clip.speaker_slug);
      entries.push({
        url: `${siteUrl}/creator/${encodeURIComponent(clip.speaker_slug)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }
  }

  return entries;
}
