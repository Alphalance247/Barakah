"use client";

import { apiRequest } from "@/lib/apiClient";

export type PushSubscribeReason =
  | "subscribed"
  | "ios_install_required"
  | "unsupported"
  | "denied"
  | "not_configured"
  | "error";

export interface PushSubscribeResult {
  ok: boolean;
  reason: PushSubscribeReason;
  message: string;
}

interface VapidKeyResponse {
  public_key: string;
  configured: boolean;
}

interface PushActionResponse {
  status: string;
  active_devices: number;
  notifications_enabled: boolean;
  message: string;
}

export function isIosNonStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;
  return isIos && !isStandalone;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) {
    await navigator.serviceWorker.ready;
    return existing;
  }
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

/**
 * Requests browser push permission (must be called from a user gesture),
 * subscribes the device via PushManager + VAPID, and registers it with Django.
 */
export async function subscribeDeviceToPush(): Promise<PushSubscribeResult> {
  if (isIosNonStandalone()) {
    return {
      ok: false,
      reason: "ios_install_required",
      message:
        "On iPhone/iPad, tap Share → Add to Home Screen first, then enable notifications from the installed app.",
    };
  }

  if (!isPushSupported()) {
    return {
      ok: false,
      reason: "unsupported",
      message: "Push notifications are not supported on this browser.",
    };
  }

  try {
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }
    if (permission !== "granted") {
      return {
        ok: false,
        reason: "denied",
        message:
          "Notifications are blocked in your browser settings. Allow notifications for Verinoor to enable them.",
      };
    }

    const vapid = await apiRequest<VapidKeyResponse>(
      "/notifications/vapid-public-key",
      { silentErrorToast: true }
    );
    if (!vapid.configured || !vapid.public_key) {
      return {
        ok: false,
        reason: "not_configured",
        message: "Push notifications are being configured on the server.",
      };
    }

    const registration = await getServiceWorkerRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
      });
    }

    const json = subscription.toJSON();
    const p256dh = json.keys?.p256dh || "";
    const auth = json.keys?.auth || "";
    if (!subscription.endpoint || !p256dh || !auth) {
      return {
        ok: false,
        reason: "error",
        message: "Could not read push subscription keys from this browser.",
      };
    }

    await apiRequest<PushActionResponse>("/notifications/subscribe", {
      method: "POST",
      silentErrorToast: true,
      data: {
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent.slice(0, 255),
      },
    });

    return {
      ok: true,
      reason: "subscribed",
      message: "Push notifications enabled on this device",
    };
  } catch {
    return {
      ok: false,
      reason: "error",
      message: "Could not enable push notifications right now.",
    };
  }
}

/**
 * Unsubscribes this device from Web Push locally and deactivates it on the backend.
 */
export async function unsubscribeDeviceFromPush(): Promise<void> {
  let endpoint: string | null = null;
  if (isPushSupported()) {
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }
    } catch {
      // Proceed to backend unsubscribe regardless of local SW errors
    }
  }

  try {
    await apiRequest<PushActionResponse>("/notifications/unsubscribe", {
      method: "POST",
      silentErrorToast: true,
      data: { endpoint },
    });
  } catch {
    // Non-fatal: profile preference toggle still persists
  }
}

export async function sendTestPushNotification(): Promise<PushActionResponse> {
  return apiRequest<PushActionResponse>("/notifications/test", {
    method: "POST",
    data: {},
  });
}
