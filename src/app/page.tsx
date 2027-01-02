import Link from "next/link";
import type { Metadata } from "next";
import { HomeFeedView } from "@/components/feed";
import {
  buildClipMetadata,
  CORE_ISLAMIC_TOPICS,
  fetchPublicCatalogForSeo,
  formatIso8601Duration,
  getSiteUrl,
  isAbsoluteHttpUrl,
} from "@/lib/shareMetadata";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ clip?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  if (params.clip) {
    return buildClipMetadata(params.clip);
  }
  return {
    title: "Verinoor — Verified Islamic Short Videos, Qur'an Reflections & Lectures",
    description:
      "Watch verified Islamic short videos, Qur'an recitations, daily duas, Seerah lessons, and scholar lectures on Verinoor — calm, ad-free, and built with mindful daily limits.",
    alternates: {
      canonical: "/",
    },
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ clip?: string }>;
}) {
  const params = await searchParams;
  const siteUrl = getSiteUrl();
  const featuredClips = await fetchPublicCatalogForSeo({ limit: 16 });

  const itemListSchema =
    featuredClips.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Verinoor — Verified Islamic Short Videos & Reflections",
          description:
            "Verified Islamic reminders, Qur'an reflections, duas, and lectures curated with mindful daily limits.",
          url: siteUrl,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: featuredClips.slice(0, 12).map((clip, idx) => {
              const clipUrl = `${siteUrl}/clip/${encodeURIComponent(clip.id)}`;
              const thumb = isAbsoluteHttpUrl(clip.image_url)
                ? clip.image_url
                : `${siteUrl}/api/og/clip/${encodeURIComponent(clip.id)}?v=3`;
              const item: Record<string, unknown> = {
                "@type": "VideoObject",
                name: clip.title,
                description: `${clip.title} — ${clip.category} reminder by ${clip.speaker} on Verinoor.`,
                thumbnailUrl: [thumb],
                uploadDate: clip.created_at_iso || new Date().toISOString(),
                duration: formatIso8601Duration(clip.duration_seconds),
                embedUrl: clipUrl,
                url: clipUrl,
                author: {
                  "@type": "Person",
                  name: clip.speaker,
                },
              };
              if (isAbsoluteHttpUrl(clip.video_url)) {
                item.contentUrl = clip.video_url;
              }
              return {
                "@type": "ListItem",
                position: idx + 1,
                url: clipUrl,
                item,
              };
            }),
          },
        }
      : null;

  return (
    <>
      {itemListSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
        />
      )}

      {/* Server-rendered semantic SEO hub for search crawlers & screen readers (zero visual clutter on Reels stage) */}
      <div className="sr-only">
        <h1>
          Verinoor — Verified Islamic Short Videos, Qur&apos;an Reflections &amp;
          Beneficial Reminders
        </h1>
        <p>
          Verinoor is a calm, ad-free Islamic short-video and lecture platform
          for verified Qur&apos;an recitations, tafsir, daily duas and adhkar,
          Seerah stories, and scholar reminders designed to leave your heart at
          peace.
        </p>

        <section aria-label="Islamic Topics on Verinoor">
          <h2>Explore Verified Islamic Topics</h2>
          <ul>
            {CORE_ISLAMIC_TOPICS.map((topic) => (
              <li key={topic.slug}>
                <Link href={`/library/${topic.slug}`}>
                  {topic.title} — {topic.description}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {featuredClips.length > 0 && (
          <section aria-label="Featured Verified Islamic Videos">
            <h2>Featured Verified Islamic Reflections</h2>
            <ul>
              {featuredClips.map((clip) => (
                <li key={clip.id}>
                  <Link href={`/clip/${encodeURIComponent(clip.id)}`}>
                    {clip.title} ({clip.category}) by {clip.speaker}
                  </Link>
                  {clip.speaker_slug && (
                    <>
                      {" "}
                      —{" "}
                      <Link
                        href={`/creator/${encodeURIComponent(clip.speaker_slug)}`}
                      >
                        @{clip.speaker_slug}
                      </Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav aria-label="Verinoor legal and discovery links">
          <Link href="/library">Browse Islamic Video Library</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/guidelines">Community Guidelines</Link>
        </nav>
      </div>

      <HomeFeedView focusClipId={params.clip} />
    </>
  );
}
