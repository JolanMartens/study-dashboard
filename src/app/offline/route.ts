import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHIPS, DOUGH } from "@/components/dough/shapes";
import { lookup } from "@/lib/i18n";
import { themeBootScript } from "@/lib/themes";

/*
 * The page you get without internet: a small game where the scoop jumps over rolling pins (game.js), until the
 * connection is back. The service worker (public/sw.js) keeps a copy on the device.
 *
 * It's one plain HTML file with everything inside, because offline nothing else can be loaded. It's made once, when
 * the site is built.
 */

const read = (file: string) => readFileSync(join(process.cwd(), "src/app", file), "utf8");
const themes = read("themes.css").replace(/\/\*[\s\S]*?\*\//g, "");
const USED = ["scheme", "bg", "text", "muted", "line", "surface", "accent", "accent-fg"];
/** Only the colors this page uses, from every theme. */
const themeCss = [...themes.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, selector, body]) => {
    const colors = [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].filter(([, name]) => USED.includes(name));
    return colors.length
      ? `${selector.trim()}{${colors.map(([, name, value]) => `--${name}:${value}`).join(";")}}`
      : "";
  })
  .join("\n");

const TEXTS = {
  offline: "You're offline",
  how: "Press space or tap to jump over the rolling pins.",
  over: "Flattened! Press space or tap to try again.",
  checks: "This page checks by itself if your internet is back.",
  retry: "Check again",
  still: "Still no internet",
  online: "You're back online!",
  finish: "Finish your run, your page opens after it.",
  opening: "Opening your page…",
  open: "Open my page",
  best: "Best",
};
const inDutch = Object.fromEntries(Object.entries(TEXTS).map(([key, text]) => [key, lookup(text, "nl")]));
const page = { dough: DOUGH, chips: CHIPS, en: TEXTS, nl: inDutch };

const html = `<!doctype html>
<html lang="en" data-theme="light" data-mode="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>studydough</title>
<script>${themeBootScript}</script>
<style>
${themeCss}
html { color-scheme: var(--scheme, light); height: 100% }
body {
  margin: 0; min-height: 100dvh; box-sizing: border-box; padding: 32px 16px; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
  background: var(--bg); color: var(--text); line-height: 1.5;
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", Helvetica, Arial, sans-serif;
  touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
}
[data-font="serif"] body { font-family: Georgia, ui-serif, serif }
[data-font="mono"] body { font-family: Menlo, Courier, monospace }
canvas { display: block; width: min(720px, 100%) }
h1 { margin: 24px 0 0; font-size: clamp(24px, 5vw, 30px); line-height: 1.2 }
p { margin: 8px 0 0; max-width: 28rem; color: var(--muted); text-wrap: balance }
#note { margin-top: 14px; min-height: 18px; font-size: 12px; line-height: 18px }
button {
  margin-top: 22px; padding: 8px 14px; border: 0; border-radius: 6px; cursor: pointer;
  background: var(--accent); color: var(--accent-fg); font: inherit; font-size: 14px; font-weight: 500; line-height: 20px;
}
button:hover { filter: brightness(1.08) }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
</style>
</head>
<body>
<canvas id="game" role="img"></canvas>
<h1 id="title" aria-live="polite"></h1>
<p id="text"></p>
<button id="button"></button>
<p id="note"></p>
<script>window.PAGE = ${JSON.stringify(page).replace(/</g, "\\u003c")}</script>
<script>${read("offline/game.js")}</script>
</body>
</html>`;

export function GET() {
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
