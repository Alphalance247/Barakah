"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { resolveCreatorSlug } from "@/components/profile";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import { apiRequest, isUserAuthenticated } from "@/lib/apiClient";
import { resolveCdnMediaUrl } from "@/lib/cdnUrl";

export interface LibraryPopularClip {
  id: string;
  filter_key: string;
  category: string;
  title: string;
  speaker: string;
  speaker_slug: string;
  duration: string;
  duration_seconds: number;
  views: string;
  views_count: number;
  saves_count: number;
  image_url: string;
  video_url: string;
  is_saved: boolean;
  created_at_iso: string;
}

export interface LibraryExploreClip {
  id: string;
  filter_key: string;
  category: string;
  title: string;
  speaker: string;
  speaker_slug: string;
  duration: string;
  duration_seconds: number;
  views: string;
  views_count: number;
  saves_count: number;
  alt: string;
  image_url: string;
  video_url: string;
  is_saved: boolean;
  created_at_iso: string;
}

export interface LibraryApiResponse {
  query: string;
  active_filter: string;
  sort_by: string;
  total_popular_count: number;
  total_explore_count: number;
  curated_and_verified: boolean;
  popular_clips: LibraryPopularClip[];
  explore_clips: LibraryExploreClip[];
  has_more?: boolean;
  next_offset?: number | null;
  browse_cap?: number;
  capped_for_mindful_browse?: boolean;
}

const LIBRARY_PAGE_SIZE = 6;

export type LibraryFilterId =
  | "all"
  | "clips"
  | "duas"
  | "quran"
  | "prayer"
  | "akhlaq";

const FILTER_CHIPS: { id: LibraryFilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "clips", label: "Short Clips" },
  { id: "duas", label: "Duas" },
  { id: "quran", label: "Quran & Tafsir" },
  { id: "prayer", label: "Prayer (Salah)" },
  { id: "akhlaq", label: "Character (Akhlaq)" },
];

const VALID_FILTERS = new Set<string>(FILTER_CHIPS.map((c) => c.id));

interface LibraryViewProps {
  initialTopic?: string;
}

