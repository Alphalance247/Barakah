"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { apiRequest } from "@/lib/apiClient";
import { RejectionFeedbackSheet } from "./RejectionFeedbackSheet";
import type { ProgressStep, SubmissionStatusResponse } from "./types";

interface VerificationProgressViewProps {
  submissionId: string;
  initialTitle?: string;
  onUploadAnother?: () => void;
  onClose?: () => void;
}

const TERMINAL_STATUSES = new Set([
  "APPROVED",
  "AUTO_REJECTED",
  "NEEDS_REVIEW",
  "HIDDEN_PENDING_REVIEW",
  "REJECTED",
  "REMOVED",
  "DRAFT",
]);

function getStepIcon(step: ProgressStep): {
  name: string;
  className: string;
  spin?: boolean;
} {
  if (step.state === "done") {
    return { name: "check_circle", className: "text-primary-dark" };
  }
  if (step.state === "active") {
    return {
      name: "progress_activity",
      className: "text-primary-dark",
      spin: true,
    };
  }
  if (step.state === "error") {
    return { name: "error", className: "text-error" };
  }
  return { name: "schedule", className: "text-outline" };
}

/**
 * R-2 Live Step-by-Step Verification Progress Screen:
 * - Polls `GET /api/v1/content/submissions/{id}` every 3s (10s after 60s, stops after 3 mins)
 * - Shows real server-driven steps, never a fake timed progress bar
 * - Handles all end states calmly: Approved, Under Human Review, Possible Problem / Rejected (R-3), Technical Error
 */
