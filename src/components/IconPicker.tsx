"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search, Upload } from "lucide-react";
import { TAG_COLORS, isCustomColor } from "@/lib/constants";
import { iconColor, libIcon, parseIcon, toPascal, type IconColor, type IconSet } from "@/lib/icons";
import type { TagColor } from "@/lib/types";
import { Icon, TablerSvg, loadTablerChunk, useIconLibrary, useTablerIcon } from "./Icon";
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
    name: "Body & health",
    list: "🫁 🫀 🧠 🦷 🦴 👁️ 👂 👃 👅 🦵 🦶 💪 🩺 💊 💉 🩸 🩹 🩻 🩼 🧬 🦠 🏥 ⚕️ 🧑‍⚕️ 🧑‍🔬 😷 🤒 🧘 🥗 💤".split(" "),
  },
  {
    name: "Math & money",
    list: "➕ ➖ ✖️ ➗ 🟰 ♾️ 💯 🔢 📈 📉 📊 💰 💶 💵 💳 🏦 🪙 📐 📏 🧮 ⚖️ 🗳️ 🏛️ 📜 🧾".split(" "),
  },
  {
    name: "Languages & arts",
    list: "🗣️ 💬 🔤 🔠 🈯 🇧🇪 🇳🇱 🇫🇷 🇩🇪 🇬🇧 🇪🇸 🇮🇹 🇨🇳 🇯🇵 🎭 🎨 🖌️ 🎼 🎹 🎻 🎺 🥁 🎬 📸 📰 ✍️ 🖋️ 📯".split(" "),
  },
  {
    name: "Nature & earth",
    list: "🌍 🌎 🌏 🗺️ 🧭 🌋 🏔️ 🌊 🌦️ ☀️ 🌙 🪐 ☄️ 🌳 🌵 🍀 🌸 🐝 🦋 🐟 🐸 🦖 🪨 💎 🧊 🌪️".split(" "),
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
    name: "Engineering & lab",
    list: "⚙️ 🔩 🔧 🪛 🔨 ⚒️ 🛠️ 🪚 🧰 🧲 🔌 🔋 🪫 💡 🔦 🕯️ 🧯 🛢️ ⛽ 🏗️ 🏭 🌉 🗼 🚧 🦺 ⛓️ 🪝 🧪 ⚗️ 🧫 🔬 🔭 📡 🛰️ 🚀 🛸 ☢️ ☣️ 🌡️ ⚡ 🔥 💧 🌀 🧱 🪜 ⚖️".split(
      " ",
    ),
  },
  {
    name: "Computers & code",
    list: "💻 🖥️ 🖨️ ⌨️ 🖱️ 🖲️ 💽 💾 💿 📀 🧮 📱 📲 ☎️ 📟 📠 🔋 🔌 🕹️ 🤖 👾 🧑‍💻 👩‍💻 👨‍💻 🌐 🔐 🔏 🔑 🗝️ 🛡️ 🐛 🐞 🧩 🗄️ 📶 🛜 📳 🔍 🔎 ⏯️ 🔁 🔂 ♻️".split(
      " ",
    ),
  },
  {
    name: "Food & drinks",
    list: "🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥕 🌽 🌶️ 🫑 🥔 🧄 🧅 🍞 🥐 🥨 🧀 🥚 🍳 🥞 🧇 🥓 🍔 🍟 🌭 🌮 🌯 🥙 🍝 🍜 🍣 🍱 🥟 🍦 🍩 🍪 🎂 🍫 🍬 🍿 ☕ 🍵 🧋 🥤 🧃 🍺 🍷 🥂".split(
      " ",
    ),
  },
  {
    name: "Animals",
    list: "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪲 🐞 🦋 🐌 🐛 🐜 🦗 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦀 🐡 🐠 🐟 🐬 🐳 🦈 🐊 🦓 🦒 🐘 🦛 🦏 🐪 🦘 🦥 🦦 🦔 🐾".split(
      " ",
    ),
  },
  {
    name: "Sports & hobbies",
    list: "⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🥏 🎱 🏓 🏸 🏒 🏑 🥍 🏏 🪃 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🛹 🛼 ⛸️ 🎿 🏂 🏊 🚣 🧗 🚵 🤸 🤺 🏇 ♟️ 🎲 🧩 🎯 🎳 🎮 🃏 🀄 🎰 🧶 🧵 🪡 🪴 📷 🎤 🎧 🎷 🪕 🪗 🥁".split(
      " ",
    ),
  },
  {
    name: "Travel & places",
    list: "🚗 🚕 🚌 🚎 🏎️ 🚓 🚑 🚒 🚚 🚜 🛵 🏍️ 🚲 🛴 🚂 🚆 🚇 🚊 🚝 ✈️ 🛫 🛬 🚁 ⛵ 🚤 🛳️ ⚓ 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🏕️ ⛺ 🏝️ 🏜️ 🌋 🗻 🏙️ 🌃 🌉 🏡 🏢 🏬 🏛️ ⛪ 🕌 🛕 ⛩️ 🗿".split(
      " ",
    ),
  },
  {
    name: "Faces & feelings",
    list: "😀 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😎 🤓 🧐 🤔 🤨 😐 😑 😶 🙄 😏 😬 😮‍💨 😌 😔 😪 😴 🥱 😵 🤯 🥳 🥺 😢 😭 😤 😡 🤬 😱 😨 😰 🤗 🤫 🤭 🫡 🫠 💀 👻 🤡 💩 👍 👎 👏 🙌 🙏 ✌️ 🤞 💪".split(
      " ",
    ),
  },
  {
    name: "Weather & sky",
    list: "☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 🌪️ 🌫️ 🌈 ☔ ⚡ 🌙 🌛 🌜 🌝 🌚 🌕 🌗 🌑 ⭐ 🌟 🌠 🌌 ☄️ 🪐 🌍".split(
      " ",
    ),
  },
  {
    name: "Flags",
    list: "🏳️ 🏴 🏁 🚩 🏳️‍🌈 🇪🇺 🇺🇳 🇧🇪 🇳🇱 🇱🇺 🇫🇷 🇩🇪 🇬🇧 🇮🇪 🇪🇸 🇵🇹 🇮🇹 🇨🇭 🇦🇹 🇩🇰 🇸🇪 🇳🇴 🇫🇮 🇮🇸 🇵🇱 🇨🇿 🇬🇷 🇹🇷 🇺🇦 🇺🇸 🇨🇦 🇲🇽 🇧🇷 🇦🇷 🇨🇳 🇯🇵 🇰🇷 🇮🇳 🇦🇺 🇿🇦 🇲🇦 🇪🇬".split(
      " ",
    ),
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

// ---------------------------------------------------------------------
// Recently used (kept in this browser)
// ---------------------------------------------------------------------

const RECENT_KEY = "recent-icons";
function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function remember(v: string) {
  if (v.startsWith("img:")) return; // pictures are big; they stay out of the list
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([v, ...readRecent().filter((x) => x !== v)].slice(0, 18)));
  } catch {}
}

