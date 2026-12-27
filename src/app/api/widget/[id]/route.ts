import type { NextRequest } from "next/server";
import { firebaseConfig } from "@/lib/backend/env";

/**
 * The private widget link (Settings › Phone widget): gives a Home screen widget the study minutes of whoever
 * made the link. The app keeps widget_feeds/{id} up to date; this only reads it. Without the id there is
 * nothing to find, and it stops working as soon as the link is turned off. Nothing is stored or logged here.
 */
const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => Response.json({ error: "This widget link doesn't work" }, { status: 404, headers: HEADERS });
  if (!/^[A-Za-z0-9_-]{32}$/.test(id) || !firebaseConfig.projectId) return notFound();
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/widget_feeds/${id}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (res.status === 404) return notFound();
    if (!res.ok) return Response.json({ error: "Try again later" }, { status: 502, headers: HEADERS });
    const doc = (await res.json()) as { fields?: { json?: { stringValue?: string } } };
    return Response.json(JSON.parse(doc.fields?.json?.stringValue ?? ""), { headers: HEADERS });
  } catch {
    return Response.json({ error: "Try again later" }, { status: 502, headers: HEADERS });
  }
}
