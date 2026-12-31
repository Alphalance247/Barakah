import type { MetadataRoute } from "next";
import { getServerApiBaseUrl, getSiteUrl } from "@/lib/shareMetadata";

interface SitemapLibraryClip {
  id?: string;
  speaker_slug?: string;
  created_at_iso?: string;
}

interface SitemapLibraryResponse {
  popular_clips?: SitemapLibraryClip[];
  explore_clips?: SitemapLibraryClip[];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/welcome`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/feed`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${siteUrl}/library`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/guidelines`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/privacy-policy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  // Dynamically include public verified clips and creator profiles when the API is reachable
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/library/?limit=40`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as SitemapLibraryResponse;
      const allClips = [
        ...(data.popular_clips ?? []),
        ...(data.explore_clips ?? []),
      ];
      const seenClips = new Set<string>();
      const seenCreators = new Set<string>();

      for (const clip of allClips) {
        if (clip.id && !seenClips.has(clip.id)) {
          seenClips.add(clip.id);
          entries.push({
            url: `${siteUrl}/clip/${encodeURIComponent(clip.id)}`,
            lastModified: clip.created_at_iso
              ? new Date(clip.created_at_iso)
              : now,
            changeFrequency: "weekly",
            priority: 0.75,
          });
        }
        if (clip.speaker_slug && !seenCreators.has(clip.speaker_slug)) {
          seenCreators.add(clip.speaker_slug);
          entries.push({
            url: `${siteUrl}/creator/${encodeURIComponent(clip.speaker_slug)}`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.7,
          });
        }
      }
    }
  } catch {
    // Gracefully fall back to static public routes if the API is unreachable during build
  }

  return entries;
}