function RecentRow({ onPick }: { onPick: (v: string) => void }) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    const t = setTimeout(() => setRecent(readRecent()), 0);
    return () => clearTimeout(t);
  }, []);
  if (!recent.length) return null;
  return (
    <div className="mb-2 px-1">
      <div className="mb-1 text-xs font-medium text-muted">Recently used</div>
      <div className="grid grid-cols-9 gap-0.5">
        {recent.map((v) => (
          <button
            key={v}
            type="button"
            className="flex h-8 items-center justify-center rounded hover:bg-hover"
            onClick={() => onPick(v)}
            title="Use again"
          >
            <Icon value={v} size={18} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Notion-style icon picker: emoji, two searchable icon libraries (Lucide and Tabler) with colors,
 * or your own picture. The chosen icon is saved as one string (see src/lib/icons.ts).
 */
export function IconPicker({
  value,
  onChange,
  size = "md",
  fixedColor,
}: {
  value: string;
  onChange: (v: string) => void;
  size?: "sm" | "md";
  /** Icons always get this color (for example a course's color) and the color row is hidden. */
  fixedColor?: IconColor;
}) {
  const current = parseIcon(value);
  return (
    <Popover
      width={360}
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
          initialTab={current.kind === "emoji" ? "emoji" : current.kind === "image" ? "upload" : "icons"}
          initialColor={
            fixedColor ?? (current.kind === "lucide" || current.kind === "tabler" ? current.color : "default")
          }
          fixedColor={!!fixedColor}
          onPick={(v) => {
            remember(v);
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
  fixedColor,
  onPick,
}: {
  initialTab: Tab;
  initialColor: IconColor;
  fixedColor?: boolean;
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
      {tab !== "upload" && <RecentRow onPick={onPick} />}
      {tab === "emoji" && <EmojiTab onPick={onPick} />}
      {tab === "icons" && <IconsTab initialColor={initialColor} fixedColor={fixedColor} onPick={onPick} />}
      {tab === "upload" && <UploadTab onPick={onPick} />}
    </div>
  );
}

/** Small buttons that jump to a section. */
function SectionChips({ names, active, onPick }: { names: string[]; active: string; onPick: (n: string) => void }) {
  // No visible scrollbar (it covered the chips on Windows). Scroll with the arrows, the mouse wheel or a swipe.
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: true });
  const measure = () => {
    const el = row.current;
    if (el) setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const t = setTimeout(measure, 0);
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(t);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);
  const nudge = (dir: number) => row.current?.scrollBy({ left: dir * 160, behavior: "smooth" });
  return (
    <div className="relative mb-2 flex items-center">
      {edges.left && (
        <button
          type="button"
          aria-label="More sections to the left"
          onClick={() => nudge(-1)}
          className="absolute left-0 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sm hover:text-text"
        >
          <ChevronLeft size={13} />
        </button>
      )}
      <div
        ref={row}
        onScroll={measure}
        className="flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {names.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            className={`shrink-0 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${
              active === n ? "border-accent bg-hover text-text" : "border-line text-muted hover:text-text"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      {edges.right && (
        <button
          type="button"
          aria-label="More sections to the right"
          onClick={() => nudge(1)}
          className="absolute right-0 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sm hover:text-text"
        >
          <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
}

function EmojiTab({ onPick }: { onPick: (v: string) => void }) {
  const [active, setActive] = useState(EMOJI_GROUPS[0].name);
  const scroller = useRef<HTMLDivElement>(null);
  const jump = (name: string) => {
    setActive(name);
    const el = scroller.current?.querySelector<HTMLElement>(`[data-group="${name}"]`);
    if (el && scroller.current)
      scroller.current.scrollTo({ top: el.offsetTop - scroller.current.offsetTop, behavior: "smooth" });
  };
  return (
    <div>
      <SectionChips names={EMOJI_GROUPS.map((g) => g.name)} active={active} onPick={jump} />
      <div ref={scroller} className="relative max-h-60 overflow-y-auto px-1">
        {EMOJI_GROUPS.map((g) => (
          <div key={g.name} className="mb-2" data-group={g.name}>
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

// ---------------------------------------------------------------------
// Icon libraries: Lucide (search words from icon-tags.json) and Tabler (src/lib/tabler)
// ---------------------------------------------------------------------

type Tags = Record<string, string[]>;
interface TablerMeta {
  categories: string[];
  icons: [string, number, string][];
}
let tagsCache: Tags | null = null;
let tablerMetaCache: TablerMeta | null = null;

/** Handy picks for school subjects, shown first. Names that don't exist are skipped. */
const STUDY_PICKS: [IconSet, string][] = [
  ["lucide", "book-open"],
  ["lucide", "graduation-cap"],
  ["lucide", "notebook-pen"],
  ["lucide", "library"],
  ["lucide", "pencil-ruler"],
  ["lucide", "calculator"],
  ["lucide", "sigma"],
  ["lucide", "pi"],
  ["tabler", "math-function"],
  ["tabler", "math-integral"],
  ["lucide", "chart-line"],
  ["lucide", "flask-conical"],
  ["lucide", "atom"],
  ["lucide", "dna"],
  ["lucide", "microscope"],
  ["lucide", "telescope"],
  ["lucide", "magnet"],
  ["lucide", "zap"],
  ["tabler", "lungs"],
  ["lucide", "brain"],
  ["lucide", "heart-pulse"],
  ["lucide", "stethoscope"],
  ["lucide", "bone"],
  ["lucide", "pill"],
  ["lucide", "syringe"],
  ["tabler", "dental"],
  ["tabler", "virus"],
  ["tabler", "first-aid-kit"],
  ["lucide", "leaf"],
  ["lucide", "sprout"],
  ["lucide", "globe"],
  ["lucide", "mountain"],
  ["lucide", "languages"],
  ["lucide", "book-a"],
  ["lucide", "landmark"],
  ["lucide", "scale"],
  ["lucide", "gavel"],
  ["lucide", "briefcase"],
  ["lucide", "piggy-bank"],
  ["lucide", "code"],
  ["lucide", "terminal"],
  ["lucide", "cpu"],
  ["lucide", "server"],
  ["lucide", "network"],
  ["lucide", "database"],
  ["lucide", "radio-tower"],
  ["lucide", "cog"],
  ["lucide", "wrench"],
  ["tabler", "building-factory"],
  ["lucide", "palette"],
  ["tabler", "music"],
  ["lucide", "camera"],
  ["lucide", "theater"],
  ["lucide", "dumbbell"],
  ["lucide", "trophy"],
  ["lucide", "users"],
  ["tabler", "ear"],
];
const PICKS = "Study picks";

/** More specific icons: engineering, circuits, computer science, maths, nature and hobbies. */
const NICHE_PICKS: [IconSet, string][] = [
  ["lucide", "circuit-board"],
  ["lucide", "cable"],
  ["lucide", "battery-charging"],
  ["lucide", "antenna"],
  ["lucide", "satellite"],
  ["lucide", "rocket"],
  ["lucide", "orbit"],
  ["lucide", "radiation"],
  ["lucide", "biohazard"],
  ["lucide", "thermometer-sun"],
  ["lucide", "wind"],
  ["lucide", "droplets"],
  ["lucide", "flame"],
  ["lucide", "snowflake"],
  ["lucide", "test-tube-diagonal"],
  ["lucide", "test-tubes"],
  ["lucide", "pipette"],
  ["lucide", "scan-eye"],
  ["lucide", "bug"],
  ["lucide", "binary"],
  ["lucide", "braces"],
  ["lucide", "git-branch"],
  ["lucide", "hard-drive"],
  ["lucide", "router"],
  ["lucide", "wifi"],
  ["lucide", "drafting-compass"],
  ["lucide", "shapes"],
  ["lucide", "radical"],
  ["lucide", "omega"],
  ["lucide", "infinity"],
  ["lucide", "percent"],
  ["lucide", "variable"],
  ["lucide", "chart-scatter"],
  ["lucide", "chart-candlestick"],
  ["lucide", "chart-pie"],
  ["lucide", "workflow"],
  ["lucide", "factory"],
  ["lucide", "hammer"],
  ["lucide", "pickaxe"],
  ["lucide", "construction"],
  ["lucide", "hard-hat"],
  ["lucide", "plane"],
  ["lucide", "train-front"],
  ["lucide", "ship"],
  ["lucide", "tractor"],
  ["lucide", "wheat"],
  ["lucide", "microchip"],
  ["lucide", "memory-stick"],
  ["lucide", "usb"],
  ["lucide", "bot"],
  ["lucide", "brain-circuit"],
  ["lucide", "scroll"],
  ["lucide", "feather"],
  ["lucide", "quote"],
  ["lucide", "pilcrow"],
  ["lucide", "notebook-tabs"],
  ["lucide", "sticky-note"],
  ["lucide", "highlighter"],
  ["lucide", "eraser"],
  ["lucide", "presentation"],
  ["lucide", "projector"],
  ["lucide", "school"],
  ["lucide", "backpack"],
  ["lucide", "award"],
  ["lucide", "medal"],
  ["lucide", "hourglass"],
  ["lucide", "glasses"],
  ["lucide", "baby"],
  ["lucide", "paw-print"],
  ["lucide", "bird"],
  ["lucide", "fish"],
  ["lucide", "rabbit"],
  ["lucide", "turtle"],
  ["lucide", "squirrel"],
  ["lucide", "shell"],
  ["lucide", "tree-pine"],
  ["lucide", "mountain-snow"],
  ["lucide", "cloud-lightning"],
  ["lucide", "tornado"],
  ["lucide", "gem"],
  ["lucide", "hexagon"],
  ["tabler", "volcano"],
  ["tabler", "wave-sine"],
  ["tabler", "circuit-diode"],
  ["tabler", "circuit-resistor"],
  ["tabler", "circuit-capacitor"],
  ["tabler", "circuit-ground"],
  ["tabler", "circuit-battery"],
  ["tabler", "circuit-switch-open"],
  ["tabler", "circuit-motor"],
  ["tabler", "circuit-voltmeter"],
  ["tabler", "circuit-ammeter"],
  ["tabler", "cell"],
  ["tabler", "dna-2"],
  ["tabler", "flask-2"],
  ["tabler", "atom-2"],
  ["tabler", "planet"],
  ["tabler", "meteor"],
  ["tabler", "windmill"],
  ["tabler", "solar-panel"],
  ["tabler", "solar-electricity"],
  ["tabler", "engine"],
  ["tabler", "gauge"],
  ["tabler", "tools"],
  ["tabler", "ruler-measure"],
  ["tabler", "triangle-square-circle"],
  ["tabler", "geometry"],
  ["tabler", "math-symbols"],
  ["tabler", "math-pi"],
  ["tabler", "math-sin"],
  ["tabler", "math-cos"],
  ["tabler", "math-x-plus-y"],
  ["tabler", "matrix"],
  ["tabler", "sum"],
  ["tabler", "vector"],
  ["tabler", "vector-triangle"],
  ["tabler", "chart-dots-3"],
  ["tabler", "function"],
  ["tabler", "prompt"],
  ["tabler", "api"],
  ["tabler", "binary-tree"],
  ["tabler", "binary-tree-2"],
  ["tabler", "hierarchy-3"],
  ["tabler", "topology-star-3"],
  ["tabler", "network"],
  ["tabler", "server-2"],
  ["tabler", "cloud-computing"],
  ["tabler", "lock-access"],
  ["tabler", "shield-lock"],
  ["tabler", "fingerprint"],
  ["tabler", "robot"],
  ["tabler", "crane"],
  ["tabler", "bulldozer"],
  ["tabler", "building-bridge"],
  ["tabler", "building-skyscraper"],
  ["tabler", "pyramid"],
  ["tabler", "sphere"],
  ["tabler", "cube"],
  ["tabler", "cone"],
  ["tabler", "cylinder"],
  ["tabler", "ripple"],
  ["tabler", "wind-electricity"],
  ["tabler", "temperature"],
  ["tabler", "plant-2"],
  ["tabler", "mushroom"],
  ["tabler", "butterfly"],
  ["tabler", "fish-bone"],
  ["tabler", "paw"],
  ["tabler", "heartbeat"],
  ["tabler", "virus-search"],
  ["tabler", "vaccine"],
  ["tabler", "chess"],
  ["tabler", "chess-knight"],
  ["tabler", "cards"],
  ["tabler", "dice-5"],
  ["tabler", "typography"],
  ["tabler", "alphabet-greek"],
  ["tabler", "alphabet-latin"],
  ["tabler", "language-hiragana"],
  ["tabler", "language-katakana"],
  ["tabler", "books"],
  ["tabler", "certificate"],
  ["tabler", "calendar-stats"],
  ["tabler", "report-analytics"],
  ["tabler", "presentation-analytics"],
  ["tabler", "businessplan"],
  ["tabler", "coin-euro"],
  ["tabler", "moneybag"],
  ["tabler", "license"],
  ["tabler", "world-pin"],
  ["tabler", "map-2"],
];
const NICHE = "Niche picks";

function IconsTab({
  initialColor,
  fixedColor,
  onPick,
}: {
  initialColor: IconColor;
  fixedColor?: boolean;
  onPick: (v: string) => void;
}) {
  const lib = useIconLibrary();
  const [tags, setTags] = useState<Tags | null>(tagsCache);
  const [tabler, setTabler] = useState<TablerMeta | null>(tablerMetaCache);
  const [query, setQuery] = useState("");
  const [color, setColor] = useState<IconColor>(initialColor);
  const [section, setSection] = useState(PICKS);

  useEffect(() => {
    if (!tags)
      import("@/lib/icon-tags.json").then((m) => {
        tagsCache = m.default as Tags;
        setTags(tagsCache);
      });
    if (!tabler)
      import("@/lib/tabler/meta.json").then((m) => {
        tablerMetaCache = m.default as unknown as TablerMeta;
        setTabler(tablerMetaCache);
      });
  }, [tags, tabler]);

  const results = useMemo((): [IconSet, string][] => {
    if (!tags || !tabler) return [];
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      if (section === PICKS) return STUDY_PICKS.filter(([set, n]) => (set === "lucide" ? !!tags[n] : true));
      if (section === NICHE) return NICHE_PICKS.filter(([set, n]) => (set === "lucide" ? !!tags[n] : true));
      const ci = tabler.categories.indexOf(section);
      return tabler.icons.filter((i) => i[1] === ci).map((i) => ["tabler", i[0]] as [IconSet, string]);
    }
    const score = (name: string, words2: string[], tagText: string) => {
      const hay = name.replace(/-/g, " ");
      let sc = 0;
      for (const w of words2) {
        if (hay.startsWith(w)) sc += 3;
        else if (hay.includes(w)) sc += 2;
        else if (tagText.includes(w)) sc += 1;
        else return -1;
      }
      return sc;
    };
    const scored: [IconSet, string, number][] = [];
    for (const name of Object.keys(tags)) {
      const sc = score(name, words, tags[name].join(" "));
      if (sc > 0) scored.push(["lucide", name, sc + 0.5]); // Lucide first when both match
    }
    const lucideNames = new Set(Object.keys(tags));
    for (const [name, , t] of tabler.icons) {
      if (lucideNames.has(name)) continue; // same icon in both libraries: show it once
      const sc = score(name, words, t);
      if (sc > 0) scored.push(["tabler", name, sc]);
    }
    return scored
      .sort((a, b) => b[2] - a[2] || a[1].length - b[1].length)
      .slice(0, 180)
      .map(([set, n]) => [set, n]);
  }, [tags, tabler, query, section]);

  // Preload the Tabler chunks of what's on screen, so the grid fills at once.
  const [, setLoaded] = useState(0);
  useEffect(() => {
    const first = new Set(results.filter(([set]) => set === "tabler").map(([, n]) => n));
    let alive = true;
    Promise.all([...first].map((n) => loadTablerChunk(n))).then(() => alive && setLoaded((x) => x + 1));
    return () => {
      alive = false;
    };
  }, [results]);

  const sections = tabler ? [PICKS, NICHE, ...tabler.categories] : [PICKS, NICHE];
  const shown = iconColor(color);

  return (
    <div>
      <div className="relative mb-2">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          className="input pl-8"
          placeholder="Search 6,000+ icons, e.g. lungs, network, flask"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {fixedColor ? (
        <p className="mb-2 px-0.5 text-xs text-muted">Icons take the course color. Change it under Color.</p>
      ) : (
        <div className="mb-2 px-0.5">
          <IconColorRow value={color} onChange={setColor} />
        </div>
      )}
      {!query.trim() && <SectionChips names={sections} active={section} onPick={setSection} />}
      <div className="grid max-h-56 grid-cols-9 gap-0.5 overflow-y-auto">
        {!lib || !tags || !tabler ? (
          <p className="col-span-9 py-6 text-center text-sm text-muted">Loading icons…</p>
        ) : results.length === 0 ? (
          <p className="col-span-9 py-6 text-center text-sm text-muted">No icons found.</p>
        ) : (
          results.map(([set, name]) => (
            <IconCell
              key={set + name}
              set={set}
              name={name}
              color={shown}
              onClick={() => onPick(libIcon(set, name, color))}
            />
          ))
        )}
      </div>
    </div>
  );
}

function IconCell({ set, name, color, onClick }: { set: IconSet; name: string; color: string; onClick: () => void }) {
  const lib = useIconLibrary(set === "lucide");
  const nodes = useTablerIcon(set === "tabler" ? name : null);
  const Cmp = set === "lucide" ? lib?.[toPascal(name)] : null;
  if (set === "lucide" && lib && !Cmp) return null;
  return (
    <button
      type="button"
      title={name.replace(/-/g, " ")}
      className="flex h-8 items-center justify-center rounded hover:bg-hover"
      onClick={onClick}
    >
      {Cmp ? (
        <Cmp size={18} color={color} className="user-icon" />
      ) : nodes ? (
        <TablerSvg nodes={nodes} size={18} color={color} />
      ) : null}
    </button>
  );
}

/** Default, the theme's named colors, and your own color. */
function IconColorRow({ value, onChange }: { value: IconColor; onChange: (c: IconColor) => void }) {
  const custom = isCustomColor(value) ? value : null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(["default", ...TAG_COLORS] as IconColor[]).map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          onClick={() => onChange(c)}
          className={`h-5 w-5 rounded-full border-2 ${value === c ? "border-text" : "border-transparent"}`}
          style={{ background: iconColor(c) }}
        />
      ))}
      <label
        title="Pick your own color"
        className={`relative flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-2 ${
          custom ? "border-text" : "border-dashed border-line"
        }`}
        style={custom ? { background: custom } : undefined}
      >
        {!custom && <Plus size={11} className="text-muted" />}
        <input
          type="color"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={custom ?? "#888888"}
          onChange={(e) => onChange(e.target.value as TagColor)}
          aria-label="Pick your own icon color"
        />
      </label>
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
