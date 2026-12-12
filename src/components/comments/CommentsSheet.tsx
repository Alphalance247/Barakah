"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { containsProfanity } from "@/lib/profanityFilter";
import { resolveCreatorSlug } from "@/components/profile";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  getCookieAuthUser,
  isUserAuthenticated,
} from "@/lib/apiClient";
import {
  emitLocalRealtimeEvent,
  useRealtimeInteractions,
  type RealtimeInteractionEvent,
} from "@/hooks/useRealtimeInteractions";

export interface BackendCommentReplyItem {
  id: string;
  parent_id: string;
  author: string;
  author_username?: string;
  avatar: string;
  time_ago: string;
  created_at_iso?: string;
  text: string;
  likes: number;
  is_liked?: boolean;
  is_verified?: boolean;
  is_creator_author?: boolean;
  can_delete?: boolean;
}

export interface BackendCommentItem {
  id: string;
  parent_id?: string | null;
  author: string;
  author_username?: string;
  avatar: string;
  time_ago: string;
  created_at_iso?: string;
  text: string;
  likes: number;
  is_liked?: boolean;
  is_pinned?: boolean;
  is_verified?: boolean;
  is_creator_author?: boolean;
  can_delete?: boolean;
  can_pin?: boolean;
  reply_count?: number;
  replies?: BackendCommentReplyItem[];
}

export interface ClipCommentsApiResponse {
  clip_id: string;
  allow_tadabbur: boolean;
  total_comments_count: number;
  is_clip_owner: boolean;
  comments: BackendCommentItem[];
}

export interface CommentsSheetProps {
  clipId?: string;
  clipTitle?: string;
  clipScholar?: string;
  clipVideoUrl?: string;
  clipDurationSeconds?: number;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onClose?: () => void;
}

function sortCommentsPinnedFirst(
  list: BackendCommentItem[]
): BackendCommentItem[] {
  return [...list].sort((a, b) => {
    if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
      return a.is_pinned ? -1 : 1;
    }
    const ta = a.created_at_iso ? Date.parse(a.created_at_iso) : 0;
    const tb = b.created_at_iso ? Date.parse(b.created_at_iso) : 0;
    return tb - ta;
  });
}

/**
 * Updates `comments_count` in-place inside cached feed/watch queries WITHOUT triggering
 * a network refetch of `/api/v1/feed` (which would re-filter watched clips and disrupt playback).
 */
function syncClipCommentCountInCache(
  queryClient: QueryClient,
  clipId: string,
  newCount: number
) {
  if (!clipId) return;
  const cachePrefixes = [
    "home-feed",
    "saved-watch",
    "library-watch",
    "creator-watch",
  ];
  for (const prefix of cachePrefixes) {
    queryClient.setQueriesData<{ clips?: Array<Record<string, unknown>> }>(
      { queryKey: [prefix] },
      (oldData) => {
        if (!oldData || !Array.isArray(oldData.clips)) return oldData;
        let changed = false;
        const updatedClips = oldData.clips.map((c) => {
          if (c.id === clipId && c.comments_count !== newCount) {
            changed = true;
            return { ...c, comments_count: newCount };
          }
          return c;
        });
        return changed ? { ...oldData, clips: updatedClips } : oldData;
      }
    );
  }
}

