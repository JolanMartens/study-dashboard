"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Upload } from "lucide-react";
import { TAG_COLORS } from "@/lib/constants";
import { iconColor, lucideIcon, parseIcon, toPascal } from "@/lib/icons";
import type { TagColor } from "@/lib/types";
import { Icon, useIconLibrary } from "./Icon";
import { Popover } from "./ui";

const EMOJI_GROUPS: { name: string; list: string[] }[] = [
  {
    name: "Study",
    list: [
      "📘",
      "📗",
      "📕",
      "📙",
      "📓",
      "📔",
      "📒",
      "📚",
      "📖",
      "📝",
      "✏️",
      "🖊️",
      "🖍️",
      "📏",
      "📐",
      "📎",
      "🗂️",
      "📁",
      "🗃️",
      "🧾",
      "📋",
      "📌",
      "📍",
      "🎓",
      "🏫",
      "🧑‍🏫",
      "🧑‍🎓",
      "🗓️",
      "⏰",
      "⏳",
    ],
  },
  {
    name: "Science & tech",
    list: [
      "🧮",
      "🧪",
      "🧫",
      "🧬",
      "🔬",
      "🔭",
      "⚗️",
      "🧲",
      "⚡",
      "🔋",
      "🔌",
      "💡",
      "🔥",
      "💧",
      "🌡️",
      "⚙️",
      "🔧",
      "🔩",
      "🛠️",
      "🏗️",
      "🤖",
      "💻",
      "🖥️",
      "⌨️",
      "🖱️",
      "💾",
      "📡",
      "🛰️",
      "🌐",
      "📶",
      "📊",
      "📈",
      "📉",
      "💶",
      "💰",
      "🏦",
      "⚖️",
      "🧠",
      "🫀",
      "💊",
    ],
  },
  {
    name: "Life",
    list: [
      "🏠",
      "🧹",
      "🧺",
      "🛒",
      "🍳",
      "🍕",
      "☕",
      "🎁",
      "🎉",
      "💌",
      "📷",
      "🎧",
      "🎵",
      "🎸",
      "🎮",
      "🎨",
      "🏃",
      "🚴",
      "🏋️",
      "⚽",
      "🏀",
      "🎾",
      "🧘",
      "✈️",
      "🚗",
      "🚆",
      "🌍",
      "🏖️",
      "⛰️",
      "🌱",
      "🐶",
      "🐱",
      "❤️",
      "💪",
      "😴",
      "🧳",
    ],
  },
  {
    name: "Symbols",
    list: [
      "⭐",
      "🌟",
      "✨",
      "🚀",
      "🎯",
      "🏆",
      "🥇",
      "✅",
      "☑️",
      "❌",
      "⚠️",
      "❗",
      "❓",
      "💬",
      "🔔",
      "🔒",
      "🔑",
      "🧩",
      "🔗",
      "🏷️",
      "🟥",
      "🟧",
      "🟨",
      "🟩",
      "🟦",
      "🟪",
      "⬛",
      "⬜",
      "🔴",
      "🟢",
      "🔵",
      "🟡",
    ],
  },
];

type Tab = "emoji" | "icons" | "upload";

/**
 * Notion-style icon picker: emoji, a searchable icon library with colors, or your own picture.
 * The chosen icon is saved as one string (see src/lib/icons.ts).
 */
export function IconPicker({
  value,
  onChange,
  size = "md",
}: {
  value: string;
  onChange: (v: string) => void;
  size?: "sm" | "md";
}) {
  const current = parseIcon(value);
  return (
    <Popover
      width={340}
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          title="Change icon"
          className={`flex shrink-0 items-center justify-center rounded-md border border-line hover:bg-hover ${
            size === "sm" ? "h-8 w-8" : "h-9 w-11"
          }`}
        >
          <Icon value={value || "📌"} size={size === "sm" ? 16 : 20} />
        </button>
      )}
    >
      {(close) => (
        <PickerPanel
          initialTab={current.kind === "lucide" ? "icons" : current.kind === "image" ? "upload" : "emoji"}
          initialColor={current.kind === "lucide" ? current.color : "default"}
          onPick={(v) => {
            onChange(v);
            close();
          }}
        />
      )}
    </Popover>
  );
}

