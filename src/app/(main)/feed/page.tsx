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

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ clip?: string }>;
}) {
  const params = await searchParams;
  return <HomeFeedView focusClipId={params.clip} />;
}
