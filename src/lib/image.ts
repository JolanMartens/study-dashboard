import { t } from "@/lib/i18n";
/**
 * Shrinks a picture in the browser and returns it as a data URL, so it can be
 * stored right in the database (free plan, no file storage needed).
 */
export async function shrinkImage(file: File, maxSide = 1000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  // PNG, WebP and GIF can be see-through. Keep that by saving as WebP (or PNG where
  // the browser can't make WebP). Photos (JPEG) stay JPEG, which is smaller.
  const transparent = /png|webp|gif|svg/.test(file.type);
  let quality = 0.85;
  let side = maxSide;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let url = transparent ? canvas.toDataURL("image/webp", quality) : canvas.toDataURL("image/jpeg", quality);
    if (transparent && !url.startsWith("data:image/webp")) url = canvas.toDataURL("image/png");
    if (url.length < 600_000) return url; // stays well under Firestore's 1 MB per document
    quality = Math.max(0.5, quality - 0.1);
    side = Math.round(side * 0.8);
  }
  throw new Error(t("That image is too large. Try a smaller one."));
}
