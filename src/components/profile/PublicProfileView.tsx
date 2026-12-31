"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { BottomNav } from "@/components/layout/BottomNav";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ShareSheet } from "@/components/common/ShareSheet";
import { ClipThumbnail } from "@/components/common/ClipThumbnail";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import { apiRequest, isUserAuthenticated } from "@/lib/apiClient";
import { syncCreatorFollowInCaches } from "@/lib/followSync";
import { subscribeDeviceToPush } from "@/lib/pushNotifications";

export interface CreatorMediaItem {
  id: string;
  format_tab: "lectures" | "reels" | "posts";
  topic_tag: string;
  title: string;
  caption: string;
  speaker_citation?: string;
  duration: string;
  duration_seconds: number;
  views: string;
  views_count: number;
  likes_count: number;
  image_url: string;
  video_url: string;
  created_at_iso: string;
}

export interface PublicCreatorApiResponse {
  slug: string;
  name: string;
  handle: string;
  badge_title: string;
  is_verified_creator: boolean;
  is_self: boolean;
  specialty: string;
  institution: string;
  avatar: string;
  bio: string;
  uploads_count: number;
  followers: string;
  followers_count: number;
  following: string;
  following_count: number;
  lectures_count: number;
  reels_count: number;
  posts_count: number;
  topics: string[];
  is_following: boolean;
  alerts_on: boolean;
  items: CreatorMediaItem[];
  total_filtered_count?: number;
  has_more?: boolean;
  next_offset?: number | null;
}

const CREATOR_PAGE_SIZE = 5;

export function resolveCreatorSlug(nameOrSlug?: string): string {
  if (!nameOrSlug) return "";
  const cleaned = nameOrSlug
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned;
}

