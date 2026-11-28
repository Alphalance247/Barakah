"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { resolveCreatorSlug } from "@/components/profile";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import { apiRequest, isUserAuthenticated } from "@/lib/apiClient";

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
  adhkar_audio_drawer: {
    title: string;
    reciter: string;
    duration: string;
    audio_url: string;
  };
}

export type LibraryFilterId =
  | "all"
  | "clips"
  | "under_60s"
  | "duas"
  | "quran"
  | "prayer"
  | "akhlaq"
  | "seerah"
  | "tazkiyah";

export type LibrarySortId = "recent" | "popular" | "most_saved" | "shortest";

const FILTER_CHIPS: { id: LibraryFilterId; label: string; icon?: string }[] = [
  { id: "all", label: "All" },
  { id: "clips", label: "Short Clips", icon: "electric_bolt" },
  { id: "under_60s", label: "Under 1 Min", icon: "schedule" },
  { id: "duas", label: "Duas" },
  { id: "quran", label: "Quran & Tafsir" },
  { id: "prayer", label: "Prayer (Salah)" },
  { id: "akhlaq", label: "Character (Akhlaq)" },
  { id: "seerah", label: "Seerah" },
  { id: "tazkiyah", label: "Tazkiyah (Soul)" },
];

const SORT_OPTIONS: { id: LibrarySortId; label: string; icon: string }[] = [
  { id: "recent", label: "Most Recent", icon: "schedule" },
  { id: "popular", label: "Most Popular", icon: "visibility" },
  { id: "most_saved", label: "Most Saved", icon: "bookmark" },
  { id: "shortest", label: "Shortest First", icon: "electric_bolt" },
];

