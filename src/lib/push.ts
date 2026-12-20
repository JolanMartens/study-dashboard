"use client";

/**
 * Phone notifications, the browser side. This asks for permission, registers public/sw.js and gives back the
 * push subscription that gets saved in your profile. The pushes themselves come from scripts/notify/send.mjs,
 * which a GitHub Action runs every 15 minutes (see README › Phone notifications).
 */

import type { PushSub } from "./types";

/**
 * The public half of the VAPID key pair. It's public by design (every browser that subscribes sees it). The
 * private half only lives in the GitHub secret VAPID_PRIVATE_KEY. NEXT_PUBLIC_VAPID_PUBLIC_KEY overrides it
 * if you ever make a new pair.
 */
export const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
  "BLURlYTtQhLVtZVRkkZEMsOM2vfzLhTvnYSt9CA4S_7urJX8qPhqAtI-ZSb4ePl7-TG6HeIbwgNYIB6uekZsIew";

export type PushSupport = "ok" | "ios-install" | "unsupported";

/** Can this browser get push notifications? On an iPhone only once the app is added to the Home Screen. */
export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return "unsupported";
  return "ok";
}

export function deviceName() {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "Browser";
}

function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  const reg =
    (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  return reg;
}

function toSub(s: PushSubscription): PushSub {
  const json = s.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  return { endpoint: json.endpoint, keys: json.keys, device: deviceName(), added: new Date().toISOString() };
}

/** Ask for permission and subscribe this device. Null when you said no (or the browser can't). */
export async function subscribePush(): Promise<PushSub | null> {
  if (pushSupport() !== "ok") return null;
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return null;
  const reg = await registration();
  const existing = await reg.pushManager.getSubscription();
  const s =
    existing ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  return toSub(s);
}

/** This device's current subscription, if it has one (without asking anything). */
export async function currentPush(): Promise<PushSub | null> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const s = await reg?.pushManager.getSubscription();
  return s ? toSub(s) : null;
}

/** Stop notifications on this device. Gives back the endpoint that was removed. */
export async function unsubscribePush(): Promise<string | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const s = await reg?.pushManager.getSubscription();
  if (!s) return null;
  const endpoint = s.endpoint;
  await s.unsubscribe().catch(() => {});
  return endpoint;
}

/** A notification right now on this device, to see what they look like. */
export async function testNotification(title: string, body: string) {
  const reg = await registration();
  await reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "test" });
}

export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Brussels";
  } catch {
    return "Europe/Brussels";
  }
}

/** Is any kind of notification on, with at least one device? (What the sender filters on.) */
export function pushOn(p: { push_subs?: PushSub[]; notify_morning?: boolean; notify_due?: boolean }) {
  return !!p.push_subs?.length && (p.notify_morning !== false || p.notify_due !== false);
}
