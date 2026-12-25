"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { apiRequest } from "@/lib/apiClient";

interface ReviewMediaItem {
  id: string;
  media_type: "image" | "video";
  preview_url: string;
  duration_ms?: number | null;
}

interface ReviewTaskItem {
  id: string;
  kind:
    | "AUTO_REJECT"
    | "UNCERTAIN"
    | "SAFETY_BLOCK"
    | "REPORTED"
    | "APPEAL"
    | "SPOT_CHECK";
  priority: number;
  status: string;
  claimed_by: string | null;
  created_at: string;
  proposed: {
    code: string;
    part: string;
    at_ms: number | null;
    media_index: number | null;
    strike_recommended: boolean;
  };
  reviewer_note: string;
  clip: {
    id: string;
    title: string;
    caption: string;
    format: string;
    status: string;
    topics: string[];
    duration_seconds: number;
    media: ReviewMediaItem[];
    created_at: string;
  };
  uploader: {
    username: string;
    trust_level: string;
    approved_uploads: number;
    active_strikes: number;
  };
  ai: {
    model: string;
    escalated: boolean;
    scores: Record<string, number | string | null>;
    stage_results: Record<string, unknown>;
  };
  reports: { category: string; note: string; weight: number }[];
  appeal_message: string;
}

interface ReasonCodeOption {
  code: string;
  headline: string;
  fix: string;
  presets: string[];
}

interface ReviewTasksResponse {
  status: string;
  total_open: number;
  reason_codes: ReasonCodeOption[];
  tasks: ReviewTaskItem[];
}

const KIND_FILTERS = [
  { key: "ALL", label: "All" },
  { key: "AUTO_REJECT", label: "Auto-Reject" },
  { key: "UNCERTAIN", label: "Uncertain" },
  { key: "SAFETY_BLOCK", label: "Safety Block" },
  { key: "REPORTED", label: "Reported" },
  { key: "APPEAL", label: "Appeals" },
];

const PART_OPTIONS = [
  { value: "VISUALS", label: "Video visuals" },
  { value: "AUDIO", label: "Audio track" },
  { value: "CAPTION", label: "Caption / title" },
  { value: "IMAGE", label: "Image" },
  { value: "FILE", label: "Uploaded file" },
];

const AI_SCORE_LABELS: Record<string, string> = {
  nud: "Nudity",
  gor: "Gore",
  imm: "Immodest",
  mus: "Music",
  prf: "Profanity",
  hat: "Hate",
  mck: "Mockery",
  ext: "Extremism",
  tkf: "Takfir",
  hrm: "Haram Promo",
  spm: "Spam",
  rel: "Islamic Rel",
  cf: "Confidence",
};

