import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/layout";
import { LibraryView } from "@/components/library";
import {
  CORE_ISLAMIC_TOPICS,
  fetchPublicCatalogForSeo,
  getSiteUrl,
} from "@/lib/shareMetadata";

function resolveTopicMeta(rawTopicId: string) {
  const decoded = decodeURIComponent(rawTopicId).trim();
  const normalized = decoded.toLowerCase();
  const known = CORE_ISLAMIC_TOPICS.find(
    (t) =>
      t.slug === normalized ||
      t.title.toLowerCase() === normalized ||
      normalized.includes(t.slug)
  );
  if (known) {
    return {
      slug: decoded,
      title: known.title,
      description: known.description,
    };
  }
  const formatted = decoded
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return {
    slug: decoded,
    title: formatted || "Islamic Reflections",
    description: `Watch verified ${formatted || "Islamic"} short videos, reminders, and beneficial reflections on Verinoor.`,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ topicId: string }>;
}): Promise<Metadata> {
  const { topicId } = await params;
  const topic = resolveTopicMeta(topicId);
  return {
    title: `${topic.title} — Verified Islamic Videos & Reminders`,
    description: topic.description,
    alternates: {
      canonical: `/library/${encodeURIComponent(topic.slug)}`,
    },
  };
}

export default async function TopicDetailPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const { topicId } = await params;
  const topic = resolveTopicMeta(topicId);
  const siteUrl = getSiteUrl();
  const clips = await fetchPublicCatalogForSeo({
    limit: 20,
    topic: topic.slug,
  });

  const topicJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${topic.title} — Verinoor`,
    description: topic.description,
    url: `${siteUrl}/library/${encodeURIComponent(topic.slug)}`,
    isPartOf: {
      "@type": "WebSite",
      name: "Verinoor",
      url: siteUrl,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(topicJsonLd) }}
      />
      <div className="sr-only">
        <h1>{topic.title} — Verified Islamic Reflections on Verinoor</h1>
        <p>{topic.description}</p>
        {clips.length > 0 && (
          <ul>
            {clips.map((clip) => (
              <li key={clip.id}>
                <Link href={`/clip/${encodeURIComponent(clip.id)}`}>
                  {clip.title} by {clip.speaker}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AppShell title={topic.title} activeTab="library">
        <LibraryView initialTopic={topic.slug} />
      </AppShell>
    </>
  );
}
