"use client";

import { useState, useRef, useEffect, useId } from "react";
import Link from "next/link";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { BottomNav } from "@/components/layout/BottomNav";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { ClipThumbnail } from "@/components/common/ClipThumbnail";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import {
  CardSkeletonGrid,
  EmptyState,
  ErrorState,
} from "@/components/common/UIStates";
import { apiRequest } from "@/lib/apiClient";

export interface SavedCollectionItem {
  id: string;
  filter_category: "collections" | "reminders" | "series" | "duas" | string;
  title: string;
  clips_count: number;
  is_private: boolean;
  reminder_enabled: boolean;
  reminder_label: string;
  top_badge_icon: string;
  top_badge_filled?: boolean;
  bottom_text: string;
  bottom_icon?: string;
  bottom_color_class: string;
  thumbnails: string[];
  video_urls?: string[];
}

export interface SavedReelItem {
  id: string;
  saved_id: string;
  collection_id?: string | null;
  collection_ids?: string[];
  filter_category: "all" | "duas" | "series" | string;
  title: string;
  scholar_name: string;
  top_right_icon: "play_circle" | "movie" | string;
  meta_icon: "visibility" | "schedule" | string;
  meta_label: string;
  image_url: string;
  video_url: string;
  alt: string;
  duration_seconds: number;
}

export interface SavedOverviewResponse {
  user: string;
  filter_category: string;
  query: string;
  total_items: number;
  total_collections_count: number;
  total_saved_reels_count: number;
  active_reminders_count: number;
  next_reflection_reminder: {
    title: string;
    subtitle: string;
    active: boolean;
  };
  collections: SavedCollectionItem[];
  saved_reels: SavedReelItem[];
  has_more?: boolean;
  next_offset?: number | null;
}

const SAVED_PAGE_SIZE = 6;

