/**
 * Global Error Toast event store for Barakah.
 * Framework-agnostic pub/sub so `apiClient`, TanStack Query/Mutation caches,
 * and React components can all surface calm, deduplicated error toasts.
 */

export interface ErrorToastItem {
  id: number;
  message: string;
}

type Listener = (toasts: ErrorToastItem[]) => void;

const TOAST_DURATION_MS = 4500;
const DEDUP_WINDOW_MS = 2500;
const MAX_VISIBLE_TOASTS = 3;

let nextToastId = 1;
let activeToasts: ErrorToastItem[] = [];
const recentMessages = new Map<string, number>();
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = [...activeToasts];
  listeners.forEach((listener) => listener(snapshot));
}

export function dismissErrorToast(id: number): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  const next = activeToasts.filter((t) => t.id !== id);
  if (next.length !== activeToasts.length) {
    activeToasts = next;
    emit();
  }
}

export function showErrorToast(rawMessage: string): void {
  if (typeof window === "undefined") return;
  const message = (rawMessage || "").trim();
  if (!message) return;

  const now = Date.now();
  const lastSeen = recentMessages.get(message);
  if (lastSeen && now - lastSeen < DEDUP_WINDOW_MS) {
    return;
  }
  recentMessages.set(message, now);

  // Prune old dedup entries
  if (recentMessages.size > 25) {
    for (const [k, ts] of recentMessages.entries()) {
      if (now - ts > DEDUP_WINDOW_MS * 2) {
        recentMessages.delete(k);
      }
    }
  }

  const id = nextToastId++;
  activeToasts = [...activeToasts.slice(-(MAX_VISIBLE_TOASTS - 1)), { id, message }];
  emit();

  const timer = setTimeout(() => {
    dismissErrorToast(id);
  }, TOAST_DURATION_MS);
  timers.set(id, timer);
}

export function getActiveErrorToasts(): ErrorToastItem[] {
  return activeToasts;
}

export function subscribeErrorToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener([...activeToasts]);
  return () => {
    listeners.delete(listener);
  };
}