export function LibraryView({ initialTopic }: LibraryViewProps = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const normalizedInitial = (initialTopic || "").trim().toLowerCase();
  const matchedFilter: LibraryFilterId = VALID_FILTERS.has(normalizedInitial)
    ? (normalizedInitial as LibraryFilterId)
    : "all";
  const initialQueryFromTopic =
    normalizedInitial && !VALID_FILTERS.has(normalizedInitial)
      ? normalizedInitial.replace(/-/g, " ")
      : "";

  const [searchQuery, setSearchQuery] = useState(initialQueryFromTopic);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQueryFromTopic);
  const [activeFilter, setActiveFilter] =
    useState<LibraryFilterId>(matchedFilter);
  const [refreshSeed, setRefreshSeed] = useState<number | undefined>(undefined);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const exploreSectionRef = useRef<HTMLElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2400);
  };

  // Paginated 6-by-6 TanStack Query against Django `/api/v1/library`
  const libraryQuery = useInfiniteQuery<LibraryApiResponse>({
    queryKey: [
      "library-catalog",
      debouncedQuery,
      activeFilter,
      refreshSeed ?? 0,
    ],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      apiRequest<LibraryApiResponse>("/library", {
        method: "GET",
        params: {
          q: debouncedQuery,
          topic: activeFilter,
          limit: LIBRARY_PAGE_SIZE,
          offset: typeof pageParam === "number" ? pageParam : 0,
          refresh_seed: refreshSeed,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_offset === "number"
        ? lastPage.next_offset
        : undefined,
    staleTime: 2 * 60 * 1000,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = libraryQuery;

  // Auto-load next 6 clips smoothly as the user scrolls near the bottom of the grid
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage();
        }
      },
      { rootMargin: "220px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Live Bookmark / Save mutation against Django `/api/v1/library/clips/{clip_id}/bookmark`
  const bookmarkMutation = useMutation({
    mutationFn: async (clipId: string) =>
      apiRequest<{
        status: string;
        clip_id: string;
        is_saved: boolean;
        saves_count: number;
      }>(`/library/clips/${clipId}/bookmark`, {
        method: "POST",
      }),
    onSuccess: (res) => {
      triggerToast(
        res.is_saved ? "Saved to your Library bookmarks" : "Removed from Saved"
      );
      queryClient.invalidateQueries({ queryKey: ["library-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["library-popular"] });
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const handleToggleBookmark = (clipId: string) => {
    if (!isUserAuthenticated()) {
      router.push("/auth?mode=login&next=/library");
      return;
    }
    bookmarkMutation.mutate(clipId);
  };

  const pages = libraryQuery.data?.pages ?? [];
  const firstPage = pages[0];
  const lastPage = pages[pages.length - 1];
  const popularClips = firstPage?.popular_clips ?? [];

  const exploreClips: LibraryExploreClip[] = [];
  const seenExploreIds = new Set<string>();
  for (const page of pages) {
    for (const item of page.explore_clips) {
      if (!seenExploreIds.has(item.id)) {
        seenExploreIds.add(item.id);
        exploreClips.push(item);
      }
    }
  }

  const totalExploreCount =
    lastPage?.total_explore_count ?? firstPage?.total_explore_count ?? 0;
  const browseCap = lastPage?.browse_cap ?? 30;
  const cappedForMindfulBrowse = Boolean(lastPage?.capped_for_mindful_browse);

  const handleRefreshLibrarySet = () => {
    setRefreshSeed(Date.now());
    exploreSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    triggerToast("Loading a fresh set of reflections");
  };

  return (
    <div className="flex flex-col w-full">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Header Intro Section (Organic & Serene) */}
      <section className="px-4 pt-2 pb-1 flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="text-[26px] leading-8.5 text-primary-dark font-bold tracking-tight">
            Library
          </span>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-high text-primary-dark text-[11px] leading-3.5 font-medium">
            <MaterialIcon
              name="verified"
              className="text-[15px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
            <span>Curated &amp; Verified</span>
          </div>
        </div>
        <p className="text-base leading-6 text-on-surface-variant max-w-sm">
          Curated Islamic knowledge, verified by scholars and categorized for
          mindful learning.
        </p>
      </section>

      {/* Search Experience with Interactive Filter Clear */}
      <section className="px-4 mt-4">
        <div className="relative flex items-center w-full">
          <div className="absolute left-4 flex items-center pointer-events-none text-primary-dark/70">
            <MaterialIcon name="search" className="text-xl" />
          </div>
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setRefreshSeed(undefined);
            }}
            className="w-full h-12 pl-11 pr-12 bg-surface-container-lowest text-on-surface placeholder:text-outline text-base leading-6 rounded-full shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] focus:outline-none focus:shadow-[0_8px_24px_-4px_rgba(15,92,77,0.12)] transition-all"
            placeholder="Search by title, speaker, or topic..."
            type="text"
          />
          {searchQuery.length > 0 && (
            <button
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="absolute right-0 flex items-center justify-center w-12 h-12 rounded-full text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
              type="button"
            >
              <span className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center">
                <MaterialIcon name="close" className="text-base" />
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Interactive Filter Tabs / Quick Chips */}
      <section className="mt-4">
        <div className="flex items-center gap-1.5 px-4 overflow-x-auto no-scrollbar py-1">
          {FILTER_CHIPS.map((chip) => {
            const isActive = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => {
                  setActiveFilter(chip.id);
                  setRefreshSeed(undefined);
                }}
                className={`shrink-0 px-4 min-h-12 rounded-full text-sm leading-5 flex items-center justify-center transition-all cursor-pointer ${
                  isActive
                    ? "bg-surface-container-high text-primary-dark font-semibold shadow-2xs"
                    : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container font-medium"
                }`}
                type="button"
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Error State if Backend Fetch Fails */}
      {libraryQuery.isError && (
        <section className="px-4 mt-4">
          <ErrorState
            title="Could not load Library catalog"
            message={
              libraryQuery.error instanceof Error
                ? libraryQuery.error.message
                : "We couldn't connect right now. Please check your connection and try again."
            }
            onRetry={() => libraryQuery.refetch()}
          />
        </section>
      )}

      {/* Popular This Week (Vertical Cards with Rich Preview Visuals) */}
      <section className="mt-4 mb-2">
        <div className="px-4 flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-lg leading-6 text-on-surface font-semibold">
              Popular this week
            </span>
            <span className="w-2 h-2 rounded-full bg-secondary" />
          </div>
          <Link
            className="text-[11px] leading-3.5 text-primary-dark font-semibold flex items-center gap-0.5 hover:underline"
            href="/library/popular"
          >
            See all
            <MaterialIcon name="arrow_forward" className="text-base" />
          </Link>
        </div>

        {libraryQuery.isLoading ? (
          <div className="px-4">
            <CardSkeletonGrid count={2} columns={2} aspect="video" />
          </div>
        ) : popularClips.length === 0 ? (
          <div className="px-4">
            <p className="text-xs leading-4.5 text-on-surface-variant bg-surface-container-low rounded-xl px-3.5 py-3">
              No featured &ldquo;Popular this week&rdquo; clips match this
              filter. Explore the short clips grid below.
            </p>
          </div>
        ) : (
          /* Horizontal Snap Scroller for Vertical Video Previews */
          <div className="flex gap-3 px-4 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1">
            {popularClips.map((clip) => {
              const isSaved = clip.is_saved;
              return (
                <div
                  key={clip.id}
                  className="snap-start shrink-0 w-52.5 bg-surface-container-lowest rounded-lg p-2.5 shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col"
                >
                  <Link
                    href={`/library/watch?clip=${clip.id}&source=popular_row${
                      activeFilter !== "all" ? `&topic=${activeFilter}` : ""
                    }${
                      searchQuery.trim()
                        ? `&q=${encodeURIComponent(searchQuery.trim())}`
                        : ""
                    }`}
                    className="relative w-full h-67.5 rounded-lg overflow-hidden bg-black block group"
                  >
                    {clip.image_url ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        alt={clip.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        src={clip.image_url}
                      />
                    ) : clip.video_url ? (
                      <video
                        src={resolveCdnMediaUrl(clip.video_url)}
                        preload="metadata"
                        muted
                        playsInline
                        onMouseEnter={(e) => {
                          e.currentTarget.play().catch(() => {});
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.pause();
                          e.currentTarget.currentTime = 0;
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                        <MaterialIcon name="play_circle" className="text-3xl" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-primary-dark/90 via-primary-dark/20 to-transparent" />
                    {/* Views badge top-left */}
                    <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-xs text-white text-[10px] font-medium flex items-center gap-1">
                      <MaterialIcon name="visibility" className="text-[11px]" />
                      <span>{clip.views}</span>
                    </div>
                    {/* Clip duration badge top-right */}
                    <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-md text-on-surface text-[10px] font-semibold flex items-center gap-1 shadow-2xs">
                      <MaterialIcon
                        name="play_arrow"
                        className="text-[11px] text-primary-dark"
                      />
                      <span>{clip.duration}</span>
                    </div>
                    {/* Video Title Overlay inside scrim */}
                    <div className="absolute bottom-2.5 inset-x-2.5 flex flex-col text-on-primary">
                      <span className="text-[10px] text-primary-fixed uppercase tracking-wider font-semibold">
                        {clip.category}
                      </span>
                      <h3 className="text-[15px] leading-tight font-semibold mt-0.5 line-clamp-2">
                        {clip.title}
                      </h3>
                    </div>
                  </Link>

                  {/* Speaker Info Below Video Preview */}
                  <div className="mt-2.5 flex items-center justify-between px-1">
                    <Link
                      href={`/creator/${
                        clip.speaker_slug || resolveCreatorSlug(clip.speaker)
                      }`}
                      className="flex items-center gap-1.5 min-w-0 hover:underline"
                    >
                      <span className="text-xs leading-4 text-on-surface font-medium truncate">
                        {clip.speaker}
                      </span>
                    </Link>
                    <button
                      aria-label="Bookmark this clip"
                      onClick={() => handleToggleBookmark(clip.id)}
                      className={`transition-colors shrink-0 cursor-pointer ${
                        isSaved
                          ? "text-primary-dark"
                          : "text-outline hover:text-primary-dark"
                      }`}
                      type="button"
                    >
                      <MaterialIcon
                        name={isSaved ? "bookmark" : "bookmark_border"}
                        className="text-lg"
                        style={{
                          fontVariationSettings: isSaved
                            ? "'FILL' 1"
                            : "'FILL' 0",
                        }}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Explore Short Clips (3-Column 9:16 Reels Grid — loaded 6 by 6 for instant speed) */}
      <section ref={exploreSectionRef} className="mt-6 mb-4">
        <div className="px-4 flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-lg leading-6 text-on-surface font-semibold">
              Explore Clips
            </span>
            <span className="text-[11px] leading-3.5 text-on-surface-variant">
              Mindful discovery
            </span>
          </div>
          <div className="flex items-center gap-1 text-primary-dark text-[11px] leading-3.5 font-medium">
            <MaterialIcon name="grid_view" className="text-base" />
            <span>Reels</span>
          </div>
        </div>

        {libraryQuery.isLoading ? (
          <div className="px-1">
            <CardSkeletonGrid count={6} columns={3} aspect="reel" />
          </div>
        ) : exploreClips.length === 0 ? (
          <div className="px-4">
            <EmptyState
              icon="search"
              title="No matching reflections found"
              description="Try searching for another scholar, Surah, or topic, or reset your active filters."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchQuery("");
                setActiveFilter("all");
              }}
            />
          </div>
        ) : (
          <>
          <div className="grid grid-cols-3 gap-1 px-1">
            {exploreClips.map((reel) => (
              <div
                key={reel.id}
                className="group relative aspect-9/16 rounded-md overflow-hidden bg-black"
              >
                <Link
                  href={`/library/watch?clip=${reel.id}&source=explore${
                    activeFilter !== "all" ? `&topic=${activeFilter}` : ""
                  }${
                    searchQuery.trim()
                      ? `&q=${encodeURIComponent(searchQuery.trim())}`
                      : ""
                  }`}
                  className="block w-full h-full active:scale-[0.98] transition-transform"
                >
                  {reel.image_url ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      alt={reel.alt}
                      src={reel.image_url}
                    />
                  ) : reel.video_url ? (
                    <video
                      src={resolveCdnMediaUrl(reel.video_url)}
                      preload="metadata"
                      muted
                      playsInline
                      onMouseEnter={(e) => {
                        e.currentTarget.play().catch(() => {});
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.pause();
                        e.currentTarget.currentTime = 0;
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                      <MaterialIcon name="play_circle" className="text-3xl" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-primary-dark/85 via-transparent to-black/25" />
                  <div className="absolute top-2 right-2 text-on-primary flex items-center gap-0.5 text-[10px] font-semibold bg-primary-dark/60 backdrop-blur-xs px-1.5 py-0.5 rounded-full">
                    <MaterialIcon name="play_arrow" className="text-[11px]" />
                    <span>{reel.duration}</span>
                  </div>
                  <div className="absolute bottom-2 inset-x-2 text-on-primary flex flex-col">
                    <span className="text-[11px] font-semibold leading-tight line-clamp-2">
                      {reel.title}
                    </span>
                    <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-primary-fixed">
                      <span className="flex items-center gap-0.5">
                        <MaterialIcon name="visibility" className="text-xs" />
                        <span>{reel.views}</span>
                      </span>
                      <span className="truncate max-w-14 opacity-90">
                        {reel.speaker.split(" ").slice(-1)[0]}
                      </span>
                    </div>
                  </div>
                </Link>

                {/* Quick Bookmark Button Top-Left */}
                <button
                  type="button"
                  aria-label="Bookmark short clip"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleToggleBookmark(reel.id);
                  }}
                  className={`absolute top-2 left-2 w-6 h-6 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer ${
                    reel.is_saved
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-black/40 text-white/90 hover:bg-black/60"
                  }`}
                >
                  <MaterialIcon
                    name="bookmark"
                    filled={reel.is_saved}
                    className="text-xs"
                  />
                </button>
              </div>
            ))}
          </div>

          {/* Infinite scroll sentinel + explicit Load 6 More / Mindful Browse Cap footer */}
          <div ref={loadMoreRef} className="px-4 pt-4 pb-2 flex flex-col items-center gap-3">
            {isFetchingNextPage ? (
              <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium py-2">
                <span className="w-4 h-4 rounded-full border-2 border-primary-dark/20 border-t-primary-dark animate-spin" />
                <span>Loading 6 more reflections...</span>
              </div>
            ) : hasNextPage ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                className="min-h-12 px-5 rounded-3xl bg-surface-container text-primary-dark text-sm font-semibold flex items-center gap-2 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer"
              >
                <MaterialIcon name="expand_more" className="text-lg" />
                <span>Load 6 more clips</span>
              </button>
            ) : cappedForMindfulBrowse ? (
              <div className="w-full bg-surface-container-lowest rounded-2xl p-4 border border-surface-container-high/70 shadow-2xs text-center flex flex-col items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-surface-container text-primary-dark flex items-center justify-center">
                  <MaterialIcon name="spa" className="text-xl" />
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base leading-6 font-semibold text-on-surface">
                    Showing {exploreClips.length} curated reflections
                  </h3>
                  <p className="text-sm leading-5 text-on-surface-variant max-w-xs mx-auto">
                    To keep discovery calm and fast, Library shows up to{" "}
                    {browseCap} clips at a time (out of {totalExploreCount}{" "}
                    verified). Search or pick a topic for something specific, or
                    refresh for a new set.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRefreshLibrarySet}
                    className="min-h-12 px-5 rounded-3xl bg-primary-container text-on-primary text-sm font-semibold flex items-center gap-1.5 hover:bg-primary-dark active:scale-95 transition-all cursor-pointer"
                  >
                    <MaterialIcon name="refresh" className="text-lg" />
                    <span>Refresh for new clips</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      searchInputRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                      searchInputRef.current?.focus();
                    }}
                    className="min-h-12 px-4 rounded-3xl bg-surface-container text-primary-dark text-sm font-semibold flex items-center gap-1.5 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer"
                  >
                    <MaterialIcon name="search" className="text-lg" />
                    <span>Search Library</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          </>
        )}
      </section>
    </div>
  );
}
