export const THEMES = ["dark", "warm", "blue"] as const;
export type Theme = typeof THEMES[number];

export const THEME_STORAGE_KEY = "crest:theme";

const THEME_COLORS: Record<Theme, string> = {
  dark: "#0B0D10",
  warm: "#F6F3EA",
  blue: "#F7FAFF",
};

/**
 * 既定は Blue。保存済みの明示選択だけを優先し、OS の配色には追従しない。
 * 旧版の light は同じ配色を引き継ぐ Warm へ移行する。
 */
export function resolveInitialTheme(stored: string | null): Theme {
  if (stored === "light") return "warm";
  if (THEMES.some((theme) => theme === stored)) return stored as Theme;
  return "blue";
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.dataset["theme"] = theme;
  root.ownerDocument
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[theme]);
}
