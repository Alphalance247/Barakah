"use client";

import { useEffect, useState } from "react";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  dismissErrorToast,
  subscribeErrorToasts,
  type ErrorToastItem,
} from "@/lib/errorToast";

/**
 * App-wide calm Error Toast viewport (mounted once in `QueryProvider`).
 * Displays deduplicated error messages cleanly without cluttering forms or layouts.
 */
export function GlobalErrorToast() {
  const [toasts, setToasts] = useState<ErrorToastItem[]>([]);

  useEffect(() => {
    return subscribeErrorToasts(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="assertive"
      aria-atomic="true"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-100 w-[calc(100%-2rem)] max-w-md flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto w-full rounded-2xl bg-surface-container-lowest/95 backdrop-blur-md border border-error/30 shadow-[0_10px_30px_-8px_rgba(27,42,38,0.22)] pl-4 pr-1.5 py-2 flex items-center gap-3 transition-all duration-200"
        >
          <div className="w-9 h-9 rounded-full bg-error/12 text-error flex items-center justify-center shrink-0">
            <MaterialIcon name="error" className="text-xl" />
          </div>
          <p className="flex-1 min-w-0 text-base leading-6 font-medium text-on-surface">
            {toast.message}
          </p>
          <button
            type="button"
            onClick={() => dismissErrorToast(toast.id)}
            aria-label="Dismiss error message"
            className="min-w-12 min-h-12 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
          >
            <MaterialIcon name="close" className="text-xl" />
          </button>
        </div>
      ))}
    </div>
  );
}
