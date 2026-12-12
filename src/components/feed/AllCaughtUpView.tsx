"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { apiRequest, isUserAuthenticated } from "@/lib/apiClient";

interface AllCaughtUpViewProps {
  watchedCount?: number;
  resetTimeLabel?: string;
  canExtend?: boolean;
  onWatchMore?: () => Promise<void> | void;
}

export function AllCaughtUpView({
  watchedCount = 20,
  resetTimeLabel = "Resets daily at Fajr",
  canExtend = true,
  onWatchMore,
}: AllCaughtUpViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [extendingText, setExtendingText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleExtend = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setExtendingText("Unlocking 10 more clips...");
    try {
      if (onWatchMore) {
        await onWatchMore();
        setExtendingText(null);
      } else {
        // Standalone `/caught-up` fallback: extend backend session & navigate back to `/feed`
        if (isUserAuthenticated()) {
          await apiRequest("/feed/extend", {
            method: "POST",
            params: { extra_clips: 10 },
          });
        }
        await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
        queryClient.invalidateQueries({ queryKey: ["my-profile"] });
        router.push("/feed");
      }
    } catch {
      setExtendingText("Could not unlock right now — tap to retry");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col w-full px-4 pb-8 pt-2">
      {/* Subtle Ornamental Ambient Card */}
      <div className="relative w-full rounded-2xl bg-surface-container-lowest shadow-xs overflow-hidden flex flex-col items-center text-center p-6">
        {/* Decorative Ambient Arabesque Watermark (Inline Lightweight SVG) */}
        <div className="absolute inset-0 pointer-events-none opacity-20 flex items-center justify-center">
          <svg
            className="w-full h-full text-primary-dark"
            fill="none"
            viewBox="0 0 400 400"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle
              cx="200"
              cy="200"
              r="140"
              stroke="currentColor"
              strokeDasharray="4 6"
              strokeWidth="1.5"
            />
            <circle
              cx="200"
              cy="200"
              r="90"
              stroke="currentColor"
              strokeWidth="1"
            />
            <polygon
              points="200,70 238,162 330,200 238,238 200,330 162,238 70,200 162,162"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <polygon
              points="200,105 225,175 295,200 225,225 200,295 175,225 105,200 175,175"
              stroke="currentColor"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle
              cx="200"
              cy="200"
              r="180"
              stroke="currentColor"
              strokeOpacity="0.6"
              strokeWidth="0.75"
            />
          </svg>
        </div>

        {/* Radiant Lantern & Open Book Visual Anchor */}
        <div className="relative my-4 flex items-center justify-center">
          <div className="absolute w-36 h-36 rounded-full bg-secondary-fixed/40 blur-xl" />
          <div className="absolute w-24 h-24 rounded-full bg-primary-fixed/50 blur-md" />
          <div className="relative z-10 w-24 h-24 rounded-full bg-surface-container-low flex flex-col items-center justify-center shadow-md">
            <div className="relative flex items-center justify-center">
              <MaterialIcon
                name="wb_twilight"
                className="text-secondary text-4xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
              />
              <MaterialIcon
                name="menu_book"
                className="text-primary-dark text-[28px] absolute -bottom-1"
                style={{ fontVariationSettings: "'FILL' 1" }}
              />
            </div>
          </div>
          <MaterialIcon
            name="arrow_back_ios_new"
            className="absolute -top-1 -right-2 text-secondary text-lg"
          />
          <MaterialIcon
            name="auto_awesome"
            className="absolute bottom-1 -left-2 text-primary-fixed-dim text-base"
          />
        </div>

        {/* Main Completion Headline */}
        <h2 className="relative z-10 text-[26px] leading-8.5 text-on-surface font-bold tracking-[-0.01em] max-w-xs mt-1">
          You&apos;re all caught up, alhamdulillah.
        </h2>

        {/* Arabic Quranic Ayah */}
        <div className="relative z-10 my-2.5 px-4 py-1.5 rounded-full bg-surface-container inline-flex items-center gap-1.5">
          <span
            className="font-arabic text-lg leading-7 text-primary-dark font-bold tracking-wide"
            dir="rtl"
            lang="ar"
          >
            وَقُل رَّبِّ زِدْنِي عِلْمًا
          </span>
        </div>
        <p className="relative z-10 text-sm leading-5 text-on-surface-variant italic mb-2.5">
          “And say, ‘My Lord, increase me in knowledge.’” (Surah Taha 20:114)
        </p>

        {/* Thoughtful Subtext */}
        <p className="relative z-10 text-base leading-6 text-on-surface-variant max-w-sm px-1 mb-4">
          You&apos;ve watched {watchedCount} beneficial clips today. Rest your
          eyes, implement what you&apos;ve learned, or revisit what you saved.
        </p>

        {/* Mindful Consumption Summary Pill */}
        <div className="relative z-10 w-full max-w-xs bg-surface-container-high/80 rounded-xl px-4 py-2.5 flex items-center justify-center gap-1.5 mb-6">
          <MaterialIcon
            name="spa"
            className="text-primary-dark text-lg"
            style={{ fontVariationSettings: "'FILL' 1" }}
          />
          <span className="text-sm leading-5 text-primary-dark font-medium text-center">
            {resetTimeLabel} • 0 doomscrolling
          </span>
        </div>

        {/* Primary & Secondary Intentional Actions */}
        <div className="relative z-10 w-full flex flex-col gap-2.5 max-w-xs">
          {/* Primary Action: Saved Clips */}
          <Link
            className="w-full min-h-12 h-12 rounded-full bg-primary-container text-on-primary flex items-center justify-center gap-2 text-base leading-6 font-semibold shadow-xs hover:opacity-95 active:scale-[0.98] transition-all"
            href="/saved"
          >
            <MaterialIcon
              name="bookmark"
              className="text-xl"
              style={{ fontVariationSettings: "'FILL' 1" }}
            />
            <span>Open saved clips</span>
          </Link>

          {/* Secondary Action: Explore Library */}
          <Link
            className="w-full min-h-12 h-12 rounded-full bg-surface-container-low text-primary-dark flex items-center justify-center gap-2 text-base leading-6 font-semibold hover:bg-surface-container transition-all"
            href="/library"
          >
            <MaterialIcon name="explore" className="text-xl" />
            <span>Browse library by topic</span>
          </Link>

          {/* Intentional +10 Clips Extension Button (strictly capped at +20/day for signed-in users) */}
          {canExtend ? (
            <button
              onClick={handleExtend}
              disabled={isSubmitting}
              className="mt-1 w-full min-h-12 h-12 rounded-full border border-outline-variant/70 bg-surface-container-lowest text-on-surface-variant hover:text-primary-dark hover:border-primary-dark/40 hover:bg-surface-container-low flex items-center justify-center gap-1.5 text-base leading-6 font-semibold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
              type="button"
            >
              <MaterialIcon
                name="add"
                className="text-lg text-primary-dark"
              />
              <span>{extendingText ?? "Watch 10 more clips today"}</span>
            </button>
          ) : (
            <p className="mt-1 text-sm leading-5 text-on-surface-variant px-2">
              {isUserAuthenticated()
                ? "Daily extension limit reached — your mindful feed refreshes at Fajr."
                : "Sign in to customize your daily mindful limit and save reflections."}
            </p>
          )}
        </div>
      </div>

      {/* Introspective Prompt Card (Moment of Delight & Dhikr) */}
      <div className="mt-4 w-full rounded-2xl bg-surface-container p-4 flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center shrink-0 text-primary-dark">
          <MaterialIcon name="psychology_alt" className="text-[22px]" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-xs leading-4 text-secondary font-semibold uppercase tracking-wider block">
            Contemplation Prompt
          </span>
          <p className="text-base leading-6 text-on-surface font-medium mt-0.5">
            Which teaching resonated most with you during this session? Write a
            short reflection or make a quiet du&apos;a before continuing your
            day.
          </p>
        </div>
      </div>
    </div>
  );
}
