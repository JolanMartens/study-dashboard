"use client";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { iconColor, parseIcon, toPascal } from "@/lib/icons";

type Library = Record<string, LucideIcon>;
let library: Library | null = null;
let loading: Promise<Library> | null = null;

export function loadIconLibrary() {
  loading ??= import("@/lib/iconLibrary").then((m) => (library = m.icons as Library));
  return loading;
}

/** Returns the icon library once it has loaded (null until then). */
export function useIconLibrary(enabled = true) {
  const [lib, setLib] = useState<Library | null>(library);
  useEffect(() => {
    if (!enabled || lib) return;
    let alive = true;
    loadIconLibrary().then((l) => alive && setLib(l));
    return () => {
      alive = false;
    };
  }, [enabled, lib]);
  return lib;
}

/** Shows an emoji, a library icon or an uploaded picture, all at the same size. */
export function Icon({ value, size = 16, className = "" }: { value: string; size?: number; className?: string }) {
  const icon = parseIcon(value);
  const lib = useIconLibrary(icon.kind === "lucide");
  const box = { width: size, height: size };

  if (icon.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon.src}
        alt=""
        style={box}
        className={`inline-block shrink-0 rounded-[3px] object-contain ${className}`}
      />
    );
  }
  if (icon.kind === "lucide") {
    const Cmp = lib?.[toPascal(icon.name)];
    return (
      <span style={box} className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        {Cmp && <Cmp size={size} strokeWidth={2} color={iconColor(icon.color)} className="user-icon" />}
      </span>
    );
  }
  return (
    <span
      style={{ ...box, fontSize: size * 0.95, lineHeight: 1 }}
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      {icon.value}
    </span>
  );
}