export function CommentsSheet({
  clipId = "",
  clipTitle = "Tadabbur Reflections",
  clipScholar = "",
  isMuted,
  onToggleMute,
  onClose,
}: CommentsSheetProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cookieUser = getCookieAuthUser();

  const [comments, setComments] = useState<BackendCommentItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [allowTadabbur, setAllowTadabbur] = useState(true);
  const [isClipOwner, setIsClipOwner] = useState(false);

  const [inputText, setInputText] = useState("");
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    author: string;
    username: string;
  } | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<
    Record<string, boolean>
  >({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Close sheet cleanly on Escape key without interrupting the video underneath
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const showNotice = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3200);
  }, []);

  const enrichPermissions = useCallback(
    (item: BackendCommentItem, ownerFlag: boolean): BackendCommentItem => {
      const myUsername = cookieUser?.username?.toLowerCase();
      const isMine = Boolean(
        myUsername &&
          item.author_username &&
          item.author_username.toLowerCase() === myUsername
      );
      return {
        ...item,
        can_delete: item.can_delete ?? (isMine || ownerFlag),
        can_pin: item.can_pin ?? (ownerFlag && !item.parent_id),
        replies: (item.replies ?? []).map((r) => {
          const replyMine = Boolean(
            myUsername &&
              r.author_username &&
              r.author_username.toLowerCase() === myUsername
          );
          return {
            ...r,
            can_delete: r.can_delete ?? (replyMine || ownerFlag),
          };
        }),
      };
    },
    [cookieUser?.username]
  );

  // Fetch live database comments + threaded replies for this clip
  const commentsQuery = useQuery<ClipCommentsApiResponse>({
    queryKey: ["clip-comments", clipId],
    queryFn: () =>
      apiRequest<ClipCommentsApiResponse>(
        `/interactions/clips/${clipId}/comments`,
        { method: "GET" }
      ),
    enabled: Boolean(clipId),
  });

  const [syncedCommentsData, setSyncedCommentsData] = useState<
    ClipCommentsApiResponse | undefined
  >(undefined);
  if (commentsQuery.data && commentsQuery.data !== syncedCommentsData) {
    const d = commentsQuery.data;
    setSyncedCommentsData(d);
    setAllowTadabbur(d.allow_tadabbur);
    setIsClipOwner(d.is_clip_owner);
    setTotalCount(d.total_comments_count);
    setComments(
      sortCommentsPinnedFirst(
        d.comments.map((c) => enrichPermissions(c, d.is_clip_owner))
      )
    );
  }

  useEffect(() => {
    if (commentsQuery.data) {
      syncClipCommentCountInCache(
        queryClient,
        clipId,
        commentsQuery.data.total_comments_count
      );
    }
  }, [commentsQuery.data, queryClient, clipId]);

  // Real-Time WebSocket Synchronization (`comment_created`, `comment_liked`, `comment_pinned`, `comment_deleted`)
  const { isConnected: wsConnected } = useRealtimeInteractions(
    clipId,
    useCallback(
      (ev: RealtimeInteractionEvent) => {
        if (ev.clip_id !== clipId) return;

        if (ev.type === "comment_created") {
          const incoming = ev.payload.comment as BackendCommentItem | undefined;
          const parentId =
            (ev.payload.parent_id as string | null | undefined) ??
            incoming?.parent_id ??
            null;
          if (typeof ev.payload.comments_count === "number") {
            setTotalCount(ev.payload.comments_count);
            syncClipCommentCountInCache(
              queryClient,
              clipId,
              ev.payload.comments_count
            );
          }
          if (!incoming) return;

          const enriched = enrichPermissions(incoming, isClipOwner);

          if (parentId) {
            setExpandedThreads((prev) => ({ ...prev, [parentId]: true }));
            setComments((prev) =>
              prev.map((top) => {
                if (top.id !== parentId) return top;
                const existingReplies = top.replies ?? [];
                const withoutTemp = existingReplies.filter(
                  (r) => !r.id.startsWith("temp-")
                );
                if (withoutTemp.some((r) => r.id === enriched.id)) {
                  return { ...top, replies: withoutTemp };
                }
                const newReply: BackendCommentReplyItem = {
                  id: enriched.id,
                  parent_id: parentId,
                  author: enriched.author,
                  author_username: enriched.author_username,
                  avatar: enriched.avatar,
                  time_ago: enriched.time_ago || "Just now",
                  created_at_iso: enriched.created_at_iso,
                  text: enriched.text,
                  likes: enriched.likes ?? 0,
                  is_liked: Boolean(enriched.is_liked),
                  is_verified: enriched.is_verified,
                  is_creator_author: enriched.is_creator_author,
                  can_delete: enriched.can_delete,
                };
                const nextReplies = [...withoutTemp, newReply];
                return {
                  ...top,
                  replies: nextReplies,
                  reply_count: nextReplies.length,
                };
              })
            );
          } else {
            setComments((prev) => {
              const withoutTemp = prev.filter((c) => !c.id.startsWith("temp-"));
              if (withoutTemp.some((c) => c.id === enriched.id)) {
                return withoutTemp;
              }
              return sortCommentsPinnedFirst([enriched, ...withoutTemp]);
            });
          }
        } else if (ev.type === "comment_liked") {
          const targetId = ev.payload.comment_id as string | undefined;
          const nextLikes = ev.payload.likes_count as number | undefined;
          if (!targetId || typeof nextLikes !== "number") return;

          setComments((prev) =>
            prev.map((top) => {
              if (top.id === targetId) {
                return { ...top, likes: nextLikes };
              }
              if (top.replies?.some((r) => r.id === targetId)) {
                return {
                  ...top,
                  replies: top.replies.map((r) =>
                    r.id === targetId ? { ...r, likes: nextLikes } : r
                  ),
                };
              }
              return top;
            })
          );
        } else if (ev.type === "comment_pinned") {
          const targetId = ev.payload.comment_id as string | undefined;
          const nextPinned = Boolean(ev.payload.is_pinned);
          if (!targetId) return;

          setComments((prev) =>
            sortCommentsPinnedFirst(
              prev.map((top) => {
                if (top.id === targetId) {
                  return { ...top, is_pinned: nextPinned };
                }
                return nextPinned ? { ...top, is_pinned: false } : top;
              })
            )
          );
        } else if (ev.type === "comment_deleted") {
          const targetId = ev.payload.comment_id as string | undefined;
          if (typeof ev.payload.comments_count === "number") {
            setTotalCount(ev.payload.comments_count);
            syncClipCommentCountInCache(
              queryClient,
              clipId,
              ev.payload.comments_count
            );
          }
          if (!targetId) return;

          setComments((prev) =>
            prev
              .filter((top) => top.id !== targetId)
              .map((top) => {
                if (!top.replies?.some((r) => r.id === targetId)) return top;
                const nextReplies = top.replies.filter((r) => r.id !== targetId);
                return {
                  ...top,
                  replies: nextReplies,
                  reply_count: nextReplies.length,
                };
              })
          );
        }
      },
      [clipId, enrichPermissions, isClipOwner, queryClient]
    )
  );

  const requireAuthOrRedirect = (): boolean => {
    if (!isUserAuthenticated()) {
      router.push("/auth?mode=login&next=/feed");
      return false;
    }
    return true;
  };

  // Create top-level comment or threaded reply
  const createCommentMutation = useMutation({
    mutationFn: (payload: { text: string; parent_id?: string | null }) =>
      apiRequest<BackendCommentItem>(
        `/interactions/clips/${clipId}/comments`,
        {
          method: "POST",
          data: payload,
        }
      ),
    onSuccess: (created) => {
      const enriched = enrichPermissions(created, isClipOwner);
      if (enriched.parent_id) {
        const pid = enriched.parent_id;
        setExpandedThreads((prev) => ({ ...prev, [pid]: true }));
        setComments((prev) =>
          prev.map((top) => {
            if (top.id !== pid) return top;
            const cleanReplies = (top.replies ?? []).filter(
              (r) => !r.id.startsWith("temp-")
            );
            if (cleanReplies.some((r) => r.id === enriched.id)) {
              return { ...top, replies: cleanReplies };
            }
            const nextReplies: BackendCommentReplyItem[] = [
              ...cleanReplies,
              {
                id: enriched.id,
                parent_id: pid,
                author: enriched.author,
                author_username: enriched.author_username,
                avatar: enriched.avatar,
                time_ago: enriched.time_ago || "Just now",
                created_at_iso: enriched.created_at_iso,
                text: enriched.text,
                likes: enriched.likes ?? 0,
                is_liked: Boolean(enriched.is_liked),
                is_verified: enriched.is_verified,
                is_creator_author: enriched.is_creator_author,
                can_delete: true,
              },
            ];
            return {
              ...top,
              replies: nextReplies,
              reply_count: nextReplies.length,
            };
          })
        );
      } else {
        setComments((prev) => {
          const clean = prev.filter((c) => !c.id.startsWith("temp-"));
          if (clean.some((c) => c.id === enriched.id)) return clean;
          return sortCommentsPinnedFirst([
            { ...enriched, can_delete: true },
            ...clean,
          ]);
        });
      }
      queryClient.invalidateQueries({ queryKey: ["clip-comments", clipId] });
    },
    onError: (err) => {
      setTotalCount((prev) => Math.max(0, prev - 1));
      setComments((prev) =>
        prev
          .filter((c) => !c.id.startsWith("temp-"))
          .map((c) => ({
            ...c,
            replies: (c.replies ?? []).filter(
              (r) => !r.id.startsWith("temp-")
            ),
          }))
      );
      showNotice(
        err instanceof Error ? err.message : "Could not post comment right now."
      );
    },
  });

  // Like / Unlike comment or reply (`POST /interactions/comments/{id}/like`)
  const likeCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest<{
        status: string;
        comment_id: string;
        is_liked: boolean;
        likes_count: number;
      }>(`/interactions/comments/${commentId}/like`, { method: "POST" }),
    onSuccess: (res) => {
      setComments((prev) =>
        prev.map((top) => {
          if (top.id === res.comment_id) {
            return {
              ...top,
              is_liked: res.is_liked,
              likes: res.likes_count,
            };
          }
          if (top.replies?.some((r) => r.id === res.comment_id)) {
            return {
              ...top,
              replies: top.replies.map((r) =>
                r.id === res.comment_id
                  ? { ...r, is_liked: res.is_liked, likes: res.likes_count }
                  : r
              ),
            };
          }
          return top;
        })
      );
    },
  });

  // Pin / Unpin comment (`POST /interactions/comments/{id}/pin`)
  const pinCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest<{
        status: string;
        comment_id: string;
        is_pinned: boolean;
      }>(`/interactions/comments/${commentId}/pin`, { method: "POST" }),
    onSuccess: (res) => {
      setOpenMenuId(null);
      setComments((prev) =>
        sortCommentsPinnedFirst(
          prev.map((top) => {
            if (top.id === res.comment_id) {
              return { ...top, is_pinned: res.is_pinned };
            }
            return res.is_pinned ? { ...top, is_pinned: false } : top;
          })
        )
      );
      showNotice(
        res.is_pinned ? "Pinned reflection to top" : "Unpinned reflection"
      );
    },
  });

  // Delete comment or reply (`DELETE /interactions/comments/{id}`)
  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      apiRequest<{
        status: string;
        comment_id: string;
        comments_count: number;
      }>(`/interactions/comments/${commentId}`, { method: "DELETE" }),
    onSuccess: (res) => {
      setOpenMenuId(null);
      setTotalCount(res.comments_count);
      syncClipCommentCountInCache(queryClient, clipId, res.comments_count);
      emitLocalRealtimeEvent({
        type: "comment_deleted",
        clip_id: clipId,
        payload: {
          clip_id: clipId,
          comment_id: res.comment_id,
          comments_count: res.comments_count,
        },
      });
      setComments((prev) =>
        prev
          .filter((top) => top.id !== res.comment_id)
          .map((top) => {
            if (!top.replies?.some((r) => r.id === res.comment_id)) return top;
            const nextReplies = top.replies.filter(
              (r) => r.id !== res.comment_id
            );
            return {
              ...top,
              replies: nextReplies,
              reply_count: nextReplies.length,
            };
          })
      );
      showNotice("Comment removed");
    },
  });

  const handleToggleLike = (commentId: string) => {
    if (!requireAuthOrRedirect()) return;
    if (commentId.startsWith("temp-")) return;

    setComments((prev) =>
      prev.map((top) => {
        if (top.id === commentId) {
          const nextLiked = !top.is_liked;
          return {
            ...top,
            is_liked: nextLiked,
            likes: Math.max(0, top.likes + (nextLiked ? 1 : -1)),
          };
        }
        if (top.replies?.some((r) => r.id === commentId)) {
          return {
            ...top,
            replies: top.replies.map((r) => {
              if (r.id !== commentId) return r;
              const nextLiked = !r.is_liked;
              return {
                ...r,
                is_liked: nextLiked,
                likes: Math.max(0, r.likes + (nextLiked ? 1 : -1)),
              };
            }),
          };
        }
        return top;
      })
    );
    likeCommentMutation.mutate(commentId);
  };

  const handleStartReply = (
    rootCommentId: string,
    authorName: string,
    authorUsername?: string
  ) => {
    if (!requireAuthOrRedirect()) return;
    const handle = authorUsername || resolveCreatorSlug(authorName);
    setReplyingTo({
      id: rootCommentId,
      author: authorName,
      username: handle,
    });
    inputRef.current?.focus();
  };

  const handleReport = async (id: string) => {
    if (!requireAuthOrRedirect()) return;
    setOpenMenuId(null);
    try {
      await apiRequest(`/interactions/comments/${id}/report`, {
        method: "POST",
      });
      showNotice("Report received. Our moderation team will review.");
    } catch (err) {
      showNotice(
        err instanceof Error
          ? err.message
          : "Could not submit report right now. Please try again."
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuthOrRedirect()) return;
    const trimmed = inputText.trim();
    if (!trimmed || createCommentMutation.isPending) return;
    if (containsProfanity(trimmed)) {
      showNotice("Please keep discourse respectful and beneficial.");
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const myName = cookieUser?.full_name || cookieUser?.username || "You";
    const myHandle = cookieUser?.username || "";
    const myAvatar = cookieUser?.avatar_url || "";
    const activeReplyTarget = replyingTo;

    const nextCount = totalCount + 1;
    setTotalCount(nextCount);
    syncClipCommentCountInCache(queryClient, clipId, nextCount);
    emitLocalRealtimeEvent({
      type: "comment_created",
      clip_id: clipId,
      payload: {
        clip_id: clipId,
        comments_count: nextCount,
      },
    });

    if (activeReplyTarget) {
      setExpandedThreads((prev) => ({
        ...prev,
        [activeReplyTarget.id]: true,
      }));
      setComments((prev) =>
        prev.map((top) => {
          if (top.id !== activeReplyTarget.id) return top;
          const nextReplies: BackendCommentReplyItem[] = [
            ...(top.replies ?? []),
            {
              id: tempId,
              parent_id: activeReplyTarget.id,
              author: myName,
              author_username: myHandle,
              avatar: myAvatar,
              time_ago: "Sending...",
              created_at_iso: new Date().toISOString(),
              text: trimmed,
              likes: 0,
              is_liked: false,
              can_delete: true,
            },
          ];
          return {
            ...top,
            replies: nextReplies,
            reply_count: nextReplies.length,
          };
        })
      );
    } else {
      const optimisticTop: BackendCommentItem = {
        id: tempId,
        author: myName,
        author_username: myHandle,
        avatar: myAvatar,
        time_ago: "Sending...",
        created_at_iso: new Date().toISOString(),
        text: trimmed,
        likes: 0,
        is_liked: false,
        can_delete: true,
        replies: [],
        reply_count: 0,
      };
      setComments((prev) => sortCommentsPinnedFirst([optimisticTop, ...prev]));
    }

    setInputText("");
    setReplyingTo(null);
    createCommentMutation.mutate({
      text: trimmed,
      parent_id: activeReplyTarget?.id ?? null,
    });
  };

  const renderAvatar = (name: string, avatarUrl: string, sizeClass: string) => {
    const initial = (name || "B").trim().charAt(0).toUpperCase() || "B";
    if (avatarUrl) {
      return (
        <img
          alt={name}
          className={`${sizeClass} rounded-full object-cover shrink-0 shadow-2xs`}
          src={avatarUrl}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-full bg-primary-container text-on-primary flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs`}
      >
        {initial}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end select-none">
      {/* Live Playing Video Top Backdrop — tapping anywhere above the sheet returns to full-screen video in 0ms */}
      <div
        onClick={onClose}
        className="flex-1 min-h-[22dvh] w-full max-w-120 mx-auto bg-black/45 cursor-pointer flex flex-col justify-between p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white text-[11px] leading-3.5 font-medium">
            <MaterialIcon
              name="graphic_eq"
              className="text-xs text-secondary-container animate-pulse"
            />
            <span>Clip playing • Tap above to close</span>
          </span>

          {onToggleMute && (
            <button
              type="button"
              aria-label="Toggle video audio"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMute();
              }}
              className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <MaterialIcon
                name={isMuted ? "volume_off" : "volume_up"}
                className="text-xl"
              />
            </button>
          )}
        </div>

        <div className="min-w-0">
          {clipScholar && (
            <span className="text-secondary-container text-[11px] leading-3.5 font-semibold drop-shadow-xs block">
              {clipScholar}
            </span>
          )}
          <p className="text-sm leading-5 text-white font-semibold truncate drop-shadow-xs">
            {clipTitle}
          </p>
        </div>
      </div>

      {/* Slide-Up Bottom Sheet Panel (Video & Audio Keep Playing Underneath) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-120 mx-auto h-[72dvh] max-h-[76dvh] bg-surface-container-lowest text-on-surface rounded-t-3xl shadow-[0_-12px_36px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden"
      >
        {/* Sheet Drag Handle */}
        <div
          onClick={onClose}
          className="w-full flex justify-center pt-3 pb-1 shrink-0 cursor-pointer"
        >
          <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 pt-1 pb-2.5 flex flex-col shrink-0 border-b border-surface-container/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-lg leading-6 text-on-surface font-bold tracking-tight">
                Comments
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container text-primary-dark text-xs leading-4 font-semibold">
                {totalCount}
              </span>
              {wsConnected && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-primary-dark text-[10px] font-semibold"
                  title="Connected to live WebSocket updates"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live</span>
                </span>
              )}
            </div>
            <button
              aria-label="Close Comments"
              onClick={onClose}
              className="w-12 h-12 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              type="button"
            >
              <MaterialIcon name="close" className="text-xl" />
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-container-low text-primary-dark">
            <MaterialIcon
              name="spa"
              className="text-base text-secondary shrink-0"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
            <p className="text-sm leading-5 text-on-surface-variant">
              {statusMessage ??
                "Respectful, beneficial discourse only. Moderated with ihsan."}
            </p>
          </div>
        </div>

        {/* Scrollable Comment List Stream (isolated scroll via overscroll-contain) */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 flex flex-col gap-3">
          {commentsQuery.isPending && (
            <p className="text-base text-on-surface-variant py-8 text-center">
              Loading reflections...
            </p>
          )}

          {!commentsQuery.isPending && !allowTadabbur && (
            <div className="p-5 rounded-2xl bg-surface-container-low/60 text-center flex flex-col items-center gap-1.5">
              <MaterialIcon
                name="speaker_notes_off"
                className="text-2xl text-on-surface-variant"
              />
              <p className="text-base font-semibold text-on-surface">
                Comments are turned off
              </p>
              <p className="text-base leading-6 text-on-surface-variant max-w-xs">
                The uploader disabled comments on this reflection for quiet
                contemplation.
              </p>
            </div>
          )}

          {!commentsQuery.isPending &&
            allowTadabbur &&
            comments.length === 0 && (
              <div className="p-5 rounded-2xl bg-surface-container-low/60 text-center flex flex-col items-center gap-1.5 my-auto">
                <MaterialIcon
                  name="forum"
                  className="text-2xl text-primary-dark"
                />
                <p className="text-base font-semibold text-on-surface">
                  No reflections shared yet
                </p>
                <p className="text-base leading-6 text-on-surface-variant max-w-xs">
                  Be the first to share a respectful Tadabbur takeaway on this
                  reminder.
                </p>
              </div>
            )}

          {allowTadabbur &&
            comments.map((comment) => {
              const profileSlug =
                comment.author_username || resolveCreatorSlug(comment.author);
              const replies = comment.replies ?? [];
              const replyCount = comment.reply_count ?? replies.length;
              const isExpanded = Boolean(expandedThreads[comment.id]);

              return (
                <div
                  key={comment.id}
                  className={`p-3 rounded-2xl flex flex-col gap-2 transition-colors ${
                    comment.is_pinned
                      ? "bg-surface-container-low/80 border border-secondary/20"
                      : "bg-surface-container-low/35 border border-surface-container/60"
                  }`}
                >
                  {comment.is_pinned && (
                    <div className="flex items-center gap-1.5 text-secondary">
                      <MaterialIcon
                        name="push_pin"
                        className="text-sm"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      />
                      <span className="text-[11px] leading-3.5 font-semibold uppercase tracking-wider">
                        Pinned by Creator
                      </span>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <Link
                      href={`/creator/${profileSlug}`}
                      className="shrink-0 hover:opacity-90 transition-opacity"
                    >
                      {renderAvatar(comment.author, comment.avatar, "w-8 h-8")}
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <Link
                            href={`/creator/${profileSlug}`}
                            className="text-sm leading-5 text-on-surface font-semibold hover:underline truncate"
                          >
                            {comment.author}
                          </Link>
                          {comment.is_verified && (
                            <MaterialIcon
                              name="verified"
                              className="text-[13px] text-secondary shrink-0"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            />
                          )}
                          {comment.is_creator_author && (
                            <span className="px-1.5 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[9px] font-bold uppercase tracking-wide">
                              Creator
                            </span>
                          )}
                          <span className="text-[11px] leading-3.5 text-on-surface-variant/75">
                            • {comment.time_ago}
                          </span>
                        </div>

                        {!comment.id.startsWith("temp-") && (
                          <div className="relative shrink-0">
                            <button
                              onClick={() =>
                                setOpenMenuId(
                                  openMenuId === comment.id ? null : comment.id
                                )
                              }
                              aria-label="Comment actions"
                              className="w-12 h-12 -m-2 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
                              type="button"
                            >
                              <MaterialIcon
                                name="more_horiz"
                                className="text-xl"
                              />
                            </button>

                            {openMenuId === comment.id && (
                              <div className="absolute right-0 top-10 w-40 bg-surface-container-lowest rounded-2xl shadow-[0_8px_20px_rgba(15,92,77,0.14)] py-1 z-20 border border-surface-container">
                                {comment.can_pin && (
                                  <button
                                    onClick={() =>
                                      pinCommentMutation.mutate(comment.id)
                                    }
                                    className="w-full min-h-12 px-3.5 text-left text-sm leading-5 text-on-surface flex items-center gap-2 hover:bg-surface-container-low transition-colors cursor-pointer"
                                    type="button"
                                  >
                                    <MaterialIcon
                                      name="push_pin"
                                      className="text-base text-secondary"
                                    />
                                    <span>
                                      {comment.is_pinned ? "Unpin" : "Pin to top"}
                                    </span>
                                  </button>
                                )}
                                {comment.can_delete && (
                                  <button
                                    onClick={() =>
                                      deleteCommentMutation.mutate(comment.id)
                                    }
                                    className="w-full min-h-12 px-3.5 text-left text-sm leading-5 text-error flex items-center gap-2 hover:bg-error-container/40 transition-colors cursor-pointer"
                                    type="button"
                                  >
                                    <MaterialIcon
                                      name="delete"
                                      className="text-base"
                                    />
                                    <span>Delete</span>
                                  </button>
                                )}
                                <button
                                  onClick={() => handleReport(comment.id)}
                                  className="w-full min-h-12 px-3.5 text-left text-sm leading-5 text-on-surface-variant flex items-center gap-2 hover:bg-surface-container-low transition-colors cursor-pointer"
                                  type="button"
                                >
                                  <MaterialIcon
                                    name="flag"
                                    className="text-base"
                                  />
                                  <span>Report</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-base leading-6 text-on-surface mt-1 break-words">
                        {comment.text}
                      </p>

                      <div className="flex items-center gap-2 mt-1">
                        <button
                          onClick={() => handleToggleLike(comment.id)}
                          className={`group min-h-12 px-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
                            comment.is_liked
                              ? "text-error"
                              : "text-on-surface-variant hover:text-primary-dark"
                          }`}
                          type="button"
                        >
                          <MaterialIcon
                            name="favorite"
                            className="text-lg group-hover:scale-110 transition-transform"
                            style={{
                              fontVariationSettings: comment.is_liked
                                ? "'FILL' 1"
                                : "'FILL' 0",
                            }}
                          />
                          <span className="text-sm leading-5 font-medium">
                            {comment.likes}
                          </span>
                        </button>

                        <button
                          onClick={() =>
                            handleStartReply(
                              comment.id,
                              comment.author,
                              comment.author_username
                            )
                          }
                          className="min-h-12 px-2 flex items-center gap-1.5 text-on-surface-variant hover:text-primary-dark text-sm leading-5 font-medium transition-colors cursor-pointer"
                          type="button"
                        >
                          <MaterialIcon name="reply" className="text-lg" />
                          <span>Reply</span>
                        </button>

                        {replyCount > 0 && (
                          <button
                            onClick={() =>
                              setExpandedThreads((prev) => ({
                                ...prev,
                                [comment.id]: !prev[comment.id],
                              }))
                            }
                            className="min-h-12 px-2 text-sm leading-5 text-primary-dark font-semibold hover:underline cursor-pointer"
                            type="button"
                          >
                            {isExpanded
                              ? "Hide replies"
                              : `View ${replyCount} ${
                                  replyCount === 1 ? "reply" : "replies"
                                }`}
                          </button>
                        )}
                      </div>

                      {isExpanded && replies.length > 0 && (
                        <div className="mt-3 pl-3 border-l-2 border-surface-container-high flex flex-col gap-2.5">
                          {replies.map((reply) => {
                            const replySlug =
                              reply.author_username ||
                              resolveCreatorSlug(reply.author);
                            return (
                              <div
                                key={reply.id}
                                className="flex items-start gap-2.5"
                              >
                                <Link
                                  href={`/creator/${replySlug}`}
                                  className="shrink-0 hover:opacity-90"
                                >
                                  {renderAvatar(
                                    reply.author,
                                    reply.avatar,
                                    "w-7 h-7"
                                  )}
                                </Link>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                      <Link
                                        href={`/creator/${replySlug}`}
                                        className="text-xs font-semibold text-on-surface hover:underline truncate"
                                      >
                                        {reply.author}
                                      </Link>
                                      {reply.is_creator_author && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[9px] font-bold uppercase">
                                          Creator
                                        </span>
                                      )}
                                      <span className="text-[10px] text-on-surface-variant/75">
                                        • {reply.time_ago}
                                      </span>
                                    </div>

                                    {reply.can_delete &&
                                      !reply.id.startsWith("temp-") && (
                                        <button
                                          onClick={() =>
                                            deleteCommentMutation.mutate(
                                              reply.id
                                            )
                                          }
                                          aria-label="Delete reply"
                                          className="text-on-surface-variant hover:text-error p-0.5 cursor-pointer"
                                          type="button"
                                        >
                                          <MaterialIcon
                                            name="delete"
                                            className="text-xs"
                                          />
                                        </button>
                                      )}
                                  </div>

                                  <p className="text-base leading-6 text-on-surface mt-0.5 break-words">
                                    {reply.text}
                                  </p>

                                  <div className="flex items-center gap-2 mt-1">
                                    <button
                                      onClick={() => handleToggleLike(reply.id)}
                                      className={`min-h-12 px-2 flex items-center gap-1 text-sm cursor-pointer ${
                                        reply.is_liked
                                          ? "text-error font-semibold"
                                          : "text-on-surface-variant hover:text-primary-dark"
                                      }`}
                                      type="button"
                                    >
                                      <MaterialIcon
                                        name="favorite"
                                        className="text-base"
                                        style={{
                                          fontVariationSettings: reply.is_liked
                                            ? "'FILL' 1"
                                            : "'FILL' 0",
                                        }}
                                      />
                                      <span>{reply.likes}</span>
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleStartReply(
                                          comment.id,
                                          reply.author,
                                          reply.author_username
                                        )
                                      }
                                      className="min-h-12 px-2 text-sm text-on-surface-variant hover:text-primary-dark font-medium cursor-pointer"
                                      type="button"
                                    >
                                      Reply
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        {/* Pinned Sheet Composer Bar */}
        {allowTadabbur && (
          <div className="shrink-0 border-t border-surface-container bg-surface-container-lowest px-4 py-3 flex flex-col gap-1.5">
            {replyingTo && (
              <div className="flex items-center justify-between px-3 py-1 rounded-full bg-surface-container text-xs text-on-surface-variant">
                <span>
                  Replying to{" "}
                  <strong className="text-primary-dark">
                    @{replyingTo.username}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancel reply"
                  className="text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center"
                >
                  <MaterialIcon name="close" className="text-sm" />
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <div className="flex-1 min-h-12 flex items-center bg-surface-container-low rounded-full px-3.5 py-1.5 transition-all focus-within:bg-surface-container focus-within:shadow-xs">
                <MaterialIcon
                  name="edit_note"
                  className="text-outline-variant text-xl mr-2"
                />
                <input
                  ref={inputRef}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="w-full bg-transparent text-on-surface placeholder:text-outline text-base leading-6 focus:outline-none"
                  maxLength={280}
                  placeholder={
                    replyingTo
                      ? `Reply to @${replyingTo.username}...`
                      : "Add a respectful comment..."
                  }
                  type="text"
                />
                <button
                  onClick={() => setInputText((prev) => prev + " 🤲")}
                  className="min-w-12 min-h-12 -mr-2 flex items-center justify-center text-on-surface-variant/70 hover:text-primary-dark transition-colors cursor-pointer"
                  title="Add du'a emoji"
                  type="button"
                >
                  <MaterialIcon
                    name="sentiment_satisfied"
                    className="text-xl"
                  />
                </button>
              </div>
              <button
                aria-label="Send Comment"
                disabled={!inputText.trim() || createCommentMutation.isPending}
                className="w-12 h-12 rounded-full bg-primary-container text-on-primary flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-all shadow-[0_4px_14px_rgba(15,92,77,0.25)] cursor-pointer disabled:opacity-50"
                type="submit"
              >
                <MaterialIcon name="arrow_upward" className="text-xl" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
