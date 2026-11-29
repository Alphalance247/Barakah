"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AllCaughtUpView } from "./AllCaughtUpView";
import { CommentsSheet } from "@/components/comments";
import { BottomNav } from "@/components/layout/BottomNav";
import { TopHeader } from "@/components/layout/TopHeader";
import { resolveCreatorSlug } from "@/components/profile";
import { MAX_CLIP_DURATION_SECONDS } from "@/constants/barakah";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  EmptyState,
  ErrorState,
  LoadingSpinnerState,
  VideoStreamStatusOverlay,
} from "@/components/common/UIStates";
import {
  apiRequest,
  getCookieAuthUser,
  isUserAuthenticated,
} from "@/lib/apiClient";
import { resolveCdnMediaUrl } from "@/lib/cdnUrl";
import {
  useRealtimeInteractions,
  type RealtimeInteractionEvent,
} from "@/hooks/useRealtimeInteractions";

export interface BackendFeedClip {
  id: string;
  title?: string;
  video_src: string;
  cdn_video_src?: string;
  poster_url: string;
  scholar: string;
  scholar_slug: string;
  speaker_citation?: string;
  uploader_email?: string;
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
  is_following?: boolean;
  duration_seconds?: number;
  max_duration_seconds: number;
}

export interface FiniteFeedApiResponse {
  tab: "explore" | "following";
  daily_limit: number;
  extra_quota_granted: number;
  effective_limit: number;
  watched_today: number;
  remaining_today: number;
  is_caught_up: boolean;
  fajr_cycle_date: string;
  cdn_enabled: boolean;
  max_clip_duration_seconds: number;
  reset_time_label: string;
  clips: BackendFeedClip[];
}

