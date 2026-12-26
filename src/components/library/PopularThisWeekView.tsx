"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { BottomNav } from "@/components/layout/BottomNav";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import { resolveCreatorSlug } from "@/components/profile";
import { apiRequest, isUserAuthenticated } from "@/lib/apiClient";
import { resolveCdnMediaUrl } from "@/lib/cdnUrl";

export interface PopularThisWeekClip {
  id: string;
  filter_category: "adhkar" | "tafsir" | "family" | "heart" | string;
  badge_label: string;
  is_top_saved: boolean;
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

export interface PopularThisWeekResponse {
  category: string;
  sort_by: "most_saved" | "latest" | string;
  total_count: number;
  period_label: string;
  verified_authentic: boolean;
  clips: PopularThisWeekClip[];
  has_more?: boolean;
  next_offset?: number | null;
}

const POPULAR_PAGE_SIZE = 6;

export type PopularFilterId =
  | "all"
  | "adhkar"
  | "tafsir"
  | "family"
  | "heart";

const POPULAR_FILTER_CHIPS: { id: PopularFilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "adhkar", label: "Daily Adhkar" },
  { id: "tafsir", label: "Quran Tafsir" },
  { id: "family", label: "Family" },
  { id: "heart", label: "Heart & Mind" },
];

export function PopularThisWeekView() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState<PopularFilterId>("all");
  const [sortBy, setSortBy] = useState<"most_saved" | "latest">("most_saved");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2400);
  };

  const popularQuery = useInfiniteQuery<PopularThisWeekResponse>({
    queryKey: ["library-popular", activeFilter, sortBy],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<PopularThisWeekResponse>("/library/popular", {
        method: "GET",
        params: {
          category: activeFilter,
          sort_by: sortBy,
          limit: POPULAR_PAGE_SIZE,
          offset: typeof pageParam === "number" ? pageParam : 0,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_offset === "number"
        ? lastPage.next_offset
        : undefined,
    staleTime: 2 * 60 * 1000,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = popularQuery;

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

  const bookmarkMutation = useMutation({
    mutationFn: (clipId: string) =>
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
        res.is_saved
          ? "Saved to your Library bookmarks"
          : "Removed from Saved"
      );
      queryClient.invalidateQueries({ queryKey: ["library-popular"] });
      queryClient.invalidateQueries({ queryKey: ["library-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const handleToggleBookmark = (clipId: string) => {
    if (!isUserAuthenticated()) {
      router.push("/auth?mode=login&next=/library/popular");
      return;
    }
    bookmarkMutation.mutate(clipId);
  };

  const handleSharePage = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.href : "/library/popular";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Popular This Week — Barakah",
          text: "The most beneficial and shared reminders over the past 7 days, verified authentic.",
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      triggerToast("Link copied to clipboard");
    }
  };

  const pages = popularQuery.data?.pages ?? [];
  const firstPage = pages[0];
  const clips: PopularThisWeekClip[] = [];
  const seenClipIds = new Set<string>();
  for (const page of pages) {
    for (const c of page.clips) {
      if (!seenClipIds.has(c.id)) {
        seenClipIds.add(c.id);
        clips.push(c);
      }
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Top Stack Header per Stitch (b253d10eb8cf4c91b483fa9e8ca7392a) */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
          <div className="flex items-center gap-1">
            <Link
              href="/library"
              aria-label="Back to Library"
              className="w-12 h-12 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <MaterialIcon name="arrow_back" className="text-[22px]" />
            </Link>
          </div>
          <div className="flex-1 text-center">
            <h1 className="text-lg leading-6 font-semibold text-on-surface tracking-tight truncate px-2">
              Popular This Week
            </h1>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={handleSharePage}
              className="min-w-12 min-h-12 px-4 flex items-center justify-center rounded-full bg-primary-container text-on-primary text-sm font-semibold shadow-2xs hover:bg-primary-dark transition-colors cursor-pointer"
            >
              <span>Share</span>
            </button>
            <UserAvatarButton variant="light" />
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-28 bg-surface">
        <div className="flex flex-col w-full pb-6">
          {/* Past 7 Days Verified Authentic Banner with Sort Toggle */}
          <div className="px-4 pt-2 pb-4">
            <div className="bg-surface-container rounded-xl p-4 flex items-start justify-between gap-2.5 shadow-2xs">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
                  <MaterialIcon name="auto_awesome" className="text-xl" />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[11px] leading-3.5 font-semibold">
                      {firstPage?.period_label ?? "Past 7 Days"}
                    </span>
                    <span className="text-[11px] leading-3.5 font-medium text-on-surface-variant">
                      Verified Authentic
                    </span>
                  </div>
                  <p className="text-base leading-6 text-on-surface-variant">
                    The most beneficial and shared reminders over the past 7
                    days, verified authentic.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Sort reminders"
                onClick={() =>
                  setSortBy((prev) =>
                    prev === "most_saved" ? "latest" : "most_saved"
                  )
                }
                className="shrink-0 min-h-12 px-3 rounded-xl bg-surface-container-lowest text-on-surface flex items-center gap-1.5 shadow-2xs active:scale-95 transition-transform cursor-pointer"
              >
                <MaterialIcon
                  name="tune"
                  className="text-lg text-primary-dark"
                />
                <span className="text-sm leading-5 font-semibold">
                  {sortBy === "most_saved" ? "Most Saved" : "Latest"}
                </span>
              </button>
            </div>
          </div>

          {/* Sticky Horizontal Filter Chips */}
          <div className="sticky top-16 z-30 bg-surface/95 backdrop-blur-md px-4 py-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {POPULAR_FILTER_CHIPS.map((chip) => {
                const isActive = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={`shrink-0 min-h-12 px-4 rounded-full text-sm leading-5 font-medium shadow-2xs transition-all cursor-pointer ${
                      isActive
                        ? "bg-primary-container text-on-primary font-semibold"
                        : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Error State */}
          {popularQuery.isError && (
            <div className="px-4 pt-4">
              <ErrorState
                title="Could not load Popular This Week"
                message={
                  popularQuery.error instanceof Error
                    ? popularQuery.error.message
                    : "Unable to load weekly popular reminders right now."
                }
                onRetry={() => popularQuery.refetch()}
              />
            </div>
          )}

          {/* Loading Skeleton */}
          {popularQuery.isLoading && (
            <div className="px-4 pt-2">
              <CardSkeletonGrid count={6} columns={2} aspect="video" />
            </div>
          )}

          {/* Empty State */}
          {!popularQuery.isLoading &&
            !popularQuery.isError &&
            clips.length === 0 && (
              <div className="px-4 pt-4">
                <EmptyState
                  icon="auto_awesome"
                  title="No popular reminders in this category"
                  description="Try switching back to All categories to view this week's most saved and shared reflections."
                  actionLabel="Show All Popular"
                  onAction={() => setActiveFilter("all")}
                />
              </div>
            )}

          {/* 2-Column Popular This Week Cards Grid */}
          {!popularQuery.isLoading &&
            !popularQuery.isError &&
            clips.length > 0 && (
              <div className="grid grid-cols-2 gap-3 px-4 pt-2">
                {clips.map((clip) => (
                  <article
                    key={clip.id}
                    className="flex flex-col bg-surface-container-lowest rounded-xl p-2 shadow-2xs"
                  >
                    <div className="relative w-full aspect-3/4 rounded-lg overflow-hidden bg-black group">
                      <Link
                        href={`/library/watch?clip=${clip.id}&source=popular_page${
                          activeFilter !== "all"
                            ? `&category=${activeFilter}`
                            : ""
                        }&sort_by=${sortBy}`}
                        className="block w-full h-full"
                      >
                        {clip.image_url ? (
                          <img
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            alt={clip.title}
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
                        <div className="absolute inset-0 bg-linear-to-t from-primary-dark/80 via-primary-dark/15 to-transparent pointer-events-none" />
                      </Link>

                      {/* Top-Left Rank or Category Badge */}
                      <span
                        className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] leading-3.5 font-semibold shadow-2xs pointer-events-none ${
                          clip.is_top_saved
                            ? "bg-secondary-container text-on-secondary-container"
                            : "bg-surface-container-lowest/90 text-primary-dark"
                        }`}
                      >
                        {clip.badge_label}
                      </span>

                      {/* Top-Right Duration Badge */}
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-inverse-surface/80 text-inverse-on-surface text-[11px] leading-3.5 font-medium backdrop-blur-xs pointer-events-none">
                        {clip.duration}
                      </span>

                      {/* Bottom-Right Bookmark Button */}
                      <button
                        type="button"
                        aria-label="Bookmark reminder"
                        onClick={() => handleToggleBookmark(clip.id)}
                        className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-2xs active:scale-90 transition-all cursor-pointer ${
                          clip.is_saved
                            ? "bg-primary-container text-on-primary"
                            : "bg-surface-container-lowest/90 text-primary-dark hover:bg-surface-container-lowest"
                        }`}
                      >
                        <MaterialIcon
                          name="bookmark"
                          filled={clip.is_saved}
                          className="text-[18px]"
                        />
                      </button>
                    </div>

                    {/* Title, Scholar + Verified Badge, Views */}
                    <div className="pt-2 flex flex-col gap-1 min-w-0 px-0.5">
                      <Link
                        href={`/library/watch?clip=${clip.id}&source=popular_page${
                          activeFilter !== "all"
                            ? `&category=${activeFilter}`
                            : ""
                        }&sort_by=${sortBy}`}
                        className="hover:underline"
                      >
                        <h2 className="text-sm leading-5 font-semibold text-on-surface line-clamp-2">
                          {clip.title}
                        </h2>
                      </Link>
                      <Link
                        href={`/creator/${
                          clip.speaker_slug || resolveCreatorSlug(clip.speaker)
                        }`}
                        className="flex items-center gap-1 min-w-0 hover:underline"
                      >
                        <span className="text-xs leading-4 font-medium text-on-surface-variant truncate">
                          {clip.speaker}
                        </span>
                      </Link>
                      <span className="text-[11px] leading-3.5 font-medium text-outline">
                        {clip.views}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}

          {/* Infinite scroll sentinel & Load 6 more button */}
          <div ref={loadMoreRef} className="px-4 pt-4 flex items-center justify-center">
            {isFetchingNextPage ? (
              <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium py-2">
                <span className="w-4 h-4 rounded-full border-2 border-primary-dark/20 border-t-primary-dark animate-spin" />
                <span>Loading 6 more...</span>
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
            ) : null}
          </div>

          {/* Footer Verification Guarantee */}
          <div className="px-4 pt-6 pb-4 flex items-center justify-center gap-1.5 text-on-surface-variant">
            <MaterialIcon
              name="verified_user"
              className="text-base text-primary-dark"
            />
            <span className="text-[13px] leading-4.5">
              All reminders verified for authentic citations.
            </span>
          </div>
        </div>
      </main>

      <BottomNav activeTab="library" />
    </div>
  );
}
