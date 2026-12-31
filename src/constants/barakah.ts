export const BARAKAH_COUNTRIES = [
  "Nigeria",
  "United Kingdom",
  "United States",
  "Saudi Arabia",
  "United Arab Emirates",
  "Malaysia",
  "Indonesia",
  "Egypt",
  "Pakistan",
  "Turkey",
  "Canada",
  "Australia",
  "South Africa",
  "Qatar",
  "Morocco",
  "Jordan",
  "Germany",
  "France",
  "Other",
] as const;

export const BARAKAH_AGE_GROUPS = [
  "Under 18",
  "18–24",
  "25–34",
  "35–49",
  "50+",
  "Prefer not to say",
] as const;

export const BARAKAH_GENDERS = [
  { id: "brother", label: "Brother" },
  { id: "sister", label: "Sister" },
  { id: "unspecified", label: "Prefer not to say" },
] as const;

export const SESSION_CLIP_LIMIT = 30;
export const DAILY_WATCH_LIMIT_OPTIONS = [30, 50, 75] as const;
export type DailyWatchLimitOption = (typeof DAILY_WATCH_LIMIT_OPTIONS)[number];
export const MIN_ONBOARDING_TOPICS = 3;
/** Every video uploaded or played in Barakah is capped at 3 minutes (180 seconds) and auto-trimmed if longer */
export const MAX_CLIP_DURATION_SECONDS = 180;

/**
 * Single source of truth for the in-player video watermark and end-of-clip branding bumper.
 * Update name, tagline, and logoSrc here once the Verinoor rebrand & final logo are ready —
 * every video across the app updates immediately without re-encoding stored S3 masters.
 */
export const BRAND_WATERMARK = {
  name: "Verinoor",
  tagline: "Scroll with benefit",
  logoSrc: "/images/verinoor-mark.png",
  outroDurationMs: 1800,
} as const;
