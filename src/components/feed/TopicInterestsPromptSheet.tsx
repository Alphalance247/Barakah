"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  getCookieAccessToken,
  getCookieAuthUser,
  saveAuthSession,
  type AuthUser,
} from "@/lib/apiClient";

interface TopicOption {
  id: string;
  title: string;
  clipsLabel?: string;
  icon: string;
  filledIcon?: boolean;
}

export interface TopicInterestsPromptSheetProps {
  isOpen: boolean;
  onDismiss: () => void;
  onSaved: (selectedCount: number) => void;
}

/**
 * Instagram / TikTok-inspired delayed topic personalization sheet.
 * Shown organically inside the feed after the user starts scrolling (instead of blocking upfront onboarding).
 * Built on native `<dialog>` with `showModal()`, Escape handling, backdrop light-dismiss, and 48px touch targets.
 */
export function TopicInterestsPromptSheet({
  isOpen,
  onDismiss,
  onSaved,
}: TopicInterestsPromptSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const existing = getCookieAuthUser()?.selected_topic_slugs;
    return Array.isArray(existing) ? existing : [];
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Guard if already open in edge cases
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const topicsQuery = useQuery({
    queryKey: ["onboarding-topics"],
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await apiRequest<{ topics: TopicOption[] }>("/auth/topics", {
        method: "GET",
        silentErrorToast: true,
      });
      return res.topics ?? [];
    },
  });

  const saveTopicsMutation = useMutation({
    mutationFn: async (topicSlugs: string[]) =>
      apiRequest<{
        status: string;
        next_step: string;
        user?: AuthUser | null;
      }>("/auth/onboarding-topics", {
        method: "PUT",
        data: { topic_slugs: topicSlugs },
      }),
    onMutate: () => {
      setSaveError(null);
    },
    onSuccess: (res) => {
      const token = getCookieAccessToken();
      const existingUser = getCookieAuthUser();
      if (res.user) {
        saveAuthSession(token, res.user);
      } else if (existingUser) {
        saveAuthSession(token, {
          ...existingUser,
          onboarding_completed: true,
          selected_topic_slugs: selectedIds,
        });
      }
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      onSaved(selectedIds.length);
    },
    onError: (err) => {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Could not save your interests right now. Please try again."
      );
    },
  });

  const toggleTopic = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const count = selectedIds.length;
  const isMinReached = count >= 3;
  const isSaving = saveTopicsMutation.isPending;
  const topics = topicsQuery.data ?? [];

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="topic-prompt-title"
      aria-describedby="topic-prompt-subtitle"
      onCancel={(e) => {
        if (isSaving) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        onDismiss();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || isSaving) return;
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
        const dialog = dialogRef.current;
        if (!dialog || isSaving) return;
        const r = dialog.getBoundingClientRect();
        const outside =
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom;
        if (dialog.dataset.backdropPress === "1" && outside) {
          delete dialog.dataset.backdropPress;
          onDismiss();
        }
      }}
      className="fixed inset-x-0 bottom-0 sm:inset-0 sm:m-auto w-full sm:w-[calc(100%-2rem)] max-w-md rounded-t-3xl sm:rounded-3xl bg-surface-container-lowest text-on-surface p-0 shadow-2xl border border-surface-container-high/80 backdrop:bg-black/65 backdrop:backdrop-blur-[2px] overflow-hidden"
    >
      <div className="flex flex-col max-h-[86dvh]">
        {/* Mobile sheet drag handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full bg-outline-variant/70" />
        </div>

        {/* Header */}
        <div className="px-6 pt-3 sm:pt-6 pb-3 flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-primary-dark mb-2">
              <MaterialIcon
                name="auto_awesome"
                className="text-[14px] text-secondary"
              />
              <span className="text-[11px] leading-3.5 font-semibold tracking-wide">
                Personalize Your Feed
              </span>
            </div>
            <h2
              id="topic-prompt-title"
              className="text-[22px] leading-7 font-bold tracking-[-0.01em] text-on-surface"
            >
              What would you like to learn?
            </h2>
            <p
              id="topic-prompt-subtitle"
              className="mt-1 text-sm leading-5 text-on-surface-variant"
            >
              Pick 3 or more topics so we tailor your daily reflections to your
              goals.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onDismiss}
            aria-label="Close topic picker"
            className="w-12 h-12 -mr-2 -mt-1 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <MaterialIcon name="close" className="text-xl" />
          </button>
        </div>

        {/* Live selection counter */}
        <div className="px-6 pb-3">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs leading-4 font-semibold transition-colors ${
              isMinReached
                ? "bg-primary-fixed/60 text-primary-dark"
                : "bg-surface-container text-on-surface-variant"
            }`}
          >
            <MaterialIcon
              name={isMinReached ? "check_circle" : "tune"}
              filled={isMinReached}
              className={`text-base ${
                isMinReached ? "text-secondary" : "text-primary-dark"
              }`}
            />
            <span>
              {isMinReached
                ? `${count} selected • Ready to personalize`
                : `Pick ${Math.max(0, 3 - count)} more (${count}/3)`}
            </span>
          </div>
        </div>

        {/* Scrollable Pill Chips Grid (TikTok / Instagram style) */}
        <div className="px-6 py-2 overflow-y-auto max-h-[42dvh]">
          {topicsQuery.isLoading ? (
            <div className="flex flex-wrap gap-2.5 py-2">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-11 w-28 rounded-full bg-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : topicsQuery.isError ? (
            <div className="rounded-2xl bg-surface-container-low p-4 text-center flex flex-col items-center gap-2">
              <p className="text-sm text-on-surface-variant">
                Couldn&apos;t load topics right now.
              </p>
              <button
                type="button"
                onClick={() => void topicsQuery.refetch()}
                className="min-h-11 px-4 rounded-full bg-surface-container text-primary-dark text-sm font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Topics of interest"
              className="flex flex-wrap gap-2.5 pb-2"
            >
              {topics.map((topic) => {
                const isSelected = selectedIds.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleTopic(topic.id)}
                    className={`min-h-11 px-4 py-2 rounded-full text-sm leading-5 font-semibold inline-flex items-center gap-2 transition-all duration-150 active:scale-[0.97] cursor-pointer border ${
                      isSelected
                        ? "bg-primary-container text-on-primary border-primary-container shadow-xs"
                        : "bg-surface-container-low text-on-surface border-surface-container-high hover:bg-surface-container"
                    }`}
                  >
                    <MaterialIcon
                      name={isSelected ? "check_circle" : topic.icon}
                      filled={isSelected || Boolean(topic.filledIcon)}
                      className={`text-lg shrink-0 ${
                        isSelected
                          ? "text-secondary-fixed"
                          : "text-primary-dark"
                      }`}
                    />
                    <span>{topic.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 pt-3 pb-6 border-t border-surface-container-high/60 bg-surface-container-lowest flex flex-col gap-2.5">
          {saveError && (
            <p
              role="alert"
              className="text-xs leading-4 font-medium text-error bg-error-container/70 px-3 py-2 rounded-xl text-center"
            >
              {saveError}
            </p>
          )}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={onDismiss}
              className="min-h-12 px-5 rounded-3xl bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high text-sm leading-5 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Not now
            </button>
            <button
              type="button"
              disabled={!isMinReached || isSaving}
              onClick={() => saveTopicsMutation.mutate(selectedIds)}
              className="flex-1 min-h-12 px-5 rounded-3xl bg-primary-container hover:bg-primary-dark text-on-primary text-sm leading-5 font-semibold shadow-md transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            >
              <span>{isSaving ? "Saving..." : "Personalize My Feed"}</span>
              <MaterialIcon
                name={isSaving ? "progress_activity" : "arrow_forward"}
                className={`text-lg ${isSaving ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
