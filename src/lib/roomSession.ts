"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { RoomDone, RoomTask } from "@/components/focus/taskFlow";
import { getBackend } from "./backend";
import { LIVE_MAX_MS } from "./presence";
import { freshRoomMe, leave, type RoomBreak, type RoomChange, type RoomMe, type Saving } from "./roomMe";
import type { RoomTime } from "./roomTime";
import { readRaw, readShared, writeRaw, writeShared } from "./tabStore";

/*
 * Keeps your side of a study room (roomMe.ts) the same on all your devices and windows.
 *
 * A change shows right away, and is then worked in on top of what the database has at that moment. So when two devices
 * both see the focus block end, the second one finds it already done, and the session is saved once. This browser keeps
 * a copy, so it still works (and nothing is lost) without a connection.
 */
interface View {
  me: RoomMe | null;
  /** The database answered (or can't be reached): `me` isn't just this browser's old copy anymore. */
  ready: boolean;
  /** The room you left on another device: this one's profile still says you're in it. */
  leftCode: string | null;
}
/** What a change leaves for this device to save. */
export interface RoomResult {
  save?: Saving;
  rest?: RoomBreak;
}
const NOTHING: View = { me: null, ready: false, leftCode: null };

/** When this browser last followed the room (a sleeping laptop doesn't). */
const AWAKE_STORE = "room-awake";
export function readAwake(code: string): number {
  const v = readShared<{ code: string; at: number } | null>(AWAKE_STORE, null);
  return v?.code === code ? v.at : 0;
}
export const markAwake = (code: string, at: number) => writeShared(AWAKE_STORE, { code, at });

/** Before it was in your account, all of this was only in this browser. Read once, when you update mid-session. */
function takeOldStores(): RoomMe | null {
  const time = readShared<RoomTime | null>("room-time", null);
  const code = time?.code;
  const me = code
    ? {
        ...freshRoomMe(code, readShared<RoomDone[]>(`room-done:${code}`, [])),
        rev: 1,
        task: readShared<RoomTask | null>("room-task", null),
        away: readRaw("room-away") === code ? Number(readRaw("room-away-since")) || Date.now() : null,
        time,
      }
    : null;
  for (const k of ["room-time", "room-acc", "room-task", "room-away", "room-away-since"]) writeRaw(k, null);
  if (code) writeRaw(`room-done:${code}`, null);
  return me;
}

/** This browser has seen you in this room (rev 0 is only a blank to start from). */
const wasIn = (me: RoomMe | null, code: string) => me?.code === code && !me.left && me.rev > 0;

