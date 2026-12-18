import "server-only";
import { AwsClient } from "aws4fetch";

/*
 * Cloudflare R2 (S3-compatible object storage) for pictures: avatars, image widgets, slideshow photos.
 * Configure in Vercel (server-only variables, never NEXT_PUBLIC):
 *   R2_ENDPOINT            https://<account id>.eu.r2.cloudflarestorage.com  (".eu." for an EU-jurisdiction bucket)
 *   R2_BUCKET              the bucket name
 *   R2_ACCESS_KEY_ID       from an R2 API token with "Object Read & Write" on that bucket only
 *   R2_SECRET_ACCESS_KEY
 * and the public address of the bucket (r2.dev or your own domain) as NEXT_PUBLIC_IMAGE_BASE_URL.
 */
const endpoint = (process.env.R2_ENDPOINT ?? "").replace(/\/$/, "");
const bucket = process.env.R2_BUCKET ?? "";
const client =
  endpoint && bucket && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY
    ? new AwsClient({
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        service: "s3",
        region: "auto",
      })
    : null;

export const r2Ready = () => !!client;
const objectUrl = (key: string) => `${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

export async function putObject(key: string, body: ArrayBuffer, contentType: string) {
  const res = await client!.fetch(objectUrl(key), {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000, immutable" },
  });
  if (!res.ok) throw new Error(`R2 upload failed (${res.status})`);
}

export async function deleteObject(key: string) {
  const res = await client!.fetch(objectUrl(key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed (${res.status})`);
}

/** Every key under a prefix (for deleting an account's pictures). */
export async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token = "";
  for (let i = 0; i < 50; i++) {
    const q = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
    if (token) q.set("continuation-token", token);
    const res = await client!.fetch(`${endpoint}/${bucket}?${q}`);
    if (!res.ok) throw new Error(`R2 list failed (${res.status})`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1].replace(/&amp;/g, "&"));
    const next = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!next) break;
    token = next[1];
  }
  return keys;
}
