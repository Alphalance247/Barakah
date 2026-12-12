import { AppShell } from "@/components/layout";
import { LibraryView } from "@/components/library";

export default async function TopicDetailPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const { topicId } = await params;
  const formattedTitle = decodeURIComponent(topicId)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

  return (
    <AppShell title={formattedTitle || "Library"} activeTab="library">
      <LibraryView initialTopic={decodeURIComponent(topicId)} />
    </AppShell>
  );
}
