"use client";

import { lazy, Suspense } from "react";
import { parseIcon, type IconColor } from "@/lib/icons";
import { Icon } from "./Icon";
import { Popover } from "./ui";
import { t } from "@/lib/i18n";

// The panel is most of the picker's code; it loads the first time a picker opens (or is hovered).
const loadPanel = () => import("./IconPickerPanel");
const PickerPanel = lazy(loadPanel);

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
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
          title={t("Change icon")}
          className={`flex shrink-0 items-center justify-center rounded-md border border-line hover:bg-hover ${
            size === "sm" ? "h-8 w-8" : "h-9 w-11"
          }`}
        >
          <Icon value={value || "📌"} size={size === "sm" ? 16 : 20} />
        </button>
      )}
    >
      {(close) => (
        <Suspense fallback={<div className="h-72" aria-busy="true" />}>
          <PickerPanel
            initialTab={current.kind === "emoji" ? "emoji" : current.kind === "image" ? "upload" : "icons"}
            initialColor={
              fixedColor ?? (current.kind === "lucide" || current.kind === "tabler" ? current.color : "default")
            }
            fixedColor={!!fixedColor}
            onPick={(v) => {
              onChange(v);
              close();
            }}
          />
        </Suspense>
      )}
    </Popover>
  );
}