function formatCompactCount(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(".0", "")}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(".0", "")}k`;
  }
  return String(num);
}

interface PublicProfileViewProps {
  handle?: string;
}

export function PublicProfileView({ handle }: PublicProfileViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const slug = resolveCreatorSlug(handle);

  const [isFollowing, setIsFollowing] = useState(false);
  const [alertsOn, setAlertsOn] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [activeCategoryTab, setActiveCategoryTab] = useState<
    "lectures" | "reels" | "posts" | "all"
  >("lectures");
  const [activeTopic, setActiveTopic] = useState<string>("All Topics");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [syncedSlug, setSyncedSlug] = useState(slug);
  const [initializedTabSlug, setInitializedTabSlug] = useState<string | null>(null);
  const [syncedCreatorData, setSyncedCreatorData] = useState<
    PublicCreatorApiResponse | undefined
  >(undefined);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);

  if (slug !== syncedSlug) {
    setSyncedSlug(slug);
    setInitializedTabSlug(null);
    setActiveTopic("All Topics");
  }

  // Paginated creator profile fetch (5 videos per request, infinite scroll as user scrolls down)
  const creatorQuery = useInfiniteQuery<PublicCreatorApiResponse>({
    queryKey: ["public-creator", slug, activeCategoryTab, activeTopic],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<PublicCreatorApiResponse>(`/profiles/creators/${slug}`, {
        method: "GET",
        params: {
          tab: activeCategoryTab,
          topic: activeTopic === "All Topics" ? "" : activeTopic,
          offset: typeof pageParam === "number" ? pageParam : 0,
          limit: CREATOR_PAGE_SIZE,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_offset === "number"
        ? lastPage.next_offset
        : undefined,
    staleTime: 2 * 60 * 1000,
  });

  const firstPageData = creatorQuery.data?.pages[0];
  if (firstPageData && firstPageData !== syncedCreatorData) {
    const data = firstPageData;
    setSyncedCreatorData(data);
    setIsFollowing(data.is_following);
    setAlertsOn(data.alerts_on);
    setFollowersCount(data.followers_count);

    // Keep `Lectures` as the 1st tab in the bar; if the user has 0 long-form lectures
    // so far, highlight their first populated format (`reels` or `posts`) on initial load
    if (initializedTabSlug !== slug) {
      setInitializedTabSlug(slug);
      if (data.lectures_count > 0) {
        setActiveCategoryTab("lectures");
      } else if (data.reels_count > 0) {
        setActiveCategoryTab("reels");
      } else if (data.posts_count > 0) {
        setActiveCategoryTab("posts");
      } else {
        setActiveCategoryTab("lectures");
      }
    }
  }

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = creatorQuery;

  // Automatically fetch the next 5 videos when the user scrolls near the bottom of the grid
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const followMutation = useMutation({
    mutationFn: (action: "toggle_follow" | "toggle_alerts") =>
      apiRequest<{
        status: string;
        creator: string;
        is_following: boolean;
        alerts_on: boolean;
        followers_count: number;
      }>(`/profiles/creators/${slug}/follow`, {
        method: "POST",
        params: { action },
      }),
    onSuccess: (res) => {
      setIsFollowing(res.is_following);
      setAlertsOn(res.alerts_on);
      if (typeof res.followers_count === "number") {
        setFollowersCount(res.followers_count);
      }
      syncCreatorFollowInCaches(queryClient, slug, res.is_following);
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed", "following"] });
      queryClient.invalidateQueries({ queryKey: ["public-creator", slug] });
    },
    onError: (err) => {
      triggerToast(
        err instanceof Error ? err.message : "Could not update follow status"
      );
    },
  });

  const handleShareProfile = () => {
    setIsShareOpen(true);
  };

  const creator =
    firstPageData ??
    (syncedCreatorData?.slug === slug ? syncedCreatorData : undefined);
  const filteredItems: CreatorMediaItem[] = [];
  const seenItemIds = new Set<string>();
  for (const page of creatorQuery.data?.pages ?? []) {
    for (const item of page.items) {
      if (!seenItemIds.has(item.id)) {
        seenItemIds.add(item.id);
        filteredItems.push(item);
      }
    }
  }

  const creatorInitial =
    (creator?.name || slug).trim().charAt(0).toUpperCase() || "B";
  const topicChips = creator?.topics?.length
    ? ["All Topics", ...creator.topics]
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Top App Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,30,27,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
          <Link href="/feed" className="flex items-center gap-2">
            <img
              alt="Verinoor App Logo"
              className="h-8 w-8 object-contain"
              src="/images/verinoor-mark.png"
            />
            <span className="text-lg leading-6 text-primary-dark font-bold tracking-tight">
              Verinoor
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-sm leading-5 text-on-surface font-semibold">
              Creator Profile
            </span>
            <UserAvatarButton variant="light" />
          </div>
        </div>
      </header>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
        <div className="flex flex-col w-full pb-8">
          {/* Top Sub-Navigation Bar */}
          <div className="px-4 pt-2 pb-2 flex items-center justify-between">
            <button
              aria-label="Go back"
              onClick={() => router.back()}
              className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark active:scale-95 transition-all flex items-center justify-center cursor-pointer"
              type="button"
            >
              <MaterialIcon name="arrow_back" className="text-[22px]" />
            </button>
            <div className="flex flex-col items-center min-w-0 px-2">
              <span className="text-base leading-6 font-semibold text-on-surface tracking-tight truncate">
                {creator ? creator.name : `@${slug}`}
              </span>
              <span className="text-xs leading-4 text-on-surface-variant font-medium">
                {creator ? creator.handle : ""}
              </span>
            </div>
            <button
              aria-label="Share Creator Profile"
              onClick={handleShareProfile}
              className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark active:scale-95 transition-all flex items-center justify-center cursor-pointer"
              type="button"
            >
              <MaterialIcon name="ios_share" className="text-xl" />
            </button>
          </div>

          {creatorQuery.isLoading && !creator && (
            <div className="px-4 pt-2 flex flex-col gap-4">
              <div className="h-52 rounded-xl bg-surface-container-low animate-pulse" />
              <CardSkeletonGrid count={4} columns={2} aspect="reel" />
            </div>
          )}

          {creatorQuery.isError && (
            <div className="px-4 pt-6">
              <ErrorState
                title="Creator profile not found"
                message={
                  creatorQuery.error instanceof Error
                    ? creatorQuery.error.message
                    : `Could not load @${slug}'s profile.`
                }
                onRetry={() => creatorQuery.refetch()}
              />
            </div>
          )}

          {creator && (
            <>
              {/* Profile Hero & Uploader Identity Card */}
              <div className="px-4 mt-1">
                <div className="bg-surface-container-lowest rounded-xl p-4 shadow-2xs flex flex-col gap-4 relative overflow-hidden">
                  <div className="absolute -top-12 -right-12 w-36 h-36 bg-primary-fixed/20 rounded-full blur-2xl pointer-events-none" />

                  <div className="flex items-start gap-4 relative">
                    <div className="relative shrink-0">
                      <div className="w-20 h-20 rounded-full overflow-hidden p-0.5 bg-linear-to-tr from-secondary to-primary-container shadow-md">
                        {creator.avatar ? (
                          <img
                            className="w-full h-full object-cover rounded-full"
                            alt={creator.name}
                            src={creator.avatar}
                          />
                        ) : (
                          <div className="w-full h-full rounded-full bg-primary-container text-on-primary flex items-center justify-center text-2xl font-bold">
                            {creatorInitial}
                          </div>
                        )}
                      </div>
                      {creator.is_verified_creator && (
                        <div
                          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-secondary text-surface-container-lowest flex items-center justify-center shadow-md"
                          title="Verified Creator"
                        >
                          <MaterialIcon
                            name="verified"
                            className="text-[15px]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col min-w-0 pt-0.5 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container text-primary-dark text-[11px] leading-3.5 font-semibold">
                          <MaterialIcon
                            name={
                              creator.is_verified_creator
                                ? "verified_user"
                                : "person"
                            }
                            className="text-[13px] text-primary-dark"
                          />
                          {creator.badge_title}
                        </span>
                        {creator.specialty && (
                          <span className="text-[11px] leading-3.5 text-on-surface-variant">
                            • {creator.specialty}
                          </span>
                        )}
                      </div>

                      <h1 className="text-xl leading-7 font-semibold text-on-surface mt-1 truncate">
                        {creator.name}
                      </h1>
                      <span className="text-xs text-on-surface-variant">
                        {creator.handle}
                      </span>

                      {creator.institution && (
                        <div className="flex items-center gap-1.5 text-on-surface-variant mt-1">
                          <MaterialIcon
                            name="school"
                            className="text-sm text-primary-dark shrink-0"
                          />
                          <span className="text-xs leading-4 font-medium truncate">
                            {creator.institution}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bio Statement (only rendered if non-empty) */}
                  {creator.bio && (
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      {creator.bio}
                    </p>
                  )}

                  {/* 3-Column Live Stats Bar: Uploads • Followers • Following */}
                  <div className="grid grid-cols-3 gap-1 py-2 px-1 bg-surface-container-low rounded-xl text-center">
                    <div className="flex flex-col items-center justify-center p-1">
                      <span className="text-lg leading-6 text-primary-dark font-bold">
                        {formatCompactCount(creator.uploads_count)}
                      </span>
                      <span className="text-[11px] leading-3.5 text-on-surface-variant">
                        Uploads
                      </span>
                    </div>
                    <div className="flex flex-col items-center justify-center p-1">
                      <span className="text-lg leading-6 text-primary-dark font-bold">
                        {formatCompactCount(followersCount)}
                      </span>
                      <span className="text-[11px] leading-3.5 text-on-surface-variant">
                        Followers
                      </span>
                    </div>
                    <div className="flex flex-col items-center justify-center p-1">
                      <span className="text-lg leading-6 text-primary-dark font-bold">
                        {formatCompactCount(creator.following_count)}
                      </span>
                      <span className="text-[11px] leading-3.5 text-on-surface-variant">
                        Following
                      </span>
                    </div>
                  </div>

                  {/* Context-Aware CTA Row: Edit Profile when viewing yourself, Follow + Bell when viewing another member */}
                  {creator.is_self ? (
                    <div className="flex items-center gap-2 mt-0.5">
                      <Link
                        href="/profile"
                        className="flex-1 h-11 px-4 rounded-full bg-primary-container text-on-primary text-sm leading-5 font-semibold flex items-center justify-center gap-2 shadow-2xs hover:opacity-95 transition-opacity"
                      >
                        <MaterialIcon name="edit" className="text-lg" />
                        <span>Edit Your Profile</span>
                      </Link>
                      <button
                        type="button"
                        onClick={handleShareProfile}
                        aria-label="Share your profile"
                        className="h-11 px-4 rounded-full bg-surface-container text-primary-dark text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-high transition-colors cursor-pointer"
                      >
                        <MaterialIcon name="share" className="text-base" />
                        <span>Share</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <button
                        onClick={() => {
                          if (!isUserAuthenticated()) {
                            router.push(
                              `/auth?mode=login&next=${encodeURIComponent(
                                `/creator/${slug}`
                              )}`
                            );
                            return;
                          }
                          const nextFollow = !isFollowing;
                          setIsFollowing(nextFollow);
                          followMutation.mutate("toggle_follow");
                          triggerToast(
                            nextFollow
                              ? `Following ${creator.name}`
                              : `Unfollowed ${creator.name}`
                          );
                        }}
                        className={`flex-1 h-11 px-4 rounded-full text-sm leading-5 font-semibold flex items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all cursor-pointer ${
                          isFollowing
                            ? "bg-surface-container text-primary-dark"
                            : "bg-primary-container text-on-primary"
                        }`}
                        type="button"
                      >
                        <MaterialIcon
                          name={isFollowing ? "check" : "add"}
                          className="text-lg"
                        />
                        <span>{isFollowing ? "Following" : "Follow"}</span>
                      </button>

                      <button
                        aria-label="Toggle upload reminders"
                        onClick={async () => {
                          if (!isUserAuthenticated()) {
                            router.push(
                              `/auth?mode=login&next=${encodeURIComponent(
                                `/creator/${slug}`
                              )}`
                            );
                            return;
                          }
                          const nextAlerts = !alertsOn;
                          setAlertsOn(nextAlerts);
                          if (nextAlerts) setIsFollowing(true);
                          followMutation.mutate("toggle_alerts");
                          if (nextAlerts) {
                            const pushResult = await subscribeDeviceToPush();
                            if (
                              !pushResult.ok &&
                              (pushResult.reason === "ios_install_required" ||
                                pushResult.reason === "denied")
                            ) {
                              triggerToast(pushResult.message);
                              return;
                            }
                            triggerToast(
                              `Notifications enabled for ${creator.name}`
                            );
                          } else {
                            triggerToast("Notifications muted");
                          }
                        }}
                        className={`w-11 h-11 shrink-0 rounded-full bg-surface-container hover:text-primary-dark active:scale-95 transition-all flex items-center justify-center cursor-pointer ${
                          alertsOn ? "text-secondary" : "text-on-surface-variant"
                        }`}
                        type="button"
                      >
                        <MaterialIcon
                          name={
                            alertsOn
                              ? "notifications_active"
                              : "notifications_none"
                          }
                          className="text-xl"
                          style={{
                            fontVariationSettings: alertsOn
                              ? "'FILL' 1"
                              : "'FILL' 0",
                          }}
                        />
                      </button>

                      <button
                        aria-label="Share profile link"
                        onClick={handleShareProfile}
                        className="w-11 h-11 shrink-0 rounded-full bg-surface-container text-on-surface-variant hover:text-primary-dark active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                        type="button"
                      >
                        <MaterialIcon name="share" className="text-xl" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Sacred Verification Note */}
              <div className="px-4 mt-2">
                <div className="bg-surface-container-low/80 rounded-lg p-2.5 flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
                    <MaterialIcon
                      name="verified_user"
                      className="text-base text-primary-dark"
                    />
                  </div>
                  <p className="text-[11px] leading-snug text-on-surface-variant">
                    Every upload on Verinoor passes Sacred Verification before
                    appearing publicly.
                  </p>
                </div>
              </div>

              {/* Content Tabs: Lectures (1st tab) • Reels • Posts • All */}
              <div className="mt-4 flex flex-col">
                <div
                  className="px-4 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
                  role="tablist"
                >
                  <button
                    aria-selected={activeCategoryTab === "lectures"}
                    onClick={() => setActiveCategoryTab("lectures")}
                    className={`px-4 py-2 rounded-full text-xs leading-4 shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeCategoryTab === "lectures"
                        ? "font-semibold bg-primary-dark text-on-primary shadow-2xs"
                        : "font-medium bg-surface-container-lowest text-on-surface-variant hover:text-primary-dark"
                    }`}
                    role="tab"
                    type="button"
                  >
                    <MaterialIcon name="play_circle" className="text-[15px]" />
                    <span>Lectures ({creator.lectures_count})</span>
                  </button>

                  <button
                    aria-selected={activeCategoryTab === "reels"}
                    onClick={() => setActiveCategoryTab("reels")}
                    className={`px-4 py-2 rounded-full text-xs leading-4 shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeCategoryTab === "reels"
                        ? "font-semibold bg-primary-dark text-on-primary shadow-2xs"
                        : "font-medium bg-surface-container-lowest text-on-surface-variant hover:text-primary-dark"
                    }`}
                    role="tab"
                    type="button"
                  >
                    <MaterialIcon
                      name="video_library"
                      className="text-[15px]"
                    />
                    <span>Reels ({creator.reels_count})</span>
                  </button>

                  <button
                    aria-selected={activeCategoryTab === "posts"}
                    onClick={() => setActiveCategoryTab("posts")}
                    className={`px-4 py-2 rounded-full text-xs leading-4 shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeCategoryTab === "posts"
                        ? "font-semibold bg-primary-dark text-on-primary shadow-2xs"
                        : "font-medium bg-surface-container-lowest text-on-surface-variant hover:text-primary-dark"
                    }`}
                    role="tab"
                    type="button"
                  >
                    <MaterialIcon name="image" className="text-[15px]" />
                    <span>Posts ({creator.posts_count})</span>
                  </button>

                  <button
                    aria-selected={activeCategoryTab === "all"}
                    onClick={() => setActiveCategoryTab("all")}
                    className={`px-4 py-2 rounded-full text-xs leading-4 shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeCategoryTab === "all"
                        ? "font-semibold bg-primary-dark text-on-primary shadow-2xs"
                        : "font-medium bg-surface-container-lowest text-on-surface-variant hover:text-primary-dark"
                    }`}
                    role="tab"
                    type="button"
                  >
                    <MaterialIcon name="grid_view" className="text-[15px]" />
                    <span>All ({creator.uploads_count})</span>
                  </button>
                </div>

                {/* Dynamic Topic Filter Chips (only shown when creator has > 1 topic) */}
                {topicChips.length > 2 && (
                  <div className="px-4 mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <span className="text-[11px] leading-3.5 text-on-surface-variant shrink-0 mr-1">
                      Topic:
                    </span>
                    {topicChips.map((chip) => {
                      const isSelected = activeTopic === chip;
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setActiveTopic(chip)}
                          className={`px-2.5 py-1 rounded-full text-[11px] leading-3.5 shrink-0 transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-surface-container-high text-primary-dark font-semibold"
                              : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2-Column Live Media Grid (5 per page infinite scroll) or Truthful Empty State */}
                {creatorQuery.isLoading ? (
                  <div className="px-4 mt-2.5">
                    <CardSkeletonGrid count={4} columns={2} aspect="reel" />
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="px-4 pt-4">
                    <EmptyState
                      icon={
                        activeCategoryTab === "posts"
                          ? "image"
                          : "video_library"
                      }
                      title={
                        activeCategoryTab === "lectures"
                          ? "No long-form lectures uploaded yet"
                          : activeCategoryTab === "posts"
                            ? "No image posts uploaded yet"
                            : "No uploads in this filter yet"
                      }
                      description={
                        creator.uploads_count > 0 && activeCategoryTab !== "all"
                          ? `Switch to Reels or All to explore ${creator.name}'s ${creator.uploads_count} verified uploads.`
                          : `${creator.name} hasn't published verified ${activeCategoryTab} yet.`
                      }
                      actionLabel={
                        creator.uploads_count > 0 && activeCategoryTab !== "all"
                          ? `View All (${creator.uploads_count})`
                          : creator.is_self
                            ? "Share a Benefit"
                            : undefined
                      }
                      actionHref={
                        creator.uploads_count === 0 && creator.is_self
                          ? "/submit"
                          : undefined
                      }
                      onAction={
                        creator.uploads_count > 0 && activeCategoryTab !== "all"
                          ? () => {
                              setActiveCategoryTab("all");
                              setActiveTopic("All Topics");
                            }
                          : undefined
                      }
                    />
                  </div>
                ) : (
                  <div className="px-4 mt-2.5 flex flex-col gap-3">
                    <div className="grid grid-cols-2 gap-2.5">
                    {filteredItems.map((card) => {
                      const watchHref = `/creator/${creator.slug}/watch?clip=${card.id}&tab=${activeCategoryTab}${
                        activeTopic !== "All Topics"
                          ? `&topic=${encodeURIComponent(activeTopic)}`
                          : ""
                      }`;
                      return (
                        <Link
                          href={watchHref}
                          key={card.id}
                          className="barakah-grid-card bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs flex flex-col group cursor-pointer active:scale-[0.98] transition-transform"
                        >
                          <div className="relative w-full aspect-9/13 bg-black overflow-hidden">
                            {card.image_url || card.video_url ? (
                              <ClipThumbnail
                                imageUrl={card.image_url}
                                videoUrl={card.video_url}
                                alt={card.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                iconClassName="text-4xl"
                              />
                            ) : (
                              <div className="w-full h-full bg-surface-container flex items-center justify-center p-4 text-center">
                                <p className="text-xs text-on-surface font-medium line-clamp-4">
                                  {card.caption}
                                </p>
                              </div>
                            )}

                            <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-black/20 pointer-events-none" />
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-xs bg-inverse-surface/75 text-inverse-on-surface text-[11px] leading-3.5 backdrop-blur-xs pointer-events-none">
                              {card.duration}
                            </span>
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-surface-container-lowest/90 text-primary-dark text-[10px] leading-3.5 font-semibold backdrop-blur-xs pointer-events-none truncate max-w-[65%]">
                              {card.topic_tag}
                            </span>
                            <div className="absolute bottom-2 inset-x-2 flex items-center justify-between text-on-primary pointer-events-none">
                              <div className="flex items-center gap-1 text-[11px] leading-3.5">
                                <MaterialIcon
                                  name="visibility"
                                  className="text-sm"
                                />
                                <span>{card.views}</span>
                              </div>
                              {creator.is_verified_creator && (
                                <MaterialIcon
                                  name="verified"
                                  className="text-base text-secondary-fixed"
                                  style={{ fontVariationSettings: "'FILL' 1" }}
                                />
                              )}
                            </div>
                          </div>

                          <div className="p-2.5 flex flex-col gap-0.5">
                            <h3 className="text-xs text-on-surface font-semibold line-clamp-2 leading-snug">
                              {card.title}
                            </h3>
                          </div>
                        </Link>
                      );
                    })}
                    </div>

                    {/* Infinite scroll sentinel & subtle loading indicator */}
                    <div ref={loadMoreRef} className="w-full py-2 flex items-center justify-center">
                      {isFetchingNextPage && (
                        <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium">
                          <span className="w-4 h-4 rounded-full border-2 border-primary-dark/20 border-t-primary-dark animate-spin" />
                          <span>Loading more uploads...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      <BottomNav activeTab="profile" />

      <ShareSheet
        isOpen={isShareOpen}
        payload={
          isShareOpen
            ? {
                url:
                  typeof window !== "undefined"
                    ? `${window.location.origin}/creator/${encodeURIComponent(creator?.slug || slug)}`
                    : `/creator/${encodeURIComponent(creator?.slug || slug)}`,
                title: creator?.name || slug,
                creatorName: creator?.handle || `@${slug}`,
                previewImageUrl: creator?.avatar || undefined,
                kind: "profile",
              }
            : null
        }
        onClose={() => setIsShareOpen(false)}
        onShowToast={triggerToast}
      />
    </div>
  );
}
