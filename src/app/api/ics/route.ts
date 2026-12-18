import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { GuardError, rateLimit, requireUser } from "@/lib/server/guard";

/**
 * Fetches a calendar (.ics) link for the timetable. Browsers can't read most
 * calendar links directly (TimeEdit and others don't allow cross-site requests),
 * so the server fetches it and passes the file through unchanged.
 *
 * Privacy: nothing is stored or logged here. The link only travels from your
 * browser, through this server, to the calendar site.
 * Safety: only signed-in people can use it (60 calendar fetches an hour each),
 * only public https/http addresses are allowed (no local or private
 * networks), redirects are checked too, and files are capped at 3 MB.
 */

const MAX_BYTES = 3 * 1024 * 1024;

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}
function privateIp(ip: string) {
  if (isIP(ip) === 4) return privateV4(ip);
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateV4(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

async function checkUrl(raw: string): Promise<URL> {
  const url = new URL(raw.replace(/^webcals?:\/\//i, "https://"));
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http(s) and webcal links work.");
  if (url.username || url.password) throw new Error("Links with a login in them are not supported.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("That port is not allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Not allowed.");
  const addrs = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => {
        throw new Error("Couldn't find that website. Check the link.");
      });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error("That address is not allowed.");
  return url;
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url");
  if (!raw) return new Response("Missing url", { status: 400 });
  try {
    const uid = await requireUser(request);
    await rateLimit(`ics:${uid}`, 60, 3600);
  } catch (e) {
    if (e instanceof GuardError) return new Response(e.message, { status: e.status });
    throw e;
  }
  try {
    let url = await checkUrl(raw);
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(url, {
        redirect: "manual",
        headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1", "User-Agent": "studydough-timetable" },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!loc) break;
      url = await checkUrl(new URL(loc, url).toString());
      res = null;
    }
    if (!res) return new Response("Too many redirects", { status: 502 });
    if (!res.ok) return new Response(`The calendar site answered ${res.status}`, { status: 502 });

    const reader = res.body?.getReader();
    if (!reader) return new Response("Empty calendar", { status: 502 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        reader.cancel().catch(() => {});
        return new Response("That calendar is too big (over 3 MB)", { status: 413 });
      }
      chunks.push(value);
    }
    const text = new TextDecoder().decode(Buffer.concat(chunks));
    if (!text.includes("BEGIN:VCALENDAR")) {
      return new Response("That link is not a calendar (.ics) file", { status: 422 });
    }
    return new Response(text, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    const msg = e instanceof Error && e.name !== "TimeoutError" ? e.message : "The calendar site did not answer";
    return new Response(msg, { status: 400 });
  }
}