export function VerificationProgressView({
  submissionId,
  initialTitle = "Your upload",
  onUploadAnother,
  onClose,
}: VerificationProgressViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const { data, isLoading, isError, refetch } =
    useQuery<SubmissionStatusResponse>({
      queryKey: ["submission-status", submissionId],
      queryFn: () =>
        apiRequest<SubmissionStatusResponse>(
          `/content/submissions/${submissionId}`,
          { method: "GET" }
        ),
      refetchInterval: (query) => {
        const current = query.state.data;
        if (current && TERMINAL_STATUSES.has(current.status)) {
          return false;
        }
        if (elapsedSeconds >= 180) {
          return false;
        }
        return elapsedSeconds >= 60 ? 10000 : 3000;
      },
    });

  const isTerminal = Boolean(data && TERMINAL_STATUSES.has(data.status));

  useEffect(() => {
    if (isTerminal) {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      if (data?.status === "APPROVED") {
        queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      }
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => (prev < 185 ? prev + 1 : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isTerminal, data?.status, queryClient]);

  const title = data?.title || initialTitle;
  const status = data?.status || "PROCESSING";
  const timedOutWaiting = !isTerminal && elapsedSeconds >= 180;

  // Approved end state
  if (status === "APPROVED") {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-6 shadow-[0_6px_24px_-4px_rgba(27,42,38,0.08)] border border-surface-container-high flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
          <MaterialIcon name="check_circle" filled className="text-4xl" />
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-xl font-bold text-on-surface">
            Your upload is live, alhamdulillah
          </h2>
          <p className="text-base leading-6 text-on-surface-variant max-w-md">
            &ldquo;{title}&rdquo; passed our checks and is now available on
            Verinoor.
          </p>
        </div>
        <div className="w-full flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              onClose?.();
              router.push(data?.public_url || "/feed");
            }}
            className="flex-1 min-h-12 px-5 py-3 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            View in Feed
          </button>
          {onUploadAnother ? (
            <button
              type="button"
              onClick={onUploadAnother}
              className="flex-1 min-h-12 px-5 py-3 rounded-full bg-surface-container text-on-surface text-base font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Upload Another
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                router.push("/profile");
              }}
              className="flex-1 min-h-12 px-5 py-3 rounded-full bg-surface-container text-on-surface text-base font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Go to Profile
            </button>
          )}
        </div>
      </div>
    );
  }

  // Rejection or Provisional Auto-Rejection (R-3)
  if (
    (status === "AUTO_REJECTED" ||
      status === "REJECTED" ||
      status === "REMOVED" ||
      status === "DRAFT") &&
    data?.rejection
  ) {
    return (
      <RejectionFeedbackSheet
        submissionId={submissionId}
        submissionTitle={title}
        isImagePost={data.is_image_post}
        rejection={data.rejection}
        onAppealSubmitted={() => refetch()}
        onClose={onClose}
      />
    );
  }

  // Needs human review end state
  if (status === "NEEDS_REVIEW" || status === "HIDDEN_PENDING_REVIEW") {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-6 shadow-[0_6px_24px_-4px_rgba(27,42,38,0.08)] border border-surface-container-high flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-full bg-primary-fixed/40 text-primary-dark flex items-center justify-center shrink-0">
            <MaterialIcon name="verified_user" filled className="text-2xl" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-on-surface">
              With our review team
            </h2>
            <p className="text-base leading-6 text-on-surface-variant mt-1">
              Our automated checks finished and sent &ldquo;{title}&rdquo; to a
              human reviewer for a quick look before publishing. This usually
              takes a few hours.
            </p>
          </div>
        </div>
        <div className="rounded-2xl bg-surface-container-low p-4 text-base leading-6 text-on-surface-variant">
          Your upload stays private while it is reviewed. You can check its
          status anytime under <strong>My Submissions</strong> in your profile.
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose?.();
              router.push("/profile");
            }}
            className="flex-1 min-h-12 px-5 py-3 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Go to My Submissions
          </button>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              router.push("/feed");
            }}
            className="flex-1 min-h-12 px-5 py-3 rounded-full bg-surface-container text-on-surface text-base font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            Continue to Feed
          </button>
        </div>
      </div>
    );
  }

  // Active PROCESSING state (R-2 live step list)
  const steps = data?.steps ?? [
    {
      key: "uploading",
      label: "Upload received",
      description: "Saved safely in private storage",
      state: "done" as const,
      median_seconds: 2,
    },
    {
      key: "file_check",
      label: "Checking file format and length",
      description: "Removing private camera metadata and checking video length",
      state: "active" as const,
      median_seconds: 5,
    },
    {
      key: "safety_check",
      label: "Checking safety",
      description: "Verifying against known disallowed files",
      state: "pending" as const,
      median_seconds: 3,
    },
    {
      key: "content_review",
      label: "Checking Verinoor guidelines",
      description: "Reviewing visuals, audio, and caption for Islamic content",
      state: "pending" as const,
      median_seconds: 15,
    },
    {
      key: "finalising",
      label: "Finalising",
      description: "Preparing to publish your reflection",
      state: "pending" as const,
      median_seconds: 3,
    },
  ];

  const timeHint = timedOutWaiting
    ? "This is still checking in the background. You can leave this screen safely and check My Submissions later."
    : elapsedSeconds >= 60
      ? "Taking a little longer than usual — you can leave this page and we will keep checking in the background."
      : data?.eta_seconds
        ? `Usually takes about ${Math.max(5, data.eta_seconds)} seconds.`
        : "Usually takes less than a minute.";

  return (
    <div
      className="bg-surface-container-lowest rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_-4px_rgba(27,42,38,0.08)] border border-surface-container-high flex flex-col gap-5"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-fixed/40 text-primary-dark text-xs font-semibold mb-2">
            <MaterialIcon name="verified_user" className="text-sm" />
            <span>Private check in progress</span>
          </span>
          <h2 className="text-xl font-bold text-on-surface">
            Checking your upload
          </h2>
          <p className="text-base leading-6 text-on-surface-variant mt-1">
            {timeHint}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close progress view"
            className="w-12 h-12 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
          >
            <MaterialIcon name="close" className="text-2xl" />
          </button>
        )}
      </div>

      {/* Live Step-by-Step Checklist */}
      <ol className="flex flex-col gap-3">
        {steps.map((s) => {
          const icon = getStepIcon(s);
          return (
            <li
              key={s.key}
              className={`rounded-2xl p-3.5 flex items-start gap-3 transition-colors ${
                s.state === "active"
                  ? "bg-primary-fixed/25 border border-primary-dark/20"
                  : "bg-surface-container-low"
              }`}
            >
              <div className="w-7 h-7 flex items-center justify-center shrink-0 mt-0.5">
                <MaterialIcon
                  name={icon.name}
                  filled={s.state === "done"}
                  className={`text-2xl ${icon.className} ${
                    icon.spin ? "animate-spin" : ""
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-base font-semibold leading-5 ${
                    s.state === "pending"
                      ? "text-on-surface-variant"
                      : "text-on-surface"
                  }`}
                >
                  {s.label}
                </p>
                <p className="text-sm leading-5 text-on-surface-variant mt-0.5">
                  {s.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {isError && (
        <div
          role="alert"
          className="rounded-xl bg-error/10 p-3.5 text-sm text-error flex items-center justify-between gap-3"
        >
          <span>Connection hiccup while checking status.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-10 px-4 rounded-full bg-error text-on-primary text-sm font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Safe to leave footer */}
      <div className="flex flex-col sm:flex-row gap-3 pt-1">
        {timedOutWaiting && (
          <button
            type="button"
            onClick={() => {
              setElapsedSeconds(0);
              refetch();
            }}
            className="flex-1 min-h-12 px-5 py-3 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Check Again
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onClose?.();
            router.push("/profile");
          }}
          className="flex-1 min-h-12 px-5 py-3 rounded-full bg-surface-container text-on-surface text-base font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
        >
          {isLoading ? "Loading..." : "Leave & Check in My Submissions"}
        </button>
      </div>
    </div>
  );
}