export function LibraryView() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<LibraryFilterId>("all");
  const [sortBy, setSortBy] = useState<LibrarySortId>("recent");
  const [isAdhkarDrawerPlaying, setIsAdhkarDrawerPlaying] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2400);
  };

  // Live TanStack Query + Axios fetch against Django `/api/v1/library`
  const libraryQuery = useQuery({
    queryKey: ["library-catalog", searchQuery.trim(), activeFilter, sortBy],
    queryFn: async () =>
      apiRequest<LibraryApiResponse>("/library", {
        method: "GET",
        params: {
          q: searchQuery.trim(),
          topic: activeFilter,
          sort_by: sortBy,
        },
      }),
  });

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
    },
  });

  const handleToggleBookmark = (clipId: string) => {
    if (!isUserAuthenticated()) {
      router.push("/auth?mode=login&next=/library");
      return;
    }
    bookmarkMutation.mutate(clipId);
  };

  const popularClips = libraryQuery.data?.popular_clips ?? [];
  const exploreClips = libraryQuery.data?.explore_clips ?? [];
  const adhkarDrawer = libraryQuery.data?.adhkar_audio_drawer ?? {
    title: "Morning Remembrance (Adhkar)",
    reciter: "Mishary Alafasy",
    duration: "8 mins",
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
        <p className="text-sm leading-5 text-on-surface-variant max-w-sm">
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-12 pl-11 pr-11 bg-surface-container-lowest text-on-surface placeholder:text-outline text-sm leading-5 rounded-full shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] focus:outline-none focus:shadow-[0_8px_24px_-4px_rgba(15,92,77,0.12)] transition-all"
            placeholder="Search by title, speaker, or topic..."
            type="text"
          />
          {searchQuery.length > 0 && (
            <button
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="absolute right-3.5 flex items-center justify-center w-6 h-6 rounded-full bg-surface-container text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
              type="button"
            >
              <MaterialIcon name="close" className="text-base" />
            </button>
          )}
        </div>
      </section>

      {/* Interactive Filter Tabs / Quick Chips (Short Clips, Under 1 Min, Topics) */}
      <section className="mt-4">
        <div className="flex items-center gap-1.5 px-4 overflow-x-auto no-scrollbar py-1">
          {FILTER_CHIPS.map((chip) => {
            const isActive = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => setActiveFilter(chip.id)}
                className={`shrink-0 px-3.5 h-8 rounded-full text-xs leading-4 flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  isActive
                    ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                    : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container font-medium"
                }`}
                type="button"
              >
                {chip.icon && (
                  <MaterialIcon
                    name={chip.icon}
                    filled={isActive}
                    className="text-[13px]"
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Sort Order Bar (Sort by Most Recent, Most Popular, Most Saved, Shortest First) */}
      <section className="px-4 mt-2.5">
        <div className="flex items-center justify-between gap-2 bg-surface-container-low/80 rounded-xl px-3 py-2 border border-surface-container-high/50">
          <div className="flex items-center gap-1.5 text-on-surface-variant shrink-0">
            <MaterialIcon name="tune" className="text-sm text-primary-dark" />
            <span className="text-[11px] leading-3.5 font-semibold">
              Sort by:
            </span>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {SORT_OPTIONS.map((opt) => {
              const isSelected = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] leading-3.5 flex items-center gap-1 shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-surface-container-lowest text-primary-dark font-bold shadow-2xs"
                      : "text-on-surface-variant hover:text-primary-dark font-medium"
                  }`}
                >
                  <MaterialIcon
                    name={opt.icon}
                    filled={isSelected}
                    className="text-xs"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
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
                : "Please ensure the Django backend server is running."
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
            href="/feed"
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
                    href="/feed"
                    className="relative w-full h-67.5 rounded-lg overflow-hidden bg-surface-container block group"
                  >
                    <img
                      alt={clip.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      src={clip.image_url}
                    />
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
                      <span
                        className="shrink-0 w-3.5 h-3.5 rounded-full bg-secondary-container flex items-center justify-center text-on-secondary-container overflow-hidden"
                        title="Verified Scholar"
                      >
                        <MaterialIcon
                          name="check"
                          className="text-[9px] leading-none font-bold"
                        />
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

      {/* Explore Short Clips (3-Column 9:16 Reels Grid from Stitch) */}
      <section className="mt-6 mb-4">
        <div className="px-4 flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-lg leading-6 text-on-surface font-semibold">
              {activeFilter === "clips"
                ? "Short Clips (≤ 90s)"
                : activeFilter === "under_60s"
                  ? "Quick Reminders (< 1m)"
                  : "Explore Clips"}
            </span>
            <span className="text-[11px] leading-3.5 text-on-surface-variant">
              {exploreClips.length} verified{" "}
              {exploreClips.length === 1 ? "clip" : "clips"}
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
              description="Try searching for another scholar, Surah, or topic, or reset your active filters and sort order."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchQuery("");
                setActiveFilter("all");
                setSortBy("recent");
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 px-1">
            {exploreClips.map((reel) => (
              <div
                key={reel.id}
                className="group relative aspect-9/16 rounded-md overflow-hidden bg-surface-container"
              >
                <Link
                  href="/feed"
                  className="block w-full h-full active:scale-[0.98] transition-transform"
                >
                  <img
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    alt={reel.alt}
                    src={reel.image_url}
                  />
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
        )}
      </section>

      {/* Scholarly Audio Player Miniature Drawer (Delight Detail) */}
      <section className="px-4 mb-6">
        <div className="p-3.5 rounded-lg bg-surface-container flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary-dark flex items-center justify-center text-on-primary shadow-2xs">
              <MaterialIcon name="graphic_eq" className="text-xl" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs leading-4 text-on-surface font-semibold">
                {adhkarDrawer.title}
              </span>
              <span className="text-[11px] leading-3.5 text-on-surface-variant">
                {isAdhkarDrawerPlaying
                  ? `Now reciting • ${adhkarDrawer.reciter}`
                  : `Continuous calm recitation • ${adhkarDrawer.duration}`}
              </span>
            </div>
          </div>
          <button
            aria-label="Play daily recitation"
            onClick={() => setIsAdhkarDrawerPlaying((prev) => !prev)}
            className="w-8 h-8 rounded-full bg-surface-container-lowest text-primary-dark flex items-center justify-center shadow-2xs active:scale-95 transition-transform cursor-pointer"
            type="button"
          >
            <MaterialIcon
              name={isAdhkarDrawerPlaying ? "pause" : "play_arrow"}
              className="text-lg"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
          </button>
        </div>
      </section>
    </div>
  );
}
