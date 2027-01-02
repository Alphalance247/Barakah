import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/layout";
import { LibraryView } from "@/components/library";
import {
  CORE_ISLAMIC_TOPICS,
  fetchPublicCatalogForSeo,
  getSiteUrl,
} from "@/lib/shareMetadata";

export const metadata: Metadata = {
  title: "Islamic Video Library — Qur'an, Duas, Seerah & Verified Reminders",
  description:
    "Explore verified Islamic short videos, Qur'an tafsir, morning & evening adhkar, Seerah stories, and scholar reminders organized by topic on Verinoor.",
  keywords: [
    "Islamic video library",
    "Quran tafsir videos",
    "Islamic reminders",
    "daily duas and adhkar",
    "Seerah lectures",
    "halal short videos",
    "Verinoor",
  ],
  alternates: {
    canonical: "/library",
  },
};

export default async function LibraryPage() {
  const siteUrl = getSiteUrl();
  const clips = await fetchPublicCatalogForSeo({ limit: 24 });

  const libraryJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Verinoor Islamic Video Library",
    description:
      "Verified Islamic short videos, Qur'an reflections, duas, and lectures organized by topic.",
    url: `${siteUrl}/library`,
    hasPart: CORE_ISLAMIC_TOPICS.map((topic) => ({
      "@type": "CollectionPage",
      name: `${topic.title} — Verinoor`,
      url: `${siteUrl}/library/${topic.slug}`,
      description: topic.description,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(libraryJsonLd) }}
      />
      <div className="sr-only">
        <h1>Verinoor Islamic Video &amp; Reflection Library</h1>
        <p>
          Browse verified Islamic short videos and reminders across Qur&apos;an
          &amp; Tafsir, Duas &amp; Adhkar, Prayer &amp; Khushu, Seerah,
          Tazkiyah, Akhlaq, and Family.
        </p>
        <ul>
          {CORE_ISLAMIC_TOPICS.map((topic) => (
            <li key={topic.slug}>
              <Link href={`/library/${topic.slug}`}>{topic.title}</Link>
            </li>
          ))}
        </ul>
        {clips.length > 0 && (
          <ul>
            {clips.map((clip) => (
              <li key={clip.id}>
                <Link href={`/clip/${encodeURIComponent(clip.id)}`}>
                  {clip.title} — {clip.speaker}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AppShell title="Library" activeTab="library">
        <LibraryView />
      </AppShell>
    </>
  );
}
