/**
 * Global Compact Toast event store for Verinoor.
 * Framework-agnostic pub/sub so `apiClient`, TanStack Query/Mutation caches,
 * and React components can surface small, calm, mobile-friendly notifications.
 */

export type ToastVariant = "error" | "success" | "info";

export interface ToastAction {
  label: string;
  href?: string;
}

export interface ErrorToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  action?: ToastAction;
}

export interface ShowToastOptions {
  variant?: ToastVariant;
  action?: ToastAction;
  durationMs?: number;
}

type Listener = (toasts: ErrorToastItem[]) => void;

const DEFAULT_ERROR_DURATION_MS = 4000;
const DEFAULT_INFO_DURATION_MS = 3000;
const DEDUP_WINDOW_MS = 2500;
const MAX_VISIBLE_TOASTS = 2;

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

export function showToast(
  rawMessage: string,
  options: ShowToastOptions = {}
): void {
  if (typeof window === "undefined") return;
  const message = (rawMessage || "").trim();
  if (!message) return;

  const variant: ToastVariant = options.variant ?? "info";
  const dedupKey = `${variant}:${message}`;
  const now = Date.now();
  const lastSeen = recentMessages.get(dedupKey);
  if (lastSeen && now - lastSeen < DEDUP_WINDOW_MS) {
    return;
  }
  recentMessages.set(dedupKey, now);

  if (recentMessages.size > 25) {
    for (const [k, ts] of recentMessages.entries()) {
      if (now - ts > DEDUP_WINDOW_MS * 2) {
        recentMessages.delete(k);
      }
    }
  }

  const id = nextToastId++;
  const nextItem: ErrorToastItem = {
    id,
    message,
    variant,
    action: options.action,
  };
  activeToasts = [...activeToasts.slice(-(MAX_VISIBLE_TOASTS - 1)), nextItem];
  emit();

  const durationMs =
    options.durationMs ??
    (variant === "error" ? DEFAULT_ERROR_DURATION_MS : DEFAULT_INFO_DURATION_MS);

  const timer = setTimeout(() => {
    dismissErrorToast(id);
  }, durationMs);
  timers.set(id, timer);
}

export function showErrorToast(
  rawMessage: string,
  options?: { action?: ToastAction; durationMs?: number }
): void {
  showToast(rawMessage, {
    variant: "error",
    action: options?.action,
    durationMs: options?.durationMs,
  });
}

export function showSuccessToast(
  rawMessage: string,
  options?: { action?: ToastAction; durationMs?: number }
): void {
  showToast(rawMessage, {
    variant: "success",
    action: options?.action,
    durationMs: options?.durationMs ?? 2800,
  });
}

export function showInfoToast(
  rawMessage: string,
  options?: { action?: ToastAction; durationMs?: number }
): void {
  showToast(rawMessage, {
    variant: "info",
    action: options?.action,
    durationMs: options?.durationMs ?? 3000,
  });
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
