import Link from "next/link";
import type { Metadata } from "next";
import { HomeFeedView } from "@/components/feed";
import {
  buildClipMetadata,
  buildClipVideoObjectJsonLd,
  fetchClipSharePreview,
  getSiteUrl,
} from "@/lib/shareMetadata";

interface ClipSharePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ClipSharePageProps): Promise<Metadata> {
  const { id } = await params;
  return buildClipMetadata(id);
}

export default async function ClipSharePreviewPage({
  params,
}: ClipSharePageProps) {
  const { id } = await params;
  const siteUrl = getSiteUrl();
  const clip = await fetchClipSharePreview(id);
  const jsonLd = clip ? buildClipVideoObjectJsonLd(clip, siteUrl) : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {clip && (
        <article className="sr-only">
          <h1>{clip.title}</h1>
          <p>{clip.caption}</p>
          <p>
            Verified Islamic {clip.topic_label || "reflection"} by{" "}
            {clip.creator_username ? (
              <Link
                href={`/creator/${encodeURIComponent(clip.creator_username)}`}
              >
                {clip.scholar} (@{clip.creator_username})
              </Link>
            ) : (
              clip.scholar
            )}{" "}
            on Verinoor.
          </p>
          {clip.filter_key && (
            <Link href={`/library/${encodeURIComponent(clip.filter_key)}`}>
              More {clip.topic_label} reminders on Verinoor
            </Link>
          )}
        </article>
      )}
      <HomeFeedView focusClipId={id} />
    </>
  );
}
