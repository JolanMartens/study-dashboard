import type { NextRequest } from "next/server";

/**
 * Song details for the music player and the themed Spotify styles. Spotify's embed doesn't tell the page
 * which song of a playlist is playing, so the page works it out from the song list we give it here.
 *
 *   ?uri=spotify:track:…      name and cover of one song (or of a playlist / album), from Spotify's public
 *                             oEmbed address.
 *   ?list=spotify:playlist:…  the songs of a playlist or album (name, artist, length), read from Spotify's
 *                             public embed page, the same page the widget shows.
 *
 * Neither needs an account or a key, but browsers can't read them directly, so the server does.
 * Privacy: only the Spotify id travels from your browser, through this server, to Spotify. Nothing is stored.
 */

const KINDS = new Set(["track", "episode", "album", "playlist", "show", "artist"]);
const parse = (raw: string | null) => {
  const m = raw ? /^spotify:([a-z]+):([A-Za-z0-9]{10,40})$/.exec(raw) : null;
  return m && KINDS.has(m[1]) ? { kind: m[1], id: m[2] } : null;
};
const BROWSER = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Accept-Language": "en",
};

type ListTrack = { uri: string; title: string; artist: string; duration: number };

/** Every array called trackList in the embed page's data, as songs. */
function findTracks(node: unknown, out: ListTrack[] = [], depth = 0): ListTrack[] {
  if (!node || typeof node !== "object" || depth > 12 || out.length) return out;
  if (Array.isArray(node)) {
    for (const n of node) findTracks(n, out, depth + 1);
    return out;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "trackList" && Array.isArray(v)) {
      for (const t of v as Record<string, unknown>[]) {
        if (typeof t?.uri !== "string" || typeof t?.title !== "string") continue;
        out.push({
          uri: t.uri,
          title: t.title.slice(0, 200),
          artist: typeof t.subtitle === "string" ? t.subtitle.slice(0, 200) : "",
          duration: typeof t.duration === "number" ? t.duration : 0,
        });
      }
      if (out.length) return out;
    } else findTracks(v, out, depth + 1);
  }
  return out;
}

async function songList(kind: string, id: string) {
  const res = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, {
    headers: { ...BROWSER, Accept: "text/html" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return Response.json({ error: `Spotify answered ${res.status}` }, { status: 502 });
  const html = await res.text();
  const m = /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  let tracks: ListTrack[] = [];
  try {
    tracks = m ? findTracks(JSON.parse(m[1])) : [];
  } catch {}
  return Response.json(
    { tracks: tracks.slice(0, 500) },
    { headers: { "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3600" } },
  );
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  try {
    const list = parse(q.get("list"));
    if (list) return await songList(list.kind, list.id);

    const one = parse(q.get("uri"));
    if (!one) return Response.json({ error: "Not a Spotify id" }, { status: 400 });
    const page = `https://open.spotify.com/${one.kind}/${one.id}`;
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(page)}`, {
      headers: { ...BROWSER, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return Response.json({ error: `Spotify answered ${res.status}` }, { status: 502 });
    const data = (await res.json()) as { title?: unknown; thumbnail_url?: unknown };
    const title = typeof data.title === "string" ? data.title.slice(0, 200) : null;
    const cover =
      typeof data.thumbnail_url === "string" &&
      /^https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com)\//.test(data.thumbnail_url)
        ? data.thumbnail_url
        : null;
    return Response.json(
      { title, cover },
      { headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" } },
    );
  } catch {
    return Response.json({ error: "Couldn't reach Spotify" }, { status: 502 });
  }
}
