import Link from "next/link";
import type { Metadata } from "next";
import { HomeFeedView } from "@/components/feed";
import { buildClipMetadata } from "@/lib/shareMetadata";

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
  return (
    <>
      {/* Semantic SEO & OAuth verification landmark on root URL without cluttering the Reels stage */}
      <div className="sr-only">
        <h1>Verinoor — Verified Islamic Short Videos, Reminders &amp; Lectures</h1>
        <p>
          Calm, verified Islamic short videos, Qur&apos;an reflections, and
          beneficial reminders designed with mindful daily limits.
        </p>
        <nav aria-label="Verinoor legal and discovery links">
          <Link href="/library">Explore Library</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/guidelines">Community Guidelines</Link>
        </nav>
      </div>
      <HomeFeedView focusClipId={params.clip} />
    </>
  );
}
