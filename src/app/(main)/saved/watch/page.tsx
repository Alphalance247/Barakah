import { SavedWatchView } from "@/components/saved";

export default async function SavedWatchPage({
  searchParams,
}: {
  searchParams: Promise<{
    clip?: string;
    collection?: string;
    filter?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  return (
    <SavedWatchView
      focusClipId={params.clip}
      collectionId={params.collection}
      filterCategory={params.filter}
      searchQuery={params.q}
    />
  );
}
