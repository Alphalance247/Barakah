"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SingleReelStage, type BackendFeedClip } from "@/components/feed";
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

  const watchQuery = useQuery<LibraryWatchApiResponse>({
    queryKey: [
      "library-watch",
      focusClipId || "",
      source,
      topic,
      category,
      sortBy,
      searchQuery,
    ],
    queryFn: () =>
      apiRequest<LibraryWatchApiResponse>("/library/watch", {
        method: "GET",
        params: {
          focus_clip_id: focusClipId || undefined,
          source: source || undefined,
          topic: topic !== "all" ? topic : undefined,
          category: category !== "all" ? category : undefined,
          sort_by: sortBy || undefined,
          q: searchQuery || undefined,
        },
      }),
  });

  useEffect(() => {
    hasAlignedScrollRef.current = false;
  }, [focusClipId, source, topic, category, sortBy, searchQuery]);

  // Jump immediately to the exact Library clip the user tapped (`initial_index`) while preserving topic swipe order
  useEffect(() => {
    const data = watchQuery.data;
    if (!data || data.clips.length === 0 || hasAlignedScrollRef.current) return;

    hasAlignedScrollRef.current = true;
    const startIdx = Math.min(
      Math.max(0, data.initial_index ?? 0),
      data.clips.length - 1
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
  }, [watchQuery.data]);

  const visibleClips = watchQuery.data?.clips ?? [];
  const contextTitle = watchQuery.data?.context_title || "Library";
  const backHref =
    watchQuery.data?.back_href ||
    (source === "popular_page" ? "/library/popular" : "/library");

  const handleScroll = () => {
    const container = scrollerRef.current;
    if (!container || visibleClips.length === 0) return;
    const cardHeight = container.clientHeight;
    if (cardHeight <= 0) return;

    const newIndex = Math.round(container.scrollTop / cardHeight);
    if (
      newIndex !== activeClipIndex &&
      newIndex >= 0 &&
      newIndex < visibleClips.length
    ) {
      setActiveClipIndex(newIndex);
    }
  };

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

  if (mode === "comments") {
    const targetClip =
      activeCommentsClip ?? visibleClips[activeClipIndex] ?? visibleClips[0];
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title={contextTitle} />
        <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
          <CommentsSheet
            clipId={targetClip?.id}
            clipTitle={targetClip?.title || targetClip?.caption}
            onClose={() => setMode("watch")}
          />
        </main>
        <BottomNav activeTab="library" />
      </div>
    );
  }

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

  return (
    <div className="relative w-full h-dvh bg-black text-white overflow-hidden select-none">
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Full-Viewport Vertical Library Bookshelf Snap Scroller (100% Quota-Exempt) */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="w-full max-w-120 mx-auto h-dvh overflow-y-auto snap-y snap-mandatory flex flex-col bg-black no-scrollbar"
      >
        {visibleClips.map((clip, idx) => (
          <SingleReelStage
            key={`library-${source}-${clip.id}-${idx}`}
            clip={clip}
            index={idx}
            isActive={idx === activeClipIndex}
            shouldPreload={Math.abs(idx - activeClipIndex) <= 1}
            isMuted={isMuted}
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

                <div className="flex items-center gap-2 ml-auto">
                  <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-primary-fixed flex items-center gap-1">
                    <MaterialIcon
                      name="menu_book"
                      filled
                      className="text-xs text-secondary-container"
                    />
                    <span>
                      {idx + 1} of {visibleClips.length}
                    </span>
                  </span>

                  <button
                    type="button"
                    aria-label="Toggle Audio"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMuted((prev) => !prev);
                    }}
                    className="w-8 h-8 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 active:scale-95 transition-transform cursor-pointer"
                  >
                    <MaterialIcon
                      name={isMuted ? "volume_off" : "volume_up"}
                      className="text-[17px]"
                    />
                  </button>

                  <UserAvatarButton variant="dark" />
                </div>
              </header>
            }
          />
        ))}
      </div>

      {/* Bottom Navigation stays anchored on Library */}
      <BottomNav activeTab="library" variant="dark" />
    </div>
  );
}
