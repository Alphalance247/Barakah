import { CreatorWatchView } from "@/components/profile";

export default async function CreatorWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{
    clip?: string;
    tab?: string;
    topic?: string;
  }>;
}) {
  const { username } = await params;
  const query = await searchParams;
  return (
    <CreatorWatchView
      username={username}
      focusClipId={query.clip}
      tab={query.tab}
      topic={query.topic}
    />
  );
}
