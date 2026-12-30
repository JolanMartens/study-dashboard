/** App blockers you can unlock by scanning a QR code: the popup on your break links to them (BreakQr.tsx). */
export const APP_BLOCKERS: { name: string; platform: "iPhone" | "Android"; url: string | null }[] = [
  { name: "Foqos", platform: "iPhone", url: "https://apps.apple.com/app/foqos/id6736793117" },
  // In closed testing on Google Play. Without a url it shows "In closed testing"; fill in the link when there is one.
  { name: "Kairos", platform: "Android", url: null },
];

/**
 * What the QR code says. Never change this (not even the slash at the end): people's app blockers only know
 * this exact code, so with another one they couldn't unlock their apps anymore.
 */
export const BREAK_QR_URL = "https://studydough.vercel.app/";

/**
 * BREAK_QR_URL as a QR code of 33 by 33 squares, drawn as round dots (lines of no length with round ends). The three
 * corners and the logo in the middle are drawn in BreakQr.tsx. Error correction H makes up for the dots under the logo.
 */
export const BREAK_QR_SIZE = 33;
export const BREAK_QR_DOTS =
  "M8.5 0.5h0m1 0h0m3 0h0m5 0h0m1 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0M9.5 1.5h0m2 0h0m1 0h0m1 0h0m2 0h0m2 0h0m2 0h0m3 0h0m1 0h0M13.5 2.5h0m3 0h0m7 0h0m1 0h0M8.5 3.5h0m3 0h0m3 0h0m1 0h0m4 0h0m3 0h0m2 0h0M9.5 4.5h0m1 0h0m3 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m2 0h0m4 0h0M9.5 5.5h0m1 0h0m1 0h0m1 0h0m3 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0M8.5 6.5h0m2 0h0m2 0h0m2 0h0m2 0h0m2 0h0m2 0h0m2 0h0m2 0h0M10.5 7.5h0m7 0h0m4 0h0m1 0h0m1 0h0M2.5 8.5h0m2 0h0m1 0h0m1 0h0m2 0h0m2 0h0m2 0h0m2 0h0m2 0h0m3 0h0m2 0h0m3 0h0m1 0h0m4 0h0m3 0h0M0.5 9.5h0m3 0h0m4 0h0m5 0h0m3 0h0m1 0h0m1 0h0m1 0h0m2 0h0m4 0h0m2 0h0m3 0h0m1 0h0m2 0h0M0.5 10.5h0m2 0h0m1 0h0m3 0h0m1 0h0m4 0h0m3 0h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m4 0h0m1 0h0m2 0h0m2 0h0m1 0h0m1 0h0M1.5 11.5h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0m2 0h0m3 0h0m2 0h0m1 0h0m1 0h0m1 0h0m6 0h0m4 0h0m3 0h0M0.5 12.5h0m3 0h0m3 0h0m5 0h0m4 0h0m2 0h0m2 0h0m5 0h0m1 0h0m1 0h0m6 0h0M0.5 13.5h0m1 0h0m1 0h0m2 0h0m3 0h0m4 0h0m13 0h0m2 0h0m1 0h0m2 0h0m2 0h0m1 0h0M1.5 14.5h0m2 0h0m2 0h0m1 0h0m2 0h0m2 0h0m1 0h0m10 0h0m3 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0M4.5 15.5h0m4 0h0m2 0h0m1 0h0m10 0h0m1 0h0m1 0h0m1 0h0m3 0h0m4 0h0m1 0h0M0.5 16.5h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m2 0h0m2 0h0m10 0h0m1 0h0m3 0h0m1 0h0m3 0h0m2 0h0M0.5 17.5h0m1 0h0m1 0h0m8 0h0m11 0h0m5 0h0m3 0h0m1 0h0m1 0h0m1 0h0M3.5 18.5h0m2 0h0m1 0h0m1 0h0m1 0h0m3 0h0m14 0h0m5 0h0m1 0h0m1 0h0M0.5 19.5h0m3 0h0m2 0h0m2 0h0m1 0h0m1 0h0m1 0h0m11 0h0m1 0h0m4 0h0m5 0h0m1 0h0M0.5 20.5h0m5 0h0m1 0h0m1 0h0m3 0h0m1 0h0m3 0h0m1 0h0m1 0h0m1 0h0m3 0h0m1 0h0m3 0h0m2 0h0m3 0h0m2 0h0M1.5 21.5h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m2 0h0m1 0h0m4 0h0m4 0h0m1 0h0m1 0h0m6 0h0m1 0h0M0.5 22.5h0m2 0h0m1 0h0m2 0h0m1 0h0m2 0h0m4 0h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0m3 0h0m1 0h0m2 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0M1.5 23.5h0m4 0h0m2 0h0m5 0h0m6 0h0m1 0h0m1 0h0m1 0h0m3 0h0m1 0h0m7 0h0M0.5 24.5h0m3 0h0m1 0h0m1 0h0m1 0h0m4 0h0m4 0h0m3 0h0m4 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m2 0h0m1 0h0M8.5 25.5h0m2 0h0m1 0h0m3 0h0m1 0h0m4 0h0m1 0h0m1 0h0m2 0h0m1 0h0m4 0h0m2 0h0m2 0h0M11.5 26.5h0m1 0h0m1 0h0m1 0h0m8 0h0m1 0h0m1 0h0m2 0h0m2 0h0m3 0h0m1 0h0M8.5 27.5h0m2 0h0m2 0h0m1 0h0m4 0h0m4 0h0m1 0h0m2 0h0m4 0h0m4 0h0M8.5 28.5h0m1 0h0m2 0h0m6 0h0m1 0h0m2 0h0m2 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m2 0h0M9.5 29.5h0m1 0h0m2 0h0m2 0h0m1 0h0m4 0h0m3 0h0m1 0h0m1 0h0m4 0h0m1 0h0M8.5 30.5h0m1 0h0m2 0h0m1 0h0m1 0h0m3 0h0m1 0h0m5 0h0m2 0h0m1 0h0m2 0h0m1 0h0m2 0h0m2 0h0M10.5 31.5h0m2 0h0m1 0h0m3 0h0m2 0h0m1 0h0m1 0h0m1 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0m4 0h0M9.5 32.5h0m1 0h0m2 0h0m1 0h0m1 0h0m3 0h0m2 0h0m1 0h0m2 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m1 0h0m2 0h0m1 0h0";
