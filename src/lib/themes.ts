// Every theme listed here must have a matching block in src/app/themes.css.
export const THEMES = [
  { id: "light", name: "Light", mode: "light" },
  { id: "dark", name: "Dark", mode: "dark" },
  { id: "paper", name: "Paper", mode: "light" },
  { id: "arcade", name: "Arcade", mode: "light" },
  { id: "neon", name: "Neon", mode: "dark" },
  { id: "ocean", name: "Ocean", mode: "light" },
  { id: "forest", name: "Forest", mode: "light" },
  { id: "bordeaux", name: "Bordeaux", mode: "light" },
  { id: "wine", name: "Wine", mode: "dark" },
  { id: "rose", name: "Rosé", mode: "light" },
  // Christmas: green (pine) and red (candy cane), each light and dark. Ids stay as they were so saved choices keep working.
  { id: "christmas", name: "Christmas Pine", mode: "light" },
  { id: "christmas-night", name: "Christmas Eve", mode: "dark" },
  { id: "christmas-red", name: "Candy Cane", mode: "light" },
  { id: "christmas-red-night", name: "Christmas Fireside", mode: "dark" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export function applyTheme(id: string) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  document.documentElement.dataset.theme = theme.id;
  document.documentElement.dataset.mode = theme.mode;
  try {
    localStorage.setItem("theme", theme.id);
  } catch {}
}

export const FONTS = [
  {
    id: "default",
    name: "Default",
    sample: "Ag",
    css: "ui-sans-serif, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
  },
  { id: "serif", name: "Serif", sample: "Ag", css: "Lyon-Text, Georgia, ui-serif, serif" },
  { id: "mono", name: "Mono", sample: "Ag", css: "iawriter-mono, Nitti, Menlo, Courier, monospace" },
] as const;

export function applyFont(id: string) {
  const font = FONTS.find((f) => f.id === id) ?? FONTS[0];
  document.documentElement.dataset.font = font.id;
  try {
    localStorage.setItem("font", font.id);
  } catch {}
}

export function applyIconWeight(weight: string) {
  document.documentElement.dataset.icons = weight === "bold" ? "bold" : "regular";
  try {
    localStorage.setItem("icons", weight);
  } catch {}
}

export function applyDensity(density: string) {
  document.documentElement.dataset.density = density === "compact" ? "compact" : "comfortable";
  try {
    localStorage.setItem("density", density);
  } catch {}
}

// Runs before the page paints so there is no flash of the wrong theme.
export const themeBootScript = `(function(){try{var t=localStorage.getItem("theme")||"light";var m=${JSON.stringify(
  Object.fromEntries(THEMES.map((t) => [t.id, t.mode])),
)};if(!m[t])t="light";document.documentElement.dataset.theme=t;document.documentElement.dataset.mode=m[t];var f=localStorage.getItem("font");if(f==="serif"||f==="mono")document.documentElement.dataset.font=f;if(localStorage.getItem("icons")==="bold")document.documentElement.dataset.icons="bold";if(localStorage.getItem("density")==="compact")document.documentElement.dataset.density="compact";}catch(e){}})();`;
