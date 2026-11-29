import { HomeFeedView } from "@/components/feed";

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ clip?: string }>;
}) {
  const params = await searchParams;
  return <HomeFeedView focusClipId={params.clip} />;
}
