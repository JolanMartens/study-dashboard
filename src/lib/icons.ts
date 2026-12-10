import { isCustomColor } from "@/lib/constants";
import type { TagColor } from "./types";

/*
 * An icon is stored as one string:
 *   "📘"                          an emoji
 *   "lucide:graduation-cap:blue"  an icon from the Lucide library, with a color
 *   "tabler:lungs:#7b1e3a"        an icon from the Tabler library, with a color (named or "#rrggbb")
 *   "img:data:image/png;base64,…" an uploaded picture
 */
export type IconSet = "lucide" | "tabler";
export type IconColor = TagColor | "default";
export type ParsedIcon =
  | { kind: "emoji"; value: string }
  | { kind: "lucide"; name: string; color: IconColor }
  | { kind: "tabler"; name: string; color: IconColor }
  | { kind: "image"; src: string };

export function parseIcon(v: string | null | undefined): ParsedIcon {
  if (!v) return { kind: "emoji", value: "" };
  if (v.startsWith("img:")) return { kind: "image", src: v.slice(4) };
  if (v.startsWith("lucide:") || v.startsWith("tabler:")) {
    const [set, name, color] = v.split(":");
    return { kind: set as "lucide", name, color: (color as TagColor) || "default" } as ParsedIcon;
  }
  return { kind: "emoji", value: v };
}

export const libIcon = (set: IconSet, name: string, color: IconColor) => `${set}:${name}:${color}`;

/** The same library icon in another color. Emoji and pictures keep their own colors. */
export function recolorIcon(v: string, color: IconColor): string {
  const p = parseIcon(v);
  return p.kind === "lucide" || p.kind === "tabler" ? libIcon(p.kind, p.name, color) : v;
}
export const lucideIcon = (name: string, color: IconColor) => libIcon("lucide", name, color);

/** Icons in your own color use it as is; named colors follow the theme. */
export const iconColor = (c: IconColor) =>
  c === "default" ? "var(--muted)" : isCustomColor(c) ? c : `var(--tag-${c}-fg)`;

export const toPascal = (kebab: string) =>
  kebab
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
