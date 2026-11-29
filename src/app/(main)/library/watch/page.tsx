import { LibraryWatchView } from "@/components/library";

export default async function LibraryWatchPage({
  searchParams,
}: {
  searchParams: Promise<{
    clip?: string;
    source?: string;
    topic?: string;
    category?: string;
    sort_by?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  return (
    <LibraryWatchView
      focusClipId={params.clip}
      source={params.source}
      topic={params.topic}
      category={params.category}
      sortBy={params.sort_by}
      searchQuery={params.q}
    />
  );
}