function formatMs(ms: number | null | undefined): string {
  if (typeof ms !== "number" || ms < 0) return "";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function ModerationReviewQueue() {
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);

  const [kindFilter, setKindFilter] = useState("ALL");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [reasonCode, setReasonCode] = useState("");
  const [part, setPart] = useState("VISUALS");
  const [atMs, setAtMs] = useState<number | null>(null);
  const [mediaIndex, setMediaIndex] = useState<number | null>(null);
  const [userNote, setUserNote] = useState("");
  const [reviewerNote, setReviewerNote] = useState("");
  const [issueStrike, setIssueStrike] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const tasksQuery = useQuery<ReviewTasksResponse>({
    queryKey: ["moderation-review-tasks", kindFilter],
    queryFn: () =>
      apiRequest<ReviewTasksResponse>("/moderation/review/tasks", {
        method: "GET",
        params: { kind: kindFilter, limit: 40 },
      }),
    refetchInterval: 20000,
  });

  const tasks = useMemo(() => tasksQuery.data?.tasks ?? [], [tasksQuery.data]);
  const reasonCodes = useMemo(
    () => tasksQuery.data?.reason_codes ?? [],
    [tasksQuery.data]
  );

  const selectedTask = useMemo(() => {
    if (tasks.length === 0) return null;
    return tasks.find((t) => t.id === selectedTaskId) ?? tasks[0];
  }, [tasks, selectedTaskId]);

  const [syncedTaskId, setSyncedTaskId] = useState<string | null>(null);

  const hydrateFormFromTask = (task: ReviewTaskItem | null) => {
    if (!task) return;
    setSelectedTaskId(task.id);
    setSyncedTaskId(task.id);
    setReasonCode(task.proposed.code || "");
    setPart(
      task.proposed.part || (task.clip.format === "POST" ? "IMAGE" : "VISUALS")
    );
    setAtMs(task.proposed.at_ms);
    setMediaIndex(task.proposed.media_index);
    setIssueStrike(Boolean(task.proposed.strike_recommended));
    setUserNote("");
    setReviewerNote("");
    setErrorBanner(null);
  };

  // Sync form inputs cleanly during render whenever the active task changes (no setState-in-effect)
  const activeTaskId = selectedTask?.id ?? null;
  if (selectedTask && syncedTaskId !== activeTaskId) {
    setSyncedTaskId(activeTaskId);
    setReasonCode(selectedTask.proposed.code || "");
    setPart(
      selectedTask.proposed.part ||
        (selectedTask.clip.format === "POST" ? "IMAGE" : "VISUALS")
    );
    setAtMs(selectedTask.proposed.at_ms);
    setMediaIndex(selectedTask.proposed.media_index);
    setIssueStrike(Boolean(selectedTask.proposed.strike_recommended));
    setUserNote("");
    setReviewerNote("");
    setErrorBanner(null);
  }

  const decideMutation = useMutation({
    mutationFn: async (action: string) => {
      if (!selectedTask) throw new Error("No task selected");
      return apiRequest<{
        status: string;
        clip_status: string;
      }>(`/moderation/review/tasks/${selectedTask.id}/decide`, {
        method: "POST",
        data: {
          action,
          reason_code: reasonCode,
          part,
          at_ms: atMs,
          media_index: mediaIndex,
          user_note: userNote.trim(),
          reviewer_note: reviewerNote.trim(),
          strike: issueStrike,
        },
      });
    },
    onSuccess: (res) => {
      setErrorBanner(null);
      setFeedbackBanner(`Decision saved — clip is now ${res.clip_status}.`);
      queryClient.invalidateQueries({ queryKey: ["moderation-review-tasks"] });
      window.setTimeout(() => setFeedbackBanner(null), 3200);
    },
    onError: (err) => {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Could not save decision. Please check required fields."
      );
    },
  });

  // Keyboard shortcuts (J/K navigate queue)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!tasks.length || !selectedTask) return;
      const idx = tasks.findIndex((t) => t.id === selectedTask.id);
      if (e.key === "j" || e.key === "J") {
        const next = tasks[Math.min(tasks.length - 1, idx + 1)];
        if (next) hydrateFormFromTask(next);
      } else if (e.key === "k" || e.key === "K") {
        const prev = tasks[Math.max(0, idx - 1)];
        if (prev) hydrateFormFromTask(prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tasks, selectedTask]);

  const activeReasonMeta = reasonCodes.find((r) => r.code === reasonCode);

  const handleMarkCurrentTime = () => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.currentTime)) return;
    setAtMs(Math.round(el.currentTime * 1000));
  };

  const handleJumpToFlaggedTime = () => {
    const el = videoRef.current;
    if (!el || typeof atMs !== "number") return;
    el.currentTime = atMs / 1000;
    el.play().catch(() => {});
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-xl border-b border-surface-container-high">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/profile"
              className="w-12 h-12 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors"
              aria-label="Back to Profile"
            >
              <MaterialIcon name="arrow_back" className="text-2xl" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-on-surface truncate">
                Barakah Moderation Queue
              </h1>
              <p className="text-xs text-on-surface-variant">
                {tasksQuery.data?.total_open ?? 0} open items · J/K to move
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => tasksQuery.refetch()}
            className="min-h-12 px-4 rounded-full bg-surface-container text-on-surface text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <MaterialIcon name="refresh" className="text-lg" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-5 flex flex-col gap-5">
        {/* Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {KIND_FILTERS.map((f) => {
            const active = kindFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setKindFilter(f.key)}
                className={`min-h-12 px-4 rounded-full text-sm font-semibold shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-primary-dark text-on-primary"
                    : "bg-surface-container-lowest border border-surface-container-high text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {feedbackBanner && (
          <div
            role="status"
            className="rounded-2xl bg-primary-fixed/40 text-primary-dark px-4 py-3 text-base font-semibold"
          >
            {feedbackBanner}
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="rounded-2xl bg-error/10 border border-error/25 text-error px-4 py-3 text-base font-medium"
          >
            {errorBanner}
          </div>
        )}

        {tasksQuery.isLoading ? (
          <div className="rounded-2xl bg-surface-container-lowest p-8 text-center text-base text-on-surface-variant">
            Loading moderation queue...
          </div>
        ) : tasksQuery.isError ? (
          <div className="rounded-2xl bg-surface-container-lowest p-8 text-center text-base text-error">
            Could not load review tasks. Make sure your account has staff or
            moderator permissions.
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-2xl bg-surface-container-lowest p-10 text-center flex flex-col items-center gap-3 border border-surface-container-high">
            <div className="w-14 h-14 rounded-full bg-primary-fixed/40 text-primary-dark flex items-center justify-center">
              <MaterialIcon name="check_circle" filled className="text-3xl" />
            </div>
            <h2 className="text-xl font-bold text-on-surface">
              Queue is clear, alhamdulillah
            </h2>
            <p className="text-base text-on-surface-variant max-w-md">
              There are no pending uploads, reports, or appeals waiting for
              review right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Queue List */}
            <aside className="lg:col-span-4 flex flex-col gap-2.5 max-h-[75vh] overflow-y-auto pr-1">
              {tasks.map((task) => {
                const isSelected = selectedTask?.id === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => hydrateFormFromTask(task)}
                    className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? "bg-primary-fixed/25 border-primary-dark shadow-xs"
                        : "bg-surface-container-lowest border-surface-container-high hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-surface-container text-primary-dark">
                        {task.kind.replace("_", " ")}
                      </span>
                      <span className="text-xs font-medium text-on-surface-variant">
                        P{task.priority}
                      </span>
                    </div>
                    <p className="text-base font-semibold text-on-surface line-clamp-2">
                      {task.clip.title || task.clip.caption}
                    </p>
                    <div className="flex items-center justify-between text-xs text-on-surface-variant">
                      <span>@{task.uploader.username}</span>
                      <span>{task.proposed.code || task.clip.format}</span>
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Review Workspace */}
            {selectedTask && (
              <section className="lg:col-span-8 bg-surface-container-lowest rounded-2xl p-5 border border-surface-container-high flex flex-col gap-5">
                {/* Media Preview */}
                <div className="flex flex-col gap-3">
                  {selectedTask.clip.media.length > 0 ? (
                    selectedTask.clip.media[0].media_type === "video" ? (
                      <div className="flex flex-col gap-2">
                        <video
                          key={selectedTask.clip.media[0].preview_url}
                          ref={videoRef}
                          src={selectedTask.clip.media[0].preview_url}
                          controls
                          playsInline
                          className="w-full max-h-96 rounded-xl bg-black object-contain"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleMarkCurrentTime}
                            className="min-h-12 px-4 rounded-full bg-surface-container text-on-surface text-sm font-semibold hover:bg-surface-container-high cursor-pointer"
                          >
                            Mark current time as issue
                          </button>
                          {typeof atMs === "number" && (
                            <button
                              type="button"
                              onClick={handleJumpToFlaggedTime}
                              className="min-h-12 px-4 rounded-full bg-primary-fixed/40 text-primary-dark text-sm font-semibold hover:bg-primary-fixed/60 cursor-pointer"
                            >
                              Jump to {formatMs(atMs)}
                            </button>
                          )}
                          {typeof atMs === "number" && (
                            <button
                              type="button"
                              onClick={() => setAtMs(null)}
                              className="min-h-12 px-3 rounded-full text-sm text-on-surface-variant hover:text-error cursor-pointer"
                            >
                              Clear time
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {selectedTask.clip.media.map((m, idx) => {
                          const isFlagged = mediaIndex === idx;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                setMediaIndex(isFlagged ? null : idx)
                              }
                              className={`relative rounded-xl overflow-hidden border-2 cursor-pointer ${
                                isFlagged
                                  ? "border-error"
                                  : "border-transparent"
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.preview_url}
                                alt={`Upload ${idx + 1}`}
                                className="w-full h-44 object-cover bg-surface-container"
                              />
                              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-xs font-semibold">
                                Image {idx + 1}
                                {isFlagged ? " (Flagged)" : ""}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )
                  ) : (
                    <div className="rounded-xl bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">
                      No media preview available.
                    </div>
                  )}

                  {/* Caption & Uploader Metadata */}
                  <div className="rounded-2xl bg-surface-container-low p-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-bold text-on-surface">
                        @{selectedTask.uploader.username}
                      </span>
                      <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <span className="px-2.5 py-1 rounded-full bg-surface-container text-primary-dark">
                          Trust: {selectedTask.uploader.trust_level}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant">
                          Approved: {selectedTask.uploader.approved_uploads}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant">
                          Active strikes: {selectedTask.uploader.active_strikes}
                        </span>
                      </div>
                    </div>
                    <p className="text-base leading-6 text-on-surface">
                      {selectedTask.clip.caption}
                    </p>
                    {selectedTask.clip.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedTask.clip.topics.map((t) => (
                          <span
                            key={t}
                            className="px-2.5 py-0.5 rounded-full bg-primary-fixed/30 text-primary-dark text-xs font-semibold"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Appeal Message or Community Reports */}
                  {selectedTask.appeal_message && (
                    <div className="rounded-2xl bg-secondary-fixed/35 p-4 flex flex-col gap-1">
                      <span className="text-xs font-bold uppercase text-on-secondary-fixed-variant">
                        Uploader&apos;s appeal note
                      </span>
                      <p className="text-base text-on-surface">
                        {selectedTask.appeal_message}
                      </p>
                    </div>
                  )}

                  {selectedTask.reports.length > 0 && (
                    <div className="rounded-2xl bg-error/8 border border-error/20 p-4 flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase text-error">
                        Community reports ({selectedTask.reports.length})
                      </span>
                      {selectedTask.reports.map((r, i) => (
                        <p key={i} className="text-sm text-on-surface">
                          <strong>{r.category}</strong> (weight {r.weight})
                          {r.note ? ` — ${r.note}` : ""}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* AI Scores (Internal Reviewer Context Only) */}
                  {Object.keys(selectedTask.ai.scores || {}).length > 0 && (
                    <div className="rounded-2xl bg-surface-container-low p-4 flex flex-col gap-2">
                      <span className="text-xs font-bold uppercase text-on-surface-variant">
                        Automated check summary ({selectedTask.ai.model}
                        {selectedTask.ai.escalated ? " · escalated" : ""})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(selectedTask.ai.scores).map(
                          ([k, v]) => {
                            if (v === null || v === 0 || !AI_SCORE_LABELS[k]) {
                              return null;
                            }
                            return (
                              <span
                                key={k}
                                className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface text-xs font-semibold"
                              >
                                {AI_SCORE_LABELS[k]}: {String(v)}
                              </span>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Structured Rejection Form (R-3) */}
                <div className="rounded-2xl border border-surface-container-high p-4 flex flex-col gap-3">
                  <h3 className="text-base font-bold text-on-surface">
                    Decision &amp; Uploader Feedback
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1 text-sm font-semibold text-on-surface-variant">
                      <span>Reason code (required for rejection)</span>
                      <select
                        value={reasonCode}
                        onChange={(e) => setReasonCode(e.target.value)}
                        className="min-h-12 rounded-xl bg-surface-container-low border border-outline-variant/40 px-3 text-base text-on-surface"
                      >
                        <option value="">Select reason...</option>
                        {reasonCodes.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.code} — {r.headline}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-sm font-semibold text-on-surface-variant">
                      <span>Where was it found?</span>
                      <select
                        value={part}
                        onChange={(e) => setPart(e.target.value)}
                        className="min-h-12 rounded-xl bg-surface-container-low border border-outline-variant/40 px-3 text-base text-on-surface"
                      >
                        {PART_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Preset note chips for the selected reason */}
                  {activeReasonMeta && activeReasonMeta.presets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeReasonMeta.presets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setUserNote(preset)}
                          className="min-h-10 px-3 py-1 rounded-full bg-surface-container text-xs font-medium text-on-surface hover:bg-primary-fixed/35 transition-colors cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  )}

                  <label className="flex flex-col gap-1 text-sm font-semibold text-on-surface-variant">
                    <span>Optional note shown to uploader (max 200 chars)</span>
                    <input
                      type="text"
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value.slice(0, 200))}
                      placeholder="Clear, polite guidance for the uploader..."
                      className="min-h-12 rounded-xl bg-surface-container-low border border-outline-variant/40 px-3 text-base text-on-surface"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-sm font-semibold text-on-surface-variant">
                    <span>Internal reviewer note (never shown to uploader)</span>
                    <input
                      type="text"
                      value={reviewerNote}
                      onChange={(e) =>
                        setReviewerNote(e.target.value.slice(0, 500))
                      }
                      placeholder="Optional audit note..."
                      className="min-h-12 rounded-xl bg-surface-container-low border border-outline-variant/40 px-3 text-base text-on-surface"
                    />
                  </label>

                  <label className="inline-flex items-center gap-2.5 min-h-12 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={issueStrike}
                      onChange={(e) => setIssueStrike(e.target.checked)}
                      className="w-5 h-5 accent-primary-dark"
                    />
                    <span className="text-base font-medium text-on-surface">
                      Issue an account strike (only for severe or repeated
                      violations)
                    </span>
                  </label>

                  {/* Live Preview of what the uploader will see */}
                  {activeReasonMeta && (
                    <div className="rounded-xl bg-primary-fixed/20 p-3.5 text-sm flex flex-col gap-1">
                      <span className="text-xs font-bold uppercase text-primary-dark">
                        Uploader preview
                      </span>
                      <p className="font-semibold text-on-surface">
                        {activeReasonMeta.headline}
                      </p>
                      <p className="text-on-surface-variant">
                        {activeReasonMeta.fix}
                      </p>
                      {userNote && (
                        <p className="text-on-surface italic">
                          Note: {userNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-3">
                  {selectedTask.kind === "AUTO_REJECT" ? (
                    <>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate("confirm_rejection")
                        }
                        className="flex-1 min-h-12 px-5 rounded-full bg-error text-on-primary text-base font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        Confirm Rejection
                      </button>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate("overturn_rejection")
                        }
                        className="flex-1 min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Overturn &amp; Approve
                      </button>
                    </>
                  ) : selectedTask.kind === "APPEAL" ? (
                    <>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate("overturn_rejection")
                        }
                        className="flex-1 min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Overturn Appeal &amp; Approve
                      </button>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate("confirm_rejection")
                        }
                        className="flex-1 min-h-12 px-5 rounded-full bg-error text-on-primary text-base font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        Uphold Rejection
                      </button>
                    </>
                  ) : selectedTask.kind === "REPORTED" ? (
                    <>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate("dismiss_report")}
                        className="flex-1 min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Dismiss Report &amp; Keep Live
                      </button>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate("remove")}
                        className="flex-1 min-h-12 px-5 rounded-full bg-error text-on-primary text-base font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        Remove Clip
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate("approve")}
                        className="flex-1 min-h-12 px-5 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Approve &amp; Publish
                      </button>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate("reject")}
                        className="flex-1 min-h-12 px-5 rounded-full bg-error text-on-primary text-base font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
