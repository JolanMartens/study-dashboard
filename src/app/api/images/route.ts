import { GuardError, rateLimit, requireUser } from "@/lib/server/guard";
import { deleteObject, listKeys, putObject, r2Ready } from "@/lib/server/r2";

/*
 * Pictures go to Cloudflare R2 instead of the database.
 *   POST   (body = the image)   uploads one picture for the signed-in user, returns { url }
 *   DELETE ?url=<its address>   deletes one of your own pictures (when you replace or remove it)
 *   DELETE ?all=1               deletes all your pictures (account deletion)
 * Files live under u/<your user id>/, so nobody can touch someone else's pictures.
 */

const MAX_BYTES = 1024 * 1024; // the app shrinks pictures well below this before uploading
const BASE = (process.env.NEXT_PUBLIC_IMAGE_BASE_URL ?? "").replace(/\/$/, "");

function sniff(b: Uint8Array): { type: string; ext: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: "image/png", ext: "png" };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { type: "image/gif", ext: "gif" };
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP")
    return { type: "image/webp", ext: "webp" };
  return null;
}

const fail = (e: unknown) => {
  if (e instanceof GuardError) return new Response(e.message, { status: e.status });
  console.error(e);
  return new Response("Something went wrong with the picture. Try again.", { status: 500 });
};

export async function POST(req: Request) {
  try {
    if (!r2Ready() || !BASE) return new Response("Picture storage isn't set up.", { status: 503 });
    const uid = await requireUser(req);
    await rateLimit(`img:${uid}`, 30, 3600);
    await rateLimit(`img-day:${uid}`, 100, 86400);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES)
      return new Response("That picture is too big.", { status: 413 });
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return new Response("That picture is too big.", { status: 413 });
    const kind = sniff(new Uint8Array(body.slice(0, 16)));
    if (!kind) return new Response("Only JPEG, PNG, WebP and GIF pictures.", { status: 415 });
    const key = `u/${uid}/${crypto.randomUUID()}.${kind.ext}`;
    await putObject(key, body, kind.type);
    return Response.json({ url: `${BASE}/${key}` });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    if (!r2Ready() || !BASE) return new Response(null, { status: 204 });
    const uid = await requireUser(req);
    await rateLimit(`img-del:${uid}`, 120, 3600);
    const params = new URL(req.url).searchParams;
    const mine = `u/${uid}/`;
    if (params.get("all") === "1") {
      for (const key of await listKeys(mine)) await deleteObject(key);
      return new Response(null, { status: 204 });
    }
    const url = params.get("url") ?? "";
    const key = url.startsWith(BASE + "/") ? decodeURIComponent(url.slice(BASE.length + 1)) : "";
    if (!key.startsWith(mine) || key.includes("..")) return new Response("Not your picture.", { status: 403 });
    await deleteObject(key);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