export class RoomSession {
  private store: string;
  /** What the database has, as far as we know. */
  private known: RoomMe | null;
  /** Changes on their way there. */
  private waiting: { code: string; change: RoomChange }[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private subs = new Set<() => void>();
  view: View = NOTHING;

  constructor(private uid: string) {
    this.store = `room-me:${uid}`;
    this.known = readShared<RoomMe | null>(this.store, null) ?? takeOldStores();
    this.view = { ...NOTHING, me: this.known };
  }

  subscribe = (cb: () => void) => {
    this.subs.add(cb);
    return () => void this.subs.delete(cb);
  };
  private show(patch: Partial<View> = {}) {
    let me = this.known;
    for (const w of this.waiting) if (me?.code === w.code) me = w.change(me)?.me ?? me;
    this.view = { ...this.view, ...patch, me };
    this.subs.forEach((f) => f());
  }
  private keep(me: RoomMe) {
    this.known = me;
    writeShared(this.store, me);
  }

  /** Follows what your other devices do while you're in this room. */
  watch(code: string) {
    this.show({ ready: false });
    return getBackend().watchRoomMe(
      this.uid,
      (remote) => {
        const mine = this.known;
        if (!remote || (mine && remote.rev <= mine.rev)) return this.show({ ready: true });
        const here = remote.code === code && !remote.left;
        // From another room, and we never knew: that's an old one.
        if (!here && !wasIn(mine, code)) return this.show({ ready: true });
        this.keep(remote);
        this.show({ ready: true, leftCode: here ? null : code });
      },
      // No connection or no access: go on with this browser's copy.
      () => this.show({ ready: true }),
    );
  }

  /** The newest of this browser's copy and the database's. Null: you left this room on another device. */
  private newest(code: string, remote: RoomMe | null): RoomMe | null {
    const mine = this.known;
    if (remote && (!mine || remote.rev > mine.rev)) {
      if (remote.code === code && !remote.left) return remote;
      if (wasIn(mine, code)) return null;
      return freshRoomMe(code, remote.code === code ? remote.done : []);
    }
    if (mine?.code !== code) return freshRoomMe(code);
    return mine.left ? freshRoomMe(code, mine.done) : mine;
  }

  /** Runs `make` on what the database has, one after the other. Without a connection: on this browser's copy. */
  private send(
    make: (remote: RoomMe | null) => { me: RoomMe; save?: Saving; rest?: RoomBreak } | null,
  ): Promise<RoomResult> {
    const stamped = (remote: RoomMe | null) => {
      const out = make(remote);
      const rev = Math.max(Date.now(), (remote?.rev ?? 0) + 1, (this.known?.rev ?? 0) + 1);
      return out && { ...out, me: { ...out.me, rev } };
    };
    const job = this.queue.then(async () => {
      let out: ReturnType<typeof stamped> = null;
      try {
        await getBackend().changeRoomMe(this.uid, (remote) => (out = stamped(remote))?.me ?? null);
      } catch {
        out = stamped(null);
        // Sent as soon as there's a connection again.
        if (out)
          getBackend()
            .saveRoomMe(this.uid, out.me)
            .catch(() => {});
      }
      return out as ReturnType<typeof stamped>;
    });
    this.queue = job.catch(() => {});
    return job.then((out) => {
      if (out && out.me.rev > (this.known?.rev ?? 0)) this.keep(out.me);
      return { save: out?.save, rest: out?.rest };
    });
  }

  /** Does something in the room you're in. Gives back the study time and break this device has to save, if any. */
  async change(code: string, change: RoomChange): Promise<RoomResult> {
    const w = { code, change };
    if (this.known?.code !== code) this.known = freshRoomMe(code);
    this.waiting.push(w);
    this.show();
    try {
      return await this.send((remote) => {
        const base = this.newest(code, remote);
        return base && change(base);
      });
    } finally {
      this.waiting = this.waiting.filter((x) => x !== w);
      this.show();
    }
  }

  /** Into a room. Already in it on another device: then you go on with what you were doing there. */
  async enter(code: string): Promise<RoomResult> {
    const now = Date.now();
    const save = await this.send((remote) => {
      const last = remote ?? this.known;
      if (last?.code === code && !last.left) return { me: last };
      // Still in another room on another device: you're in one at a time, so that one's time is saved.
      // (One that has been counting for longer than half a day was forgotten: only until it was last changed.)
      const forgotten = now - (last?.time?.since ?? now) > LIVE_MAX_MS;
      const save = last && !last.left ? leave(now, forgotten ? 0 : undefined)(last)?.save : undefined;
      return { me: freshRoomMe(code, last?.code === code ? last.done : []), save };
    });
    this.show({ leftCode: null });
    return save;
  }
}

let current: { uid: string; session: RoomSession } | null = null;
function sessionOf(uid: string) {
  if (current?.uid !== uid) current = { uid, session: new RoomSession(uid) };
  return current.session;
}

const never = () => () => {};
export function useRoomSession(uid: string | undefined): [RoomSession | null, View] {
  const session = useMemo(() => (uid ? sessionOf(uid) : null), [uid]);
  const view = useSyncExternalStore(
    session?.subscribe ?? never,
    () => session?.view ?? NOTHING,
    () => NOTHING,
  );
  return [session, view];
}
