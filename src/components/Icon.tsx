"use client";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { iconColor, parseIcon, toPascal } from "@/lib/icons";
import { TABLER_CHUNKS, type TablerNode } from "@/lib/tabler/loaders";
import { LUCIDE_CHUNKS } from "@/lib/lucide/loaders";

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

// To show one Lucide icon only its chunk (icons with the same first letter) loads, not the whole library.
// Once the icon picker has loaded the whole library, that's used directly.
type LucideChunk = Library;
const lucideChunks: Record<string, LucideChunk> = {};
const lucideChunkLoads: Record<string, Promise<LucideChunk>> = {};
const lucideKey = (pascal: string) => (/^[A-Za-z]/.test(pascal) ? pascal[0].toLowerCase() : "0");
function loadLucideChunk(pascal: string) {
  const k = lucideKey(pascal);
  lucideChunkLoads[k] ??= (LUCIDE_CHUNKS[k]?.() ?? Promise.resolve({} as LucideChunk))
    .then((m) => (lucideChunks[k] = m))
    .catch((e) => {
      // A failed download (say, offline) can be tried again next time the icon shows.
      delete lucideChunkLoads[k];
      throw e;
    });
  return lucideChunkLoads[k];
}
/** The loaded icons that include this one: the whole library if it's there, otherwise the icon's chunk. */
function useLucideIcons(name: string | null): Library | null {
  const pascal = name ? toPascal(name) : "";
  const k = pascal ? lucideKey(pascal) : "";
  const [, setLoaded] = useState(0);
  const ready = !pascal || !!library || !!lucideChunks[k];
  useEffect(() => {
    if (ready) return;
    let alive = true;
    loadLucideChunk(pascal).then(
      () => alive && setLoaded((x) => x + 1),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [pascal, ready]);
  return pascal ? (library ?? lucideChunks[k] ?? null) : null;
}

// Tabler icons are split in chunks by first letter; each chunk loads once, when an icon needs it.
type Chunk = Record<string, TablerNode[]>;
const chunks: Record<string, Chunk> = {};
const chunkLoads: Record<string, Promise<Chunk>> = {};
const chunkKey = (name: string) => (/^[a-z]/.test(name) ? name[0] : "0");
export function loadTablerChunk(name: string) {
  const k = chunkKey(name);
  chunkLoads[k] ??= (TABLER_CHUNKS[k]?.() ?? Promise.resolve({ default: {} })).then((m) => (chunks[k] = m.default));
  return chunkLoads[k];
}
export function useTablerIcon(name: string | null) {
  const k = name ? chunkKey(name) : "";
  const [chunk, setChunk] = useState<Chunk | null>(name ? (chunks[k] ?? null) : null);
  useEffect(() => {
    if (!name || chunk) return;
    let alive = true;
    loadTablerChunk(name).then((c) => alive && setChunk(c));
    return () => {
      alive = false;
    };
  }, [name, chunk]);
  return name ? ((chunk ?? chunks[k] ?? null)?.[name] ?? null) : null;
}

/** Draws a Tabler icon (outline style, like Lucide). */
export function TablerSvg({
  nodes,
  size,
  color,
  className = "",
}: {
  nodes: TablerNode[];
  size: number;
  color: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`user-icon ${className}`}
      aria-hidden
    >
      {nodes.map(([tag, attrs], i) => {
        const Tag = tag as "path";
        return <Tag key={i} {...attrs} />;
      })}
    </svg>
  );
}

function TablerIcon({ name, size, color }: { name: string; size: number; color: string }) {
  const nodes = useTablerIcon(name);
  return nodes ? <TablerSvg nodes={nodes} size={size} color={color} /> : null;
}

/** Shows an emoji, a library icon or an uploaded picture, all at the same size. */
export function Icon({
  value,
  size = 16,
  className = "",
  color,
}: {
  value: string;
  size?: number;
  className?: string;
  /** Overrides the color of library icons (emoji and pictures keep theirs). */
  color?: string;
}) {
  const icon = parseIcon(value);
  const lib = useLucideIcons(icon.kind === "lucide" ? icon.name : null);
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
  if (icon.kind === "tabler") {
    return (
      <span style={box} className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        <TablerIcon name={icon.name} size={size} color={color ?? iconColor(icon.color)} />
      </span>
    );
  }
  if (icon.kind === "lucide") {
    const Cmp = lib?.[toPascal(icon.name)];
    return (
      <span style={box} className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        {Cmp && <Cmp size={size} strokeWidth={2} color={color ?? iconColor(icon.color)} className="user-icon" />}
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
