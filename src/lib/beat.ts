import { readShared, writeShared } from "./tabStore";

/*
 * Signs of life ("I'm online", "I'm in this room"). Each one is a database write, and a read for every friend who has
 * you on screen, so all windows of this browser share one clock: whichever window notices that it's time sends it.
 */

/** How often a sign of life goes out. Changes that matter (timer, break, invite) don't wait for it. */
export const BEAT_MS = 10 * 60000;
/** How often a window looks whether it's time. */
const CHECK_MS = 30000;

type Beat = { sig: string; at: number };

/** Something else just told friends you're here: the next sign of life can wait. */
export const markBeat = (key: string, sig: string) => writeShared(key, { sig, at: Date.now() } satisfies Beat);

/**
 * Whether it's time for the next one, or (`checkSig`) what it says is new. Whoever gets true sends it: it counts as
 * sent for the other windows too.
 */
function claimBeat(key: string, mine: string, checkSig: boolean): boolean {
  const last = readShared<Beat | null>(key, null);
  const age = last ? Date.now() - last.at : Infinity;
  // (A negative age: the computer's clock was set back.)
  if (last && age >= 0 && age < BEAT_MS && (!checkSig || last.sig === mine)) return false;
  markBeat(key, mine);
  return true;
}

/**
 * Sends a sign of life now if it's time (or if `sig`, what it says, is new) and keeps doing so. One that fails is sent
 * again at the next look. Returns how to stop.
 */
export function keepBeating(key: string, sig: string, trySend: () => Promise<unknown>): () => void {
  const send = () => void trySend().catch(() => writeShared(key, null));
  if (claimBeat(key, sig, true)) send();
  // Later only the time counts: two windows that disagree must not keep correcting each other.
  const check = () => claimBeat(key, sig, false) && send();
  const tk = setInterval(check, CHECK_MS);
  // Timers sleep with the laptop, so also look when you come back.
  const onVisible = () => document.visibilityState === "visible" && check();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(tk);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