function formatCompactCount(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(".0", "")}k`;
  }
  return String(num);
}

function formatTimeMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export interface SingleReelStageProps {
  clip: BackendFeedClip;
  index: number;
  isActive: boolean;
  shouldPreload: boolean;
  isMuted: boolean;
  feedTab?: "following" | "explore";
  remainingQuotaBadge?: string;
  customTopBar?: React.ReactNode;
  onChangeFeedTab?: (tab: "following" | "explore") => void;
  onToggleMute: () => void;
  onOpenComments: (clip: BackendFeedClip) => void;
  onClipWatched?: (clipId: string) => void;
  onClipEndedOrCapped: () => void;
  onShowToast: (msg: string) => void;
  onRequireLogin: () => void;
}

export function SingleReelStage({
  clip,
  isActive,
  shouldPreload,
  isMuted,
  feedTab = "explore",
  customTopBar,
  onChangeFeedTab,
  onToggleMute,
  onOpenComments,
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

  const [isPlaying, setIsPlaying] = useState(true);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [showPlayBadge, setShowPlayBadge] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [actualDuration, setActualDuration] = useState<number>(
    Math.min(
      clip.duration_seconds || MAX_CLIP_DURATION_SECONDS,
      MAX_CLIP_DURATION_SECONDS
    )
  );
  const [progressPercent, setProgressPercent] = useState(0);

  const [isLiked, setIsLiked] = useState(Boolean(clip.is_liked));
  const [likesCount, setLikesCount] = useState(clip.likes_count);
  const [isBookmarked, setIsBookmarked] = useState(Boolean(clip.is_saved));
  const [savesCount, setSavesCount] = useState(clip.saves_count);
  const [isReshared, setIsReshared] = useState(false);
  const [resharesCount, setResharesCount] = useState(clip.reshares_count ?? 0);
  const [commentsCount, setCommentsCount] = useState(clip.comments_count);
  const [isFollowing, setIsFollowing] = useState(Boolean(clip.is_following));
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false);
  const [streamState, setStreamState] = useState<
    "ready" | "buffering" | "network-error"
  >("ready");

  useEffect(() => {
    setIsLiked(Boolean(clip.is_liked));
    setLikesCount(clip.likes_count);
    setIsBookmarked(Boolean(clip.is_saved));
    setSavesCount(clip.saves_count);
    setResharesCount(clip.reshares_count ?? 0);
    setCommentsCount(clip.comments_count);
    setIsFollowing(Boolean(clip.is_following));
    hasReportedWatchedRef.current = false;
  }, [
    clip.id,
    clip.is_liked,
    clip.likes_count,
    clip.is_saved,
    clip.saves_count,
    clip.reshares_count,
    clip.comments_count,
    clip.is_following,
  ]);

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
          ev.type === "comment_created" &&
          typeof ev.payload.comments_count === "number"
        ) {
          setCommentsCount(ev.payload.comments_count);
        }
      },
      [clip.id]
    )
  );

  // Compute exact effective duration from the <video> element's true metadata (capped at 120s / 2 minutes)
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
      if (vid && !vid.paused) {
        const effDuration =
          Number.isFinite(vid.duration) && vid.duration > 0.5
            ? Math.min(vid.duration, MAX_CLIP_DURATION_SECONDS)
            : actualDuration;

        const nowTime = Math.min(vid.currentTime, effDuration);
        setCurrentTime(nowTime);

        if (effDuration > 0) {
          const pct = Math.min(100, Math.max(0, (nowTime / effDuration) * 100));
          setProgressPercent(pct >= 99.2 ? 100 : pct);
        }

        // Record clip as watched in `DailyWatchSession` once the viewer has watched at least 3 seconds (or 40% of a very short clip)
        if (
          onClipWatched &&
          !hasReportedWatchedRef.current &&
          nowTime >= Math.min(3, effDuration * 0.4)
        ) {
          hasReportedWatchedRef.current = true;
          onClipWatched(clip.id);
        }

        // Enforce strict 2-minute (120s) cutoff or exact video end
        if (vid.currentTime >= effDuration - 0.04 && !hasEndedRef.current) {
          hasEndedRef.current = true;
          setProgressPercent(100);
          vid.pause();
          if (onClipWatched && !hasReportedWatchedRef.current) {
            hasReportedWatchedRef.current = true;
            onClipWatched(clip.id);
          }
          onClipEndedOrCapped();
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
  }, [isActive, isPlaying, actualDuration, clip.id, onClipWatched, onClipEndedOrCapped]);

  // Sync play/pause when user scrolls this reel into or out of view
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (isActive) {
      hasEndedRef.current = false;
      syncEffectiveDuration();
      if (vid.currentTime >= actualDuration - 0.1) {
        vid.currentTime = 0;
        setCurrentTime(0);
        setProgressPercent(0);
      }
      vid
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsVideoFrameReady(true);
        })
        .catch(() => setIsPlaying(false));
    } else {
      vid.pause();
      vid.currentTime = 0;
      setCurrentTime(0);
      setProgressPercent(0);
      setIsPlaying(false);
    }
  }, [isActive, actualDuration, syncEffectiveDuration]);

  const handleLoadedMetadata = () => {
    syncEffectiveDuration();
    setIsVideoFrameReady(true);
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const effDuration = syncEffectiveDuration();

    if (vid.currentTime >= effDuration && !hasEndedRef.current) {
      hasEndedRef.current = true;
      setProgressPercent(100);
      setCurrentTime(effDuration);
      vid.pause();
      if (onClipWatched && !hasReportedWatchedRef.current) {
        hasReportedWatchedRef.current = true;
        onClipWatched(clip.id);
      }
      onClipEndedOrCapped();
      return;
    }

    setCurrentTime(vid.currentTime);
    if (effDuration > 0) {
      const pct = Math.min(
        100,
        Math.max(0, (vid.currentTime / effDuration) * 100)
      );
      setProgressPercent(pct >= 99.2 ? 100 : pct);
    }
  };

  const handleVideoEnded = () => {
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    setProgressPercent(100);
    setCurrentTime(actualDuration);
    if (onClipWatched && !hasReportedWatchedRef.current) {
      hasReportedWatchedRef.current = true;
      onClipWatched(clip.id);
    }
    setTimeout(() => {
      onClipEndedOrCapped();
    }, 120);
  };

  const handleSeekBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid || actualDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width)
    );
    const targetTime = ratio * actualDuration;
    vid.currentTime = targetTime;
    setCurrentTime(targetTime);
    setProgressPercent(ratio * 100);
    hasEndedRef.current = false;
  };

  const handleRetryVideoStream = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setStreamState("buffering");
    vid.load();
    vid
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsVideoFrameReady(true);
        setStreamState("ready");
      })
      .catch(() => {
        setStreamState("network-error");
      });
  };

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;

    if (vid.paused) {
      if (vid.currentTime >= actualDuration - 0.1) {
        vid.currentTime = 0;
        setProgressPercent(0);
        hasEndedRef.current = false;
      }
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }

    setShowPlayBadge(true);
    setTimeout(() => setShowPlayBadge(false), 650);
  };

  // Canonical uploader slug from the backend
  const targetScholarSlug =
    clip.scholar_slug || resolveCreatorSlug(clip.scholar);
  const cookieUser = getCookieAuthUser();
  const isOwnUpload = Boolean(
    cookieUser &&
      ((cookieUser.username &&
        cookieUser.username.toLowerCase() === targetScholarSlug.toLowerCase()) ||
        (clip.uploader_email &&
          cookieUser.email &&
          cookieUser.email.toLowerCase() === clip.uploader_email.toLowerCase()))
  );

  // Database + Real-Time Like mutation
  const likeMutation = useMutation({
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
  });

  // Database + Real-Time Bookmark mutation
  const bookmarkMutation = useMutation({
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
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["library-catalog"] });
    },
  });

  // Database + Real-Time Reshare mutation
  const reshareMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        status: string;
        clip_id: string;
        reshares_count: number;
      }>(`/interactions/clips/${clip.id}/reshare`, { method: "POST" }),
    onSuccess: (res) => {
      setResharesCount(res.reshares_count);
    },
  });

  // Database Creator Follow mutation using exact `clip.scholar_slug`
  const followMutation = useMutation({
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
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed", "following"] });
      queryClient.invalidateQueries({
        queryKey: ["public-creator", targetScholarSlug],
      });
    },
  });

  const resolvedVideoSrc = resolveCdnMediaUrl(
    clip.cdn_video_src || clip.video_src
  );

  // Extract clean initials if no scholar portrait URL is mapped (never show another person's face)
  const scholarInitial =
    clip.scholar
      .replace(/^(Sh\.|Dr\.|Ustadh|Ustadha|Mufti|Shaykha|Shaykh)\s+/i, "")
      .trim()
      .charAt(0)
      .toUpperCase() || "B";

  return (
    <div className="snap-start shrink-0 relative w-full h-dvh overflow-hidden bg-black select-none">
      {/* Backend HTTP 206 Byte-Range / CDN Video Player */}
      <video
        ref={videoRef}
        src={resolvedVideoSrc}
        muted={isMuted}
        playsInline
        preload={isActive || shouldPreload ? "auto" : "metadata"}
        loop={false}
        onLoadedData={() => setIsVideoFrameReady(true)}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleLoadedMetadata}
        onWaiting={() => setStreamState("buffering")}
        onCanPlay={() => {
          setIsVideoFrameReady(true);
          setStreamState("ready");
        }}
        onPlaying={() => {
          setIsVideoFrameReady(true);
          setStreamState("ready");
        }}
        onError={() => setStreamState("network-error")}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleVideoEnded}
        className={`absolute inset-0 w-full h-[calc(100dvh-5rem)] object-contain bg-black transition-opacity duration-200 ${
          isVideoFrameReady ? "opacity-100" : "opacity-95"
        }`}
      />

      {/* Video Buffering & Network Issue Reusable Overlay */}
      {streamState !== "ready" && (
        <VideoStreamStatusOverlay
          status={streamState}
          scholarName={clip.scholar}
          onRetry={handleRetryVideoStream}
        />
      )}

      {/* Calibrated Scrim Overlays */}
      <div className="absolute inset-x-0 top-0 h-36 bg-linear-to-b from-black/75 via-black/30 to-transparent pointer-events-none z-10" />
      <div className="absolute inset-x-0 bottom-0 h-96 bg-linear-to-t from-black/90 via-black/45 to-transparent pointer-events-none z-10" />

      {/* Top Floating Status & Action Bar */}
      {customTopBar ? (
        customTopBar
      ) : (
        <header className="absolute top-0 inset-x-0 z-30 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-5 text-base leading-6 select-none">
            <button
              type="button"
              onClick={() => onChangeFeedTab?.("following")}
              className={`relative py-1 flex flex-col items-center whitespace-nowrap transition-colors cursor-pointer ${
                feedTab === "following"
                  ? "text-white font-bold"
                  : "text-white/70 hover:text-white font-medium"
              }`}
            >
              <span>Following</span>
              {feedTab === "following" && (
                <span className="absolute -bottom-0.5 w-4 h-0.5 rounded-full bg-secondary-container" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeFeedTab?.("explore")}
              className={`relative py-1 flex flex-col items-center whitespace-nowrap transition-colors cursor-pointer ${
                feedTab === "explore"
                  ? "text-white font-bold"
                  : "text-white/70 hover:text-white font-medium"
              }`}
            >
              <span>Explore</span>
              {feedTab === "explore" && (
                <span className="absolute -bottom-0.5 w-4 h-0.5 rounded-full bg-secondary-container" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <Link
              href="/library"
              aria-label="Search Feed"
              className="w-8 h-8 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 active:scale-95 transition-transform"
            >
              <MaterialIcon name="search" className="text-lg" />
            </Link>

            <button
              type="button"
              aria-label="Toggle Audio"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMute();
              }}
              className="w-8 h-8 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 active:scale-95 transition-transform cursor-pointer"
            >
              <MaterialIcon
                name={isMuted ? "volume_off" : "volume_up"}
                className="text-[17px]"
              />
            </button>

            <UserAvatarButton variant="dark" />
          </div>
        </header>
      )}

      {/* Central Micro Play/Pause Delight Hotspot */}
      <div
        onClick={handleTogglePlay}
        className="absolute inset-x-0 top-14 bottom-24 flex items-center justify-center cursor-pointer z-15"
      >
        <div
          className={`w-16 h-16 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white transition-all duration-300 pointer-events-none shadow-2xl border border-white/15 ${
            showPlayBadge || !isPlaying
              ? "opacity-100 scale-100"
              : "opacity-0 scale-75"
          }`}
        >
          <MaterialIcon
            name={isPlaying ? "pause" : "play_arrow"}
            className="text-4xl"
          />
        </div>
      </div>

      {/* Right Edge Floating Action Rail */}
      <aside className="absolute right-3.5 bottom-24 z-30 flex flex-col items-center gap-3.5">
        {/* 1. Like Action */}
        <button
          type="button"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const nextLiked = !isLiked;
            setIsLiked(nextLiked);
            setLikesCount((prev) => Math.max(0, prev + (nextLiked ? 1 : -1)));
            likeMutation.mutate();
          }}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon
              name="favorite"
              className={`text-2xl drop-shadow-md transition-colors ${
                isLiked ? "text-error" : ""
              }`}
              style={{
                fontVariationSettings: isLiked ? "'FILL' 1" : "'FILL' 0",
              }}
            />
          </div>
          <span className="text-xs leading-4 text-white mt-1 drop-shadow-md font-semibold tracking-tight">
            {formatCompactCount(likesCount)}
          </span>
        </button>

        {/* 2. Comment Action */}
        <button
          type="button"
          onClick={() => onOpenComments(clip)}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon
              name="chat_bubble"
              className="text-2xl drop-shadow-md"
            />
          </div>
          <span className="text-xs leading-4 text-white mt-1 drop-shadow-md font-semibold tracking-tight">
            {formatCompactCount(commentsCount)}
          </span>
        </button>

        {/* 3. Bookmark / Save Button */}
        <button
          type="button"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const nextSaved = !isBookmarked;
            setIsBookmarked(nextSaved);
            setSavesCount((prev) => Math.max(0, prev + (nextSaved ? 1 : -1)));
            onShowToast(
              nextSaved ? "Saved to your Sanctuary" : "Removed from Saved"
            );
            bookmarkMutation.mutate();
          }}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div
            className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center shadow-lg active:scale-90 transition-all duration-200 ${
              isBookmarked
                ? "bg-secondary-container/90 border border-secondary-fixed/30 text-on-secondary-container"
                : "bg-black/35 border border-white/10 text-white"
            }`}
          >
            <MaterialIcon
              name="bookmark"
              className="text-2xl drop-shadow-xs"
              style={{
                fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0",
              }}
            />
          </div>
          <span
            className={`text-xs leading-4 mt-1 drop-shadow-md font-bold tracking-tight ${
              isBookmarked ? "text-secondary-container" : "text-white"
            }`}
          >
            {formatCompactCount(savesCount)}
          </span>
        </button>

        {/* 4. Re-share Button */}
        <button
          type="button"
          aria-label="Re-share reflection"
          onClick={() => {
            if (!isUserAuthenticated()) {
              onRequireLogin();
              return;
            }
            const nextReshared = !isReshared;
            setIsReshared(nextReshared);
            if (nextReshared) {
              setResharesCount((prev) => prev + 1);
              reshareMutation.mutate();
              onShowToast("Re-shared reflection with your community");
            } else {
              setResharesCount((prev) => Math.max(0, prev - 1));
              onShowToast("Removed re-share");
            }
          }}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div
            className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center shadow-md active:scale-90 transition-all duration-200 ${
              isReshared
                ? "bg-primary-container/95 border border-primary-fixed/40 text-primary-fixed"
                : "bg-black/35 border border-white/10 text-white"
            }`}
          >
            <MaterialIcon name="repeat" className="text-2xl drop-shadow-md" />
          </div>
          <span
            className={`text-xs leading-4 mt-1 drop-shadow-md font-semibold tracking-tight ${
              isReshared ? "text-primary-fixed" : "text-white"
            }`}
          >
            {formatCompactCount(resharesCount)}
          </span>
        </button>

        {/* 5. External Share Action */}
        <button
          type="button"
          onClick={() => onShowToast("Clip link copied to clipboard")}
          className="flex flex-col items-center group focus:outline-none cursor-pointer"
        >
          <div className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/10 flex items-center justify-center text-white shadow-md active:scale-90 transition-all duration-200">
            <MaterialIcon name="share" className="text-2xl drop-shadow-md" />
          </div>
          <span className="text-[11px] leading-3.5 text-white/95 mt-1 drop-shadow-md font-medium">
            Share
          </span>
        </button>
      </aside>

      {/* Bottom Content Overlay */}
      <div className="absolute bottom-24 left-0 right-18 z-25 px-4 flex flex-col gap-2 max-w-[84%]">
        {/* Optional Authentic Ayah Banner — ONLY rendered when the clip genuinely carries a verified Ayah */}
        {clip.arabic_ayah && (
          <div className="self-start px-3 py-1 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 flex items-center gap-2 max-w-full">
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

        {/* Creator Identity Row */}
        <div className="flex items-center gap-2.5">
          <Link
            href={`/creator/${targetScholarSlug}`}
            className="relative shrink-0 hover:opacity-90 transition-opacity"
          >
            {clip.avatar ? (
              <img
                alt={clip.scholar}
                className="w-10 h-10 rounded-full object-cover border border-white/40 shadow-md"
                src={clip.avatar}
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary-container text-primary-fixed border border-white/40 shadow-md flex items-center justify-center text-sm font-bold">
                {scholarInitial}
              </div>
            )}
            <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-secondary-container border border-black/60 flex items-center justify-center overflow-hidden">
              <MaterialIcon
                name="check"
                className="text-[10px] leading-none text-on-secondary-container font-bold"
              />
            </div>
          </Link>

          <Link
            href={`/creator/${targetScholarSlug}`}
            className="flex items-center gap-2 flex-wrap min-w-0 hover:underline decoration-white/70"
          >
            <span className="text-sm leading-5 text-white font-bold drop-shadow-xs truncate">
              {clip.scholar}
            </span>
            <MaterialIcon
              name="stars"
              className="text-secondary-container text-base drop-shadow-xs shrink-0"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
            {clip.institute && (
              <>
                <span className="text-white/60 text-xs font-normal">•</span>
                <span className="text-xs leading-4 text-white/80 truncate drop-shadow-xs">
                  {clip.institute}
                </span>
              </>
            )}
          </Link>

          {isOwnUpload ? (
            <Link
              href="/profile"
              className="ml-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white/90 border border-white/20 backdrop-blur-md text-[11px] leading-4 font-medium shrink-0 transition-colors"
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
                const nextFollow = !isFollowing;
                setIsFollowing(nextFollow);
                followMutation.mutate();
                onShowToast(
                  nextFollow
                    ? `Following ${clip.scholar}`
                    : `Unfollowed ${clip.scholar}`
                );
              }}
              className="ml-1 px-3 py-1 rounded-full bg-primary-container/80 hover:bg-primary-container text-primary-fixed border border-primary-fixed/30 backdrop-blur-md text-[11.5px] leading-4 font-semibold tracking-wide active:scale-95 transition-all shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <MaterialIcon
                name={isFollowing ? "check" : "add"}
                className="text-[13px]"
              />
              <span>{isFollowing ? "Following" : "Follow"}</span>
            </button>
          )}
        </div>

        {/* Optional Secondary Speaker Citation (when clip quotes/features a speaker distinct from the uploader) */}
        {clip.speaker_citation && (
          <div className="flex items-center gap-1.5 text-[11.5px] leading-4 text-secondary-fixed/95 font-medium drop-shadow-xs">
            <MaterialIcon name="record_voice_over" className="text-[13px]" />
            <span className="truncate">Speaker: {clip.speaker_citation}</span>
          </div>
        )}

        {/* Reel Caption / Title */}
        {isCaptionExpanded ? (
          <div className="text-[13.5px] leading-relaxed text-white/95 drop-shadow-md pr-2">
            <span>{clip.caption} </span>
            <button
              type="button"
              onClick={() => setIsCaptionExpanded(false)}
              className="font-semibold text-white/80 hover:text-white text-xs transition-colors cursor-pointer"
            >
              See less
            </button>
          </div>
        ) : (
          <div className="flex items-baseline gap-1 text-[13.5px] text-white/95 drop-shadow-md pr-2">
            <span className="truncate">{clip.caption}</span>
            <button
              type="button"
              onClick={() => setIsCaptionExpanded(true)}
              className="font-semibold text-white/80 hover:text-white shrink-0 text-xs transition-colors cursor-pointer"
            >
              See more
            </button>
          </div>
        )}

        {/* Modern Audio / Sound Tag + Live Playback Elapsed/Duration Indicator */}
        <div className="flex items-center justify-between gap-2 text-white/85 pt-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <MaterialIcon
              name="graphic_eq"
              className="text-[15px] animate-pulse"
            />
            <span className="text-xs leading-4 tracking-wide truncate drop-shadow-xs">
              Original Audio{clip.institute ? ` — ${clip.institute}` : ""}
            </span>
          </div>
          <span className="text-[11px] leading-3.5 text-white/80 font-mono shrink-0 bg-black/40 px-2 py-0.5 rounded-full">
            {formatTimeMMSS(currentTime)} / {formatTimeMMSS(actualDuration)}
          </span>
        </div>
      </div>

      {/* Accurate Scrubber Timeline Progress Bar (0% -> 100% matched to true video duration, clickable to seek) */}
      <div
        role="progressbar"
        aria-valuenow={Math.round(progressPercent)}
        aria-valuemin={0}
        aria-valuemax={100}
        onClick={handleSeekBarClick}
        className="absolute bottom-20 inset-x-0 h-1.5 bg-white/25 z-30 cursor-pointer group"
      >
        <div
          className="h-full bg-secondary-container relative transition-none"
          style={{ width: `${progressPercent}%` }}
        >
          <span className="absolute right-0 -top-1 w-3.5 h-3.5 rounded-full bg-secondary-container shadow-[0_0_8px_rgba(254,206,101,0.95)] scale-90 group-hover:scale-110 transition-transform" />
        </div>
      </div>
    </div>
  );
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
    initialMode
  );
  const [feedTab, setFeedTab] = useState<"following" | "explore">("explore");
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [activeCommentsClip, setActiveCommentsClip] =
    useState<BackendFeedClip | null>(null);
  const [guestExtraQuota, setGuestExtraQuota] = useState(0);
  const [guestWatchedCount, setGuestWatchedCount] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Fetch live database-backed Reels feed (zero local frontend fallback array)
  const feedQuery = useQuery<FiniteFeedApiResponse>({
    queryKey: ["home-feed", feedTab, guestExtraQuota, focusClipId || ""],
    queryFn: () =>
      apiRequest<FiniteFeedApiResponse>("/feed", {
        method: "GET",
        params: {
          tab: feedTab,
          guest_extra_quota: guestExtraQuota || undefined,
          guest_watched_count:
            !isUserAuthenticated() && guestWatchedCount > 0
              ? guestWatchedCount
              : undefined,
          focus_clip_id: focusClipId || undefined,
        },
      }),
  });

  // Unlock feed automatically when daily limit is raised or a clip is deep-linked
  useEffect(() => {
    if (!feedQuery.data) return;
    if (focusClipId && feedQuery.data.clips.length > 0) {
      setActiveClipIndex(0);
      scrollerRef.current?.scrollTo({ top: 0, behavior: "instant" });
      if (mode === "caught-up") {
        setMode("feed");
      }
      return;
    }
    if (
      mode === "caught-up" &&
      !feedQuery.data.is_caught_up &&
      feedQuery.data.clips.length > 0
    ) {
      setActiveClipIndex(0);
      scrollerRef.current?.scrollTo({ top: 0, behavior: "instant" });
      setMode("feed");
    }
  }, [feedQuery.data, focusClipId, mode]);

  // Record watched clips onto backend `DailyWatchSession`
  const markWatchedMutation = useMutation({
    mutationFn: (clipId: string) =>
      apiRequest<{
        status: string;
        authenticated: boolean;
        watched_today?: number;
        remaining_today?: number;
        is_caught_up?: boolean;
      }>(`/feed/watched/${clipId}`, { method: "POST" }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      if (res.authenticated && res.is_caught_up) {
        setMode("caught-up");
      }
    },
  });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Persist +10 quota extension onto backend `DailyWatchSession`
  const extendSessionMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        status: string;
        extra_quota_granted?: number;
        effective_limit?: number;
        remaining_today?: number;
      }>("/feed/extend", {
        method: "POST",
        params: { extra_clips: 10 },
      }),
    onSuccess: async () => {
      if (feedTab === "following") {
        setFeedTab("explore");
      }
      setActiveClipIndex(0);
      await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      await feedQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setMode("feed");
      requestAnimationFrame(() => {
        scrollerRef.current?.scrollTo({ top: 0, behavior: "instant" });
      });
      showToast("Unlocked 10 more beneficial clips for today");
    },
  });

  const handleClipWatched = useCallback(
    (clipId: string) => {
      if (!isUserAuthenticated()) {
        setGuestWatchedCount((prev) => {
          const nextCount = prev + 1;
          if (nextCount >= 20 + guestExtraQuota) {
            setMode("caught-up");
          }
          return nextCount;
        });
      }
      markWatchedMutation.mutate(clipId);
    },
    [markWatchedMutation, guestExtraQuota]
  );

  const handleExtendDailyQuota = async () => {
    if (!isUserAuthenticated()) {
      if (feedTab === "following") {
        setFeedTab("explore");
      }
      setGuestExtraQuota((prev) => prev + 10);
      setActiveClipIndex(0);
      setMode("feed");
      requestAnimationFrame(() => {
        scrollerRef.current?.scrollTo({ top: 0, behavior: "instant" });
      });
      showToast("Unlocked 10 more beneficial clips for today");
      return;
    }
    await extendSessionMutation.mutateAsync();
  };

  const redirectToLogin = useCallback(() => {
    router.push("/auth?mode=login&next=/feed");
  }, [router]);

  const feedData = feedQuery.data;
  const visibleClips = feedData?.clips ?? [];
  const backendCaughtUp = Boolean(feedData?.is_caught_up);
  const totalWatchedToday = isUserAuthenticated()
    ? (feedData?.watched_today ?? 0)
    : guestWatchedCount;
  const resetTimeLabel =
    feedData?.reset_time_label ?? "Resets every Fajr prayer (05:12 AM)";

  const handleScroll = () => {
    const container = scrollerRef.current;
    if (!container || visibleClips.length === 0) return;
    const cardHeight = container.clientHeight;
    if (cardHeight <= 0) return;

    const newIndex = Math.round(container.scrollTop / cardHeight);
    if (newIndex !== activeClipIndex && newIndex >= 0) {
      if (newIndex >= visibleClips.length) {
        setMode("caught-up");
      } else {
        setActiveClipIndex(newIndex);
      }
    }
  };

  const scrollToClipIndex = (nextIdx: number) => {
    if (nextIdx >= visibleClips.length) {
      setMode("caught-up");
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

  // 1. All Caught Up View (triggered either by backend `DailyWatchSession.is_caught_up` or completing the finite queue)
  if (mode === "caught-up" || (!feedQuery.isPending && backendCaughtUp)) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title="Home Feed" />
        <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
          <AllCaughtUpView
            watchedCount={
              totalWatchedToday > 0 ? totalWatchedToday : visibleClips.length
            }
            resetTimeLabel={resetTimeLabel}
            onWatchMore={handleExtendDailyQuota}
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  // 2. Comments Sheet View
  if (mode === "comments") {
    const targetClip =
      activeCommentsClip ?? visibleClips[activeClipIndex] ?? visibleClips[0];
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <TopHeader title="Home Feed" />
        <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
          <CommentsSheet
            clipId={targetClip?.id}
            clipTitle={targetClip?.title || targetClip?.caption}
            onClose={() => setMode("feed")}
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  // 3. Initial Loading Guard — prevents any fallback video from mounting and cutting off when `/api/v1/feed` resolves
  if (feedQuery.isPending) {
    return (
      <div className="relative w-full h-dvh bg-black text-white flex flex-col items-center justify-center overflow-hidden select-none">
        <div className="w-full max-w-120 mx-auto px-6 flex flex-col items-center justify-center text-center">
          <LoadingSpinnerState
            title="Preparing your daily reflections..."
            description="Loading verified reminders for your Fajr session."
          />
        </div>
        <BottomNav activeTab="home" variant="dark" />
      </div>
    );
  }

  // 4. Backend / Network Error State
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
                : "Please ensure the Barakah Django backend server is running on port 8000."
            }
            onRetry={() => feedQuery.refetch()}
          />
        </main>
        <BottomNav activeTab="home" />
      </div>
    );
  }

  // 5. Empty State (e.g. `Following` tab when user hasn't followed any scholars yet, or zero unwatched clips)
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
                ? "No unwatched Reels from scholars you follow"
                : "No verified Reels available right now"
            }
            description={
              feedTab === "following"
                ? "Follow verified scholars on the Explore feed or Topic Library to see their latest reflections here."
                : "Check back soon or browse the Topic Library for curated reminders."
            }
            actionLabel={
              feedTab === "following" ? "Switch to Explore" : "Browse Library"
            }
            actionHref={feedTab === "following" ? undefined : "/library"}
            onAction={
              feedTab === "following"
                ? () => setFeedTab("explore")
                : undefined
            }
          />
        </main>
        <BottomNav activeTab="home" />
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

      {/* Full-Viewport Vertical Reels / Shorts Snap Scroller */}
      <div
        key={feedTab}
        ref={scrollerRef}
        onScroll={handleScroll}
        className="w-full max-w-120 mx-auto h-dvh overflow-y-auto snap-y snap-mandatory flex flex-col bg-black no-scrollbar"
      >
        {visibleClips.map((clip, idx) => (
          <SingleReelStage
            key={`${feedTab}-${clip.id}-${idx}`}
            clip={clip}
            index={idx}
            isActive={idx === activeClipIndex}
            shouldPreload={Math.abs(idx - activeClipIndex) <= 1}
            isMuted={isMuted}
            feedTab={feedTab}
            onChangeFeedTab={(tab) => {
              if (tab === "following" && !isUserAuthenticated()) {
                redirectToLogin();
                return;
              }
              setActiveClipIndex(0);
              setFeedTab(tab);
              showToast(
                tab === "following"
                  ? "Showing scholars you follow"
                  : "Exploring verified reminders"
              );
            }}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onOpenComments={(selectedClip) => {
              setActiveCommentsClip(selectedClip);
              setMode("comments");
            }}
            onClipWatched={handleClipWatched}
            onClipEndedOrCapped={() => scrollToClipIndex(idx + 1)}
            onShowToast={showToast}
            onRequireLogin={redirectToLogin}
          />
        ))}
      </div>

      {/* Sleek Dark Frosted Glass Bottom Navigation Bar */}
      <BottomNav activeTab="home" variant="dark" />
    </div>
  );
}
