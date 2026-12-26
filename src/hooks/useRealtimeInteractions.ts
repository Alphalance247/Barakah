"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  API_BASE_URL,
  ApiClientError,
  apiRequest,
  isUserAuthenticated,
} from "@/lib/apiClient";

export type RealtimeEventType =
  | "clip_liked"
  | "clip_saved"
  | "clip_reshared"
  | "comment_created"
  | "comment_liked"
  | "comment_pinned"
  | "comment_deleted"
  | string;

export interface RealtimeInteractionEvent {
  seq: number;
  type: RealtimeEventType;
  clip_id: string;
  timestamp: number;
  payload: Record<string, unknown>;
}

// Singleton WebSocket + BroadcastChannel manager (zero HTTP polling loops)
let sharedSocket: WebSocket | null = null;
let sharedBroadcast: BroadcastChannel | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingInterval: ReturnType<typeof setInterval> | null = null;
let reconnectAttempt = 0;
let isConnecting = false;
let socketIsLive = false;
let lastSeenServerSeq = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

const eventListeners = new Set<(ev: RealtimeInteractionEvent) => void>();
const statusListeners = new Set<(live: boolean) => void>();

function notifySocketStatus(live: boolean) {
  socketIsLive = live;
  statusListeners.forEach((cb) => cb(live));
}

function scheduleReconnect() {
  if (typeof window === "undefined") return;
  if (reconnectTimer || eventListeners.size === 0) return;
  if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) return;

  const delayMs = Math.min(20000, 1500 * Math.pow(2, reconnectAttempt));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectWebSocket();
  }, delayMs);
}

async function connectWebSocket() {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return;
  if (!isUserAuthenticated()) return;
  if (isConnecting) return;
  if (
    sharedSocket &&
    (sharedSocket.readyState === WebSocket.OPEN ||
      sharedSocket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  isConnecting = true;
  try {
    // Obtain a short-lived 60s WebSocket handshake ticket so cross-site WSS
    // connections (e.g. Vercel -> Railway) authenticate reliably even when
    // browsers block third-party cookies on WebSocket upgrades.
    let ticket = "";
    try {
      const ticketRes = await apiRequest<{ ticket: string }>("/auth/ws-ticket", {
        method: "POST",
        silentErrorToast: true,
      });
      ticket = ticketRes.ticket || "";
    } catch (err) {
      // Stop immediately if session is unauthenticated or email unverified
      if (
        err instanceof ApiClientError &&
        (err.statusCode === 401 || err.statusCode === 403)
      ) {
        return;
      }
      // Transient error or older backend without /ws-ticket: try cookie-based connect once
    }

    if (!isUserAuthenticated() || eventListeners.size === 0) return;

    const wsBase = API_BASE_URL.startsWith("http")
      ? API_BASE_URL.replace(/^http/i, "ws").replace(/\/api\/v1\/?$/i, "")
      : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${
          window.location.host
        }`;
    const wsUrl = ticket
      ? `${wsBase}/ws/interactions/?ticket=${encodeURIComponent(ticket)}`
      : `${wsBase}/ws/interactions/`;
    const ws = new WebSocket(wsUrl);
    sharedSocket = ws;

    ws.onopen = () => {
      reconnectAttempt = 0;
      notifySocketStatus(true);
      if (pingInterval) clearInterval(pingInterval);
      pingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send("ping");
          } catch {
            // Ignore send error
          }
        }
      }, 25000);
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data);
        if (parsed && parsed.type === "connected") {
          if (typeof parsed.seq === "number" && parsed.seq > lastSeenServerSeq) {
            lastSeenServerSeq = parsed.seq;
          }
          notifySocketStatus(true);
          return;
        }
        if (parsed && parsed.seq && parsed.type && parsed.clip_id) {
          if (
            typeof parsed.seq === "number" &&
            parsed.seq <= lastSeenServerSeq &&
            parsed.seq < 1_000_000_000_000
          ) {
            return;
          }
          if (
            typeof parsed.seq === "number" &&
            parsed.seq < 1_000_000_000_000
          ) {
            lastSeenServerSeq = parsed.seq;
          }
          eventListeners.forEach((listener) =>
            listener(parsed as RealtimeInteractionEvent)
          );
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      // Handled in onclose
    };

    ws.onclose = (ev) => {
      if (sharedSocket === ws) {
        sharedSocket = null;
      }
      if (pingInterval) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
      notifySocketStatus(false);
      // Do not keep reconnecting if rejected as unauthenticated (4401)
      if (ev.code !== 4401 && isUserAuthenticated()) {
        scheduleReconnect();
      }
    };
  } catch {
    sharedSocket = null;
    notifySocketStatus(false);
    scheduleReconnect();
  } finally {
    isConnecting = false;
  }
}

function ensureRealtimeChannel() {
  if (typeof window === "undefined") return;

  if (!sharedBroadcast && typeof BroadcastChannel !== "undefined") {
    sharedBroadcast = new BroadcastChannel("barakah_realtime_interactions");
    sharedBroadcast.onmessage = (msg) => {
      if (msg.data && msg.data.type && msg.data.clip_id) {
        eventListeners.forEach((listener) => listener(msg.data));
      }
    };
  }

  void connectWebSocket();
}

export function emitLocalRealtimeEvent(
  event: Omit<RealtimeInteractionEvent, "seq" | "timestamp">
) {
  const fullEvent: RealtimeInteractionEvent = {
    ...event,
    seq: Date.now(),
    timestamp: Date.now() / 1000,
  };
  eventListeners.forEach((listener) => listener(fullEvent));
  if (sharedBroadcast) {
    try {
      sharedBroadcast.postMessage(fullEvent);
    } catch {
      // Ignore broadcast error
    }
  }
}

function subscribeRealtimeStatus(onStoreChange: () => void): () => void {
  const handleStatus = () => onStoreChange();
  statusListeners.add(handleStatus);
  return () => {
    statusListeners.delete(handleStatus);
  };
}

function getRealtimeStatusSnapshot(): boolean {
  return socketIsLive;
}

function getServerRealtimeStatusSnapshot(): boolean {
  return false;
}

/**
 * Pure event-driven real-time interaction listener (ASGI WebSocket + BroadcastChannel).
 * Automatically reconnects with exponential backoff and never runs an HTTP polling loop.
 */
export function useRealtimeInteractions(
  activeClipId?: string,
  onEvent?: (event: RealtimeInteractionEvent) => void
) {
  const queryClient = useQueryClient();
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const isConnected = useSyncExternalStore(
    subscribeRealtimeStatus,
    getRealtimeStatusSnapshot,
    getServerRealtimeStatusSnapshot
  );

  useEffect(() => {
    if (!activeClipId) return;
    ensureRealtimeChannel();

    const listener = (ev: RealtimeInteractionEvent) => {
      if (activeClipId && ev.clip_id !== activeClipId) return;
      onEventRef.current?.(ev);

      if (
        ev.type === "clip_liked" ||
        ev.type === "clip_reshared" ||
        ev.type === "clip_saved"
      ) {
        queryClient.invalidateQueries({ queryKey: ["saved"] });
        queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      }
    };

    eventListeners.add(listener);
    return () => {
      eventListeners.delete(listener);
    };
  }, [activeClipId, queryClient]);

  return { isConnected };
}
