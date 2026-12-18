"use client";

import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Modal } from "./ui";
import { t } from "@/lib/i18n";

const VIEW = 280; // px, the square you see
const OUT = 256; // px, the saved picture

/**
 * Pick the part of a photo that becomes your profile picture: drag it around under the circle and
 * zoom in or out. Saves a small square JPEG (shown round everywhere).
 */
export function AvatarCrop({
  src,
  onCancel,
  onDone,
}: {
  src: string;
  onCancel: () => void;
  onDone: (dataUrl: string) => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // image center offset from the view center, px
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);

  // Smallest scale that still fills the circle, so there's never an empty edge.
  const base = img ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
  const scale = base * zoom;
  const w = img ? img.naturalWidth * scale : VIEW;
  const h = img ? img.naturalHeight * scale : VIEW;
  const clamp = (p: { x: number; y: number }, ww = w, hh = h) => ({
    x: Math.max(-(ww - VIEW) / 2, Math.min((ww - VIEW) / 2, p.x)),
    y: Math.max(-(hh - VIEW) / 2, Math.min((hh - VIEW) / 2, p.y)),
  });

  const setZoomTo = (z: number) => {
    const nz = Math.max(1, Math.min(4, z));
    if (!img) return setZoom(nz);
    const nw = img.naturalWidth * base * nz;
    const nh = img.naturalHeight * base * nz;
    // Keep the same spot in the middle while zooming.
    setPos((p) => clamp({ x: (p.x * nz) / zoom, y: (p.y * nz) / zoom }, nw, nh));
    setZoom(nz);
  };

  const save = () => {
    if (!img) return;
    const c = document.createElement("canvas");
    c.width = OUT;
    c.height = OUT;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, OUT, OUT);
    const k = OUT / VIEW;
    const left = (VIEW - w) / 2 + pos.x;
    const top = (VIEW - h) / 2 + pos.y;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, left * k, top * k, w * k, h * k);
    onDone(c.toDataURL("image/jpeg", 0.85));
  };

  return (
    <Modal title={t("Choose your picture")} onClose={onCancel} width={360}>
      <p className="-mt-2 mb-3 text-sm text-muted">
        {t("Drag to move the photo, zoom to choose what fits in the circle.")}
      </p>
      <div
        className="relative mx-auto touch-none overflow-hidden rounded-lg bg-hover select-none"
        style={{ width: VIEW, height: VIEW, cursor: "grab" }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setPos(clamp({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => setZoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
      >
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{ width: w, height: h, left: (VIEW - w) / 2 + pos.x, top: (VIEW - h) / 2 + pos.y }}
          />
        )}
        {/* Darkened corners with the circle that becomes your picture */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(circle closest-side, transparent 99%, rgb(0 0 0 / 0.5) 100%)" }}
        />
        <div className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/90" />
      </div>
      <div className="mx-auto mt-3 flex items-center gap-2" style={{ width: VIEW }}>
        <button className="icon-btn" onClick={() => setZoomTo(zoom / 1.2)} aria-label={t("Zoom out")}>
          <ZoomOut size={16} />
        </button>
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoomTo(Number(e.target.value))}
          className="flex-1 accent-[var(--accent)]"
          aria-label={t("Zoom")}
        />
        <button className="icon-btn" onClick={() => setZoomTo(zoom * 1.2)} aria-label={t("Zoom in")}>
          <ZoomIn size={16} />
        </button>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn" onClick={onCancel}>
          {t("Cancel")}
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!img}>
          {t("Use this picture")}
        </button>
      </div>
    </Modal>
  );
}
