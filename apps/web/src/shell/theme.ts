export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "crest:theme";

/**
 * 既定はダーク(design-spec §7.2「ライトモードは用意するがダークが正」)。
 * 保存済みの明示選択があればそれを優先し、なければ OS 設定、それも無ければダーク。
 */
export function resolveInitialTheme(prefersLight: boolean, stored: string | null): Theme {
  if (stored === "dark" || stored === "light") return stored;
  return prefersLight ? "light" : "dark";
}

export function toggleTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.dataset["theme"] = theme;
}
