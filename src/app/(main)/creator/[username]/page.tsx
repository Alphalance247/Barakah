import type { Metadata } from "next";
import { PublicProfileView } from "@/components/profile";
import {
  buildCreatorMetadata,
  fetchCreatorSharePreview,
  getSiteUrl,
  isAbsoluteHttpUrl,
} from "@/lib/shareMetadata";

interface CreatorProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: CreatorProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return buildCreatorMetadata(username);
}

export default async function CreatorProfilePage({
  params,
}: CreatorProfilePageProps) {
  const { username } = await params;
  const siteUrl = getSiteUrl();
  const creator = await fetchCreatorSharePreview(username);

  const profileJsonLd = creator
    ? {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: `${siteUrl}/creator/${encodeURIComponent(creator.username)}`,
        mainEntity: {
          "@type": "Person",
          name: creator.name,
          alternateName: `@${creator.username}`,
          description:
            creator.bio ||
            `Verified Islamic reflections and reminders shared by ${creator.name} on Verinoor.`,
          ...(isAbsoluteHttpUrl(creator.avatar_url)
            ? { image: creator.avatar_url }
            : {}),
          interactionStatistic: {
            "@type": "InteractionCounter",
            interactionType: { "@type": "FollowAction" },
            userInteractionCount: Math.max(
              0,
              Number(creator.followers_count || 0)
            ),
          },
        },
      }
    : null;

  return (
    <>
      {profileJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(profileJsonLd) }}
        />
      )}
      {creator && (
        <div className="sr-only">
          <h1>
            {creator.name} (@{creator.username}) on Verinoor
          </h1>
          <p>
            {creator.bio ||
              `Watch verified Islamic short videos and reminders shared by ${creator.name} on Verinoor.`}
          </p>
        </div>
      )}
      <PublicProfileView handle={username} />
    </>
  );
}
