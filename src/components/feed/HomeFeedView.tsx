"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { AllCaughtUpView } from "./AllCaughtUpView";
import { TopicInterestsPromptSheet } from "./TopicInterestsPromptSheet";
import { CommentsSheet } from "@/components/comments";
import { BottomNav } from "@/components/layout/BottomNav";
import { TopHeader } from "@/components/layout/TopHeader";
import { resolveCreatorSlug } from "@/components/profile";
import {
  BRAND_WATERMARK,
  DAILY_WATCH_LIMIT_OPTIONS,
  MAX_CLIP_DURATION_SECONDS,
  type DailyWatchLimitOption,
} from "@/constants/barakah";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ShareSheet, type SharePayload } from "@/components/common/ShareSheet";
import { ReportClipSheet } from "@/components/moderation";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  EmptyState,
  ErrorState,
  VideoStreamStatusOverlay,
} from "@/components/common/UIStates";
import {
  apiRequest,
  getCookieAuthUser,
  isUserAuthenticated,
  updateCookieAuthUser,
} from "@/lib/apiClient";
import { resolveCdnMediaUrl } from "@/lib/cdnUrl";
import { syncCreatorFollowInCaches } from "@/lib/followSync";
import {
  isConstrainedNetwork,
  prefetchUpcomingClips,
} from "@/lib/videoPrefetch";
import {
  useRealtimeInteractions,
  type RealtimeInteractionEvent,
} from "@/hooks/useRealtimeInteractions";
import { useSingleStepReelWheel } from "@/hooks/useSingleStepReelWheel";

export interface BackendFeedClip {
  id: string;
  slot_index?: number;
  title?: string;
  video_src: string;
  cdn_video_src?: string;
  hls_url?: string;
  poster_url: string;
  media_type?: "VIDEO" | "IMAGE";
  media_urls?: string[];
  aspect_ratio?: string;
  scholar: string;
  scholar_slug: string;
  speaker_citation?: string;
  topic_label?: string;
  is_own_upload?: boolean;
  is_verified?: boolean;
  institute: string;
  avatar: string;
  arabic_ayah: string;
  ayah_ref: string;
  caption: string;
  tags: string[];
  likes_count: number;
  comments_count: number;
  saves_count: number;
  reshares_count?: number;
  is_liked?: boolean;
  is_saved?: boolean;
  is_reshared?: boolean;
  is_following?: boolean;
  duration_seconds?: number;
  max_duration_seconds: number;
}

export interface FiniteFeedApiResponse {
  tab: "explore" | "following";
  daily_limit: number;
  extra_quota_granted: number;
  max_daily_extra_quota?: number;
  can_extend_today?: boolean;
  effective_limit: number;
  watched_today: number;
  carried_watched_count?: number;
  remaining_today: number;
  total_deck_count?: number;
  cursor?: number;
  next_cursor?: number | null;
  has_more?: boolean;
  resume_slot_index?: number;
  initial_local_index?: number;
  is_caught_up: boolean;
  fajr_cycle_date: string;
  cdn_enabled: boolean;
  max_clip_duration_seconds: number;
  reset_time_label: string;
  clips: BackendFeedClip[];
}

const FEED_PAGE_SIZE = 10;

// Session-wide audio unlock tracker: once the user performs any tap/click/key gesture,
// every active video plays unmuted automatically without ever falling back to silent mode.
let sessionAudioUnlocked = false;
const audioUnlockSubscribers = new Set<() => void>();
let globalAudioListenersAttached = false;

function markSessionAudioUnlocked() {
  if (sessionAudioUnlocked) return;
  sessionAudioUnlocked = true;
  audioUnlockSubscribers.forEach((cb) => cb());
}

function ensureGlobalAudioUnlockListeners() {
  if (typeof window === "undefined" || globalAudioListenersAttached) return;
  globalAudioListenersAttached = true;
  const onGesture = () => {
    markSessionAudioUnlocked();
    window.removeEventListener("pointerdown", onGesture, true);
    window.removeEventListener("touchend", onGesture, true);
    window.removeEventListener("keydown", onGesture, true);
  };
  window.addEventListener("pointerdown", onGesture, {
    capture: true,
    passive: true,
  });
  window.addEventListener("touchend", onGesture, {
    capture: true,
    passive: true,
  });
  window.addEventListener("keydown", onGesture, { capture: true });
}

// Module-level session memory so navigating away (`/profile`, `/saved`) and returning
// restores your exact scroll slot immediately without losing earlier clips in the deck
const savedScrollIndexByTab: Record<"explore" | "following", number | null> = {
  explore: null,
  following: null,
};

