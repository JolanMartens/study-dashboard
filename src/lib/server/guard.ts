import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

/*
 * Protection for this site's own server routes (/api/...):
 *  1. Only signed-in people: the browser sends its Firebase login token, and we check Google's signature on it.
 *  2. A rate limit per person, so one account can't hammer a route and use up the hosting limits.
 *
 * The rate limit uses Upstash Redis when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set (free tier,
 * shared between all server instances). Without them it falls back to counting in memory, which still stops
 * a single burst but resets when a server instance restarts.
 */

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
const demo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
const emulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1";

// Google's public keys for Firebase login tokens (cached by jose).
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export class GuardError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Returns the signed-in user's id, or throws a GuardError (401). */
export async function requireUser(req: Request): Promise<string> {
  if (demo) return "demo";
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new GuardError("Sign in first.", 401);
  if (emulator) {
    // The Auth emulator's tokens aren't signed; read the user id without checking.
    try {
      const body = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
      if (typeof body.user_id === "string") return body.user_id;
    } catch {}
    throw new GuardError("Sign in first.", 401);
  }
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    if (!payload.sub) throw new Error("no sub");
    return payload.sub;
  } catch {
    throw new GuardError("Your sign-in expired. Reload the page.", 401);
  }
}

const memory = new Map<string, { n: number; until: number }>();

/** Allows `limit` calls per `windowSec` for this key; throws a GuardError (429) beyond that. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<void> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  let count: number;
  if (url && token) {
    const bucket = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", bucket],
        ["EXPIRE", bucket, String(windowSec)],
      ]),
      cache: "no-store",
    }).catch(() => null);
    const data = res?.ok ? ((await res.json()) as { result: number }[]) : null;
    count = data?.[0]?.result ?? 0; // if Redis is down, don't block people
  } else {
    const now = Date.now();
    const hit = memory.get(key);
    if (!hit || hit.until < now) memory.set(key, { n: 1, until: now + windowSec * 1000 });
    else hit.n++;
    count = memory.get(key)!.n;
    if (memory.size > 5000) for (const [k, v] of memory) if (v.until < now) memory.delete(k);
  }
  if (count > limit) throw new GuardError("Too many requests. Try again in a while.", 429);
}
