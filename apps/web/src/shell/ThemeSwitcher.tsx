import { THEMES } from "./theme.js";
import type { Theme } from "./theme.js";

export interface ThemeSwitcherProps {
  theme: Theme;
  onChange(theme: Theme): void;
}

const LABELS: Record<Theme, string> = {
  dark: "Dark",
  warm: "Warm",
  blue: "Blue",
};

export function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps): JSX.Element {
  return (
    <div className="theme-switcher" role="group" aria-label="テーマ">
      {THEMES.map((value) => (
        <button
          key={value}
          type="button"
          className="theme-option"
          aria-pressed={theme === value}
          onClick={() => onChange(value)}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {LABELS[value]}
        </button>
      ))}
    </div>
  );
}
