import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHIPS, DOUGH } from "@/components/dough/shapes";
import { lookup } from "@/lib/i18n";
import { themeBootScript } from "@/lib/themes";

/*
 * The page you get without internet: the scoop is frozen in a block of ice until the connection is back. Click the
 * ice to crack it. The service worker (public/sw.js) keeps a copy on the device.
 *
 * It's one plain HTML file with everything inside, because offline nothing else can be loaded. It's made once, when
 * the site is built.
 */

const themes = readFileSync(join(process.cwd(), "src/app/themes.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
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
  frozen: "The dough stays frozen until your internet is back. This page checks by itself.",
  retry: "Try again",
  stillOffline: "Still no internet",
  online: "You're back online!",
  defrosting: "Defrosting your dashboard…",
  crack: "Crack the ice",
};
const inDutch = Object.fromEntries(Object.entries(TEXTS).map(([key, text]) => [key, lookup(text, "nl")]));
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Each click shows the next group of cracks; the one after the last breaks the ice. */
const CRACKS = [
  "M-34 -122L-20 -84L-44 -52L-26 -18M-20 -84L8 -70",
  "M150 -30L104 -22L82 6L44 0M104 -22L96 -58",
  "M-150 34L-104 22L-84 50L-40 44M-84 50L-92 86",
  "M40 112L50 74L22 46L30 14L-26 -18M50 74L92 62M44 0L30 14",
];
/** The pieces the ice breaks into, together the whole block. */
const SHARDS = [
  "-150,-122 -34,-122 -44,-52 -150,-30",
  "-34,-122 70,-122 44,-50 -44,-52",
  "70,-122 150,-122 150,-30 44,-50",
  "-150,-30 -44,-52 -26,-18 -84,50 -150,34",
  "-44,-52 44,-50 44,0 22,46 -84,50 -26,-18",
  "44,-50 150,-30 150,40 50,74 44,0",
  "-150,34 -84,50 -30,112 -150,112",
  "-84,50 22,46 50,74 40,112 -30,112",
  "50,74 150,40 150,112 40,112",
];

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
  margin: 0; min-height: 100dvh; box-sizing: border-box; padding: 40px 20px; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
  background: var(--bg); color: var(--text); line-height: 1.5;
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", Helvetica, Arial, sans-serif;
}
[data-font="serif"] body { font-family: Georgia, ui-serif, serif }
[data-font="mono"] body { font-family: Menlo, Courier, monospace }
svg { width: min(360px, 84vw); overflow: visible }
h1 { margin: 28px 0 0; font-size: clamp(24px, 5vw, 30px); line-height: 1.2 }
p { margin: 8px 0 0; max-width: 26rem; color: var(--muted); text-wrap: balance }
#retry {
  margin-top: 24px; padding: 8px 14px; border: 0; border-radius: 6px; cursor: pointer;
  background: var(--accent); color: var(--accent-fg); font: inherit; font-size: 14px; font-weight: 500; line-height: 20px;
}
#retry:hover { filter: brightness(1.08) }
#retry:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
.dough { fill: #d49f6b }
.chip { fill: #331f16 }
#block { cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent }
#block:focus-visible #ice rect { stroke: var(--accent); stroke-width: 4 }
#ice, #scoop { transform-box: view-box; transform-origin: 0 112px }
#ice rect { fill: url(#frost); stroke: #a9dcf5; stroke-width: 3 }
#ice .shine { fill: none; stroke: #fff; stroke-width: 7; stroke-linecap: round; opacity: .75 }
#ice .snow { fill: #fff; stroke: #cfeaf8; stroke-width: 2 }
.crack { fill: none; stroke: #fff; stroke-width: 3.5; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; filter: drop-shadow(0 1px 0 #5fb4dc) }
.crack.on { stroke-dashoffset: 0; transition: stroke-dashoffset .18s ease-out }
.shard { fill: #bfe6f8; fill-opacity: .8; stroke: #fff; stroke-width: 2; visibility: hidden }
#puddle { fill: #9fd8f3; opacity: .55; transform-box: fill-box; transform-origin: center; transform: scaleX(.86); transition: transform 1.1s ease-out }
.melted #puddle { transform: scaleX(1.25) }
.melted #ice { transform: scale(1.06, 0); opacity: .4; transition: transform 1.1s cubic-bezier(.5,0,.7,1), opacity 1.1s }
.free #ice { visibility: hidden }
#scoop { animation: shiver 4s infinite }
.free #scoop { animation: shiver 1s infinite }
.melted #scoop { animation: hop .5s .8s 2 }
@keyframes shiver { 0%, 78%, 100% { transform: none } 80%, 86%, 92% { transform: translateX(-2.5px) } 83%, 89%, 95% { transform: translateX(2.5px) } }
@keyframes hop { 40% { transform: translateY(-26px) scale(.97, 1.04) } 85% { transform: scale(1.06, .93) } }
.flake { fill: none; stroke: #8fcdea; stroke-width: 3; stroke-linecap: round; animation: float 5s ease-in-out infinite }
.flake:nth-of-type(2) { animation-delay: -1.6s } .flake:nth-of-type(3) { animation-delay: -3.1s }
@keyframes float { 50% { translate: 0 -8px; opacity: .55 } }
.melted .flake { opacity: 0; animation: none; transition: opacity .5s }
@media (prefers-reduced-motion: reduce) { #scoop, .melted #scoop, .flake { animation: none } .crack.on, .melted #ice, #puddle { transition: none } }
</style>
</head>
<body>
<svg viewBox="-200 -160 400 292" id="scene">
  <defs>
    <linearGradient id="frost" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e3f5fd" stop-opacity=".85"/>
      <stop offset=".5" stop-color="#a8dcf4" stop-opacity=".5"/>
      <stop offset="1" stop-color="#7cc6ea" stop-opacity=".7"/>
    </linearGradient>
  </defs>
  <g aria-hidden="true">
    ${[
      [-182, -96, 0.9],
      [184, -112, 1.15],
      [178, 20, 0.7],
    ]
      .map(
        ([x, y, size]) =>
          `<path class="flake" transform="translate(${x} ${y}) scale(${size})" d="M0 -15V15M-13 -7.5L13 7.5M-13 7.5L13 -7.5M-4 -13L0 -9L4 -13M-4 13L0 9L4 13"/>`,
      )
      .join("")}
  </g>
  <ellipse id="puddle" cx="0" cy="114" rx="176" ry="13"/>
  <g id="block" role="button" tabindex="0">
    <g id="scoop"><g transform="translate(0 14) scale(.98)">
      <path class="dough" d="${DOUGH}"/>${CHIPS.map((d) => `<path class="chip" d="${d}"/>`).join("")}
    </g></g>
    <g id="ice">
      <rect x="-150" y="-122" width="300" height="234" rx="22"/>
      <path class="shine" d="M-126 -48V-82Q-126 -98 -110 -98H-88M-126 -22V-14"/>
      <path class="snow" d="M-150 -104Q-154 -134 -120 -132Q-104 -148 -78 -136Q-50 -150 -26 -135Q4 -148 30 -135Q58 -149 84 -136Q112 -146 126 -131Q154 -130 150 -102Q142 -86 132 -100Q122 -114 112 -98Q104 -76 94 -98Q80 -114 64 -104Q52 -90 40 -106Q18 -116 4 -104Q-6 -70 -18 -102Q-36 -114 -52 -104Q-62 -88 -74 -104Q-94 -114 -106 -100Q-114 -82 -124 -100Q-138 -92 -150 -104Z"/>
      ${CRACKS.map((d) => `<path class="crack" pathLength="1" d="${d}"/>`).join("")}
    </g>
    ${SHARDS.map((points) => `<polygon class="shard" points="${points}"/>`).join("")}
  </g>
</svg>
<h1 id="title" aria-live="polite"></h1>
<p id="text"></p>
<button id="retry"></button>
<script>
(function () {
  var texts = ${json(TEXTS)}, nl = ${json(inDutch)};
  try { if (localStorage.getItem("sd-lang") === "nl") { texts = nl; document.documentElement.lang = "nl"; } } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  var scene = $("scene"), block = $("block"), retry = $("retry");
  var cracks = [].slice.call(document.querySelectorAll(".crack")), shards = document.querySelectorAll(".shard");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hits = 0, back = false, checking = false;
  $("title").textContent = texts.offline;
  $("text").textContent = texts.frozen;
  retry.textContent = texts.retry;
  block.setAttribute("aria-label", texts.crack);

  // The page you wanted is still in the address bar, so loading again goes there.
  function leave() {
    if (location.pathname === "/offline") location.replace("/");
    else location.reload();
  }
  function online() {
    if (back) return;
    back = true;
    scene.classList.remove("free");
    scene.getBoundingClientRect();
    scene.classList.add("melted");
    $("title").textContent = texts.online;
    $("text").textContent = texts.defrosting;
    retry.style.visibility = "hidden";
    setTimeout(leave, still ? 600 : 1900);
  }
  function check(asked) {
    if (back || checking) return;
    checking = true;
    // Any answer from the site means there is internet
    fetch("/sw.js?check=" + Date.now(), { method: "HEAD", cache: "no-store" }).then(online, function () {
      if (!asked) return;
      retry.textContent = texts.stillOffline;
      if (!still) retry.animate([{ translate: "-5px" }, { translate: "5px" }, { translate: "-3px" }, { translate: "0" }], 260);
      setTimeout(function () { retry.textContent = texts.retry; }, 1600);
    }).then(function () { checking = false; });
  }
  addEventListener("online", function () { check(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
  setInterval(function () { if (!document.hidden) check(); }, 5000);
  check();
  retry.onclick = function () { check(true); };

  function freeze() {
    hits = 0;
    cracks.forEach(function (c) { c.classList.remove("on"); });
    if (back) return;
    scene.classList.remove("free");
    if (!still) $("ice").animate([{ transform: "scale(1.04, 0)", opacity: 0.3 }, { transform: "scale(.99, 1.03)", opacity: 1, offset: 0.8 }, { transform: "none" }], { duration: 900, easing: "ease-out" });
  }
  function hit() {
    if (back || scene.classList.contains("free")) return;
    if (hits < cracks.length) {
      cracks[hits++].classList.add("on");
      if (!still) $("ice").animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], 130);
      return;
    }
    scene.classList.add("free");
    if (!still) {
      shards.forEach(function (s) {
        var b = s.getBBox(), x = b.x + b.width / 2, y = b.y + b.height / 2 - 40;
        s.animate([
          { visibility: "visible", transform: "none", opacity: 1 },
          { visibility: "visible", transform: "translate(" + x * 0.9 + "px," + (y * 0.9 - 40) + "px) rotate(" + x / 5 + "deg)", opacity: 1, offset: 0.35, easing: "ease-in" },
          { visibility: "visible", transform: "translate(" + x * 1.8 + "px," + (y + 420) + "px) rotate(" + x + "deg)", opacity: 0 }
        ], { duration: 1000, easing: "ease-out" });
      });
      $("scoop").animate([{ transform: "none" }, { transform: "translateY(-34px) scale(.96, 1.05)" }, { transform: "scale(1.07, .92)" }, { transform: "none" }], { duration: 620, easing: "ease-in-out" });
    }
    setTimeout(freeze, 4000);
  }
  block.addEventListener("click", hit);
  block.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(); } });
})();
</script>
</body>
</html>`;

export function GET() {
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