function formatCompactCount(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(".0", "")}k`;
  }
  return String(num);
}

/**
 * Instagram Reels-inspired dark shimmer + dual-ring spinner slide shown
 * during initial load or if a user fast-scrolls to the end of a 10-clip batch
 * on a slow connection while the next 10 clips are streaming in.
 */
function InstagramReelShimmerSlide({
  label = "Loading next reflections...",
  onRetry,
}: {
  label?: string;
  onRetry?: () => void;
}) {
  const [isSlowLoad, setIsSlowLoad] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsSlowLoad(true);
    }, 7500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      style={{ scrollSnapStop: "always" }}
      className="snap-start snap-always shrink-0 relative w-full h-dvh overflow-hidden bg-black select-none flex flex-col justify-between"
    >
      {/* Subtle Ambient Shimmer Backdrop */}
      <div className="absolute inset-0 bg-linear-to-b from-zinc-900/90 via-zinc-950 to-black animate-pulse" />

      {/* Top Header Skeleton */}
      <div className="relative z-10 px-4 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="h-4 w-16 rounded-full bg-white/12 animate-pulse" />
          <div className="h-4 w-14 rounded-full bg-white/18 animate-pulse" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-white/10 animate-pulse" />
          <div className="w-8 h-8 rounded-full bg-white/10 animate-pulse" />
          <div className="w-8 h-8 rounded-full bg-white/14 animate-pulse" />
        </div>
      </div>

      {/* Center Instagram-Style Crisp Spinner */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="relative w-11 h-11 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-white/15" />
          <span className="absolute inset-0 rounded-full border-2 border-t-secondary-container border-r-primary-fixed border-b-transparent border-l-transparent animate-spin" />
        </div>
        <span className="text-xs font-medium text-white/75 tracking-wide">
          {isSlowLoad ? "Slow connection — still loading..." : label}
        </span>
        {isSlowLoad && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 px-4 py-1.5 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Retry now
          </button>
        )}
      </div>

      {/* Right Action Rail & Bottom Creator Caption Shimmer Skeletons */}
      <div className="relative z-10 pb-24 px-4 flex items-end justify-between">
        <div className="flex flex-col gap-2.5 w-[72%]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-white/15 animate-pulse shrink-0" />
            <div className="flex flex-col gap-1.5 flex-1">
              <div className="h-3.5 w-28 rounded-full bg-white/18 animate-pulse" />
              <div className="h-2.5 w-20 rounded-full bg-white/10 animate-pulse" />
            </div>
          </div>
          <div className="h-3 w-full rounded-full bg-white/14 animate-pulse" />
          <div className="h-3 w-3/4 rounded-full bg-white/10 animate-pulse" />
        </div>

        <div className="flex flex-col items-center gap-4 pr-0.5">
          <div className="w-11 h-11 rounded-full bg-white/12 animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-white/12 animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-white/12 animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-white/12 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export interface SingleReelStageProps {
  clip: BackendFeedClip;
  index: number;
  isActive: boolean;
  shouldPreload: boolean;
  shouldMountVideo?: boolean;
  preloadMode?: "auto" | "metadata" | "none";
  isMuted: boolean;
  isCommentsOpen?: boolean;
  feedTab?: "following" | "explore";
  remainingQuotaBadge?: string;
  customTopBar?: React.ReactNode;
  onChangeFeedTab?: (tab: "following" | "explore") => void;
  onToggleMute?: () => void;
  onOpenComments: (clip: BackendFeedClip) => void;
  onOpenReport?: (clip: BackendFeedClip) => void;
  onClipWatched?: (clipId: string, slotIndex?: number) => void;
  onClipEndedOrCapped: () => void;
  onShowToast: (msg: string) => void;
  onRequireLogin: () => void;
}

export function SingleReelStage({
  clip,
  isActive,
  shouldPreload,
  shouldMountVideo = true,
  preloadMode,
  isMuted,
  feedTab = "explore",
  remainingQuotaBadge,
  customTopBar,
  onChangeFeedTab,
  onOpenComments,
  onOpenReport,
  onClipWatched,
  onClipEndedOrCapped,
  onShowToast,
  onRequireLogin,
}: SingleReelStageProps) {
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const hasEndedRef = useRef(false);
  const hasReportedWatchedRef = useRef(false);
  const maxWatchedSecondsRef = useRef(0);
  const onClipWatchedRef = useRef(onClipWatched);
  const isActiveRef = useRef(isActive);
  const isMutedRef = useRef(isMuted);
  const pendingPlayOnCanPlayRef = useRef(false);
  const hlsFallbackActiveRef = useRef(false);
  const waitingTimerRef = useRef<number | null>(null);
  const lastTimeUpdateRef = useRef<number>(-1);
  const endBumperTimerRef = useRef<number | null>(null);
  const endBumperActiveRef = useRef(false);

  useEffect(() => {
    onClipWatchedRef.current = onClipWatched;
    isActiveRef.current = isActive;
    isMutedRef.current = isMuted;
  }, [onClipWatched, isActive, isMuted]);

  useEffect(() => {
    return () => {
      if (endBumperTimerRef.current !== null) {
        window.clearTimeout(endBumperTimerRef.current);
        endBumperTimerRef.current = null;
      }
    };
  }, []);

  const clearWaitingTimer = useCallback(() => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearWaitingTimer();
    };
  }, [clearWaitingTimer]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [showPlayBadge, setShowPlayBadge] = useState(false);
  const [autoplayMutedByBrowser, setAutoplayMutedByBrowser] = useState(false);
  const [isPortraitVideo, setIsPortraitVideo] = useState(true);
  const [manualFramingOverride, setManualFramingOverride] = useState<
    "fill" | "fit" | null
  >(null);
  const [actualDuration, setActualDuration] = useState<number>(
    Math.min(
      clip.duration_seconds || MAX_CLIP_DURATION_SECONDS,
      MAX_CLIP_DURATION_SECONDS,
    ),
  );
  const [progressPercent, setProgressPercent] = useState(0);
  const [showEndBumper, setShowEndBumper] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTimeSeconds, setScrubTimeSeconds] = useState(0);
  const isScrubbingRef = useRef(false);
  const wasPlayingBeforeScrubRef = useRef(false);
  const lastLiveSeekMsRef = useRef(0);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);

  const clearEndBumper = useCallback(() => {
    if (endBumperTimerRef.current !== null) {
      window.clearTimeout(endBumperTimerRef.current);
      endBumperTimerRef.current = null;
    }
    endBumperActiveRef.current = false;
    setShowEndBumper(false);
  }, []);

  const triggerEndBumperAndReplay = useCallback(
    (vid: HTMLVideoElement | null) => {
      if (!vid || !isActiveRef.current || endBumperActiveRef.current) return;
      endBumperActiveRef.current = true;
      hasEndedRef.current = true;
      setProgressPercent(100);
      setShowEndBumper(true);
      vid.pause();

      if (endBumperTimerRef.current !== null) {
        window.clearTimeout(endBumperTimerRef.current);
      }
      endBumperTimerRef.current = window.setTimeout(() => {
        endBumperTimerRef.current = null;
        endBumperActiveRef.current = false;
        setShowEndBumper(false);

        const activeVid = videoRef.current;
        if (!activeVid || !isActiveRef.current) return;
        activeVid.currentTime = 0;
        lastTimeUpdateRef.current = 0;
        hasEndedRef.current = false;
        setProgressPercent(0);
        setIsPlaying(true);
        activeVid.play().catch(() => {});
      }, BRAND_WATERMARK.outroDurationMs);
    },
    [],
  );

  const [isLiked, setIsLiked] = useState(Boolean(clip.is_liked));
  const [likesCount, setLikesCount] = useState(clip.likes_count);
  const [isBookmarked, setIsBookmarked] = useState(Boolean(clip.is_saved));
  const [savesCount, setSavesCount] = useState(clip.saves_count);
  const [isReshared, setIsReshared] = useState(Boolean(clip.is_reshared));
  const [resharesCount, setResharesCount] = useState(clip.reshares_count ?? 0);
  const [commentsCount, setCommentsCount] = useState(clip.comments_count);
  const [isFollowing, setIsFollowing] = useState(Boolean(clip.is_following));
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [streamState, setStreamState] = useState<
    "ready" | "buffering" | "network-error"
  >("ready");
  const [isSlowBuffering, setIsSlowBuffering] = useState(false);
  const [streamTimedOut, setStreamTimedOut] = useState(false);

  const clipSyncKey = `${clip.id}|${Boolean(clip.is_liked)}|${clip.likes_count}|${Boolean(clip.is_saved)}|${clip.saves_count}|${Boolean(clip.is_reshared)}|${clip.reshares_count ?? 0}|${clip.comments_count}|${Boolean(clip.is_following)}`;
  const [prevClipSyncKey, setPrevClipSyncKey] = useState(clipSyncKey);
  if (clipSyncKey !== prevClipSyncKey) {
    setPrevClipSyncKey(clipSyncKey);
    setIsLiked(Boolean(clip.is_liked));
    setLikesCount(clip.likes_count);
    setIsBookmarked(Boolean(clip.is_saved));
    setSavesCount(clip.saves_count);
    setIsReshared(Boolean(clip.is_reshared));
    setResharesCount(clip.reshares_count ?? 0);
    setCommentsCount(clip.comments_count);
    setIsFollowing(Boolean(clip.is_following));
  }

  // Listen for real-time WebSocket / BroadcastChannel updates on this clip
  useRealtimeInteractions(
    isActive ? clip.id : undefined,
    useCallback(
      (ev: RealtimeInteractionEvent) => {
        if (ev.clip_id !== clip.id) return;
        if (
          ev.type === "clip_liked" &&
          typeof ev.payload.likes_count === "number"
        ) {
          setLikesCount(ev.payload.likes_count);
        } else if (
          ev.type === "clip_reshared" &&
          typeof ev.payload.reshares_count === "number"
        ) {
          setResharesCount(ev.payload.reshares_count);
        } else if (
          (ev.type === "comment_created" || ev.type === "comment_deleted") &&
          typeof ev.payload.comments_count === "number"
        ) {
          setCommentsCount(ev.payload.comments_count);
        }
      },
      [clip.id],
    ),
  );

  const syncEffectiveDuration = useCallback((): number => {
    const vid = videoRef.current;
    if (vid && Number.isFinite(vid.duration) && vid.duration > 0.5) {
      const effective = Math.min(vid.duration, MAX_CLIP_DURATION_SECONDS);
      setActualDuration(effective);
      return effective;
    }
    return actualDuration;
  }, [actualDuration]);

  // High-precision 60fps progress bar loop so the tracking line fills 0% -> 100% with zero gap
  useEffect(() => {
    if (!isActive || !isPlaying) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const updateProgressLoop = () => {
      const vid = videoRef.current;
      if (vid && !vid.paused && !isScrubbingRef.current) {
        const effDuration =
          Number.isFinite(vid.duration) && vid.duration > 0.5
            ? Math.min(vid.duration, MAX_CLIP_DURATION_SECONDS)
            : actualDuration;

        const nowTime = Math.min(vid.currentTime, effDuration);
        if (nowTime > maxWatchedSecondsRef.current) {
          maxWatchedSecondsRef.current = nowTime;
        }

        if (effDuration > 0) {
          const pct = Math.min(100, Math.max(0, (nowTime / effDuration) * 100));
          setProgressPercent(pct >= 99.2 ? 100 : pct);
        }

        // Mark this deck slot watched once viewer has watched >= 50% of the clip (capped at 10s for longer clips)
        if (
          onClipWatchedRef.current &&
          !hasReportedWatchedRef.current &&
          nowTime >= Math.min(10, effDuration * 0.5)
        ) {
          hasReportedWatchedRef.current = true;
          onClipWatchedRef.current(clip.id, clip.slot_index);
        }

        // Enforce strict 3-minute (180s) cutoff or exact video end, show brief brand bumper, then auto-replay
        if (vid.currentTime >= effDuration - 0.04 && !hasEndedRef.current) {
          if (onClipWatchedRef.current && !hasReportedWatchedRef.current) {
            hasReportedWatchedRef.current = true;
            onClipWatchedRef.current(clip.id, clip.slot_index);
          }
          triggerEndBumperAndReplay(vid);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(updateProgressLoop);
    };

    rafRef.current = requestAnimationFrame(updateProgressLoop);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    isActive,
    isPlaying,
    actualDuration,
    clip.id,
    clip.slot_index,
    onClipEndedOrCapped,
    triggerEndBumperAndReplay,
  ]);

  // Synchronously unmute this active video the moment the user taps/interacts anywhere
  useEffect(() => {
    if (!isActive) return;
    ensureGlobalAudioUnlockListeners();
    const handleUnlocked = () => {
      const vid = videoRef.current;
      if (vid && !isMuted) {
        vid.muted = false;
        vid.volume = 1;
        setAutoplayMutedByBrowser(false);
        if (vid.paused && !hasEndedRef.current) {
          vid.play().catch(() => {});
        }
      }
    };
    audioUnlockSubscribers.add(handleUnlocked);
    return () => {
      audioUnlockSubscribers.delete(handleUnlocked);
    };
  }, [isActive, isMuted]);

  // Keep DOM muted state synced whenever explicit `isMuted` prop toggles
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isMuted) {
      vid.muted = true;
    } else if (sessionAudioUnlocked) {
      vid.muted = false;
      vid.volume = 1;
    }
  }, [isMuted]);

  // Sync play/pause STRICTLY when `isActive` changes (never re-triggered by metadata or profile updates)
  useEffect(() => {
    if (endBumperTimerRef.current !== null) {
      window.clearTimeout(endBumperTimerRef.current);
      endBumperTimerRef.current = null;
    }
    endBumperActiveRef.current = false;
    isScrubbingRef.current = false;
    const vid = videoRef.current;
    if (!vid) return;

    if (isActive) {
      hasEndedRef.current = false;
      maxWatchedSecondsRef.current = 0;
      pendingPlayOnCanPlayRef.current = false;
      const dur =
        Number.isFinite(vid.duration) && vid.duration > 0.5
          ? Math.min(vid.duration, MAX_CLIP_DURATION_SECONDS)
          : actualDuration;
      if (vid.currentTime >= dur - 0.1) {
        vid.currentTime = 0;
        setProgressPercent(0);
      }
      vid.muted = isMuted;
      vid.volume = 1;
      vid
        .play()
        .then(() => {
          setShowEndBumper(false);
          setIsPlaying(true);
          setIsVideoFrameReady(true);
          if (!vid.muted) {
            markSessionAudioUnlocked();
            setAutoplayMutedByBrowser(false);
          }
        })
        .catch((err) => {
          const errName = err instanceof Error ? err.name : "";
          // ONLY fall back to temporary muted playback when the browser explicitly
          // blocks unmuted autoplay (NotAllowedError). NEVER mute on AbortError
          // during fast scrolling — instead retry unmuted as soon as media can play.
          if (errName === "NotAllowedError" && !isMuted) {
            vid.muted = true;
            setAutoplayMutedByBrowser(true);
            vid
              .play()
              .then(() => {
                setIsPlaying(true);
                setIsVideoFrameReady(true);
              })
              .catch(() => setIsPlaying(false));
          } else {
            pendingPlayOnCanPlayRef.current = true;
            setIsPlaying(false);
          }
        });
    } else {
      pendingPlayOnCanPlayRef.current = false;
      // If user watched at least 2.5s before swiping away, record slot completion
      if (
        onClipWatchedRef.current &&
        !hasReportedWatchedRef.current &&
        maxWatchedSecondsRef.current >= 2.5
      ) {
        hasReportedWatchedRef.current = true;
        onClipWatchedRef.current(clip.id, clip.slot_index);
      }
      vid.pause();
      vid.currentTime = 0;
      const frameId = requestAnimationFrame(() => {
        setProgressPercent(0);
        setIsPlaying(false);
        setAutoplayMutedByBrowser(false);
      });
      return () => {
        cancelAnimationFrame(frameId);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const handleLoadedMetadata = () => {
    syncEffectiveDuration();
    const vid = videoRef.current;
    if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
      setIsPortraitVideo(vid.videoHeight >= vid.videoWidth * 1.12);
    }
    setIsVideoFrameReady(true);
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || isScrubbingRef.current) return;
    // If playback time is actively advancing, immediately clear any stale buffering spinner
    if (vid.currentTime !== lastTimeUpdateRef.current) {
      lastTimeUpdateRef.current = vid.currentTime;
      clearWaitingTimer();
      setStreamState((prev) => (prev === "ready" ? prev : "ready"));
      if (!isVideoFrameReady) {
        setIsVideoFrameReady(true);
      }
    }
    const effDuration = syncEffectiveDuration();
    if (vid.currentTime > maxWatchedSecondsRef.current) {
      maxWatchedSecondsRef.current = vid.currentTime;
    }

    if (vid.currentTime >= effDuration && !hasEndedRef.current) {
      if (onClipWatchedRef.current && !hasReportedWatchedRef.current) {
        hasReportedWatchedRef.current = true;
        onClipWatchedRef.current(clip.id, clip.slot_index);
      }
      if (isActiveRef.current && !vid.paused) {
        triggerEndBumperAndReplay(vid);
      }
      return;
    }

    if (effDuration > 0) {
      const pct = Math.min(
        100,
        Math.max(0, (vid.currentTime / effDuration) * 100),
      );
      setProgressPercent(pct >= 99.2 ? 100 : pct);
    }
  };

  const handleVideoEnded = () => {
    if (hasEndedRef.current || isScrubbingRef.current) return;
    if (onClipWatchedRef.current && !hasReportedWatchedRef.current) {
      hasReportedWatchedRef.current = true;
      onClipWatchedRef.current(clip.id, clip.slot_index);
    }
    const vid = videoRef.current;
    if (isActiveRef.current && vid) {
      triggerEndBumperAndReplay(vid);
      return;
    }
    hasEndedRef.current = true;
    setProgressPercent(100);
    setIsPlaying(false);
  };

  const formatScrubTime = (seconds: number): string => {
    const safe = Math.max(
      0,
      Math.floor(Number.isFinite(seconds) ? seconds : 0),
    );
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  const getScrubEffectiveDuration = (): number => {
    const vid = videoRef.current;
    if (vid && Number.isFinite(vid.duration) && vid.duration > 0.5) {
      return Math.min(vid.duration, MAX_CLIP_DURATION_SECONDS);
    }
    return actualDuration;
  };

  const computeScrubRatio = (clientX: number): number => {
    const track = scrubberTrackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const vid = videoRef.current;
    const effDuration = getScrubEffectiveDuration();
    if (!vid || effDuration <= 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture isn't supported on this event
    }

    const wasBumperShowing = endBumperActiveRef.current;
    clearEndBumper();
    hasEndedRef.current = false;
    wasPlayingBeforeScrubRef.current = !vid.paused || wasBumperShowing;
    isScrubbingRef.current = true;
    setIsScrubbing(true);

    if (!vid.paused) {
      vid.pause();
    }

    const ratio = computeScrubRatio(e.clientX);
    const targetTime = ratio * effDuration;
    setProgressPercent(ratio * 100);
    setScrubTimeSeconds(targetTime);
    vid.currentTime = Math.min(targetTime, Math.max(0, effDuration - 0.05));
    lastLiveSeekMsRef.current = performance.now();
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    const vid = videoRef.current;
    const effDuration = getScrubEffectiveDuration();
    if (!vid || effDuration <= 0) return;

    const ratio = computeScrubRatio(e.clientX);
    const targetTime = ratio * effDuration;
    setProgressPercent(ratio * 100);
    setScrubTimeSeconds(targetTime);

    const now = performance.now();
    if (now - lastLiveSeekMsRef.current >= 65) {
      lastLiveSeekMsRef.current = now;
      vid.currentTime = Math.min(targetTime, Math.max(0, effDuration - 0.05));
    }
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }

    const vid = videoRef.current;
    const effDuration = getScrubEffectiveDuration();
    const ratio = computeScrubRatio(e.clientX);
    isScrubbingRef.current = false;
    setIsScrubbing(false);

    if (!vid || effDuration <= 0) return;

    if (ratio >= 0.992) {
      vid.currentTime = Math.max(0, effDuration - 0.05);
      lastTimeUpdateRef.current = vid.currentTime;
      setProgressPercent(100);
      setScrubTimeSeconds(effDuration);
      if (wasPlayingBeforeScrubRef.current) {
        triggerEndBumperAndReplay(vid);
      } else {
        hasEndedRef.current = true;
        setIsPlaying(false);
      }
      return;
    }

    const finalTime = ratio * effDuration;
    vid.currentTime = finalTime;
    lastTimeUpdateRef.current = finalTime;
    hasEndedRef.current = false;
    setProgressPercent(ratio * 100);
    setScrubTimeSeconds(finalTime);

    if (wasPlayingBeforeScrubRef.current) {
      setIsPlaying(true);
      vid.play().catch(() => {});
    }
  };

  const handleScrubKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const vid = videoRef.current;
    const effDuration = getScrubEffectiveDuration();
    if (!vid || effDuration <= 0) return;

    let nextTime: number | null = null;
    if (e.key === "ArrowRight") nextTime = Math.min(effDuration - 0.05, vid.currentTime + 5);
    else if (e.key === "ArrowLeft") nextTime = Math.max(0, vid.currentTime - 5);
    else if (e.key === "Home") nextTime = 0;
    else if (e.key === "End") nextTime = Math.max(0, effDuration - 0.05);
    else return;

    e.preventDefault();
    e.stopPropagation();
    clearEndBumper();
    hasEndedRef.current = false;
    vid.currentTime = nextTime;
    lastTimeUpdateRef.current = nextTime;
    setProgressPercent((nextTime / effDuration) * 100);
    setScrubTimeSeconds(nextTime);
  };

  const handleRetryVideoStream = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    clearWaitingTimer();
    hlsFallbackActiveRef.current = true;
    setIsSlowBuffering(false);
    setStreamTimedOut(false);
    setStreamState("buffering");
    pendingPlayOnCanPlayRef.current = true;
    const fallbackUrl = resolveCdnMediaUrl(
      clip.cdn_video_src || clip.video_src,
    );
    if (fallbackUrl) {
      vid.src = fallbackUrl;
    }
    vid.load();
    vid.muted = isMutedRef.current;
    vid.volume = 1;
    vid
      .play()
      .then(() => {
        pendingPlayOnCanPlayRef.current = false;
        setIsPlaying(true);
        setIsVideoFrameReady(true);
        setStreamState("ready");
      })
      .catch((err) => {
        const errName = err instanceof Error ? err.name : "";
        if (errName === "NotAllowedError" && !isMutedRef.current) {
          vid.muted = true;
          setAutoplayMutedByBrowser(true);
          vid
            .play()
            .then(() => {
              pendingPlayOnCanPlayRef.current = false;
              setIsPlaying(true);
              setIsVideoFrameReady(true);
              setStreamState("ready");
            })
            .catch(() => {});
        }
        // For AbortError / not-ready-yet, let onCanPlay / onPlaying / onError resolve cleanly
      });
  }, [clearWaitingTimer, clip.cdn_video_src, clip.video_src]);

  // Grace period for slow mobile networks: calm hint at 8s, generous 25s timeout before Retry overlay
  useEffect(() => {
    if (!isActive || streamState !== "buffering") return;
    const isCurrentlyOffline =
      typeof navigator !== "undefined" && !navigator.onLine;
    const slowHintTimer = window.setTimeout(() => {
      setIsSlowBuffering(true);
    }, 8000);
    const timeoutTimer = window.setTimeout(
      () => {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setStreamTimedOut(false);
          setStreamState("network-error");
          return;
        }
        const vid = videoRef.current;
        if (vid && vid.readyState < 3 && vid.paused) {
          setStreamTimedOut(true);
          setStreamState("network-error");
        } else if (vid && vid.readyState >= 3) {
          setIsSlowBuffering(false);
          setStreamTimedOut(false);
          setStreamState("ready");
        }
      },
      isCurrentlyOffline ? 0 : 25000,
    );
    return () => {
      window.clearTimeout(slowHintTimer);
      window.clearTimeout(timeoutTimer);
    };
  }, [isActive, streamState]);

  useEffect(() => {
    if (!isActive) return;
    const handleOnline = () => {
      if (streamState !== "ready") {
        handleRetryVideoStream();
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [isActive, streamState, handleRetryVideoStream]);

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;

    // If tapping while the end-of-clip brand bumper is displayed, replay immediately
    if (endBumperActiveRef.current) {
      clearEndBumper();
      vid.currentTime = 0;
      lastTimeUpdateRef.current = 0;
      hasEndedRef.current = false;
      setProgressPercent(0);
      vid.muted = isMuted;
      vid.volume = 1;
      markSessionAudioUnlocked();
      setAutoplayMutedByBrowser(false);
      vid.play().catch(() => {});
      setIsPlaying(true);
      return;
    }

    // If the browser enforced muted autoplay on a cold load, first tap turns sound ON
    // immediately instead of pausing the clip.
    if (autoplayMutedByBrowser && !isMuted && !vid.paused) {
      vid.muted = false;
      vid.volume = 1;
      markSessionAudioUnlocked();
      setAutoplayMutedByBrowser(false);
      return;
    }

    if (vid.paused) {
      if (vid.currentTime >= actualDuration - 0.1) {
        vid.currentTime = 0;
        setProgressPercent(0);
        hasEndedRef.current = false;
      }
      vid.muted = isMuted;
      vid.volume = 1;
      markSessionAudioUnlocked();
      setAutoplayMutedByBrowser(false);
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }

    setShowPlayBadge(true);
    setTimeout(() => setShowPlayBadge(false), 650);
  };

  const targetScholarSlug =
    clip.scholar_slug || resolveCreatorSlug(clip.scholar);
  const cookieUser = getCookieAuthUser();
  const isOwnUpload = Boolean(
    clip.is_own_upload ||
    (cookieUser?.username &&
      cookieUser.username.toLowerCase() === targetScholarSlug.toLowerCase()),
  );

  const likeMutation = useMutation<
    {
      status: string;
      clip_id: string;
      is_liked: boolean;
      likes_count: number;
    },
    Error,
    { prevLiked: boolean; prevCount: number }
  >({
    mutationFn: () =>
      apiRequest<{
        status: string;
        clip_id: string;
        is_liked: boolean;
        likes_count: number;
      }>(`/interactions/clips/${clip.id}/like`, { method: "POST" }),
    onSuccess: (res) => {
      setIsLiked(res.is_liked);
      setLikesCount(res.likes_count);
    },
    onError: (_err, ctx) => {
      setIsLiked(ctx.prevLiked);
      setLikesCount(ctx.prevCount);
      onShowToast("Could not update like. Please try again.");
    },
  });

  const bookmarkMutation = useMutation<
    {
      status: string;
      clip_id: string;
      is_saved: boolean;
      saves_count: number;
    },
    Error,
    { prevSaved: boolean; prevCount: number }
  >({
    mutationFn: () =>
      apiRequest<{
        status: string;
        clip_id: string;
        is_saved: boolean;
        saves_count: number;
      }>(`/library/clips/${clip.id}/bookmark`, { method: "POST" }),
    onSuccess: (res) => {
      setIsBookmarked(res.is_saved);
      setSavesCount(res.saves_count);
      onShowToast(
        res.is_saved ? "Saved to your Sanctuary" : "Removed from Saved",
      );
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["library-catalog"] });
    },
    onError: (_err, ctx) => {
      setIsBookmarked(ctx.prevSaved);
      setSavesCount(ctx.prevCount);
      onShowToast("Could not update bookmark. Please try again.");
    },
  });

  const reshareMutation = useMutation<
    {
      status: string;
      clip_id: string;
      is_reshared: boolean;
      reshares_count: number;
    },
    Error,
    { prevReshared: boolean; prevCount: number }
  >({
    mutationFn: () =>
      apiRequest<{
        status: string;
        clip_id: string;
        is_reshared: boolean;
        reshares_count: number;
      }>(`/interactions/clips/${clip.id}/reshare`, { method: "POST" }),
    onSuccess: (res) => {
      setIsReshared(res.is_reshared);
      setResharesCount(res.reshares_count);
      onShowToast(
        res.is_reshared
          ? "Re-shared reflection with your community"
          : "Removed re-share",
      );
    },
    onError: (_err, ctx) => {
      setIsReshared(ctx.prevReshared);
      setResharesCount(ctx.prevCount);
      onShowToast("Could not update re-share. Please try again.");
    },
  });

  const followMutation = useMutation<
    {
      status: string;
      is_following: boolean;
    },
    Error,
    { prevFollowing: boolean }
  >({
    mutationFn: () =>
      apiRequest<{
        status: string;
        is_following: boolean;
      }>(`/profiles/creators/${targetScholarSlug}/follow`, {
        method: "POST",
        params: { action: "toggle_follow" },
      }),
    onSuccess: (res) => {
      setIsFollowing(res.is_following);
      syncCreatorFollowInCaches(
        queryClient,
        targetScholarSlug,
        res.is_following,
      );
      onShowToast(
        res.is_following
          ? `Following ${clip.scholar}`
          : `Unfollowed ${clip.scholar}`,
      );
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed", "following"] });
      queryClient.invalidateQueries({
        queryKey: ["public-creator", targetScholarSlug],
      });
    },
    onError: (_err, ctx) => {
      setIsFollowing(ctx.prevFollowing);
      syncCreatorFollowInCaches(
        queryClient,
        targetScholarSlug,
        ctx.prevFollowing,
      );
      onShowToast("Could not update follow status. Please try again.");
    },
  });

  const resolvedVideoSrc = resolveCdnMediaUrl(
    clip.cdn_video_src || clip.video_src,
  );
  const resolvedHlsSrc = clip.hls_url ? resolveCdnMediaUrl(clip.hls_url) : "";
  const resolvedPosterSrc = clip.poster_url
    ? resolveCdnMediaUrl(clip.poster_url)
    : "";

  const carouselImages = (() => {
    const rawList = Array.isArray(clip.media_urls) ? clip.media_urls : [];
    const urls = rawList
      .map((u) => resolveCdnMediaUrl(u))
      .filter((u): u is string => Boolean(u));
    if (urls.length > 0) return urls;
    if (resolvedPosterSrc) return [resolvedPosterSrc];
    if (
      resolvedVideoSrc &&
      /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(resolvedVideoSrc)
    ) {
      return [resolvedVideoSrc];
    }
    return [];
  })();

  const isImagePost =
    clip.media_type === "IMAGE" ||
    (!resolvedVideoSrc && carouselImages.length > 0) ||
    /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(resolvedVideoSrc);

  // Mark photo / carousel posts as viewed after 2.5s of active reading
  useEffect(() => {
    if (!isActive || !isImagePost || hasReportedWatchedRef.current) return;
    const timer = window.setTimeout(() => {
      if (!hasReportedWatchedRef.current) {
        hasReportedWatchedRef.current = true;
        onClipWatchedRef.current?.(clip.id, clip.slot_index);
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isActive, isImagePost, clip.id, clip.slot_index]);

  const scrollToCarouselSlide = useCallback(
    (nextIndex: number) => {
      const container = carouselRef.current;
      if (!container || carouselImages.length <= 1) return;
      const clamped = Math.max(
        0,
        Math.min(nextIndex, carouselImages.length - 1),
      );
      container.scrollTo({
        left: clamped * container.clientWidth,
        behavior: "smooth",
      });
      setCarouselIndex(clamped);
    },
    [carouselImages.length],
  );

  // Attach Adaptive Multi-Bitrate HLS (native on iOS Safari, hls.js on Chrome/Android/Desktop)
  // with instant 480p startLevel: 0 and automatic seamless fallback to progressive MP4.
  useEffect(() => {
    if (!shouldMountVideo || isImagePost) return;
    const vid = videoRef.current;
    if (!vid) return;

    let cancelled = false;
    let hlsInstance: { destroy: () => void } | null = null;
    hlsFallbackActiveRef.current = false;

    const attachMp4Fallback = (reloadAndResume = false) => {
      if (cancelled || !vid) return;
      hlsFallbackActiveRef.current = true;
      if (vid.getAttribute("src") !== resolvedVideoSrc) {
        vid.src = resolvedVideoSrc;
      }
      if (reloadAndResume) {
        clearWaitingTimer();
        setStreamState("ready");
        pendingPlayOnCanPlayRef.current = isActiveRef.current;
        vid.load();
        if (isActiveRef.current) {
          vid.muted = isMutedRef.current;
          vid.volume = 1;
          vid
            .play()
            .then(() => {
              pendingPlayOnCanPlayRef.current = false;
              setIsPlaying(true);
              setIsVideoFrameReady(true);
              setStreamState("ready");
            })
            .catch(() => {});
        }
      }
    };

    if (!resolvedHlsSrc) {
      attachMp4Fallback(false);
      return () => {
        cancelled = true;
      };
    }

    if (vid.canPlayType("application/vnd.apple.mpegurl")) {
      if (vid.getAttribute("src") !== resolvedHlsSrc) {
        vid.src = resolvedHlsSrc;
      }
      return () => {
        cancelled = true;
      };
    }

    import("hls.js")
      .then(({ default: Hls }) => {
        if (cancelled || !vid) return;
        if (!Hls.isSupported()) {
          attachMp4Fallback(true);
          return;
        }
        const hls = new Hls({
          startLevel: 0, // Start on fast 480p 2-second chunk (< 200ms TTFF), then step up to 720p/1080p
          capLevelToPlayerSize: true,
          maxBufferLength: isConstrainedNetwork() ? 6 : 12,
          maxMaxBufferLength: 20,
          backBufferLength: 4,
          enableWorker: true,
        });
        hlsInstance = hls;
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            hls.destroy();
            hlsInstance = null;
            // Seamlessly switch to faststart MP4 (e.g. if CloudFront CORS isn't enabled for .m3u8 yet)
            attachMp4Fallback(true);
          }
        });
        hls.loadSource(resolvedHlsSrc);
        hls.attachMedia(vid);
      })
      .catch(() => {
        attachMp4Fallback(true);
      });

    return () => {
      cancelled = true;
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
    };
  }, [
    shouldMountVideo,
    isImagePost,
    resolvedHlsSrc,
    resolvedVideoSrc,
    clearWaitingTimer,
  ]);

  const scholarInitial =
    clip.scholar
      .replace(/^(Sh\.|Dr\.|Ustadh|Ustadha|Mufti|Shaykha|Shaykh)\s+/i, "")
      .trim()
      .charAt(0)
      .toUpperCase() || "B";

  const shortScholarName = (() => {
    const parts = (clip.scholar || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 2) return parts.join(" ");
    const isHonorific =
      /^(sh\.|dr\.|shaykh|shaykha|sheikh|mufti|ustadh|ustadha|imam|brother|sister)$/i.test(
        parts[0],
      );
    if (isHonorific) {
      return `${parts[0]} ${parts[1]}`;
    }
    return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
  })();

  const normalizedAspect = (clip.aspect_ratio || "").trim().toLowerCase();
  const defaultCoverFill = isImagePost
    ? normalizedAspect === "fill"
    : normalizedAspect === "fill"
      ? true
      : normalizedAspect === "fit" || normalizedAspect === "1:1"
        ? false
        : isPortraitVideo;
  const shouldCoverFill =
    manualFramingOverride !== null
      ? manualFramingOverride === "fill"
      : defaultCoverFill;

  return (
    <div
      style={{ scrollSnapStop: "always" }}
      className="snap-start snap-always shrink-0 relative w-full h-dvh overflow-hidden bg-black select-none"
    >
      {isImagePost ? (
        /* Instagram-Style Single Photo or Multi-Image Swipeable Carousel */
        <div className="absolute inset-0 w-full h-[calc(100dvh-3.5rem)] bg-black">
          <div
            ref={carouselRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                const idx = Math.round(el.scrollLeft / el.clientWidth);
                if (
                  idx !== carouselIndex &&
                  idx >= 0 &&
                  idx < carouselImages.length
                ) {
                  setCarouselIndex(idx);
                }
              }
            }}
            className="w-full h-full flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {carouselImages.map((imgUrl, slideIdx) => (
              <div
                key={`${clip.id}-slide-${slideIdx}`}
                className="relative w-full h-full shrink-0 snap-center snap-always overflow-hidden flex items-center justify-center bg-black"
              >
                {!shouldCoverFill && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 overflow-hidden pointer-events-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt=""
                      className="w-full h-full object-cover scale-115 blur-2xl opacity-45 saturate-110"
                    />
                    <div className="absolute inset-0 bg-black/40" />
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl}
                  alt={
                    carouselImages.length > 1
                      ? `${clip.title || "Islamic reflection"} — slide ${slideIdx + 1} of ${carouselImages.length}`
                      : clip.title || "Islamic reflection"
                  }
                  loading={isActive || shouldPreload ? "eager" : "lazy"}
                  decoding="async"
                  className={`relative w-full h-full transition-all duration-200 ${
                    shouldCoverFill ? "object-cover" : "object-contain"
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Carousel Slide Counter Badge (Top-Right, just like Instagram) */}
          {carouselImages.length > 1 && (
            <div className="absolute top-14 right-3 z-30 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-xs font-semibold tabular-nums">
                {carouselIndex + 1} / {carouselImages.length}
              </span>
            </div>
          )}

          {/* Desktop Left/Right Carousel Navigation Arrows */}
          {carouselImages.length > 1 && carouselIndex > 0 && (
            <button
              type="button"
              aria-label="Previous image"
              onClick={(e) => {
                e.stopPropagation();
                scrollToCarouselSlide(carouselIndex - 1);
              }}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white items-center justify-center transition-all cursor-pointer"
            >
              <MaterialIcon name="chevron_left" className="text-2xl" />
            </button>
          )}
          {carouselImages.length > 1 &&
            carouselIndex < carouselImages.length - 1 && (
              <button
                type="button"
                aria-label="Next image"
                onClick={(e) => {
                  e.stopPropagation();
                  scrollToCarouselSlide(carouselIndex + 1);
                }}
                className="hidden sm:flex absolute right-16 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white items-center justify-center transition-all cursor-pointer"
              >
                <MaterialIcon name="chevron_right" className="text-2xl" />
              </button>
            )}

          {/* Carousel Pagination Dots */}
          {carouselImages.length > 1 && (
            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs"
              aria-label={`Image ${carouselIndex + 1} of ${carouselImages.length}`}
            >
              {carouselImages.map((_, dotIdx) => (
                <button
                  key={`${clip.id}-dot-${dotIdx}`}
                  type="button"
                  aria-label={`Go to image ${dotIdx + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    scrollToCarouselSlide(dotIdx);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                    dotIdx === carouselIndex
                      ? "w-4 bg-secondary-container"
                      : "w-1.5 bg-white/50 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          )}

          {/* Fill / Fit Toggle for Photo Posts */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setManualFramingOverride(shouldCoverFill ? "fit" : "fill");
            }}
            aria-label={shouldCoverFill ? "Fit full image" : "Fill screen"}
            title={shouldCoverFill ? "Fit full image" : "Fill screen"}
            className={`absolute ${carouselImages.length > 1 ? "top-24" : "top-14"} right-3 z-30 h-8 px-2.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white/90 text-[11px] font-medium flex items-center gap-1 active:scale-95 transition-all cursor-pointer`}
          >
            <MaterialIcon
              name={shouldCoverFill ? "close_fullscreen" : "open_in_full"}
              className="text-sm"
            />
            <span>{shouldCoverFill ? "Fit" : "Fill"}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Subtle Ambient Backdrop for Landscape / Square Clips (eliminates harsh dead-black bars) */}
          {!shouldCoverFill && (
            <div
              aria-hidden="true"
              className="absolute inset-0 w-full h-[calc(100dvh-3.5rem)] overflow-hidden pointer-events-none"
            >
              {clip.poster_url ? (
                <img
                  src={clip.poster_url}
                  alt=""
                  className="w-full h-full object-cover scale-115 blur-2xl opacity-50 saturate-110"
                />
              ) : (
                <div className="w-full h-full bg-[radial-gradient(ellipse_at_center,rgba(15,92,77,0.34)_0%,rgba(8,16,13,0.96)_72%)]" />
              )}
              <div className="absolute inset-0 bg-black/35" />
            </div>
          )}

          {/* Windowed Video Player: mounts at most 3 live <video> decoders (prev, current, next) to match mobile hardware limits */}
          {shouldMountVideo ? (
            <video
              ref={videoRef}
              src={resolvedHlsSrc ? undefined : resolvedVideoSrc}
              poster={clip.poster_url || undefined}
              muted={isMuted}
              playsInline
              preload={
                preloadMode ?? (isActive || shouldPreload ? "auto" : "metadata")
              }
              loop={false}
              onLoadedData={() => setIsVideoFrameReady(true)}
              onLoadedMetadata={handleLoadedMetadata}
              onDurationChange={handleLoadedMetadata}
              onWaiting={() => {
                if (!isActive) return;
                if (typeof navigator !== "undefined" && !navigator.onLine) {
                  clearWaitingTimer();
                  setStreamState("network-error");
                  return;
                }
                // Debounce buffering indicator by 450ms so brief network blips never flash a spinner
                clearWaitingTimer();
                waitingTimerRef.current = window.setTimeout(() => {
                  const vid = videoRef.current;
                  if (
                    isActiveRef.current &&
                    vid &&
                    vid.readyState < 3 &&
                    !hasEndedRef.current
                  ) {
                    setIsSlowBuffering(false);
                    setStreamTimedOut(false);
                    setStreamState("buffering");
                  }
                }, 450);
              }}
              onCanPlay={() => {
                clearWaitingTimer();
                setIsVideoFrameReady(true);
                setIsSlowBuffering(false);
                setStreamTimedOut(false);
                setStreamState("ready");
                if (isActive && pendingPlayOnCanPlayRef.current) {
                  pendingPlayOnCanPlayRef.current = false;
                  const vid = videoRef.current;
                  if (vid && vid.paused && !hasEndedRef.current) {
                    vid.muted = isMuted;
                    vid.volume = 1;
                    vid
                      .play()
                      .then(() => {
                        setIsPlaying(true);
                        if (!vid.muted) {
                          markSessionAudioUnlocked();
                          setAutoplayMutedByBrowser(false);
                        }
                      })
                      .catch((err) => {
                        const errName = err instanceof Error ? err.name : "";
                        if (errName === "NotAllowedError" && !isMuted) {
                          vid.muted = true;
                          setAutoplayMutedByBrowser(true);
                          vid
                            .play()
                            .then(() => setIsPlaying(true))
                            .catch(() => {});
                        }
                      });
                  }
                }
              }}
              onCanPlayThrough={() => {
                clearWaitingTimer();
                setIsVideoFrameReady(true);
                setStreamState("ready");
              }}
              onPlaying={() => {
                clearWaitingTimer();
                setIsVideoFrameReady(true);
                setStreamState("ready");
              }}
              onError={() => {
                clearWaitingTimer();
                const vid = videoRef.current;
                // If HLS failed before MP4 fallback ran, seamlessly switch to progressive MP4 instead of erroring
                if (
                  resolvedHlsSrc &&
                  !hlsFallbackActiveRef.current &&
                  vid &&
                  resolvedVideoSrc
                ) {
                  hlsFallbackActiveRef.current = true;
                  pendingPlayOnCanPlayRef.current = isActiveRef.current;
                  vid.src = resolvedVideoSrc;
                  vid.load();
                  if (isActiveRef.current) {
                    vid.play().catch(() => {});
                  }
                  return;
                }
                if (isActiveRef.current) {
                  setStreamState("network-error");
                }
              }}
              onTimeUpdate={handleTimeUpdate}
              onEnded={handleVideoEnded}
              className={`absolute inset-0 w-full h-[calc(100dvh-3.5rem)] transition-opacity duration-150 ${
                shouldCoverFill
                  ? "object-cover bg-black"
                  : "object-contain bg-transparent"
              } ${isVideoFrameReady ? "opacity-100" : "opacity-95"}`}
            />
          ) : (
            <div className="absolute inset-0 w-full h-[calc(100dvh-3.5rem)] bg-black">
              {clip.poster_url && (
                <img
                  src={clip.poster_url}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={`w-full h-full opacity-90 ${
                    shouldCoverFill ? "object-cover" : "object-contain"
                  }`}
                />
              )}
            </div>
          )}

          {/* Subtle Instagram/TikTok-style Floating Brand Watermark (dynamic & rebrand-proof) */}
          {isVideoFrameReady && (
            <div
              aria-hidden="true"
              className="absolute top-14 left-3 z-20 pointer-events-none select-none inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-black/35 backdrop-blur-sm border border-white/12 opacity-90"
            >
              <span className="w-5 h-5 rounded-full bg-[#FAF6EC] flex items-center justify-center p-0.5 shrink-0">
                <Image
                  src={BRAND_WATERMARK.logoSrc}
                  alt=""
                  width={16}
                  height={16}
                  className="w-full h-full object-contain"
                />
              </span>
              <span className="text-[11px] leading-none font-bold tracking-tight text-white/95">
                {BRAND_WATERMARK.name}
              </span>
              {clip.scholar_slug && (
                <span className="text-[10px] leading-none font-medium text-white/70 max-w-28 truncate">
                  @{clip.scholar_slug.replace(/^@+/, "")}
                </span>
              )}
            </div>
          )}

          {/* End-of-Video Branded Outro Bumper (~1.8s before seamless auto-replay) */}
          <div
            aria-hidden={!(isActive && showEndBumper)}
            className={`absolute inset-x-0 top-0 bottom-14 z-25 pointer-events-none flex items-center justify-center bg-black/60 backdrop-blur-md transition-opacity duration-200 ${
              isActive && showEndBumper ? "opacity-100" : "opacity-0"
            }`}
          >
            <div
              className={`flex flex-col items-center text-center px-6 transition-transform duration-200 ${
                isActive && showEndBumper ? "scale-100" : "scale-95"
              }`}
            >
              <div className="w-18 h-18 rounded-full bg-[#FAF6EC] ring-2 ring-[#D4A843]/90 shadow-xl flex items-center justify-center p-2.5 mb-3">
                <Image
                  src={BRAND_WATERMARK.logoSrc}
                  alt={BRAND_WATERMARK.name}
                  width={52}
                  height={52}
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-2xl leading-7 font-bold tracking-tight text-[#FAF6EC]">
                {BRAND_WATERMARK.name}
              </p>
              <p className="mt-1 text-xs leading-4 font-medium tracking-wide text-[#E2BE62]">
                {BRAND_WATERMARK.tagline}
              </p>
              {clip.scholar_slug && (
                <div className="mt-3 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs leading-4 font-medium text-white/90">
                  @{clip.scholar_slug.replace(/^@+/, "")}
                </div>
              )}
            </div>
          </div>

          {/* Optional Fill / Fit Toggle for Landscape, Square, or Fit-framed Clips */}
          {(!isPortraitVideo ||
            normalizedAspect === "fit" ||
            normalizedAspect === "1:1") &&
            isVideoFrameReady && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setManualFramingOverride(shouldCoverFill ? "fit" : "fill");
                }}
                aria-label={shouldCoverFill ? "Fit full video" : "Fill screen"}
                title={shouldCoverFill ? "Fit full video" : "Fill screen"}
                className="absolute top-14 right-3 z-30 h-8 px-2.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white/90 text-[11px] font-medium flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              >
                <MaterialIcon
                  name={shouldCoverFill ? "close_fullscreen" : "open_in_full"}
                  className="text-sm"
                />
                <span>{shouldCoverFill ? "Fit" : "Fill"}</span>
              </button>
            )}

          {streamState !== "ready" && (
            <VideoStreamStatusOverlay
              status={streamState}
              isSlowNetwork={streamState === "buffering" && isSlowBuffering}
              isTimeout={streamState === "network-error" && streamTimedOut}
              scholarName={clip.scholar}
              onRetry={handleRetryVideoStream}
            />
          )}
        </>
      )}

      {/* Calibrated Scrim Overlays */}
      <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/75 via-black/30 to-transparent pointer-events-none z-10" />
      <div className="absolute inset-x-0 bottom-0 h-80 bg-linear-to-t from-black/90 via-black/45 to-transparent pointer-events-none z-10" />

      {/* Top Floating Status & Action Bar */}
      {customTopBar ? (
        customTopBar
      ) : (
        <header className="absolute top-0 inset-x-0 z-30 px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 text-sm sm:text-base leading-5 select-none min-w-0">
            <button
              type="button"
              onClick={() => onChangeFeedTab?.("following")}
              className={`relative min-h-10 px-1.5 sm:px-2 flex flex-col items-center justify-center whitespace-nowrap transition-colors cursor-pointer ${
                feedTab === "following"
                  ? "text-white font-bold"
                  : "text-white/70 hover:text-white font-medium"
              }`}
            >
              <span>Following</span>
              {feedTab === "following" && (
                <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-secondary-container" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeFeedTab?.("explore")}
              className={`relative min-h-10 px-1.5 sm:px-2 flex flex-col items-center justify-center whitespace-nowrap transition-colors cursor-pointer ${
                feedTab === "explore"
                  ? "text-white font-bold"
                  : "text-white/70 hover:text-white font-medium"
              }`}
            >
              <span>Explore</span>
              {feedTab === "explore" && (
                <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-secondary-container" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
            {remainingQuotaBadge && (
              <span
                className="px-2 sm:px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] sm:text-xs leading-none font-semibold text-white/90 tabular-nums whitespace-nowrap shrink-0"
                title="Position in today's mindful reflection deck"
              >
                {remainingQuotaBadge}
              </span>
            )}

            <Link
              href="/library"
              aria-label="Search Library"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white/90 shrink-0 active:scale-95 transition-transform"
            >
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
                <MaterialIcon name="search" className="text-[18px]" />
              </span>
            </Link>

            <UserAvatarButton variant="dark" />
          </div>
        </header>
      )}

      {/* Subtle Tap-for-Sound Pill — only shown if browser enforced muted cold-load autoplay */}
      {!isImagePost && isActive && autoplayMutedByBrowser && !isMuted && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const vid = videoRef.current;
            if (vid) {
              vid.muted = false;
              vid.volume = 1;
              if (vid.paused) {
                vid.play().catch(() => {});
              }
            }
            markSessionAudioUnlocked();
            setAutoplayMutedByBrowser(false);
          }}
          className="absolute top-14 left-1/2 -translate-x-1/2 z-35 min-h-10 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-white text-xs font-semibold shadow-lg flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
        >
          <MaterialIcon
            name="volume_off"
            className="text-base text-secondary-container"
          />
          <span>Tap for sound</span>
        </button>
      )}

      {/* Central Micro Play/Pause Delight Hotspot (Video Reels only so photo carousels swipe freely) */}
      {!isImagePost && (
        <div
          onClick={handleTogglePlay}
          className="absolute inset-x-0 top-14 bottom-16 flex items-center justify-center cursor-pointer z-15"
        >
          <div
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white transition-all duration-300 pointer-events-none shadow-2xl border border-white/15 ${
              showPlayBadge || !isPlaying
                ? "opacity-100 scale-100"
                : "opacity-0 scale-75"
            }`}
          >
            <MaterialIcon
              name={isPlaying ? "pause" : "play_arrow"}
              className="text-3xl sm:text-4xl"
            />
          </div>
        </div>
      )}

      {/* Right Edge Floating Action Rail */}
      <aside className="absolute right-2.5 sm:right-3 bottom-17 z-30 flex flex-col items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const prevLiked = isLiked;
            const prevCount = likesCount;
            const nextLiked = !prevLiked;
            setIsLiked(nextLiked);
            setLikesCount(Math.max(0, prevCount + (nextLiked ? 1 : -1)));
            likeMutation.mutate({ prevLiked, prevCount });
          }}
          className="min-w-10 min-h-10 flex flex-col items-center justify-center group focus:outline-none cursor-pointer"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon
              name="favorite"
              className={`text-xl sm:text-2xl drop-shadow-md transition-colors ${
                isLiked ? "text-error" : ""
              }`}
              style={{
                fontVariationSettings: isLiked ? "'FILL' 1" : "'FILL' 0",
              }}
            />
          </div>
          <span className="text-[11px] leading-3.5 text-white mt-0.5 drop-shadow-md font-semibold tracking-tight">
            {formatCompactCount(likesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(clip)}
          className="min-w-10 min-h-10 flex flex-col items-center justify-center group focus:outline-none cursor-pointer"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon
              name="chat_bubble"
              className="text-xl sm:text-2xl drop-shadow-md"
            />
          </div>
          <span className="text-[11px] leading-3.5 text-white mt-0.5 drop-shadow-md font-semibold tracking-tight">
            {formatCompactCount(commentsCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const prevSaved = isBookmarked;
            const prevCount = savesCount;
            const nextSaved = !prevSaved;
            setIsBookmarked(nextSaved);
            setSavesCount(Math.max(0, prevCount + (nextSaved ? 1 : -1)));
            bookmarkMutation.mutate({ prevSaved, prevCount });
          }}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full backdrop-blur-md flex items-center justify-center shadow-lg active:scale-90 transition-all duration-200 ${
              isBookmarked
                ? "bg-secondary-container/90 border border-secondary-fixed/30 text-on-secondary-container"
                : "bg-black/35 border border-white/10 text-white"
            }`}
          >
            <MaterialIcon
              name="bookmark"
              className="text-xl sm:text-2xl drop-shadow-xs"
              style={{
                fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0",
              }}
            />
          </div>
          <span
            className={`text-[11px] leading-3.5 mt-0.5 drop-shadow-md font-bold tracking-tight ${
              isBookmarked ? "text-secondary-container" : "text-white"
            }`}
          >
            {formatCompactCount(savesCount)}
          </span>
        </button>

        <button
          type="button"
          aria-label="Re-share reflection"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const prevReshared = isReshared;
            const prevCount = resharesCount;
            const nextReshared = !prevReshared;
            setIsReshared(nextReshared);
            setResharesCount(Math.max(0, prevCount + (nextReshared ? 1 : -1)));
            reshareMutation.mutate({ prevReshared, prevCount });
          }}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full backdrop-blur-md flex items-center justify-center shadow-md active:scale-90 transition-all duration-200 ${
              isReshared
                ? "bg-primary-container/95 border border-primary-fixed/40 text-primary-fixed"
                : "bg-black/35 border border-white/10 text-white"
            }`}
          >
            <MaterialIcon
              name="repeat"
              className="text-xl sm:text-2xl drop-shadow-md"
            />
          </div>
          <span
            className={`text-[11px] leading-3.5 mt-0.5 drop-shadow-md font-semibold tracking-tight ${
              isReshared ? "text-primary-fixed" : "text-white"
            }`}
          >
            {formatCompactCount(resharesCount)}
          </span>
        </button>

        <button
          type="button"
          aria-label="Share reflection"
          onClick={() => setIsShareOpen(true)}
          className="min-w-10 min-h-10 flex flex-col items-center justify-center group focus:outline-none cursor-pointer"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon
              name="share"
              className="text-xl sm:text-2xl drop-shadow-md"
            />
          </div>
          <span className="text-[11px] leading-3.5 text-white/95 mt-0.5 drop-shadow-md font-medium">
            Share
          </span>
        </button>

        {onOpenReport && !isOwnUpload && (
          <button
            type="button"
            aria-label="Report clip"
            onClick={() => {
              if (!isUserAuthenticated()) {
                onRequireLogin();
                return;
              }
              onOpenReport(clip);
            }}
            className="min-w-10 min-h-10 flex flex-col items-center justify-center group focus:outline-none cursor-pointer"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 hover:text-white shadow-md active:scale-90 transition-all duration-200">
              <MaterialIcon
                name="flag"
                className="text-xl sm:text-2xl drop-shadow-md"
              />
            </div>
            <span className="text-[11px] leading-3.5 text-white/90 mt-0.5 drop-shadow-md font-medium">
              Report
            </span>
          </button>
        )}
      </aside>

      {/* Bottom Content Overlay */}
      <div
        className={`absolute bottom-20 left-0 right-14 sm:right-16 z-25 px-3 sm:px-4 flex flex-col gap-1.5 transition-opacity duration-150 ${
          isActive && isScrubbing ? "opacity-25 pointer-events-none" : "opacity-100"
        }`}
      >
        {/* Required Topic Chip */}
        {(clip.topic_label || clip.tags?.[0]) && (
          <div className="self-start inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container/80 backdrop-blur-md border border-primary-fixed/25 text-[11px] leading-4 font-semibold text-primary-fixed tracking-wide">
            <span>
              {(clip.topic_label || clip.tags[0] || "").replace(/^#/, "")}
            </span>
          </div>
        )}

        {clip.arabic_ayah && (
          <div className="self-start px-2.5 py-1 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 flex items-center gap-2 max-w-full">
            <span
              className="font-arabic text-sm leading-6 text-secondary-fixed truncate"
              dir="rtl"
              lang="ar"
            >
              {clip.arabic_ayah}
            </span>
            {clip.ayah_ref && (
              <span className="text-[10px] leading-3.5 text-white/75 shrink-0">
                ({clip.ayah_ref})
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={`/creator/${targetScholarSlug}`}
            className="relative shrink-0 hover:opacity-90 transition-opacity"
          >
            {clip.avatar ? (
              <img
                alt={clip.scholar}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-white/40 shadow-md"
                src={clip.avatar}
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary-container text-primary-fixed border border-white/40 shadow-md flex items-center justify-center text-xs sm:text-sm font-bold">
                {scholarInitial}
              </div>
            )}
            {clip.is_verified && (
              <div
                title="Verified"
                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-secondary-container border border-black/60 flex items-center justify-center overflow-hidden"
              >
                <MaterialIcon
                  name="check"
                  className="text-[9px] leading-none text-on-secondary-container font-bold"
                />
              </div>
            )}
          </Link>

          <Link
            href={`/creator/${targetScholarSlug}`}
            className="flex flex-col min-w-0 flex-1 hover:underline decoration-white/70"
          >
            <div className="flex items-center gap-1 min-w-0">
              <span
                title={clip.scholar}
                className="text-sm sm:text-[15px] leading-5 text-white font-bold drop-shadow-xs truncate"
              >
                {shortScholarName}
              </span>
              {clip.is_verified && (
                <MaterialIcon
                  name="verified"
                  filled
                  title="Verified clip"
                  className="text-secondary-container text-sm sm:text-base drop-shadow-xs shrink-0"
                />
              )}
            </div>
            {clip.institute && (
              <span className="text-[11px] leading-3.5 text-white/75 truncate drop-shadow-xs">
                {clip.institute}
              </span>
            )}
          </Link>

          {isOwnUpload ? (
            <Link
              href="/profile"
              className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-full bg-white/15 hover:bg-white/25 text-white/90 border border-white/20 backdrop-blur-md text-xs leading-none font-medium shrink-0 whitespace-nowrap inline-flex items-center transition-colors"
            >
              You
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!isUserAuthenticated()) {
                  onRequireLogin();
                  return;
                }
                const prevFollowing = isFollowing;
                setIsFollowing(!prevFollowing);
                syncCreatorFollowInCaches(
                  queryClient,
                  targetScholarSlug,
                  !prevFollowing,
                );
                followMutation.mutate({ prevFollowing });
              }}
              className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-full bg-primary-container/85 hover:bg-primary-container text-primary-fixed border border-primary-fixed/30 backdrop-blur-md text-xs leading-none font-semibold tracking-wide active:scale-95 transition-all shrink-0 whitespace-nowrap flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <MaterialIcon
                name={isFollowing ? "check" : "add"}
                className="text-sm"
              />
              <span>{isFollowing ? "Following" : "Follow"}</span>
            </button>
          )}
        </div>

        {isCaptionExpanded ? (
          <div className="text-sm sm:text-[15px] leading-5 text-white/95 drop-shadow-md pr-1">
            <span>{clip.caption} </span>
            <button
              type="button"
              onClick={() => setIsCaptionExpanded(false)}
              className="font-semibold text-white/85 hover:text-white text-xs sm:text-sm transition-colors cursor-pointer"
            >
              See less
            </button>
          </div>
        ) : (
          <div className="flex items-baseline gap-1.5 text-sm sm:text-[15px] leading-5 text-white/95 drop-shadow-md pr-1">
            <span className="truncate">{clip.caption}</span>
            <button
              type="button"
              onClick={() => setIsCaptionExpanded(true)}
              className="font-semibold text-white/85 hover:text-white shrink-0 text-xs sm:text-sm transition-colors cursor-pointer"
            >
              See more
            </button>
          </div>
        )}
      </div>

      {/* Floating Scrub Timestamp Preview Pill (visible while dragging timeline) */}
      {!isImagePost && isActive && isScrubbing && (
        <div
          aria-live="polite"
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-35 pointer-events-none px-4 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 shadow-2xl flex items-center gap-1.5 text-sm font-semibold tabular-nums text-white"
        >
          <span className="text-secondary-container">
            {formatScrubTime(scrubTimeSeconds)}
          </span>
          <span className="text-white/45">/</span>
          <span className="text-white/80">
            {formatScrubTime(actualDuration)}
          </span>
        </div>
      )}

      {/* Sleek Touch-Draggable Scrubber Timeline Bar (Video Reels only) */}
      {!isImagePost && (
        <div
          ref={scrubberTrackRef}
          role="slider"
          tabIndex={0}
          aria-label="Seek video timeline"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, Math.round(actualDuration))}
          aria-valuenow={Math.round(
            isActive && isScrubbing
              ? scrubTimeSeconds
              : (progressPercent / 100) * actualDuration,
          )}
          aria-valuetext={`${formatScrubTime(
            isActive && isScrubbing
              ? scrubTimeSeconds
              : (progressPercent / 100) * actualDuration,
          )} of ${formatScrubTime(actualDuration)}`}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={handleScrubPointerDown}
          onPointerMove={handleScrubPointerMove}
          onPointerUp={finishScrub}
          onPointerCancel={finishScrub}
          onKeyDown={handleScrubKeyDown}
          className="absolute bottom-14 inset-x-0 pt-5 pb-1 z-30 cursor-pointer touch-none select-none group focus:outline-none"
        >
          <div
            className={`w-full rounded-full bg-white/25 transition-all duration-150 ${
              isActive && isScrubbing
                ? "h-[6px] bg-white/35"
                : "h-[3px] group-hover:h-[4px]"
            }`}
          >
            <div
              className="h-full rounded-full bg-secondary-container relative transition-none"
              style={{ width: `${progressPercent}%` }}
            >
              <span
                className={`absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 rounded-full bg-secondary-container transition-transform duration-150 ${
                  isActive && isScrubbing
                    ? "w-4 h-4 ring-4 ring-secondary-container/30 shadow-[0_0_12px_rgba(254,206,101,0.95)] scale-100 opacity-100"
                    : "w-2.5 h-2.5 shadow-[0_0_6px_rgba(254,206,101,0.85)] opacity-90 group-hover:scale-125 group-hover:opacity-100"
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Social Media Share Bottom Sheet (renders in browser top layer via native <dialog>) */}
      <ShareSheet
        isOpen={isShareOpen}
        payload={
          isShareOpen
            ? ({
                url:
                  typeof window !== "undefined"
                    ? `${window.location.origin}/clip/${encodeURIComponent(clip.id)}`
                    : `/clip/${encodeURIComponent(clip.id)}`,
                title:
                  (clip.title || "").trim() ||
                  (clip.caption || "").trim().slice(0, 90) ||
                  "Beneficial Reflection",
                topicLabel: clip.topic_label || clip.tags?.[0] || undefined,
                creatorName: clip.scholar,
                previewImageUrl:
                  carouselImages[0] ||
                  resolvedPosterSrc ||
                  `/api/og/clip/${encodeURIComponent(clip.id)}?v=2`,
                kind: isImagePost ? "image" : "video",
                durationLabel: `${Math.floor(Math.max(0, Math.round(actualDuration)) / 60)}:${String(Math.max(0, Math.round(actualDuration)) % 60).padStart(2, "0")}`,
              } satisfies SharePayload)
            : null
        }
        onClose={() => setIsShareOpen(false)}
        onShowToast={onShowToast}
      />
    </div>
  );
}

function subscribeOnlineStatus(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getClientOfflineSnapshot(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

function getServerOfflineSnapshot(): boolean {
  return false;
}

function getOrCreateGuestSessionSeed(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem("barakah_guest_feed_seed");
    if (existing) return existing;
    const fresh = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem("barakah_guest_feed_seed", fresh);
    return fresh;
  } catch {
    return `${Date.now().toString(36)}`;
  }
}

interface HomeFeedViewProps {
  initialMode?: "feed" | "comments" | "caught-up";
  focusClipId?: string;
}

export function HomeFeedView({
  initialMode = "feed",
  focusClipId,
}: HomeFeedViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"feed" | "comments" | "caught-up">(
    initialMode,
  );
  const [feedTab, setFeedTab] = useState<"following" | "explore">("explore");
  const [activeClipIndex, setActiveClipIndex] = useState<number>(
    () => savedScrollIndexByTab.explore ?? 0,
  );
  const [activeCommentsClip, setActiveCommentsClip] =
    useState<BackendFeedClip | null>(null);
  const [reportTargetClip, setReportTargetClip] =
    useState<BackendFeedClip | null>(null);
  const [guestWatchedSlots, setGuestWatchedSlots] = useState<number[]>([]);
  const [liveWatchedToday, setLiveWatchedToday] = useState<number | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const isOffline = useSyncExternalStore(
    subscribeOnlineStatus,
    getClientOfflineSnapshot,
    getServerOfflineSnapshot,
  );
  const [deckVersion, setDeckVersion] = useState(0);
  const [refreshSeedByTab, setRefreshSeedByTab] = useState<
    Record<"explore" | "following", number | undefined>
  >({ explore: undefined, following: undefined });
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const limitDialogRef = useRef<HTMLDialogElement | null>(null);
  const [showLimitUpgradeDialog, setShowLimitUpgradeDialog] = useState(false);
  const [showTopicPromptSheet, setShowTopicPromptSheet] = useState(false);
  const feedEnteredAtRef = useRef<number | null>(null);
  const maxScrolledClipRef = useRef<number>(0);
  const topicPromptTriggeredRef = useRef<boolean>(false);
  const [selectedUpgradeLimit, setSelectedUpgradeLimit] =
    useState<DailyWatchLimitOption>(50);
  const [alignedTabKey, setAlignedTabKey] = useState<string>("");
  const [appliedFocusId, setAppliedFocusId] = useState<string>("");
  const reportedSlotsRef = useRef<Set<number>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const currentRefreshSeed = refreshSeedByTab[feedTab];
  const userTimeZone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
      : "";

  // Paginated Infinite Query (10 items per request, cached in memory across tab/page navigation)
  const feedQuery = useInfiniteQuery<FiniteFeedApiResponse>({
    queryKey: [
      "home-feed",
      feedTab,
      focusClipId || "",
      currentRefreshSeed ?? 0,
    ],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      apiRequest<FiniteFeedApiResponse>("/feed", {
        method: "GET",
        params: {
          tab: feedTab,
          cursor: typeof pageParam === "number" ? pageParam : undefined,
          limit: FEED_PAGE_SIZE,
          focus_clip_id:
            pageParam === undefined && focusClipId ? focusClipId : undefined,
          refresh_seed: currentRefreshSeed,
          session_seed: isUserAuthenticated()
            ? undefined
            : getOrCreateGuestSessionSeed(),
          tz: userTimeZone || undefined,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_cursor === "number"
        ? lastPage.next_cursor
        : undefined,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  // Flatten paginated 10-clip pages while preserving strict slot uniqueness
  const allPages = feedQuery.data?.pages ?? [];
  const firstPage = allPages[0];
  const lastPage = allPages[allPages.length - 1];

  const visibleClips: BackendFeedClip[] = [];
  const seenSlots = new Set<number>();
  for (const page of allPages) {
    for (const c of page.clips) {
      const slotKey =
        typeof c.slot_index === "number" ? c.slot_index : visibleClips.length;
      if (!seenSlots.has(slotKey)) {
        seenSlots.add(slotKey);
        visibleClips.push({ ...c, slot_index: slotKey });
      }
    }
  }

  const backendCaughtUp = Boolean(firstPage?.is_caught_up);
  const totalDeckCount =
    lastPage?.total_deck_count ||
    firstPage?.effective_limit ||
    visibleClips.length;
  const totalWatchedToday = isUserAuthenticated()
    ? (liveWatchedToday ??
      lastPage?.watched_today ??
      firstPage?.watched_today ??
      0)
    : guestWatchedSlots.length;
  const resetTimeLabel = firstPage?.reset_time_label ?? "Resets daily at Fajr";

  // Compute and sync target start index cleanly during render (no synchronous setState inside effects)
  const currentTabAlignKey = `${feedTab}:${deckVersion}:${refreshSeedByTab[feedTab] ?? "init"}`;
  if (visibleClips.length > 0) {
    if (focusClipId && focusClipId !== appliedFocusId) {
      setAppliedFocusId(focusClipId);
      setAlignedTabKey(currentTabAlignKey);
      setActiveClipIndex(0);
      if (mode === "caught-up") setMode("feed");
    } else if (alignedTabKey !== currentTabAlignKey) {
      setAlignedTabKey(currentTabAlignKey);
      const rememberedIdx = savedScrollIndexByTab[feedTab];
      const serverResumeIdx = firstPage?.initial_local_index ?? 0;
      const startIdx = Math.min(
        Math.max(
          0,
          rememberedIdx !== null && rememberedIdx < visibleClips.length
            ? rememberedIdx
            : serverResumeIdx,
        ),
        visibleClips.length - 1,
      );
      setActiveClipIndex(startIdx);
    }
  }

  // Automatically unlock feed if user raised daily limit in `/profile` and returned
  if (
    mode === "caught-up" &&
    firstPage &&
    !firstPage.is_caught_up &&
    visibleClips.length > 0
  ) {
    setMode("feed");
  }

  // Apply DOM scroll offset & persist module-level scroll position after tab/focus alignment
  useEffect(() => {
    if (visibleClips.length === 0) return;
    savedScrollIndexByTab[feedTab] = activeClipIndex;
    const frameId = requestAnimationFrame(() => {
      const container = scrollerRef.current;
      if (!container || container.clientHeight <= 0) return;
      const targetTop = activeClipIndex * container.clientHeight;
      if (Math.abs(container.scrollTop - targetTop) > 4) {
        container.scrollTo({ top: targetTop, behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(frameId);
    // Align DOM position only when tab/focus alignment key changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alignedTabKey, appliedFocusId, visibleClips.length > 0]);

  const {
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
    isError: isFeedError,
    refetch: refetchFeed,
  } = feedQuery;

  // Auto-recover failed feed requests when connection returns
  useEffect(() => {
    const onOnline = () => {
      if (isFetchNextPageError && hasNextPage) {
        fetchNextPage();
      } else if (isFeedError) {
        refetchFeed();
      }
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
    };
  }, [
    isFeedError,
    isFetchNextPageError,
    hasNextPage,
    refetchFeed,
    fetchNextPage,
  ]);

  // Proactive Infinite-Scroll Prefetch: fetch next 10 clips as soon as user reaches 3 clips from the end
  useEffect(() => {
    if (
      hasNextPage &&
      !isFetchingNextPage &&
      !isFetchNextPageError &&
      visibleClips.length > 0 &&
      activeClipIndex >= Math.max(0, visibleClips.length - 3)
    ) {
      fetchNextPage();
    }
  }, [
    activeClipIndex,
    visibleClips.length,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ]);

  // Pull-to-Refresh at the top of the feed: fetches a rotated set of fresh clips without penalizing daily quota
  const handlePullToRefresh = useCallback(async () => {
    if (isRefreshingFeed) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setPullDistance(0);
      showToast("You're offline — reconnect to fetch fresh clips");
      return;
    }

    setIsRefreshingFeed(true);
    setPullDistance(62);
    try {
      const res = await apiRequest<{
        status: string;
        refresh_seed?: number;
        watched_today?: number;
        remaining_today?: number;
        is_caught_up?: boolean;
      }>("/feed/refresh", {
        method: "POST",
        params: { tab: feedTab, tz: userTimeZone || undefined },
      });

      if (res.is_caught_up) {
        if (typeof res.watched_today === "number") {
          setLiveWatchedToday(res.watched_today);
        }
        setMode("caught-up");
        showToast("You've reached today's mindful watch limit");
        return;
      }

      const nextSeed = res.refresh_seed ?? Date.now();
      await queryClient.fetchInfiniteQuery<FiniteFeedApiResponse>({
        queryKey: ["home-feed", feedTab, focusClipId || "", nextSeed],
        initialPageParam: undefined as number | undefined,
        queryFn: ({ pageParam }) =>
          apiRequest<FiniteFeedApiResponse>("/feed", {
            method: "GET",
            params: {
              tab: feedTab,
              cursor: typeof pageParam === "number" ? pageParam : undefined,
              limit: FEED_PAGE_SIZE,
              refresh_seed: nextSeed,
              session_seed: isUserAuthenticated()
                ? undefined
                : getOrCreateGuestSessionSeed(),
              tz: userTimeZone || undefined,
            },
          }),
        getNextPageParam: (lastPage) =>
          lastPage.has_more && typeof lastPage.next_cursor === "number"
            ? lastPage.next_cursor
            : undefined,
      });

      reportedSlotsRef.current.clear();
      savedScrollIndexByTab[feedTab] = 0;
      if (typeof res.watched_today === "number") {
        setLiveWatchedToday(res.watched_today);
      }
      setActiveClipIndex(0);
      setDeckVersion((v) => v + 1);
      setRefreshSeedByTab((prev) => ({ ...prev, [feedTab]: nextSeed }));
      requestAnimationFrame(() => {
        scrollerRef.current?.scrollTo({ top: 0, behavior: "instant" });
      });
      showToast("Fresh reflections loaded");
    } catch {
      showToast("Couldn't refresh right now. Check your connection.");
    } finally {
      setIsRefreshingFeed(false);
      setPullDistance(0);
    }
  }, [
    isRefreshingFeed,
    feedTab,
    focusClipId,
    userTimeZone,
    queryClient,
    showToast,
  ]);

  const handleTopPullChange = useCallback(
    (distance: number) => {
      if (isRefreshingFeed) return;
      setPullDistance(distance);
    },
    [isRefreshingFeed],
  );

  const handleTopPullRelease = useCallback(
    (distance: number) => {
      if (isRefreshingFeed) return;
      if (distance >= 58) {
        void handlePullToRefresh();
      } else {
        setPullDistance(0);
      }
    },
    [isRefreshingFeed, handlePullToRefresh],
  );

  // Idempotent slot-based watched mutation (scrolling back never double-counts)
  const markWatchedMutation = useMutation({
    mutationFn: ({
      clipId,
      slotIndex,
    }: {
      clipId: string;
      slotIndex?: number;
    }) =>
      apiRequest<{
        status: string;
        authenticated: boolean;
        already_counted?: boolean;
        watched_today?: number;
        remaining_today?: number;
        is_caught_up?: boolean;
      }>(`/feed/watched/${clipId}`, {
        method: "POST",
        params:
          typeof slotIndex === "number" ? { slot_index: slotIndex } : undefined,
      }),
    onSuccess: (res) => {
      if (typeof res.watched_today === "number") {
        setLiveWatchedToday(res.watched_today);
      }
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const handleClipWatched = useCallback(
    (clipId: string, slotIndex?: number) => {
      if (typeof slotIndex === "number") {
        if (reportedSlotsRef.current.has(slotIndex)) return;
        reportedSlotsRef.current.add(slotIndex);
      }
      if (!isUserAuthenticated() && typeof slotIndex === "number") {
        setGuestWatchedSlots((prev) =>
          prev.includes(slotIndex) ? prev : [...prev, slotIndex],
        );
      }
      markWatchedMutation.mutate({ clipId, slotIndex });

      // Near-end mindful limit upgrade prompt (at most once per Fajr cycle per tier when <= 3 clips remain)
      if (
        mode === "feed" &&
        feedTab === "explore" &&
        isUserAuthenticated() &&
        typeof slotIndex === "number"
      ) {
        const curLimit = lastPage?.daily_limit ?? firstPage?.daily_limit ?? 30;
        const curEffective =
          lastPage?.effective_limit ??
          firstPage?.effective_limit ??
          totalDeckCount;
        const higherTiers = DAILY_WATCH_LIMIT_OPTIONS.filter(
          (opt) => opt > curLimit,
        );
        const carried = firstPage?.carried_watched_count ?? 0;
        const remainingAfterThis = curEffective - (carried + slotIndex + 1);
        const cycleKey = firstPage?.fajr_cycle_date ?? "today";
        if (
          higherTiers.length > 0 &&
          curEffective >= 5 &&
          remainingAfterThis <= 3 &&
          remainingAfterThis > 0
        ) {
          const storageKey = `barakah_limit_prompt:${cycleKey}:${curLimit}`;
          let alreadyShown = false;
          try {
            alreadyShown = window.sessionStorage.getItem(storageKey) === "1";
          } catch {
            alreadyShown = false;
          }
          if (!alreadyShown) {
            try {
              window.sessionStorage.setItem(storageKey, "1");
            } catch {
              // Ignore storage errors
            }
            setSelectedUpgradeLimit(higherTiers[0]);
            setShowLimitUpgradeDialog(true);
          }
        }
      }
    },
    [
      markWatchedMutation,
      mode,
      feedTab,
      lastPage?.daily_limit,
      lastPage?.effective_limit,
      firstPage?.daily_limit,
      firstPage?.effective_limit,
      firstPage?.carried_watched_count,
      firstPage?.fajr_cycle_date,
      totalDeckCount,
    ],
  );

  // Persist +10 quota extension onto backend `DailyWatchSession` and seamlessly append newly unlocked clips below
  const extendSessionMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        status: string;
        extra_quota_granted?: number;
        effective_limit?: number;
        total_deck_count?: number;
        watched_today?: number;
        remaining_today?: number;
      }>("/feed/extend", {
        method: "POST",
        params: { extra_clips: 10, tz: userTimeZone || undefined },
      }),
    onSuccess: async () => {
      const prevVisibleCount = visibleClips.length;
      const activeQueryKey = [
        "home-feed",
        "explore",
        focusClipId || "",
        currentRefreshSeed ?? 0,
      ];

      // If user extended from the trailing "All Caught Up" slide inside the Explore scroller,
      // append clips 31..40 directly below clip 30 so they continue scrolling DOWN seamlessly.
      if (prevVisibleCount > 0 && feedTab === "explore") {
        const lastLoadedSlot =
          visibleClips[prevVisibleCount - 1]?.slot_index ??
          prevVisibleCount - 1;
        const nextCursor = lastLoadedSlot + 1;

        try {
          const appendedPage = await apiRequest<FiniteFeedApiResponse>(
            "/feed",
            {
              method: "GET",
              params: {
                tab: "explore",
                cursor: nextCursor,
                limit: FEED_PAGE_SIZE,
                refresh_seed: currentRefreshSeed,
                tz: userTimeZone || undefined,
              },
            },
          );

          if (appendedPage.clips.length > 0) {
            queryClient.setQueryData<{
              pages: FiniteFeedApiResponse[];
              pageParams: (number | undefined)[];
            }>(activeQueryKey, (old) => {
              if (!old) return old;
              const updatedPages = old.pages.map((p) => ({
                ...p,
                effective_limit: appendedPage.effective_limit,
                extra_quota_granted: appendedPage.extra_quota_granted,
                can_extend_today: appendedPage.can_extend_today,
                total_deck_count: appendedPage.total_deck_count,
                is_caught_up: false,
              }));
              return {
                pages: [...updatedPages, appendedPage],
                pageParams: [...old.pageParams, nextCursor],
              };
            });

            savedScrollIndexByTab.explore = prevVisibleCount;
            setActiveClipIndex(prevVisibleCount);
            setMode("feed");
            requestAnimationFrame(() => {
              const container = scrollerRef.current;
              if (container && container.clientHeight > 0) {
                container.scrollTo({
                  top: prevVisibleCount * container.clientHeight,
                  behavior: "smooth",
                });
              }
            });
            queryClient.invalidateQueries({ queryKey: ["my-profile"] });
            showToast(
              "Unlocked 10 more beneficial clips — scroll down to continue",
            );
            return;
          }
        } catch {
          // Fall through to full clean reload below if incremental append fails
        }
      }

      // Standalone empty Caught-Up screen or Following tab: reload cleanly starting at the newly unlocked clips
      if (feedTab === "following") {
        setFeedTab("explore");
      }
      savedScrollIndexByTab.explore = null;
      setAlignedTabKey("");
      queryClient.removeQueries({ queryKey: ["home-feed"] });
      await feedQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setMode("feed");
      showToast("Unlocked 10 more beneficial clips for today");
    },
  });

  const handleExtendDailyQuota = async () => {
    if (!isUserAuthenticated()) {
      redirectToLogin();
      return;
    }
    try {
      await extendSessionMutation.mutateAsync();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Daily extension limit reached — resets at Fajr",
      );
    }
  };

  // Upgrade permanent daily watch limit (e.g. 30 -> 50 or 75) when prompted near end of session
  const upgradeDailyLimitMutation = useMutation({
    mutationFn: (newLimit: DailyWatchLimitOption) =>
      apiRequest<{
        daily_watch_limit: number;
        effective_limit?: number;
      }>("/profiles/me/watch-limit", {
        method: "PATCH",
        data: { daily_watch_limit: newLimit },
      }),
    onSuccess: async (updatedProfile, newLimit) => {
      updateCookieAuthUser({
        daily_watch_limit: updatedProfile.daily_watch_limit,
      });
      setShowLimitUpgradeDialog(false);

      const activeQueryKey = [
        "home-feed",
        "explore",
        focusClipId || "",
        currentRefreshSeed ?? 0,
      ];
      const prevVisibleCount = visibleClips.length;

      // Seamlessly expand today's deck below the viewer's current slot without resetting scroll position
      if (prevVisibleCount > 0 && feedTab === "explore") {
        const lastLoadedSlot =
          visibleClips[prevVisibleCount - 1]?.slot_index ??
          prevVisibleCount - 1;
        const nextCursor = lastLoadedSlot + 1;
        try {
          const appendedPage = await apiRequest<FiniteFeedApiResponse>(
            "/feed",
            {
              method: "GET",
              params: {
                tab: "explore",
                cursor: nextCursor,
                limit: FEED_PAGE_SIZE,
                refresh_seed: currentRefreshSeed,
                tz: userTimeZone || undefined,
              },
            },
          );

          queryClient.setQueryData<{
            pages: FiniteFeedApiResponse[];
            pageParams: (number | undefined)[];
          }>(activeQueryKey, (old) => {
            if (!old) return old;
            const updatedPages = old.pages.map((p) => ({
              ...p,
              daily_limit: appendedPage.daily_limit,
              effective_limit: appendedPage.effective_limit,
              total_deck_count: appendedPage.total_deck_count,
              is_caught_up: false,
            }));
            if (appendedPage.clips.length > 0) {
              return {
                pages: [...updatedPages, appendedPage],
                pageParams: [...old.pageParams, nextCursor],
              };
            }
            return {
              pages: updatedPages,
              pageParams: old.pageParams,
            };
          });
          queryClient.invalidateQueries({ queryKey: ["my-profile"] });
          showToast(`Daily limit upgraded to ${newLimit} clips / day`);
          return;
        } catch {
          // Fall through to clean invalidation if incremental append fails
        }
      }

      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      showToast(`Daily limit upgraded to ${newLimit} clips / day`);
    },
    onError: (err) => {
      showToast(
        err instanceof Error
          ? err.message
          : "Could not update your daily limit right now.",
      );
    },
  });

  // Near-end mindful limit upgrade prompt: triggers once per Fajr cycle per limit tier when <= 3 clips remain
  const currentDailyLimit =
    lastPage?.daily_limit ?? firstPage?.daily_limit ?? 30;
  const fajrCycleKey = firstPage?.fajr_cycle_date ?? "today";
  const higherLimitOptions = DAILY_WATCH_LIMIT_OPTIONS.filter(
    (opt) => opt > currentDailyLimit,
  );

  const dismissLimitPromptForToday = useCallback(() => {
    setShowLimitUpgradeDialog(false);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          `barakah_limit_prompt:${fajrCycleKey}:${currentDailyLimit}`,
          "1",
        );
      } catch {
        // Ignore storage errors
      }
    }
  }, [fajrCycleKey, currentDailyLimit]);

  // Synchronize native <dialog> top-layer modal open/close state cleanly (Modern Web Guidance)
  useEffect(() => {
    const dialog = limitDialogRef.current;
    if (!dialog) return;
    if (showLimitUpgradeDialog && !dialog.open) {
      dialog.showModal();
    } else if (!showLimitUpgradeDialog && dialog.open) {
      dialog.close();
    }
  }, [showLimitUpgradeDialog]);

  // Network-aware lookahead prefetching: warm next 1-2 clips' posters + first HLS/MP4 chunk
  useEffect(() => {
    if (mode !== "feed" || visibleClips.length === 0) return;
    prefetchUpcomingClips(visibleClips, activeClipIndex, resolveCdnMediaUrl);
  }, [mode, activeClipIndex, visibleClips.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const redirectToLogin = useCallback(() => {
    router.push("/auth?mode=login&next=/feed");
  }, [router]);

  const handleStepToIndex = useCallback(
    (nextIndex: number) => {
      if (visibleClips.length === 0 || nextIndex < 0) return;
      if (nextIndex >= visibleClips.length) {
        const finalClip = visibleClips[visibleClips.length - 1];
        if (!hasNextPage && finalClip) {
          handleClipWatched(finalClip.id, finalClip.slot_index);
        } else if (hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
        setActiveClipIndex(visibleClips.length);
      } else {
        savedScrollIndexByTab[feedTab] = nextIndex;
        setActiveClipIndex(nextIndex);
      }
    },
    [
      visibleClips,
      hasNextPage,
      isFetchingNextPage,
      handleClipWatched,
      fetchNextPage,
      feedTab,
    ],
  );

  const dismissTopicPrompt = useCallback(() => {
    setShowTopicPromptSheet(false);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          "barakah_topic_prompt_dismissed_at",
          String(Date.now()),
        );
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (feedEnteredAtRef.current === null) {
      feedEnteredAtRef.current = Date.now();
    }
  }, []);

  useEffect(() => {
    if (activeClipIndex > maxScrolledClipRef.current) {
      maxScrolledClipRef.current = activeClipIndex;
    }
  }, [activeClipIndex]);

  useEffect(() => {
    const isOnEndSlide =
      visibleClips.length > 0 && activeClipIndex >= visibleClips.length;
    if (
      topicPromptTriggeredRef.current ||
      showTopicPromptSheet ||
      mode !== "feed" ||
      Boolean(reportTargetClip) ||
      showLimitUpgradeDialog ||
      isOnEndSlide ||
      visibleClips.length === 0
    ) {
      return;
    }

    const authUser = getCookieAuthUser();
    if (
      !authUser ||
      authUser.is_email_verified === false ||
      authUser.onboarding_completed ||
      (Array.isArray(authUser.selected_topic_slugs) &&
        authUser.selected_topic_slugs.length >= 3)
    ) {
      return;
    }

    if (typeof window !== "undefined") {
      try {
        const lastDismissed = Number(
          window.localStorage.getItem("barakah_topic_prompt_dismissed_at") ||
            "0",
        );
        if (
          Number.isFinite(lastDismissed) &&
          lastDismissed > 0 &&
          Date.now() - lastDismissed < 24 * 60 * 60 * 1000
        ) {
          return;
        }
      } catch {
        // Ignore storage access errors
      }
    }

    const evaluateTrigger = () => {
      if (topicPromptTriggeredRef.current) return;
      const enteredAt = feedEnteredAtRef.current ?? Date.now();
      const elapsedMs = Date.now() - enteredAt;
      const scrolledClips = Math.max(
        maxScrolledClipRef.current,
        activeClipIndex,
      );
      // Instagram/TikTok-style delayed prompt: show once the user has scrolled through 3+ clips
      // (>= 10s on feed) or spent >= 30s actively watching after scrolling past the first clip.
      const readyByScroll = scrolledClips >= 3 && elapsedMs >= 10_000;
      const readyByTime = scrolledClips >= 1 && elapsedMs >= 30_000;
      if (readyByScroll || readyByTime) {
        topicPromptTriggeredRef.current = true;
        setShowTopicPromptSheet(true);
      }
    };

    evaluateTrigger();
    const timer = window.setInterval(evaluateTrigger, 3000);
    return () => window.clearInterval(timer);
  }, [
    activeClipIndex,
    mode,
    reportTargetClip,
    showLimitUpgradeDialog,
    showTopicPromptSheet,
    visibleClips.length,
  ]);

  useSingleStepReelWheel({
    scrollerRef,
    activeIndex: activeClipIndex,
    maxIndex: visibleClips.length,
    enabled:
      mode === "feed" &&
      !showTopicPromptSheet &&
      !showLimitUpgradeDialog &&
      !reportTargetClip &&
      visibleClips.length > 0,
    rebindKey: `${feedTab}-${deckVersion}-${visibleClips.length > 0 ? 1 : 0}`,
    onStepToIndex: handleStepToIndex,
    onTopPullChange: handleTopPullChange,
    onTopPullRelease: handleTopPullRelease,
    onTopPullTrigger: () => {
      void handlePullToRefresh();
    },
  });

  // 1. Direct Caught-Up Entry (when user opens `/feed` after all slots for today are already completed)
  if (
    mode === "caught-up" ||
    (!feedQuery.isPending && backendCaughtUp && visibleClips.length === 0)
  ) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title="Home Feed" />
        <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
          <AllCaughtUpView
            watchedCount={
              totalWatchedToday > 0 ? totalWatchedToday : totalDeckCount
            }
            resetTimeLabel={resetTimeLabel}
            canExtend={firstPage?.can_extend_today ?? false}
            onWatchMore={handleExtendDailyQuota}
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  // 2. Initial First-Page Loading State — Instagram-style dark Reels shimmer + spinner
  if (feedQuery.isPending) {
    return (
      <div className="relative w-full h-dvh bg-black text-white overflow-hidden select-none">
        <div className="w-full max-w-120 mx-auto h-dvh">
          <InstagramReelShimmerSlide
            label="Preparing today's reflections..."
            onRetry={() => feedQuery.refetch()}
          />
        </div>
        <BottomNav activeTab="home" variant="dark" />
      </div>
    );
  }

  // 3. Backend / Network Error State
  if (feedQuery.isError) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title="Home Feed" />
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-120 mx-auto pt-16 pb-24 px-4">
          <ErrorState
            title="Unable to load your Home Feed"
            message={
              feedQuery.error instanceof Error
                ? feedQuery.error.message
                : "We couldn't connect right now. Please check your internet connection and try again."
            }
            onRetry={() => feedQuery.refetch()}
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  // 4. Empty State (e.g. `Following` tab when user hasn't followed any creators yet)
  if (visibleClips.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title="Home Feed" />
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-120 mx-auto pt-16 pb-24 px-4 gap-4">
          <div className="flex items-center gap-2 bg-surface-container-low p-1 rounded-full">
            <button
              type="button"
              onClick={() => setFeedTab("following")}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                feedTab === "following"
                  ? "bg-primary-dark text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              Following
            </button>
            <button
              type="button"
              onClick={() => setFeedTab("explore")}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                feedTab === "explore"
                  ? "bg-primary-dark text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              Explore
            </button>
          </div>

          <EmptyState
            icon={feedTab === "following" ? "person" : "video_library"}
            title={
              feedTab === "following"
                ? "No uploads from creators you follow yet"
                : "No verified Reels available right now"
            }
            description={
              feedTab === "following"
                ? "Follow creators on the Explore feed or Topic Library to see their latest reflections here."
                : "Check back soon or browse the Topic Library for curated reminders."
            }
            actionLabel={
              feedTab === "following" ? "Switch to Explore" : "Browse Library"
            }
            actionHref={feedTab === "following" ? undefined : "/library"}
            onAction={
              feedTab === "following" ? () => setFeedTab("explore") : undefined
            }
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  const clampedClipIdx = Math.min(activeClipIndex, visibleClips.length - 1);
  const activeSheetClip =
    activeCommentsClip ?? visibleClips[clampedClipIdx] ?? visibleClips[0];
  const isOnCaughtUpSlide =
    !hasNextPage && activeClipIndex >= visibleClips.length;
  const carriedWatchedCount =
    feedTab === "explore" ? (firstPage?.carried_watched_count ?? 0) : 0;
  const displayTotalQuota =
    feedTab === "explore"
      ? lastPage?.effective_limit ||
        firstPage?.effective_limit ||
        totalDeckCount
      : totalDeckCount;

  return (
    <div className="relative w-full h-dvh bg-black text-white overflow-hidden select-none">
      {/* Subtle Offline Connection Indicator */}
      {isOffline && (
        <div
          role="status"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-black/85 backdrop-blur-md border border-white/15 text-white/90 text-[11px] font-medium flex items-center gap-1.5 shadow-lg whitespace-nowrap"
        >
          <MaterialIcon
            name="wifi_off"
            className="text-sm text-secondary-container"
          />
          <span>You&apos;re offline — waiting to reconnect</span>
        </div>
      )}

      {/* Pull-to-Refresh Top Loading Indicator (swipe down / scroll up at clip #1) */}
      {(pullDistance > 6 || isRefreshingFeed) && (
        <div
          role="status"
          aria-live="polite"
          style={{
            transform: `translate(-50%, ${Math.min(72, Math.max(12, pullDistance))}px)`,
          }}
          className="fixed top-4 left-1/2 z-50 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white text-xs font-medium shadow-xl flex items-center gap-2 transition-transform duration-150 pointer-events-none whitespace-nowrap"
        >
          {isRefreshingFeed ? (
            <span className="w-4 h-4 rounded-full border-2 border-white/25 border-t-secondary-container animate-spin shrink-0" />
          ) : (
            <MaterialIcon
              name="refresh"
              className="text-base text-secondary-container transition-transform"
              style={{
                transform: `rotate(${Math.min(270, pullDistance * 3.5)}deg)`,
              }}
            />
          )}
          <span>
            {isRefreshingFeed
              ? "Fetching fresh clips..."
              : pullDistance >= 58
                ? "Release for new clips"
                : "Pull down for new clips"}
          </span>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Full-Viewport Vertical Native GPU Snap Scroller (mobile 120fps snap-always + desktop single-step wheel) */}
      <div
        key={`${feedTab}-${deckVersion}`}
        ref={scrollerRef}
        className={`w-full max-w-120 mx-auto h-dvh snap-y snap-mandatory flex flex-col bg-black no-scrollbar overscroll-y-contain ${
          mode === "comments" ? "overflow-y-hidden" : "overflow-y-auto"
        }`}
      >
        {visibleClips.map((clip, idx) => {
          const displaySlotNumber =
            carriedWatchedCount +
            (typeof clip.slot_index === "number" ? clip.slot_index : idx) +
            1;
          const isCurrent = idx === activeClipIndex;
          const isNext = idx === activeClipIndex + 1;
          const isCurrentOrNext = isCurrent || isNext;
          // Strict 3-decoder mobile budget: only prev (-1), current (0), and next (+1) mount <video>
          const isWithinWindow = Math.abs(idx - activeClipIndex) <= 1;
          const preloadMode: "auto" | "metadata" | "none" = isCurrent
            ? "auto"
            : isNext
              ? isConstrainedNetwork()
                ? "metadata"
                : "auto"
              : isWithinWindow
                ? "metadata"
                : "none";
          return (
            <SingleReelStage
              key={`${feedTab}-v${deckVersion}-slot-${clip.slot_index ?? idx}-${clip.id}`}
              clip={clip}
              index={idx}
              isActive={idx === activeClipIndex}
              shouldPreload={isCurrentOrNext}
              shouldMountVideo={isWithinWindow}
              preloadMode={preloadMode}
              isMuted={isMuted}
              isCommentsOpen={mode === "comments" && idx === activeClipIndex}
              feedTab={feedTab}
              remainingQuotaBadge={
                displayTotalQuota > 0
                  ? `${displaySlotNumber} / ${displayTotalQuota}`
                  : undefined
              }
              onChangeFeedTab={(tab) => {
                if (tab === "following" && !isUserAuthenticated()) {
                  redirectToLogin();
                  return;
                }
                setFeedTab(tab);
                showToast(
                  tab === "following"
                    ? "Showing creators you follow"
                    : "Exploring verified reminders",
                );
              }}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              onOpenComments={(selectedClip) => {
                setActiveCommentsClip(selectedClip);
                setMode("comments");
              }}
              onOpenReport={(selectedClip) => {
                setReportTargetClip(selectedClip);
              }}
              onClipWatched={handleClipWatched}
              onClipEndedOrCapped={() => {}}
              onShowToast={showToast}
              onRequireLogin={redirectToLogin}
            />
          );
        })}

        {/* Trailing Snap Slide:
            - Retry card if next 10-clip batch failed due to a network drop
            - Instagram-style Reels Shimmer + Spinner while more 10-clip batches remain (`hasNextPage`)
            - Calm 'All Caught Up' Sanctuary Card once the finite Daily Deck ends (`!hasNextPage`) */}
        {hasNextPage ? (
          isFetchNextPageError ? (
            <div
              style={{ scrollSnapStop: "always" }}
              className="snap-start snap-always shrink-0 relative w-full h-dvh bg-black flex flex-col items-center justify-center px-6 text-center pb-20"
            >
              <div className="w-14 h-14 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-secondary-container mb-3">
                <MaterialIcon name="wifi_off" className="text-2xl" />
              </div>
              <h3 className="text-lg leading-7 font-bold text-white">
                Connection interrupted
              </h3>
              <p className="text-base leading-6 text-white/80 mt-1 max-w-xs">
                We couldn&apos;t load the next reflections. Check your
                connection and try again.
              </p>
              <button
                type="button"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="mt-4 min-h-12 px-6 py-2.5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary border border-primary-fixed/30 text-base leading-6 font-semibold flex items-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer disabled:opacity-60"
              >
                <MaterialIcon
                  name={isFetchingNextPage ? "progress_activity" : "refresh"}
                  className={`text-lg ${isFetchingNextPage ? "animate-spin" : ""}`}
                />
                <span>{isFetchingNextPage ? "Retrying..." : "Retry"}</span>
              </button>
            </div>
          ) : (
            <InstagramReelShimmerSlide
              label="Loading next 10 reflections..."
              onRetry={() => fetchNextPage()}
            />
          )
        ) : (
          <div
            data-inner-scroll="true"
            style={{ scrollSnapStop: "always" }}
            className="snap-start snap-always shrink-0 w-full h-dvh overflow-y-auto touch-pan-y bg-surface text-on-surface pt-6 pb-28"
          >
            <AllCaughtUpView
              watchedCount={
                totalWatchedToday > 0 ? totalWatchedToday : totalDeckCount
              }
              resetTimeLabel={resetTimeLabel}
              canExtend={
                lastPage?.can_extend_today ??
                firstPage?.can_extend_today ??
                false
              }
              onWatchMore={handleExtendDailyQuota}
            />
          </div>
        )}
      </div>

      {/* Bottom Navigation adapts cleanly to light mode when resting on the final Caught-Up slide */}
      <BottomNav
        activeTab="home"
        variant={isOnCaughtUpSlide ? "default" : "dark"}
      />

      {/* Non-Destructive Slide-Up Comments Sheet Overlay (video & audio keep playing underneath) */}
      {mode === "comments" && activeSheetClip && (
        <CommentsSheet
          clipId={activeSheetClip.id}
          clipTitle={activeSheetClip.title || activeSheetClip.caption}
          clipScholar={activeSheetClip.scholar}
          isMuted={isMuted}
          onToggleMute={() => setIsMuted((prev) => !prev)}
          onClose={() => setMode("feed")}
        />
      )}

      {/* Community Clip Report Bottom Sheet */}
      {reportTargetClip && (
        <ReportClipSheet
          clipId={reportTargetClip.id}
          clipTitle={reportTargetClip.title || reportTargetClip.caption}
          onClose={() => setReportTargetClip(null)}
          onReported={(msg) => showToast(msg)}
        />
      )}

      {/* Delayed Post-Scroll Topic Personalization Sheet (Instagram / TikTok Style) */}
      <TopicInterestsPromptSheet
        isOpen={showTopicPromptSheet}
        onDismiss={dismissTopicPrompt}
        onSaved={(selectedCount) => {
          setShowTopicPromptSheet(false);
          showToast(
            `Feed personalized with ${selectedCount} topics, alhamdulillah`,
          );
        }}
      />

      {/* Mindful Near-End Daily Watch Limit Upgrade Modal (Native <dialog>) */}
      <dialog
        ref={limitDialogRef}
        aria-labelledby="daily-limit-upgrade-title"
        onClose={() => {
          const dialog = limitDialogRef.current;
          if (dialog) dialog.returnValue = "";
          dismissLimitPromptForToday();
        }}
        onPointerDown={(e) => {
          const dialog = limitDialogRef.current;
          if (!dialog || upgradeDailyLimitMutation.isPending) return;
          const r = dialog.getBoundingClientRect();
          const outside =
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom;
          if (outside) {
            dialog.dataset.backdropPress = "1";
          } else {
            delete dialog.dataset.backdropPress;
          }
        }}
        onPointerUp={(e) => {
          const dialog = limitDialogRef.current;
          if (!dialog || upgradeDailyLimitMutation.isPending) return;
          const r = dialog.getBoundingClientRect();
          const outside =
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom;
          if (dialog.dataset.backdropPress === "1" && outside) {
            delete dialog.dataset.backdropPress;
            dismissLimitPromptForToday();
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-surface-container-lowest text-on-surface p-6 shadow-2xl border border-surface-container-high/70 backdrop:bg-black/65"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
              <MaterialIcon name="self_improvement" className="text-2xl" />
            </div>
            <div className="flex-1 min-w-0">
              <h1
                id="daily-limit-upgrade-title"
                className="text-lg leading-6 font-bold text-on-surface"
              >
                Nearing your daily limit
              </h1>
              <p className="text-sm leading-5 text-on-surface-variant mt-1">
                You&apos;re almost done with today&apos;s {currentDailyLimit}
                -clip reflection quota. Would you like to upgrade your daily
                limit, or keep your current pace?
              </p>
            </div>
          </div>

          {higherLimitOptions.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs leading-4 font-semibold text-on-surface-variant">
                Choose a new daily limit
              </span>
              <div
                className={`grid gap-2 ${
                  higherLimitOptions.length === 1
                    ? "grid-cols-1"
                    : "grid-cols-2"
                }`}
              >
                {higherLimitOptions.map((option) => {
                  const isSelected = selectedUpgradeLimit === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSelectedUpgradeLimit(option)}
                      className={`min-h-12 px-4 rounded-2xl text-sm leading-5 font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary-dark text-on-primary shadow-2xs"
                          : "bg-surface-container text-on-surface hover:bg-surface-container-high"
                      }`}
                    >
                      {option} clips / day
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              autoFocus
              disabled={upgradeDailyLimitMutation.isPending}
              onClick={dismissLimitPromptForToday}
              className="flex-1 min-h-12 px-4 rounded-3xl bg-surface-container text-on-surface text-sm leading-5 font-semibold hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                upgradeDailyLimitMutation.isPending ||
                higherLimitOptions.length === 0
              }
              onClick={() =>
                upgradeDailyLimitMutation.mutate(selectedUpgradeLimit)
              }
              className="flex-1 min-h-12 px-4 rounded-3xl bg-primary-dark text-on-primary text-sm leading-5 font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
            >
              {upgradeDailyLimitMutation.isPending
                ? "Updating..."
                : `Upgrade (${selectedUpgradeLimit})`}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
