import type { NextRequest } from "next/server";

/**
 * The name and cover art of the song (or podcast episode) a Spotify player is playing, for the corner music
 * player. Spotify's embed only tells the page which song is playing (its spotify:track:… id), so this asks
 * Spotify's public oEmbed address for the rest. That address needs no account or key, but browsers can't call
 * it directly, so the server does.
 *
 * Privacy: only the song id travels from your browser, through this server, to Spotify. Nothing is stored.
 * Answers are cached for a day (a song's name and cover don't change).
 */

const KINDS = new Set(["track", "episode", "album", "playlist", "show", "artist"]);

export async function GET(request: NextRequest) {
  const uri = request.nextUrl.searchParams.get("uri") ?? "";
  const m = /^spotify:([a-z]+):([A-Za-z0-9]{10,40})$/.exec(uri);
  if (!m || !KINDS.has(m[1])) return Response.json({ error: "Not a Spotify id" }, { status: 400 });
  const page = `https://open.spotify.com/${m[1]}/${m[2]}`;
  try {
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(page)}`, {
      headers: { Accept: "application/json", "User-Agent": "studydough-player" },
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
