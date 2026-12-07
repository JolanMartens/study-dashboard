import type { TagColor } from "./types";

/*
 * An icon is stored as one string:
 *   "📘"                          an emoji
 *   "lucide:graduation-cap:blue"  an icon from the icon library, with a color
 *   "img:data:image/png;base64,…" an uploaded picture
 */
export type ParsedIcon =
  | { kind: "emoji"; value: string }
  | { kind: "lucide"; name: string; color: TagColor | "default" }
  | { kind: "image"; src: string };

export function parseIcon(v: string | null | undefined): ParsedIcon {
  if (!v) return { kind: "emoji", value: "" };
  if (v.startsWith("img:")) return { kind: "image", src: v.slice(4) };
  if (v.startsWith("lucide:")) {
    const [, name, color] = v.split(":");
    return { kind: "lucide", name, color: (color as TagColor) || "default" };
  }
  return { kind: "emoji", value: v };
}

export const lucideIcon = (name: string, color: TagColor | "default") => `lucide:${name}:${color}`;

export const iconColor = (c: TagColor | "default") => (c === "default" ? "var(--muted)" : `var(--tag-${c}-fg)`);

export const toPascal = (kebab: string) =>
  kebab
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