function PickerPanel({
  initialTab,
  initialColor,
  onPick,
}: {
  initialTab: Tab;
  initialColor: TagColor | "default";
  onPick: (v: string) => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <div>
      <div className="mb-2 flex gap-1 border-b border-line px-1">
        {(["emoji", "icons", "upload"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-2 py-1.5 text-sm capitalize ${
              tab === t ? "border-text font-medium" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {t === "emoji" ? "Emoji" : t === "icons" ? "Icons" : "Upload"}
          </button>
        ))}
      </div>
      {tab === "emoji" && <EmojiTab onPick={onPick} />}
      {tab === "icons" && <IconsTab initialColor={initialColor} onPick={onPick} />}
      {tab === "upload" && <UploadTab onPick={onPick} />}
    </div>
  );
}

function EmojiTab({ onPick }: { onPick: (v: string) => void }) {
  return (
    <div>
      <div className="max-h-64 overflow-y-auto px-1">
        {EMOJI_GROUPS.map((g) => (
          <div key={g.name} className="mb-2">
            <div className="mb-1 text-xs font-medium text-muted">{g.name}</div>
            <div className="grid grid-cols-9 gap-0.5">
              {g.list.map((e) => (
                <button
                  key={e}
                  type="button"
                  className="rounded p-1 text-xl leading-none hover:bg-hover"
                  onClick={() => onPick(e)}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <input
        className="input mt-2"
        placeholder="Or paste any emoji and press Enter"
        maxLength={12}
        onKeyDown={(ev) => {
          if (ev.key === "Enter") {
            const v = (ev.target as HTMLInputElement).value.trim();
            if (v) onPick(v);
          }
        }}
      />
    </div>
  );
}

type Tags = Record<string, string[]>;
let tagsCache: Tags | null = null;

function IconsTab({ initialColor, onPick }: { initialColor: TagColor | "default"; onPick: (v: string) => void }) {
  const lib = useIconLibrary();
  const [tags, setTags] = useState<Tags | null>(tagsCache);
  const [query, setQuery] = useState("");
  const [color, setColor] = useState<TagColor | "default">(initialColor);

  useEffect(() => {
    if (tags) return;
    import("@/lib/icon-tags.json").then((m) => {
      tagsCache = m.default as Tags;
      setTags(tagsCache);
    });
  }, [tags]);

  const results = useMemo(() => {
    if (!tags) return [];
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const names = Object.keys(tags);
    if (!words.length) return names.slice(0, 120);
    const scored: [string, number][] = [];
    for (const name of names) {
      const hay = name.replace(/-/g, " ");
      let score = 0;
      for (const w of words) {
        if (hay.startsWith(w)) score += 3;
        else if (hay.includes(w)) score += 2;
        else if (tags[name].some((t) => t.includes(w))) score += 1;
        else {
          score = -1;
          break;
        }
      }
      if (score > 0) scored.push([name, score]);
    }
    return scored
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
      .slice(0, 120)
      .map(([n]) => n);
  }, [tags, query]);

  return (
    <div>
      <div className="relative mb-2">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          className="input pl-8"
          placeholder="Search icons, e.g. book, network, flask"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="mb-2 flex flex-wrap gap-1 px-0.5">
        {(["default", ...TAG_COLORS] as (TagColor | "default")[]).map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => setColor(c)}
            className={`h-5 w-5 rounded-full border-2 ${color === c ? "border-text" : "border-transparent"}`}
            style={{ background: iconColor(c) }}
          />
        ))}
      </div>
      <div className="grid max-h-56 grid-cols-9 gap-0.5 overflow-y-auto">
        {!lib || !tags ? (
          <p className="col-span-9 py-6 text-center text-sm text-muted">Loading icons…</p>
        ) : results.length === 0 ? (
          <p className="col-span-9 py-6 text-center text-sm text-muted">No icons found.</p>
        ) : (
          results.map((name) => {
            const Cmp = lib[toPascal(name)];
            if (!Cmp) return null;
            return (
              <button
                key={name}
                type="button"
                title={name}
                className="flex h-8 items-center justify-center rounded hover:bg-hover"
                onClick={() => onPick(lucideIcon(name, color))}
              >
                <Cmp size={18} color={iconColor(color)} className="user-icon" />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Shrinks an uploaded picture to a small square-ish PNG (keeps transparency). */
async function toIconDataUrl(file: File, max = 96): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

function UploadTab({ onPick }: { onPick: (v: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="p-2 text-center">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-line p-6 text-sm text-muted hover:bg-hover">
        <Upload size={20} />
        Choose an image
        <span className="text-xs">PNG with a transparent background works best</span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              onPick("img:" + (await toIconDataUrl(f)));
            } catch {
              setErr("Could not read that image.");
            }
          }}
        />
      </label>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}
