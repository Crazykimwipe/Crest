export const THEMES = ["dark", "warm", "blue"] as const;
export type Theme = typeof THEMES[number];

export const THEME_STORAGE_KEY = "crest:theme";

/**
 * 既定はダーク。保存済みの明示選択を優先し、OS が light なら Warm にする。
 * 旧版の light は同じ配色を引き継ぐ Warm へ移行する。
 */
export function resolveInitialTheme(prefersLight: boolean, stored: string | null): Theme {
  if (stored === "light") return "warm";
  if (THEMES.some((theme) => theme === stored)) return stored as Theme;
  return prefersLight ? "warm" : "dark";
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.dataset["theme"] = theme;
}
