"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { apiRequest } from "@/lib/apiClient";

type ReportCategory =
  | "NOT_ISLAMIC"
  | "MUSIC"
  | "IMMODEST"
  | "INAPPROPRIATE"
  | "HATE_OR_MOCKERY"
  | "EXTREMISM"
  | "SPAM"
  | "OTHER";

const REPORT_CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: "NOT_ISLAMIC", label: "Not related to Islam" },
  { value: "MUSIC", label: "Contains background music / instruments" },
  { value: "IMMODEST", label: "Immodest visuals" },
  { value: "INAPPROPRIATE", label: "Explicit, violent, or offensive" },
  { value: "HATE_OR_MOCKERY", label: "Hate speech or mockery of faith" },
  { value: "EXTREMISM", label: "Extremism or violence promotion" },
  { value: "SPAM", label: "Spam, scam, or misleading link" },
  { value: "OTHER", label: "Other guideline concern" },
];

interface ReportClipSheetProps {
  clipId: string;
  clipTitle: string;
  onClose: () => void;
  onReported: (message: string) => void;
}

export function ReportClipSheet({
  clipId,
  clipTitle,
  onClose,
  onReported,
}: ReportClipSheetProps) {
  const [category, setCategory] = useState<ReportCategory>("NOT_ISLAMIC");
  const [note, setNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reportMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ status: string; message: string }>(
        `/interactions/clips/${clipId}/report`,
        {
          method: "POST",
          data: {
            category,
            note: note.trim(),
          },
        }
      ),
    onSuccess: (res) => {
      onReported(
        res.message || "JazakAllahu khayran. Our team will review this clip."
      );
      onClose();
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not send your report right now. Please try again."
      );
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Report clip"
    >
      <div className="w-full max-w-md bg-surface-container-lowest text-on-surface rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[88dvh] overflow-y-auto flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-on-surface">Report clip</h2>
            <p className="text-sm text-on-surface-variant truncate">
              {clipTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report sheet"
            className="w-12 h-12 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer shrink-0"
          >
            <MaterialIcon name="close" className="text-2xl" />
          </button>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-on-surface-variant mb-1">
            What is the issue?
          </legend>
          {REPORT_CATEGORIES.map((item) => {
            const active = category === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={`w-full min-h-12 px-4 py-2.5 rounded-2xl border text-left text-base font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? "bg-primary-fixed/30 border-primary-dark text-primary-dark"
                    : "bg-surface-container-low border-transparent text-on-surface hover:bg-surface-container"
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <MaterialIcon
                    name="check_circle"
                    filled
                    className="text-xl text-primary-dark shrink-0"
                  />
                )}
              </button>
            );
          })}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="clip-report-note"
            className="text-sm font-semibold text-on-surface-variant"
          >
            Additional details (optional)
          </label>
          <textarea
            id="clip-report-note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 300))}
            rows={2}
            placeholder="Share a timestamp or brief context if helpful..."
            className="w-full rounded-xl bg-surface-container-low border border-outline-variant/40 p-3 text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-dark/30"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="text-sm text-error font-medium">
            {errorMsg}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-12 rounded-full bg-surface-container text-on-surface text-base font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={reportMutation.isPending}
            onClick={() => reportMutation.mutate()}
            className="flex-1 min-h-12 rounded-full bg-primary-dark text-on-primary text-base font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
          >
            {reportMutation.isPending ? "Sending..." : "Submit Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
