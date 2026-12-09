/**
 * A tiny confetti burst drawn on a temporary canvas. No library needed.
 * "small" for Ready, "big" for Mastered. Lasts well under a second.
 */
export function confetti(from: { x: number; y: number }, size: "small" | "big" = "small") {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "100",
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);

  const css = getComputedStyle(document.documentElement);
  const colors = ["--st-todo", "--st-active", "--st-ready", "--st-mastered", "--accent"].map(
    (v) => css.getPropertyValue(v).trim() || "#3b82f6",
  );
  // Christmas themes: snowflakes, stars and presents mixed into the confetti.
  const festive = document.documentElement.dataset.theme?.startsWith("christmas");
  const EMOJI = ["❄️", "⭐", "🎁", "🎄", "✨"];
  const count = size === "big" ? 110 : 28;
  const power = size === "big" ? 13 : 8;
  const duration = size === "big" ? 900 : 600;

  const parts = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * (size === "big" ? 2.6 : 1.8);
    const speed = power * (0.5 + Math.random() * 0.7);
    return {
      x: from.x,
      y: from.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 4 + Math.random() * 5,
      h: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      color: colors[Math.floor(Math.random() * colors.length)],
      emoji: festive && Math.random() < 0.45 ? EMOJI[Math.floor(Math.random() * EMOJI.length)] : null,
    };
  });

  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = Math.max(0, 1 - t / duration);
    for (const p of parts) {
      p.vy += 0.45;
      p.vx *= 0.98;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.emoji) {
        ctx.font = `${10 + p.w * 1.6}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.emoji, 0, 0);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (t < duration) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
