import type { ChapterStatus, TagColor } from "./types";

/**
 * Turns a plain-text list into courses and chapters, so a whole semester can be
 * pasted in one go (and passed around to friends). Format:
 *
 *   Course name | icon | color        (icon and color are optional)
 *   - [ready] Chapter title           ([todo], [active], [ready] or [mastered]; leave it out for To-do)
 *   - Another chapter
 *
 * Icon can be an emoji or an icon name from the icon picker, e.g. "cpu" or "flame".
 */
export interface ParsedCourse {
  name: string;
  icon: string;
  color: TagColor;
  chapters: { title: string; status: ChapterStatus }[];
  /** Left out in the text: picked for you when the course is added. */
  auto?: { icon: boolean; color: boolean };
}

const STATUS: Record<string, ChapterStatus> = {
  todo: "todo",
  "to-do": "todo",
  "to do": "todo",
  active: "active",
  bezig: "active",
  ready: "ready",
  klaar: "ready",
  mastered: "mastered",
  gekend: "mastered",
};
const COLORS: TagColor[] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

export function parseCourseText(text: string): ParsedCourse[] {
  const out: ParsedCourse[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (/^[-*•]/.test(line)) {
      const current = out[out.length - 1];
      if (!current) continue;
      let rest = line.replace(/^[-*•]\s*/, "");
      let status: ChapterStatus = "todo";
      const m = rest.match(/^\[([^\]]+)\]\s*/);
      if (m && STATUS[m[1].trim().toLowerCase()]) {
        status = STATUS[m[1].trim().toLowerCase()];
        rest = rest.slice(m[0].length);
      }
      if (rest) current.chapters.push({ title: rest, status });
      continue;
    }
    const [name, iconPart = "", colorPart = ""] = line.split("|").map((s) => s.trim());
    const color = (COLORS.includes(colorPart as TagColor) ? colorPart : "blue") as TagColor;
    let icon = iconPart || "📘";
    if (/^[a-z0-9-]+$/.test(icon)) icon = `lucide:${icon}:${color}`;
    // No icon or color given: the import picks ones that fit (see suggestCourseLook).
    out.push({
      name,
      icon,
      color,
      chapters: [],
      auto: { icon: !iconPart, color: !COLORS.includes(colorPart as TagColor) },
    });
  }
  return out.filter((c) => c.name);
}
