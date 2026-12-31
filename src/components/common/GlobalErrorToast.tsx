"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  dismissErrorToast,
  subscribeErrorToasts,
  type ErrorToastItem,
} from "@/lib/errorToast";

/**
 * App-wide compact mobile-first toast viewport (mounted once in `QueryProvider`).
 * Renders sleek, small floating pills (error / success / info) with an optional
 * compact action button (e.g. tiny "Sign in" button on auth prompts).
 */
export function GlobalErrorToast() {
  const [toasts, setToasts] = useState<ErrorToastItem[]>([]);

  useEffect(() => {
    return subscribeErrorToasts(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-100 w-[calc(100%-1.5rem)] max-w-sm flex flex-col items-center gap-1.5 pointer-events-none"
    >
      {toasts.map((toast) => {
        const iconName =
          toast.variant === "success"
            ? "check_circle"
            : toast.variant === "info"
              ? "spa"
              : "error";
        const iconColor =
          toast.variant === "success"
            ? "text-[#5CC49A]"
            : toast.variant === "info"
              ? "text-[#E2BE62]"
              : "text-[#F2877F]";
        const borderColor =
          toast.variant === "success"
            ? "border-[#4FB596]/35"
            : toast.variant === "info"
              ? "border-[#E2BE62]/30"
              : "border-[#F2877F]/30";

        return (
          <div
            key={toast.id}
            role={toast.variant === "error" ? "alert" : "status"}
            className={`pointer-events-auto max-w-full rounded-full bg-[#14211C]/94 text-[#EAF2EE] backdrop-blur-md border ${borderColor} shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] pl-3 pr-1.5 py-1.5 flex items-center gap-2 transition-all duration-200`}
          >
            <MaterialIcon
              name={iconName}
              filled={toast.variant === "success"}
              className={`text-[17px] shrink-0 ${iconColor}`}
            />
            <p className="min-w-0 text-xs sm:text-[13px] leading-4.5 font-medium text-[#EAF2EE] line-clamp-2">
              {toast.message}
            </p>
            {toast.action?.href && (
              <Link
                href={toast.action.href}
                onClick={() => dismissErrorToast(toast.id)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#0F5C4D] hover:bg-[#167360] text-white text-[11px] leading-3.5 font-semibold whitespace-nowrap transition-colors"
              >
                {toast.action.label}
              </Link>
            )}
            <button
              type="button"
              onClick={() => dismissErrorToast(toast.id)}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#9DB0A8] hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <MaterialIcon name="close" className="text-[15px]" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
