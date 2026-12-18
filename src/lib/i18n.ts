// Translations. English is the default and the key: every text in the app is written in English and passed
// through t(), which looks it up in the dictionary of the chosen language (English text comes back as is when a
// translation is missing). Placeholders look like {name} and are filled from the vars you pass.
//
// The language is chosen in Settings, kept on this device (localStorage) and in your profile, and read once when
// the app loads. Changing it reloads the page, so texts made when a file loads (lists of options and such) are
// in the right language too.
import { createElement, Fragment, type ReactNode } from "react";
import { NL } from "./locales/nl";

export type Lang = "en" | "nl";
export const LANGUAGES: { id: Lang; label: string; flag: string }[] = [
  { id: "en", label: "English", flag: "🇬🇧" },
  { id: "nl", label: "Nederlands", flag: "🇳🇱" },
];

const KEY = "sd-lang";
const DICTS: Record<Lang, Record<string, string> | null> = { en: null, nl: NL };

function readStored(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const v = localStorage.getItem(KEY);
    return v === "nl" ? "nl" : "en";
  } catch {
    return "en";
  }
}

/** The app's language. Always English on the server, so the first render matches what the server sent. */
let current: Lang = readStored();

export function getLang(): Lang {
  return current;
}

/** Locale for dates and times in the chosen language. */
export function dateLocale(): string {
  return current === "nl" ? "nl-NL" : "en-GB";
}

export type Vars = Record<string, string | number | null | undefined>;

export function lookup(s: string, lang: Lang) {
  const d = DICTS[lang];
  return (d && d[s]) || s;
}

export function fill(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m));
}

/** Translate an English text. */
export function t(s: string, vars?: Vars): string {
  return fill(lookup(s, current), vars);
}

/** Translate an English text whose placeholders can be React elements (links, bold text, icons). */
export function tx(s: string, vars: Record<string, ReactNode>): ReactNode {
  const out = lookup(s, current);
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of out.matchAll(/\{(\w+)\}/g)) {
    if (!(m[1] in vars)) continue;
    if (m.index! > last) parts.push(out.slice(last, m.index));
    parts.push(vars[m[1]]);
    last = m.index! + m[0].length;
  }
  if (last < out.length) parts.push(out.slice(last));
  return createElement(Fragment, null, ...parts);
}

/** Save the language on this device and reload so every text switches. */
export function setLanguage(lang: Lang, reload = true) {
  if (lang === current) return;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Can't keep it on this device (private mode): switch the texts made from now on, without a reload that would
    // only bring English back.
    current = lang;
    return;
  }
  current = lang;
  if (reload) window.location.reload();
}
