import { getBackend } from "./backend";
import { t } from "@/lib/i18n";

/*
 * Pictures live in Cloudflare R2, not in the database (see src/app/api/images/route.ts). The app still shrinks a
 * picture in the browser first (shrinkImage), then uploads the result and keeps only its address.
 *
 * Fields that hold pictures keep their old names (profile.photo, an image widget's dataUrl, a slideshow row's
 * dataUrl): they now hold an https address instead of the picture itself. Old data: addresses still work, and
 * moveOldImages() uploads them once.
 *
 * Until NEXT_PUBLIC_IMAGE_BASE_URL is set, everything keeps working the old way (pictures in the database).
 */
export const IMAGE_BASE = (process.env.NEXT_PUBLIC_IMAGE_BASE_URL ?? "").replace(/\/$/, "");
export const uploadsOn = () => !!IMAGE_BASE && !process.env.NEXT_PUBLIC_DEMO_MODE;

/** True for a picture we stored in R2 (as opposed to a pasted link or an old data: picture). */
export const isStored = (src: string | null | undefined): src is string => !!src && !!IMAGE_BASE && src.startsWith(IMAGE_BASE + "/");
export const isDataUrl = (src: string | null | undefined): src is string => !!src && src.startsWith("data:");

async function authHeader(): Promise<Record<string, string>> {
  const token = await getBackend().idToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Uploads a picture (a data: URL from shrinkImage) and returns its address. Without storage set up, returns it as is. */
export async function storeImage(dataUrl: string): Promise<string> {
  if (!uploadsOn() || !isDataUrl(dataUrl)) return dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  const res = await fetch("/api/images", { method: "POST", body: blob, headers: await authHeader() });
  if (!res.ok) throw new Error((await res.text()) || t("Could not upload that picture."));
  return ((await res.json()) as { url: string }).url;
}

/** Deletes a picture we stored, after it was replaced or removed. Anything else (links, data:) is ignored. */
export async function dropImage(src: string | null | undefined): Promise<void> {
  if (!isStored(src)) return;
  await fetch(`/api/images?url=${encodeURIComponent(src)}`, { method: "DELETE", headers: await authHeader() }).catch(
    () => {},
  );
}

/** Deletes all of your pictures (account deletion). */
export async function dropAllImages(): Promise<void> {
  if (!uploadsOn()) return;
  const res = await fetch("/api/images?all=1", { method: "DELETE", headers: await authHeader() });
  if (!res.ok && res.status !== 204) throw new Error(t("Could not delete your pictures. Try again."));
}
