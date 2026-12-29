"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useTheme } from "@/hooks/useTheme";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { BottomNav } from "@/components/layout/BottomNav";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ShareSheet } from "@/components/common/ShareSheet";
import { ClipThumbnail } from "@/components/common/ClipThumbnail";
import { VerificationProgressView } from "@/components/moderation";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import {
  clearAuthSession,
  apiRequest,
  getCookieAuthUser,
  updateCookieAuthUser,
} from "@/lib/apiClient";
import {
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "@/lib/pushNotifications";

export interface ProfileMediaCard {
  id: string;
  tab: "lectures" | "saved" | "submissions";
  title: string;
  image_url?: string;
  video_url?: string;
  alt?: string;
  top_badge_label?: string;
  top_badge_variant?: "verified" | "admonition";
  duration_or_queue_label: string;
  is_pending_card?: boolean;
  views_or_submitted_label: string;
  topic_or_status_tag: string;
  is_draft_tag?: boolean;
  verification_status?: string;
  rejection_code?: string;
}

export interface UserProfileResponse {
  id: string;
  username: string;
  full_name: string;
  email: string;
  country_code: string;
  role?: "USER" | "SCHOLAR" | "MODERATOR";
  is_staff?: boolean;
  avatar_url: string;
  bio: string;
  specialty: string;
  institution: string;
  is_email_verified: boolean;
  is_verified_creator: boolean;
  notifications_enabled?: boolean;
  badge_title: string;
  daily_watch_limit: 30 | 50 | 75;
  extra_quota_granted?: number;
  effective_limit?: number;
  watched_today: number;
  remaining_today: number;
  followers_count: number;
  following_count: number;
  uploads_count: number;
  saved_count: number;
  submissions_count: number;
  lectures: ProfileMediaCard[];
  saved_items: ProfileMediaCard[];
  submissions: ProfileMediaCard[];
  lectures_has_more?: boolean;
  saved_has_more?: boolean;
  submissions_has_more?: boolean;
}

interface ProfileMediaPageResponse {
  tab: "lectures" | "saved" | "submissions";
  items: ProfileMediaCard[];
  offset: number;
  limit: number;
  total_count: number;
  has_more: boolean;
  next_offset: number | null;
}

const PROFILE_MEDIA_PAGE_SIZE = 5;

function sanitizeAvatarUrl(url?: string | null): string {
  const trimmed = (url || "").trim();
  if (!trimmed || trimmed.includes("lh3.googleusercontent.com/aida-public")) {
    return "";
  }
  return trimmed;
}

function formatCompactCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(".0", "")}k`;
  }
  return String(count);
}

export function ProfileView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, preference, toggleTheme, setThemePreference } = useTheme();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<
    "lectures" | "saved" | "submissions"
  >("lectures");
  const [showWatchLimitModal, setShowWatchLimitModal] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [showLogoutConfirmModal, setShowLogoutConfirmModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [selectedSubmission, setSelectedSubmission] =
    useState<ProfileMediaCard | null>(null);
  const [clipPendingDelete, setClipPendingDelete] =
    useState<ProfileMediaCard | null>(null);
  const [recentlyDeleted, setRecentlyDeleted] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const cookieUser = getCookieAuthUser();

  const [displayName, setDisplayName] = useState(
    cookieUser?.full_name || "Brother Tariq Al-Hashimi"
  );
  const [usernameInput, setUsernameInput] = useState(
    cookieUser?.username || "tariq.hashimi"
  );
  const [bio, setBio] = useState(
    cookieUser?.bio ||
      "Sharing intentional Tadabbur reflections, Qur'an insights, and Fajr reminders for daily peace."
  );
  const [specialty, setSpecialty] = useState(
    cookieUser?.specialty || "Tadabbur"
  );
  const [institution, setInstitution] = useState(
    cookieUser?.institution || "Barakah Sanctuary"
  );
  const [badgeTitle, setBadgeTitle] = useState(
    cookieUser?.badge_title || ""
  );
  const [avatarUrl, setAvatarUrl] = useState(
    sanitizeAvatarUrl(cookieUser?.avatar_url)
  );
  const [pendingAvatarUrl, setPendingAvatarUrl] = useState(
    sanitizeAvatarUrl(cookieUser?.avatar_url)
  );
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const normalizeDailyLimit = (value?: number | null): 30 | 50 | 75 => {
    if (value === 50 || value === 75) return value;
    return 30;
  };
  const [dailyLimit, setDailyLimit] = useState<30 | 50 | 75>(
    normalizeDailyLimit(cookieUser?.daily_watch_limit)
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    Boolean(cookieUser?.notifications_enabled)
  );
  const [pendingLimit, setPendingLimit] = useState<30 | 50 | 75>(30);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  // Live TanStack Query + Axios fetch against Django `/api/v1/profiles/me`
  const profileQuery = useQuery<UserProfileResponse>({
    queryKey: ["my-profile"],
    queryFn: () =>
      apiRequest<UserProfileResponse>("/profiles/me", { method: "GET" }),
  });

  // Paginated infinite scroll (5 items per API call) for Lectures / Saved / Submissions
  const tabItemsQuery = useInfiniteQuery<ProfileMediaPageResponse>({
    queryKey: ["my-profile-items", activeTab],
    initialPageParam: 0,
    enabled: Boolean(profileQuery.data),
    queryFn: ({ pageParam }) =>
      apiRequest<ProfileMediaPageResponse>("/profiles/me/items", {
        method: "GET",
        params: {
          tab: activeTab,
          offset: typeof pageParam === "number" ? pageParam : 0,
          limit: PROFILE_MEDIA_PAGE_SIZE,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_offset === "number"
        ? lastPage.next_offset
        : undefined,
    staleTime: 2 * 60 * 1000,
  });

  const {
    hasNextPage: hasMoreTabItems,
    isFetchingNextPage: isFetchingMoreTabItems,
    fetchNextPage: fetchNextTabItemsPage,
  } = tabItemsQuery;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasMoreTabItems || isFetchingMoreTabItems) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextTabItemsPage();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreTabItems, isFetchingMoreTabItems, fetchNextTabItemsPage]);

  const [syncedProfileData, setSyncedProfileData] = useState<
    UserProfileResponse | undefined
  >(undefined);
  if (
    profileQuery.data &&
    !isEditingProfile &&
    profileQuery.data !== syncedProfileData
  ) {
    const p = profileQuery.data;
    setSyncedProfileData(p);
    setDisplayName(p.full_name);
    setUsernameInput(p.username);
    setBio(p.bio);
    setSpecialty(p.specialty || "Tadabbur");
    setInstitution(p.institution || "Barakah Sanctuary");
    setBadgeTitle(p.badge_title || "Verified Creator • Tadabbur");
    setNotificationsEnabled(Boolean(p.notifications_enabled));
    const cleanAvatar = sanitizeAvatarUrl(p.avatar_url);
    setAvatarUrl(cleanAvatar);
    setPendingAvatarUrl(cleanAvatar);
    if (
      p.daily_watch_limit === 30 ||
      p.daily_watch_limit === 50 ||
      p.daily_watch_limit === 75
    ) {
      setDailyLimit(p.daily_watch_limit);
    }
  }

  // Optimistic mutation for updating profile fields & avatar (`PATCH /api/v1/profiles/me`)
  const updateProfileMutation = useMutation({
    mutationFn: (payload: {
      full_name?: string;
      username?: string;
      bio?: string;
      avatar_url?: string;
      specialty?: string;
      institution?: string;
      badge_title?: string;
      notifications_enabled?: boolean;
    }) =>
      apiRequest<UserProfileResponse>("/profiles/me", {
        method: "PATCH",
        data: payload,
      }),
    onMutate: async (newPayload) => {
      await queryClient.cancelQueries({ queryKey: ["my-profile"] });
      const previousProfile =
        queryClient.getQueryData<UserProfileResponse>(["my-profile"]);

      if (previousProfile) {
        queryClient.setQueryData<UserProfileResponse>(["my-profile"], {
          ...previousProfile,
          full_name: newPayload.full_name ?? previousProfile.full_name,
          username: newPayload.username ?? previousProfile.username,
          bio: newPayload.bio ?? previousProfile.bio,
          avatar_url: newPayload.avatar_url ?? previousProfile.avatar_url,
          specialty: newPayload.specialty ?? previousProfile.specialty,
          institution: newPayload.institution ?? previousProfile.institution,
          badge_title: newPayload.badge_title ?? previousProfile.badge_title,
        });
      }
      return { previousProfile };
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(["my-profile"], updatedProfile);
      setDisplayName(updatedProfile.full_name);
      setUsernameInput(updatedProfile.username);
      setBio(updatedProfile.bio);
      setAvatarUrl(updatedProfile.avatar_url);
      setSpecialty(updatedProfile.specialty);
      setInstitution(updatedProfile.institution);
      setBadgeTitle(updatedProfile.badge_title);
      updateCookieAuthUser({
        full_name: updatedProfile.full_name,
        username: updatedProfile.username,
        avatar_url: updatedProfile.avatar_url,
        bio: updatedProfile.bio,
        specialty: updatedProfile.specialty,
        institution: updatedProfile.institution,
        badge_title: updatedProfile.badge_title,
        notifications_enabled: updatedProfile.notifications_enabled,
      });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["public-creator"] });
    },
    onError: (err, _vars, context) => {
      if (context?.previousProfile) {
        queryClient.setQueryData(["my-profile"], context.previousProfile);
      }
      triggerToast(
        err instanceof Error ? err.message : "Could not update profile"
      );
    },
  });

  // Optimistic mutation for updating Daily Watch Limit (`PATCH /api/v1/profiles/me/watch-limit`)
  const updateWatchLimitMutation = useMutation({
    mutationFn: (newLimit: 30 | 50 | 75) =>
      apiRequest<UserProfileResponse>("/profiles/me/watch-limit", {
        method: "PATCH",
        data: { daily_watch_limit: newLimit },
      }),
    onMutate: async (newLimit) => {
      setDailyLimit(newLimit);
      await queryClient.cancelQueries({ queryKey: ["my-profile"] });
      const previousProfile =
        queryClient.getQueryData<UserProfileResponse>(["my-profile"]);
      if (previousProfile) {
        queryClient.setQueryData<UserProfileResponse>(["my-profile"], {
          ...previousProfile,
          daily_watch_limit: newLimit,
          remaining_today: Math.max(0, newLimit - previousProfile.watched_today),
        });
      }
      return { previousProfile };
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(["my-profile"], updatedProfile);
      updateCookieAuthUser({
        daily_watch_limit: updatedProfile.daily_watch_limit,
      });
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      triggerToast(
        `Daily limit saved: ${updatedProfile.daily_watch_limit} clips / day`
      );
    },
    onError: (err, _newLimit, context) => {
      if (context?.previousProfile) {
        queryClient.setQueryData(["my-profile"], context.previousProfile);
        setDailyLimit(context.previousProfile.daily_watch_limit);
      }
      triggerToast(
        err instanceof Error ? err.message : "Could not update watch limit"
      );
    },
  });

  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiRequest<UserProfileResponse>("/profiles/me/avatar", {
        method: "POST",
        data: formData,
        timeout: 60000,
      });
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(["my-profile"], updatedProfile);
      const cleanAvatar = sanitizeAvatarUrl(updatedProfile.avatar_url);
      setAvatarUrl(cleanAvatar);
      setPendingAvatarUrl(cleanAvatar);
      setPendingAvatarFile(null);
      updateCookieAuthUser({ avatar_url: cleanAvatar });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["public-creator"] });
      triggerToast("Profile avatar updated");
    },
    onError: (err) => {
      triggerToast(
        err instanceof Error ? err.message : "Could not upload profile photo"
      );
    },
  });

  // Refresh every surface a deleted or restored post can appear on.
  const refreshContentSurfaces = () => {
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    queryClient.invalidateQueries({ queryKey: ["my-profile-items"] });
    queryClient.invalidateQueries({ queryKey: ["public-creator"] });
    queryClient.invalidateQueries({ queryKey: ["home-feed"] });
    queryClient.invalidateQueries({ queryKey: ["library"] });
    queryClient.invalidateQueries({ queryKey: ["saved"] });
  };

  const deleteClipMutation = useMutation({
    mutationFn: (clipId: string) =>
      apiRequest<{ clip_id: string; message: string }>(
        `/content/clips/${clipId}`,
        { method: "DELETE" }
      ),
    onSuccess: (_res, clipId) => {
      const removed = clipPendingDelete;
      setClipPendingDelete(null);
      setSelectedSubmission(null);
      refreshContentSurfaces();
      // The server keeps the post recoverable for 30 days; surface that as an
      // undo rather than making the person re-upload after a misplaced tap.
      setRecentlyDeleted({
        id: clipId,
        title: removed?.title || "Your post",
      });
    },
    onError: (err) => {
      setClipPendingDelete(null);
      triggerToast(
        err instanceof Error ? err.message : "Could not remove that post"
      );
    },
  });

  const restoreClipMutation = useMutation({
    mutationFn: (clipId: string) =>
      apiRequest<{ clip_id: string; message: string }>(
        `/content/clips/${clipId}/restore`,
        { method: "POST" }
      ),
    onSuccess: () => {
      setRecentlyDeleted(null);
      refreshContentSurfaces();
      triggerToast("Your post is back");
    },
    onError: (err) => {
      setRecentlyDeleted(null);
      triggerToast(
        err instanceof Error ? err.message : "Could not restore that post"
      );
    },
  });

  // Handle local device photo upload -> preview via object URL, upload multipart to S3
  const handleAvatarFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      triggerToast("Please choose an image smaller than 5 MB");
      return;
    }
    if (pendingAvatarUrl.startsWith("blob:")) {
      URL.revokeObjectURL(pendingAvatarUrl);
    }
    setPendingAvatarFile(file);
    setPendingAvatarUrl(URL.createObjectURL(file));
  };

  const handleSaveAvatar = () => {
    setShowAvatarModal(false);
    if (pendingAvatarFile) {
      uploadAvatarMutation.mutate(pendingAvatarFile);
      return;
    }
    const cleanNext =
      pendingAvatarUrl.startsWith("blob:") || pendingAvatarUrl.startsWith("data:")
        ? ""
        : sanitizeAvatarUrl(pendingAvatarUrl);
    setAvatarUrl(cleanNext);
    updateProfileMutation.mutate(
      { avatar_url: cleanNext },
      {
        onSuccess: () => {
          triggerToast(
            cleanNext ? "Profile avatar updated" : "Profile photo removed"
          );
        },
      }
    );
  };

  const handleSaveProfileDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      triggerToast("Display name cannot be empty");
      return;
    }
    setIsEditingProfile(false);
    updateProfileMutation.mutate(
      {
        full_name: displayName.trim(),
        username: usernameInput.trim().replace(/^@/, ""),
        bio: bio.trim(),
        specialty: specialty.trim(),
        institution: institution.trim(),
        badge_title: badgeTitle.trim(),
      },
      {
        onSuccess: () => {
          triggerToast("Profile changes saved immediately");
        },
      }
    );
  };

  const watchedToday = profileQuery.data?.watched_today ?? 0;
  const extraQuotaToday = profileQuery.data?.extra_quota_granted ?? 0;
  const effectiveLimitToday =
    profileQuery.data && profileQuery.data.daily_watch_limit === dailyLimit
      ? (profileQuery.data.effective_limit ?? dailyLimit + extraQuotaToday)
      : dailyLimit + extraQuotaToday;
  const remainingToday =
    profileQuery.data && profileQuery.data.daily_watch_limit === dailyLimit
      ? profileQuery.data.remaining_today
      : Math.max(0, effectiveLimitToday - watchedToday);
  const progressPercentage = Math.min(
    100,
    Math.round((watchedToday / Math.max(1, effectiveLimitToday)) * 100)
  );

  const lecturesList = profileQuery.data?.lectures ?? [];
  const savedList = profileQuery.data?.saved_items ?? [];
  const submissionsList = profileQuery.data?.submissions ?? [];

  const fallbackInitialItems =
    activeTab === "lectures"
      ? lecturesList
      : activeTab === "saved"
        ? savedList
        : submissionsList;

  const paginatedItems: ProfileMediaCard[] = [];
  const seenProfileItemIds = new Set<string>();
  for (const page of tabItemsQuery.data?.pages ?? []) {
    for (const item of page.items) {
      if (!seenProfileItemIds.has(item.id)) {
        seenProfileItemIds.add(item.id);
        paginatedItems.push(item);
      }
    }
  }

  const displayedItems =
    tabItemsQuery.data && tabItemsQuery.data.pages.length > 0
      ? paginatedItems
      : fallbackInitialItems;

  const followersCount = profileQuery.data?.followers_count ?? 0;
  const followingCount = profileQuery.data?.following_count ?? 0;
  const uploadsCount =
    profileQuery.data?.uploads_count ?? lecturesList.length;
  const cleanUsername = usernameInput.trim().replace(/^@/, "");
  const publicProfileHref = cleanUsername ? `/creator/${cleanUsername}` : "";
  const profileInitial = (displayName || cleanUsername || "B")
    .trim()
    .charAt(0)
    .toUpperCase();
  const savedCount = profileQuery.data?.saved_count ?? savedList.length;
  const submissionsCount =
    profileQuery.data?.submissions_count ?? submissionsList.length;

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Stitch Profile Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,30,27,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
          <Link href="/feed" className="flex items-center gap-2">
            <img
              alt="Barakah App Logo"
              className="h-8 w-auto object-contain"
              src="/images/barakah-logo.png"
            />
            <span className="text-lg leading-6 text-primary-dark font-bold tracking-tight">
              Barakah
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-base leading-6 text-on-surface font-semibold">
              Profile
            </h1>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("account-preferences");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Account Settings"
            >
              <MaterialIcon name="settings" className="text-xl" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-24 bg-surface">
        <div className="flex flex-col w-full px-4 py-4 gap-6">
          {/* User Profile Header Card */}
          <section className="bg-surface-container-lowest rounded-xl p-6 shadow-2xs flex flex-col items-center text-center">
            {/* Interactive Avatar with Edit Camera Trigger */}
            <div className="relative mb-2 group">
              <button
                type="button"
                onClick={() => {
                  setPendingAvatarUrl(avatarUrl);
                  setShowAvatarModal(true);
                }}
                aria-label="Edit profile avatar"
                className="relative block w-20 h-20 rounded-full overflow-hidden shadow-md cursor-pointer focus:outline-none"
              >
                {avatarUrl ? (
                  <img
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    alt={displayName}
                    src={avatarUrl}
                  />
                ) : (
                  <span className="w-full h-full bg-primary-dark text-on-primary text-2xl font-bold flex items-center justify-center">
                    {profileInitial}
                  </span>
                )}
                <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <MaterialIcon name="edit" className="text-lg" />
                </div>
              </button>

              {/* Edit Avatar Badge Button (Bottom-Left) */}
              <button
                type="button"
                onClick={() => {
                  setPendingAvatarUrl(avatarUrl);
                  setShowAvatarModal(true);
                }}
                aria-label="Change Avatar Photo"
                title="Change Avatar Photo"
                className="absolute bottom-0 -left-1 w-6 h-6 rounded-full bg-primary-dark text-on-primary flex items-center justify-center shadow-2xs hover:scale-105 transition-transform cursor-pointer"
              >
                <MaterialIcon name="edit" className="text-xs" />
              </button>

              {/* Verified Creator Gold Badge (Bottom-Right) */}
              <span
                className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shadow-2xs"
                title="Verified Creator"
              >
                <MaterialIcon
                  name="verified"
                  className="text-sm"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                />
              </span>
            </div>

            <div className="flex items-center gap-1">
              <h2 className="text-xl leading-7 font-semibold text-on-surface">
                {displayName}
              </h2>
              <MaterialIcon
                name="check_circle"
                className="text-lg text-secondary"
                title="Verified"
              />
            </div>

            <div className="flex items-center gap-1 mt-1 flex-wrap justify-center">
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-tertiary-fixed-variant text-[11px] leading-3.5 font-medium flex items-center gap-1">
                <MaterialIcon
                  name="verified_user"
                  className="text-xs text-primary-dark"
                />
                {badgeTitle}
              </span>
              <span className="text-outline text-[13px] leading-4.5">•</span>
              <span className="text-[13px] leading-4.5 text-on-surface-variant">
                @{usernameInput.replace(/^@/, "")}
              </span>
            </div>

            {institution && (
              <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1 flex items-center gap-1">
                <MaterialIcon
                  name="school"
                  className="text-xs text-primary-dark"
                />
                <span>
                  {institution}
                  {specialty ? ` • ${specialty}` : ""}
                </span>
              </span>
            )}

            {isEditingProfile ? (
              <form
                onSubmit={handleSaveProfileDetails}
                className="w-full mt-3 flex flex-col gap-2.5 text-left bg-surface-container-low p-3.5 rounded-xl border border-surface-container-high/60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-primary-dark">
                    Edit Profile Information
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAvatarUrl(avatarUrl);
                      setShowAvatarModal(true);
                    }}
                    className="min-h-12 px-2 text-sm font-semibold text-primary-dark hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <MaterialIcon name="image" className="text-base" />
                    <span>Change Avatar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-semibold text-on-surface">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full min-h-12 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-base text-on-surface focus:outline-none"
                      placeholder="Full Name"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-semibold text-on-surface">
                      Handle (@username)
                    </label>
                    <input
                      type="text"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      className="w-full min-h-12 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-base text-on-surface focus:outline-none"
                      placeholder="tariq.hashimi"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-semibold text-on-surface">
                      Specialty / Focus
                    </label>
                    <input
                      type="text"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full min-h-12 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-base text-on-surface focus:outline-none"
                      placeholder="e.g. Tadabbur, Quranic Studies"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-semibold text-on-surface">
                      Institution / Sanctuary
                    </label>
                    <input
                      type="text"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      className="w-full min-h-12 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-base text-on-surface focus:outline-none"
                      placeholder="e.g. Barakah Sanctuary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-on-surface">
                    Bio (max 320 chars)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={320}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest text-base text-on-surface focus:outline-none resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="min-h-12 px-4 rounded-full bg-surface-container text-on-surface-variant text-base font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateProfileMutation.isPending}
                    className="min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-base font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {updateProfileMutation.isPending
                      ? "Saving..."
                      : "Save Changes"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-base leading-6 text-on-surface-variant mt-2 max-w-sm">
                {bio}
              </p>
            )}

            {/* Action Buttons Row */}
            <div className="flex items-center gap-2 mt-4 w-full">
              <button
                type="button"
                onClick={() => setIsEditingProfile((prev) => !prev)}
                className="flex-1 min-h-12 px-4 rounded-full bg-primary-dark text-on-primary text-sm leading-5 font-semibold shadow-2xs hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MaterialIcon name="edit" className="text-lg" />
                <span>{isEditingProfile ? "Close Editor" : "Edit Profile"}</span>
              </button>
              {publicProfileHref && (
                <Link
                  href={publicProfileHref}
                  className="min-h-12 px-4 rounded-full bg-surface-container-low text-primary-dark hover:bg-surface-container text-sm leading-5 font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  <MaterialIcon name="person" className="text-lg" />
                  <span>Public</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => setIsShareOpen(true)}
                className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                aria-label="Share Profile"
              >
                <MaterialIcon name="share" className="text-xl" />
              </button>
            </div>

            {/* 3-Column Stats Row */}
            <div className="grid grid-cols-3 gap-3 w-full mt-4 pt-2 border-t border-surface-container-high/60">
              {publicProfileHref ? (
                <Link
                  href={publicProfileHref}
                  className="bg-surface-container-low rounded-xl py-2 px-1 flex flex-col items-center justify-center hover:bg-surface-container transition-colors"
                >
                  <span className="text-lg leading-6 text-primary-dark font-bold">
                    {formatCompactCount(followersCount)}
                  </span>
                  <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1">
                    Followers
                  </span>
                </Link>
              ) : (
                <div className="bg-surface-container-low rounded-xl py-2 px-1 flex flex-col items-center justify-center">
                  <span className="text-lg leading-6 text-primary-dark font-bold">
                    {formatCompactCount(followersCount)}
                  </span>
                  <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1">
                    Followers
                  </span>
                </div>
              )}
              {publicProfileHref ? (
                <Link
                  href={publicProfileHref}
                  className="bg-surface-container-low rounded-xl py-2 px-1 flex flex-col items-center justify-center hover:bg-surface-container transition-colors"
                >
                  <span className="text-lg leading-6 text-primary-dark font-bold">
                    {formatCompactCount(followingCount)}
                  </span>
                  <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1">
                    Following
                  </span>
                </Link>
              ) : (
                <div className="bg-surface-container-low rounded-xl py-2 px-1 flex flex-col items-center justify-center">
                  <span className="text-lg leading-6 text-primary-dark font-bold">
                    {formatCompactCount(followingCount)}
                  </span>
                  <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1">
                    Following
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("lectures")}
                className="bg-surface-container-low rounded-xl py-2 px-1 flex flex-col items-center justify-center hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className="text-lg leading-6 text-primary-dark font-bold">
                  {uploadsCount}
                </span>
                <span className="text-[11px] leading-3.5 text-on-surface-variant mt-1">
                  Uploads
                </span>
              </button>
            </div>
          </section>

          {/* Daily Mindful Watch Limit Section */}
          <section className="bg-surface-container-lowest rounded-xl p-4 shadow-2xs flex flex-col gap-2">
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high/60 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-tertiary-fixed/70 text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                    <MaterialIcon name="self_improvement" className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm leading-5 text-on-surface font-semibold">
                      Daily Mindful Watch Limit
                    </span>
                    <span className="text-[13px] leading-4.5 text-on-surface-variant">
                      Pacing your spiritual consumption
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingLimit(dailyLimit);
                    setShowWatchLimitModal(true);
                  }}
                  className="text-primary-dark text-[11px] leading-3.5 font-semibold hover:underline focus:outline-none flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <MaterialIcon name="tune" className="text-sm" />
                  <span>Adjust Limit</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-[13px] leading-4.5 text-on-surface-variant mt-1">
                <div>
                  <span className="text-lg leading-6 text-primary-dark font-bold">
                    {watchedToday}
                  </span>
                  <span className="text-xs leading-4 text-on-surface-variant">
                    {" "}
                    / {effectiveLimitToday} watched today
                    {extraQuotaToday > 0 ? ` (+${extraQuotaToday} extended)` : ""}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-secondary-fixed/70 text-on-secondary-fixed-variant text-[11px] leading-3.5 font-medium">
                  {remainingToday} remaining
                </span>
              </div>

              <div className="w-full bg-surface-container-high rounded-full h-2 overflow-hidden mt-1">
                <div
                  className="bg-primary-dark h-2 rounded-full duration-200 transition-all"
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[13px] leading-4.5 text-on-surface-variant pt-0.5">
                <span className="flex items-center gap-1 text-[11px] leading-3.5">
                  <MaterialIcon name="schedule" className="text-[13px]" />
                  <span>Resets daily at Fajr</span>
                </span>
                <span className="text-[11px] leading-3.5 text-primary-dark font-medium flex items-center gap-1">
                  <MaterialIcon name="spa" className="text-[13px]" />
                  Intentional
                </span>
              </div>
            </div>
          </section>

          {/* Lectures / Saved / Submissions Tabs & 2-Column Grid */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center border-b border-surface-container-high/70 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("lectures")}
                className={`pb-1.5 text-xs leading-4 flex items-center gap-1.5 focus:outline-none transition-colors cursor-pointer ${
                  activeTab === "lectures"
                    ? "font-bold text-primary-dark border-b-2 border-primary-dark"
                    : "font-medium text-on-surface-variant hover:text-primary-dark"
                }`}
              >
                <MaterialIcon name="video_library" className="text-base" />
                <span>Lectures ({uploadsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("saved")}
                className={`pb-1.5 text-xs leading-4 flex items-center gap-1.5 focus:outline-none transition-colors cursor-pointer ${
                  activeTab === "saved"
                    ? "font-bold text-primary-dark border-b-2 border-primary-dark"
                    : "font-medium text-on-surface-variant hover:text-primary-dark"
                }`}
              >
                <MaterialIcon name="bookmark" className="text-base" />
                <span>Saved ({savedCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("submissions")}
                className={`pb-1.5 text-xs leading-4 flex items-center gap-1.5 focus:outline-none transition-colors cursor-pointer ${
                  activeTab === "submissions"
                    ? "font-bold text-primary-dark border-b-2 border-primary-dark"
                    : "font-medium text-on-surface-variant hover:text-primary-dark"
                }`}
              >
                <MaterialIcon name="pending_actions" className="text-base" />
                <span>Submissions ({submissionsCount})</span>
              </button>
            </div>

            {profileQuery.isError ? (
              <ErrorState
                title="Could not load profile media"
                message={
                  profileQuery.error instanceof Error
                    ? profileQuery.error.message
                    : "Unable to load your profile data right now."
                }
                onRetry={() => profileQuery.refetch()}
              />
            ) : profileQuery.isLoading ? (
              <CardSkeletonGrid count={4} columns={2} aspect="video" />
            ) : displayedItems.length === 0 ? (
              <EmptyState
                icon={activeTab === "saved" ? "bookmark" : "video_library"}
                title={
                  activeTab === "saved"
                    ? "No saved clips yet"
                    : activeTab === "submissions"
                      ? "No submissions in queue"
                      : "No lectures uploaded yet"
                }
                description={
                  activeTab === "saved"
                    ? "Bookmark beneficial reminders from the Library or Home Feed and they will appear here immediately."
                    : "Share a reflection or short reminder for Sacred Verification."
                }
                actionLabel={
                  activeTab === "saved" ? "Explore Library" : "Submit Reflection"
                }
                actionHref={activeTab === "saved" ? "/library" : "/submit"}
              />
            ) : (
              <>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {displayedItems.map((item) => {
                  const isSubmissionCard = item.tab === "submissions";
                  const cardBody = (
                    <>
                      {item.is_pending_card || isSubmissionCard ? (
                        <div className="relative w-full h-32 bg-surface-container-highest flex items-center justify-center">
                          <div className="text-center p-2">
                            <MaterialIcon
                              name={
                                item.verification_status === "REJECTED" ||
                                item.verification_status === "REMOVED"
                                  ? "warning"
                                  : item.verification_status === "AUTO_REJECTED"
                                    ? "pending_actions"
                                    : item.verification_status === "APPROVED"
                                      ? "check_circle"
                                      : "schedule"
                              }
                              className={`text-[28px] ${
                                item.verification_status === "REJECTED" ||
                                item.verification_status === "REMOVED"
                                  ? "text-error"
                                  : "text-on-secondary-fixed-variant"
                              }`}
                            />
                            <p className="text-[11px] leading-3.5 text-on-secondary-fixed-variant mt-1 font-semibold">
                              {item.topic_or_status_tag || "Checking"}
                            </p>
                          </div>
                          <span className="absolute bottom-2 right-2 px-1 py-0.5 rounded-xs bg-secondary-fixed text-on-secondary-fixed-variant text-[10px] font-medium">
                            {item.duration_or_queue_label}
                          </span>
                        </div>
                      ) : (
                        <div className="relative w-full h-32 bg-black">
                          <ClipThumbnail
                            imageUrl={item.image_url}
                            videoUrl={item.video_url}
                            alt={item.alt ?? item.title}
                            className="w-full h-full object-cover"
                            iconClassName="text-3xl"
                          />
                          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-transparent" />
                          {item.top_badge_variant === "verified" ? (
                            <span className="absolute top-2 left-2 px-1 py-0.5 rounded-xs bg-surface/90 backdrop-blur-xs text-primary-dark text-[10px] font-semibold flex items-center gap-0.5">
                              <MaterialIcon
                                name="verified"
                                className="text-[10px]"
                              />
                              {item.top_badge_label}
                            </span>
                          ) : (
                            <span className="absolute top-2 left-2 px-1 py-0.5 rounded-xs bg-secondary-container/90 text-on-secondary-container text-[10px] font-semibold">
                              {item.top_badge_label}
                            </span>
                          )}
                          <span className="absolute bottom-2 right-2 px-1 py-0.5 rounded-xs bg-black/70 text-white text-[10px]">
                            {item.duration_or_queue_label}
                          </span>
                        </div>
                      )}

                      <div className="p-2 flex flex-col justify-between flex-1 text-left">
                        <p className="text-xs leading-4 text-on-surface font-semibold line-clamp-2">
                          {item.title}
                        </p>
                        <div className="flex items-center justify-between mt-1 text-on-surface-variant text-[11px]">
                          {item.is_pending_card || isSubmissionCard ? (
                            <span className="text-on-secondary-container font-medium">
                              {item.views_or_submitted_label}
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5">
                              <MaterialIcon
                                name="visibility"
                                className="text-[13px]"
                              />
                              <span>{item.views_or_submitted_label}</span>
                            </span>
                          )}
                          <span
                            className={
                              item.is_draft_tag
                                ? "px-1.5 py-0.5 rounded-xs bg-secondary-fixed/50 text-on-secondary-fixed-variant font-medium"
                                : "px-1.5 py-0.5 rounded-xs bg-surface-container-low text-primary-dark font-medium"
                            }
                          >
                            {item.topic_or_status_tag}
                          </span>
                        </div>
                      </div>
                    </>
                  );

                  // Own content can be removed; saved items belong to someone
                  // else and are unsaved from the Saved view instead.
                  const canDelete = item.tab !== "saved";
                  const deleteButton = canDelete ? (
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
                      title="Delete this post"
                      onClick={(e) => {
                        // The card itself navigates or opens a sheet; this sits
                        // on top of it, so stop the tap from doing both.
                        e.preventDefault();
                        e.stopPropagation();
                        setClipPendingDelete(item);
                      }}
                      className="absolute top-1.5 right-1.5 z-20 w-12 h-12 flex items-center justify-center rounded-full text-white/90 bg-black/45 backdrop-blur-xs hover:bg-black/65 active:scale-95 transition-all cursor-pointer"
                    >
                      <MaterialIcon name="delete" className="text-lg" />
                    </button>
                  ) : null;

                  if (isSubmissionCard) {
                    return (
                      <div
                        key={`${item.tab}-${item.id}`}
                        className="relative bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedSubmission(item)}
                          className="flex flex-col text-left hover:opacity-95 transition-opacity cursor-pointer"
                        >
                          {cardBody}
                        </button>
                        {deleteButton}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${item.tab}-${item.id}`}
                      className="relative bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs flex flex-col"
                    >
                      <Link
                        href={
                          item.tab === "saved"
                            ? `/saved/watch?clip=${item.id}`
                            : cleanUsername
                              ? `/creator/${cleanUsername}/watch?clip=${item.id}`
                              : `/feed?clip=${item.id}`
                        }
                        className="flex flex-col hover:opacity-95 transition-opacity"
                      >
                        {cardBody}
                      </Link>
                      {deleteButton}
                    </div>
                  );
                })}
              </div>
              <div ref={loadMoreRef} className="w-full py-2 flex items-center justify-center">
                {isFetchingMoreTabItems && (
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium">
                    <span className="w-4 h-4 rounded-full border-2 border-primary-dark/20 border-t-primary-dark animate-spin" />
                    <span>Loading more...</span>
                  </div>
                )}
              </div>
              </>
            )}
          </section>

          {/* Account & Preferences Settings List */}
          <section id="account-preferences" className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-lg leading-6 font-semibold text-on-surface">
                Account &amp; Preferences
              </h3>
              {publicProfileHref && (
                <Link
                  href={publicProfileHref}
                  className="text-[11px] leading-3.5 text-primary-dark hover:underline"
                >
                  View Public Creator Profile
                </Link>
              )}
            </div>

            <div className="bg-surface-container-lowest rounded-xl p-2 shadow-2xs flex flex-col divide-y divide-surface-container-high/50">
              {/* Dark mode */}
              <div className="w-full min-h-12 flex items-center justify-between py-2 px-1 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon
                      name={theme === "dark" ? "dark_mode" : "light_mode"}
                      className="text-lg"
                    />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm leading-5 text-on-surface font-medium">
                      Dark mode
                    </span>
                    <span className="text-xs leading-4 text-on-surface-variant">
                      {preference === "system"
                        ? `Auto (${theme === "dark" ? "Dark" : "Light"})`
                        : theme === "dark"
                          ? "Dark theme enabled"
                          : "Light theme enabled"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {preference !== "system" && (
                    <button
                      type="button"
                      onClick={() => setThemePreference("system")}
                      className="px-2.5 py-1 rounded-full bg-surface-container text-[11px] leading-4 font-medium text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                  <button
                    aria-checked={theme === "dark"}
                    aria-label="Toggle dark mode"
                    onClick={toggleTheme}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer ${
                      theme === "dark"
                        ? "bg-primary-dark"
                        : "bg-surface-container-highest"
                    }`}
                    role="switch"
                    type="button"
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-surface-container-lowest shadow-2xs transition-transform duration-200 ${
                        theme === "dark" ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Push Notifications (Web Push + VAPID subscription synced with backend) */}
              <div className="w-full flex items-center justify-between py-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon name="notifications" className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs leading-4 text-on-surface font-medium">
                      Push Notifications
                    </span>
                    <span className="text-[12px] leading-4 text-on-surface-variant">
                      {notificationsEnabled
                        ? "Uploads, creator alerts & replies"
                        : "Notifications paused"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  aria-label="Toggle push notifications"
                  disabled={updateProfileMutation.isPending}
                  onClick={async () => {
                    const prev = notificationsEnabled;
                    const next = !prev;
                    if (next) {
                      const pushResult = await subscribeDeviceToPush();
                      if (!pushResult.ok) {
                        triggerToast(pushResult.message);
                        return;
                      }
                      setNotificationsEnabled(true);
                      updateProfileMutation.mutate(
                        { notifications_enabled: true },
                        {
                          onSuccess: () => {
                            triggerToast("Push notifications enabled");
                          },
                          onError: () => {
                            setNotificationsEnabled(prev);
                            triggerToast(
                              "Could not update notification preference"
                            );
                          },
                        }
                      );
                    } else {
                      setNotificationsEnabled(false);
                      await unsubscribeDeviceFromPush();
                      updateProfileMutation.mutate(
                        { notifications_enabled: false },
                        {
                          onSuccess: () => {
                            triggerToast("Push notifications paused");
                          },
                          onError: () => {
                            setNotificationsEnabled(prev);
                            triggerToast(
                              "Could not update notification preference"
                            );
                          },
                        }
                      );
                    }
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer disabled:opacity-60 ${
                    notificationsEnabled
                      ? "bg-primary-dark"
                      : "bg-surface-container-highest"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-surface-container-lowest shadow-2xs transition-transform duration-200 ${
                      notificationsEnabled ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Staff / Moderator Review Queue Link */}
              {(profileQuery.data?.is_staff ||
                profileQuery.data?.role === "MODERATOR" ||
                cookieUser?.is_staff ||
                cookieUser?.role === "MODERATOR") && (
                <Link
                  href="/admin/review"
                  className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-primary-fixed/45 text-primary-dark flex items-center justify-center shrink-0">
                      <MaterialIcon name="verified_user" className="text-lg" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-base leading-6 text-on-surface font-semibold">
                        Moderation Review Queue
                      </span>
                      <span className="text-xs leading-4 text-on-surface-variant">
                        Review pending uploads, reports, and appeals
                      </span>
                    </div>
                  </div>
                  <MaterialIcon
                    name="chevron_right"
                    className="text-xl text-on-surface-variant shrink-0"
                  />
                </Link>
              )}

              {/* Install Barakah App (PWA) */}
              <button
                type="button"
                disabled={isInstalled}
                onClick={async () => {
                  const outcome = await triggerInstall();
                  if (outcome === "accepted") {
                    triggerToast("Barakah app installed, alhamdulillah!");
                  }
                }}
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg text-left cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon
                      name={isInstalled ? "check_circle" : "install_mobile"}
                      className="text-lg"
                    />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-base leading-6 text-on-surface font-medium">
                      {isInstalled ? "Barakah App Installed" : "Install Barakah App"}
                    </span>
                    <span className="text-xs leading-4 text-on-surface-variant">
                      {isInstalled
                        ? "Running as a local app on this device"
                        : "Add to your home screen — no app store needed"}
                    </span>
                  </div>
                </div>
                {!isInstalled && (
                  <span className="px-3 py-1 rounded-full bg-primary-dark text-on-primary text-xs leading-4 font-semibold shrink-0">
                    Install
                  </span>
                )}
              </button>

              {/* Community Guidelines */}
              <Link
                href="/guidelines"
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon name="menu_book" className="text-lg" />
                  </div>
                  <span className="text-base leading-6 text-on-surface font-medium">
                    Community Guidelines
                  </span>
                </div>
                <MaterialIcon
                  name="chevron_right"
                  className="text-xl text-on-surface-variant shrink-0"
                />
              </Link>

              {/* Terms of Service */}
              <Link
                href="/terms"
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon name="gavel" className="text-lg" />
                  </div>
                  <span className="text-base leading-6 text-on-surface font-medium">
                    Terms of Service
                  </span>
                </div>
                <MaterialIcon
                  name="chevron_right"
                  className="text-xl text-on-surface-variant shrink-0"
                />
              </Link>

              {/* Privacy Policy */}
              <Link
                href="/privacy"
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                    <MaterialIcon name="shield" className="text-lg" />
                  </div>
                  <span className="text-base leading-6 text-on-surface font-medium">
                    Privacy Policy
                  </span>
                </div>
                <MaterialIcon
                  name="chevron_right"
                  className="text-xl text-on-surface-variant shrink-0"
                />
              </Link>

              {/* Log out (triggers confirmation modal) */}
              <button
                type="button"
                onClick={() => setShowLogoutConfirmModal(true)}
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-surface-container-low transition-colors rounded-lg cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-error-container/60 text-error flex items-center justify-center shrink-0">
                    <MaterialIcon name="logout" className="text-lg" />
                  </div>
                  <span className="text-base leading-6 text-error font-semibold">
                    Log out
                  </span>
                </div>
                <MaterialIcon
                  name="chevron_right"
                  className="text-xl text-on-surface-variant"
                />
              </button>

              {/* Delete Account (dedicated permanent removal flow) */}
              <Link
                href="/profile/delete-account"
                className="w-full min-h-12 flex items-center justify-between py-2.5 px-1 hover:bg-error-container/25 transition-colors rounded-lg text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-error-container/40 text-error flex items-center justify-center shrink-0">
                    <MaterialIcon name="delete_forever" className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-base leading-6 text-error font-semibold">
                      Delete Account
                    </span>
                    <span className="text-xs leading-4 text-on-surface-variant">
                      Permanently remove your account and data
                    </span>
                  </div>
                </div>
                <MaterialIcon
                  name="chevron_right"
                  className="text-xl text-on-surface-variant shrink-0"
                />
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Navigation */}
      <BottomNav activeTab="profile" />

      {/* Live Submission Status / Rejection Feedback Modal (R-2 / R-3) */}
      {selectedSubmission && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Submission status"
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-3 sm:p-4">
            <VerificationProgressView
              submissionId={selectedSubmission.id}
              initialTitle={selectedSubmission.title}
              onClose={() => setSelectedSubmission(null)}
            />
          </div>
        </div>
      )}

      {/* Avatar Picker & Photo Upload Bottom Sheet Modal */}
      {showAvatarModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div
            onClick={() => setShowAvatarModal(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
          />
          <div className="relative bg-surface-container-lowest rounded-t-2xl w-full max-w-120 p-6 shadow-lg z-10 flex flex-col gap-4 border-t border-surface-container-high/60">
            <div className="w-12 h-1 bg-surface-container-highest rounded-full mx-auto -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
                  <MaterialIcon name="person" className="text-lg" />
                </div>
                <h3 className="text-lg leading-6 text-on-surface font-bold">
                  Update Profile Avatar
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center cursor-pointer"
              >
                <MaterialIcon name="close" className="text-lg" />
              </button>
            </div>

            {/* Live Avatar Preview + Device Photo Upload */}
            <div className="flex items-center gap-4 p-3 rounded-xl bg-surface-container-low">
              {pendingAvatarUrl ? (
                <img
                  src={pendingAvatarUrl}
                  alt="Avatar preview"
                  className="w-16 h-16 rounded-full object-cover shadow-sm shrink-0 border-2 border-primary-dark/20"
                />
              ) : (
                <span className="w-16 h-16 rounded-full bg-primary-dark text-on-primary text-xl font-bold flex items-center justify-center shadow-sm shrink-0">
                  {profileInitial}
                </span>
              )}
              <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                <span className="text-xs font-semibold text-on-surface">
                  Upload from your device
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  JPG, PNG, or WebP up to 2.5 MB
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="self-start px-3 py-1.5 rounded-full bg-primary-container text-on-primary text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-primary-dark transition-colors"
                  >
                    <MaterialIcon name="photo_camera" className="text-sm" />
                    <span>Choose Photo</span>
                  </button>
                  {pendingAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAvatarFile(null);
                        setPendingAvatarUrl("");
                      }}
                      className="self-start px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-error text-xs font-medium cursor-pointer transition-colors"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveAvatar}
                disabled={updateProfileMutation.isPending}
                className="flex-1 py-2.5 px-4 rounded-xl bg-primary-dark text-on-primary text-xs leading-4 font-semibold text-center shadow-2xs hover:opacity-90 cursor-pointer disabled:opacity-60"
              >
                {updateProfileMutation.isPending
                  ? "Saving..."
                  : "Save Avatar"}
              </button>
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="py-2.5 px-4 rounded-xl bg-surface-container-low text-on-surface-variant text-xs leading-4 font-medium hover:bg-surface-container cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Watch Limit Modal Bottom Sheet */}
      {showWatchLimitModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div
            onClick={() => setShowWatchLimitModal(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
          />
          <div className="relative bg-surface-container-lowest rounded-t-xl w-full max-w-120 p-6 shadow-lg z-10 flex flex-col gap-4 border-t border-surface-container-high/60">
            <div className="w-12 h-1 bg-surface-container-highest rounded-full mx-auto -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
                  <MaterialIcon name="self_improvement" className="text-lg" />
                </div>
                <h3 className="text-lg leading-6 text-on-surface font-bold">
                  Adjust Watch Limit
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWatchLimitModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary-dark flex items-center justify-center cursor-pointer"
              >
                <MaterialIcon name="close" className="text-lg" />
              </button>
            </div>

            <p className="text-[13px] leading-4.5 text-on-surface-variant">
              Set an intentional daily reflection quota to prevent mindless
              scrolling and protect your spiritual presence.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-3.5 font-semibold text-on-surface">
                Daily Reflection Limit
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([30, 50, 75] as const).map((limitOption) => {
                  const isSelected = pendingLimit === limitOption;
                  return (
                    <button
                      key={limitOption}
                      type="button"
                      onClick={() => setPendingLimit(limitOption)}
                      className={`py-2 px-1 rounded-xl text-xs leading-4 text-center transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary-dark text-on-primary font-bold border-2 border-primary-dark shadow-2xs"
                          : "bg-surface-container-low text-on-surface font-medium border border-surface-container-high/60 hover:bg-surface-container"
                      }`}
                    >
                      {limitOption} / day
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high/60 flex items-center gap-2">
              <MaterialIcon
                name="bedtime"
                className="text-xl text-primary-dark"
              />
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-3.5 text-on-surface font-semibold">
                  Reset Cycle: Fajr Prayer
                </span>
                <span className="text-[13px] leading-4.5 text-on-surface-variant">
                  Your counter automatically refreshes daily at Fajr
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowWatchLimitModal(false);
                  updateWatchLimitMutation.mutate(pendingLimit);
                }}
                disabled={updateWatchLimitMutation.isPending}
                className="flex-1 py-2.5 px-4 rounded-xl bg-primary-dark text-on-primary text-xs leading-4 font-semibold text-center shadow-2xs hover:opacity-90 cursor-pointer disabled:opacity-60"
              >
                Save Preference
              </button>
              <button
                type="button"
                onClick={() => setShowWatchLimitModal(false)}
                className="py-2.5 px-4 rounded-xl bg-surface-container-low text-on-surface-variant text-xs leading-4 font-medium hover:bg-surface-container cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {clipPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-clip-title"
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
        >
          <div
            onClick={() => {
              if (!deleteClipMutation.isPending) setClipPendingDelete(null);
            }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
          />
          <div className="relative bg-surface-container-lowest rounded-2xl w-full max-w-sm p-6 shadow-xl z-10 flex flex-col items-center text-center gap-4 border border-surface-container-high/60">
            <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center shadow-2xs">
              <MaterialIcon name="delete" className="text-2xl" />
            </div>

            <div className="flex flex-col gap-1">
              <h3
                id="delete-clip-title"
                className="text-lg leading-6 font-bold text-on-surface"
              >
                Remove this post?
              </h3>
              <p className="text-xs leading-4.5 text-on-surface-variant">
                &ldquo;{clipPendingDelete.title}&rdquo; will be taken down
                straight away and will no longer appear anywhere on Barakah.
                You can restore it within 30 days if you change your mind.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 w-full pt-1">
              <button
                type="button"
                disabled={deleteClipMutation.isPending}
                onClick={() => setClipPendingDelete(null)}
                className="w-full sm:flex-1 min-h-12 py-2.5 px-4 rounded-full bg-surface-container-low text-on-surface text-xs leading-4 font-semibold hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60"
              >
                Keep It
              </button>
              <button
                type="button"
                disabled={deleteClipMutation.isPending}
                onClick={() => deleteClipMutation.mutate(clipPendingDelete.id)}
                className="w-full sm:flex-1 min-h-12 py-2.5 px-4 rounded-full bg-error text-on-error text-xs leading-4 font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
              >
                {deleteClipMutation.isPending ? "Removing..." : "Remove Post"}
              </button>
            </div>
          </div>
        </div>
      )}

      {recentlyDeleted && (
        <div
          role="status"
          className="fixed bottom-24 inset-x-0 z-50 px-4 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto w-full max-w-sm bg-surface-container-highest border border-surface-container-high/60 rounded-2xl shadow-xl px-4 py-3 flex items-center gap-3">
            <p className="flex-1 text-xs leading-4 text-on-surface font-medium truncate">
              Post removed
            </p>
            <button
              type="button"
              disabled={restoreClipMutation.isPending}
              onClick={() => restoreClipMutation.mutate(recentlyDeleted.id)}
              className="min-h-12 px-3 rounded-full text-primary-dark text-xs font-semibold flex items-center gap-1 hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60"
            >
              <MaterialIcon name="undo" className="text-base" />
              {restoreClipMutation.isPending ? "Restoring..." : "Undo"}
            </button>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setRecentlyDeleted(null)}
              className="w-12 h-12 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
            >
              <MaterialIcon name="close" className="text-base" />
            </button>
          </div>
        </div>
      )}

      {showLogoutConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
        >
          <div
            onClick={() => {
              if (!isLoggingOut) setShowLogoutConfirmModal(false);
            }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
          />
          <div className="relative bg-surface-container-lowest rounded-2xl w-full max-w-sm p-6 shadow-xl z-10 flex flex-col items-center text-center gap-4 border border-surface-container-high/60">
            <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center shadow-2xs">
              <MaterialIcon name="logout" className="text-2xl" />
            </div>

            <div className="flex flex-col gap-1">
              <h3
                id="logout-confirm-title"
                className="text-lg leading-6 font-bold text-on-surface"
              >
                Log out of Barakah?
              </h3>
              <p className="text-xs leading-4.5 text-on-surface-variant">
                Your saved collections, daily reflection reminders, and mindful
                watch limit will remain safely synced for when you return,
                insha&apos;Allah.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 w-full pt-1">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setShowLogoutConfirmModal(false)}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-full bg-surface-container-low text-on-surface text-xs leading-4 font-semibold hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60"
              >
                Stay Logged In
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={async () => {
                  setIsLoggingOut(true);
                  try {
                    await apiRequest("/auth/logout", { method: "POST" });
                  } catch {
                    // Best-effort server cookie clear
                  }
                  clearAuthSession();
                  queryClient.clear();
                  setShowLogoutConfirmModal(false);
                  setIsLoggingOut(false);
                  router.push("/welcome");
                }}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-full bg-error text-on-error text-xs leading-4 font-semibold shadow-2xs hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
              >
                {isLoggingOut ? "Logging out..." : "Yes, Log Out"}
              </button>
            </div>
          </div>
        </div>
      )}
      <ShareSheet
        isOpen={isShareOpen}
        payload={
          isShareOpen
            ? {
                url:
                  typeof window !== "undefined"
                    ? `${window.location.origin}${publicProfileHref || "/profile"}`
                    : publicProfileHref || "/profile",
                title: displayName,
                creatorName: usernameInput ? `@${usernameInput}` : undefined,
                previewImageUrl: avatarUrl || undefined,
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
