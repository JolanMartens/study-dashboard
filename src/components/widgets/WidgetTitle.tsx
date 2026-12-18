"use client";

import { useState } from "react";
import { useData } from "@/lib/data";
import type { Widget } from "@/lib/types";
import { Field } from "../ui";
import { t } from "@/lib/i18n";

/**
 * The title field of a widget editor. It saves as you type (saves are bundled, so that's still one write),
 * so the title is never lost when the window is closed with Esc or a click outside it.
 */
export function WidgetTitle({
  widget,
  placeholder,
  onEnter,
  label = t("Title"),
}: {
  widget: Widget;
  placeholder?: string;
  onEnter?: () => void;
  label?: string;
}) {
  const { update } = useData();
  const cfg = widget.config as { title?: string };
  const [value, setValue] = useState(cfg.title ?? "");
  return (
    <Field label={label}>
      <input
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          setValue(e.target.value);
          update("widgets", widget.id, { config: { ...widget.config, title: e.target.value } } as Partial<Widget>);
        }}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
      />
    </Field>
  );
}
