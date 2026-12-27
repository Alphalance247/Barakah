import type { QueryClient } from "@tanstack/react-query";

function normalizeCreatorSlug(value?: string | null): string {
  return (value || "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function clipMatchesCreator(
  clip: { scholar_slug?: string; scholar?: string },
  targetSlug: string
): boolean {
  const normalizedTarget = normalizeCreatorSlug(targetSlug);
  if (!normalizedTarget) return false;
  const directSlug = (clip.scholar_slug || "").trim().toLowerCase();
  if (directSlug && (directSlug === targetSlug.toLowerCase() || normalizeCreatorSlug(directSlug) === normalizedTarget)) {
    return true;
  }
  return normalizeCreatorSlug(clip.scholar) === normalizedTarget;
}

/**
 * Synchronously updates `is_following` for EVERY clip by `creatorSlug` across all
 * active TanStack Query caches (`home-feed`, `library-watch`, `saved-watch`,
 * `creator-watch`, and `public-creator`) so scrolling to another clip by the same
 * creator reflects the new Follow / Following state immediately.
 */
export function syncCreatorFollowInCaches(
  queryClient: QueryClient,
  creatorSlug: string,
  isFollowing: boolean
): void {
  const cleanSlug = (creatorSlug || "").trim();
  if (!cleanSlug) return;

  // 1. Patch infinite home-feed pages (Explore & Following tabs)
  queryClient.setQueriesData<unknown>(
    { queryKey: ["home-feed"] },
    (oldData: unknown) => {
      if (!oldData || typeof oldData !== "object") return oldData;
      const infinite = oldData as {
        pages?: Array<{
          clips?: Array<{
            scholar_slug?: string;
            scholar?: string;
            is_following?: boolean;
          }>;
        }>;
      };
      if (!Array.isArray(infinite.pages)) return oldData;

      let changed = false;
      const nextPages = infinite.pages.map((page) => {
        if (!Array.isArray(page.clips)) return page;
        let pageChanged = false;
        const nextClips = page.clips.map((clip) => {
          if (
            clipMatchesCreator(clip, cleanSlug) &&
            Boolean(clip.is_following) !== isFollowing
          ) {
            pageChanged = true;
            return { ...clip, is_following: isFollowing };
          }
          return clip;
        });
        if (!pageChanged) return page;
        changed = true;
        return { ...page, clips: nextClips };
      });

      return changed ? { ...infinite, pages: nextPages } : oldData;
    }
  );

  // 2. Patch single-page watch queues (Library Watch, Saved Watch, Creator Watch)
  for (const queueKey of [
    ["library-watch"],
    ["saved-watch"],
    ["creator-watch"],
  ] as const) {
    queryClient.setQueriesData<unknown>({ queryKey: queueKey }, (oldData: unknown) => {
      if (!oldData || typeof oldData !== "object") return oldData;
      const queue = oldData as {
        clips?: Array<{
          scholar_slug?: string;
          scholar?: string;
          is_following?: boolean;
        }>;
      };
      if (!Array.isArray(queue.clips)) return oldData;

      let changed = false;
      const nextClips = queue.clips.map((clip) => {
        if (
          clipMatchesCreator(clip, cleanSlug) &&
          Boolean(clip.is_following) !== isFollowing
        ) {
          changed = true;
          return { ...clip, is_following: isFollowing };
        }
        return clip;
      });
      return changed ? { ...queue, clips: nextClips } : oldData;
    });
  }

  // 3. Patch public creator profile cache if loaded (supports both single and infinite pages)
  queryClient.setQueriesData<unknown>(
    { queryKey: ["public-creator", cleanSlug] },
    (oldData: unknown) => {
      if (!oldData || typeof oldData !== "object") return oldData;
      const maybeInfinite = oldData as {
        pages?: Array<{ is_following?: boolean }>;
        is_following?: boolean;
      };
      if (Array.isArray(maybeInfinite.pages)) {
        let changed = false;
        const nextPages = maybeInfinite.pages.map((page) => {
          if (Boolean(page.is_following) === isFollowing) return page;
          changed = true;
          return { ...page, is_following: isFollowing };
        });
        return changed ? { ...maybeInfinite, pages: nextPages } : oldData;
      }
      if (Boolean(maybeInfinite.is_following) === isFollowing) return oldData;
      return { ...maybeInfinite, is_following: isFollowing };
    }
  );
}
