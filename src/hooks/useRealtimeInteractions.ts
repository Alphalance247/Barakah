"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/apiClient";

export interface RealtimeInteractionEvent {
  seq: number;
  type: "clip_liked" | "clip_saved" | "clip_reshared" | "comment_created" | string;
  clip_id: string;
  timestamp: number;
  payload: Record<string, unknown>;
}

// Singleton WebSocket + BroadcastChannel manager so multiple components never open duplicate sockets or poll HTTP endpoints
let sharedSocket: WebSocket | null = null;
let sharedBroadcast: BroadcastChannel | null = null;
const eventListeners = new Set<(ev: RealtimeInteractionEvent) => void>();
let wsAttempted = false;

function ensureRealtimeChannel() {
  if (typeof window === "undefined") return;

  // 1. Cross-tab instant synchronization via BroadcastChannel (zero HTTP polling)
  if (!sharedBroadcast && typeof BroadcastChannel !== "undefined") {
    sharedBroadcast = new BroadcastChannel("barakah_realtime_interactions");
    sharedBroadcast.onmessage = (msg) => {
      if (msg.data && msg.data.type) {
        eventListeners.forEach((listener) => listener(msg.data));
      }
    };
  }

  // 2. Single persistent WebSocket connection (no automatic polling loop if server is running in WSGI mode)
  if (!wsAttempted && typeof WebSocket !== "undefined") {
    wsAttempted = true;
    try {
      const wsBase = API_BASE_URL.replace(/^http/, "ws").replace(
        /\/api\/v1\/?$/,
        ""
      );
      sharedSocket = new WebSocket(`${wsBase}/ws/interactions/`);
      sharedSocket.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data);
          if (parsed && parsed.seq && parsed.type) {
            eventListeners.forEach((listener) =>
              listener(parsed as RealtimeInteractionEvent)
            );
          }
        } catch {
          // Ignore malformed frame
        }
      };
      sharedSocket.onerror = () => {
        sharedSocket = null;
      };
      sharedSocket.onclose = () => {
        sharedSocket = null;
      };
    } catch {
      sharedSocket = null;
    }
  }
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

/**
 * Pure event-driven real-time interaction listener (WebSocket + BroadcastChannel).
 * Never runs an HTTP `setInterval` polling loop against `/api/v1/interactions/realtime`.
 */
export function useRealtimeInteractions(
  activeClipId?: string,
  onEvent?: (event: RealtimeInteractionEvent) => void
) {
  const queryClient = useQueryClient();
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!activeClipId) return;
    ensureRealtimeChannel();
    setIsConnected(true);

    const listener = (ev: RealtimeInteractionEvent) => {
      if (activeClipId && ev.clip_id !== activeClipId) return;
      onEventRef.current?.(ev);

      if (ev.type === "comment_created") {
        queryClient.invalidateQueries({
          queryKey: ["clip-comments", ev.clip_id],
        });
      }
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