export function SavedView() {
  const queryClient = useQueryClient();
  const assignDialogRef = useRef<HTMLDialogElement | null>(null);
  const assignDialogTitleId = useId();

  const [activeFilter, setActiveFilter] = useState<
    "all" | "collections" | "reminders" | "series" | "duas"
  >("all");
  const [selectedCollectionId, setSelectedCollectionId] = useState<
    string | null
  >(null);
  const [assigningClip, setAssigningClip] = useState<SavedReelItem | null>(
    null
  );
  const [showNewModal, setShowNewModal] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [newCollectionCategory, setNewCollectionCategory] = useState<
    "collections" | "reminders" | "series" | "duas"
  >("collections");
  const [newReminderLabel, setNewReminderLabel] = useState("");
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isManageMode, setIsManageMode] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2400);
  };

  const {
    data: infiniteData,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery<SavedOverviewResponse>({
    queryKey: [
      "saved",
      activeFilter,
      selectedCollectionId || "",
      debouncedQuery,
    ],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<SavedOverviewResponse>("/saved", {
        params: {
          filter_category: activeFilter,
          collection_id: selectedCollectionId || undefined,
          q: debouncedQuery || undefined,
          limit: SAVED_PAGE_SIZE,
          offset: typeof pageParam === "number" ? pageParam : 0,
        },
      }),
    getNextPageParam: (lastPage) =>
      lastPage.has_more && typeof lastPage.next_offset === "number"
        ? lastPage.next_offset
        : undefined,
  });

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "220px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const data = infiniteData?.pages?.[0];

  // Open/close native modal <dialog> for organizing a saved clip into collections,
  // including fallback light-dismiss where HTMLDialogElement.prototype.closedBy is unsupported
  useEffect(() => {
    const dialog = assignDialogRef.current;
    if (!dialog) return;

    if (assigningClip) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [assigningClip]);

  useEffect(() => {
    const dialog = assignDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setAssigningClip(null);
    };
    dialog.addEventListener("close", handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      !("closedBy" in HTMLDialogElement.prototype)
    ) {
      const handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isDialogContent) {
          dialog.close();
        }
      };
      dialog.addEventListener("click", handleBackdropClick);
      cleanupFallback = () =>
        dialog.removeEventListener("click", handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, []);

  const createCollectionMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      category: string;
      reminder_label: string;
    }) =>
      apiRequest<SavedCollectionItem>("/saved/collections", {
        method: "POST",
        data: payload,
      }),
    onSuccess: (createdCol) => {
      setNewCollectionName("");
      setNewReminderLabel("");
      setShowNewModal(false);
      triggerToast(`Created "${createdCol.title}"`);
      queryClient.invalidateQueries({ queryKey: ["saved"] });
    },
  });

  const deleteCollectionMutation = useMutation({
    mutationFn: (collectionId: string) =>
      apiRequest<{ status: string; collection_id: string }>(
        `/saved/collections/${collectionId}`,
        { method: "DELETE" }
      ),
    onSuccess: (_res, deletedId) => {
      if (selectedCollectionId === deletedId) {
        setSelectedCollectionId(null);
      }
      triggerToast("Collection deleted");
      queryClient.invalidateQueries({ queryKey: ["saved"] });
    },
  });

  const toggleClipInCollectionMutation = useMutation({
    mutationFn: ({
      collectionId,
      clipId,
    }: {
      collectionId: string;
      clipId: string;
    }) =>
      apiRequest<{
        status: string;
        in_collection: boolean;
        collection: SavedCollectionItem;
      }>(`/saved/collections/${collectionId}/clips/${clipId}`, {
        method: "POST",
      }),
    onSuccess: (res, vars) => {
      setAssigningClip((prev) => {
        if (!prev || prev.id !== vars.clipId) return prev;
        const existing = prev.collection_ids ?? [];
        const nextIds = res.in_collection
          ? Array.from(new Set([...existing, vars.collectionId]))
          : existing.filter((id) => id !== vars.collectionId);
        return { ...prev, collection_ids: nextIds };
      });
      triggerToast(
        res.in_collection
          ? `Added to "${res.collection.title}"`
          : `Removed from "${res.collection.title}"`
      );
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const removeSavedClipMutation = useMutation({
    mutationFn: (clipId: string) =>
      apiRequest<{ status: string; clip_id: string }>(`/saved/clips/${clipId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      triggerToast("Removed from Saved");
      queryClient.invalidateQueries({ queryKey: ["saved"] });
      queryClient.invalidateQueries({ queryKey: ["library-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["library-popular"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed || createCollectionMutation.isPending) return;
    createCollectionMutation.mutate({
      title: trimmed,
      category: newCollectionCategory,
      reminder_label: newReminderLabel.trim(),
    });
  };

  const collections = data?.collections ?? [];
  const savedReels: SavedReelItem[] = [];
  const seenSavedIds = new Set<string>();
  for (const page of infiniteData?.pages ?? []) {
    for (const reel of page.saved_reels ?? []) {
      if (!seenSavedIds.has(reel.id)) {
        seenSavedIds.add(reel.id);
        savedReels.push(reel);
      }
    }
  }
  const totalItems = data?.total_items ?? 0;
  const totalCollectionsCount = data?.total_collections_count ?? 0;
  const totalSavedReelsCount = data?.total_saved_reels_count ?? 0;
  const activeRemindersCount = data?.active_reminders_count ?? 0;
  const selectedCollection =
    collections.find((c) => c.id === selectedCollectionId) ?? null;
  const hasActiveSearchOrFilter =
    activeFilter !== "all" ||
    Boolean(selectedCollectionId) ||
    Boolean(searchQuery.trim());
  const isCompletelyEmpty =
    !isLoading &&
    !isError &&
    totalCollectionsCount === 0 &&
    totalSavedReelsCount === 0 &&
    !hasActiveSearchOrFilter;

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-medium shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Custom Top Header with Search, Add Collection, and Profile Avatar per Stitch */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,30,27,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
          <Link href="/feed" className="flex items-center gap-2">
            <img
              alt="Verinoor App Logo"
              className="h-8 w-8 rounded-lg object-contain"
              src="/images/verinoor-mark.png"
            />
            <span className="text-lg leading-6 text-primary-dark font-bold tracking-tight">
              Verinoor
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSearchBar((prev) => !prev)}
              aria-label="Search saved items"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showSearchBar
                  ? "bg-primary-dark text-on-primary"
                  : "bg-surface-container-low text-primary-dark hover:bg-surface-container"
              }`}
            >
              <MaterialIcon name="search" className="text-xl" />
            </button>
            <button
              type="button"
              onClick={() => setShowNewModal((prev) => !prev)}
              aria-label="Create collection"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showNewModal
                  ? "bg-primary-dark text-on-primary"
                  : "bg-surface-container-low text-primary-dark hover:bg-surface-container"
              }`}
            >
              <MaterialIcon name="add" className="text-[21px]" />
            </button>
            <UserAvatarButton variant="light" className="ml-1" />
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-28 bg-surface">
        <div className="flex flex-col w-full">
          {/* Title and Real Saved Item Count */}
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl leading-8 font-bold text-primary-dark tracking-tight">
                Saved
              </h2>
              <span className="text-[11px] leading-3.5 text-on-surface-variant font-medium">
                {isLoading
                  ? "Loading..."
                  : `${totalItems} saved ${totalItems === 1 ? "clip" : "clips"} • ${totalCollectionsCount} ${totalCollectionsCount === 1 ? "collection" : "collections"}`}
              </span>
            </div>
          </div>

          {/* Optional Expandable Search Input */}
          {showSearchBar && (
            <div className="px-4 mt-3">
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved collections or clips..."
                  className="w-full h-10 pl-4 pr-9 rounded-full bg-surface-container-lowest text-sm text-on-surface placeholder:text-outline shadow-2xs focus:outline-none"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <MaterialIcon name="close" className="text-base" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Create New Collection Inline Form */}
          {showNewModal && (
            <form
              onSubmit={handleCreateCollection}
              className="mx-4 mt-3 p-4 rounded-xl bg-surface-container-lowest shadow-xs border border-surface-container flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <label className="text-base font-semibold text-on-surface">
                  New Private Collection
                </label>
                <span className="text-xs text-on-surface-variant flex items-center gap-1">
                  <MaterialIcon name="lock" className="text-sm" />
                  Only visible to you
                </span>
              </div>
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="e.g. Fajr Reflections, Ramadan Duas..."
                className="w-full h-12 px-3.5 rounded-xl bg-surface-container-low text-base text-on-surface focus:outline-none"
                autoFocus
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCollectionCategory}
                  onChange={(e) =>
                    setNewCollectionCategory(
                      e.target.value as
                        | "collections"
                        | "reminders"
                        | "series"
                        | "duas"
                    )
                  }
                  className="h-12 px-3 rounded-xl bg-surface-container-low text-base text-on-surface focus:outline-none"
                >
                  <option value="collections">General Collection</option>
                  <option value="reminders">Daily Reminder</option>
                  <option value="series">Lecture Series</option>
                  <option value="duas">Duas &amp; Adhkar</option>
                </select>
                <input
                  type="text"
                  value={newReminderLabel}
                  onChange={(e) => setNewReminderLabel(e.target.value)}
                  placeholder="Optional time (e.g. Daily 8:00 PM)"
                  className="h-12 px-3 rounded-xl bg-surface-container-low text-base text-on-surface focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="min-h-12 px-4 rounded-full text-base font-medium text-on-surface-variant hover:bg-surface-container cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCollectionMutation.isPending}
                  className="min-h-12 px-5 rounded-full bg-primary-container text-on-primary text-base font-semibold cursor-pointer disabled:opacity-60"
                >
                  {createCollectionMutation.isPending ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          )}

          {/* Horizontal Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto px-4 py-2 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveFilter("all");
                setSelectedCollectionId(null);
              }}
              className={`min-h-12 px-4 rounded-full text-sm leading-5 whitespace-nowrap transition-all cursor-pointer ${
                activeFilter === "all" && !selectedCollectionId
                  ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                  : "bg-surface-container text-on-surface font-medium hover:bg-surface-container-high"
              }`}
            >
              All ({totalSavedReelsCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("collections")}
              className={`min-h-12 px-4 rounded-full text-sm leading-5 whitespace-nowrap transition-all cursor-pointer ${
                activeFilter === "collections"
                  ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                  : "bg-surface-container text-on-surface font-medium hover:bg-surface-container-high"
              }`}
            >
              Collections ({totalCollectionsCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("reminders")}
              className={`min-h-12 px-4 rounded-full text-sm leading-5 whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeFilter === "reminders"
                  ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                  : "bg-surface-container text-on-surface font-medium hover:bg-surface-container-high"
              }`}
            >
              <MaterialIcon
                name="notifications_active"
                className={`text-[15px] ${
                  activeFilter === "reminders"
                    ? "text-secondary-container"
                    : "text-secondary"
                }`}
                style={{ fontVariationSettings: "'FILL' 1" }}
              />
              <span>Reminders ({activeRemindersCount} active)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("series")}
              className={`px-4 py-1.5 rounded-full text-xs leading-4 whitespace-nowrap transition-all cursor-pointer ${
                activeFilter === "series"
                  ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                  : "bg-surface-container text-on-surface font-medium hover:bg-surface-container-high"
              }`}
            >
              Series
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("duas")}
              className={`px-4 py-1.5 rounded-full text-xs leading-4 whitespace-nowrap transition-all cursor-pointer ${
                activeFilter === "duas"
                  ? "bg-primary-dark text-on-primary font-semibold shadow-2xs"
                  : "bg-surface-container text-on-surface font-medium hover:bg-surface-container-high"
              }`}
            >
              Duas
            </button>
          </div>

          {/* Active Reminders Banner / Spiritual Prompts Section */}
          <div className="px-4 mt-2 mb-4">
            <div className="bg-linear-to-r from-primary-container/10 via-primary-fixed/20 to-surface-container-low border border-primary-dark/10 rounded-2xl p-3.5 shadow-2xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary-dark text-on-primary flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    <MaterialIcon
                      name="notifications_active"
                      className="text-xl"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] leading-3.5 font-semibold uppercase tracking-wider text-primary-dark">
                        Next Reflection Reminder
                      </span>
                      {(data?.next_reflection_reminder?.active ?? false) && (
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                    </div>
                    <p className="text-base leading-6 text-on-surface font-semibold mt-0.5">
                      {data?.next_reflection_reminder?.title ??
                        "🌅 Fajr Reflection • 05:45 AM"}
                    </p>
                    <p className="text-xs leading-tight text-on-surface-variant mt-0.5">
                      {data?.next_reflection_reminder?.subtitle ??
                        "Create a Daily Reminder collection to schedule reflection prompts."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewCollectionCategory("reminders");
                    setShowNewModal(true);
                  }}
                  className="text-[11px] leading-3.5 text-primary-dark font-semibold hover:underline whitespace-nowrap pt-1 cursor-pointer"
                >
                  + Reminder
                </button>
              </div>
            </div>
          </div>

          {/* Error State */}
          {isError && (
            <div className="px-4 py-4">
              <ErrorState
                title="Could not load your Saved Sanctuary"
                message={
                  error instanceof Error
                    ? error.message
                    : "Unable to load your saved collections and reels right now."
                }
                onRetry={() => refetch()}
              />
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="px-4 py-2 flex flex-col gap-6">
              <CardSkeletonGrid count={3} columns={3} aspect="reel" />
            </div>
          )}

          {/* Global Empty State when the user has 0 collections and 0 saved clips */}
          {isCompletelyEmpty && (
            <div className="px-4 py-4">
              <EmptyState
                icon="bookmark"
                title="Your Saved Sanctuary is empty"
                description="You haven't bookmarked any reminders or created any private collections yet. Save beneficial clips from the Home Feed or Topic Library to revisit them peacefully."
                actionLabel="Explore Topic Library"
                actionHref="/library"
              />
            </div>
          )}

          {/* Collections + Saved Reels Sections when loaded */}
          {!isLoading && !isError && !isCompletelyEmpty && (
            <>
              {/* Collections Section */}
              <div className="flex flex-col mt-1">
                <div className="flex items-center justify-between px-4 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <MaterialIcon
                      name="folder"
                      className="text-xl text-primary-dark"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    />
                    <h3 className="text-lg leading-6 text-on-surface font-semibold">
                      Collections
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewModal(true)}
                      className="text-xs leading-4 text-primary-dark font-semibold flex items-center gap-0.5 hover:underline cursor-pointer"
                    >
                      <span>+ New</span>
                    </button>
                    {(activeFilter !== "all" || selectedCollectionId) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilter("all");
                          setSelectedCollectionId(null);
                        }}
                        className="text-xs leading-4 text-on-surface-variant font-semibold flex items-center gap-0.5 hover:underline cursor-pointer ml-1"
                      >
                        <span>Show all</span>
                        <MaterialIcon
                          name="chevron_right"
                          className="text-base"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {collections.length === 0 ? (
                  <div className="px-4 pb-2">
                    <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low/60 px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-surface-container text-primary-dark flex items-center justify-center shrink-0">
                          <MaterialIcon name="folder" className="text-lg" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold text-on-surface">
                            No private collections yet
                          </span>
                          <span className="text-[11px] text-on-surface-variant">
                            Organize your saved clips into custom folders or
                            reminders.
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowNewModal(true)}
                        className="shrink-0 px-3 py-1.5 rounded-full bg-primary-dark text-on-primary text-xs font-semibold cursor-pointer"
                      >
                        Create
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-stretch gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
                    {collections.map((col) => {
                      const isSelected = selectedCollectionId === col.id;
                      const realThumbs = (col.thumbnails ?? []).filter(Boolean);
                      const realVideos = (col.video_urls ?? []).filter(Boolean);
                      const previewCount = Math.max(
                        realThumbs.length,
                        realVideos.length
                      );
                      return (
                        <div
                          key={col.id}
                          className={`relative w-44 shrink-0 bg-surface-container-lowest rounded-xl overflow-hidden shadow-2xs flex flex-col transition-all ${
                            isSelected
                              ? "ring-2 ring-primary-dark shadow-sm"
                              : "border border-surface-container"
                          }`}
                        >
                          {isManageMode && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteCollectionMutation.mutate(col.id)
                              }
                              aria-label={`Delete ${col.title}`}
                              className="absolute top-1.5 left-1.5 z-20 w-6 h-6 rounded-full bg-error text-white flex items-center justify-center shadow-sm hover:opacity-90 cursor-pointer"
                            >
                              <MaterialIcon name="close" className="text-xs" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCollectionId((prev) =>
                                prev === col.id ? null : col.id
                              )
                            }
                            className="flex flex-col flex-1 text-left cursor-pointer active:scale-[0.98]"
                          >
                            {/* Fast WebP Thumbnail Cover (zero concurrent <video> decoders) */}
                            {col.clips_count === 0 ? (
                              <div className="relative h-28 w-full bg-surface-container-low flex flex-col items-center justify-center gap-1 text-on-surface-variant">
                                <MaterialIcon
                                  name="folder"
                                  className="text-3xl text-primary-dark/60"
                                />
                                <span className="text-[11px] font-medium">
                                  Empty collection
                                </span>
                                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-primary-dark/10 text-primary-dark flex items-center justify-center">
                                  <MaterialIcon
                                    name={col.top_badge_icon || "folder"}
                                    className="text-[13px]"
                                  />
                                </div>
                              </div>
                            ) : previewCount === 0 ? (
                              <div className="relative h-28 w-full bg-linear-to-br from-primary-container to-primary-dark flex flex-col items-center justify-center gap-1 text-on-primary">
                                <MaterialIcon
                                  name="play_circle"
                                  className="text-3xl opacity-90"
                                />
                                <span className="text-[11px] font-medium opacity-90">
                                  {col.clips_count}{" "}
                                  {col.clips_count === 1 ? "clip" : "clips"}
                                </span>
                                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/35 backdrop-blur-md text-white flex items-center justify-center">
                                  <MaterialIcon
                                    name={col.top_badge_icon || "folder"}
                                    className="text-[13px]"
                                  />
                                </div>
                              </div>
                            ) : previewCount === 1 ? (
                              <div className="relative h-28 w-full bg-black overflow-hidden">
                                <ClipThumbnail
                                  imageUrl={realThumbs[0]}
                                  videoUrl={realVideos[0]}
                                  alt={col.title}
                                  eager
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-0 bg-linear-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center">
                                  <MaterialIcon
                                    name={col.top_badge_icon || "folder"}
                                    className="text-[13px]"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="relative h-28 w-full bg-surface-container grid grid-cols-2 grid-rows-2 gap-0.5 p-0.5">
                                {[0, 1, 2, 3].map((slotIdx) => {
                                  const thumbSrc = realThumbs[slotIdx];
                                  const vidSrc = realVideos[slotIdx];
                                  return thumbSrc || vidSrc ? (
                                    <ClipThumbnail
                                      key={slotIdx}
                                      imageUrl={thumbSrc}
                                      videoUrl={vidSrc}
                                      alt=""
                                      eager
                                      className="w-full h-full object-cover bg-black"
                                      iconClassName="text-base"
                                    />
                                  ) : (
                                    <div
                                      key={slotIdx}
                                      className="w-full h-full bg-surface-container-low flex items-center justify-center text-primary-dark/30"
                                    >
                                      <MaterialIcon
                                        name="play_circle"
                                        className="text-base"
                                      />
                                    </div>
                                  );
                                })}
                                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center">
                                  <MaterialIcon
                                    name={col.top_badge_icon || "folder"}
                                    className="text-[13px]"
                                  />
                                </div>
                              </div>
                            )}

                            <div className="p-2.5 flex flex-col flex-1 justify-between w-full">
                              <div>
                                <div className="flex items-center gap-1 text-[11px] text-on-surface-variant mb-0.5">
                                  <MaterialIcon name="lock" className="text-xs" />
                                  <span>
                                    Private • {col.clips_count}{" "}
                                    {col.clips_count === 1 ? "clip" : "clips"}
                                  </span>
                                </div>
                                <h4 className="text-sm text-on-surface font-semibold leading-snug line-clamp-1">
                                  {col.title}
                                </h4>
                              </div>
                              <p
                                className={`text-[11px] mt-1 flex items-center gap-1 ${col.bottom_color_class}`}
                              >
                                {col.bottom_icon && (
                                  <MaterialIcon
                                    name={col.bottom_icon}
                                    className="text-[13px]"
                                  />
                                )}
                                <span>
                                  {isSelected
                                    ? "Viewing folder"
                                    : col.bottom_text}
                                </span>
                              </p>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reels and posts Section Header */}
              <div className="mt-6 flex flex-col">
                <div className="flex items-center justify-between px-4 mb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaterialIcon
                      name="video_library"
                      className="text-xl text-primary-dark shrink-0"
                    />
                    <h3 className="text-lg leading-6 text-on-surface font-semibold truncate">
                      {selectedCollection
                        ? `${selectedCollection.title} (${savedReels.length})`
                        : `Saved Reels & Posts (${savedReels.length})`}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {selectedCollection && (
                      <button
                        type="button"
                        onClick={() => setSelectedCollectionId(null)}
                        className="text-xs leading-4 font-semibold text-on-surface-variant hover:text-primary-dark cursor-pointer"
                      >
                        All Saved
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsManageMode((prev) => !prev)}
                      className={`text-xs leading-4 font-semibold hover:underline cursor-pointer ${
                        isManageMode ? "text-error" : "text-primary-dark"
                      }`}
                    >
                      {isManageMode ? "Done" : "Manage"}
                    </button>
                  </div>
                </div>

                {/* Edge-to-edge 3-column media grid with REAL <video> previews & deep-linking */}
                {savedReels.length === 0 ? (
                  <div className="px-4 py-2">
                    <EmptyState
                      icon={selectedCollection ? "folder" : "bookmark"}
                      title={
                        selectedCollection
                          ? `"${selectedCollection.title}" has no clips yet`
                          : hasActiveSearchOrFilter
                            ? "No saved clips match your filter"
                            : "No saved reels or posts yet"
                      }
                      description={
                        selectedCollection
                          ? "Switch to All Saved and tap the folder icon on any saved clip to add it to this collection."
                          : hasActiveSearchOrFilter
                            ? "Clear your filter or search query to view all of your bookmarked reflections."
                            : "Tap the bookmark icon on any clip in the Home Feed or Topic Library to save it here."
                      }
                      actionLabel={
                        selectedCollection || hasActiveSearchOrFilter
                          ? "Show All Saved"
                          : "Browse Topic Library"
                      }
                      actionHref={
                        selectedCollection || hasActiveSearchOrFilter
                          ? undefined
                          : "/library"
                      }
                      onAction={
                        selectedCollection || hasActiveSearchOrFilter
                          ? () => {
                              setSelectedCollectionId(null);
                              setSearchQuery("");
                              setActiveFilter("all");
                            }
                          : undefined
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-0.5 bg-surface-variant/30">
                    {savedReels.map((item, idx) => {
                      const inFolderCount = item.collection_ids?.length ?? 0;
                      return (
                        <div
                          key={item.id}
                          className="relative aspect-9/16 bg-black overflow-hidden group"
                        >
                          {isManageMode ? (
                            <button
                              type="button"
                              onClick={() =>
                                removeSavedClipMutation.mutate(item.id)
                              }
                              aria-label={`Remove ${item.title} from saved`}
                              className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-full bg-error text-white text-[10px] font-semibold flex items-center gap-0.5 shadow-sm hover:opacity-95 cursor-pointer"
                            >
                              <MaterialIcon name="close" className="text-xs" />
                              <span>Remove</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setAssigningClip(item);
                              }}
                              aria-label={`Organize ${item.title} into collections`}
                              title="Add to Collection"
                              className={`absolute top-2 left-2 z-20 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center shadow-2xs transition-colors cursor-pointer ${
                                inFolderCount > 0
                                  ? "bg-secondary-container text-on-secondary-container"
                                  : "bg-black/45 text-white/90 hover:bg-black/70"
                              }`}
                            >
                              <MaterialIcon
                                name="folder"
                                filled={inFolderCount > 0}
                                className="text-[15px]"
                              />
                            </button>
                          )}

                          <Link
                            href={`/saved/watch?clip=${item.id}${
                              selectedCollectionId
                                ? `&collection=${selectedCollectionId}`
                                : ""
                            }${
                              activeFilter !== "all"
                                ? `&filter=${activeFilter}`
                                : ""
                            }${
                              searchQuery.trim()
                                ? `&q=${encodeURIComponent(searchQuery.trim())}`
                                : ""
                            }`}
                            className="absolute inset-0 block w-full h-full cursor-pointer"
                          >
                            <ClipThumbnail
                              imageUrl={item.image_url}
                              videoUrl={item.video_url}
                              alt={item.alt}
                              eager={idx < 6}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              iconClassName="text-3xl"
                            />
                            <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/10 to-black/25 pointer-events-none" />
                            <div className="absolute top-2 right-2 text-white drop-shadow-xs pointer-events-none">
                              <MaterialIcon
                                name={item.top_right_icon || "play_circle"}
                                className="text-lg"
                              />
                            </div>
                            <div className="absolute bottom-2 inset-x-2 text-white pointer-events-none">
                              <p className="text-[11px] font-semibold leading-tight line-clamp-2">
                                {item.title}
                              </p>
                              <p className="text-[10px] text-white/80 truncate mt-0.5">
                                {item.scholar_name}
                              </p>
                              <div className="flex items-center gap-1 mt-0.5 text-[10px] text-secondary-container font-medium">
                                <MaterialIcon
                                  name={item.meta_icon || "schedule"}
                                  className="text-xs"
                                />
                                <span>{item.meta_label}</span>
                              </div>
                            </div>
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 6-by-6 Infinite Scroll Sentinel & Explicit Load More Button */}
                {hasNextPage && (
                  <div
                    ref={loadMoreRef}
                    className="px-4 py-5 flex justify-center"
                  >
                    <button
                      type="button"
                      disabled={isFetchingNextPage}
                      onClick={() => void fetchNextPage()}
                      className="min-h-12 px-6 rounded-full bg-surface-container text-primary-dark hover:bg-surface-container-high text-sm leading-5 font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <MaterialIcon
                        name={
                          isFetchingNextPage ? "progress_activity" : "expand_more"
                        }
                        className={`text-lg ${isFetchingNextPage ? "animate-spin" : ""}`}
                      />
                      <span>
                        {isFetchingNextPage
                          ? "Loading more..."
                          : "Load 6 more saved clips"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* Native Accessible Modal Dialog for Organizing a Saved Clip into Private Collections */}
      <dialog
        ref={assignDialogRef}
        aria-labelledby={assignDialogTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface-container-lowest text-on-surface p-5 shadow-xl border border-surface-container"
      >
        {assigningClip && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1
                  id={assignDialogTitleId}
                  className="text-base font-bold text-on-surface"
                >
                  Save to Collection
                </h1>
                <p className="text-xs text-on-surface-variant line-clamp-1 mt-0.5">
                  {assigningClip.title} • {assigningClip.scholar_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => assignDialogRef.current?.close()}
                aria-label="Close collection dialog"
                className="w-8 h-8 rounded-full bg-surface-container-low text-on-surface-variant hover:text-on-surface flex items-center justify-center cursor-pointer"
              >
                <MaterialIcon name="close" className="text-lg" />
              </button>
            </div>

            {collections.length === 0 ? (
              <div className="rounded-xl bg-surface-container-low p-4 text-center flex flex-col items-center gap-2">
                <MaterialIcon
                  name="folder"
                  className="text-2xl text-primary-dark"
                />
                <p className="text-xs text-on-surface-variant">
                  You don&apos;t have any collections yet. Create one to group
                  your saved clips.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    assignDialogRef.current?.close();
                    setShowNewModal(true);
                  }}
                  className="mt-1 px-4 py-1.5 rounded-full bg-primary-dark text-on-primary text-xs font-semibold cursor-pointer"
                >
                  + Create Collection
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                {collections.map((col) => {
                  const isAssigned = Boolean(
                    assigningClip.collection_ids?.includes(col.id)
                  );
                  return (
                    <button
                      key={col.id}
                      type="button"
                      disabled={toggleClipInCollectionMutation.isPending}
                      onClick={() =>
                        toggleClipInCollectionMutation.mutate({
                          collectionId: col.id,
                          clipId: assigningClip.id,
                        })
                      }
                      className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                        isAssigned
                          ? "bg-primary-fixed/40 border border-primary-dark/30"
                          : "bg-surface-container-low hover:bg-surface-container"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MaterialIcon
                          name="folder"
                          filled={isAssigned}
                          className="text-lg text-primary-dark shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold text-on-surface truncate">
                            {col.title}
                          </span>
                          <span className="text-[11px] text-on-surface-variant">
                            {col.clips_count}{" "}
                            {col.clips_count === 1 ? "clip" : "clips"}
                          </span>
                        </div>
                      </div>
                      <MaterialIcon
                        name={isAssigned ? "check_circle" : "add"}
                        className={`text-lg shrink-0 ${
                          isAssigned
                            ? "text-primary-dark"
                            : "text-on-surface-variant"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  assignDialogRef.current?.close();
                  setShowNewModal(true);
                }}
                className="text-xs font-semibold text-primary-dark hover:underline cursor-pointer"
              >
                + New Collection
              </button>
              <form method="dialog">
                <button
                  type="submit"
                  autoFocus
                  className="px-4 py-1.5 rounded-full bg-primary-dark text-on-primary text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </form>
            </div>
          </div>
        )}
      </dialog>

      <BottomNav activeTab="saved" />
    </div>
  );
}
