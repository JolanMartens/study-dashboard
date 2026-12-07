// Every theme listed here must have a matching block in src/app/themes.css.
export const THEMES = [
  { id: "light", name: "Light", mode: "light" },
  { id: "dark", name: "Dark", mode: "dark" },
  { id: "paper", name: "Paper", mode: "light" },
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

// Runs before the page paints so there is no flash of the wrong theme.
export const themeBootScript = `(function(){try{var t=localStorage.getItem("theme")||"light";var m=${JSON.stringify(
  Object.fromEntries(THEMES.map((t) => [t.id, t.mode])),
)};if(!m[t])t="light";document.documentElement.dataset.theme=t;document.documentElement.dataset.mode=m[t];}catch(e){}})();`;
