"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { SingleReelStage, type BackendFeedClip } from "@/components/feed";
import { useSingleStepReelWheel } from "@/hooks/useSingleStepReelWheel";
import { CommentsSheet } from "@/components/comments";
import { BottomNav } from "@/components/layout/BottomNav";
import { TopHeader } from "@/components/layout/TopHeader";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  EmptyState,
  ErrorState,
  LoadingSpinnerState,
} from "@/components/common/UIStates";
import { apiRequest } from "@/lib/apiClient";

export interface LibraryWatchApiResponse {
  source: string;
  context_title: string;
  back_href: string;
  total_count: number;
  initial_index: number;
  cursor: number;
  next_cursor: number | null;
  has_more: boolean;
  clips: BackendFeedClip[];
}

export interface LibraryWatchViewProps {
  focusClipId?: string;
  source?: string;
  topic?: string;
  category?: string;
  sortBy?: string;
  searchQuery?: string;
}

export function LibraryWatchView({
  focusClipId,
  source = "explore",
  topic = "all",
  category = "all",
  sortBy = "recent",
  searchQuery = "",
}: LibraryWatchViewProps) {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const hasAlignedScrollRef = useRef(false);

  const [mode, setMode] = useState<"watch" | "comments">("watch");
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [activeCommentsClip, setActiveCommentsClip] =
    useState<BackendFeedClip | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  }, []);

  const redirectToLogin = useCallback(() => {
    router.push("/auth?mode=login&next=/library");
  }, [router]);

  const watchQuery = useInfiniteQuery<LibraryWatchApiResponse>({
    queryKey: [
      "library-watch",
      focusClipId || "",
      source,
      topic,
      category,
      sortBy,
      searchQuery,
    ],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<LibraryWatchApiResponse>("/library/watch", {
        method: "GET",
        params: {
          focus_clip_id: focusClipId || undefined,
          source: source || undefined,
          topic: topic !== "all" ? topic : undefined,
          category: category !== "all" ? category : undefined,
          sort_by: sortBy || undefined,
          q: searchQuery || undefined,
          // No cursor on the first request so the server can centre the window
          // on the focused clip; later pages continue from next_cursor.
          cursor: pageParam ? (pageParam as number) : undefined,
        },
      }),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
  });

  useEffect(() => {
    hasAlignedScrollRef.current = false;
  }, [focusClipId, source, topic, category, sortBy, searchQuery]);

  const firstPage = watchQuery.data?.pages[0];

  // Jump immediately to the exact Library clip the user tapped (`initial_index`) while preserving topic swipe order
  useEffect(() => {
    if (!firstPage || firstPage.clips.length === 0 || hasAlignedScrollRef.current)
      return;

    hasAlignedScrollRef.current = true;
    const startIdx = Math.min(
      Math.max(0, firstPage.initial_index ?? 0),
      firstPage.clips.length - 1
    );
    setActiveClipIndex(startIdx);

    if (startIdx > 0) {
      requestAnimationFrame(() => {
        const container = scrollerRef.current;
        if (container && container.clientHeight > 0) {
          container.scrollTo({
            top: startIdx * container.clientHeight,
            behavior: "instant",
          });
        }
      });
    }
  }, [firstPage]);

  const visibleClips =
    watchQuery.data?.pages.flatMap((page) => page.clips) ?? [];
  const contextTitle = firstPage?.context_title || "Library";
  const backHref =
    firstPage?.back_href ||
    (source === "popular_page" ? "/library/popular" : "/library");

  // Prefetch the next window within 3 clips of the end so swiping never stalls.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = watchQuery;
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    if (activeClipIndex >= visibleClips.length - 3) {
      fetchNextPage();
    }
  }, [
    activeClipIndex,
    visibleClips.length,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

  useSingleStepReelWheel({
    scrollerRef,
    activeIndex: activeClipIndex,
    maxIndex: Math.max(0, visibleClips.length - 1),
    enabled:
      !watchQuery.isPending &&
      !watchQuery.isError &&
      mode === "watch" &&
      visibleClips.length > 0,
    rebindKey: `${source}-${visibleClips.length > 0 ? 1 : 0}`,
    onStepToIndex: setActiveClipIndex,
  });

  const handleAdvanceOrCalmEnd = (nextIdx: number) => {
    if (nextIdx >= visibleClips.length) {
      showToast(`End of ${contextTitle} • Tap video to replay`);
      return;
    }
    const container = scrollerRef.current;
    if (container) {
      container.scrollTo({
        top: nextIdx * container.clientHeight,
        behavior: "smooth",
      });
    }
    setActiveClipIndex(nextIdx);
  };

  if (watchQuery.isPending) {
    return (
      <div className="relative w-full h-dvh bg-black text-white flex flex-col items-center justify-center overflow-hidden select-none">
        <div className="w-full max-w-120 mx-auto px-6 flex flex-col items-center justify-center text-center">
          <LoadingSpinnerState
            title="Opening Topic Library..."
            description="Loading verified reminders for intentional study."
          />
        </div>
        <BottomNav activeTab="library" variant="dark" />
      </div>
    );
  }

  if (watchQuery.isError) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title={contextTitle} />
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-120 mx-auto pt-16 pb-24 px-4">
          <ErrorState
            title="Could not load Library clip"
            message={
              watchQuery.error instanceof Error
                ? watchQuery.error.message
                : "Unable to load this Library reminder right now."
            }
            onRetry={() => watchQuery.refetch()}
          />
        </main>
        <BottomNav activeTab="library" />
      </div>
    );
  }

  if (visibleClips.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title={contextTitle} />
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-120 mx-auto pt-16 pb-24 px-4">
          <EmptyState
            icon="explore"
            title="No clips found in this topic"
            description="Return to the Topic Library to browse other verified categories and reminders."
            actionLabel="Back to Library"
            actionHref={backHref}
          />
        </main>
        <BottomNav activeTab="library" />
      </div>
    );
  }

  const activeSheetClip =
    activeCommentsClip ?? visibleClips[activeClipIndex] ?? visibleClips[0];

  return (
    <div className="relative w-full h-dvh bg-black text-white overflow-hidden select-none">
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Full-Viewport Vertical Library Bookshelf Native GPU Snap Scroller (100% Quota-Exempt) */}
      <div
        ref={scrollerRef}
        className={`w-full max-w-120 mx-auto h-dvh snap-y snap-mandatory overscroll-y-contain flex flex-col bg-black no-scrollbar ${
          mode === "comments" ? "overflow-y-hidden" : "overflow-y-auto"
        }`}
      >
        {visibleClips.map((clip, idx) => (
          <SingleReelStage
            key={`library-${source}-${clip.id}-${idx}`}
            clip={clip}
            index={idx}
            isActive={idx === activeClipIndex}
            shouldPreload={
              idx === activeClipIndex || idx === activeClipIndex + 1
            }
            shouldMountVideo={Math.abs(idx - activeClipIndex) <= 1}
            preloadMode={
              idx === activeClipIndex || idx === activeClipIndex + 1
                ? "auto"
                : "metadata"
            }
            isMuted={isMuted}
            isCommentsOpen={mode === "comments" && idx === activeClipIndex}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onOpenComments={(selectedClip) => {
              setActiveCommentsClip(selectedClip);
              setMode("comments");
            }}
            onClipEndedOrCapped={() => handleAdvanceOrCalmEnd(idx + 1)}
            onShowToast={showToast}
            onRequireLogin={redirectToLogin}
            customTopBar={
              <header className="absolute top-0 inset-x-0 z-30 px-4 py-3 flex items-center justify-between gap-2">
                <Link
                  href={backHref}
                  className="px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-black/65 active:scale-95 transition-all max-w-[54%]"
                >
                  <MaterialIcon
                    name="arrow_back"
                    className="text-base shrink-0"
                  />
                  <span className="truncate">{contextTitle}</span>
                </Link>

                <div className="flex items-center gap-1.5 ml-auto shrink-0">
                  <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-primary-fixed flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums">
                    <MaterialIcon
                      name="menu_book"
                      filled
                      className="text-xs text-secondary-container"
                    />
                    <span>
                      {idx + 1} / {visibleClips.length}
                    </span>
                  </span>

                  <UserAvatarButton variant="dark" />
                </div>
              </header>
            }
          />
        ))}
      </div>

      {/* Bottom Navigation stays anchored on Library */}
      <BottomNav activeTab="library" variant="dark" />

      {mode === "comments" && activeSheetClip && (
        <CommentsSheet
          clipId={activeSheetClip.id}
          clipTitle={activeSheetClip.title || activeSheetClip.caption}
          clipScholar={activeSheetClip.scholar}
          isMuted={isMuted}
          onToggleMute={() => setIsMuted((prev) => !prev)}
          onClose={() => setMode("watch")}
        />
      )}
    </div>
  );
}
