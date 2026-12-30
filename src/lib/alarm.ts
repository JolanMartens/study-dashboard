"use client";

/**
 * What happens when a timer runs out: a loud alarm and a notification from the computer itself, so you also notice it
 * in another app. Used by your own timer (TimerProvider) and by study rooms (Room). The water reminder (WaterWidget)
 * sends the same kind of notification, with a soft sound.
 */

import { useEffect, useState } from "react";
import { t } from "./i18n";

/** Later than this (the laptop slept, or the app was closed) you still get the notification, but no loud sound. */
const LATE_MS = 5 * 60000;
/** Three times "ding-dong-ding": [start (s), pitch (Hz)]. */
const NOTES = [0, 0.95, 1.9].flatMap((at) => [
  [at, 880],
  [at + 0.18, 1109],
  [at + 0.36, 1319],
]);
const NOTE_LEN = 0.42;

/** Loud on purpose: it has to be heard over music and from across the room. */
export async function playAlarm() {
  try {
    const ctx = new AudioContext();
    const asked = Date.now();
    await ctx.resume();
    // The browser held the sound back until you clicked something: too late to be useful now.
    if (Date.now() - asked > 3000) return void ctx.close();
    // Evens out overlapping notes, so it can be this loud without crackling.
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -12;
    out.ratio.value = 12;
    out.attack.value = 0.002;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.05;
    for (const [at, pitch] of NOTES) {
      // The overtones make it sound louder than a pure tone, above all on laptop speakers.
      for (const [times, volume] of [
        [1, 0.6],
        [2, 0.3],
        [3, 0.12],
      ]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.value = pitch * times;
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.exponentialRampToValueAtTime(volume, t0 + at + 0.01);
        g.gain.setValueAtTime(volume, t0 + at + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + at + NOTE_LEN);
        o.connect(g).connect(out);
        o.start(t0 + at);
        o.stop(t0 + at + NOTE_LEN);
      }
    }
    setTimeout(() => void ctx.close().catch(() => {}), 4000);
  } catch {}
}

const canNotify = () => typeof Notification !== "undefined";

/** Asks once, the first time you start a timer. */
export function askNotifications() {
  if (canNotify() && Notification.permission === "default")
    void Promise.resolve(Notification.requestPermission()).catch(() => {});
}

const shown = new Set<Notification>();

/** The computer's own notification, on top of other apps. It stays until you click it or come back to the app. */
async function notify(title: string, tag: "timer" | "water") {
  if (!canNotify() || Notification.permission !== "granted") return;
  const options = {
    body: t("Click to open studydough."),
    icon: "/icons/icon-192.png",
    // One at a time, also with the app open in two windows; a new one pops up again.
    tag,
    renotify: true,
    requireInteraction: !document.hasFocus(),
  };
  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    shown.add(n);
    window.addEventListener("focus", closeAlarm, { once: true });
  } catch {
    // Android only allows them through the service worker (public/sw.js).
    const reg = await navigator.serviceWorker?.getRegistration("/").catch(() => undefined);
    await reg?.showNotification(title, { ...options, data: { stay: true } }).catch(() => {});
  }
}

function closeAlarm() {
  shown.forEach((n) => n.close());
  shown.clear();
}

/** Time's up: `ended` is what just finished, `endedAt` when it did (ms). */
export function timeUp(ended: "focus" | "break", endedAt: number, sound: boolean) {
  if (sound && Date.now() - endedAt < LATE_MS) void playAlarm();
  const xmas = document.documentElement.dataset.theme?.startsWith("christmas");
  void notify(
    ended === "focus"
      ? xmas
        ? t("Focus done 🎄 Grab a cookie and take a break!")
        : t("Focus done. Take a break!")
      : xmas
        ? t("Break's over ⛄ Back to it!")
        : t("Break's over. Back to it!"),
    "timer",
  );
}

/** Two soft drops, nothing like the timer's alarm: you don't have to stop studying for this one. */
async function playDrops() {
  try {
    const ctx = new AudioContext();
    const asked = Date.now();
    await ctx.resume();
    if (Date.now() - asked > 3000) return void ctx.close();
    const t0 = ctx.currentTime + 0.05;
    for (const [at, pitch] of [
      [0, 520],
      [0.22, 700],
    ]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(pitch, t0 + at);
      o.frequency.exponentialRampToValueAtTime(pitch * 2, t0 + at + 0.09);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + at + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 0.2);
    }
    setTimeout(() => void ctx.close().catch(() => {}), 1000);
  } catch {}
}

/** Time to drink something. */
export function remindWater(text: string, sound: boolean) {
  if (sound) void playDrops();
  void notify(text, "water");
}

/**
 * Calls back at this moment (ms), also while you're in another tab or app: browsers slow a hidden page's own timers
 * down to once a minute, but not those of a worker. Returns how to cancel it.
 */
export function wakeAt(at: number, cb: () => void): () => void {
  try {
    const url = URL.createObjectURL(
      new Blob(["onmessage = (e) => setTimeout(() => postMessage(0), e.data)"], { type: "text/javascript" }),
    );
    const w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = cb;
    // A moment later, so the time is really up when it's checked.
    w.postMessage(Math.max(0, at - Date.now()) + 20);
    return () => w.terminate();
  } catch {
    return () => {}; // the page's own timer still does it, only later
  }
}

export type NotifyState = NotificationPermission | "unsupported";

/** Whether this browser may show notifications, and a way to ask. */
export function useNotifyState() {
  const [state, setState] = useState<NotifyState>("unsupported");
  useEffect(() => {
    // Again when you come back: you may just have changed it in the browser's settings.
    const read = () => setState(canNotify() ? Notification.permission : "unsupported");
    const id = setTimeout(read, 0);
    window.addEventListener("focus", read);
    return () => {
      clearTimeout(id);
      window.removeEventListener("focus", read);
    };
  }, []);
  const ask = async () => setState(await Notification.requestPermission());
  return [state, ask] as const;
}

/** The alarm and the notification, to hear and see them now. */
export function testAlarm(sound: boolean) {
  timeUp("focus", Date.now(), sound);
}
