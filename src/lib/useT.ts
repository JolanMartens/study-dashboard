"use client";

import { useSyncExternalStore } from "react";
import { fill, getLang, lookup, type Lang, type Vars } from "./i18n";

const noop = () => () => {};
/** For parts the server renders (login, loading screen): English while hydrating, then the chosen language. */
export function useT() {
  const lang = useSyncExternalStore(noop, getLang, () => "en" as Lang);
  return (s: string, vars?: Vars) => fill(lookup(s, lang), vars);
}
