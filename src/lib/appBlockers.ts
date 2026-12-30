/** App blockers you can unlock by scanning a QR code: the popup on your break links to them (BreakQr.tsx). */
export const APP_BLOCKERS: { name: string; platform: "iPhone" | "Android"; url: string | null }[] = [
  { name: "Foqos", platform: "iPhone", url: "https://apps.apple.com/app/foqos/id6736793117" },
  // In closed testing on Google Play. Without a url it shows "In closed testing"; fill in the link when there is one.
  { name: "Kairos", platform: "Android", url: null },
  { name: "Switchly", platform: "Android", url: "https://play.google.com/store/apps/details?id=at.saltyy.switchly" },
];

/**
 * What the QR code says. Never change this (not even the slash at the end): people's app blockers only know
 * this exact code, so with another one they couldn't unlock their apps anymore.
 */
export const BREAK_QR_URL = "https://studydough.vercel.app/";

/** BREAK_QR_URL as a QR code of 29 by 29 squares (error correction M), drawn as lines of 1 thick. */
export const BREAK_QR_SIZE = 29;
export const BREAK_QR_PATH =
  "M0 0.5h7m1 0h1m2 0h1m1 0h3m2 0h3m1 0h7M0 1.5h1m5 0h1m1 0h1m2 0h3m2 0h1m3 0h1m1 0h1m5 0h1M0 2.5h1m1 0h3m1 0h1m3 0h3m3 0h1m1 0h1m3 0h1m1 0h3m1 0h1M0 3.5h1m1 0h3m1 0h1m1 0h4m2 0h2m1 0h1m2 0h1m1 0h1m1 0h3m1 0h1M0 4.5h1m1 0h3m1 0h1m2 0h1m1 0h2m1 0h1m1 0h2m1 0h1m2 0h1m1 0h3m1 0h1M0 5.5h1m5 0h1m2 0h3m1 0h1m1 0h2m1 0h3m1 0h1m5 0h1M0 6.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M8 7.5h2m5 0h4M0 8.5h1m1 0h2m1 0h3m2 0h1m2 0h1m1 0h1m1 0h3m2 0h1m2 0h1m1 0h2M1 9.5h5m2 0h8m1 0h4m1 0h3m3 0h1M0 10.5h3m2 0h2m1 0h1m4 0h1m2 0h3m1 0h1m1 0h2m2 0h2M1 11.5h1m1 0h3m2 0h2m6 0h1m3 0h4m4 0h1M5 12.5h4m2 0h1m2 0h2m1 0h2m1 0h1m4 0h2M1 13.5h1m1 0h1m1 0h1m1 0h1m2 0h3m1 0h1m1 0h1m2 0h1m2 0h1m3 0h3M1 14.5h1m1 0h6m3 0h2m1 0h5m1 0h3m2 0h3M0 15.5h5m2 0h1m1 0h3m2 0h1m1 0h1m1 0h4m1 0h2m2 0h1M0 16.5h1m2 0h1m1 0h5m2 0h1m1 0h3m1 0h4m2 0h2m1 0h1M1 17.5h3m1 0h1m1 0h6m1 0h1m1 0h1m6 0h1m1 0h3M0 18.5h1m1 0h2m2 0h2m1 0h1m3 0h4m1 0h1m3 0h1m1 0h1m1 0h1M3 19.5h1m1 0h1m1 0h1m3 0h4m2 0h2m1 0h3m3 0h1M1 20.5h2m1 0h1m1 0h1m1 0h1m1 0h5m1 0h3m1 0h7M8 21.5h2m5 0h2m3 0h1m3 0h5M0 22.5h7m1 0h2m4 0h2m1 0h1m1 0h2m1 0h1m1 0h2m1 0h1M0 23.5h1m5 0h1m1 0h1m3 0h4m4 0h1m3 0h2M0 24.5h1m1 0h3m1 0h1m2 0h2m1 0h1m4 0h1m2 0h5m1 0h1m1 0h1M0 25.5h1m1 0h3m1 0h1m1 0h2m2 0h1m4 0h3m1 0h1m2 0h2m1 0h1M0 26.5h1m1 0h3m1 0h1m1 0h1m1 0h1m2 0h2m6 0h1m1 0h1m2 0h1m1 0h1M0 27.5h1m5 0h1m2 0h4m1 0h1m1 0h1m1 0h1m1 0h1m2 0h1m1 0h1m1 0h1M0 28.5h7m1 0h1m2 0h2m1 0h2m3 0h3m1 0h1m1 0h1m1 0h1";
