"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { apiRequest } from "@/lib/apiClient";
import type { RejectionFeedback } from "./types";

interface RejectionFeedbackSheetProps {
  submissionId: string;
  submissionTitle: string;
  isImagePost?: boolean;
  rejection: RejectionFeedback;
  onAppealSubmitted?: () => void;
  onClose?: () => void;
}

/**
 * R-3 Actionable Rejection Feedback Card:
 * - Calm, plain-language explanation (never raw AI scores or technical jargon)
 * - Exact location (`part_label`, `at_label` with video seek preview, or photo index)
 * - Reviewer note, concrete fix guidance, and `/guidelines#<code-lower>` link
 * - Strike notice when issued, plus one-time "Request a second review" appeal form
 */
export function RejectionFeedbackSheet({
  submissionId,
  submissionTitle,
  isImagePost = false,
  rejection,
  onAppealSubmitted,
  onClose,
}: RejectionFeedbackSheetProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);

  const [showPreview, setShowPreview] = useState(false);
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [appealMessage, setAppealMessage] = useState("");
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);
  const [appealError, setAppealError] = useState<string | null>(null);

  const appealMutation = useMutation({
    mutationFn: async () => {
      return apiRequest<{ status: string; message: string }>(
        `/content/submissions/${submissionId}/appeal`,
        {
          method: "POST",
          data: { message: appealMessage.trim() },
        }
      );
    },
    onSuccess: (res) => {
      setAppealError(null);
      setAppealSuccess(
        res.message ||
          "Your request for a second review has been sent to another reviewer."
      );
      setShowAppealForm(false);
      queryClient.invalidateQueries({ queryKey: ["submission-status", submissionId] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      onAppealSubmitted?.();
    },
    onError: (err) => {
      setAppealError(
        err instanceof Error
          ? err.message
          : "Could not send your appeal right now. Please try again."
      );
    },
  });

  const handleWatchAtTimestamp = () => {
    setShowPreview(true);
    const seekSec =
      typeof rejection.at_ms === "number" && rejection.at_ms > 0
        ? rejection.at_ms / 1000
        : 0;
    window.setTimeout(() => {
      const el = videoRef.current;
      if (!el) return;
      if (seekSec > 0) {
        try {
          el.currentTime = seekSec;
        } catch {
          // Wait for loadedmetadata below
        }
      }
      el.play().catch(() => {});
    }, 80);
  };

  const isProvisional = !rejection.final;
  const whereFound = [rejection.part_label, rejection.at_label]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_-4px_rgba(27,42,38,0.08)] border border-surface-container-high flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
              isProvisional
                ? "bg-secondary-fixed/50 text-secondary"
                : "bg-error/12 text-error"
            }`}
          >
            <MaterialIcon
              name={isProvisional ? "pending_actions" : "warning"}
              className="text-2xl"
            />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-container text-on-surface-variant mb-1.5">
              {isProvisional
                ? "Under quick check by our team"
                : "Not approved"}
            </span>
            <h2 className="text-lg leading-6 font-bold text-on-surface">
              {rejection.headline}
            </h2>
            {submissionTitle && (
              <p className="text-sm text-on-surface-variant mt-1 truncate">
                {submissionTitle}
              </p>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="w-12 h-12 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
          >
            <MaterialIcon name="close" className="text-2xl" />
          </button>
        )}
      </div>

      {/* Provisional R-1 reassurance banner */}
      {isProvisional && (
        <div className="rounded-2xl bg-surface-container-low p-4 text-base leading-6 text-on-surface-variant">
          Our automated check spotted a possible problem and kept this upload
          private. A human reviewer is checking it now to confirm. You will not
          receive any strike while it is being checked.
        </div>
      )}

      {/* Where it was found + timestamp preview */}
      {(whereFound || rejection.preview_url) && (
        <div className="rounded-2xl bg-surface-container-low p-4 flex flex-col gap-3">
          {whereFound && (
            <div className="flex items-center gap-2 text-base font-medium text-on-surface">
              <MaterialIcon
                name="schedule"
                className="text-xl text-primary-dark shrink-0"
              />
              <span>Where it was found: {whereFound}</span>
            </div>
          )}

          {rejection.preview_url && !isImagePost && (
            <div className="flex flex-col gap-3">
              {!showPreview ? (
                <button
                  type="button"
                  onClick={handleWatchAtTimestamp}
                  className="min-h-12 px-4 py-2.5 rounded-full bg-surface-container-lowest border border-outline-variant/40 text-primary-dark text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-surface-container transition-colors cursor-pointer self-start"
                >
                  <MaterialIcon name="play_arrow" className="text-xl" />
                  <span>
                    {rejection.at_label
                      ? `Watch ${rejection.at_label.toLowerCase()}`
                      : "Preview your video"}
                  </span>
                </button>
              ) : (
                <video
                  ref={videoRef}
                  src={rejection.preview_url}
                  controls
                  playsInline
                  onLoadedMetadata={(e) => {
                    if (
                      typeof rejection.at_ms === "number" &&
                      rejection.at_ms > 0
                    ) {
                      e.currentTarget.currentTime = rejection.at_ms / 1000;
                    }
                  }}
                  className="w-full max-h-72 rounded-xl bg-black object-contain"
                />
              )}
            </div>
          )}

          {rejection.preview_url && isImagePost && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={rejection.preview_url}
              alt="Flagged upload preview"
              className="w-full max-h-60 rounded-xl object-contain bg-surface-container"
            />
          )}
        </div>
      )}

      {/* Optional reviewer note */}
      {rejection.note && (
        <div className="rounded-2xl bg-surface-container-low p-4 flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Reviewer note
          </span>
          <p className="text-base leading-6 text-on-surface">
            {rejection.note}
          </p>
        </div>
      )}

      {/* How to fix it + guidelines link */}
      <div className="rounded-2xl bg-primary-fixed/25 p-4 flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-primary-dark">
          How to fix this
        </span>
        <p className="text-base leading-6 text-on-surface">{rejection.fix}</p>
        <Link
          href={rejection.guideline_url || "/guidelines"}
          className="inline-flex items-center gap-1 text-base font-semibold text-primary-dark hover:underline mt-1 min-h-12"
        >
          <span>Read this community guideline</span>
          <MaterialIcon name="arrow_forward" className="text-lg" />
        </Link>
      </div>

      {/* Strike notice if one was issued */}
      {rejection.strike && (
        <div className="rounded-2xl bg-error/8 border border-error/20 p-4 flex items-start gap-3">
          <MaterialIcon
            name="warning"
            className="text-xl text-error shrink-0 mt-0.5"
          />
          <p className="text-base leading-6 text-on-surface">
            {rejection.strike.notice}
          </p>
        </div>
      )}

      {/* Appeal confirmation */}
      {appealSuccess && (
        <div
          role="status"
          className="rounded-2xl bg-tertiary-fixed/40 p-4 text-base leading-6 text-on-surface font-medium"
        >
          {appealSuccess}
        </div>
      )}

      {rejection.appeal_status === "OPEN" && !appealSuccess && (
        <div className="rounded-2xl bg-surface-container-low p-4 text-base leading-6 text-on-surface-variant">
          Your request for a second review is already in the queue for a
          different reviewer.
        </div>
      )}

      {/* Inline Appeal Form */}
      {showAppealForm && (
        <div className="rounded-2xl bg-surface-container-low p-4 flex flex-col gap-3">
          <label
            htmlFor={`appeal-note-${submissionId}`}
            className="text-base font-semibold text-on-surface"
          >
            Tell the second reviewer why this should be approved (optional)
          </label>
          <textarea
            id={`appeal-note-${submissionId}`}
            value={appealMessage}
            onChange={(e) => setAppealMessage(e.target.value.slice(0, 300))}
            rows={3}
            placeholder="For example: The sound in the background is only a human voice without instruments..."
            className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 p-3 text-base leading-6 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-dark/30"
          />
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Reviewed by a different team member</span>
            <span>{appealMessage.length}/300</span>
          </div>
          {appealError && (
            <p role="alert" className="text-sm text-error font-medium">
              {appealError}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={appealMutation.isPending}
              onClick={() => appealMutation.mutate()}
              className="min-h-12 px-5 py-2.5 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
            >
              {appealMutation.isPending
                ? "Sending..."
                : "Submit second review request"}
            </button>
            <button
              type="button"
              onClick={() => setShowAppealForm(false)}
              className="min-h-12 px-5 py-2.5 rounded-full bg-surface-container text-on-surface-variant text-base font-medium hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            onClose?.();
            router.push("/submit");
          }}
          className="flex-1 min-h-12 px-5 py-3 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <MaterialIcon name="add_photo_alternate" className="text-xl" />
          <span>Upload a corrected version</span>
        </button>

        {rejection.can_appeal && !showAppealForm && !appealSuccess && (
          <button
            type="button"
            onClick={() => setShowAppealForm(true)}
            className="flex-1 min-h-12 px-5 py-3 rounded-full bg-surface-container-low border border-outline-variant/40 text-on-surface text-base font-semibold hover:bg-surface-container transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <MaterialIcon name="refresh" className="text-xl" />
            <span>Request a second review</span>
          </button>
        )}
      </div>
    </div>
  );
}
